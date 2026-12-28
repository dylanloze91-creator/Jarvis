import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalPiperTtsProvider } from './localPiperTts';
import { LocalBrowserTtsProvider, sentenceStart } from './localTts';

const settle = () => new Promise((resolve) => setImmediate(resolve));
afterEach(() => vi.unstubAllGlobals());

describe('se taire puis reprendre', () => {
  it('voix de Windows : la phrase coupée est redite, pas toute la réponse', () => {
    const said: { text: string; onboundary?: (event: { charIndex: number }) => void; onend?: () => void }[] = [];
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
    vi.stubGlobal('window', { speechSynthesis: { getVoices: () => [], speak: (one: (typeof said)[number]) => said.push(one), cancel: () => said.at(-1)?.onend?.() } });
    const onEnd = vi.fn();
    const control = new LocalBrowserTtsProvider().speak('Il fait beau. Prends un pull. Bonne route.', { onEnd, onAudio: vi.fn(), onError: vi.fn() });
    said[0]!.onboundary!({ charIndex: 22 });
    control.pause!();
    expect(onEnd).not.toHaveBeenCalled();
    control.resume!();
    expect(said[1]!.text).toBe('Prends un pull. Bonne route.');
    said[1]!.onend!();
    expect(onEnd).toHaveBeenCalledOnce();
    expect(sentenceStart('Un. Deux', 1)).toBe(0);
  });

  it('Piper : en pause entre deux phrases, la suivante attend ; arrêté, rien ne reste en attente', async () => {
    const audios: { play: () => Promise<void>; pause: () => void; currentTime: number; src: string; plays: number; end: () => void }[] = [];
    vi.stubGlobal('Audio', class {
      currentTime = 5; src = ''; plays = 0; end = () => undefined as void;
      constructor() { audios.push(this); }
      addEventListener(name: string, listener: () => void) { if (name === 'ended') this.end = listener; }
      play() { this.plays += 1; return Promise.resolve(); }
      pause() {}
    });
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined });
    const wav = { ok: true, data: new Uint8Array(100), mimeType: 'audio/wav' };
    vi.stubGlobal('window', { jarvis: { voice: { piperStatus: async () => ({ ready: true, benchmarkMs: 5_000 }), piperSpeak: async () => wav, log: () => undefined } } });
    const onEnd = vi.fn();
    const long = 'Voici une première phrase assez longue pour être dite à part. Voici une seconde phrase tout aussi longue que la première.';
    const control = new LocalPiperTtsProvider().speak(long, { onEnd, onAudio: vi.fn(), onError: vi.fn() });
    await settle();
    expect(audios).toHaveLength(1);
    control.pause!();
    control.resume!();
    expect(audios[0]).toMatchObject({ plays: 2, currentTime: 4.4 });
    control.pause!();
    audios[0]!.end();
    await settle();
    expect(audios).toHaveLength(1);
    control.resume!();
    await settle();
    expect(audios).toHaveLength(2);
    control.pause!();
    control.stop();
    audios[1]!.end();
    await settle();
    expect(onEnd).not.toHaveBeenCalled();
  });
});
