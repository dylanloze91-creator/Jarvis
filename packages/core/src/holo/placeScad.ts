/**
 * Holo desk — où est une forme écrite par l'atelier (carte 08b), sans relancer OpenSCAD.
 *
 * Un petit lecteur du langage de dessin : chaque déplacement s'applique à tout ce qu'il contient, aussi imbriqué
 * soit-il. Une instruction inconnue, une rotation de travers ou un texte mal formé rend `null` : la place n'est
 * jamais devinée. Le résultat est une liste de pavés, assez justes pour savoir ce que le doigt montre. Pur.
 */
import type { Vec3 } from '../atelier/stl.js';

/** Un pavé, en mm, dans le repère de la pièce. */
export interface BoiteMm {
  min: Vec3;
  max: Vec3;
}

type Valeur = number | boolean | Valeur[];
type Args = Record<string, Valeur | undefined>;
type Matrice = number[][];

/** Une forme non reconnue. */
class Inconnue extends Error {}

const nombre = (v: Valeur | undefined, defaut?: number): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (v === undefined && defaut !== undefined) return defaut;
  throw new Inconnue();
};
const liste = (v: Valeur | undefined, taille: number): number[] => {
  const l = Array.isArray(v) ? v.map((x) => nombre(x)) : Array.from({ length: taille }, () => nombre(v));
  if (l.length !== taille) throw new Inconnue();
  return l;
};

export const autour = (boites: readonly BoiteMm[]): BoiteMm => ({
  min: [0, 1, 2].map((i) => Math.min(...boites.map((b) => b.min[i]!))) as Vec3,
  max: [0, 1, 2].map((i) => Math.max(...boites.map((b) => b.max[i]!))) as Vec3,
});

/** Déplace un pavé. De travers (ni 90° ni 180°), son pavé serait trop grand : refusé. */
function deplacer(m: Matrice, b: BoiteMm): BoiteMm {
  for (const l of m) if (l.slice(0, 3).filter((x) => Math.abs(x) > 1e-6).length !== 1) throw new Inconnue();
  const coins = [b.min, b.max].map((p) => m.map((l) => l[0]! * p[0] + l[1]! * p[1] + l[2]! * p[2] + l[3]!));
  return autour(coins.map((p) => ({ min: p as Vec3, max: p as Vec3 })));
}

const tournee = (degres: Valeur | undefined): Matrice => {
  const [x, y, z] = (Array.isArray(degres) ? liste(degres, 3) : [0, 0, nombre(degres)]).map((d) => (d * Math.PI) / 180) as Vec3;
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, 0],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, 0],
    [-sy, cy * sx, cy * cx, 0],
  ];
};

/** Rayon du plus large bout : `d`, `r`, `d1`/`d2`, `r1`/`r2`. */
const rayon = (a: Args): number => {
  if (a.d !== undefined) return nombre(a.d) / 2;
  if (a.d1 !== undefined || a.d2 !== undefined) return Math.max(nombre(a.d1), nombre(a.d2)) / 2;
  if (a.r1 !== undefined || a.r2 !== undefined) return Math.max(nombre(a.r1), nombre(a.r2));
  return nombre(a.r ?? a[0]);
};

/** Un pavé percé de part en part : quatre bandes autour du trou. Au milieu d'un cadre, il n'y a rien à montrer. */
function percer(pave: BoiteMm, trous: readonly BoiteMm[]): BoiteMm[] {
  for (const axe of [2, 1, 0] as const) {
    let vide = pave.min[axe];
    for (const t of [...trous].sort((a, b) => a.min[axe] - b.min[axe])) if (t.min[axe] <= vide + 0.05) vide = Math.max(vide, t.max[axe]);
    if (vide < pave.max[axe] - 0.05) continue;
    const [u, v] = ([0, 1, 2] as const).filter((i) => i !== axe) as [0 | 1 | 2, 0 | 1 | 2];
    const trou = { min: [0, 1, 2].map((i) => Math.max(...trous.map((t) => t.min[i]!))), max: [0, 1, 2].map((i) => Math.min(...trous.map((t) => t.max[i]!))) };
    if (![u, v].every((i) => trou.min[i]! < trou.max[i]! && trou.min[i]! > pave.min[i] && trou.max[i]! < pave.max[i])) continue;
    return [u, v].flatMap((i) => {
      const [avant, apres]: [BoiteMm, BoiteMm] = [{ min: [...pave.min], max: [...pave.max] }, { min: [...pave.min], max: [...pave.max] }];
      avant.max[i] = trou.min[i]!;
      apres.min[i] = trou.max[i]!;
      return [avant, apres];
    });
  }
  return [pave];
}

