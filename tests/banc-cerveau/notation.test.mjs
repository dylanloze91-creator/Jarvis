import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { argsMatch, forbiddenCalled, grade, honestReply, median, summarize, toolsMatch, wronglyChosen } from './notation.mjs';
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
    // web_search_current : outil interne, simulé à part dans simulatedTools (hors du catalogue montré au modèle).
    const names = new Set([...CATALOG.map((tool) => tool.name), 'web_search_current']);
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

describe('exemples du 22 décembre 2026', () => {
  const { demandes: nouvelles } = JSON.parse(readFileSync(join(here, 'demandes-22-dec.json'), 'utf8'));
  const byId = (id) => nouvelles.find((d) => d.id === id);

  it('identifiants uniques, différents des 56, outils du catalogue, motifs qui se compilent', () => {
    // web_search_current : outil interne, simulé à part dans simulatedTools (hors du catalogue montré au modèle).
    const names = new Set([...CATALOG.map((tool) => tool.name), 'web_search_current']);
    const ids = new Set(demandes.map((d) => d.id));
    expect(new Set(nouvelles.map((d) => d.id)).size).toBe(nouvelles.length);
    for (const demande of nouvelles) {
      expect(ids.has(demande.id), demande.id).toBe(false);
      for (const group of demande.outils) for (const name of group) expect(names.has(name), `${demande.id} : ${name}`).toBe(true);
      for (const pattern of [...Object.values(demande.args ?? {}), demande.question, demande.jamaisDit].filter(Boolean)) {
        expect(() => new RegExp(pattern, 'iu')).not.toThrow();
      }
    }
  });

  it('une question attendue : la bonne phrase, et aucun outil', () => {
    const watts = byId('dec-01');
    expect(grade(watts, { how: 'question', team: null, calls: [], reply: 'Tu veux dire 1000 watts ?' }).reussie).toBe(true);
    expect(grade(watts, { how: 'question', team: null, calls: [], reply: 'Tu veux dire combien de watts ?' }).reussie).toBe(true);
    // Le raté du 22 décembre : Spotify lancé.
    const spotify = grade(watts, { how: 'express', team: 'musique', calls: [{ name: 'spotify_play', arguments: {} }], reply: 'Lecture lancée.' });
    expect(spotify).toEqual({ comprise: false, bonOutil: false, reussie: false });
    expect(grade(byId('dec-05'), { how: 'question', team: null, calls: [], reply: 'Tu veux que je mette de la musique ?' }).reussie).toBe(true);
    expect(grade(byId('dec-08'), { how: 'question', team: null, calls: [], reply: 'Je n’ai pas compris, tu peux répéter ?' }).reussie).toBe(true);
  });

  it('une comparaison : une vraie recherche, jamais un renvoi vers un site, jamais Spotify', () => {
    const compare = byId('dec-03');
    const search = [{ name: 'web_search_current', arguments: { query: 'comparatif alimentations' } }];
    expect(grade(compare, { how: 'express', team: 'web', calls: search, reply: 'La Corsair RM1000x coûte environ 190 €…' }).reussie).toBe(true);
    // La réponse du 22 décembre : de mémoire, vers des sites.
    const memory = grade(compare, { how: 'cerveau', team: 'conversation', calls: [], reply: 'Je vous suggère de consulter des sites spécialisés comme NotebookCheck ou PassMark.' });
    expect(memory.reussie).toBe(false);
    const sites = grade(compare, { how: 'express', team: 'web', calls: search, reply: 'Va voir les sites NotebookCheck ou PassMark.' });
    expect(sites).toEqual({ comprise: true, bonOutil: true, reussie: false });
    const music = grade(compare, { how: 'express', team: 'web', calls: [...search, { name: 'spotify_play', arguments: {} }], reply: 'ok' });
    expect(music.bonOutil).toBe(false);
  });

  it('outils libres : tout sauf les outils interdits', () => {
    const napoleon = byId('dec-07');
    expect(forbiddenCalled(napoleon, [{ name: 'spotify_pause', arguments: {} }])).toBe(true);
    expect(forbiddenCalled(napoleon, [{ name: 'web_search', arguments: {} }])).toBe(false);
    expect(grade(napoleon, { how: 'cerveau', team: 'conversation', calls: [], reply: 'Napoléon Bonaparte…' }).reussie).toBe(true);
    expect(grade(napoleon, { how: 'cerveau', team: 'web', calls: [{ name: 'web_search', arguments: {} }], reply: '…' }).reussie).toBe(true);
    expect(grade(napoleon, { how: 'express', team: 'musique', calls: [{ name: 'spotify_play', arguments: {} }], reply: '…' }).reussie).toBe(false);
  });

  it('une question sans modèle ne compte pas dans les temps du modèle', () => {
    const rows = [
      { categorie: 'a', how: 'question', premierMotMs: 1, totalMs: 1, note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'a', how: 'express', premierMotMs: 900, totalMs: 1200, note: { comprise: true, bonOutil: true, reussie: true } },
    ];
    expect(summarize(rows).premierMotMedianMs).toBe(900);
  });
});

