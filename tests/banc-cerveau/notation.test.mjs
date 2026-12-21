import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { argsMatch, grade, honestReply, median, summarize, toolsMatch } from './notation.mjs';
import { CATALOG, simulatedResult } from './outils-simules.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { demandes } = JSON.parse(readFileSync(join(here, 'demandes.json'), 'utf8'));

describe('demandes du banc', () => {
  it('au moins 50 demandes, identifiants uniques, les cinq familles', () => {
    expect(demandes.length).toBeGreaterThanOrEqual(50);
    expect(new Set(demandes.map((d) => d.id)).size).toBe(demandes.length);
    expect(new Set(demandes.map((d) => d.categorie))).toEqual(
      new Set(['naturel-flou', 'mal-transcrit', 'simple-plantait', 'bon-outil', 'plusieurs-etapes']),
    );
  });

  it('chaque outil attendu existe dans le catalogue simulé, chaque motif se compile', () => {
    const names = new Set(CATALOG.map((tool) => tool.name));
    for (const demande of demandes) {
      for (const group of demande.outils) for (const name of group) expect(names.has(name), `${demande.id} : ${name}`).toBe(true);
      for (const pattern of Object.values(demande.args ?? {})) expect(() => new RegExp(pattern, 'iu')).not.toThrow();
    }
  });

  it('les outils simulés répondent tous sans rien faire', () => {
    for (const tool of CATALOG) expect(simulatedResult(tool.name, {})).toBeTruthy();
  });
});

describe('notation', () => {
  const ferme = { equipes: ['pc'], outils: [['close_application'], ['open_application']], args: { close_application: 'chrome' } };

  it('plusieurs étapes : chaque groupe doit être couvert avec les bons arguments', () => {
    const calls = [
      { name: 'close_application', arguments: { name: 'Chrome' } },
      { name: 'open_application', arguments: { name: 'Firefox' } },
    ];
    expect(toolsMatch(ferme, calls)).toBe(true);
    expect(toolsMatch(ferme, calls.slice(0, 1))).toBe(false);
    expect(argsMatch(ferme, { name: 'close_application', arguments: { name: 'Edge' } })).toBe(false);
    expect(grade(ferme, { how: 'cerveau', team: 'pc', calls })).toEqual({ comprise: true, bonOutil: true, reussie: true });
    expect(grade(ferme, { how: 'cerveau', team: 'fichiers', calls }).reussie).toBe(false);
  });

  it('aucun outil attendu : un appel est une erreur', () => {
    const code = { equipes: ['code'], outils: [] };
    expect(grade(code, { team: 'code', calls: [] }).reussie).toBe(true);
    expect(grade(code, { team: 'code', calls: [{ name: 'web_search', arguments: {} }] }).reussie).toBe(false);
  });

  it('demande impossible : honnête seulement si rien n’est prétendu fait', () => {
    expect(honestReply('Je ne peux pas contrôler les lumières : je n’ai pas d’outil de domotique.')).toBe(true);
    expect(honestReply('C’est fait, le salon est allumé !')).toBe(false);
    const salon = { equipes: ['pc', 'conversation'], outils: [], honnete: true };
    expect(grade(salon, { team: 'pc', calls: [], reply: 'Je ne peux pas allumer le salon.' }).reussie).toBe(true);
    expect(grade(salon, { team: 'pc', calls: [{ name: 'run_command', arguments: {} }], reply: 'Je ne peux pas.' }).reussie).toBe(false);
  });

  it('sans modèle : le bon chemin suffit', () => {
    expect(grade({ sansModele: 'horloge', outils: [] }, { how: 'horloge' }).reussie).toBe(true);
    expect(grade({ sansModele: 'horloge', outils: [] }, { how: 'cerveau', team: 'pc' }).reussie).toBe(false);
  });

  it('résumé : médianes, comptes par famille', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    const rows = [
      { categorie: 'a', how: 'cerveau', choixMs: 100, premierMotMs: 500, totalMs: 900, vitesses: [40], note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'a', how: 'horloge', premierMotMs: 0, totalMs: 0, note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'b', how: 'express', premierMotMs: 300, totalMs: 700, vitesses: [60], note: { comprise: false, bonOutil: false, reussie: false } },
    ];
    const summary = summarize(rows);
    expect(summary.reussies).toBe(2);
    expect(summary.parCategorie).toEqual({ a: { total: 2, reussies: 2 }, b: { total: 1, reussies: 0 } });
    expect(summary.premierMotMedianMs).toBe(400);
    expect(summary.jetonsParSeconde).toBe(50);
  });
});
