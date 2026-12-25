import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * L'écoute de la fenêtre, du son au texte envoyé : le vrai `useVoice` et la vraie dictée, avec des sons
 * fabriqués, un faux réveil et un faux Whisper. Ni micro, ni modèle, ni fenêtre : React est réduit à un
 * seul passage (tout l'état de l'écoute vit dans des `ref`).
 */
vi.mock('react', () => ({
  useRef: <T>(initial: T) => ({ current: initial }),
  useState: <T>(initial: T | (() => T)) => [typeof initial === 'function' ? (initial as () => T)() : initial, () => undefined],
  useCallback: <T>(callback: T) => callback,
  useMemo: <T>(make: () => T) => make(),
  useEffect: (effect: () => unknown) => void effect(),
}));

let onFrame: (frame: Float32Array, rate: number) => void = () => undefined;
vi.mock('./audioCapture', () => ({
  computeRms: (frame: Float32Array) => Math.sqrt(frame.reduce((sum, value) => sum + value * value, 0) / frame.length),
  listMicrophones: async () => [],
  microphone: {
    subscribe: () => () => undefined,
    setPreferredDevice: async () => undefined,
    acquire: () => () => undefined,
    markWakeScore: () => undefined,
    status: { phase: 'open' },
    getStatus: () => ({ phase: 'open' }),
    onFrame: (listener: typeof onFrame) => {
      onFrame = listener;
      return () => undefined;
    },
  },
}));

/** Ce que Whisper reçoit, et ce qu'il rend. */
const heard: { seconds: number; answer: (text: string) => void }[] = [];
let transcript: string | null = 'Jarvis, mets du jazz';
let apart = true;
vi.mock('./whisper/pipelineLoader', () => ({
  getWhisperPipeline: async () => undefined,
  subscribeWhisperProgress: () => () => undefined,
  describeWhisperProgress: () => '',
  describeWhisperLoadError: String,
  whisperRunsApart: () => apart,
  transcribeWithWhisper: (pcm: Float32Array) =>
    new Promise<string>((resolve) => {
      heard.push({ seconds: pcm.length / RATE, answer: resolve });
      if (transcript !== null) resolve(transcript);
    }),
}));

const RATE = 16_000;
let wake: () => void = () => undefined;
/** L'audio du réveil gardé par le moteur : « Jarvis » dit en une seconde. */
let wakeWindow: Float32Array | null = null;
vi.mock('./registries', async () => {
  const { SpeechToTextRegistry } = await import('@jarvis/core');
  const { LocalWhisperSttProvider, localWhisperSttDescriptor } = await import('./localWhisperStt');
  return {
    createSttRegistry: () => new SpeechToTextRegistry().register(localWhisperSttDescriptor, () => new LocalWhisperSttProvider()),
    createTtsRegistry: () => ({ describe: () => undefined, create: () => ({}) }),
    createWakeWordEngine: () => ({
      managesOwnCapture: false,
      start: (handlers: { onDetected: () => void }) => {
        wake = handlers.onDetected;
        return {
          stop: () => undefined,
          pushAudio: () => undefined,
          getLastAnalyzedWindow: () => (wakeWindow ? { pcm: wakeWindow, sampleRate: RATE, commandOffset: wakeWindow.length } : null),
        };
      },
    }),
  };
});
vi.mock('./voiceStartup', () => ({
  startWakeWhenWindowVisible: async (_window: unknown, start: () => void) => start(),
}));

const { parseSettings } = await import('@jarvis/core');
const { useVoice } = await import('./useVoice');

const samples = (seconds: number) => Math.round(seconds * RATE);
const silence = (seconds: number) => new Float32Array(samples(seconds));
/** Des syllabes de 180 ms séparées de 60 ms : ça ressemble à une voix, pas à un ventilateur. */
const speech = (seconds: number, level = 0.15) =>
  silence(seconds).map((_, index) => (index % samples(0.24) < samples(0.18) ? level * Math.sin(index / 5) : 0));
const fan = (seconds: number, level = 0.04) => silence(seconds).map((_, index) => level * Math.sin(index * 1.7));
const mix = (a: Float32Array, b: Float32Array) => a.map((value, index) => value + (b[index] ?? 0));

