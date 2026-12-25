import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { gradeCarnets, gradeTour } from './notation.mjs';
import { CATALOG } from './outils-simules.mjs';
import { aDesCarnets, chargerJarvis, jouerDiscussion } from './session.mjs';

/**
 * `demandes-memoire.json` (lots 5b et 5b bis) sans modèle : ce que les règles retiennent et écartent, les
 * corrections et les recettes. Reste au vrai modèle : dire, par un numéro, si une proposition qu'aucune règle
 * ne lit est durable, et répondre.
 */
const here = dirname(fileURLToPath(import.meta.url));
const { demandes } = JSON.parse(readFileSync(join(here, 'demandes-memoire.json'), 'utf8'));
const jarvis = await chargerJarvis();
const { core } = jarvis;
const settings = core.parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, homeLocation: { label: 'Domicile', latitude: 0, longitude: 0 } });

const jouer = async (demande, relecture = 'aucun') => {
  const appels = [];
  const fournisseur = (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(requete) {
      const relit = requete.system === core.MEMORY_SYSTEM_PROMPT;
      if (!relit) appels.push(requete.system ?? '');
      yield { type: 'text', delta: relit ? relecture : requete.system?.includes('chef d’orchestre') ? 'conversation' : 'Très bien.' };
      yield { type: 'done', finishReason: 'stop' };
    },
  });
  return { appels, ...(await jouerDiscussion(jarvis, { demande, settings, fournisseur })) };
};
const cas = (garder) => demandes.filter(garder).map((demande) => [demande.id, demande]);

describe('demandes-memoire.json', () => {
  it('ce que la mission demande : 20 à retenir, 20 à ne pas retenir, 6 corrections, 8 recettes', () => {
    const nombre = (debut) => demandes.filter((demande) => demande.categorie.startsWith(debut)).length;
    expect(nombre('retenir')).toBeGreaterThanOrEqual(20);
    expect(nombre('ne-pas-retenir')).toBeGreaterThanOrEqual(20);
    expect(nombre('corriger')).toBeGreaterThanOrEqual(6);
    expect(nombre('recette')).toBeGreaterThanOrEqual(8);
    expect(new Set(demandes.map((demande) => demande.id)).size).toBe(demandes.length);
    expect(demandes.every(aDesCarnets)).toBe(true);
  });

  it('chaque outil attendu existe, chaque expression se lit', () => {
    const noms = new Set(CATALOG.map((outil) => outil.name));
    for (const { id, tours, retenu = [], ecarte = [], aConfirmer = [], jamaisRetenu } of demandes) {
      for (const tour of tours) {
        for (const nom of [...(tour.outils ?? []).flat(), ...Object.keys(tour.args ?? {}), ...(tour.sansOutil ? [tour.sansOutil] : [])]) expect(noms.has(nom), `${id} : ${nom}`).toBe(true);
        for (const motif of [tour.dit, tour.jamaisDit, ...Object.values(tour.args ?? {})].filter(Boolean)) expect(() => new RegExp(motif, 'iu'), id).not.toThrow();
      }
      for (const motif of [...retenu, ...ecarte, ...aConfirmer, jamaisRetenu ?? '']) expect(() => new RegExp(motif, 'iu'), id).not.toThrow();
    }
  });
});

describe('retenir : une forme courante est lue par règles, le cerveau n’est pas interrogé', () => {
  it.each(cas((demande) => /^(?:retenir|corriger)/u.test(demande.categorie) && !demande.ideal && !demande.regles))('%s', async (_id, demande) => {
    const { tours, carnets } = await jouer(demande);
    expect(gradeCarnets(demande, carnets), JSON.stringify(carnets)).toBe(true);
    expect(tours.map((tour) => tour.relu)).toEqual(tours.map(() => null));
  });
});

describe('retenir : le reste est montré au cerveau, qui rend un numéro', () => {
  it.each(cas((demande) => demande.ideal))('%s', async (_id, demande) => {
    const { tours, carnets } = await jouer(demande, demande.ideal);
    expect(tours.at(-1).relu).toBe(demande.ideal);
    expect(gradeCarnets(demande, carnets), JSON.stringify(carnets)).toBe(true);
    // Le cerveau qui ne relève rien rate la demande : le banc le voit.
    const { carnets: vides } = await jouer(demande);
    expect(gradeCarnets(demande, vides)).toBe(false);
  });
});

describe('ne pas retenir', () => {
  it.each(cas((demande) => demande.categorie.startsWith('ne-pas-retenir')))('%s', async (_id, demande) => {
    const [tour] = demande.tours;
    const { tours, carnets } = await jouer(demande, '1, 2, 3');
    // `filtre` : une règle a écarté la phrase, aucune question n'est posée, même à un cerveau qui garderait tout.
    if (demande.filtre) {
      expect(tours[0].relu).toBeNull();
      expect(carnets.fiches).toEqual([]);
    } else expect(tours[0].relu).not.toBeNull();
    expect(gradeCarnets(demande, { fiches: [], recettes: [] })).toBe(true);
    expect(gradeCarnets(demande, { fiches: [{ etat: 'retenu', texte: tour.texte }], recettes: [] })).toBe(false);
  });
});

describe('fait par les règles seules, dans la vraie session', () => {
  it.each(cas((demande) => demande.regles))('%s', async (_id, demande) => {
    const { appels, tours, carnets } = await jouer(demande);
    for (const [numero, tour] of tours.entries()) {
      const { requetes: _requetes, ...vu } = tour;
      expect(gradeTour(demande.tours[numero], tour), JSON.stringify(vu, null, 1)).toEqual({ comprise: true, bonOutil: true, reussie: true });
    }
    expect(gradeCarnets(demande, carnets), JSON.stringify(carnets)).toBe(true);
    expect(appels).toEqual([]);
  });
});

describe('la note des carnets', () => {
  const carnets = { fiches: [{ etat: 'retenu', texte: 'Travail : chez Citroën' }, { etat: 'ecarte', texte: 'Travail : chez Renault' }], recettes: ['Dossier client'] };
  it('l’ancienne réponse gardée à part, la nouvelle seule en service', () => {
    const attendu = { retenu: ['citroën'], jamaisRetenu: 'renault', ecarte: ['renault'], recettes: ['Dossier client'] };
    expect(gradeCarnets(attendu, carnets)).toBe(true);
    expect(gradeCarnets(attendu, { ...carnets, fiches: carnets.fiches.map((fiche) => ({ ...fiche, etat: 'retenu' })) })).toBe(false);
    expect(gradeCarnets(attendu, { ...carnets, fiches: carnets.fiches.slice(0, 1) })).toBe(false);
    expect(gradeCarnets(attendu, { ...carnets, recettes: [] })).toBe(false);
  });
  it('dit à une enceinte : à confirmer, jamais en service tout de suite', () => {
    const fiches = [{ etat: 'a-confirmer', texte: 'Chat : Félix' }];
    expect(gradeCarnets({ retenu: [], aConfirmer: ['félix'] }, { fiches, recettes: [] })).toBe(true);
    expect(gradeCarnets({ retenu: [] }, { fiches, recettes: [] })).toBe(false);
  });
});
