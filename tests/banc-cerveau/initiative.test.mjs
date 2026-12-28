import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * `demandes-initiative.json` (outils manquants, lot 6), sans modèle : ce que les règles prennent, et ce
 * qu'elles laissent. Lit le cœur construit (`packages/core/dist`), comme les autres essais du banc.
 */
const here = dirname(fileURLToPath(import.meta.url));
const dist = join(resolve(here, '..', '..'), 'packages', 'core', 'dist', 'index.js');
const core = existsSync(dist) ? await import(pathToFileURL(dist).href) : null;
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-initiative.json');

describe.skipIf(!core)('prendre les devants dans le banc (règles, sans modèle)', () => {
  it('sans doublon, avec des pièges', () => {
    expect(new Set(demandes.map((demande) => demande.texte)).size).toBe(demandes.length);
    expect(demandes.filter((demande) => !demande.regles).length).toBeGreaterThanOrEqual(10);
  });

  it.each(demandes.map((demande) => [demande.id, demande.texte, demande]))('%s : %s', (_id, texte, demande) => {
    expect(core.readInitiative(texte)).toEqual(demande.regles ? demande.attendu : null);
  });

  it('aucune demande des autres fichiers n’est prise par ces règles', () => {
    const prises = readdirSync(here)
      .filter((nom) => /^demandes.*\.json$/.test(nom) && nom !== 'demandes-initiative.json')
      .flatMap((nom) => lire(nom).flatMap((demande) => [demande.texte, ...(demande.tours ?? []).map((tour) => tour.texte ?? tour)].filter((texte) => typeof texte === 'string').map((texte) => [nom, texte])))
      .filter(([, texte]) => core.readInitiative(texte) !== null);
    expect(prises).toEqual([]);
  });
});
