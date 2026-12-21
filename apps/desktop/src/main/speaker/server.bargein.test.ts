import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  InMemoryConversationStore,
  SPEAKER_SAMPLE_RATE,
  createMessage,
  encodeWav,
  newConversation,
  silenceWav,
  withMessages,
} from '@jarvis/core';
import type { SendChatInput } from '../../shared/ipc.js';
import { SpeakerServer, type SpeakerChat, type SpeakerSender } from './server.js';
import { SpeakerStore } from './store.js';
import type { SpeakerSynthesizer } from './synth.js';

/**
 * Couper la parole à Jarvis (branche `qwen4-cerveau`) : `POST /api/speaker/interrupt` arrête le son en
 * cours et annule la réponse ; la phrase suivante, envoyée avec `X-Jarvis-Barge-In: 1`, perd l'écho de
 * ce que Jarvis disait avant d'être traitée comme une commande.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-speaker-barge-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

const LONG_ANSWER = [
  'La mémoire vive sert à garder les programmes ouverts.',
  'Elle se vide quand on éteint le PC.',
  'Le disque, lui, garde les fichiers.',
  'Plus il y a de mémoire vive, plus on peut ouvrir de programmes.',
  'Les jeux en demandent beaucoup.',
  'Ton PC en a soixante-quatre gigaoctets.',
];

function voiceWav(seconds = 1): Uint8Array {
  const samples = Float32Array.from({ length: Math.round(seconds * SPEAKER_SAMPLE_RATE) }, (_, index) =>
    0.2 * Math.sin((2 * Math.PI * 220 * index) / SPEAKER_SAMPLE_RATE),
  );
  return encodeWav(samples, SPEAKER_SAMPLE_RATE);
}

/** Synthèse un peu lente, comme Piper : 40 ms par phrase. */
class SlowSynth implements SpeakerSynthesizer {
  spoken: string[] = [];
  /** Synthèses commencées (une synthèse déjà en route au moment de la coupure peut finir après). */
  started = 0;
  async synthesize(text: string): Promise<Uint8Array> {
    this.started += 1;
    await new Promise((done) => setTimeout(done, 40));
    this.spoken.push(text);
    return silenceWav(400);
  }
}

class StreamingChat implements SpeakerChat {
  inputs: string[] = [];
  cancelled = 0;
  constructor(private readonly store: InMemoryConversationStore) {}
  async send(sender: SpeakerSender, input: SendChatInput): Promise<void> {
    this.inputs.push(input.text);
    const conversation = (input.conversationId ? await this.store.get(input.conversationId) : null) ?? newConversation();
    const user = createMessage('user', input.text);
    sender.send('chat:event', { type: 'started', conversationId: conversation.id, message: user });
    const said: string[] = [];
    const answer = /heure/i.test(input.text) ? ['Il est midi.'] : LONG_ANSWER;
    const before = this.cancelled;
    for (const sentence of answer) {
      if (this.cancelled !== before) break;
      await new Promise((done) => setTimeout(done, 60));
      sender.send('chat:event', { type: 'delta', text: `${sentence} ` });
      said.push(sentence);
    }
    const updated = withMessages(conversation, [...conversation.messages, user, createMessage('assistant', said.join(' '))]);
    await this.store.save(updated);
    sender.send('chat:event', { type: 'done', conversationId: updated.id, messages: updated.messages });
  }
  respondConfirmation(): void {}
  cancel(): void {
    this.cancelled += 1;
  }
}

let servers: SpeakerServer[] = [];
afterEach(async () => {
  await Promise.all(servers.map((server) => server.stop()));
  servers = [];
});

async function setup() {
  const store = new SpeakerStore(() => join(dir, `speakers-${Math.random().toString(36).slice(2)}.json`));
  await store.load();
  const conversations = new InMemoryConversationStore();
  const synth = new SlowSynth();
  const chat = new StreamingChat(conversations);
  let transcript = 'Jarvis, explique-moi la mémoire vive';
  const server = new SpeakerServer({
    store,
    chatFor: () => chat,
    transcribe: async () => transcript,
    synthesizer: synth,
    voiceSettings: () => ({ wakeWord: 'jarvis', wakeWordVariants: [], followUpSeconds: 8 }),
    version: () => 'essai',
    conversations,
  });
  await server.start(0);
  servers.push(server);
  const { token } = await store.addSpeaker('Salon');
  return { port: server.port!, token, synth, chat, say: (text: string) => (transcript = text) };
}

interface Streamed {
  status: number;
  bytes: number;
  firstDataAt: number | null;
  endAt: number;
  transcript: string;
}

