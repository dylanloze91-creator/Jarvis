/**
 * Holo desk — la scène : où est la pièce par rapport à la vidéo. Pur : seulement des nombres.
 *
 * La vidéo remplit le plan z = 0 : y va de −1 (bas) à +1 (haut), x de −rapport à +rapport
 * (rapport = largeur ÷ hauteur de l'image). La caméra virtuelle regarde ce plan de face, à la
 * distance `DISTANCE_CAMERA`. Une pièce plus près (z > 0) paraît plus grande, comme la main.
 */
import type { Vec3 } from '../atelier/stl.js';
import { multiplier, perspective, regarder, type Mat4 } from '../atelier/vue3d.js';
import { fois, IDENTITE3, norme, type Mat3 } from './vecteurs.js';

/** Champ de vision vertical de la caméra virtuelle (degrés). */
export const CHAMP_HOLO = 40;
/** Distance qui fait tenir exactement le plan z = 0 (hauteur 2) dans l'écran. */
export const DISTANCE_CAMERA = 1 / Math.tan((CHAMP_HOLO * Math.PI) / 360);
/** La pièce ne s'approche ni ne s'éloigne au-delà (entre 0,8 et 1,4 fois sa taille normale). */
export const Z_MIN = -0.6;
export const Z_MAX = 0.8;
/** Avancer la main de 1 n'avance la pièce que de la moitié : elle grossit doucement. */
export const DOUCEUR_Z = 0.5;
/** Part de la hauteur de l'écran que prend la pièce au départ (son plus grand côté). */
export const PART_ECRAN_DEPART = 0.42;

/** Où est la pièce : place, rotation, et étirement de chacun de ses trois côtés. */
export interface PoseHolo {
  position: Vec3;
  rotation: Mat3;
  /** 1 = la taille fabriquée par l'atelier. */
  echelle: Vec3;
}

export const POSE_DEPART: PoseHolo = { position: [0, 0, 0], rotation: IDENTITE3, echelle: [1, 1, 1] };

/** Un point de l'image « comme à l'écran » (0 à 1) → le plan z = 0 de la scène. */
export function imageVersScene(p: { x: number; y: number }, rapport: number): [number, number] {
  return [(2 * p.x - 1) * rapport, 1 - 2 * p.y];
}

/** Un point de la scène → sa place sur le plan de l'écran (z = 0), vu par la caméra. */
export function surEcran(p: Vec3): [number, number] {
  const k = DISTANCE_CAMERA / (DISTANCE_CAMERA - p[2]);
  return [p[0] * k, p[1] * k];
}

/** L'inverse : le point de profondeur `z` qui se voit à cet endroit de l'écran. */
export function depuisEcran(ecran: [number, number], z: number): Vec3 {
  const k = (DISTANCE_CAMERA - z) / DISTANCE_CAMERA;
  return [ecran[0] * k, ecran[1] * k, z];
}

/**
 * Unités de scène par millimètre : la pièce prend `PART_ECRAN_DEPART` de la hauteur au départ,
 * qu'elle fasse 15 mm ou 250 mm (sinon une petite pièce serait impossible à attraper).
 */
export function facteurAffichage(tailleMm: Vec3): number {
  return (2 * PART_ECRAN_DEPART) / Math.max(1, tailleMm[0], tailleMm[1], tailleMm[2]);
}

/** Rayon de la pièce dans la scène (demi-diagonale de sa boîte, étirée). */
export function rayonPiece(tailleMm: Vec3, echelle: Vec3, facteur: number): number {
  return (norme([tailleMm[0] * echelle[0], tailleMm[1] * echelle[1], tailleMm[2] * echelle[2]]) / 2) * facteur;
}

/** Rayon de la pièce vu à l'écran (plus grand si elle est plus près). */
export function rayonEcran(pose: PoseHolo, tailleMm: Vec3, facteur: number): number {
  return (rayonPiece(tailleMm, pose.echelle, facteur) * DISTANCE_CAMERA) / (DISTANCE_CAMERA - pose.position[2]);
}

/** Matrice projection × vue de la caméra virtuelle, pour un écran de ce rapport. */
export function matriceCameraHolo(rapport: number): Mat4 {
  return multiplier(perspective(CHAMP_HOLO, rapport, 0.1, 50), regarder([0, 0, DISTANCE_CAMERA], [0, 0, 0], [0, 1, 0]));
}

/**
 * Matrice qui pose la pièce dans la scène : son centre (en mm) ramené à l'origine, étirée,
 * mise à l'échelle de l'écran, tournée, puis déplacée. En colonnes, comme WebGL.
 */
export function matricePiece(pose: PoseHolo, centreMm: Vec3, facteur: number): Mat4 {
  const r = pose.rotation;
  const s = fois(pose.echelle, facteur);
  const m = new Float32Array(16);
  for (let col = 0; col < 3; col += 1) {
    m[col * 4] = r[col]! * s[col]!;
    m[col * 4 + 1] = r[3 + col]! * s[col]!;
    m[col * 4 + 2] = r[6 + col]! * s[col]!;
  }
  for (let lig = 0; lig < 3; lig += 1) {
    m[12 + lig] = pose.position[lig]! - (m[lig]! * centreMm[0] + m[4 + lig]! * centreMm[1] + m[8 + lig]! * centreMm[2]);
  }
  m[15] = 1;
  return m;
}
