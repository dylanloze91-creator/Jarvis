import { encodeWav } from '../speech/wav.js';
import { wavPcmBytes } from '../speaker/speaker.js';
import type { ReminderKind } from './rappels.js';

/**
 * La sonnerie d'un rappel, d'un minuteur ou d'un réveil : quelques notes calculées ici, sans fichier
 * de son. La fenêtre du PC la joue telle quelle ; pour une enceinte, elle est collée devant la phrase
 * dite (un seul WAV 16 kHz mono).
 */
export const CHIME_SAMPLE_RATE = 16_000;
/** Volume des notes (1 = pleine échelle) : présent sans être agressif. */
export const CHIME_PEAK = 0.35;

export interface ChimeNote {
  /** Hauteur en hertz. */
  freq: number;
  /** Début, en millisecondes depuis le début de la sonnerie. */
  startMs: number;
  durationMs: number;
}

const NOTES: Record<ReminderKind, readonly ChimeNote[]> = {
  // Deux notes montantes : « ding dong » discret.
  rappel: [
    { freq: 784, startMs: 0, durationMs: 260 },
    { freq: 1047, startMs: 240, durationMs: 420 },
  ],
  // Trois bips nets, comme un minuteur de cuisine.
  minuteur: [
    { freq: 1319, startMs: 0, durationMs: 140 },
    { freq: 1319, startMs: 220, durationMs: 140 },
    { freq: 1319, startMs: 440, durationMs: 260 },
  ],
  // Quatre notes qui montent, plus longues : un réveil doit s'entendre.
  reveil: [
    { freq: 659, startMs: 0, durationMs: 220 },
    { freq: 784, startMs: 220, durationMs: 220 },
    { freq: 988, startMs: 440, durationMs: 220 },
    { freq: 1319, startMs: 660, durationMs: 520 },
  ],
};

/** Les notes de la sonnerie de ce type. */
export function chimeNotes(kind: ReminderKind): readonly ChimeNote[] {
  return NOTES[kind];
}

/** Durée de la sonnerie, silence de fin compris. */
export function chimeDurationMs(kind: ReminderKind): number {
  return Math.max(...NOTES[kind].map((note) => note.startMs + note.durationMs)) + 180;
}

/** La sonnerie en échantillons (−1 à 1), à la fréquence demandée. Chaque note monte et s'éteint en douceur. */
export function chimeSamples(kind: ReminderKind, sampleRate = CHIME_SAMPLE_RATE): Float32Array {
  const out = new Float32Array(Math.round((chimeDurationMs(kind) / 1000) * sampleRate));
  for (const note of NOTES[kind]) {
    const start = Math.round((note.startMs / 1000) * sampleRate);
    const length = Math.round((note.durationMs / 1000) * sampleRate);
    const attack = Math.max(1, Math.round(0.008 * sampleRate));
    for (let i = 0; i < length && start + i < out.length; i += 1) {
      const rise = Math.min(1, i / attack);
      const fall = Math.exp((-4 * i) / length) * Math.min(1, (length - i) / attack);
      out[start + i] = (out[start + i] ?? 0) + CHIME_PEAK * rise * fall * Math.sin((2 * Math.PI * note.freq * i) / sampleRate);
    }
  }
  for (let i = 0; i < out.length; i += 1) out[i] = Math.max(-1, Math.min(1, out[i] ?? 0));
  return out;
}

/**
 * Un seul WAV pour une enceinte : la sonnerie, puis la phrase dite (`speechWav` : PCM 16 bits mono
 * 16 kHz, comme le rend la voix des enceintes). Sans voix (`null` ou WAV illisible) : la sonnerie seule.
 */
export function wavWithChime(kind: ReminderKind, speechWav: Uint8Array | null): Uint8Array {
  const chime = wavPcmBytes(encodeWav(chimeSamples(kind), CHIME_SAMPLE_RATE));
  const speech = speechWav ? wavPcmBytes(speechWav) : new Uint8Array(0);
  const even = speech.byteLength - (speech.byteLength % 2);
  const header = encodeWav(new Float32Array(0), CHIME_SAMPLE_RATE).subarray(0, 44);
  const out = new Uint8Array(44 + chime.byteLength + even);
  out.set(header, 0);
  out.set(chime, 44);
  out.set(speech.subarray(0, even), 44 + chime.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(4, out.byteLength - 8, true);
  view.setUint32(40, out.byteLength - 44, true);
  return out;
}