/** Une phrase, comme la carte : on peut réagir au premier morceau de son reçu. */
function turn(
  port: number,
  token: string,
  headers: Record<string, string> = {},
  onFirstData?: () => void,
): Promise<Streamed> {
  const wav = voiceWav();
  return new Promise((resolve, reject) => {
    let firstDataAt: number | null = null;
    let bytes = 0;
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path: '/api/speaker/turn',
        method: 'POST',
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(wav.byteLength),
          Authorization: `Bearer ${token}`,
          ...headers,
        },
      },
      (res) => {
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.byteLength;
          if (firstDataAt === null && bytes > 44) {
            firstDataAt = performance.now();
            onFirstData?.();
          }
        });
        res.on('end', () =>
          resolve({
            status: res.statusCode ?? 0,
            bytes,
            firstDataAt,
            endAt: performance.now(),
            transcript: decodeURIComponent(String(res.headers['x-jarvis-transcript'] ?? '')),
          }),
        );
      },
    );
    req.on('error', reject);
    req.end(Buffer.from(wav));
  });
}

function interrupt(port: number, token: string): Promise<{ status: number; interrupted: string | undefined }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path: '/api/speaker/interrupt', method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      (res) => {
        res.resume();
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, interrupted: res.headers['x-jarvis-interrupted'] as string | undefined }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('couper la parole à Jarvis sur une enceinte', () => {
  it('« interrupt » arrête le son et annule la réponse en moins de 300 ms', async () => {
    const ctx = await setup();
    let interruptedAt = 0;
    let answer: Promise<{ status: number; interrupted: string | undefined }> | null = null;
    const streamed = await turn(ctx.port, ctx.token, {}, () => {
      interruptedAt = performance.now();
      answer = interrupt(ctx.port, ctx.token);
    });
    const reply = await answer!;
    expect(streamed.status).toBe(200);
    expect(reply).toEqual({ status: 204, interrupted: '1' });
    expect(ctx.chat.cancelled).toBeGreaterThanOrEqual(1);
    const stopMs = streamed.endAt - interruptedAt;
    console.log(`[coupure] son arrêté ${Math.round(stopMs)} ms après l'ordre`);
    expect(stopMs).toBeLessThan(300);
    // Moins de phrases dites que la réponse complète (6), et aucune synthèse commencée après la coupure.
    expect(ctx.synth.spoken.length).toBeLessThan(LONG_ANSWER.length);
    const startedAtStop = ctx.synth.started;
    await new Promise((done) => setTimeout(done, 400));
    expect(ctx.synth.started).toBe(startedAtStop);
  });

  it('« interrupt » sans rien en cours : 204, rien de coupé', async () => {
    const ctx = await setup();
    expect(await interrupt(ctx.port, ctx.token)).toEqual({ status: 204, interrupted: '0' });
  });

  it('jeton refusé : 401', async () => {
    const ctx = await setup();
    expect((await interrupt(ctx.port, `${ctx.token}x`)).status).toBe(401);
  });

  it('phrase après coupure : l’écho de Jarvis est retiré, la commande part au modèle', async () => {
    const ctx = await setup();
    await turn(ctx.port, ctx.token, {}, () => void interrupt(ctx.port, ctx.token));
    ctx.say('garder les programmes ouverts. Jarvis, quelle heure est-il ?');
    const next = await turn(ctx.port, ctx.token, { 'X-Jarvis-Barge-In': '1' });
    expect(next.status).toBe(200);
    expect(ctx.chat.inputs.at(-1)).toBe('quelle heure est-il');
  });

  it('« Jarvis, stop » après l’écho : Jarvis se tait (204), rien n’est envoyé au modèle', async () => {
    const ctx = await setup();
    await turn(ctx.port, ctx.token, {}, () => void interrupt(ctx.port, ctx.token));
    const sent = ctx.chat.inputs.length;
    ctx.say('les programmes ouverts Jarvis stop');
    const next = await turn(ctx.port, ctx.token, { 'X-Jarvis-Barge-In': '1' });
    expect(next.status).toBe(204);
    expect(ctx.chat.inputs.length).toBe(sent);
  });

  it('coupure et nouvelle phrase envoyées ensemble : la phrase attend la fin de la réponse coupée (pas de 429)', async () => {
    const ctx = await setup();
    let second: Promise<Streamed> | null = null;
    const first = turn(ctx.port, ctx.token, {}, () => {
      ctx.say('Jarvis, quelle heure est-il');
      second = turn(ctx.port, ctx.token, { 'X-Jarvis-Barge-In': '1' });
    });
    await first;
    const next = await second!;
    expect(next.status).toBe(200);
    expect(ctx.chat.inputs.at(-1)).toBe('quelle heure est-il');
  });

  it('sans l’en-tête de coupure, rien ne change : une phrase qui ressemble à la réponse est envoyée telle quelle', async () => {
    const ctx = await setup();
    await turn(ctx.port, ctx.token);
    ctx.say('Jarvis, la mémoire vive sert à quoi exactement ?');
    await turn(ctx.port, ctx.token);
    expect(ctx.chat.inputs.at(-1)).toBe('la mémoire vive sert à quoi exactement');
  });
});
