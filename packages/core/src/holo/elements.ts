/**
 * Holo desk — montrer une partie de la pièce et l'enlever (carte 08b).
 *
 * Une pièce de l'atelier sait ce qu'elle porte : ses ouvertures et ses ajouts (plots, rebord, nervure…).
 * Chacun est retrouvé d'après les formes que son gabarit dessine, sans relancer OpenSCAD. Le reste de la
 * pièce est sa forme de base : elle ne peut pas s'en passer. Pur, sans modèle.
 */
import { ajoutsDe, avecAjouts, direAjout, placerAjouts } from '../atelier/ajouts.js';
import { avecDecoupes, decoupesDe, direDecoupe, placerDecoupes } from '../atelier/decoupes.js';
import type { Valeurs } from '../atelier/gabarits.js';
import { plier } from '../atelier/lecture.js';
import type { Vec3 } from '../atelier/stl.js';
import { placeScad, type BoiteMm } from './placeScad.js';
import { DISTANCE_CAMERA, type PoseHolo } from './scene.js';

export interface ElementPiece {
  /** « decoupe:0 », « ajout:2 » : son rang dans les mesures de la pièce. */
  id: string;
  /** Comme on le dit : « trou de 8 mm à l'avant ». */
  nom: string;
  boites: BoiteMm[];
}

const boitesDe = (scad: readonly string[]): BoiteMm[] | null => {
  const boites = scad.map(placeScad);
  return boites.length && boites.every((b) => b !== null) ? boites.flat() : null;
};

/** Les pièces dont l'atelier garde les ouvertures et les ajouts un par un. */
const AVEC_ELEMENTS = new Set(['boite', 'bac', 'boite_couvercle', 'socle', 'entretoise', 'cale']);

/** Pourquoi l'endroit montré ne s'enlève pas, quand ce n'est aucun élément connu. */
export function pourquoiPas(gabaritId: string, valeurs: Valeurs): string {
  if (!AVEC_ELEMENTS.has(gabaritId)) return HOLO_PARTIE_MODELE;
  return elementsDe(gabaritId, valeurs).length < decoupesDe(valeurs).length + ajoutsDe(valeurs).length ? HOLO_PARTIE_INCERTAINE : HOLO_PARTIE_DE_BASE;
}

/** Ce qui peut s'enlever d'une pièce de l'atelier. Un élément dont la place n'est pas sûre n'y est pas. */
export function elementsDe(gabaritId: string, valeurs: Valeurs): ElementPiece[] {
  const elements: ElementPiece[] = [];
  const creux = ['boite', 'bac', 'boite_couvercle'].includes(gabaritId);
  decoupesDe(valeurs).forEach((decoupe, rang) => {
    const places = placerDecoupes(gabaritId, '', valeurs, [decoupe]);
    const boites = places.erreurs.length ? null : boitesDe(places.scad);
    if (boites) elements.push({ id: `decoupe:${rang}`, nom: direDecoupe(decoupe, creux), boites });
  });
  const ajouts = ajoutsDe(valeurs);
  if (!ajouts.length) return elements;
  const tout = placerAjouts(gabaritId, valeurs);
  const formes = [...tout.plus, ...tout.moins];
  ajouts.forEach((ajout, rang) => {
    const seul = placerAjouts(gabaritId, avecAjouts(valeurs, [ajout]));
    const sans = placerAjouts(gabaritId, avecAjouts(valeurs, ajouts.filter((_, i) => i !== rang)));
    const autres = [...sans.plus, ...sans.moins];
    // Dessiné pareil seul et avec les autres, ou bien les autres ne bougent pas sans lui : ses formes sont sûres.
    let siennes = [...seul.plus, ...seul.moins];
    if (!siennes.length || !siennes.every((forme) => formes.includes(forme))) siennes = autres.every((forme) => formes.includes(forme)) ? formes.filter((forme) => !autres.includes(forme)) : [];
    const boites = boitesDe(siennes);
    if (boites) elements.push({ id: `ajout:${rang}`, nom: direAjout(ajout), boites });
  });
  return elements;
}

/** Un trou se dit aussi « ouverture » ou « fenêtre » ; une carte et un écran ne sont pas dans tous les noms. */
const motsDecoupe = ['trou', 'ouverture', 'fenetre'];

/**
 * Ce qui bouge en plus quand un ajout s'en va (sans rebord, les bossages montent plus haut) ; `null` : rien d'autre.
 * L'atelier redessine la pièce entière : ce qu'il adapte est dit.
 */
