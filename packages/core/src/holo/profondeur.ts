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
  loin: 'Ramène ta main près de toi, posée comme d’habitude, coude plié. La pièce aura sa taille normale ici.',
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

/**
 * Donne sa profondeur à chaque main vue par la webcam d'en face.
 *
 * Avec un réglage et la webcam de gauche : les mains des deux images sont rapprochées (la main la
 * plus à gauche de l'écran est la plus proche de la webcam de gauche, donc la plus grande dans son
 * image). Une main que la webcam de gauche ne voit pas garde sa dernière profondeur connue.
 * Jamais vue par elle : la main est supposée près de l'utilisateur, là où la pièce a sa taille normale.
 * Sans réglage : la taille de la main (moins précis).
 */
export class SuiviProfondeur {
  /** Dernière place et dernière profondeur connues, deux mains au plus. */
  private connues: { x: number; y: number; z: number }[] = [];

  constructor(private readonly rapport = 16 / 9) {}

  mains(face: readonly MainVue[], cote: readonly MainVue[] | null, reglage: ReglageProfondeur | null): { mains: MainHolo[]; precise: boolean } {
    const vues = face.filter(mainValide).slice(0, 2);
    if (!reglage || !cote) {
      return { mains: vues.map((m) => ({ ...m, z: profondeurParTaille(m, this.rapport) })), precise: false };
    }
    // Rang à l'écran (0 = la plus à gauche) ↔ rang par taille dans la webcam de gauche.
    const ordreFace = vues.map((m, i) => ({ i, x: placeMain(m) })).sort((u, v) => u.x - v.x);
    const ordreCote = cote
      .filter(mainValide)
      .slice(0, 2)
      .sort((u, v) => tailleImage(v, this.rapport) - tailleImage(u, this.rapport));
    const mains: MainHolo[] = vues.map((m) => ({ ...m, z: 0, repos: Z_LOIN }));
    const anciennes = [...this.connues];
    const suivies: { x: number; y: number; z: number }[] = [];
    ordreFace.forEach((entree, rang) => {
      // La même main qu'avant est la plus proche de sa dernière place, où qu'elle soit à l'écran.
      const { x, y } = vues[entree.i]!.points[MAJEUR_BASE]!;
      const loin = (m: { x: number; y: number }) => Math.hypot(m.x - x, m.y - y);
      const avant = anciennes.filter((m) => loin(m) < MEME_MAIN).sort((u, v) => loin(u) - loin(v))[0];
      if (avant) anciennes.splice(anciennes.indexOf(avant), 1);
      const vue = vues.length === 1 ? ordreCote[0] : ordreCote[rang];
      const z = vue ? profondeurDeuxWebcams(reglage, entree.x, placeMain(vue)) : (avant?.z ?? Z_LOIN);
      suivies.push({ x, y, z });
      mains[entree.i]!.z = z;
    });
    this.connues = [...suivies, ...anciennes].slice(0, 2);
    return { mains, precise: true };
  }
}