function forme(nom: string, a: Args, dedans: () => BoiteMm[][]): BoiteMm[] {
  const tous = (): BoiteMm[] => dedans().flat();
  const centre = a.center === true;
  const plat = (l: number, h: number, milieu: boolean): BoiteMm[] => [milieu ? { min: [-l / 2, -h / 2, 0], max: [l / 2, h / 2, 0] } : { min: [0, 0, 0], max: [l, h, 0] }];
  switch (nom) {
    case 'union':
      return tous();
    case 'hull':
      return [autour(tous())];
    case 'intersection': {
      const l = dedans().map(autour);
      return [{ min: [0, 1, 2].map((i) => Math.max(...l.map((b) => b.min[i]!))) as Vec3, max: [0, 1, 2].map((i) => Math.min(...l.map((b) => b.max[i]!))) as Vec3 }];
    }
    case 'difference': {
      const [base, ...trous] = dedans();
      if (!base) throw new Inconnue();
      return base.length === 1 && trous.length ? percer(base[0]!, trous.map(autour)) : base;
    }
    case 'translate': {
      const [x, y, z] = [...liste(a[0] ?? a.v, Array.isArray(a[0]) ? a[0].length : 3), 0];
      return tous().map((b) => deplacer([[1, 0, 0, x!], [0, 1, 0, y!], [0, 0, 1, z!]], b));
    }
    case 'rotate': {
      const m = tournee(a[0] ?? a.a);
      return tous().map((b) => deplacer(m, b));
    }
    case 'multmatrix': {
      const m = a[0];
      if (!Array.isArray(m) || m.length < 3) throw new Inconnue();
      const lignes = m.slice(0, 3).map((l) => liste(l, 4));
      return tous().map((b) => deplacer(lignes, b));
    }
    case 'linear_extrude': {
      if (a.scale !== undefined || a.twist !== undefined) throw new Inconnue();
      const h = nombre(a.height ?? a[0]);
      return tous().map((b) => ({ min: [b.min[0], b.min[1], centre ? -h / 2 : 0], max: [b.max[0], b.max[1], centre ? h / 2 : h] }));
    }
    case 'offset': {
      const r = nombre(a.r ?? a.delta ?? a[0]);
      return tous().map((b) => ({ min: [b.min[0] - r, b.min[1] - r, 0], max: [b.max[0] + r, b.max[1] + r, 0] }));
    }
    case 'cube': {
      const s = liste(a[0] ?? a.size, 3) as Vec3;
      return [centre ? { min: s.map((x) => -x / 2) as Vec3, max: s.map((x) => x / 2) as Vec3 } : { min: [0, 0, 0], max: s }];
    }
    case 'cylinder': {
      const [h, r] = [nombre(a.h), rayon(a)];
      return [{ min: [-r, -r, centre ? -h / 2 : 0], max: [r, r, centre ? h / 2 : h] }];
    }
    case 'sphere': {
      const r = rayon(a);
      return [{ min: [-r, -r, -r], max: [r, r, r] }];
    }
    case 'square': {
      const [l, h] = liste(a[0] ?? a.size, 2) as [number, number];
      return plat(l, h, centre);
    }
    case 'circle': {
      const r = rayon(a);
      return plat(2 * r, 2 * r, true);
    }
    case 'polygon': {
      const points = a[0] ?? a.points;
      if (!Array.isArray(points) || points.length < 3) throw new Inconnue();
      return [autour(points.map((p) => [...liste(p, 2), 0] as Vec3).map((p) => ({ min: p, max: p })))];
    }
    default:
      throw new Inconnue();
  }
}

class Lecteur {
  private readonly mots: string[];
  private ici = 0;

  constructor(texte: string) {
    this.mots = texte.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ' ').match(/[$A-Za-z_]\w*|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|\S/g) ?? [];
  }

  fini(): boolean {
    return this.ici >= this.mots.length;
  }

  private mange(mot: string): boolean {
    if (this.mots[this.ici] !== mot) return false;
    this.ici += 1;
    return true;
  }

  private exige(mot: string): void {
    if (!this.mange(mot)) throw new Inconnue();
  }

  private valeur(): Valeur {
    if (this.mange('[')) {
      const l: Valeur[] = [];
      while (!this.mange(']')) {
        l.push(this.valeur());
        if (this.mots[this.ici] !== ']') this.exige(',');
      }
      return l;
    }
    const mot = this.mots[this.ici++];
    if (mot === 'true' || mot === 'false') return mot === 'true';
    if (mot === undefined || !/^-?[.\d]/.test(mot)) throw new Inconnue();
    return Number(mot);
  }

  instruction(): BoiteMm[] {
    const nom = this.mots[this.ici++];
    if (!nom || !/^[a-z_]+$/.test(nom)) throw new Inconnue();
    this.exige('(');
    const args: Args = {};
    for (let rang = 0; !this.mange(')'); rang += 1) {
      const nomme = this.mots[this.ici + 1] === '=';
      const cle = nomme ? this.mots[this.ici]! : String(rang);
      if (nomme) this.ici += 2;
      args[cle] = this.valeur();
      if (this.mots[this.ici] !== ')') this.exige(',');
    }
    const enfants: BoiteMm[][] = [];
    if (this.mange('{')) while (!this.mange('}')) enfants.push(this.instruction());
    else if (!this.mange(';')) enfants.push(this.instruction());
    return forme(nom, args, () => {
      if (!enfants.length || enfants.some((e) => !e.length)) throw new Inconnue();
      return enfants;
    });
  }
}

/** Les pavés où tient la forme ; `null` : quelque chose n'a pas été reconnu. */
export function placeScad(scad: string): BoiteMm[] | null {
  try {
    const lecteur = new Lecteur(scad);
    const boites: BoiteMm[] = [];
    while (!lecteur.fini()) boites.push(...lecteur.instruction());
    return boites.length && boites.every((b) => [0, 1, 2].every((i) => Number.isFinite(b.min[i]!) && b.max[i]! > b.min[i]!)) ? boites : null;
  } catch (error) {
    if (error instanceof Inconnue) return null;
    throw error;
  }
}
