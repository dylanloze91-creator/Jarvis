import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * Simulation d'une enceinte, de bout en bout, sans la carte (branche `qwen4-cerveau`).
 *
 * Faux ESP32 (requête HTTP comme `net_turn`) → vrai pont des enceintes (`SpeakerServer`) → Whisper
 * (transformers.js, mêmes fichiers `whisper-small` q8, ici sur le processeur dans Node) → vraie session
 * de chat (chef d'orchestre, vrais modèles Ollama, outils simulés : rien n'est fait sur le PC) → vrai
 * Piper (processus résident) → flux WAV lu par le faux ESP32, qui note l'arrivée du premier son.
 * La voix de l'utilisateur est fabriquée par Piper (voix Siwis), celle de Jarvis est UPMC.
 *
 * Lancée seulement à la demande (elle a besoin d'Ollama, de Piper et de Whisper) :
 *   JARVIS_SIMULATION=1 SIM_CERVEAU=7b|qwen4 [SIM_PREMIER_MORCEAU=1] [SIM_TOURS=3] [SIM_OLLAMA=http://127.0.0.1:11435] npx vitest run src/main/speaker/simulation.sim.test.ts
 * Résultat : `tests/enceinte-chrono/resultats/<date>-<cerveau>-<variante>.json`.
 */
const enabled = process.env.JARVIS_SIMULATION === '1';
const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..', '..', '..');
const repo = resolve(appDir, '..', '..');
const userData = mkdtempSync(join(tmpdir(), 'jarvis-sim-enceinte-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.81', isPackaged: false, getAppPath: () => appDir },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
  ipcMain: { on: () => undefined, removeListener: () => undefined },
}));

afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));

/** Phrases dites à l'enceinte : celles qui passent par un modèle (les heures et calculs ne le touchent pas). */
const PHRASES = [
  'Jarvis, explique-moi en deux phrases à quoi sert la mémoire vive.',
  'Jarvis, donne-moi une idée de repas rapide pour ce soir.',
  'Jarvis, ferme Discord.',
  'Jarvis, c’est quoi la météo à Lyon demain ?',
  'Jarvis, raconte-moi une blague courte.',
  'Jarvis, cherche mon fichier budget.',
  'Jarvis, pourquoi le ciel est bleu ?',
  'Jarvis, mets un peu de jazz.',
];

interface TurnTiming {
  phrase: string;
  status: number;
  /** Envoi de la requête → en-têtes de la réponse. */
  enTetesMs: number | null;
  /** Envoi → premier échantillon de son (après l'en-tête WAV de 44 octets). */
  premierSonMs: number | null;
  /** Envoi → fin du flux. */
  finMs: number;
  /** Durée du son reçu. */
  sonMs: number;
  transcript: string;
}

function postTurn(port: number, token: string, wav: Uint8Array, captureMs: number): Promise<TurnTiming & { body: Buffer }> {
  return new Promise((resolvePromise, reject) => {
    const started = performance.now();
    let headersAt: number | null = null;
    let firstSoundAt: number | null = null;
    let received = 0;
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
          'X-Jarvis-Capture-Ms': String(captureMs),
        },
      },
      (res) => {
        headersAt = performance.now();
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => {
          received += chunk.byteLength;
          if (firstSoundAt === null && received > 44) firstSoundAt = performance.now();
          chunks.push(chunk);
        });
        res.on('end', () => {
          const body = Buffer.concat(chunks);
          resolvePromise({
            phrase: '',
            status: res.statusCode ?? 0,
            enTetesMs: Math.round(headersAt! - started),
            premierSonMs: firstSoundAt === null ? null : Math.round(firstSoundAt - started),
            finMs: Math.round(performance.now() - started),
            sonMs: Math.round((Math.max(0, body.byteLength - 44) / 2 / 16000) * 1000),
            transcript: decodeURIComponent(String(res.headers['x-jarvis-transcript'] ?? '')),
            body,
          });
        });
      },
    );
    req.on('error', reject);
    req.end(Buffer.from(wav));
  });
}

