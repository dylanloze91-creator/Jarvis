/**
 * Holo desk — la profondeur : la main est-elle près de l'écran ou loin ?
 *
 * Deux façons (cahier § 4) :
 *  - **une seule webcam** : la main paraît plus grande quand elle s'approche. Moins précis.
 *  - **deux webcams** : celle de gauche voit la profondeur comme un mouvement de gauche à droite.
 *    Un réglage fait une fois (« main près de l'écran, loin, à gauche, à droite ») apprend la
 *    correspondance : profondeur = a × (place dans la webcam de gauche) + b × (place dans celle d'en face) + c.
 *    Le terme en `b` corrige la perspective : une main plus près de la webcam de gauche y paraît décalée.
 *
 * Pur : seulement des nombres. Aucune image n'est gardée ; le réglage ne contient que trois nombres.
 */
import type { MainHolo } from './gestes.js';
import { MAJEUR_BASE, mainValide, tailleImage, tailleSansRotation, type MainVue } from './mains.js';

/** Profondeur de scène pour une main tout près de l'écran, et pour une main loin. */
export const Z_PRES = 0.8;
export const Z_LOIN = -1.2;
/** Taille d'une main à distance normale (part de la hauteur de l'image). */
export const TAILLE_REFERENCE = 0.18;
/** Ce que vaut, en profondeur de scène, une main vue 2,7 fois plus grande. */
export const GAIN_TAILLE = 1.1;

/** Profondeur estimée par la taille de la main dans l'image (une seule webcam). */
export function profondeurParTaille(main: MainVue, rapport = 16 / 9): number {
  const taille = Math.max(0.01, tailleSansRotation(main, rapport));
  return Math.min(Z_PRES, Math.max(Z_LOIN, GAIN_TAILLE * Math.log(taille / TAILLE_REFERENCE)));
}

export const POSITIONS_REGLAGE = ['pres', 'loin', 'gauche', 'droite'] as const;
export type PositionReglage = (typeof POSITIONS_REGLAGE)[number];

export const CONSIGNES_REGLAGE: Record<PositionReglage, string> = {
  pres: 'Main au milieu, bras tendu vers l’écran.',
  loin: 'Ramène ta main près de toi, posée comme d’habitude, coude plié.',
  gauche: 'Main à gauche, à mi-chemin entre toi et l’écran.',
  droite: 'Main à droite, à mi-chemin entre toi et l’écran.',
};

/** Où était la main dans chaque image, pour une position du réglage (0 à 1, de gauche à droite). */
export interface MesureReglage {
  position: PositionReglage;
  face: number;
  cote: number;
}

/** Le réglage enregistré : trois nombres et sa date. Rien d'autre. */
export interface ReglageProfondeur {
  a: number;
  b: number;
  c: number;
  faitLe: string;
}

/** Part de profondeur visée pour chaque position : 0 = près de l'écran, 1 = loin. */
const VISEE: Record<PositionReglage, number> = { pres: 0, loin: 1, gauche: 0.5, droite: 0.5 };

function resoudre3(m: number[][], v: number[]): [number, number, number] | null {
  const a = m.map((ligne, i) => [...ligne, v[i]!]);
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let l = col + 1; l < 3; l += 1) if (Math.abs(a[l]![col]!) > Math.abs(a[pivot]![col]!)) pivot = l;
    if (Math.abs(a[pivot]![col]!) < 1e-9) return null;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    for (let l = 0; l < 3; l += 1) {
      if (l === col) continue;
      const k = a[l]![col]! / a[col]![col]!;
      for (let c = col; c < 4; c += 1) a[l]![c]! -= k * a[col]![c]!;
    }
  }
  return [a[0]![3]! / a[0]![0]!, a[1]![3]! / a[1]![1]!, a[2]![3]! / a[2]![2]!];
}

/**
 * Calcule le réglage à partir des quatre positions (moindres carrés). Refuse, avec la raison,
 * si la webcam de gauche ne voit pas la main avancer et reculer.
 */
