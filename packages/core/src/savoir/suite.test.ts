import { describe, expect, it } from 'vitest';
import type { EntreeCarnet } from './carnet.js';
import { controlerFiche, elementsDeLaFiche, type FicheMonde } from './monde.js';
import { normaliserQuestion } from './carnet.js';
import { deQuoi, direDuCarnet, garder, modeleDit, preciser, sansElement, suiteSavoir } from './suite.js';

/** Véhicules, machines et réponses inventés. */
const lue = controlerFiche({
  vehicules: [{ marque: 'Exemplar', modele: 'Zita', annee: 2016 }, { marque: 'Exemplar', modele: 'Série 3' }],
  machines: [{ nom: 'Fictive M4 Max', genre: 'imprimante-3d' }],
  projets: [{ nom: 'Projet Secret' }],
});
const fiche = (lue as { fiche: FicheMonde }).fiche;
const [zita] = elementsDeLaFiche(fiche);
const nom = (question: string): string | null => {
  const quoi = deQuoi(question, fiche);
  return 'choix' in quoi ? quoi.question : (quoi.element?.nom ?? null);
};

describe('autour de la recherche vérifiée', () => {
  it('de quoi parle la question', () => {
    expect(nom('Quel fusible pour la clim de ma zita ?')).toBe('Zita');
    expect(nom('Quel fusible pour la clim de ma voiture ?')).toContain(' ou ');
    expect(nom('Quelle buse pour mon imprimante ?')).toBe('Fictive M4 Max');
    // Une autre marque, un mot du métier, un projet : rien de la fiche ne part.
    for (const question of ['Quel fusible pour une Peugeot 208 ?', 'Quelle résistance mettre en série avec une LED ?', 'Quel couple pour le servomoteur du projet secret ?']) expect(nom(question), question).toBeNull();
  });

  it('la question précisée garde ses mots', () => {
    expect(preciser('Quel fusible pour la clim de ma voiture ?', 'Exemplar Zita 2016')).toBe('Quel fusible pour la clim de ma Exemplar Zita 2016 ?');
    expect(preciser('Quelle buse pour mon imprimante ?', 'Fictive M4')).toBe('Quelle buse pour mon imprimante Fictive M4 ?');
    expect(preciser('Quel fusible pour la zita ?', 'Exemplar Zita 2016')).toBe('Quel fusible pour la zita (Exemplar Zita 2016) ?');
  });

  it('un modèle dit, ou tout autre chose', () => {
    expect(modeleDit('c’est une Clio 4 de 2016')).toBe('Clio 4 de 2016');
    for (const dit of ['une peugeot 208', 'clio 4 de 2016', 'Renault', 'oui, une zoé de 2019']) expect(modeleDit(dit), dit).not.toBeNull();
    for (const dit of ['laisse tomber', 'mets un minuteur de 10 minutes', 'mets 2 œufs', 'la lumière du salon', 'il est quelle heure ?', 'rappelle-moi la réunion de 2027', 'je ne sais pas']) expect(modeleDit(dit), dit).toBeNull();
  });

  it('ce qu’il dit juste après', () => {
    for (const dit of ['ça a marché', 'Super, ça a bien marché !', 'ca a marche', 'c’était ça', 'c’était la bonne réponse']) expect(suiteSavoir(dit), dit).toBe('marche');
    for (const dit of ['c’était faux', 'non c’est faux', 'ça n’a pas marché', 'ca a pas marché', 'c’est pas ça', 'tu t’es trompé', 'en fait c’était faux', 'finalement ça n’a pas marché']) expect(suiteSavoir(dit), dit).toBe('faux');
    for (const dit of ['cherche à nouveau', 'vérifie encore', 'refais la recherche', 'recherche encore une fois']) expect(suiteSavoir(dit), dit).toBe('encore');
    for (const dit of ['ça marche', 'ok merci', 'ça a marché pour l’impression ?', 'c’est faux de dire ça', 'cherche une vidéo', 'merci', 'est-ce que ça a marché']) expect(suiteSavoir(dit), dit).toBeNull();
  });

  const entree = (titre: string, reponse: string, id: string): EntreeCarnet => ({
    id, titre, reponse, question: normaliserQuestion(sansElement(titre, zita!)), sources: [], niveau: 'site', confiance: 'probable', element: { id: zita!.id, nom: zita!.nom }, date: '2026-12-20T10:00:00.000Z', retour: null, date_compte: false,
  });
  const quand = new Date('2026-12-28T10:00:00Z');

  it('les mêmes mots avec les chiffres dans un autre ordre ne sont pas la même question', () => {
    const une = 'Puis-je mettre un fusible de 10 A à la place de 15 A sur ma voiture ?';
    const autre = 'Puis-je mettre un fusible de 15 A à la place de 10 A sur ma voiture ?';
    let carnet = garder({ version: 1, entrees: [] }, entree(une, 'Il sautera.', 'a'), zita!);
    expect(direDuCarnet(carnet, autre, zita!, quand)).toBeNull();
    carnet = garder(carnet, entree(autre, 'Jamais.', 'b'), zita!);
    expect(carnet.entrees).toHaveLength(2);
    expect(direDuCarnet(carnet, une, zita!, quand)?.entree.id).toBe('a');
  });

  it('un sujet dangereux garde son avertissement depuis le carnet', () => {
    const question = 'Quel couple de serrage pour les étriers de frein de ma voiture ?';
    expect(direDuCarnet({ version: 1, entrees: [entree(question, '30 N·m.', 'a')] }, question, zita!, quand)!.texte).not.toMatch(/^D’après/);
  });
});
