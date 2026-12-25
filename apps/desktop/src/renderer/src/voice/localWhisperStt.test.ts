import { beforeEach, describe, expect, it, vi } from 'vitest';

const transcribeWithWhisper = vi.fn(async (_pcm: Float32Array): Promise<string> => 'Jarvis, quelle heure est-il ?');
const apart = vi.fn(() => true);
vi.mock('./whisper/pipelineLoader', () => ({
  transcribeWithWhisper,
  whisperRunsApart: apart,
  subscribeWhisperProgress: () => () => undefined,
  describeWhisperProgress: () => '',
  describeWhisperLoadError: (error: unknown) => String(error),
}));
const { LocalWhisperSttProvider } = await import('./localWhisperStt');

const tone = (ms: number, amplitude = 0.1) =>
  new Float32Array(Math.round(16 * ms)).map((_, i) => Math.sin(i / 5) * amplitude);

async function dictate(prefix: Float32Array, after: Float32Array[]): Promise<string> {
  const provider = new LocalWhisperSttProvider();
  return new Promise((resolve, reject) => {
    const controller = provider.start({ onFinal: resolve, onError: reject });
    controller.pushAudio?.(prefix, 16000);
    controller.markPrefixEnd?.();
    for (const frame of after) controller.pushAudio?.(frame, 16000);
    controller.stop();
  });
}

describe('LocalWhisperSttProvider après un mot de réveil', () => {
  beforeEach(() => transcribeWithWhisper.mockClear());

  it('« Jarvis » seul (fin du mot + silence) : rien n’est transcrit ni envoyé', async () => {
    const text = await dictate(tone(1500), [tone(256), new Float32Array(16000)]);
    expect(text).toBe('');
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
  });

  it('« Jarvis, quelle heure est-il » : la commande est transcrite avec le préfixe', async () => {
    const text = await dictate(tone(1500), [tone(800), new Float32Array(8000)]);
    expect(text).toBe('Jarvis, quelle heure est-il ?');
    expect(transcribeWithWhisper).toHaveBeenCalledWith(expect.any(Float32Array), {
      language: 'french',
    });
  });
});

describe('transcrire d’avance, dès que le silence dure (lot 5b)', () => {
  beforeEach(() => {
    transcribeWithWhisper.mockClear();
    apart.mockReturnValue(true);
  });
  const listen = () => {
    let finish: (text: string) => void = () => undefined;
    const final = new Promise<string>((resolve) => (finish = resolve));
    const controller = new LocalWhisperSttProvider().start({ onFinal: finish, onError: () => undefined });
    return { controller, final };
  };

  it('le texte déjà prêt sert à la fin, sans seconde transcription', async () => {
    const { controller, final } = listen();
    controller.pushAudio?.(tone(1500), 16000);
    controller.prepare?.(true);
    expect(transcribeWithWhisper).toHaveBeenCalledTimes(1);
    controller.pushAudio?.(new Float32Array(16000), 16000);
    controller.stop();
    expect(await final).toBe('Jarvis, quelle heure est-il ?');
    expect(transcribeWithWhisper).toHaveBeenCalledTimes(1);
  });

  it('la voix reprend : ce texte est jeté, la phrase entière est transcrite', async () => {
    const { controller, final } = listen();
    transcribeWithWhisper.mockResolvedValueOnce('Jarvis, quelle');
    controller.pushAudio?.(tone(1500), 16000);
    controller.prepare?.(true);
    controller.prepare?.(false);
    controller.pushAudio?.(tone(1000), 16000);
    controller.stop();
    expect(await final).toBe('Jarvis, quelle heure est-il ?');
    expect(transcribeWithWhisper.mock.calls[1]![0].length).toBeGreaterThan(16 * 2_500 - 1);
  });

  it('une transcription d’avance ratée ne perd pas la phrase', async () => {
    const { controller, final } = listen();
    transcribeWithWhisper.mockRejectedValueOnce(new Error('worker arrêté'));
    controller.pushAudio?.(tone(1500), 16000);
    controller.prepare?.(true);
    controller.stop();
    expect(await final).toBe('Jarvis, quelle heure est-il ?');
  });

  it('jamais pour du silence, ni quand Whisper tourne dans la page', () => {
    const quiet = listen();
    quiet.controller.pushAudio?.(new Float32Array(16000), 16000);
    quiet.controller.prepare?.(true);
    apart.mockReturnValue(false);
    const inPage = listen();
    inPage.controller.pushAudio?.(tone(1500), 16000);
    inPage.controller.prepare?.(true);
    expect(transcribeWithWhisper).not.toHaveBeenCalled();
  });
});