describe.skipIf(!enabled)('simulation enceinte (Ollama, Whisper, Piper réels)', () => {
  it('chronomètre chaque étape, du micro simulé au premier son', { timeout: 30 * 60_000 }, async () => {
    const core = await import('@jarvis/core');
    const { ChatSession } = await import('../session.js');
    const { SpeakerServer } = await import('./server.js');
    const { SpeakerStore } = await import('./store.js');
    const { PiperService } = await import('../piper/service.js');
    const { PiperSpeechSynthesizer } = await import('./synth.js');
    const tools = await import(pathToFileURL(join(repo, 'tests', 'banc-cerveau', 'outils-simules.mjs')).href);

    const cerveau = process.env.SIM_CERVEAU === 'qwen4' ? 'qwen4' : '7b';
    const variante = process.env.SIM_VARIANTE ?? 'avant';
    const raw = JSON.parse(
      readFileSync(join(process.env.APPDATA ?? '', '@jarvis', 'desktop', 'settings.json'), 'utf8').replace(/^\uFEFF/, ''),
    ) as Record<string, unknown> & { orchestra?: Record<string, unknown> };
    const orchestra = { ...(raw.orchestra ?? core.SUGGESTED_ORCHESTRA), enabled: true, cerveau: cerveau === 'qwen4' ? 'qwen4' : 'actuel' };
    const settings = core.parseSettings({
      provider: 'ollama',
      ...(process.env.SIM_OLLAMA ? { baseUrl: process.env.SIM_OLLAMA } : {}),
      model: raw.model ?? 'qwen2.5:3b',
      temperature: raw.temperature,
      orchestra,
      speakerVoice: 'local-piper',
      speakerFastMode: true,
      speakerKeepAwake: true,
      speakerWarmup: true,
      ...(process.env.SIM_PREMIER_MORCEAU === '1' ? { speakerQuickStart: true } : {}),
      voice: { ...(raw.voice as object), ttsVoice: 'fr_FR-upmc-pierre' },
    });
    const getSettings = () => settings;

    // Whisper : mêmes fichiers que l'application, sur le processeur (4 fils, comme la fenêtre).
    const tf = await import(pathToFileURL(join(repo, 'node_modules', '@huggingface', 'transformers', 'dist', 'transformers.node.mjs')).href);
    tf.env.allowLocalModels = true;
    tf.env.allowRemoteModels = false;
    tf.env.localModelPath = `${join(appDir, 'voice-assets', 'whisper').replace(/\\/g, '/')}/`;
    const whisper = await tf.pipeline('automatic-speech-recognition', 'Xenova/whisper-small', {
      dtype: 'q8',
      device: 'cpu',
      session_options: { intraOpNumThreads: 4 },
    });
    const transcribe = async (pcm: Float32Array): Promise<string> => {
      const out = await whisper(pcm, { language: 'french', task: 'transcribe', max_new_tokens: 96 });
      return String((Array.isArray(out) ? out[0] : out).text ?? '').trim();
    };

    const piper = new PiperService();
    const userVoice = new PiperService();
    expect(await piper.isReady('fr_FR-upmc-pierre')).toBe(true);
    await piper.warm('fr_FR-upmc-pierre');

    const calls: unknown[] = [];
    const store = new core.InMemoryConversationStore();
    const session = new ChatSession({
      registry: core.createDefaultRegistry(),
      tools: tools.simulatedTools(core, calls),
      store,
      auditLog: new core.InMemoryAuditLogStore(),
      getSettings,
      voice: { hasApiKey: () => false } as never,
      personalization: { get: async () => core.emptyPersonalization() } as never,
      knowledge: { indexConversation: async () => 0 } as never,
      localLearning: { recordTurn: async () => undefined } as never,
    });
    const samples: Record<string, unknown>[] = [];
    const speakerStore = new SpeakerStore(() => join(userData, 'speakers.json'));
    await speakerStore.load();
    const server = new SpeakerServer({
      store: speakerStore,
      chatFor: () => ({
        send: (sender, input) => session.send(sender as unknown as Electron.WebContents, input),
        respondConfirmation: (id, approved) => session.respondConfirmation(id, approved),
        cancel: () => session.cancel(),
      }),
      transcribe,
      synthesizer: new PiperSpeechSynthesizer(piper, () => 'fr_FR-upmc-pierre'),
      voiceSettings: () => settings.voice,
      version: () => '5.0.81',
      conversations: store,
      chrono: { record: (sample: Record<string, unknown>) => samples.push({ ...sample }) } as never,
      turnTimeoutMs: 180_000,
      quickStart: () => core.speakerQuickStartOn(settings),
    });
    await server.start(0);
    const { token } = await speakerStore.addSpeaker('Simulation');

    // Préchauffage, comme « Jarvis » entendu par la carte : cerveau, modèle de la conversation.
    for (const load of core.speakerWarmupRequests(settings)) {
      await fetch(`${process.env.SIM_OLLAMA ?? 'http://127.0.0.1:11434'}/api/generate`, {
        method: 'POST',
        body: JSON.stringify({ ...load, options: core.ollamaLoadOptions(settings, load.model) }),
      });
    }
    // Premier passage de Whisper (chargement), hors mesure.
    await transcribe(new Float32Array(16000));

    const results: Array<TurnTiming & { chrono: Record<string, unknown> | undefined }> = [];
    try {
      const rounds = Math.max(1, Number(process.env.SIM_TOURS ?? '1') || 1);
      for (const [index, phrase] of Array.from({ length: rounds }, () => PHRASES).flat().entries()) {
        const wav22 = await userVoice.synthesizeWav({ text: phrase, voiceId: 'fr_FR-siwis-medium' });
        const wav16 = core.toSpeakerWav(wav22);
        const before = samples.length;
        // La carte attend 650 ms de silence (SILENCE_AFTER_MS) avant d'envoyer : compté dans le total.
        const timing = await postTurn(server.port!, token, wav16, 650);
        timing.phrase = phrase;
        const { body: _body, ...kept } = timing;
        // Le chrono est écrit juste après la fin du flux : on lui laisse le temps d'arriver.
        for (let waited = 0; samples.length <= before && waited < 3_000; waited += 100) {
          await new Promise((done) => setTimeout(done, 100));
        }
        results.push({ ...kept, chrono: samples[before] });
        console.log(
          `[sim ${cerveau} ${variante}] ${index + 1}/${PHRASES.length * rounds} ${timing.status} premier son ${timing.premierSonMs} ms, fin ${timing.finMs} ms, « ${timing.transcript.slice(0, 60)} »`,
        );
        // Nouvelle discussion à chaque phrase (le PC oublie après le délai de l'enceinte) : on attend un peu.
        await new Promise((done) => setTimeout(done, 300));
      }
    } finally {
      await server.stop();
      await piper.stop();
      await userVoice.stop();
    }
    const outDir = join(repo, 'tests', 'enceinte-chrono', 'resultats');
    mkdirSync(outDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    writeFileSync(
      join(outDir, `${stamp}-${cerveau}-${variante}.json`),
      `${JSON.stringify({ cerveau, variante, brain: core.activeOrchestra(settings)?.brain, date: new Date().toISOString(), tours: results }, null, 1)}\n`,
    );
    expect(results.every((result) => result.status === 200 || result.status === 204)).toBe(true);
  });
});
