/**
 * Holo desk — les morceaux détachés d'un fichier venu d'ailleurs (carte 08b). Enlever un morceau entier laisse les
 * autres fermés, donc imprimables : rien n'est coupé, rien n'est à refermer. Pur, sans modèle.
 */
import type { Vec3 } from '../atelier/stl.js';

/** Au-delà, le calcul figerait la fenêtre : on dit qu'on ne sait pas. */
export const MORCEAUX_MAX_TRIANGLES = 200_000;
/** Plus de morceaux que ça : du bruit dans le fichier, pas des pièces à montrer. */
export const MORCEAUX_MAX = 200;

export interface Morceaux {
  /** Le morceau de chaque triangle, dans l'ordre du fichier. */
  de: Uint8Array;
  /** Taille de chacun, en mm. */
  tailles: Vec3[];
}

/** `null` : la pièce est d'un seul tenant, trop grosse, ou trop morcelée pour le dire. */
export function morceauxDe(positions: Float32Array): Morceaux | null {
  const triangles = Math.floor(positions.length / 9);
  if (triangles < 2 || triangles > MORCEAUX_MAX_TRIANGLES) return null;
  // Deux triangles qui ont un sommet au même endroit sont du même morceau.
  const parent = Int32Array.from({ length: triangles }, (_, t) => t);
  const racine = (t: number): number => {
    let r = t;
    while (parent[r] !== r) r = parent[r] = parent[parent[r]!]!;
    return r;
  };
  const sommets = new Map<string, number>();
  for (let i = 0; i < triangles * 3; i += 1) {
    const cle = `${Math.round(positions[i * 3]! * 1000)},${Math.round(positions[i * 3 + 1]! * 1000)},${Math.round(positions[i * 3 + 2]! * 1000)}`;
    const t = Math.floor(i / 3);
    const vu = sommets.get(cle);
    if (vu === undefined) sommets.set(cle, t);
    else parent[racine(t)] = racine(vu);
  }
  const rangs = new Map<number, number>();
  const groupe = new Int32Array(triangles);
  for (let t = 0; t < triangles; t += 1) {
    const r = racine(t);
    if (!rangs.has(r)) rangs.set(r, rangs.size);
    groupe[t] = rangs.get(r)!;
  }
  if (rangs.size < 2 || rangs.size > MORCEAUX_MAX) return null;

  const boites = Array.from({ length: rangs.size }, () => ({ min: [Infinity, Infinity, Infinity] as Vec3, max: [-Infinity, -Infinity, -Infinity] as Vec3, volume: 0 }));
  for (let t = 0; t < triangles; t += 1) {
    const b = boites[groupe[t]!]!;
    const p = positions.subarray(t * 9, t * 9 + 9);
    for (let i = 0; i < 9; i += 1) {
      const axe = (i % 3) as 0 | 1 | 2;
      b.min[axe] = Math.min(b.min[axe], p[i]!);
      b.max[axe] = Math.max(b.max[axe], p[i]!);
    }
    b.volume += (p[0]! * (p[4]! * p[8]! - p[5]! * p[7]!) - p[1]! * (p[3]! * p[8]! - p[5]! * p[6]!) + p[2]! * (p[3]! * p[7]! - p[4]! * p[6]!)) / 6;
  }
  // Une surface tournée vers l'intérieur est un creux : elle suit la plus petite matière qui l'entoure.
  const pleins = boites.map((_, i) => i).filter((i) => boites[i]!.volume > 0);
  const vers = boites.map((b, i) => {
    if (b.volume > 0) return i;
    const autour = pleins.filter((p) => [0, 1, 2].every((axe) => boites[p]!.min[axe]! <= b.min[axe]! && boites[p]!.max[axe]! >= b.max[axe]!));
    return autour.sort((x, y) => boites[x]!.volume - boites[y]!.volume)[0] ?? -1;
  });
  // Un creux sans matière autour : le fichier est à l'envers ou abîmé, on ne devine pas.
  if (vers.includes(-1) || pleins.length < 2) return null;
  const numero = new Map(pleins.map((p, i) => [p, i]));
  return {
    de: Uint8Array.from(groupe, (g) => numero.get(vers[g]!)!),
    tailles: pleins.map((p) => [0, 1, 2].map((axe) => boites[p]!.max[axe]! - boites[p]!.min[axe]!) as Vec3),
  };
}

/** Les triangles qui restent sans ce morceau ; `null` : il n'existe pas, ou il ne resterait rien. */
export function sansMorceau(positions: Float32Array, morceaux: Morceaux, numero: number): Float32Array | null {
  if (!morceaux.tailles[numero] || morceaux.tailles.length < 2) return null;
  const gardes: number[] = [];
  morceaux.de.forEach((m, t) => {
    if (m !== numero) gardes.push(t);
  });
  const reste = new Float32Array(gardes.length * 9);
  gardes.forEach((t, i) => reste.set(positions.subarray(t * 9, t * 9 + 9), i * 9));
  return reste;
}

export function direMorceau(morceaux: Morceaux, numero: number): string {
  const mm = (x: number): string => String(Math.round(x * 10) / 10).replace('.', ',');
  return `morceau de ${morceaux.tailles[numero]!.map(mm).join(' × ')} mm`;
}
