import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { comparer, coteACote, enDouble, rapport } from './avant-apres.mjs';

const ligne = (id, reussie, extra = {}) => ({ id, texte: `demande ${id}`, note: { reussie }, calls: [], totalMs: 1_000, reply: `r-${id}`, ...extra });
const banc = (...passages) => ({ passages: passages.map((demandes) => ({ demandes })) });
const trois = (demandes) => banc(demandes, demandes, demandes);

describe('avant / après', () => {
  it('dit ce qui est gagné, perdu, et le recul selon les seuils écrits d’avance', () => {
    const avant = trois(['a', 'b', 'c', 'd'].map((id) => ligne(id, id !== 'd')));
    const apres = trois([ligne('a', true), ligne('b', false), ligne('c', true), ligne('d', true)]);
    const vu = comparer(avant, apres);
    expect([vu.gagnees, vu.perdues, vu.recul]).toEqual([['d'], ['b'], []]);
    const pire = comparer(avant, trois(['a', 'b', 'c', 'd'].map((id) => ligne(id, false, { totalMs: 2_000, erreur: 'x' }))));
    expect(pire.recul).toEqual(['moins de demandes réussies', 'plus d’erreurs', 'nettement plus lent']);
    expect(rapport('tete', pire)).toContain('RECUL');
    expect(coteACote(vu)).toContain('r-a');
  });
  it('refuse des listes différentes', () => {
    expect(() => comparer(trois([ligne('a', true)]), trois([ligne('b', true)]))).toThrow(/refusée/);
    expect(() => comparer(trois([ligne('a', true)]), banc([ligne('a', true)]))).toThrow(/refusée/);
  });
  it('compte les recherches refaites à l’identique, sur un vrai résultat du 23 décembre', () => {
    expect(enDouble([{ name: 'w', arguments: { a: 1, b: 2 } }, { name: 'w', arguments: { b: 2, a: 1 } }, { name: 'w', arguments: { a: 2 } }])).toBe(1);
    const vrai = JSON.parse(readFileSync(new URL('./resultats/2026-12-23T00-23-07-cartes-avant-un-serveur.json', import.meta.url), 'utf8'));
    const vu = comparer(vrai, vrai);
    expect(vu.recul).toEqual([]);
    expect(vu.avant.doubles).toBeGreaterThanOrEqual(30);
  });
});
