import { describe, expect, it } from 'vitest';
import type { Enquete, PageLue } from '../savoir/enquete.js';
import { stripScreenDetail } from '../projets/point.js';
import { choisirIdee, demandeMemoire, direPageNuit, ecrirePageNuit, faitDe, lireDemandeNuit, lireMemoire, lirePlanNuit, nomsPropres, peutSortir, type FaitNuit } from './creuser.js';
import type { Idee } from './idees.js';

/** Carte 15c. Idées, prénoms, pages et prix inventés. */
const NOW = new Date(2026, 11, 31, 2, 0).getTime();

describe('« creuse cette idée cette nuit »', () => {
  it.each<[string, string | null, boolean]>([
    ['Creuse cette idée cette nuit', null, true],
    ['Jarvis, cette nuit, creuse l’idée du porte-clés', 'porte cles', true],
    ['tu peux creuser la dernière idée cette nuit ?', null, true],
    ['prépare-moi l’idée du rover pour demain matin', 'rover', true],
    ['creuse mon idée de bandeau lumineux ce soir s’il te plaît', 'bandeau lumineux', true],
    ['creuse ça cette nuit', null, true],
    ['Étudie l’idée sur les lampes', 'lampes', false],
  ])('« %s »', (dit, sujet, nuit) => expect(lireDemandeNuit(dit)).toEqual({ sorte: 'creuser', sujet, nuit }));
  it.each([
    ['annule l’idée de cette nuit', 'annuler'], ['ne creuse rien cette nuit', 'annuler'], ['tu creuses quoi cette nuit ?', 'quoi'],
    ['montre-moi l’idée de cette nuit', 'montrer'], ['qu’est-ce que tu as trouvé cette nuit ?', 'montrer'], ['t’as creusé mon idée ?', 'montrer'],
  ])('« %s » : %s', (dit, sorte) => expect(lireDemandeNuit(dit)?.sorte).toBe(sorte));
  it.each(['creuse un trou pour l’arbre', 'prépare un rappel ce soir', 'mets de la musique cette nuit', 'travaille sur le code cette nuit', 'montre-moi la page', 'annule le rappel de ce soir', 'tu as une idée pour ce soir ?', 'explique cette idée', 'montre-moi la photo de cette nuit', 'idée : creuser une piscine'])('pas pour elle : « %s »', (dit) => expect(lireDemandeNuit(dit)).toBeNull());
});

const idee = (id: string, texte: string, ilYA: number, etat: Idee['etat'] = 'gardee'): Idee => ({ id, texte, date: new Date(NOW - ilYA).toISOString(), projet: null, etat });
describe('l’idée désignée', () => {
  const idees = [idee('a', 'Un porte-clés avec le logo du client', 9e6), idee('b', 'Des lampes solaires pour le jardin', 8e6), idee('c', 'Des lampes pour l’atelier', 7e6), idee('d', 'Un robot jongleur', 1e6, 'ecartee')];
  const choisir = (sujet: string | null, nuit = true) => choisirIdee(idees, { sorte: 'creuser', sujet, nuit }, NOW);
  it('la dernière, ou celle qu’il nomme ; jamais une idée écartée', () => {
    expect(choisir(null)).toEqual({ idee: idees[2] });
    expect(choisir('porte cles')).toEqual({ idee: idees[0] });
    expect(choisir('lampes solaires')).toEqual({ idee: idees[1] });
    expect(choisir('robot jongleur')).toBeNull();
  });
  it('deux qui se ressemblent : il choisit', () => expect(choisir('lampes')).toEqual({ plusieurs: [idees[2], idees[1]] }));
  it('« creuse cette idée », sans « cette nuit », bien après : il parle de la discussion', () => expect(choisir(null, false)).toBeNull());
});

describe('les questions', () => {
  const IDEE = 'Un porte-clés en TPU pour Camille, avec un ESP32 et une puce NFC, comme celui de la cliente martin';
  it('les noms propres restent sur le PC, une référence ou une marque connue peut sortir', () => {
    expect(nomsPropres(IDEE).sort()).toEqual(['camille', 'martin']);
    expect(nomsPropres('Une pièce pour ma Bambu et mon Raspberry')).toEqual([]);
    expect([peutSortir('Combien coûte une bobine de TPU ?', IDEE), peutSortir('Quel cadeau pour Camille ?', IDEE), peutSortir('Que vend Martin ?', IDEE), peutSortir('Qui a le 06 12 34 56 78 ?', IDEE)]).toEqual([true, false, false, false]);
  });
  it('triées par rubrique, sans doublon ni question d’ailleurs', () => {
    const plan = lirePlanNuit(JSON.stringify({ titre: '**Porte-clés** NFC', questions: [
      { rubrique: 'cout', question: 'Combien coûte une bobine de filament TPU' }, { rubrique: 'cout', question: 'Combien coûte une bobine de filament TPU ?' },
      { rubrique: 'quoi', question: 'Qu’est-ce qu’une puce NFC ?' }, { rubrique: 'autre', question: 'Quelle est la couleur du ciel ?' },
      { rubrique: 'comment', question: 'What is the best way to print it with the printer?' }, { rubrique: 'bloque', question: 'Que dit Camille du porte-clés ?' },
    ] }), IDEE);
    expect(plan).toEqual({ titre: 'Porte-clés NFC', questions: [{ rubrique: 'quoi', question: 'Qu’est-ce qu’une puce NFC ?' }, { rubrique: 'cout', question: 'Combien coûte une bobine de filament TPU ?' }] });
    for (const reponse of ['', 'désolé', '{"questions":[]}', '{"titre":"x"}']) expect(lirePlanNuit(reponse, IDEE)).toBeNull();
  });
});

