import { END_OF_SPEECH_RMS, type RoomNoise } from '@jarvis/core';

/**
 * Pendant un appel (carte 18b), Jarvis parle et le micro reste ouvert : sur des haut-parleurs, il s'entend. Lui couper la
 * parole demande donc une voix nettement plus forte que ce que le micro reçoit de lui depuis le début de sa phrase. Au
 * casque, il ne s'entend pas, et une voix normale suffit.
 *
 * Un « stop » dure un tiers de seconde, dont la voyelle un dixième : il se juge tout seul, par tranches de 16 ms, quelle
 * que soit la taille des trames du micro. Il compte par ses sons forts, jamais par une moyenne où le silence d'autour
 * l'efface, ni par une seconde mesure qui devrait tomber au même instant.
 *
 * Renvoi du 2 janvier : une phrase commence souvent doucement (« 12 × 14 = 168 »), et le début ne dit pas jusqu'où elle
 * monte. Les deux premières secondes, il faut donc un son bien plus fort que lui, ou aussi fort que la personne, qui vient
 * de lui parler. Rien n'est retenu de sa voix à lui d'une réponse à l'autre : une erreur le rendrait sourd à « stop ».
 */
const TRANCHE_S = 0.016;
/** Une voix basse : la moitié du niveau habituel, tant que la pièce est calme. */
const VOIX_BASSE = END_OF_SPEECH_RMS / 2;
/** Ce qui vient d'être dit, et ce qui sert à connaître sa voix à lui. */
const RECENT = Math.round(0.5 / TRANCHE_S);
const AVANT = Math.round(0.4 / TRANCHE_S);
/** Un son plus court est une touche ou un clic. */
const SON = 3;
/** Un dixième de seconde de sons forts, sur la dernière demi-seconde : quelqu'un parle. */
const ASSEZ = 6;
const PLUS_FORT = 1.6;
/** Sa voix n'est pas encore connue : au début de la phrase, puis de moins en moins jusqu'à `CONNUE`. */
const PLUS_FORT_AU_DEBUT = 5;
const CONNUE = Math.round(1.8 / TRANCHE_S);
/** La personne ne parle pas toujours aussi fort. */
const COMME_ELLE = 0.7;
/** Au début de sa phrase, un peu plus de la moitié de sa voix à elle suffit ; et un son cinq fois plus bas qu'elle n'est jamais elle. */
const PRESQUE_ELLE = 0.6;
const PAS_ELLE = 0.2;
/** Coupé, il se tait : passé ce délai (le haut-parleur, la pièce), ce qui s'entend encore n'est plus lui. */
const PLUS_LUI = Math.round(0.35 / TRANCHE_S);

const rang = (valeurs: readonly number[], part: number): number => [...valeurs].sort((a, b) => a - b)[Math.floor((valeurs.length - 1) * part)] ?? 0;

/** Le volume d'un son, tranche par tranche. */
function decouper(frame: Float32Array, sampleRate: number): number[] {
  const pas = Math.max(1, Math.round(sampleRate * TRANCHE_S));
  const volumes: number[] = [];
  for (let debut = 0; debut < frame.length; debut += pas) {
    const fin = Math.min(frame.length, debut + pas);
    let somme = 0;
    for (let i = debut; i < fin; i += 1) somme += frame[i]! * frame[i]!;
    volumes.push(Math.sqrt(somme / (fin - debut)));
  }
  return volumes;
}

/** Jusqu'où monte une voix. Ses silences feraient croire qu'elle est basse, et une touche de clavier qu'elle est forte. */
function volume(tranches: readonly number[]): number {
  const tenus = new Array<number>(tranches.length).fill(0);
  for (let i = 0; i + SON <= tranches.length; i += 1) {
    let bas = tranches[i]!;
    for (let k = i + 1; k < i + SON; k += 1) bas = Math.min(bas, tranches[k]!);
    for (let k = i; k < i + SON; k += 1) tenus[k] = Math.max(tenus[k]!, bas);
  }
  const fort = rang(tenus, 0.8);
  return rang(tenus.filter((x) => x >= fort * 0.25), 0.9);
}

export class CouperLaParole {
  private tranches: number[] = [];
  /** La phrase écoutée en ce moment, et ce qui l'a ouverte. */
  private phrase: number[] = [];
  private ouverture = 0;
  /** À quel volume la personne parle, d'après sa dernière phrase. */
  private elle = 0;

  /** Une trame du micro pendant qu'il parle. Vrai : quelqu'un parle par-dessus lui. */
  entendre(frame: Float32Array, sampleRate: number): boolean {
    let coupe = false;
    for (const volumeDit of decouper(frame, sampleRate)) {
      this.tranches.push(volumeDit);
      if (this.tranches.length > 1_600) this.tranches.shift();
      coupe ||= this.fort();
    }
    return coupe;
  }

  private fort(): boolean {
    const avant = this.tranches.length - RECENT;
    // Trop tôt pour savoir ce que le micro reçoit de lui.
    if (avant < AVANT) return false;
    // Le plus souvent, rien n'est assez fort : le reste du calcul ne sert à rien.
    const plancher = Math.max(END_OF_SPEECH_RMS, this.elle * PAS_ELLE);
    if (!this.assez(avant, plancher)) return false;
    const lui = volume(this.tranches.slice(0, avant));
    const prudent = lui * (PLUS_FORT_AU_DEBUT + (PLUS_FORT - PLUS_FORT_AU_DEBUT) * Math.min(1, (avant - AVANT) / (CONNUE - AVANT)));
    return this.assez(avant, Math.max(plancher, lui * PLUS_FORT, this.elle > 0 ? Math.min(prudent, this.elle * PRESQUE_ELLE) : prudent));
  }

  private assez(avant: number, seuil: number): boolean {
    return enSuite(this.tranches.slice(avant).map((x) => x > seuil)) >= ASSEZ;
  }

  /** Il parle, ou il vient de finir. */
  get actif(): boolean {
    return this.tranches.length > 0;
  }

  /** Une phrase est écoutée, peut-être parce que quelqu'un l'a coupé. */
  ouvrir(): void {
    this.ouverture = volume(this.tranches.slice(-RECENT));
    this.phrase = [];
    this.oublier();
  }

  /** La suite de cette phrase. Il s'est tu. */
  suivre(frame: Float32Array, sampleRate: number): void {
    this.phrase.push(...decouper(frame, sampleRate));
  }

  /** La voix a continué après qu'il s'est tu : ce n'était pas la sienne. */
  get continue(): boolean {
    // Une télé dans la pièce ne compte pas : il faut un son comparable à celui qui l'a coupé.
    const assez = Math.max(END_OF_SPEECH_RMS, this.ouverture * 0.3);
    return enSuite(this.phrase.slice(PLUS_LUI).map((x) => x > assez)) >= ASSEZ;
  }

  /** Ce qui l'a coupé était aussi fort que la personne d'habitude. */
  get commeElle(): boolean {
    return this.elle > 0 && this.ouverture >= this.elle * COMME_ELLE;
  }

  /** Cette phrase était d'elle, sans lui par-dessous : voilà à quel volume elle parle. */
  cetaitElle(): void {
    const sons = this.phrase.filter((x) => x > VOIX_BASSE);
    if (sons.length >= 2 * ASSEZ) this.elle = volume(sons);
  }

  oublier(): void {
    this.tranches = [];
  }
}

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
