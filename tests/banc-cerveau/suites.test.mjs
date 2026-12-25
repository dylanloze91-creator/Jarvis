import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gradeTour } from './notation.mjs';
import { CATALOG } from './outils-simules.mjs';
import { chargerJarvis, jouerDiscussion } from './session.mjs';

/**
 * `demandes-suites.json` et la vraie session dans le banc (`session.mjs`), sans modèle : ce que les règles
 * font seules est joué pour de vrai, et un appel au modèle y est une erreur. Le reste attend le banc réel.
 */
const here = dirname(fileURLToPath(import.meta.url));
const lire = (nom) => JSON.parse(readFileSync(join(here, nom), 'utf8')).demandes;
const demandes = lire('demandes-suites.json');
const jarvis = await chargerJarvis();
const { core } = jarvis;
const settings = core.parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, homeLocation: { label: 'Domicile', latitude: 0, longitude: 0 } });

/** Un modèle qui suit un script ; sans script, le moindre appel est noté. */
const scripte = (repondre) => {
  const appels = [];
  return {
    appels,
    fournisseur: (config) => ({
      id: 'ollama',
      label: 'Ollama',
      model: config.model,
      requiresApiKey: false,
      async *streamChat(requete) {
        appels.push(requete.system ?? '');
        yield { type: 'text', delta: repondre?.(requete) ?? 'Très bien.' };
        yield { type: 'done', finishReason: 'stop' };
      },
    }),
  };
};
const jouer = (demande, modele) => jouerDiscussion(jarvis, { demande, settings, fournisseur: modele.fournisseur });

describe('demandes-suites.json', () => {
  it('ce que la mission demande : 25 enchaînements, 12 demandes en étapes dont 3 ratées, 8 pièges, 4 longues discussions', () => {
    const nombre = (debut) => demandes.filter((demande) => demande.categorie.startsWith(debut)).length;
    expect(nombre('suite')).toBeGreaterThanOrEqual(25);
    expect(nombre('etapes')).toBeGreaterThanOrEqual(12);
    expect(nombre('etapes-rate')).toBeGreaterThanOrEqual(3);
    expect(nombre('piege')).toBeGreaterThanOrEqual(8);
    expect(nombre('longue')).toBeGreaterThanOrEqual(4);
    expect(demandes.filter((demande) => demande.dictee).length).toBeGreaterThanOrEqual(4);
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
  });

  it('chaque outil attendu existe, chaque expression se lit', () => {
    const noms = new Set([...CATALOG.map((outil) => outil.name), 'web_search_current', 'generer_image']);
    for (const { id, tours, pannes = [] } of demandes) {
      for (const tour of tours) {
        for (const nom of [...(tour.outils ?? []).flat(), ...Object.keys(tour.args ?? {})]) expect(noms.has(nom), `${id} : ${nom}`).toBe(true);
        for (const motif of [tour.dit, ...Object.values(tour.args ?? {})].filter(Boolean)) expect(() => new RegExp(motif, 'iu'), id).not.toThrow();
      }
      expect(Array.isArray(pannes)).toBe(true);
    }
  });

  it.each(demandes.filter((demande) => demande.tours.some((tour) => tour.etapes)).map((demande) => [demande.id, demande]))('%s : le découpage attendu est celui des règles', (_id, demande) => {
    const [premier] = demande.tours.filter((tour) => tour.etapes);
    if (demande.tours.indexOf(premier) > 0) return;
    const decoupe = core.splitRequest(premier.texte, { known: (morceau) => core.directOrder(morceau) !== null || core.looksLikePenseBeteIntent(morceau) });
    if (premier.etapes.length) expect(decoupe?.steps).toHaveLength(premier.etapes.length);
    else expect(decoupe?.steps).toBeUndefined();
  });
});

describe('fait par les règles seules, dans la vraie session', () => {
  it.each(demandes.filter((demande) => demande.regles).map((demande) => [demande.id, demande]))('%s', async (_id, demande) => {
    const modele = scripte();
    const { tours } = await jouer(demande, modele);
    for (const [numero, tour] of tours.entries()) {
      const { requetes, ...vu } = tour;
      expect(gradeTour(demande.tours[numero], tour), JSON.stringify(vu, null, 1)).toEqual({ comprise: true, bonOutil: true, reussie: true });
      expect(requetes).toEqual([]);
    }
    expect(modele.appels).toEqual([]);
  });
});

describe('longues discussions : la réponse n’est plus que dans le résumé', () => {
  it.each(demandes.filter((demande) => demande.categorie === 'longue').map((demande) => [demande.id, demande]))('%s', async (_id, demande) => {
    const dit = demande.avant.at(-1)[0];
    const modele = scripte(({ system }) => (system.includes('résumé d’une discussion') ? `DÉCISIONS\n- ${dit}\nSUJETS\nÀ FAIRE\nFAITS` : system.includes('chef d’orchestre') ? 'conversation' : 'Voilà.'));
    const { tours, resume } = await jouer(demande, modele);
    expect(JSON.stringify(resume)).toMatch(new RegExp(demande.resumeDit, 'iu'));
    const equipe = tours[0].requetes.at(-1);
    expect(equipe.systeme).toMatch(new RegExp(demande.resumeDit, 'iu'));
    expect(JSON.stringify(equipe.messages)).not.toMatch(new RegExp(demande.resumeDit, 'iu'));
    // La bonne réponse compte, une réponse vague non.
    expect(gradeTour(demande.tours[0], tours[0]).reussie).toBe(false);
    expect(gradeTour(demande.tours[0], { ...tours[0], reply: `C’est simple : ${dit}.` }).reussie).toBe(true);
  });
});

describe('la note d’un tour', () => {
  const attendu = { etapes: ['fait', 'rate'], outils: [['open_application']], dit: 'word' };
  const vu = { team: 'pc', plan: ['fait', 'rate'], calls: [{ name: 'open_application', arguments: { name: 'Word' } }], reply: 'Word est ouvert.' };
  it('étapes, outils et réponse', () => {
    expect(gradeTour(attendu, vu)).toEqual({ comprise: true, bonOutil: true, reussie: true });
    expect(gradeTour(attendu, { ...vu, plan: ['fait', 'fait'] }).reussie).toBe(false);
    expect(gradeTour(attendu, { ...vu, plan: null }).comprise).toBe(false);
    expect(gradeTour(attendu, { ...vu, reply: 'C’est ouvert.' }).reussie).toBe(false);
    expect(gradeTour(attendu, { ...vu, calls: [] }).bonOutil).toBe(false);
    // `etapes: []` : surtout pas de découpage.
    expect(gradeTour({ ...attendu, etapes: [] }, vu).comprise).toBe(false);
  });
  it('rien à faire : aucun outil, avec ou sans équipe', () => {
    expect(gradeTour({ outils: [] }, { team: null, calls: [], reply: 'D’accord.' }).reussie).toBe(true);
    expect(gradeTour({ outils: [] }, vu).reussie).toBe(false);
  });
});

describe('les anciennes demandes en plusieurs étapes passent aussi par la session', () => {
  it('lesquelles', () => {
    const fichiers = ['demandes.json', 'demandes-22-dec.json', 'demandes-quotidien.json', 'demandes-outils.json', 'demandes-outils-pc.json', 'demandes-outils-maison.json', 'demandes-pannes.json'];
    const ids = fichiers.flatMap(lire).filter((demande) => !demande.equipeForcee && core.splitRequest(demande.texte)).map((demande) => demande.id);
    expect(ids).toEqual(['etapes-01', 'etapes-02', 'etapes-04', 'etapes-05', 'etapes-06', 'etapes-07']);
  });
});
