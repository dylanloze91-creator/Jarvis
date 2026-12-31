import { describe, expect, it } from 'vitest';
import type { Enquete, PageLue } from '../savoir/enquete.js';
import { stripScreenDetail } from '../projets/point.js';
import { choisirIdee, demandeMemoire, direPageNuit, ecrirePageNuit, faitDe, lireDemandeNuit, lireMemoire, lirePlanNuit, nomsPropres, peutSortir, reponsesDeLaNuit, type FaitNuit } from './creuser.js';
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
    ['vas-y, creuse cette idée cette nuit', null, true], ['oui creuse cette idée ce soir', null, true], ['tu me creuses ça pour demain matin ?', null, true], ['creuse-la cette nuit', null, true],
    ['cette nuit tu creuses mon idée', null, true], ['creusez cette idée cette nuit', null, true], ['il faudrait que tu creuses ça cette nuit', null, true],
    ['creuse cette nuit l’idée du porte-clés', 'porte cles', true], ['je veux que tu creuses cette idée cette nuit', null, true], ['prépare cette idée pour demain matin', null, true],
  ])('« %s »', (dit, sujet, nuit) => expect(lireDemandeNuit(dit)).toEqual({ sorte: 'creuser', sujet, nuit }));
  it.each([
    ['annule l’idée de cette nuit', 'annuler'], ['ne creuse rien cette nuit', 'annuler'], ['finalement ne la creuse pas', 'annuler'], ['arrête de creuser cette idée', 'annuler'], ['ne creuse pas ça cette nuit', 'annuler'], ['tu ne la creuses pas cette nuit', 'annuler'], ['tu creuses quoi cette nuit ?', 'quoi'],
    ['montre-moi l’idée de cette nuit', 'montrer'], ['qu’est-ce que tu as trouvé cette nuit ?', 'montrer'], ['t’as creusé mon idée ?', 'montrer'],
  ])('« %s » : %s', (dit, sorte) => expect(lireDemandeNuit(dit)?.sorte).toBe(sorte));
  it.each(['creuse un trou pour l’arbre', 'prépare un rappel ce soir', 'mets de la musique cette nuit', 'travaille sur le code cette nuit', 'montre-moi la page', 'annule le rappel de ce soir', 'tu as une idée pour ce soir ?', 'explique cette idée', 'montre-moi la photo de cette nuit', 'idée : creuser une piscine',
    'prépare ça pour demain', 'tu creuses mon idée de porte-clés ?', 'prépare ça ce soir', 'travaille sur ça ce soir', 'prépare mon idée de repas pour ce soir', 'prépare cette idée pour demain : appeler le plombier', 'creuse ça', 'travaille sur cette idée', 'arrête', 'laisse tomber'])('pas pour elle : « %s »', (dit) => expect(lireDemandeNuit(dit)).toBeNull());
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
    // Un mot sur deux ne suffit pas ; « VX » compte.
    expect(choisir('lampes de voiture')).toBeNull();
    expect(choisirIdee([{ ...idees[0]!, projet: 'VX' }, idees[1]!], { sorte: 'creuser', sujet: 'vx', nuit: true }, NOW)).toMatchObject({ idee: { id: 'a' } });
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
  it.each([
    ['un site pour le garage martin à villeneuve', 'Que fait le garage Martin ?', []],
    ['camille voudrait un nichoir', 'Quel nichoir pour Camille ?', ['camille']],
    ['un cadeau pour camille', 'Quel cadeau plaît à Camille ?', []],
    ['Sofiane veut un logo', 'Quel logo pour Sofiane ?', []],
    ['un stand à villeneuve', 'Où poser un stand à Villeneuve ?', []],
    ['un logo pour la société DURAND', 'Que vend la société Durand ?', []],
    ['un cadeau pour Marie-lou', 'Quel cadeau pour Marie Lou ?', []],
    ['un abri au 12 rue des lilas à saint-jean', 'Peut-on bâtir un abri rue des Lilas ?', []],
    ['un tableau pour monsieur de la fontaine', 'Quel tableau aime Fontaine ?', []],
    ['un support pour la voiture AB-123-CD', 'Quel support pour la voiture AB-123-CD ?', []],
  ])('« %s » : la question qui le dit ne part pas', (dite, question, noms) => expect(peutSortir(question, dite, noms)).toBe(false));
  it('les noms vus par le modèle comptent ; sans cette liste, le plan est refusé', () => {
    const questions = [{ rubrique: 'comment', question: 'Quel bois pour un nichoir ?' }, { rubrique: 'bloque', question: 'Où habite sofiane ?' }];
    expect(lirePlanNuit(JSON.stringify({ titre: 'Nichoir', noms: ['sofiane'], questions }), 'sofiane veut un nichoir')?.questions).toHaveLength(1);
    expect(lirePlanNuit(JSON.stringify({ titre: 'Nichoir', questions }), 'sofiane veut un nichoir')).toBeNull();
  });
  it('ni image, ni lien, ni balise, ni valeur que l’idée ne dit pas', () => {
    const lues = (question: string, dite = 'Une lampe en 12 V') => lirePlanNuit(JSON.stringify({ titre: 'x', noms: [], questions: [{ rubrique: 'comment', question }] }), dite);
    for (const mauvaise of ['![x](//evil.exemple) Comment souder une LED ?', '<img src=//e.exemple/a> Comment souder ?', 'Que dit www.exemple.fr des lampes ?', 'Pourquoi une lampe coûte 45 € ?', 'Pourquoi une lampe marche en 24 V ?', 'Pourquoi une lampe marche en cinquante volts ?', 'Que faire au-delà de 10 m² ?']) expect(lues(mauvaise), mauvaise).toBeNull();
    expect(lues('Quelle section de fil pour une lampe en 12 V ?')).not.toBeNull();
  });
  it('triées par rubrique, sans doublon ni question d’ailleurs', () => {
    const plan = lirePlanNuit(JSON.stringify({ titre: 'Porte-clés `NFC`', noms: ['Camille', 'martin'], questions: [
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
      comment: ['Dessine le porte-clés avec un creux pour la puce.', 'Imprime pendant deux heures.', 'Chauffe à 230 degrés.', 'Va sur www.exemple.fr pour commander.', 'J’ai déjà commandé les puces.', 'C’est gratuit et rapide à faire.', 'Colle la puce, puis referme la coque.',
        ...['Il faut seize volts.', 'Compte treize heures en tout.', 'Cela prend une heure.', 'La pièce pèse un kilo.', 'Il faut une douzaine de vis.', 'Le budget est de quelques centaines.', 'Compte vingt balles.', 'On la trouve à moitié prix.', 'La garantie est d’un an.', 'Compte une bonne semaine de travail.', 'Il faut un petit quart d’heure.', 'J’ai bien commandé les pièces.', 'Les pièces sont commandées.', 'Je viens de commander les pièces.', 'Je l’ai déjà commandé.', 'Je les ai achetées hier.']],
      bloque: 'Une puce posée sur du métal se lit mal.',
    }));
    expect(lu).toEqual({ quoi: ['Un porte-clés qui ouvre une page quand on approche un téléphone.'], comment: ['Dessine le porte-clés avec un creux pour la puce.', 'Colle la puce, puis referme la coque.'], bloque: ['Une puce posée sur du métal se lit mal.'] });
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
  it('le topo ne dit « vérifiée » que d’une réponse sûre', () => {
    const [doute, sur] = [fait, { ...fait, confiance: 'Probable' as const }];
    expect([[], [sur], [sur, sur, perdu], [doute], [doute, doute], [sur, doute], [sur, doute, doute]].map(reponsesDeLaNuit)).toEqual([
      ', mais sans rien trouver de sûr', ', avec une réponse vérifiée', ', avec 2 réponses vérifiées', ', avec une réponse, mais pas sûre', ', avec 2 réponses, mais aucune n’est sûre', ', avec 2 réponses, dont une pas sûre', ', avec 3 réponses, dont 2 pas sûres',
    ]);
  });
  it('chaque valeur a son lien et sa date ; le reste est dit de mémoire ; ce qui manque est dit', () => {
    expect(ecrirePageNuit({ idee: 'Un porte-clés', faits: [fait, perdu], memoire }).split('\n').filter(Boolean)).toEqual([
      '**L’idée de cette nuit**', '- « Un porte-clés »',
      '**Comment faire (de mémoire, pas vérifié)**', '- Étape 1 : Dessine-le.', '- Étape 2 : Imprime-le.',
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
