/** Des cartes « combien de cette couleur » aux contours lissés, coins gardés. */

import type { Point } from './types.js';

/**
 * Contours de la zone où `champ` est positif, au sous-pixel près (carrés marchants).
 * Le bord de la grille est traité comme négatif : tout contour se referme.
 */
export function contoursPositifs(champ: Float32Array, width: number, height: number): Point[][] {
  const w = width + 2;
  const h = height + 2;
  const val = (x: number, y: number): number =>
    x < 1 || y < 1 || x > width || y > height ? -1 : champ[(y - 1) * width + x - 1]!;
  const points = new Map<number, Point>();
  const suivant = new Map<number, number>();
  // Une arête de la grille : 2 × sommet pour l'horizontale, +1 pour la verticale.
  const croisement = (x: number, y: number, vertical: boolean): number => {
    const cle = 2 * (y * w + x) + (vertical ? 1 : 0);
    if (!points.has(cle)) {
      const a = val(x, y);
      const b = vertical ? val(x, y + 1) : val(x + 1, y);
      const bordA = x === 0 || y === 0;
      const bordB = vertical ? y + 1 === h - 1 || x === 0 || x === w - 1 : x + 1 === w - 1 || y === 0 || y === h - 1;
      const t = bordA ? 0.5 : bordB ? 0.5 : a / (a - b);
      // Le centre de l'échantillon (i, j) est en (i + 0,5 ; j + 0,5).
      points.set(cle, vertical ? [x - 0.5, y - 0.5 + t] : [x - 0.5 + t, y - 0.5]);
    }
    return cle;
  };
  for (let y = 0; y < h - 1; y += 1)
    for (let x = 0; x < w - 1; x += 1) {
      const coins = [val(x, y) > 0, val(x + 1, y) > 0, val(x + 1, y + 1) > 0, val(x, y + 1) > 0];
      const code = coins.reduce((s, c, i) => s | (c ? 1 << i : 0), 0);
      if (code === 0 || code === 15) continue;
      const haut = (): number => croisement(x, y, false);
      const droite = (): number => croisement(x + 1, y, true);
      const bas = (): number => croisement(x, y + 1, false);
      const gauche = (): number => croisement(x, y, true);
      // Segments orientés : la zone positive reste toujours du même côté.
      const relier = (a: () => number, b: () => number): void => {
        suivant.set(a(), b());
      };
      switch (code) {
        case 1: relier(haut, gauche); break;
        case 2: relier(droite, haut); break;
        case 3: relier(droite, gauche); break;
        case 4: relier(bas, droite); break;
        case 5: relier(haut, gauche); relier(bas, droite); break;
        case 6: relier(bas, haut); break;
        case 7: relier(bas, gauche); break;
        case 8: relier(gauche, bas); break;
        case 9: relier(haut, bas); break;
        case 10: relier(droite, haut); relier(gauche, bas); break;
        case 11: relier(droite, bas); break;
        case 12: relier(gauche, droite); break;
        case 13: relier(haut, droite); break;
        case 14: relier(gauche, haut); break;
      }
    }
  const contours: Point[][] = [];
  while (suivant.size) {
    const depart = suivant.keys().next().value!;
    const contour: Point[] = [];
    let cle: number | undefined = depart;
    while (cle !== undefined && suivant.has(cle)) {
      contour.push(points.get(cle)!);
      const apres: number = suivant.get(cle)!;
      suivant.delete(cle);
      cle = apres;
    }
    if (contour.length > 2) contours.push(contour);
  }
  return contours;
}

export function aire(contour: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < contour.length; i += 1) {
    const [ax, ay] = contour[i]!;
    const [bx, by] = contour[(i + 1) % contour.length]!;
    s += ax * by - bx * ay;
  }
  return s / 2;
}

