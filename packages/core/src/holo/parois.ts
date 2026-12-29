/**
 * Holo desk — les parois intérieures et extérieures d'une pièce, d'après sa seule forme (STL).
 *
 * Un point de la surface est « à l'intérieur » quand la pièce l'entoure : dans l'un des trois plans
 * (à plat, de face, de côté), plus de la moitié des directions qui partent de lui dans le vide
 * retombent sur la pièce. Le fond d'un plateau large est entouré par ses bords, un trou l'est par
 * lui-même, le dessous d'un rebord ne l'est pas.
 *
 * Deux morceaux séparés (une boîte et son couvercle côte à côte) sont regardés chacun à part.
 * Une face plate faite de plusieurs triangles reçoit une seule réponse : pas de paroi bicolore.
 * Pur, rien n'est modifié : ces couleurs ne servent qu'à l'affichage. Unités : mm.
 */
import type { Maillage } from '../atelier/stl.js';

/** Directions regardées dans chaque plan. */
const DIRECTIONS = 16;
/** Points regardés au plus par face plate. */
const POINTS_MAX = 9;
/** Triangles au plus par feuille de l'arbre. */
const FEUILLE = 4;
/** Au-delà, le calcul prendrait trop longtemps. */
export const PAROIS_TRIANGLES_MAX = 150_000;

/** Arbre de boîtes : savoir vite si une demi-droite touche la pièce. */
class Arbre {
  private readonly ordre: Uint32Array;
  /** Par nœud : la boîte (6), puis début et nombre de triangles (feuille), ou l'enfant droit et 0. */
  private readonly boites: number[] = [];
  private readonly infos: number[] = [];
  private readonly pile = new Int32Array(128);

  constructor(private readonly p: Float32Array, triangles: readonly number[]) {
    this.ordre = Uint32Array.from(triangles);
    this.construire(0, triangles.length);
  }

  private construire(debut: number, fin: number): void {
    const noeud = this.infos.length / 2;
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = debut; i < fin; i += 1) {
      const o = this.ordre[i]! * 9;
      for (let k = 0; k < 9; k += 1) {
        const v = this.p[o + k]!;
        if (v < b[k % 3]!) b[k % 3] = v;
        if (v > b[(k % 3) + 3]!) b[(k % 3) + 3] = v;
      }
    }
    this.boites.push(...b);
    this.infos.push(debut, fin - debut);
    if (fin - debut <= FEUILLE) return;
    const cotes = [b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!];
    const axe = cotes.indexOf(Math.max(...cotes));
    const milieu = (t: number) => this.p[t * 9 + axe]! + this.p[t * 9 + 3 + axe]! + this.p[t * 9 + 6 + axe]!;
    this.ordre.subarray(debut, fin).sort((x, y) => milieu(x) - milieu(y));
    const coupe = (debut + fin) >> 1;
    this.construire(debut, coupe);
    this.infos[noeud * 2] = this.infos.length / 2;
    this.infos[noeud * 2 + 1] = 0;
    this.construire(coupe, fin);
  }

  touche(o: readonly number[], d: readonly number[]): boolean {
    const { p, boites, infos, pile } = this;
    let haut = 0;
    pile[haut++] = 0;
    while (haut > 0) {
      const noeud = pile[--haut]!;
      let entree = 0;
      let sortie = Infinity;
      for (let a = 0; a < 3 && entree <= sortie; a += 1) {
        const bas = boites[noeud * 6 + a]! - 1e-4;
        const fin = boites[noeud * 6 + 3 + a]! + 1e-4;
        if (Math.abs(d[a]!) < 1e-12) {
          if (o[a]! < bas || o[a]! > fin) sortie = -1;
          continue;
        }
        const t1 = (bas - o[a]!) / d[a]!;
        const t2 = (fin - o[a]!) / d[a]!;
        entree = Math.max(entree, Math.min(t1, t2));
        sortie = Math.min(sortie, Math.max(t1, t2));
      }
      if (entree > sortie) continue;
      const nombre = infos[noeud * 2 + 1]!;
      if (nombre === 0) {
        pile[haut++] = noeud + 1;
        pile[haut++] = infos[noeud * 2]!;
        continue;
      }
      for (let i = infos[noeud * 2]!, fin = i + nombre; i < fin; i += 1) if (this.triangle(p, this.ordre[i]! * 9, o, d)) return true;
    }
    return false;
  }

  /** Möller et Trumbore : la demi-droite traverse-t-elle ce triangle ? */
  private triangle(p: Float32Array, k: number, o: readonly number[], d: readonly number[]): boolean {
    const ax = p[k]!, ay = p[k + 1]!, az = p[k + 2]!;
    const ux = p[k + 3]! - ax, uy = p[k + 4]! - ay, uz = p[k + 5]! - az;
    const vx = p[k + 6]! - ax, vy = p[k + 7]! - ay, vz = p[k + 8]! - az;
    const hx = d[1]! * vz - d[2]! * vy, hy = d[2]! * vx - d[0]! * vz, hz = d[0]! * vy - d[1]! * vx;
    const det = ux * hx + uy * hy + uz * hz;
    if (Math.abs(det) < 1e-12) return false;
    const sx = o[0]! - ax, sy = o[1]! - ay, sz = o[2]! - az;
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < -1e-6 || u > 1 + 1e-6) return false;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
    const v = (d[0]! * qx + d[1]! * qy + d[2]! * qz) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) return false;
    return (vx * qx + vy * qy + vz * qz) / det > 1e-5;
  }
}

