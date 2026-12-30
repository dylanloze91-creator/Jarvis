import { describe, expect, it } from 'vitest';
import { lireReprise } from './reprise.js';

// Carte 04m. Phrases inventées.
const CORRIGEES: Array<[string, string]> = [
  ['largeur 50, ou plutôt 55', 'largeur 55'],
  ['rappelle-moi à 18 heures d’appeler le garage, non, plutôt à 19 heures', 'rappelle-moi à 19 heures d’appeler le garage'],
  ['mets le volume à 30, je veux dire 40', 'mets le volume à 40'],
  ['mets un minuteur de 10 minutes, non, 12', 'mets un minuteur de 12 minutes'],
  ['mets un minuteur de 10 minutes, euh non, 15 minutes', 'mets un minuteur de 15 minutes'],
  ['minuteur 5 minutes non 8', 'minuteur 8 minutes'],
  ['fais une boîte de 80 de large, enfin non, 90', 'fais une boîte de 90 de large'],
  ['hauteur 20 mm, ou plutôt 25 mm', 'hauteur 25 mm'],
  ['fais un trou de 8, ah non, 10', 'fais un trou de 10'],
  ['fais un trou de 8, ah non, de 10', 'fais un trou de 10'],
  ['rappelle-moi dans 20 minutes de sortir le gâteau, non, dans 25 minutes', 'rappelle-moi dans 25 minutes de sortir le gâteau'],
  ['rappelle-moi dans 20 minutes de sortir le gâteau, non, 25', 'rappelle-moi dans 25 minutes de sortir le gâteau'],
  ['mets un réveil à 6 heures, euh, 7', 'mets un réveil à 7 heures'],
  // Ce que la première méthode ratait.
  ['mets un réveil à 6 heures, finalement 7 heures', 'mets un réveil à 7 heures'],
  ['mets un réveil à 6 heures, plutôt 7 heures', 'mets un réveil à 7 heures'],
  ['mets un rappel à 17 heures, nan, 18 heures', 'mets un rappel à 18 heures'],
  ['mets un réveil à 18h, oups, 19h', 'mets un réveil à 19h'],
];

/** Une reprise possible : aucune règle rapide n'agit, le modèle de l'équipe lit la phrase entière. */
const REPRISES = [
  'mets un réveil à 6 heures, euh non, 6 heures et quart',
  'mets du métal, euh non, de la soul',
  'ajoute des pommes à ma liste de courses, non, des poires',
  // Ce que la première méthode récrivait de travers.
  'quel temps fait-il à Lyon demain, non, à Marseille',
  'rappelle-moi ce midi d’appeler le garage, non, à 13 heures',
  'retire le lait de la liste de courses, non, le beurre',
  'mets un réveil à 7 heures, non, un minuteur de 10 minutes',
  'ajoute du lait et un pain, non, 2',
  'fais une boîte de 80 par 60, non, de 90 par 60',
  'fais une boîte de 100 par 60 par 40, non, 100 par 70 par 40',
  'largeur 50, hauteur 30, ou plutôt hauteur 35',
  // Ce qu'elle ratait.
  'mets du jazz non du rock',
  'ajoute des pommes à ma liste de courses non des poires',
  'mets un minuteur de 90 secondes, non, 2 minutes',
  'ouvre Chrome, non, Firefox',
  'rappelle-moi lundi de sortir les poubelles, non, mardi',
  'mets un réveil à 6 heures, non, 7 heures, non, 8 heures',
  'mets du jazz, non, rien',
  'mets un réveil à 6 heures et quart, non, 7 heures',
  'mets un réveil à 18h30, non, 19',
  'Est-ce qu’il vaut mieux partir à 8 heures ou plutôt à 9 heures ?',
];

const INCHANGEES = [
  'non, rien',
  'non',
  'non merci',
  'pardon ?',
  'plutôt oui',
  'une boîte sans couvercle',
  'mets du jazz',
  'rappelle-moi à 18 heures d’appeler le garage',
  'mets un minuteur de 10 minutes',
  'ajoute du pain et des œufs à ma liste de courses',
  'largeur 50, hauteur 30',
  'mets Sinon de la chanteuse inventée',
  'ouvre le dossier Canon',
  'cherche la ville de Nantes',
  'mets un réveil à 6 heures et quart',
];

describe('se reprendre au milieu d’une phrase', () => {
  it.each(CORRIGEES)('un seul nombre avant, un seul après : « %s » → « %s »', (dit, attendu) => {
    expect(lireReprise(dit)).toEqual({ kind: 'corrigee', text: attendu });
  });

  it.each(REPRISES)('« %s » : reprise possible, rien n’est récrit', (dit) => {
    expect(lireReprise(dit)).toEqual({ kind: 'reprise' });
  });

  it.each(INCHANGEES)('« %s » n’est pas une reprise', (dit) => {
    expect(lireReprise(dit)).toBeNull();
  });
});
