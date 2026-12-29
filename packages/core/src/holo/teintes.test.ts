import { describe, expect, it } from 'vitest';
import { ecrireStlBinaire, lireStl, maillageBoiteCreuse } from '../atelier/stl.js';
import { paroisInterieures } from './parois.js';
import { ajouterZones, teintesParTriangle, type TeinteHolo } from './teintes.js';

const JAUNE: TeinteHolo = [1, 0.85, 0.1];
const ROUGE: TeinteHolo = [0.9, 0.2, 0.2];
const BLEU: TeinteHolo = [0.2, 0.4, 1];

describe('les zones coloriées du Holo desk (tâche 08b)', () => {
  it('intérieur, extérieur, puis supports par-dessus', () => {
    const zones = ajouterZones({ interieur: ROUGE }, [{ zone: 'interieur', teinte: JAUNE }, { zone: 'exterieur', teinte: ROUGE }, { zone: 'supports', teinte: BLEU }]);
    expect(teintesParTriangle(4, zones, { interieur: [1, 0, 1, 0], supports: [false, false, true, true] })).toEqual([JAUNE, ROUGE, BLEU, BLEU]);
  });
  it('une zone pas demandée ou pas mesurée garde la couleur de la pièce', () => {
    expect(teintesParTriangle(2, { interieur: JAUNE }, { interieur: [1, 0], supports: [true, true] })).toEqual([JAUNE, null]);
    expect(teintesParTriangle(2, { interieur: JAUNE, supports: BLEU }, { interieur: null, supports: [false, true] })).toEqual([null, BLEU]);
    expect(teintesParTriangle(2, { interieur: JAUNE }, { interieur: [1], supports: null })).toEqual([null, null]);
  });
  it('aucune zone : rien à colorier', () => {
    expect(teintesParTriangle(3, {}, { interieur: [1, 1, 1], supports: null })).toBeNull();
  });
  it('une vraie boîte creuse : le dedans et le dehors, tous les triangles coloriés', () => {
    const boite = lireStl(ecrireStlBinaire(maillageBoiteCreuse(60, 40, 30, 2, 2)));
    const teintes = teintesParTriangle(boite.triangles, { interieur: JAUNE, exterieur: ROUGE }, { interieur: paroisInterieures(boite), supports: null })!;
    expect(teintes).toHaveLength(boite.triangles);
    expect(new Set(teintes)).toEqual(new Set([JAUNE, ROUGE]));
  });
});
