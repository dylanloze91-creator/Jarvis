/** Les points de la Nuée (carte 18) : où ils sont, une fois pour toutes. Pur ; ce qui bouge est calculé par la carte graphique. */
import type { Maillage } from '@jarvis/core';

type V3 = [number, number, number];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unite = (a: V3): V3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

/** Un hasard qui rend toujours la même suite : la sphère est la même à chaque ouverture. */
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Les mêmes points dans le désordre : en dessiner une partie donne une sphère entière, moins dense (petite sphère, moins de
 * travail pour la carte graphique).
 */
export function melanger(points: Float32Array, pas: number): Float32Array {
  const h = hasard(77);
  const out = points.slice();
  for (let i = out.length / pas - 1; i > 0; i -= 1) {
    const j = Math.floor(h() * (i + 1));
    for (let k = 0; k < pas; k += 1) [out[i * pas + k], out[j * pas + k]] = [out[j * pas + k]!, out[i * pas + k]!];
  }
  return out;
}

/** La part des points à dessiner pour une sphère de `cote` pixels d'écran : la même densité à l'œil, quelle que soit la taille. */
export const partDesPoints = (cote: number): number => Math.max(0.05, Math.min(1, (cote / 640) ** 1.35));

/** La sphère, taillée à facettes comme une pierre : direction (3), rayon de la facette (1), hasard (1) par point. */
export function pointsSphere(nombre: number): Float32Array {
  const h = hasard(14);
  const plans = Array.from({ length: 30 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 30;
    const angle = i * 2.39996 + (h() - 0.5) * 0.5;
    const r = Math.sqrt(1 - y * y);
    return { n: [Math.cos(angle) * r, y, Math.sin(angle) * r] as V3, d: 0.915 + h() * 0.045 };
  });
  const out: number[] = [];
  const rangs = Math.round(Math.sqrt((nombre * Math.PI) / 4));
  for (let j = 0; j < rangs; j += 1) {
    const latitude = ((j + 0.5) / rangs - 0.5) * Math.PI;
    const parRang = Math.max(3, Math.round(2 * rangs * Math.cos(latitude)));
    for (let i = 0; i < parRang; i += 1) {
      const angle = (i / parRang) * Math.PI * 2;
      const d: V3 = [Math.cos(latitude) * Math.cos(angle), Math.sin(latitude), Math.cos(latitude) * Math.sin(angle)];
      let r = 1.02;
      for (const plan of plans) {
        const c = dot(d, plan.n);
        if (c > 0.3) r = Math.min(r, plan.d / c);
      }
      out.push(...d, r, h());
    }
  }
  return melanger(Float32Array.from(out), 5);
}

/** Des filets de poussière autour, et quelques grains flous tout près : position (3), place dans le filet, deux hasards, flou. */
export function pointsPoussiere(nombre: number): Float32Array {
  const h = hasard(29);
  const orbes = Array.from({ length: 11 }, () => ({ u: unite([h() - 0.5, h() - 0.5, h() - 0.5]), r: 1.02 + h() * 0.34, l: 1.6 + h() * 3.6, a: h() * 6.28, e: 0.02 + h() * 0.07 }));
  const out = new Float32Array(nombre * 7);
  for (let i = 0; i < nombre; i += 1) {
    const orbe = orbes[i % orbes.length]!;
    const x = unite(croix([1, 0.3, 0.2], orbe.u));
    const y = croix(orbe.u, x);
    const k = h();
    const angle = orbe.a + k * orbe.l;
    const ecart = orbe.e * (h() + h() + h() - 1.5) * (0.4 + 1.4 * Math.sin(k * 3.14));
    const haut = ecart * 1.7 * (h() - 0.5) + 0.12 * Math.sin(k * 5 + orbe.a);
    for (let axe = 0; axe < 3; axe += 1) out[i * 7 + axe] = (x[axe]! * Math.cos(angle) + y[axe]! * Math.sin(angle)) * (orbe.r + ecart) + orbe.u[axe]! * haut;
    out.set([k, h(), h(), i % 97 === 0 ? 1 : 0], i * 7 + 3);
  }
  return melanger(out, 7);
}

/** Les étincelles : position (3), deux hasards. */
export function pointsEclats(nombre: number): Float32Array {
  const h = hasard(41);
  const out: number[] = [];
  for (let i = 0; i < nombre; i += 1) {
    const y = 1 - 2 * h();
    const angle = h() * 6.28;
    const r = Math.sqrt(1 - y * y);
    const k = 0.98 + h() * h() * 0.3;
    out.push(Math.cos(angle) * r * k, y * k, Math.sin(angle) * r * k, h(), h());
  }
  return melanger(Float32Array.from(out), 5);
}

/**
 * La vraie pièce de l'atelier, en points : ses arêtes en clair, ses faces en brume. Position (3), clarté, hasard. Debout
 * (le Z de l'imprimante devient le haut), centrée, à la même taille quelle que soit la pièce.
 */