export function calculerReglage(mesures: readonly MesureReglage[], faitLe: string): { ok: true; reglage: ReglageProfondeur } | { ok: false; raison: string } {
  const par = new Map(mesures.map((m) => [m.position, m]));
  for (const position of POSITIONS_REGLAGE) {
    const m = par.get(position);
    if (!m || !Number.isFinite(m.face) || !Number.isFinite(m.cote)) return { ok: false, raison: 'Il manque une des quatre positions : recommence le réglage.' };
  }
  if (Math.abs(par.get('pres')!.cote - par.get('loin')!.cote) < 0.08) {
    return { ok: false, raison: 'La webcam de gauche ne voit presque pas ta main avancer et reculer. Tourne-la pour qu’elle te voie de profil, puis recommence.' };
  }
  // Moindres carrés : (XᵀX) p = Xᵀd, avec X = [cote, face, 1].
  const lignes = POSITIONS_REGLAGE.map((position) => {
    const m = par.get(position)!;
    return { x: [m.cote, m.face, 1], d: VISEE[position] };
  });
  const xtx = [0, 1, 2].map((i) => [0, 1, 2].map((j) => lignes.reduce((s, l) => s + l.x[i]! * l.x[j]!, 0)));
  const xtd = [0, 1, 2].map((i) => lignes.reduce((s, l) => s + l.x[i]! * l.d, 0));
  const p = resoudre3(xtx, xtd);
  if (!p || !p.every((n) => Number.isFinite(n))) {
    return { ok: false, raison: 'Les quatre positions sont trop proches les unes des autres : écarte-les davantage, puis recommence.' };
  }
  return { ok: true, reglage: { a: p[0], b: p[1], c: p[2], faitLe } };
}

/** Un réglage lu dans un fichier : trois nombres finis, sinon `null`. */
export function lireReglage(brut: unknown): ReglageProfondeur | null {
  if (!brut || typeof brut !== 'object') return null;
  const r = brut as Record<string, unknown>;
  if (![r.a, r.b, r.c].every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)) return null;
  return { a: r.a as number, b: r.b as number, c: r.c as number, faitLe: typeof r.faitLe === 'string' ? r.faitLe.slice(0, 40) : '' };
}

/** Profondeur de scène d'une main vue par les deux webcams. */
export function profondeurDeuxWebcams(reglage: ReglageProfondeur, face: number, cote: number): number {
  const part = Math.min(1.3, Math.max(-0.3, reglage.a * cote + reglage.b * face + reglage.c));
  return Z_PRES + (Z_LOIN - Z_PRES) * part;
}

/** Place de la main dans une image, de gauche à droite (base du majeur : le point le plus stable). */
export function placeMain(main: MainVue): number {
  return main.points[MAJEUR_BASE]!.x;
}

/** Deux images de la même main sont rapprochées en dessous de cette distance (largeur d'image). */
const MEME_MAIN = 0.3;
/** Une main qu'on ne voit plus garde sa profondeur ce temps-là. */
const OUBLI_MS = 1000;
/** La webcam de gauche corrige la profondeur en ce temps-là : assez vite pour suivre, sans saut à l'écran. */
const CORRIGER_MS = 150;
/** Revue après une plus longue absence : l'écart retrouvé se rattrape par petits pas, un par image. */
const ABSENCE_MS = 600;
const PAS_RATTRAPAGE = 0.06;
/** Une mesure à moins de cet écart d'une main connue est la sienne, pas celle d'une main qui vient d'arriver. */
const ECART_INCONNU = 0.25;
/**
 * L'écart qu'un vrai mouvement explique, entre deux mesures : un geste d'une image à l'autre, ce que la taille a vu
 * bouger (les deux échelles ne valent pas pareil), et un peu plus quand la main est restée longtemps cachée à gauche.
 */
const ECART_GESTE = 0.15;
const MARGE_TAILLE = 1.2;
const ECART_PAR_SECONDE = 0.25;
/** La taille a changé au moins de ça, et la webcam de gauche n'a presque rien vu bouger : elle regarde une main posée. */
const TAILLE_BOUGE = 0.3;
const PART_SUIVIE = 0.3;
/** Une mesure à moins de ça de la main posée, c'est encore elle. */
const MEME_PLACE = 0.15;