/** Douglas-Peucker sur un contour fermé : les rangs des points à garder. */
export function simplifier(contour: readonly Point[], tolerance: number): number[] {
  if (contour.length < 6) return contour.map((_, i) => i);
  let loin = 0;
  contour.forEach(([x, y], i) => {
    if (Math.hypot(x - contour[0]![0], y - contour[0]![1]) > Math.hypot(contour[loin]![0] - contour[0]![0], contour[loin]![1] - contour[0]![1])) loin = i;
  });
  const garder = new Set([0, loin]);
  const pile: [number, number][] = [[0, loin], [loin, contour.length]];
  while (pile.length) {
    const [a, b] = pile.pop()!;
    const [ax, ay] = contour[a]!;
    const [bx, by] = contour[b % contour.length]!;
    const long = Math.hypot(bx - ax, by - ay) || 1;
    let pire = tolerance;
    let index = -1;
    for (let i = a + 1; i < b; i += 1) {
      const [x, y] = contour[i]!;
      const d = Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long;
      if (d > pire) {
        pire = d;
        index = i;
      }
    }
    if (index < 0) continue;
    garder.add(index);
    pile.push([a, index], [index, b]);
  }
  return [...garder].sort((a, b) => a - b);
}

export interface Sommet {
  point: Point;
  coin: boolean;
}

/** La droite qui passe au plus près des points : un point et une direction. */
interface Droite {
  x: number;
  y: number;
  ux: number;
  uy: number;
}

function droite(points: readonly Point[]): Droite {
  const x = points.reduce((s, p) => s + p[0], 0) / points.length;
  const y = points.reduce((s, p) => s + p[1], 0) / points.length;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const p of points) {
    xx += (p[0] - x) ** 2;
    xy += (p[0] - x) * (p[1] - y);
    yy += (p[1] - y) ** 2;
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2;
  const sens = points[points.length - 1]!;
  const depart = points[0]!;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const signe = (sens[0] - depart[0]) * ux + (sens[1] - depart[1]) * uy < 0 ? -1 : 1;
  return { x, y, ux: ux * signe, uy: uy * signe };
}

/**
 * Le flou rabote les angles en quelques petits pans. Quand deux côtés droits et longs
 * se suivent de près en changeant franchement de direction, on les prolonge jusqu'à
 * leur croisement : l'angle revient. La direction de chaque côté est calculée sur tous
 * ses points, sans les bouts arrondis. Les cercles, qui tournent peu à la fois, restent ronds.
 * `pixel` = la taille d'un pixel reçu.
 */
export function retrouverAngles(contour: readonly Point[], rangs: readonly number[], pixel: number): Sommet[] {
  const n = rangs.length;
  const de = (i: number): Point => contour[rangs[((i % n) + n) % n]!]!;
  const longueur = (i: number): number => Math.hypot(de(i + 1)[0] - de(i)[0], de(i + 1)[1] - de(i)[1]);
  const cote = (i: number): Droite => {
    const debut = rangs[i]!;
    let fin = rangs[(i + 1) % n]!;
    if (fin <= debut) fin += contour.length;
    const tous = Array.from({ length: fin - debut + 1 }, (_, k) => contour[(debut + k) % contour.length]!);
    const bouts = [de(i), de(i + 1)];
    const rabot = Math.min(1.8 * pixel, longueur(i) / 3);
    const milieu = tous.filter((p) => bouts.every((b) => Math.hypot(p[0] - b[0], p[1] - b[1]) >= rabot));
    return droite(milieu.length >= 3 ? milieu : tous);
  };
  const longs = rangs.map((_, i) => i).filter((i) => longueur(i) >= 3.5 * pixel);
  const remplace = new Map<number, Point>();
  const retires = new Set<number>();
  for (let k = 0; k < longs.length; k += 1) {
    const i = longs[k]!;
    const j = longs[(k + 1) % longs.length]!;
    if (i === j) continue;
    const debut = i + 1;
    const fin = j > i ? j : j + n;
    let entreEux = 0;
    for (let m = debut; m < fin; m += 1) entreEux += longueur(m);
    if (entreEux > 6 * pixel) continue;
    const a = cote(i);
    const b = cote(j);
    const croix = a.ux * b.uy - a.uy * b.ux;
    const tour = Math.abs(Math.atan2(croix, a.ux * b.ux + a.uy * b.uy));
    if (tour < (32 * Math.PI) / 180 || tour > (165 * Math.PI) / 180) continue;
    const t = ((b.x - a.x) * b.uy - (b.y - a.y) * b.ux) / croix;
    const croisement: Point = [a.x + t * a.ux, a.y + t * a.uy];
    let loin = 0;
    for (let m = debut; m <= fin; m += 1) loin = Math.max(loin, Math.hypot(de(m)[0] - croisement[0], de(m)[1] - croisement[1]));
    if (loin > 4 * pixel) continue;
    remplace.set(debut % n, croisement);
    for (let m = debut + 1; m <= fin; m += 1) retires.add(m % n);
  }
  const restants: Sommet[] = [];
  for (let i = 0; i < n; i += 1) {
    if (retires.has(i)) continue;
    const angle = remplace.get(i);
    restants.push(angle ? { point: angle, coin: true } : { point: de(i), coin: false });
  }
  const m = restants.length;
  return restants.map((sommet, i) => {
    if (sommet.coin) return sommet;
    const a = restants[(i - 1 + m) % m]!.point;
    const p = sommet.point;
    const b = restants[(i + 1) % m]!.point;
    const u = Math.atan2(p[1] - a[1], p[0] - a[0]);
    const v = Math.atan2(b[1] - p[1], b[0] - p[0]);
    const tour = Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
    // Au milieu d'un côté droit (on ne tourne presque pas), pas de courbe non plus.
    return { point: p, coin: tour > (40 * Math.PI) / 180 || tour < (6 * Math.PI) / 180 };
  });
}