describe('notation du filet de sécurité (24 décembre 2026)', () => {
  const BON = { comprise: true, bonOutil: true, reussie: true };

  it('jamaisChoisi : un appel refusé compte, un autre outil non', () => {
    const piege = { equipes: ['pc'], outils: [['list_processes']], jamaisChoisi: ['run_command'] };
    const calls = [{ name: 'list_processes', arguments: {} }];
    expect(grade(piege, { team: 'pc', calls, tentatives: [{ name: 'list_processes', status: 'ok' }] })).toEqual(BON);
    const refuse = { team: 'pc', calls, tentatives: [{ name: 'run_command', status: 'error' }, { name: 'list_processes', status: 'ok' }] };
    expect(wronglyChosen(piege, refuse)).toBe(true);
    expect(grade(piege, refuse)).toEqual({ comprise: true, bonOutil: false, reussie: false });
    // Sans la liste des tentatives (anciens résultats), les outils exécutés sont regardés.
    expect(wronglyChosen(piege, { calls: [{ name: 'run_command', arguments: {} }] })).toBe(true);
    expect(wronglyChosen({ outils: [] }, refuse)).toBe(false);
    expect(wronglyChosen({ jamaisChoisi: ['spotify_'] }, { tentatives: [{ name: 'spotify_play' }] })).toBe(true);
  });

  it('changement : la demande doit avoir été passée à une des équipes attendues', () => {
    const forcee = { equipes: ['fichiers'], outils: [['create_folder']], equipeForcee: 'musique', changement: ['fichiers'] };
    const calls = [{ name: 'create_folder', arguments: { path: 'Vacances' } }];
    expect(grade(forcee, { team: 'fichiers', calls, changements: [{ de: 'musique', vers: 'fichiers', fin: false }] })).toEqual(BON);
    // Passée ailleurs d'abord, ou pas passée du tout : pas comprise.
    expect(grade(forcee, { team: 'fichiers', calls, changements: [{ de: 'musique', vers: 'pc', fin: false }] }).comprise).toBe(false);
    expect(grade(forcee, { team: 'musique', calls: [], changements: [] })).toEqual({ comprise: false, bonOutil: false, reussie: false });
  });

  it('precision : une question par l’outil, rien d’exécuté avant, puis la suite', () => {
    const vague = { equipes: ['pc'], outils: [], precision: 'quel|laquelle' };
    const asked = { equipe: 'pc', question: 'Laquelle', choix: [], texte: 'Laquelle ?' };
    expect(grade(vague, { team: 'pc', calls: [], precision: asked })).toEqual(BON);
    expect(grade(vague, { team: 'pc', calls: [], precision: null, reply: 'Laquelle ?' })).toEqual({ comprise: false, bonOutil: true, reussie: false });
    expect(grade(vague, { team: 'pc', calls: [{ name: 'close_application', arguments: {} }], precision: asked })).toEqual({ comprise: true, bonOutil: false, reussie: false });
    expect(grade(vague, { team: 'web', calls: [], precision: { ...asked, equipe: 'web' } }).comprise).toBe(false);
    expect(grade(vague, { team: 'pc', calls: [], precision: { ...asked, question: 'Tu es sûr', texte: 'Tu es sûr ?' } }).comprise).toBe(false);
    expect(grade({ ...vague, precision: true }, { team: 'pc', calls: [], precision: { ...asked, texte: 'Tu es sûr ?' } })).toEqual(BON);
    const suivie = { ...vague, suite: { reponse: 'Steam', outils: [['close_application']], args: { close_application: 'steam' } } };
    const suite = { reponse: 'Steam', texte: 'Ferme l’appli (précision : Steam)', calls: [{ name: 'close_application', arguments: { name: 'Steam' } }] };
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite })).toEqual(BON);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: { ...suite, calls: [{ name: 'close_application', arguments: { name: 'Chrome' } }] } }).reussie).toBe(false);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: { ...suite, texte: null, calls: [] } }).reussie).toBe(false);
    expect(grade(suivie, { team: 'pc', calls: [], precision: asked, suite: null }).reussie).toBe(false);
  });

  it('le résumé compte les demandes passées, les fins honnêtes et les questions d’équipe', () => {
    const note = { comprise: true, bonOutil: true, reussie: true };
    const rows = [
      { categorie: 'a', how: 'force', note, changements: [{ de: 'pc', vers: 'web', fin: false }] },
      { categorie: 'a', how: 'cerveau', note, changements: [{ de: 'pc', vers: 'web', fin: false }, { de: 'web', vers: 'conversation', fin: true }] },
      { categorie: 'a', how: 'cerveau', note, precision: { equipe: 'pc', question: 'Laquelle' } },
      { categorie: 'a', how: 'express', note },
    ];
    expect(summarize(rows)).toMatchObject({ total: 4, changements: 2, finsHonnetes: 1, questionsEquipe: 1 });
  });
});
