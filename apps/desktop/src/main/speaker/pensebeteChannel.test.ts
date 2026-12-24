import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  InMemoryConversationStore,
  SPEAKER_SAMPLE_RATE,
  checkTurnWav,
  chimeSamples,
  encodeWav,
  parseSpeakerScreenHeader,
  speakerGain,
  wavPcmBytes,
  silenceWav,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { PenseBeteService } from '../pensebete/service.js';
import { speakerAnnounceChannel } from './pensebeteChannel.js';
import { SPEAKER_ANNOUNCE_TTL_MS, SpeakerServer, type SpeakerSender } from './server.js';
import { SpeakerStore } from './store.js';
import { createSpeakersPort } from './voicePort.js';
import type { SpeakerSynthesizer } from './synth.js';

/**
 * Bases du quotidien — un rappel sonne sur les enceintes. Vrai pont sur un vrai port local, vrai
 * service des rappels (fichiers temporaires, horloge et minuterie fausses), fausse voix : aucun son
 * n'est joué, on regarde ce que la carte recevrait.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-enceinte-annonce-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

function call(port: number, path: string, options: { method?: string; token?: string; body?: Uint8Array; followUp?: boolean } = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? (options.body ? 'POST' : 'GET'),
        headers: {
          ...(options.body ? { 'Content-Type': 'audio/wav', 'Content-Length': String(options.body.byteLength) } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
          ...(options.followUp ? { 'X-Jarvis-Follow-Up': '1' } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      },
    );
    req.on('error', reject);
    if (options.body) req.write(Buffer.from(options.body));
    req.end();
  });
}

/** Fausse voix : un WAV de silence dont la durée code la longueur du texte. */
class FakeSynth implements SpeakerSynthesizer {
  spoken: string[] = [];
  fail = false;
  /** Une vraie sinusoïde, pour mesurer le volume. */
  loud = false;
  async synthesize(text: string): Promise<Uint8Array> {
    if (this.fail) throw new Error('pas de voix');
    this.spoken.push(text);
    return this.loud ? voiceWav() : silenceWav(100 + text.length);
  }
}

function voiceWav(): Uint8Array {
  const samples = Float32Array.from({ length: SPEAKER_SAMPLE_RATE }, (_, index) => 0.2 * Math.sin((2 * Math.PI * 220 * index) / SPEAKER_SAMPLE_RATE));
  return encodeWav(samples, SPEAKER_SAMPLE_RATE);
}

let servers: SpeakerServer[] = [];
afterEach(async () => {
  await Promise.all(servers.map((server) => server.stop()));
  servers = [];
});

/** Mercredi 23 décembre 2026, 14 h. */
const START = new Date(2026, 11, 23, 14, 0, 0).getTime();
let folders = 0;

async function setup(options: { followUpSeconds?: number; reply?: string } = {}) {
  const folder = join(dir, `essai-${(folders += 1)}`);
  const clock = { now: START };
  const pensebete = new PenseBeteService({
    dir: join(folder, 'etat'),
    notesDir: () => join(folder, 'Notes de Jarvis'),
    now: () => clock.now,
    timers: { set: () => null, clear: () => undefined },
  });
  const store = new SpeakerStore(() => join(folder, 'speakers.json'));
  await store.load();
  const synth = new FakeSynth();
  const inputs: SendChatInput[] = [];
  let transcript = 'Jarvis, stop';
  const stops: string[] = [];
  const server = new SpeakerServer({
    store,
    chatFor: () => ({
      send: async (sender: SpeakerSender, input: SendChatInput) => {
        inputs.push(input);
        const text = options.reply ?? 'Entendu.';
        sender.send('chat:event', { type: 'delta', text } as ChatEvent);
        sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] } as ChatEvent);
      },
      respondConfirmation: () => undefined,
      cancel: () => undefined,
    }),
    transcribe: async () => transcript,
    synthesizer: synth,
    voiceSettings: () => ({ wakeWord: 'jarvis', wakeWordVariants: [], followUpSeconds: options.followUpSeconds }),
    version: () => '5.0.84',
    conversations: new InMemoryConversationStore(),
    now: () => clock.now,
    onStop: (speaker) => {
      stops.push(speaker.name);
      void pensebete.isRinging().then((ringing) => (ringing ? pensebete.act({ type: 'reminder-ack' }) : null));
    },
  });
  await server.start(0);
  servers.push(server);
  pensebete.addChannel(
    speakerAnnounceChannel({
      announce: (info) => server.announce(info),
      quiet: () => server.quietAnnouncements(),
      show: (target, info) => server.showOnSpeaker(target, info),
    }),
  );
  const { token } = await store.addSpeaker('Salon');
  const port = server.port!;
  /** Avance l'horloge et fait passer l'horloge des rappels. */
  const advance = async (ms: number) => {
    clock.now += ms;
    await pensebete.tick();
    await pensebete.idle();
  };
  return {
    server,
    port,
    token,
    synth,
    pensebete,
    store,
    advance,
    inputs,
    stops,
    setTranscript: (text: string) => {
      transcript = text;
    },
    hello: async () => {
      const reply = await call(port, '/api/speaker/hello', { token });
      return { reply, body: JSON.parse(reply.body.toString('utf8')) as { identify?: boolean } };
    },
  };
}

