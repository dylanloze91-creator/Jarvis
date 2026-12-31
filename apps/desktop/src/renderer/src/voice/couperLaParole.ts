import { END_OF_SPEECH_RMS } from '@jarvis/core';

/**
 * Pendant un appel (carte 18b), Jarvis parle et le micro reste ouvert : sur des haut-parleurs, il s'entend. Lui couper la
 * parole demande donc une voix nettement plus forte que ce que le micro reçoit de lui depuis le début de sa phrase. Au
 * casque, il ne s'entend pas, et une voix normale suffit.
 */
const RECENT_MS = 320;
const AVANT_MS = 600;
const PLUS_FORT = 1.6;

export class CouperLaParole {
  private sons: { rms: number; ms: number }[] = [];

  /** Une trame du micro pendant qu'il parle. Vrai : quelqu'un parle par-dessus lui. */
  entendre(rms: number, ms: number): boolean {
    this.sons.push({ rms, ms });
    if (this.sons.length > 400) this.sons.shift();
    let recent = 0;
    let duree = 0;
    let i = this.sons.length;
    while (i > 0 && duree < RECENT_MS) {
      i -= 1;
      recent += this.sons[i]!.rms * this.sons[i]!.ms;
      duree += this.sons[i]!.ms;
    }
    for (let encore = duree; i > 0 && encore < AVANT_MS; ) {
      i -= 1;
      encore += this.sons[i]!.ms;
    }
    // Trop tôt pour savoir ce que le micro reçoit de lui.
    if (i < 8) return false;
    const lui = this.sons.slice(0, i).map((un) => un.rms).sort((a, b) => a - b)[Math.floor(i * 0.9)]!;
    return recent / duree > Math.max(END_OF_SPEECH_RMS * 1.5, lui * PLUS_FORT);
  }

  /** Il parle, ou il vient de finir. */
  get actif(): boolean {
    return this.sons.length > 0;
  }

  oublier(): void {
    this.sons = [];
  }
}

const mots = (texte: string): string[] => texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? [];

/** Ce qui a été entendu recopie ce que Jarvis était en train de dire : c'était lui. */
export function estSonEcho(entendu: string, dit: string | null): boolean {
  const siens = new Set(mots(dit ?? ''));
  const eux = mots(entendu);
  return eux.length >= 3 && eux.filter((mot) => siens.has(mot)).length / eux.length >= 0.75;
}