/** Triangles reliés par un sommet ; `plates` : et tournés du même côté (une face plate), sinon un morceau entier. */
function groupes(m: Maillage, plates: boolean): number[][] {
  const parent = Int32Array.from({ length: m.triangles }, (_, i) => i);
  const racine = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] = parent[parent[r]!]!;
    return r;
  };
  const vus = new Map<string, number>();
  for (let t = 0; t < m.triangles; t += 1) {
    const o = t * 9;
    const n = [m.normales[o]!, m.normales[o + 1]!, m.normales[o + 2]!];
    const plan = plates ? n.map((v) => Math.round(v * 200) + 0).join(',') : '';
    for (let s = 0; s < 3; s += 1) {
      const point = [0, 1, 2].map((a) => Math.round(m.positions[o + s * 3 + a]! * 1000) + 0).join(',');
      const cle = `${plan}|${point}`;
      const autre = vus.get(cle);
      if (autre === undefined) vus.set(cle, t);
      else parent[racine(t)] = racine(autre);
    }
  }
  const faces = new Map<number, number[]>();
  for (let t = 0; t < m.triangles; t += 1) {
    const r = racine(t);
    const face = faces.get(r);
    if (face) face.push(t);
    else faces.set(r, [t]);
  }
  return [...faces.values()];
}

const PLANS = [[0, 1], [0, 2], [1, 2]] as const;
const RAYONS = PLANS.map(([a, b]) =>
  Array.from({ length: DIRECTIONS }, (_, i) => {
    const angle = ((i + 0.37) / DIRECTIONS) * 2 * Math.PI;
    const d = [0, 0, 0];
    d[a] = Math.cos(angle);
    d[b] = Math.sin(angle);
    return d;
  }),
);

function entoure(arbre: Arbre, point: readonly number[], n: readonly number[]): boolean {
  return RAYONS.some((rayons) => {
    // Seules comptent les directions qui partent dans le vide, pas celles qui rentrent dans la matière.
    const libres = rayons.filter((d) => d[0]! * n[0]! + d[1]! * n[1]! + d[2]! * n[2]! > -1e-6);
    let bloquees = 0;
    for (let i = 0; i < libres.length; i += 1) {
      if (arbre.touche(point, libres[i]!)) bloquees += 1;
      if (bloquees * 2 > libres.length) return true;
      if ((bloquees + libres.length - i - 1) * 2 <= libres.length) return false;
    }
    return false;
  });
}

/** Un nombre par triangle : 1 = paroi intérieure, 0 = extérieure. `null` : pièce trop détaillée. */
export function paroisInterieures(maillage: Maillage): Uint8Array | null {
  if (maillage.triangles > PAROIS_TRIANGLES_MAX) return null;
  const dedans = new Uint8Array(maillage.triangles);
  if (maillage.triangles === 0) return dedans;
  const { positions: p, normales } = maillage;
  const arbres: Arbre[] = [];
  for (const morceau of groupes(maillage, false)) {
    const arbre = new Arbre(p, morceau);
    for (const t of morceau) arbres[t] = arbre;
  }
  const cote = Math.max(...[0, 1, 2].map((a) => maillage.max[a]! - maillage.min[a]!));
  const recul = Math.min(0.05, cote / 1000);
  const aire = (t: number): number => {
    const o = t * 9;
    const u = [0, 1, 2].map((a) => p[o + 3 + a]! - p[o + a]!);
    const v = [0, 1, 2].map((a) => p[o + 6 + a]! - p[o + a]!);
    return Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2;
  };
  for (const face of groupes(maillage, true)) {
    // Les plus grands triangles d'abord ; chacun compte pour sa surface.
    const choisis = face
      .map((t) => ({ t, aire: aire(t) }))
      .sort((x, y) => y.aire - x.aire)
      .slice(0, POINTS_MAX);
    const parTriangle = choisis.length >= 4 ? 1 : 4;
    let pour = 0;
    let total = 0;
    for (const { t, aire: poids } of choisis) {
      const o = t * 9;
      const n = [normales[o]!, normales[o + 1]!, normales[o + 2]!];
      for (let k = 0; k < parTriangle; k += 1) {
        // Le milieu, puis un point vers chaque coin.
        const w = [0, 1, 2].map((s) => (k === 0 ? 1 / 3 : k - 1 === s ? 0.8 : 0.1));
        const point = [0, 1, 2].map((a) => w[0]! * p[o + a]! + w[1]! * p[o + 3 + a]! + w[2]! * p[o + 6 + a]! + n[a]! * recul);
        total += poids;
        if (entoure(arbres[t]!, point, n)) pour += poids;
      }
    }
    if (pour * 2 > total) for (const t of face) dedans[t] = 1;
  }
  return dedans;
}