/** Un morceau du tracé : droit (`c1` absent) ou courbe de Bézier. */
export interface Morceau {
  c1?: Point;
  c2?: Point;
  fin: Point;
}

export interface Trace {
  depart: Point;
  morceaux: Morceau[];
}

/** Les angles francs restent des angles ; le reste devient une courbe qui passe par les points. */
export function adoucirTrace(sommets: readonly Sommet[]): Trace {
  const n = sommets.length;
  const points = sommets.map((s) => s.point);
  const coin = sommets.map((s) => s.coin);
  const morceaux = points.map((p, i): Morceau => {
    const j = (i + 1) % n;
    const q = points[j]!;
    // Entre deux angles, ou le long d'un grand côté qui en part : une ligne droite.
    if (coin[i] && coin[j]) return { fin: q };
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const tangente = (k: number, defaut: Point): Point => {
      if (coin[k]) return defaut;
      const a = points[(k - 1 + n) % n]!;
      const b = points[(k + 1) % n]!;
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    };
    const corde: Point = [(q[0] - p[0]) / (long || 1), (q[1] - p[1]) / (long || 1)];
    const t1 = tangente(i, corde);
    const t2 = tangente(j, corde);
    return {
      c1: [p[0] + (t1[0] * long) / 3, p[1] + (t1[1] * long) / 3],
      c2: [q[0] - (t2[0] * long) / 3, q[1] - (t2[1] * long) / 3],
      fin: q,
    };
  });
  return { depart: points[0]!, morceaux };
}

/** Le tracé redevient une suite de points, pour le remplissage. */
export function aplatir(trace: Trace): Point[] {
  const out: Point[] = [];
  let p = trace.depart;
  for (const { c1, c2, fin } of trace.morceaux) {
    if (!c1 || !c2) out.push(fin);
    else
      for (let k = 1; k <= 10; k += 1) {
        const t = k / 10;
        const m = 1 - t;
        out.push([
          m * m * m * p[0] + 3 * m * m * t * c1[0] + 3 * m * t * t * c2[0] + t * t * t * fin[0],
          m * m * m * p[1] + 3 * m * m * t * c1[1] + 3 * m * t * t * c2[1] + t * t * t * fin[1],
        ]);
      }
    p = fin;
  }
  return out;
}

export function cheminSvg(trace: Trace): string {
  const n = (v: number): string => String(Math.round(v * 100) / 100);
  const pt = (p: Point): string => `${n(p[0])} ${n(p[1])}`;
  return `M${pt(trace.depart)}${trace.morceaux.map((m) => (m.c1 && m.c2 ? `C${pt(m.c1)} ${pt(m.c2)} ${pt(m.fin)}` : `L${pt(m.fin)}`)).join('')}Z`;
}