const sent: [string, { followUp?: boolean } | undefined][] = [];
const settle = () => new Promise((resolve) => setImmediate(resolve));
/** Le son arrive par trames de 64 ms, comme du micro. Rend la seconde où la phrase est partie. */
async function hear(...sounds: Float32Array[]): Promise<number | null> {
  let at = 0;
  let left: number | null = null;
  const before = sent.length;
  for (const sound of sounds) {
    for (let start = 0; start < sound.length; start += 1024) {
      onFrame(sound.slice(start, start + 1024), RATE);
      at += 0.064;
      await settle();
      if (left === null && sent.length > before) left = at;
    }
  }
  return left;
}

function open(): void {
  vi.stubGlobal('window', {
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    jarvis: { voice: { setListening: () => undefined, sendLevel: () => undefined, log: () => undefined }, window: {} },
  });
  useVoice({
    settings: parseSettings({ voice: { enabled: true } }),
    voiceKeyConfigured: false,
    onTranscript: (text, meta) => sent.push([text, meta]),
  });
}

describe('l’écoute dans la fenêtre', () => {
  beforeEach(async () => {
    heard.length = 0;
    sent.length = 0;
    transcript = 'Jarvis, mets du jazz';
    apart = true;
    wakeWindow = speech(1);
    open();
    await settle();
  });

  it('un silence de 1,2 s au milieu d’une phrase ne la coupe pas ; elle part 1,5 s après le dernier mot', async () => {
    wake();
    const left = await hear(speech(3), silence(1.2), speech(2), silence(3));
    expect(left).toBeGreaterThan(6.2 + 1.35);
    expect(left).toBeLessThan(6.2 + 1.75);
    expect(sent).toEqual([['mets du jazz', undefined]]);
  });

  it('la transcription commence dès 650 ms de silence ; une voix qui reprend la jette, sans rien perdre', async () => {
    transcript = null;
    wake();
    await hear(speech(4), silence(0.8));
    expect(heard).toHaveLength(1);
    heard[0]!.answer('Jarvis, mets du');
    await hear(speech(2), silence(0.8));
    expect(heard).toHaveLength(2);
    heard[1]!.answer('Jarvis, mets du jazz dans le salon');
    expect(sent).toEqual([]);
    await hear(silence(1));
    expect(sent).toEqual([['mets du jazz dans le salon', undefined]]);
    // Le texte vient du second brouillon : aucune troisième transcription.
    expect(heard).toHaveLength(2);
    expect(heard[1]!.seconds).toBeGreaterThan(1 + 4 + 0.8 + 2);
  });

  it('Whisper dans la page (worker en panne) : rien d’avance, la phrase est transcrite à la fin', async () => {
    apart = false;
    wake();
    await hear(speech(4), silence(1.2));
    expect(heard).toHaveLength(0);
    await hear(silence(0.6));
    expect(heard).toHaveLength(1);
    expect(sent).toEqual([['mets du jazz', undefined]]);
  });

  it('un ventilateur ne prolonge pas l’écoute', async () => {
    await hear(fan(3));
    wake();
    const phrase = mix(fan(4), speech(4));
    const left = await hear(phrase, fan(8));
    expect(left).toBeGreaterThan(5.3);
    expect(left).toBeLessThan(6);
  });

  it('une phrase de plus de 30 s est arrêtée à 30 s, et ce qui a été entendu est envoyé', async () => {
    transcript = 'Jarvis, une très longue histoire';
    wake();
    const left = await hear(speech(36));
    expect(left).toBeGreaterThan(29.8);
    expect(left).toBeLessThan(30.3);
    expect(heard).toHaveLength(1);
    expect(heard[0]!.seconds).toBeGreaterThan(30);
    expect(sent[0]).toEqual(['une très longue histoire', undefined]);
  });

  describe('« c’est pour moi ? » juste après un réveil', () => {
    const say = async (text: string) => {
      transcript = text;
      wake();
      await hear(speech(3), silence(2));
      return sent;
    };

    it('« Jarvis » entendu, même déformé : la commande part sans vérification', async () => {
      expect(await say('J’en avise, mets du jazz')).toEqual([['mets du jazz', undefined]]);
    });

    it('« Jarvis » absent du texte : la session vérifie, comme pour une suite', async () => {
      expect(await say('On mange à quelle heure ce soir')).toEqual([['On mange à quelle heure ce soir', { followUp: true }]]);
    });

    it('le son du réveil n’est pas dans la dictée : rien ne permet d’en douter', async () => {
      wakeWindow = null;
      expect(await say('mets du jazz')).toEqual([['mets du jazz', undefined]]);
    });
  });
});
