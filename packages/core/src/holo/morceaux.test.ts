import { describe, expect, it } from 'vitest';
import { maillageBoiteCreuse } from '../atelier/stl.js';
import { direMorceau, MORCEAUX_MAX_TRIANGLES, morceauxDe, sansMorceau } from './morceaux.js';

const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const cube = (n: number, x = 0): number[] => {
  const s = [[0, 0, 0], [n, 0, 0], [n, n, 0], [0, n, 0], [0, 0, n], [n, 0, n], [n, n, n], [0, n, n]];
  return FACES.flatMap((f) => f.flatMap((i) => s[i]!.map((v) => v + x)));
};
const envers = (p: number[]): number[] => p.flatMap((_, i) => (i % 9 === 0 ? [...p.slice(i, i + 3), ...p.slice(i + 6, i + 9), ...p.slice(i + 3, i + 6)] : []));
const colle = (...l: ArrayLike<number>[]): Float32Array => Float32Array.from(l.flatMap((p) => Array.from(p)));

describe('Holo desk — morceaux détachés d’un fichier importé (tâche 08b)', () => {
  it('d’un seul tenant, vide, à l’envers ou trop gros : on ne le dit pas morcelé', () => {
    expect(morceauxDe(colle(maillageBoiteCreuse(40, 30, 20, 2, 2)))).toBeNull();
    expect(morceauxDe(new Float32Array())).toBeNull();
    expect(morceauxDe(colle(envers(cube(10)), envers(cube(10, 20))))).toBeNull();
    expect(morceauxDe(new Float32Array((MORCEAUX_MAX_TRIANGLES + 1) * 9))).toBeNull();
  });

  it('deux objets : chacun s’enlève, l’autre reste exactement le même', () => {
    const [a, b] = [colle(cube(10)), colle(cube(5, 30))];
    const p = colle(a, b);
    const m = morceauxDe(p)!;
    expect(m.tailles.map((_, i) => direMorceau(m, i))).toEqual(['morceau de 10 × 10 × 10 mm', 'morceau de 5 × 5 × 5 mm']);
    expect(sansMorceau(p, m, 1)).toEqual(a);
    expect(sansMorceau(p, m, 0)).toEqual(b);
    expect(sansMorceau(p, m, 2)).toBeNull();
  });

  it('un cube creux au milieu d’une cage : son vide reste à lui', () => {
    const barre = (x: number, y: number, z: number, l: number, p: number, h: number): number[] => cube(1).map((v, i) => [x, y, z][i % 3]! + v * [l, p, h][i % 3]!);
    // Une cage d'un seul tenant : un cube de 60 percé de part en part (boîte creuse sans couvercle, posée autour).
    const cage = Array.from(maillageBoiteCreuse(60, 60, 60, 2, 2));
    const creux = [...barre(20, 20, 20, 20, 20, 20), ...envers(barre(22, 22, 22, 16, 16, 16))];
    const p = colle(cage, creux);
    const m = morceauxDe(p)!;
    expect(m.tailles).toEqual([[60, 60, 60], [20, 20, 20]]);
    expect(sansMorceau(p, m, 0)).toEqual(colle(creux));
    expect(sansMorceau(p, m, 1)).toEqual(colle(cage));
  });

  it('un morceau mal cousu : rien n’est proposé', () => {
    const ouvert = cube(5, 30).slice(0, -9);
    expect(morceauxDe(colle(cube(10), ouvert))).toBeNull();
  });

  it('un vide intérieur part avec la matière qui l’entoure, jamais tout seul', () => {
    const p = colle(cube(30), envers(cube(10, 10)), cube(5, 50));
    const m = morceauxDe(p)!;
    expect(m.tailles).toEqual([[30, 30, 30], [5, 5, 5]]);
    expect(sansMorceau(p, m, 0)).toEqual(colle(cube(5, 50)));
    expect(sansMorceau(p, m, 1)).toEqual(colle(cube(30), envers(cube(10, 10))));
    expect(morceauxDe(colle(cube(30), envers(cube(10, 10))))).toBeNull();
  });
});
