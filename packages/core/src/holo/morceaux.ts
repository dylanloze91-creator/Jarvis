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

/** Combien de parois du morceau le rayon parti d'un point traverse : un nombre impair, le point est dedans. */
function dedans(point: Vec3, positions: Float32Array, triangles: readonly number[]): boolean {
  // Une direction quelconque : jamais le long d'une face ni d'une arête d'une pièce ordinaire.
  const [dx, dy, dz] = [0.5773, 0.2113, 0.7887];
  let traversees = 0;
  for (const t of triangles) {
    const v = (s: number, axe: number): number => positions[t * 9 + s * 3 + axe]! - (s ? positions[t * 9 + axe]! : point[axe]!);
    const [sx, sy, sz, ex, ey, ez, fx, fy, fz] = [-v(0, 0), -v(0, 1), -v(0, 2), v(1, 0), v(1, 1), v(1, 2), v(2, 0), v(2, 1), v(2, 2)];
    const [hx, hy, hz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
    const det = ex * hx + ey * hy + ez * hz;
    if (Math.abs(det) < 1e-12) continue;
    const u = (sx * hx + sy * hy + sz * hz) / det;
    const [qx, qy, qz] = [sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex];
    const w = (dx * qx + dy * qy + dz * qz) / det;
    if (u >= 0 && w >= 0 && u + w <= 1 && (fx * qx + fy * qy + fz * qz) / det > 0) traversees += 1;
  }
  return traversees % 2 === 1;
}

/** `null` : la pièce est d'un seul tenant, trop grosse, trop morcelée, ou mal fermée (enlever un morceau laisserait un trou). */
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
  const sommets = new Map<string, { numero: number; triangle: number }>();
  const coins = new Int32Array(triangles * 3);
  for (let i = 0; i < triangles * 3; i += 1) {
    const cle = `${Math.round(positions[i * 3]! * 1000)},${Math.round(positions[i * 3 + 1]! * 1000)},${Math.round(positions[i * 3 + 2]! * 1000)}`;
    const t = Math.floor(i / 3);
    const vu = sommets.get(cle);
    if (vu) parent[racine(t)] = racine(vu.triangle);
    else sommets.set(cle, { numero: sommets.size, triangle: t });
    coins[i] = vu?.numero ?? sommets.size - 1;
  }
  // Fermé : chaque arête sert à autant de triangles dans un sens que dans l'autre.
  const aretes = new Map<number, number>();
  for (let t = 0; t < triangles; t += 1) {
    for (let k = 0; k < 3; k += 1) {
      const [a, b] = [coins[t * 3 + k]!, coins[t * 3 + ((k + 1) % 3)]!];
      if (a === b) continue;
      const cle = Math.min(a, b) * sommets.size + Math.max(a, b);
      const compte = (aretes.get(cle) ?? 0) + (a < b ? 1 : -1);
      if (compte) aretes.set(cle, compte);
      else aretes.delete(cle);
    }
  }
  if (aretes.size) return null;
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
  const parois = boites.map((): number[] => []);
  groupe.forEach((g, t) => parois[g]!.push(t));
  const pleins = boites.map((_, i) => i).filter((i) => boites[i]!.volume > 0);
  const vers = boites.map((b, i) => {
    if (b.volume > 0) return i;
    const autour = pleins.filter((p) => [0, 1, 2].every((axe) => boites[p]!.min[axe]! <= b.min[axe]! && boites[p]!.max[axe]! >= b.max[axe]!) && dedans([...positions.subarray(parois[i]![0]! * 9, parois[i]![0]! * 9 + 3)] as Vec3, positions, parois[p]!));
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