export function changeAussi(gabaritId: string, valeurs: Valeurs, id: string): string | null {
  const sans = pieceSansElement(valeurs, id);
  if (!sans || !id.startsWith('ajout:')) return null;
  const formes = (v: Valeurs): string[] => (({ plus, moins }) => [...plus, ...moins])(placerAjouts(gabaritId, v));
  const avant = new Set(formes(valeurs));
  const dits = [
    formes(sans.valeurs).some((forme) => !avant.has(forme)) ? 'les autres ajouts se sont adaptés' : '',
    gabaritId === 'boite_couvercle' && ajoutsDe(valeurs)[Number(id.split(':')[1])]?.genre === 'rebord' ? 'le couvercle a changé aussi' : '',
  ].filter(Boolean);
  return dits.length ? `Attention : ${dits.join(', et ')}, regarde la pièce.` : null;
}

/** Les mesures de la pièce sans cet élément, et les mots qui le nomment ; `null` : il n'existe pas. */
export function pieceSansElement(valeurs: Valeurs, id: string): { valeurs: Valeurs; nom: string; mots: string[] } | null {
  const [genre, rang] = [id.split(':')[0], Number(id.split(':')[1])];
  if (genre === 'decoupe') {
    const liste = decoupesDe(valeurs);
    return liste[rang] ? { valeurs: avecDecoupes(valeurs, liste.filter((_, i) => i !== rang)), nom: direDecoupe(liste[rang]), mots: motsDecoupe } : null;
  }
  if (genre === 'ajout') {
    const liste = ajoutsDe(valeurs);
    return liste[rang] ? { valeurs: avecAjouts(valeurs, liste.filter((_, i) => i !== rang)), nom: direAjout(liste[rang]), mots: liste[rang].genre === 'composant' ? ['carte', 'ecran'] : [] } : null;
  }
  return null;
}

/** Combien de parties de la pièce portent ce nom (« trou », « rebord »). */
export function combienDe(valeurs: Valeurs, mot: string): number {
  const ids = [...decoupesDe(valeurs).map((_, i) => `decoupe:${i}`), ...ajoutsDe(valeurs).map((_, i) => `ajout:${i}`)];
  return ids.filter((id) => {
    const sans = pieceSansElement(valeurs, id);
    return sans && (sans.mots.includes(mot) || plier(sans.nom).includes(mot));
  }).length;
}

// ── viser ──────────────────────────────────────────────────────────────────────────────────────

export interface Rayon {
  origine: Vec3;
  sens: Vec3;
}

/** L'œil de la caméra virtuelle vers ce point de l'écran (`imageVersScene`), dans le repère de la pièce, en mm. */
export function rayonPiece3d(ecran: [number, number], pose: PoseHolo, centreMm: Vec3, facteur: number): Rayon {
  const r = pose.rotation;
  // Scène → pièce : on enlève la place, on tourne à l'envers, on enlève l'étirement.
  const versPiece = (p: Vec3, point: boolean): Vec3 => {
    const q = point ? p.map((x, i) => x - pose.position[i]!) : p;
    return [0, 1, 2].map((col) => (r[col]! * q[0]! + r[3 + col]! * q[1]! + r[6 + col]! * q[2]!) / (pose.echelle[col]! * facteur) + (point ? centreMm[col]! : 0)) as Vec3;
  };
  return { origine: versPiece([0, 0, DISTANCE_CAMERA], true), sens: versPiece([ecran[0], ecran[1], -DISTANCE_CAMERA], false) };
}

/** Où le rayon entre dans le pavé ; `null` : il passe à côté. */
function entree(rayon: Rayon, { min, max }: BoiteMm): number | null {
  let [debut, fin] = [0, Infinity];
  for (let i = 0; i < 3; i += 1) {
    const [o, s] = [rayon.origine[i]!, rayon.sens[i]!];
    if (Math.abs(s) < 1e-12) {
      if (o < min[i]! || o > max[i]!) return null;
      continue;
    }
    const [a, b] = [(min[i]! - o) / s, (max[i]! - o) / s];
    debut = Math.max(debut, Math.min(a, b));
    fin = Math.min(fin, Math.max(a, b));
  }
  return debut <= fin ? debut : null;
}

/** La première paroi rencontrée (distance et triangle) : trois points par triangle, comme dans `Maillage.positions`. */
export function premiereParoi(rayon: Rayon, p: Float32Array): { t: number; triangle: number } | null {
  const [ox, oy, oz] = rayon.origine;
  const [dx, dy, dz] = rayon.sens;
  let pres = Infinity;
  let triangle = -1;
  for (let i = 0; i + 8 < p.length; i += 9) {
    const [ax, ay, az] = [p[i]!, p[i + 1]!, p[i + 2]!];
    const [ex, ey, ez] = [p[i + 3]! - ax, p[i + 4]! - ay, p[i + 5]! - az];
    const [fx, fy, fz] = [p[i + 6]! - ax, p[i + 7]! - ay, p[i + 8]! - az];
    const [hx, hy, hz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
    const det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-12) continue;
    const [sx, sy, sz] = [ox - ax, oy - ay, oz - az];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex];
    const v = (dx * qx + dy * qy + dz * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) / det;
    if (t > 0 && t < pres) [pres, triangle] = [t, i / 9];
  }
  return triangle < 0 ? null : { t: pres, triangle };
}