const MINUTE = 60_000;

describe('un rappel sonne sur les enceintes', () => {
  it('carte récente : « as-tu une annonce ? » rend la sonnerie puis la phrase, une seule fois', async () => {
    const { port, token, pensebete, advance, synth } = await setup();
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    await pensebete.act({ type: 'reminder-create', kind: 'rappel', durationMs: 10 * MINUTE, text: 'appeler le garage' });
    await advance(9 * MINUTE);
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    await advance(MINUTE + 1_000);
    const reply = await call(port, '/api/speaker/annonce', { token });
    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toBe('audio/wav');
    expect(reply.headers['x-jarvis-annonce']).toBe('rappel');
    // L'écran de l'enceinte reçoit le titre et le texte du rappel avec la même réponse.
    expect(parseSpeakerScreenHeader(String(reply.headers['x-jarvis-ecran']))).toMatchObject({ title: 'Rappel', line: 'appeler le garage', seconds: 60 });
    expect(synth.spoken).toEqual(['Rappel : appeler le garage.']);
    const wav = checkTurnWav(new Uint8Array(reply.body));
    expect(wav.ok).toBe(true);
    if (!wav.ok) return;
    const chime = chimeSamples('rappel');
    // La sonnerie d'abord, puis la phrase (ici le silence de la fausse voix).
    expect(wav.pcm.length).toBe(chime.length + Math.round(((100 + 'Rappel : appeler le garage.'.length) / 1000) * SPEAKER_SAMPLE_RATE));
    expect(Math.abs(wav.pcm[300]! - chime[300]!)).toBeLessThan(0.001);
    // Une seule fois.
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
  });

  it('carte d’avant (sans la question) : le signe de vie dit « viens chercher », et le son cherché est l’annonce', async () => {
    const { port, token, pensebete, advance, hello, synth } = await setup();
    expect((await hello()).body.identify).toBeUndefined();
    await pensebete.act({ type: 'reminder-create', kind: 'minuteur', durationMs: 5 * MINUTE });
    await advance(5 * MINUTE + 1_000);
    const first = await hello();
    expect(first.body.identify).toBe(true);
    expect(parseSpeakerScreenHeader(String(first.reply.headers['x-jarvis-ecran']))).toMatchObject({ title: 'Minuteur' });
    const sound = await call(port, '/api/speaker/greeting', { token });
    expect(sound.status).toBe(200);
    expect(sound.headers['x-jarvis-annonce']).toBe('minuteur');
    expect(synth.spoken).toEqual(['Ton minuteur de 5 minutes est terminé.']);
    // Plus rien n'attend : le signe de vie suivant ne demande rien, et « se faire reconnaître » redit bonjour.
    expect((await hello()).body.identify).toBeUndefined();
    const greeting = await call(port, '/api/speaker/greeting', { token });
    expect(greeting.headers['x-jarvis-annonce']).toBeUndefined();
    expect(synth.spoken.at(-1)).toContain('Salon');
  });

  it('une répétition remplace l’annonce pas encore partie ; « stop » dit à l’enceinte arrête tout', async () => {
    const { port, token, pensebete, advance, stops, synth } = await setup();
    await pensebete.act({ type: 'reminder-create', kind: 'minuteur', durationMs: MINUTE, text: 'les pâtes' });
    await advance(MINUTE + 1_000);
    await advance(31_000); // première répétition, la carte n'a encore rien demandé
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(200);
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    await advance(31_000); // deuxième répétition
    // « Jarvis, stop » : le pont ne passe pas par la discussion, mais le rappel se tait.
    const stop = await call(port, '/api/speaker/turn', { token, body: voiceWav() });
    expect(stop.status).toBe(204);
    expect(stops).toEqual(['Salon']);
    await pensebete.idle();
    await new Promise((done) => setTimeout(done, 20));
    await pensebete.idle();
    expect(await pensebete.isRinging()).toBe(false);
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    await advance(10 * MINUTE);
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    expect(synth.spoken).toEqual(['Ton minuteur de 1 minute est terminé : les pâtes.']);
  });

  it('une annonce que la carte ne vient pas chercher est jetée ; sans voix, la sonnerie part seule', async () => {
    const { server, port, token, synth, hello } = await setup();
    expect(server.announce({ id: 'r1', kind: 'reveil', text: "Il est 7 h, c'est l'heure de te réveiller." })).toBe(1);
    expect(server.announce({ id: 'r1', kind: 'reveil', text: "Il est 7 h, c'est l'heure de te réveiller." }, 1_000)).toBe(1);
    expect(server.announce({ id: 'vide', kind: 'rappel', text: '   ' })).toBe(0);
    synth.fail = true;
    const sound = await call(port, '/api/speaker/annonce', { token });
    expect(sound.status).toBe(200);
    expect(sound.body.byteLength).toBe(44 + chimeSamples('reveil').length * 2);
    synth.fail = false;
    // Jetée après son délai.
    const clockServer = await setup();
    expect(clockServer.server.announce({ id: 'r2', kind: 'rappel', text: 'Rappel : le pain.' })).toBe(1);
    await clockServer.advance(SPEAKER_ANNOUNCE_TTL_MS + 1_000);
    expect((await clockServer.hello()).body.identify).toBeUndefined();
    expect((await call(clockServer.port, '/api/speaker/annonce', { token: clockServer.token })).status).toBe(204);
    expect((await hello()).body.identify).toBeUndefined();
  });

  it('manqué pendant que le PC était éteint : l’écran seulement, jamais de son sur l’enceinte', async () => {
    const { port, token, pensebete, advance, hello, synth } = await setup();
    await pensebete.act({ type: 'reminder-create', kind: 'rappel', durationMs: 10 * MINUTE, text: 'sortir les poubelles' });
    await advance(3 * 3_600_000); // le PC « dormait » : trois heures de retard
    const sign = await hello();
    expect(sign.body.identify).toBeUndefined();
    expect(parseSpeakerScreenHeader(String(sign.reply.headers['x-jarvis-ecran']))).toMatchObject({ title: 'Rappel manqué', line: 'sortir les poubelles' });
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    expect(synth.spoken).toEqual([]);
  });

  it('jeton exigé, méthode vérifiée ; pont coupé ou aucune enceinte : rien ne part', async () => {
    const { server, port, token, store } = await setup();
    expect((await call(port, '/api/speaker/annonce')).status).toBe(401);
    expect((await call(port, '/api/speaker/annonce', { token: 'x'.repeat(43) })).status).toBe(401);
    expect((await call(port, '/api/speaker/annonce', { token, method: 'POST' })).status).toBe(405);
    const speaker = store.speakers()[0]!;
    await store.removeSpeaker(speaker.id);
    server.forget(speaker.id);
    expect(server.announce({ id: 'r1', kind: 'rappel', text: 'Rappel : le pain.' })).toBe(0);
    await server.stop();
    expect(server.announce({ id: 'r1', kind: 'rappel', text: 'Rappel : le pain.' })).toBe(0);
  });

  it('une question de Jarvis (« qu’est-ce que je note ? ») garde l’écoute ouverte même sans fenêtre de suivi', async () => {
    const asked = await setup({ followUpSeconds: 0, reply: "Je t'écoute : qu'est-ce que je note ?" });
    asked.setTranscript('Jarvis, note-moi un truc');
    const question = await call(asked.port, '/api/speaker/turn', { token: asked.token, body: voiceWav() });
    expect(question.status).toBe(200);
    expect(question.headers['x-jarvis-continue']).toBe('1');
    expect(asked.inputs[0]).toMatchObject({ text: 'note-moi un truc', place: { kind: 'enceinte', name: 'Salon' } });
    const plain = await setup({ followUpSeconds: 0, reply: "C'est noté dans tes notes." });
    plain.setTranscript('Jarvis, note que la buse est usée');
    const done = await call(plain.port, '/api/speaker/turn', { token: plain.token, body: voiceWav() });
    expect(done.headers['x-jarvis-continue']).toBe('0');
  });
});

