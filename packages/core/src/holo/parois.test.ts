import { describe, expect, it } from 'vitest';
import { ecrireStlBinaire, lireStl, maillageBoiteCreuse, maillageTube, type Maillage } from '../atelier/stl.js';
import { paroisInterieures } from './parois.js';

const lire = (...morceaux: Float32Array[]): Maillage => lireStl(ecrireStlBinaire(morceaux.flatMap((m) => [...m])));
const decale = (m: Float32Array, x: number) => m.map((v, i) => (i % 3 === 0 ? v + x : v));

/** Le milieu et la direction de chaque face, avec la réponse. */
function faces(m: Maillage): { c: number[]; n: number[]; dedans: boolean }[] {
  const r = paroisInterieures(m)!;
  return Array.from({ length: m.triangles }, (_, t) => ({
    c: [0, 1, 2].map((a) => (m.positions[t * 9 + a]! + m.positions[t * 9 + 3 + a]! + m.positions[t * 9 + 6 + a]!) / 3),
    n: [0, 1, 2].map((a) => m.normales[t * 9 + a]!),
    dedans: r[t] === 1,
  }));
}

describe('Holo desk — parois intérieures et extérieures (tâche 08b)', () => {
  it.each([
    ['haute', 60, 40, 30],
    ['plateau très bas', 200, 200, 8],
  ])('une boîte ouverte, %s : le fond et les flancs du creux dedans, le reste dehors', (_nom, L, W, H) => {
    const m = lire(maillageBoiteCreuse(L, W, H, 2, 2));
    const milieu = [0, 1].map((a) => (m.min[a]! + m.max[a]!) / 2);
    const vues = faces(m);
    for (const { c, n, dedans } of vues) {
      const fond = n[2]! > 0.9 && c[2]! < m.max[2] - 0.1;
      const versLeCentre = Math.abs(n[2]!) < 0.1 && n[0]! * (milieu[0]! - c[0]!) + n[1]! * (milieu[1]! - c[1]!) > 0;
      expect(dedans).toBe(fond || versLeCentre);
    }
    expect(vues.some((v) => v.dedans)).toBe(true);
  });

  it('un tube : le trou dedans, le tour et les bouts dehors', () => {
    const m = lire(maillageTube(30, 10, 20));
    const centre = [0, 1].map((a) => (m.min[a]! + m.max[a]!) / 2);
    for (const { c, n, dedans } of faces(m)) {
      expect(dedans).toBe(Math.abs(n[2]!) < 0.1 && Math.hypot(c[0]! - centre[0]!, c[1]! - centre[1]!) < 10);
    }
  });

  it('deux morceaux côte à côte : chacun reçoit les mêmes réponses que seul', () => {
    const boite = maillageBoiteCreuse(60, 40, 30, 2, 2);
    const seule = [...paroisInterieures(lire(boite))!];
    expect([...paroisInterieures(lire(boite, decale(boite, 61)))!]).toEqual([...seule, ...seule]);
  });

  it('rien à colorier : aucun plantage', () => {
    expect(paroisInterieures({ positions: new Float32Array(), normales: new Float32Array(), triangles: 0, min: [0, 0, 0], max: [0, 0, 0] })).toHaveLength(0);
  });
});