interface MainConnue {
  x: number;
  y: number;
  t: number;
  /** Profondeur donnée au moteur. */
  z: number;
  /** Profondeur d'après la taille, à la dernière image. */
  taille: number;
  /** Profondeur dans l'échelle du réglage. `null` : la webcam de gauche ne l'a pas encore vue. */
  mesuree: number | null;
  /** Quand la webcam de gauche l'a mesurée pour la dernière fois. */
  mesureeA: number;
  /** Profondeur d'après la taille à cette mesure-là. */
  tailleMesuree: number;
  /** Le repère : sa première mesure, la taille à ce moment-là, et ce que les mesures ont corrigé depuis. */
  depart: { mesure: number; taille: number; corrige: number } | null;
  /** Ce qui reste à rattraper, image par image. `doucement` : retrouvé après une absence. */
  reste: number;
  doucement: boolean;
  /** Une mesure qu'aucun mouvement n'explique : le repère ne change que si la suivante est au même endroit. */
  doute: number | null;
  /** Où la webcam de gauche voit une main posée, qui n'est pas celle-ci. */
  posee: number | null;
}

/**
 * Donne sa profondeur à chaque main vue par la webcam d'en face.
 *
 * Avec un réglage, les deux webcams travaillent ensemble : celle de gauche mesure, et la taille de la main en face
 * prend le relais à chaque image où celle de gauche ne la voit pas. Passer de l'une à l'autre ne fait jamais sauter
 * la profondeur : la 5.0.85 changeait d'échelle d'un coup, et la pièce rétrécissait à chaque prise.
 *
 * Celle de gauche peut aussi voir l'autre main. Trois retours sur ce point (30 décembre) : refuser une mesure « trop
 * loin » finissait toujours par refuser la bonne. Ici rien n'est refusé : un écart que le mouvement vu en face explique
 * corrige la pièce ; un écart qu'il n'explique pas, vu deux fois, change seulement le repère, et la pièce ne bouge pas.
 * Sans réglage : la taille de la main seule (moins précis).
 */
export class SuiviProfondeur {
  /** Les mains connues, deux au plus. */
  private connues: MainConnue[] = [];
  private reglage: ReglageProfondeur | null = null;
  private dernier = 0;

  constructor(private readonly rapport = 16 / 9) {}

