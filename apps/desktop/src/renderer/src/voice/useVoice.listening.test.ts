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
/** La voix de Jarvis : `talking` tant qu'elle sort des haut-parleurs. */
const voice = { talking: false, paused: 0, resumed: 0, said: [] as string[], end: () => undefined as void, slow: false, start: () => undefined as void };
const tts = {
  managesOwnPlayback: true,
  speak: (text: string, handlers: { onStart?: () => void; onEnd?: () => void }) => {
    voice.said.push(text);
    const start = () => {
      voice.talking = true;
      handlers.onStart?.();
    };
    if (voice.slow) voice.start = start;
    else start();
    let alive = true;
    voice.end = () => {
      voice.talking = false;
      if (alive) handlers.onEnd?.();
    };
    return {
      stop: () => {
        alive = false;
        voice.talking = false;
      },
      pause: () => {
        voice.paused += 1;
        voice.talking = false;
      },
      resume: () => {
        voice.resumed += 1;
        voice.talking = true;
      },
    };
  },
};
let wake: () => void = () => undefined;
/** L'audio du réveil gardé par le moteur : « Jarvis » dit en une seconde. */
let wakeWindow: Float32Array | null = null;
vi.mock('./registries', async () => {
  const { SpeechToTextRegistry } = await import('@jarvis/core');
  const { LocalWhisperSttProvider, localWhisperSttDescriptor } = await import('./localWhisperStt');
  return {
    createSttRegistry: () => new SpeechToTextRegistry().register(localWhisperSttDescriptor, () => new LocalWhisperSttProvider()),
    createTtsRegistry: () => ({ describe: () => undefined, create: () => tts }),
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

let api: ReturnType<typeof useVoice>;
const states: boolean[] = [];
function open(voiceSettings: object = {}): void {
  vi.stubGlobal('window', {
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    jarvis: { voice: { setListening: (on: boolean) => void states.push(on), sendLevel: () => undefined, log: () => undefined }, window: {} },
  });
  api = useVoice({
    settings: parseSettings({ voice: { enabled: true, ...voiceSettings } }),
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

  describe('couper Jarvis quand il parle (carte 10a)', () => {
    const REPLY = 'La mémoire vive sert à garder ce que le processeur utilise en ce moment.';
    /** La pièce : Jarvis ressort des haut-parleurs (`echo`) tant qu'il parle, plus ce que dit la personne. */
    const room = async (seconds: number, options: { echo?: number; person?: Float32Array } = {}) => {
      const paused = voice.paused;
      let stoppedAt: number | null = null;
      const his = speech(seconds, options.echo ?? 0);
      for (let start = 0; start < his.length; start += 1024) {
        const frame = new Float32Array(1024);
        for (let index = 0; index < 1024; index += 1) frame[index] = (voice.talking ? (his[start + index] ?? 0) : 0) + (options.person?.[start + index] ?? 0);
        onFrame(frame, RATE);
        await settle();
        if (stoppedAt === null && voice.paused > paused) stoppedAt = (start + 1024) / RATE;
      }
      return stoppedAt;
    };
    const answer = async (echo = 0) => {
      wake();
      await hear(speech(2), silence(2));
      sent.length = 0;
      api.noteAssistantReply(REPLY);
      await room(2, { echo });
    };
    beforeEach(() => {
      Object.assign(voice, { talking: false, paused: 0, resumed: 0, said: [], slow: false });
      states.length = 0;
    });

    it('une demande dite au casque : il se tait en moins d’une demi-seconde, la demande part', async () => {
      await answer();
      transcript = 'Non, plutôt celle de demain';
      expect(await room(4, { person: speech(2) })).toBeLessThan(0.5);
      expect(sent).toEqual([['Non, plutôt celle de demain', { followUp: true }]]);
      expect(voice).toMatchObject({ talking: false, resumed: 0 });
    });

    it('« stop », très court : il se tait et se remet en veille', async () => {
      await answer();
      transcript = 'Stop.';
      await room(3, { person: speech(0.4) });
      expect(sent).toEqual([]);
      expect(voice).toMatchObject({ talking: false, paused: 1, resumed: 0 });
      expect(states.at(-1)).toBe(false);
    });

    it('sur haut-parleurs, sa propre voix ne le coupe pas', async () => {
      await answer(0.08);
      expect(await room(20, { echo: 0.08 })).toBeNull();
      expect(heard).toHaveLength(1);
    });

    it('le son monté d’un coup : une seule pause, il reprend, et ne s’y reprend plus', async () => {
      await answer(0.03);
      transcript = 'le processeur utilise en ce moment';
      await room(20, { echo: 0.15 });
      expect(voice).toMatchObject({ talking: true, paused: 1, resumed: 1 });
      expect(sent).toEqual([]);
    });

    it('par-dessus sa voix dans les haut-parleurs, une personne plus forte le coupe', async () => {
      await answer(0.04);
      transcript = 'ce que le processeur Quelle heure est-il ?';
      expect(await room(4, { echo: 0.04, person: speech(2, 0.2) })).toBeLessThan(0.5);
      expect(sent).toEqual([['Quelle heure est-il', { followUp: true }]]);
    });

    it('une toux : il reprend sa phrase, puis le micro se referme après le délai', async () => {
      await answer();
      transcript = '';
      await room(3, { person: speech(0.35) });
      expect(voice).toMatchObject({ talking: true, paused: 1, resumed: 1 });
      voice.end();
      await room(9);
      expect(states.at(-1)).toBe(false);
      expect(sent).toEqual([]);
    });

    it('« attends » : il se tait et écoute ; « continue » : il reprend ; sans suite : veille', async () => {
      await answer();
      transcript = 'Attends';
      await room(3, { person: speech(0.5) });
      expect(voice).toMatchObject({ talking: false, resumed: 0 });
      expect(states.at(-1)).toBe(true);
      transcript = 'Continue';
      await room(3, { person: speech(0.6) });
      expect(voice).toMatchObject({ talking: true, resumed: 1 });
      transcript = 'Attends';
      await room(3, { person: speech(0.5) });
      await room(9);
      expect(states.at(-1)).toBe(false);
      expect(sent).toEqual([]);
    });

    it('une phrase pour quelqu’un d’autre : il finit la sienne, puis la discussion se ferme', async () => {
      await answer();
      transcript = 'On mange à quelle heure ce soir ?';
      await room(4, { person: speech(2) });
      expect(sent).toHaveLength(1);
      api.notForMe();
      expect(voice).toMatchObject({ talking: true, resumed: 1 });
      voice.end();
      expect(states.at(-1)).toBe(false);
    });

    it('réponse à un texte tapé : une demande le coupe, une toux non', async () => {
      api.speak(REPLY);
      await room(2);
      transcript = '';
      await room(3, { person: speech(0.35) });
      expect(voice).toMatchObject({ talking: true, resumed: 1 });
      transcript = 'Et pour un téléphone ?';
      await room(4, { person: speech(2) });
      expect(sent).toEqual([['Et pour un téléphone', { followUp: true }]]);
    });

    it('« Jarvis » le coupe toujours, même réglage décoché ; une voix seule, non', async () => {
      open({ interrupt: false });
      await settle();
      api.speak(REPLY);
      await room(2);
      transcript = 'Jarvis, quelle heure est-il ?';
      expect(await room(4, { person: speech(2) })).toBeNull();
      wake();
      expect(voice).toMatchObject({ talking: false, paused: 1 });
      await room(4, { person: speech(2) });
      expect(sent).toEqual([['quelle heure est-il', undefined]]);
    });

    it('une toux pendant que la réponse arrive : elle est dite quand même', async () => {
      wake();
      await hear(speech(2), silence(2));
      sent.length = 0;
      transcript = '';
      await room(0.6, { person: speech(0.6) });
      api.noteAssistantReply(REPLY);
      await room(3);
      expect(voice.said).toEqual([REPLY]);
    });

    it('« Couper » pendant la pause : rien n’est envoyé et le micro se referme', async () => {
      for (const typed of [false, true]) {
        sent.length = 0;
        if (typed) api.speak(REPLY);
        else await answer();
        await room(2);
        transcript = 'des mots de la pièce';
        await room(0.5, { person: speech(0.5) });
        api.stopSpeaking();
        await room(12);
        expect(sent).toEqual([]);
        expect(states.at(-1)).toBe(false);
      }
    });

    it('« Couper » pendant la transcription : le texte arrivé après ne part pas', async () => {
      await answer();
      transcript = null;
      await room(2, { person: speech(0.5) });
      api.stopSpeaking();
      heard.at(-1)!.answer('des mots de la pièce');
      await room(1);
      expect(sent).toEqual([]);
    });

    it('un rappel sonne pendant la pause : il se dit, puis « Jarvis » marche de nouveau', async () => {
      await answer();
      await room(0.5, { person: speech(0.5) });
      api.speak('Rappel : sortir le pain.');
      transcript = '';
      await room(3);
      expect(voice.said.at(-1)).toBe('Rappel : sortir le pain.');
      voice.end();
      await room(10);
      expect(sent).toEqual([]);
      transcript = 'Jarvis, mets du jazz';
      wake();
      await hear(speech(2), silence(2));
      expect(sent).toEqual([['mets du jazz', undefined]]);
    });

    it('il dit son propre nom dans les haut-parleurs : il ne se coupe pas', async () => {
      await answer(0.08);
      api.noteAssistantReply('Je suis Jarvis, ton assistant.');
      await room(1, { echo: 0.08 });
      wake();
      expect(voice.paused).toBe(0);
    });

    it('une réponse longue à préparer ne fait pas oublier son niveau', async () => {
      await answer(0.08);
      voice.slow = true;
      api.noteAssistantReply(REPLY);
      await room(6);
      voice.start();
      expect(await room(6, { echo: 0.08 })).toBeNull();
    });

    it('« pas pour moi » arrive pendant qu’on reparle : la seconde phrase part', async () => {
      await answer();
      transcript = 'On mange à quelle heure ce soir ?';
      await room(4, { person: speech(2) });
      transcript = 'Mets du jazz';
      await room(1, { person: speech(1) });
      api.notForMe();
      await room(3);
      expect(sent.map(([text]) => text)).toEqual(['On mange à quelle heure ce soir', 'Mets du jazz']);
    });

    it('un rappel ne jette pas la demande en cours, et la réponse le suit', async () => {
      wake();
      await hear(speech(2));
      api.speak('Rappel : sortir le pain.');
      await hear(speech(1), silence(2));
      expect(sent).toEqual([['mets du jazz', undefined]]);
      expect(voice.said).toEqual(['Rappel : sortir le pain.']);
      api.noteAssistantReply(REPLY);
      voice.end();
      expect(voice.said.at(-1)).toBe(REPLY);
      voice.end();
      transcript = 'Oui';
      await room(4, { person: speech(1) });
      expect(sent.at(-1)).toEqual(['Oui', { followUp: true }]);
    });

    it('du casque aux haut-parleurs : deux pauses au plus, jamais de réponse à lui-même', async () => {
      await answer();
      for (const mots of ['La mémoire', '']) {
        Object.assign(voice, { paused: 0, resumed: 0 });
        transcript = mots;
        api.noteAssistantReply(REPLY);
        await room(20, { echo: 0.1 });
        expect(voice.paused).toBeLessThanOrEqual(2);
        expect(voice.talking).toBe(true);
        voice.end();
        await room(1);
      }
      expect(sent).toEqual([]);
    });

    it('« pas pour moi », puis une toux : il finit sa phrase', async () => {
      await answer();
      transcript = 'On mange à quelle heure ce soir ?';
      await room(4, { person: speech(2) });
      transcript = '';
      await room(0.4, { person: speech(0.4) });
      api.notForMe();
      await room(3);
      expect(voice.talking).toBe(true);
      voice.end();
      expect(states.at(-1)).toBe(false);
    });

    it('un rappel pendant une dictée qui ne donne rien est dit quand même, une seule fois', async () => {
      transcript = '';
      wake();
      await hear(silence(1));
      api.speak('Rappel : sortir le pain.');
      api.speak('Rappel : sortir le pain.');
      api.speak('Rappel annulé.');
      api.forgetLater('Rappel annulé.');
      await hear(silence(4));
      expect(voice.said).toEqual(['Rappel : sortir le pain.']);
    });

    it('un rappel coupé laisse la réponse qui attendait ; « pas pour moi » le laisse finir', async () => {
      wake();
      await hear(speech(2), silence(2));
      api.speak('Rappel : sortir le pain.');
      api.noteAssistantReply(REPLY);
      api.stopSpeaking();
      expect(voice.said).toEqual(['Rappel : sortir le pain.', REPLY]);
      voice.end();
      transcript = 'On mange à quelle heure ce soir ?';
      await room(4, { person: speech(2) });
      api.speak('Rappel : fermer le portail.');
      api.notForMe();
      expect(voice.talking).toBe(true);
      voice.end();
      expect(states.at(-1)).toBe(false);
    });
  });
});
