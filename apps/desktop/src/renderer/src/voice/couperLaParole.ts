import { END_OF_SPEECH_RMS, type RoomNoise } from '@jarvis/core';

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

/** Une voix basse : la moitié du niveau habituel, tant que la pièce est calme. */
const VOIX_BASSE = END_OF_SPEECH_RMS / 2;
const PLUS_FORT_QUE_LA_PIECE = 3;
/** Ce qui vibre comme une voix, entre 80 et 400 Hz : une voyelle. Une toux, un clic ou un souffle non. */
const VOYELLE = 3;
const VIBRE = 0.55;
/** Un mot chuchoté ne vibre pas : il faut alors que ça dure, plus longtemps qu'une toux. */
const LONGTEMPS = Math.round(1.5 / TRANCHE_S);
const CHUCHOTE = Math.round(0.8 / TRANCHE_S);

/**
 * Pendant un appel, quand Jarvis se tait (il cherche, il attend) : un mot court, « Stop », « oui », « non », ouvre la phrase.
 * Une durée de voix ne suffit pas à en juger : « Stop » en a 130 ms, moins qu'une toux. Il se reconnaît à sa voyelle.
 */
export class EntendreUnMot {
  private forts: boolean[] = [];
  private voyelles: boolean[] = [];
  /** Les 48 dernières millisecondes, pour chercher la vibration. */
  private son = new Float32Array(0);

  constructor(private readonly piece: Pick<RoomNoise, 'level'>) {}

  /** Une trame du micro. Vrai : quelqu'un vient de commencer à parler. */
  entendre(frame: Float32Array, sampleRate: number): boolean {
    const pas = Math.max(1, Math.round(sampleRate * TRANCHE_S));
    let parle = false;
    for (let debut = 0; debut < frame.length; debut += pas) {
      const tranche = frame.subarray(debut, Math.min(frame.length, debut + pas));
      const garde = this.son.subarray(Math.max(0, this.son.length - 2 * pas));
      const son = new Float32Array(garde.length + tranche.length);
      son.set(garde);
      son.set(tranche, garde.length);
      this.son = son;
      const fort = Math.sqrt(tranche.reduce((somme, x) => somme + x * x, 0) / tranche.length) > Math.max(VOIX_BASSE, PLUS_FORT_QUE_LA_PIECE * this.piece.level);
      this.forts.push(fort);
      this.voyelles.push(fort && vibration(son, sampleRate) > VIBRE);
      if (this.forts.length > LONGTEMPS) {
        this.forts.shift();
        this.voyelles.shift();
      }
      parle ||= fort && this.commence();
    }
    return parle;
  }

  private commence(): boolean {
    return (enSuite(this.forts.slice(-RECENT)) >= ASSEZ - 1 && this.voyelles.slice(-RECENT).filter(Boolean).length >= VOYELLE) || enSuite(this.forts) >= CHUCHOTE;
  }

  oublier(): void {
    this.forts = [];
    this.voyelles = [];
    this.son = new Float32Array(0);
  }
}

/** Combien de tranches vraies, sans compter les suites trop courtes pour être un son. */
function enSuite(tranches: readonly boolean[]): number {
  let total = 0;
  let suite = 0;
  for (const vraie of tranches) {
    suite = vraie ? suite + 1 : 0;
    if (suite === SON) total += SON;
    else if (suite > SON) total += 1;
  }
  return total;
}

/** De 0 (un souffle) à 1 (une note) : à quel point le son se répète à la hauteur d'une voix. */
function vibration(brut: Float32Array, rateBrut: number): number {
  // Une valeur pour quatre : la hauteur d'une voix est dans le grave, et le calcul est seize fois plus court.
  const son = new Float32Array(Math.floor(brut.length / 4)).map((_, i) => (brut[4 * i]! + brut[4 * i + 1]! + brut[4 * i + 2]! + brut[4 * i + 3]!) / 4);
  const sampleRate = rateBrut / 4;
  const longueur = Math.round(sampleRate * 0.024);
  const loin = Math.min(son.length - longueur, Math.round(sampleRate / 80));
  let mieux = 0;
  // Un son grave et lisse (une porte) se ressemble à un pas de distance sans jamais se répéter : il faut un creux, puis un pic.
  let creux = 1;
  for (let ecart = Math.round(sampleRate / 800); ecart <= loin; ecart += 1) {
    let produit = 0;
    let a = 0;
    let b = 0;
    for (let i = son.length - longueur; i < son.length; i += 1) {
      produit += son[i]! * son[i - ecart]!;
      a += son[i]! * son[i]!;
      b += son[i - ecart]! * son[i - ecart]!;
    }
    const pareil = a > 0 && b > 0 ? produit / Math.sqrt(a * b) : 0;
    creux = Math.min(creux, pareil);
    if (ecart >= sampleRate / 400 && pareil - creux >= 0.4) mieux = Math.max(mieux, pareil);
  }
  return mieux;
}

const mots = (texte: string): string[] => texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? [];

/** Ce qui a été entendu recopie ce que Jarvis était en train de dire : c'était lui. */
export function estSonEcho(entendu: string, dit: string | null): boolean {
  const siens = new Set(mots(dit ?? ''));
  const eux = mots(entendu);
  return eux.length >= 3 && eux.filter((mot) => siens.has(mot)).length / eux.length >= 0.75;
}
