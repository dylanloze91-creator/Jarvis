import { describe, expect, it } from 'vitest';
import { checkTurnWav, silenceWav } from '../speaker/speaker.js';
import { REMINDER_KINDS } from './rappels.js';
import { CHIME_PEAK, CHIME_SAMPLE_RATE, chimeDurationMs, chimeNotes, chimeSamples, wavWithChime } from './sonnerie.js';

describe('sonnerie des rappels, minuteurs et réveils', () => {
  it('chaque type a sa sonnerie : courte, jamais saturée, qui commence et finit dans le silence', () => {
    for (const kind of REMINDER_KINDS) {
      const samples = chimeSamples(kind);
      const seconds = samples.length / CHIME_SAMPLE_RATE;
      expect(seconds, kind).toBeGreaterThan(0.5);
      expect(seconds, kind).toBeLessThan(1.6);
      expect(Math.round(seconds * 1000), kind).toBe(chimeDurationMs(kind));
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      expect(peak, kind).toBeGreaterThan(0.15);
      expect(peak, kind).toBeLessThanOrEqual(CHIME_PEAK);
      expect(samples[0], kind).toBe(0);
      expect(Math.abs(samples.at(-1)!), kind).toBe(0);
      expect(chimeNotes(kind).length, kind).toBeGreaterThanOrEqual(2);
    }
    expect(chimeNotes('reveil').length).toBeGreaterThan(chimeNotes('rappel').length);
  });

  it('se calcule à une autre fréquence (la fenêtre du PC) avec la même durée', () => {
    expect(chimeSamples('rappel', 48_000).length).toBe(chimeSamples('rappel').length * 3);
  });

  it('pour une enceinte : un seul WAV 16 kHz mono, la sonnerie puis la phrase', () => {
    const speech = silenceWav(500);
    const wav = wavWithChime('minuteur', speech);
    const check = checkTurnWav(wav);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    const chime = chimeSamples('minuteur');
    expect(check.pcm.length).toBe(chime.length + 8_000);
    // Le début est la sonnerie, la fin est la phrase (ici du silence).
    expect(Math.abs(check.pcm[200]! - chime[200]!)).toBeLessThan(0.001);
    expect(check.pcm.at(-1)).toBe(0);
    expect(new DataView(wav.buffer).getUint32(40, true)).toBe(wav.byteLength - 44);
  });

  it('sans voix ou avec un WAV illisible : la sonnerie seule, jamais une erreur', () => {
    const alone = wavWithChime('rappel', null);
    const broken = wavWithChime('rappel', new Uint8Array([1, 2, 3]));
    expect(alone.byteLength).toBe(44 + chimeSamples('rappel').length * 2);
    expect(broken.byteLength).toBe(alone.byteLength);
  });
});