describe('de mémoire : aucune valeur, aucun lien, rien de « fait »', () => {
  it('la phrase qui en porte une tombe, les autres restent', () => {
    const lu = lireMemoire(JSON.stringify({
      quoi: ['Un porte-clés qui ouvre une page quand on approche un téléphone.', 'Il coûte 3 euros.'],
      comment: ['Dessine le porte-clés avec un creux pour la puce.', 'Imprime pendant deux heures.', 'Chauffe à 230 degrés.', 'Va sur www.exemple.fr pour commander.', 'J’ai déjà commandé les puces.', 'C’est gratuit et rapide à faire.', 'Colle la puce, puis referme les deux moitiés.'],
      bloque: 'Une puce posée sur du métal se lit mal.',
    }));
    expect(lu).toEqual({ quoi: ['Un porte-clés qui ouvre une page quand on approche un téléphone.'], comment: ['Dessine le porte-clés avec un creux pour la puce.', 'Colle la puce, puis referme les deux moitiés.'], bloque: ['Une puce posée sur du métal se lit mal.'] });
    expect(lireMemoire('rien')).toEqual({ quoi: [], comment: [], bloque: [] });
  });
});

const page = (url: string): PageLue => ({ url, titre: 'Bobine TPU', niveau: 'site', texte: '' });
const enquete = (plus: Partial<Enquete>): Enquete => ({ issue: 'trouve', texte: 'Une bobine coûte 24,90 €.\n\n**Pas sûr** : une seule source, peu connue.\n\nSources (recherche web du 31/12/2026) :\n- [1] Bobine', confiance: 'Pas sûr', reponse: 'x', pages: [], preuves: [{ page: page('https://boutique.exemple/tpu'), extrait: 'x' }], refus: [], ...plus });
const PRIX = { rubrique: 'cout' as const, question: 'Combien coûte une bobine de TPU ?' };

describe('la page', () => {
  const fait = faitDe(PRIX, enquete({}), NOW);
  const perdu: FaitNuit = faitDe({ rubrique: 'bloque', question: 'Quelle règle pour vendre un porte-clés ?' }, enquete({ issue: 'rien', preuves: [] }), NOW);
  const memoire = { quoi: [], comment: ['Dessine-le.', 'Imprime-le.'], bloque: [] };
  it('chaque valeur a son lien et sa date ; le reste est dit de mémoire ; ce qui manque est dit', () => {
    expect(ecrirePageNuit({ idee: 'Un porte-clés', faits: [fait, perdu], memoire }).split('\n').filter(Boolean)).toEqual([
      '**L’idée de cette nuit**', '- « Un porte-clés »',
      '**Comment faire**', '**De mémoire, pas vérifié**', '- Étape 1 : Dessine-le.', '- Étape 2 : Imprime-le.',
      '**Ce que ça coûte**', '- Combien coûte une bobine de TPU ? Une bobine coûte 24,90 €. **Pas sûr** : une seule source, peu connue. ([boutique.exemple](https://boutique.exemple/tpu), lu le 31/12/2026)',
      '**Cherché, sans réponse sûre**', '- Quelle règle pour vendre un porte-clés ?',
      '**À savoir**', '- J’ai seulement cherché et écrit : rien n’est acheté, installé ni changé.',
    ]);
  });
  it('sans prix sûr, c’est dit ; un danger passe devant', () => {
    const dite = ecrirePageNuit({ idee: 'Une lampe sur batterie lithium', faits: [perdu], memoire });
    expect(dite).toContain('Je n’ai trouvé aucun prix sûr');
    expect(dite.split('\n').filter(Boolean)[2]).toMatch(/^- Attention : une batterie au lithium/);
  });
  it('une preuve sans adresse sûre ne se cite pas : rien n’est affirmé', () => {
    for (const url of ['javascript:alert(1)', 'https://x.fr/a)b', 'fichier.pdf']) expect(faitDe(PRIX, enquete({ preuves: [{ page: page(url), extrait: 'x' }] }), NOW).texte).toBeNull();
    expect(faitDe(PRIX, enquete({ issue: 'pas-lu' }), NOW).texte).toBeNull();
  });
  it('à voix haute : une phrase, jamais la page', () => {
    const tout = { idee: 'Un porte-clés', faits: [fait, perdu], memoire };
    expect(direPageNuit(tout)).toBe('J’ai creusé ton idée. J’ai vérifié une réponse, dont un prix. Le détail est à l’écran.');
    expect(stripScreenDetail(`Voilà.\n\n${ecrirePageNuit(tout)}`)).toBe('Voilà.');
  });
  it('le modèle reçoit ce qui est vérifié, pas ce qui manque', () => expect(demandeMemoire('Un porte-clés', [fait, perdu])).toMatch(/Déjà trouvé :\n- Combien coûte[^\n]*$/));
});