  /** `t` : l'heure de l'image, en millisecondes. Sans elle, trente images par seconde. */
  mains(face: readonly MainVue[], cote: readonly MainVue[] | null, reglage: ReglageProfondeur | null, t = this.dernier + 33): { mains: MainHolo[]; precise: boolean } {
    const dt = Math.max(0, t - this.dernier);
    this.dernier = t;
    if (reglage !== this.reglage) {
      // Une autre échelle : la profondeur donnée continue d'où elle en était.
      this.reglage = reglage;
      for (const m of this.connues) Object.assign(m, { mesuree: null, depart: null, posee: null, doute: null, reste: 0 });
    }
    const vues = face.filter(mainValide).slice(0, 2);
    const restantes = this.connues.filter((m) => t - m.t <= OUBLI_MS);
    const suivies = vues.map((main) => {
      const { x, y } = main.points[MAJEUR_BASE]!;
      const loin = (m: MainConnue) => Math.hypot(m.x - x, m.y - y);
      // La même main qu'avant est la plus proche de sa dernière place, où qu'elle soit à l'écran.
      const avant = restantes.filter((m) => loin(m) < MEME_MAIN).sort((u, v) => loin(u) - loin(v))[0];
      if (avant) restantes.splice(restantes.indexOf(avant), 1);
      const taille = profondeurParTaille(main, this.rapport);
      const avance = avant ? taille - avant.taille : 0;
      const mesuree = avant && avant.mesuree !== null ? avant.mesuree + avance : null;
      return { x, y, t, taille, z: avant ? avant.z + avance : taille, mesuree, mesureeA: avant?.mesureeA ?? t, tailleMesuree: avant?.tailleMesuree ?? taille, depart: avant?.depart ?? null, reste: avant?.reste ?? 0, doucement: avant?.doucement ?? false, doute: avant?.doute ?? null, posee: avant?.posee ?? null, neuve: !avant };
    });
    if (reglage && cote) {
      const mesures = this.apparier(suivies, cote, reglage);
      suivies.forEach((m, i) => {
        const mesure = mesures[i];
        if (mesure === undefined || (m.posee !== null && Math.abs(mesure - m.posee) < MEME_PLACE)) return;
        const depuis = Math.max(0, t - m.mesureeA);
        const ecart = m.mesuree === null ? 0 : mesure - m.mesuree;
        const explique = ECART_GESTE + MARGE_TAILLE * Math.abs(m.taille - m.tailleMesuree) + ECART_PAR_SECONDE * Math.min(1, depuis / 1000);
        const inexplique = Math.abs(ecart) > explique;
        if (inexplique && (m.doute === null || Math.abs(mesure - m.doute) > ECART_GESTE)) {
          // Une image abîmée de temps en temps (vu sur une vraie webcam) : elle ne compte pas du tout.
          m.doute = mesure;
          return;
        }
        m.doute = null;
        m.mesuree = mesure;
        m.mesureeA = t;
        m.tailleMesuree = m.taille;
        m.posee = null;
        if (!m.depart || inexplique) {
          m.depart = { mesure, taille: m.taille, corrige: 0 };
          if (m.neuve) m.z = mesure;
          return;
        }
        m.reste += ecart;
        m.doucement = depuis > ABSENCE_MS || (m.doucement && Math.abs(m.reste) > PAS_RATTRAPAGE);
        m.depart = { ...m.depart, corrige: m.depart.corrige + ecart };
        const bouge = m.taille - m.depart.taille;
        if (Math.abs(bouge) > TAILLE_BOUGE && (mesure - m.depart.mesure) * Math.sign(bouge) < PART_SUIVIE * Math.abs(bouge)) {
          // Une main posée : ce qu'elle avait retenu est rendu, et la taille continue seule.
          m.reste -= m.depart.corrige;
          m.doucement = true;
          m.posee = mesure;
          m.mesuree = m.depart = null;
        }
      });
    }
    for (const m of suivies) {
      const entier = m.reste * (1 - Math.exp(-Math.min(130, dt) / CORRIGER_MS));
      const pas = m.doucement ? Math.sign(entier) * Math.min(PAS_RATTRAPAGE, Math.abs(entier)) : entier;
      m.reste -= pas;
      m.z += pas;
    }
    this.connues = [...suivies, ...restantes].slice(0, 2);
    return { mains: vues.map((main, i) => ({ ...main, z: suivies[i]!.z })), precise: Boolean(reglage && cote) };
  }

  /**
   * Quelle main de la webcam de gauche est laquelle ? Celle qui prolonge le mieux la profondeur déjà connue. Tant
   * que rien n'est connu : la plus à gauche de l'écran est la plus près de cette webcam, donc la plus grande.
   */
  private apparier(suivies: readonly { x: number; mesuree: number | null; posee: number | null }[], cote: readonly MainVue[], reglage: ReglageProfondeur): (number | undefined)[] {
    const autres = cote
      .filter(mainValide)
      .slice(0, 2)
      .sort((u, v) => tailleImage(v, this.rapport) - tailleImage(u, this.rapport))
      .map(placeMain);
    const rangs = suivies.map((m) => suivies.filter((n) => n.x < m.x).length);
    const z = (i: number, j: number | undefined) => (j === undefined || autres[j] === undefined ? undefined : profondeurDeuxWebcams(reglage, suivies[i]!.x, autres[j]));
    const choix = suivies.length === 2 ? [rangs, rangs.map((r) => 1 - r)] : suivies.length === 1 ? [[0], [1]] : [];
    const possibles = choix.map((c) => c.map((j, i) => z(i, j))).filter((c) => c.some((v) => v !== undefined));
    const posee = (v: number, i: number) => (suivies[i]!.posee !== null && Math.abs(v - suivies[i]!.posee!) < MEME_PLACE ? 1 : 0);
    const ecart = (c: (number | undefined)[]) => c.reduce<number>((s, v, i) => s + (v === undefined ? 0 : posee(v, i) + (suivies[i]!.mesuree === null ? ECART_INCONNU : Math.abs(v - suivies[i]!.mesuree!))), 0);
    return possibles.sort((u, v) => ecart(u) - ecart(v))[0] ?? [];
  }
}