const taille = ({ min, max }: BoiteMm): number => (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]);

/** Ce que le doigt montre : un élément, la forme de base de la pièce (`base`), ou rien (`null`, à côté). */
export function viser(rayon: Rayon, positions: Float32Array, elements: readonly ElementPiece[], piece: BoiteMm): ElementPiece | 'base' | null {
  const paroi = premiereParoi(rayon, positions)?.t ?? Infinity;
  // Un trou se montre au travers : ce qui compte est l'entrée dans sa forme, coupée au bord de la pièce.
  const marge = 0.5 / Math.max(1e-9, Math.hypot(...rayon.sens));
  // Le plus près de l'œil ; à la même place, le plus petit (le trou d'un plot avant le plot).
  let choisi: { element: ElementPiece; t: number; volume: number } | null = null;
  for (const element of elements) {
    for (const boite of element.boites) {
      const coupee: BoiteMm = { min: boite.min.map((x, i) => Math.max(x, piece.min[i]!)) as Vec3, max: boite.max.map((x, i) => Math.min(x, piece.max[i]!)) as Vec3 };
      if (coupee.min.some((x, i) => x > coupee.max[i]!)) continue;
      const t = entree(rayon, coupee);
      if (t === null || t > paroi + marge) continue;
      const volume = taille(coupee);
      if (!choisi || t < choisi.t - marge || (t <= choisi.t + marge && volume < choisi.volume)) choisi = { element, t, volume };
    }
  }
  return choisi?.element ?? (Number.isFinite(paroi) ? 'base' : null);
}

/** Les triangles de l'élément, pour l'allumer. */
export function trianglesDe(element: ElementPiece, positions: Float32Array): boolean[] {
  return Array.from({ length: Math.floor(positions.length / 9) }, (_, t) =>
    element.boites.some(({ min, max }) => [0, 1, 2].every((axe) => [0, 3, 6].every((s) => positions[t * 9 + s + axe]! >= min[axe]! - 0.05 && positions[t * 9 + s + axe]! <= max[axe]! + 0.05))),
  );
}

/** Ce qui est montré doit le rester un instant pour s'allumer, puis reste allumé le temps de le dire. */
export const ZONE_ALLUME_MS = 300;
export const ZONE_GARDE_MS = 8_000;

export class ZoneMontree {
  private vise: { id: string | null; depuis: number } = { id: null, depuis: 0 };
  private allumee: { id: string; vueA: number } | null = null;

  /** `id` : ce que le doigt montre à cette image ; `null` : à côté de la pièce ; `undefined` : aucun doigt ne montre. */
  etape(id: string | null | undefined, t: number): string | null {
    if (id === undefined) {
      this.vise = { id: null, depuis: t };
      if (this.allumee && t - this.allumee.vueA > ZONE_GARDE_MS) this.allumee = null;
      return this.allumee?.id ?? null;
    }
    if (id !== this.vise.id) this.vise = { id, depuis: t };
    if (this.allumee?.id === id) this.allumee!.vueA = t;
    else if (t - this.vise.depuis >= ZONE_ALLUME_MS) this.allumee = id === null ? null : { id, vueA: t };
    return this.allumee?.id ?? null;
  }

  oublier(): void {
    this.vise = { id: null, depuis: 0 };
    this.allumee = null;
  }
}

export const HOLO_QUELLE_PARTIE = 'Quelle partie ? Montre-la avec le majeur, les autres doigts repliés : elle s’allume, puis redis-le-moi.';
export const HOLO_PARTIE_DE_BASE = 'Ça, c’est la forme même de la pièce : elle ne peut pas s’en passer. Je n’ai rien changé.';
export const HOLO_PARTIE_INCERTAINE = 'Je ne suis pas sûr de la partie que tu montres : je préfère ne rien enlever. Dis-moi son nom, par exemple « enlève le rebord ».';
export const HOLO_PARTIE_MODELE = 'Sur ce modèle de pièce, je ne sais pas enlever une partie en la montrant. Je n’ai rien changé.';
export const HOLO_PARTIE_IMPORTEE = 'Sur un fichier venu d’ailleurs, je ne sais enlever qu’un morceau détaché et bien fermé, et je n’en vois pas ici. Je n’ai rien changé.';