export function pointsPiece({ positions, triangles, min, max }: Maillage, nombre: number): Float32Array {
  if (triangles === 0 || nombre === 0) return new Float32Array();
  const h = hasard(9);
  const centre: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const echelle = 0.62 / (Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 || 1);
  const sommet = (i: number): V3 => [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!];
  const placer = (p: V3): V3 => [(p[0] - centre[0]) * echelle, (p[2] - centre[2]) * echelle, -(p[1] - centre[1]) * echelle];
  const cle = (p: V3): string => p.map((x) => Math.round(x * 100)).join();
  const aretes = new Map<string, { a: V3; b: V3; n: V3; vive: boolean }>();
  const aires: number[] = [];
  let aire = 0;
  for (let t = 0; t < triangles; t += 1) {
    const p = [sommet(t * 3), sommet(t * 3 + 1), sommet(t * 3 + 2)] as const;
    const brute = croix([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]);
    aire += Math.hypot(...brute) / 2;
    aires.push(aire);
    const n = unite(brute);
    for (const [i, j] of [[0, 1], [1, 2], [2, 0]] as const) {
      const [ka, kb] = [cle(p[i]), cle(p[j])];
      const nom = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const deja = aretes.get(nom);
      // Une arête vive : deux faces qui tournent de plus de 28 degrés. Seule dans son cas : un bord.
      if (deja) deja.vive = dot(deja.n, n) < 0.883;
      else aretes.set(nom, { a: p[i], b: p[j], n, vive: true });
    }
  }
  const out: number[] = [];
  const vives = [...aretes.values()].filter((one) => one.vive).map((one) => ({ ...one, l: Math.hypot(one.a[0] - one.b[0], one.a[1] - one.b[1], one.a[2] - one.b[2]) }));
  const longueur = vives.reduce((somme, one) => somme + one.l, 0) || 1;
  const surAretes = Math.round(nombre * 0.45);
  let reste = 0;
  for (const { a, b, l } of vives) {
    // Le reste passe à l'arête suivante : une pièce aux milliers de petites arêtes ne déborde pas.
    reste += (l / longueur) * surAretes;
    const k = Math.floor(reste);
    reste -= k;
    for (let i = 0; i < k; i += 1) {
      const f = (i + 0.5) / k;
      out.push(...placer([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]), 0.62, h());
    }
  }
  for (let i = 0; i < nombre - surAretes; i += 1) {
    const vise = h() * aire;
    let bas = 0;
    let haut = aires.length - 1;
    while (bas < haut) {
      const milieu = (bas + haut) >> 1;
      if (aires[milieu]! < vise) bas = milieu + 1;
      else haut = milieu;
    }
    const [p, q, r] = [sommet(bas * 3), sommet(bas * 3 + 1), sommet(bas * 3 + 2)];
    const u = Math.sqrt(h());
    const v = h();
    const melange = (axe: 0 | 1 | 2): number => p[axe] * (1 - u) + q[axe] * u * (1 - v) + r[axe] * u * v;
    out.push(...placer([melange(0), melange(1), melange(2)]), 0.13, h());
  }
  return melanger(Float32Array.from(out), 5);
}

/** Le signe du code, `{/}`, taillé dans des barres : le milieu de la sphère quand on construit une application (18c). */
export function maillageCode(): Maillage {
  const traits: Array<[number, number, number, number]> = [];
  const accolade = (sens: 1 | -1): void => {
    const x = (v: number): number => sens * v;
    traits.push([x(-52), 46, x(-70), 46], [x(-70), 46, x(-70), 9], [x(-70), 9, x(-84), 0], [x(-84), 0, x(-70), -9], [x(-70), -9, x(-70), -46], [x(-70), -46, x(-52), -46]);
  };
  accolade(1);
  accolade(-1);
  traits.push([-13, -40, 13, 40]);
  const positions: number[] = [];
  for (const [ax, az, bx, bz] of traits) {
    const [dx, dz] = [bx - ax, bz - az];
    const l = Math.hypot(dx, dz);
    const [nx, nz] = [(-dz / l) * 5, (dx / l) * 5];
    const coins = [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]] as const;
    const p = (i: number, y: number): V3 => [coins[i]![0], y, coins[i]![1]];
    const face = (a: V3, b: V3, c: V3, d: V3): void => void positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    face(p(0, -9), p(1, -9), p(2, -9), p(3, -9));
    face(p(3, 9), p(2, 9), p(1, 9), p(0, 9));
    for (let i = 0; i < 4; i += 1) face(p(i, 9), p((i + 1) % 4, 9), p((i + 1) % 4, -9), p(i, -9));
  }
  return { positions: Float32Array.from(positions), normales: new Float32Array(), triangles: positions.length / 9, min: [-89, -9, -51], max: [89, 9, 51] };
}
