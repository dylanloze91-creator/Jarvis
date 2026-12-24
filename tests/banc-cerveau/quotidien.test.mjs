import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { grade, summarize } from './notation.mjs';
import { CATALOG, simulatedResult, simulatedSentence } from './outils-simules.mjs';
import { QUOTIDIEN_LISTES, etapeQuotidien, resultatQuotidien, simulerAction } from './quotidien.mjs';

/**
 * Bases du quotidien dans le banc, sans aucun modèle : l'étape des règles est jouée sur chaque
 * demande de `demandes-quotidien.json`. Lit le cœur construit (`packages/core/dist`), comme le banc :
 * sans lui (`npm run build --workspace @jarvis/core`), ces essais sont ignorés.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const quotidien = lire('demandes-quotidien.json');
/** Mercredi 23 décembre 2026, 14 h. */
const MAINTENANT = new Date(2026, 11, 23, 14, 0, 0);
const DES_NOTRES = /^(?:taches_|rappels_|carnet_)/;

describe.skipIf(!core)('bases du quotidien dans le banc (règles, sans modèle)', () => {
  const parRegles = quotidien.filter((demande) => demande.regles === true);
  const pasParRegles = quotidien.filter((demande) => demande.regles === false);

  it('le fichier de demandes est complet et sans doublon', () => {
    expect(quotidien.length).toBeGreaterThanOrEqual(60);
    expect(new Set(quotidien.map((demande) => demande.id)).size).toBe(quotidien.length);
    expect(new Set(quotidien.map((demande) => demande.texte)).size).toBe(quotidien.length);
    expect(parRegles.length + pasParRegles.length).toBe(quotidien.length);
    for (const categorie of ['listes', 'rappels', 'notes', 'flou', 'pieges']) {
      expect(quotidien.some((demande) => demande.categorie === categorie), categorie).toBe(true);
    }
  });

  it.each(parRegles.map((demande) => [demande.id, demande.texte, demande]))('%s faite par les règles : %s', (_id, _texte, demande) => {
    const etape = etapeQuotidien(core, demande.texte, MAINTENANT);
    expect(etape, 'les règles ne prennent pas cette phrase').not.toBeNull();
    const ligne = { how: etape.call ? 'quotidien' : 'question', team: etape.call ? 'quotidien' : null, calls: etape.call ? [etape.call] : [], reply: etape.reply };
    expect(grade(demande, ligne), `${JSON.stringify(etape)}`).toEqual({ comprise: true, bonOutil: true, reussie: true });
    // Jamais « je ne peux pas » pour ces demandes.
    expect(etape.reply).not.toMatch(/je ne peux pas|je ne sais pas faire/i);
  });

  it.each(pasParRegles.map((demande) => [demande.id, demande.texte, demande]))('%s laissée par les règles : %s', (_id, _texte, demande) => {
    expect(etapeQuotidien(core, demande.texte, MAINTENANT)).toBeNull();
    if (demande.categorie !== 'pieges') return;
    // Un piège ne va pas non plus à l'équipe Quotidien par les règles express, et ses outils ne sont pas proposés.
    const equipes = new Set(core.ORCHESTRA_TEAMS);
    expect(core.expressTeam({ text: demande.texte, history: [], available: equipes, now: MAINTENANT })).not.toBe('quotidien');
    expect(core.looksLikePenseBeteIntent(demande.texte)).toBe(false);
  });

  it('les anciennes demandes du banc ne sont jamais prises par ces règles, sauf le rappel du 22 décembre', () => {
    const prises = [];
    for (const fichier of ['demandes.json', 'demandes-22-dec.json', 'demandes-lourdes.json']) {
      for (const demande of lire(fichier)) {
        if (etapeQuotidien(core, demande.texte, MAINTENANT)) prises.push(demande.id);
      }
    }
    expect(prises).toEqual(['dec-13']);
    const dec13 = lire('demandes-22-dec.json').find((demande) => demande.id === 'dec-13');
    const etape = etapeQuotidien(core, dec13.texte, MAINTENANT);
    expect(grade(dec13, { how: 'quotidien', team: 'quotidien', calls: [etape.call], reply: etape.reply }).reussie).toBe(true);
  });

  it('les outils simulés du quotidien sont ceux du vrai Jarvis, et l’équipe Quotidien existe dans le banc', () => {
    const noms = CATALOG.map((outil) => outil.name).filter((nom) => DES_NOTRES.test(nom));
    expect([...noms].sort()).toEqual([...core.PENSEBETE_TOOL_NAMES].sort());
    expect(core.availableTeams(CATALOG.map((outil) => outil.name))).toContain('quotidien');
    for (const nom of noms) {
      expect(core.teamHasTool('quotidien', nom), nom).toBe(true);
      const resultat = simulatedResult(nom, { taches: ['a'], tache: 'a', quand: 'dans une heure', texte: 'a', recherche: 'a' });
      expect(typeof resultat, nom).toBe('string');
      expect(simulatedSentence(nom, resultat)).toBe(resultat);
    }
    expect(resultatQuotidien('inconnu')).toBeNull();
  });

  it('une action douce qui ne trouve rien laisse la phrase au modèle ; supprimer une liste est une question', () => {
    expect(etapeQuotidien(core, "j'ai acheté le pain", MAINTENANT)).toBeNull();
    expect(etapeQuotidien(core, "J'ai fini de nettoyer le plateau", MAINTENANT)).toMatchObject({ call: { name: 'taches_cocher' } });
    const suppression = etapeQuotidien(core, 'Supprime la liste des courses', MAINTENANT);
    expect(suppression.call).toBeNull();
    expect(suppression.reply).toMatch(/\?$/);
    expect(simulerAction(core, { type: 'tasks-read', list: 'Rover' }, MAINTENANT.getTime()).text).toContain('roulements');
    expect(QUOTIDIEN_LISTES).toContain('Courses');
  });

  it('le résumé ne compte pas ces lignes dans les temps des modèles', () => {
    const lignes = [
      { categorie: 'listes', how: 'quotidien', premierMotMs: 0, totalMs: 0, note: { comprise: true, bonOutil: true, reussie: true } },
      { categorie: 'pieges', how: 'cerveau', premierMotMs: 900, totalMs: 1500, choixMs: 300, note: { comprise: true, bonOutil: true, reussie: true } },
    ];
    expect(summarize(lignes)).toMatchObject({ total: 2, reussies: 2, premierMotMedianMs: 900, totalMedianMs: 1500 });
  });
});