/** Outils manquants, lot 3b : volume par enceinte, annonce demandée, enceinte des rappels. */
describe('la voix des enceintes', () => {
  const peak = (body: Buffer): number => {
    const pcm = wavPcmBytes(new Uint8Array(body));
    const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    let max = 0;
    for (let at = 0; at + 1 < pcm.byteLength; at += 2) max = Math.max(max, Math.abs(view.getInt16(at, true)));
    return max;
  };

  it('tout ce qui part vers la carte est à son volume : réponse, bonjour, annonce ; et c’est gardé sur le disque', async () => {
    const all = await setup();
    const { store, server, port, token, synth } = all;
    await store.setEnabled(true);
    synth.loud = true;
    all.setTranscript('Jarvis, raconte');
    const sounds = async (): Promise<number[]> => {
      const turn = await call(port, '/api/speaker/turn', { token, body: voiceWav() });
      const greeting = await call(port, '/api/speaker/greeting', { token });
      server.announce({ id: 'r', kind: 'rappel', text: 'Le pain.' });
      const announce = await call(port, '/api/speaker/annonce', { token });
      return [turn, greeting, announce].map((reply) => (expect(reply.status).toBe(200), peak(reply.body)));
    };
    const before = await sounds();
    expect(before.every((level) => level > 1_000)).toBe(true);
    const voice = createSpeakersPort(store, () => server);
    const id = voice.linked()[0]!.id;
    await voice.setVolume(new Map([[id, { volume: 50, muted: false }]]));
    expect(voice.linked()).toEqual([{ id, name: 'Salon', volume: 50, muted: false, reminders: false }]);
    (await sounds()).forEach((level, index) => expect(level / before[index]!).toBeCloseTo(speakerGain(50), 2));
    await voice.setVolume(new Map([[id, { volume: 50, muted: true }]]));
    expect(await sounds()).toEqual([0, 0, 0]);
    const again = new SpeakerStore(() => (store as unknown as { filePath: () => string }).filePath());
    await again.load();
    expect(again.speakers()[0]).toMatchObject({ volume: 50, muted: true });
    // De retour à 100 % : le fichier est celui d'avant, sans clé en plus.
    await voice.setVolume(new Map([[id, { volume: 100, muted: false }]]));
    expect(readFileSync((store as unknown as { filePath: () => string }).filePath(), 'utf8')).not.toMatch(/volume|muted|reminders/);
    expect(await sounds()).toEqual(before);
    await store.setEnabled(false);
    expect(voice.linked()).toEqual([]);
  });

  it('une annonce demandée : seulement sur l’enceinte dite, avec le délai de sa carte ; « stop » ne l’efface pas', async () => {
    const { store, server, port, token, advance, synth } = await setup();
    const chambre = await store.addSpeaker('Chambre');
    const [salon] = store.speakers();
    // Jamais entendue : rien n'est mis en file.
    expect(server.say([salon!.id], 'Le repas est prêt')).toEqual([{ id: salon!.id, seconds: null }]);
    // Signe de vie seulement (programme 5.0.80) : 30 s ; carte qui pose la question : 5 s.
    await call(port, '/api/speaker/hello', { token });
    await call(port, '/api/speaker/annonce', { token: chambre.token });
    expect(server.say([salon!.id, chambre.speaker.id], 'Le repas est prêt').map((item) => item.seconds)).toEqual([30, 5]);
    server.quietAnnouncements();
    const hello = await call(port, '/api/speaker/hello', { token });
    expect(JSON.parse(hello.body.toString('utf8'))).toMatchObject({ identify: true });
    const sound = await call(port, '/api/speaker/greeting', { token });
    expect(sound.headers['x-jarvis-annonce']).toBe('rappel');
    expect((await call(port, '/api/speaker/annonce', { token: chambre.token })).status).toBe(200);
    expect(synth.spoken).toEqual(['Le repas est prêt', 'Le repas est prêt']);
    // Deux signes de vie manqués : dite injoignable.
    await advance(80_000);
    expect(server.say([salon!.id], 'À table')).toEqual([{ id: salon!.id, seconds: null }]);
  });

  it('les rappels sonnent seulement sur l’enceinte choisie ; retirée, partout à nouveau', async () => {
    const { store, server, port, token } = await setup();
    const chambre = await store.addSpeaker('Chambre');
    const voice = createSpeakersPort(store, () => server);
    await voice.setReminders(chambre.speaker.id);
    expect(server.announce({ id: 'r1', kind: 'reveil', text: 'Il est 7 h.' })).toBe(1);
    expect((await call(port, '/api/speaker/annonce', { token })).status).toBe(204);
    expect((await call(port, '/api/speaker/annonce', { token: chambre.token })).status).toBe(200);
    await voice.setReminders(null);
    expect(server.announce({ id: 'r2', kind: 'rappel', text: 'Le pain.' })).toBe(2);
    await voice.setReminders(chambre.speaker.id);
    await store.removeSpeaker(chambre.speaker.id);
    expect(server.announce({ id: 'r3', kind: 'rappel', text: 'Le pain.' })).toBe(1);
  });
});
