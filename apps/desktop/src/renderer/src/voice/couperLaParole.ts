import { END_OF_SPEECH_RMS } from '@jarvis/core';

/**
 * Pendant un appel (carte 18b), Jarvis parle et le micro reste ouvert : sur des haut-parleurs, il s'entend. Lui couper la
 * parole demande donc une voix nettement plus forte que ce que le micro reçoit de lui depuis le début de sa phrase. Au
 * casque, il ne s'entend pas, et une voix normale suffit.
 *
 * Un « stop » dure un tiers de seconde, dont la voyelle un dixième : il se juge tout seul, par tranches de 16 ms, quelle
 * que soit la taille des trames du micro. Il compte par ses sons forts, jamais par une moyenne où le silence d'autour
 * l'efface, ni par une seconde mesure qui devrait tomber au même instant.
 */
const TRANCHE_S = 0.016;
/** Ce qui vient d'être dit, et ce qui sert à connaître sa voix à lui. */
const RECENT = Math.round(0.5 / TRANCHE_S);
const AVANT = Math.round(0.4 / TRANCHE_S);
/** Un son plus court est une touche ou un clic. */
const SON = 3;
/** Un dixième de seconde de sons forts, sur la dernière demi-seconde : quelqu'un parle. */
const ASSEZ = 6;
const PLUS_FORT = 1.6;

export class CouperLaParole {
  private tranches: number[] = [];

  /** Une trame du micro pendant qu'il parle. Vrai : quelqu'un parle par-dessus lui. */
  entendre(frame: Float32Array, sampleRate: number): boolean {
    const pas = Math.max(1, Math.round(sampleRate * TRANCHE_S));
    let coupe = false;
    for (let debut = 0; debut < frame.length; debut += pas) {
      const fin = Math.min(frame.length, debut + pas);
      let somme = 0;
      for (let i = debut; i < fin; i += 1) somme += frame[i]! * frame[i]!;
      this.tranches.push(Math.sqrt(somme / (fin - debut)));
      if (this.tranches.length > 1_600) this.tranches.shift();
      coupe ||= this.fort();
    }
    return coupe;
  }

  private fort(): boolean {
    const avant = this.tranches.length - RECENT;
    // Trop tôt pour savoir ce que le micro reçoit de lui.
    if (avant < AVANT) return false;
    const lui = this.tranches.slice(0, avant).sort((a, b) => a - b)[Math.floor(avant * 0.9)]!;
    const seuil = Math.max(END_OF_SPEECH_RMS, lui * PLUS_FORT);
    let total = 0;
    let suite = 0;
    for (let i = avant; i < this.tranches.length; i += 1) {
      suite = this.tranches[i]! > seuil ? suite + 1 : 0;
      if (suite === SON) total += SON;
      else if (suite > SON) total += 1;
    }
    return total >= ASSEZ;
  }

  /** Il parle, ou il vient de finir. */
  get actif(): boolean {
    return this.tranches.length > 0;
  }

  oublier(): void {
    this.tranches = [];
  }
}

const mots = (texte: string): string[] => texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? [];

/** Ce qui a été entendu recopie ce que Jarvis était en train de dire : c'était lui. */
export function estSonEcho(entendu: string, dit: string | null): boolean {
  const siens = new Set(mots(dit ?? ''));
  const eux = mots(entendu);
  return eux.length >= 3 && eux.filter((mot) => siens.has(mot)).length / eux.length >= 0.75;
}
