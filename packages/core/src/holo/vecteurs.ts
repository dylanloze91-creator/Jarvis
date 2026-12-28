/**
 * Holo desk — petits calculs en 3D (vecteurs et rotations). Pur : seulement des nombres.
 *
 * Repère de la scène du Holo desk : x vers la droite de l'écran, y vers le haut, z vers
 * l'utilisateur. Une rotation est une matrice 3 × 3 rangée ligne par ligne (9 nombres).
 */
import type { Vec3 } from '../atelier/stl.js';

export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const IDENTITE3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function moins(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function plus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function fois(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}

export function scalaire(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function croix(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function norme(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function distance(a: Vec3, b: Vec3): number {
  return norme(moins(a, b));
}

/** Vecteur de longueur 1 ; `null` s'il est trop court pour avoir une direction. */
export function unitaire(a: Vec3): Vec3 | null {
  const n = norme(a);
  return n > 1e-9 ? [a[0] / n, a[1] / n, a[2] / n] : null;
}

/** Colonne `i` d'une rotation : l'image de l'axe `i`. */
export function colonne(m: Mat3, i: 0 | 1 | 2): Vec3 {
  return [m[i], m[3 + i]!, m[6 + i]!];
}

/** Rotation dont les colonnes sont les trois vecteurs donnés. */
export function depuisColonnes(a: Vec3, b: Vec3, c: Vec3): Mat3 {
  return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]];
}

export function produit3(a: Mat3, b: Mat3): Mat3 {
  const out: number[] = [];
  for (let l = 0; l < 3; l += 1) {
    for (let c = 0; c < 3; c += 1) {
      out.push(a[l * 3]! * b[c]! + a[l * 3 + 1]! * b[3 + c]! + a[l * 3 + 2]! * b[6 + c]!);
    }
  }
  return out as Mat3;
}

export function transposee(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

export function appliquer(m: Mat3, v: Vec3): Vec3 {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
}

/** Rotation de `degres` autour de l'axe z (vers l'utilisateur), sens inverse des aiguilles. */
export function rotationZ(degres: number): Mat3 {
  const a = (degres * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

export function rotationY(degres: number): Mat3 {
  const a = (degres * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function rotationX(degres: number): Mat3 {
  const a = (degres * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

/**
 * Rend à une matrice presque tournante ses trois axes bien droits et de longueur 1
 * (après un lissage, les axes ne sont plus tout à fait perpendiculaires).
 */
export function redresser(m: Mat3): Mat3 {
  const x = unitaire(colonne(m, 0));
  if (!x) return IDENTITE3;
  const y0 = colonne(m, 1);
  const y = unitaire(moins(y0, fois(x, scalaire(x, y0))));
  if (!y) return IDENTITE3;
  return depuisColonnes(x, y, croix(x, y));
}

/** Angle, en degrés, de la rotation qui fait passer de `a` à `b`. */
export function angleEntre(a: Mat3, b: Mat3): number {
  const r = produit3(b, transposee(a));
  const trace = r[0] + r[4] + r[8];
  return (Math.acos(Math.min(1, Math.max(-1, (trace - 1) / 2))) * 180) / Math.PI;
}
