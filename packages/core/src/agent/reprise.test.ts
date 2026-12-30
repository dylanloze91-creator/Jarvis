import { describe, expect, it } from 'vitest';
import { lireReprise } from './reprise.js';

// Carte 04m. Phrases inventées (celles de la carte servent d'exemples, pas d'examen).
const CORRIGEES: Array<[string, string]> = [
  ['rappelle-moi à 18 heures d’appeler le garage, non, plutôt à 19 heures', 'rappelle-moi à 19 heures d’appeler le garage'],
  ['mets un réveil à 6 heures, euh non, 6 heures et quart', 'mets un réveil à 6 heures et quart'],
  ['largeur 50, ou plutôt 55', 'largeur 55'],
  ['mets du métal, euh non, de la soul', 'mets de la soul'],
  ['ajoute des pommes à ma liste de courses, non, des poires', 'ajoute des poires à ma liste de courses'],
  // D'autres, de la même sorte.
  ['réveille-moi à 7 heures demain non plutôt à 7 heures et demie', 'réveille-moi à 7 heures et demie demain'],
  ['mets un réveil à 8h euh non 9h', 'mets un réveil à 9h'],
  ['rappelle-moi à midi de sortir le pain, pardon, à 13 heures', 'rappelle-moi à 13 heures de sortir le pain'],
  ['mets un minuteur de 10 minutes, non, 12', 'mets un minuteur de 12 minutes'],
  ['mets un minuteur de 10 minutes, euh non, 15 minutes', 'mets un minuteur de 15 minutes'],
  ['minuteur 5 minutes non 8', 'minuteur 8 minutes'],
  ['mets le volume à 30, je veux dire 40', 'mets le volume à 40'],
  ['fais une boîte de 80 de large, enfin non, 90', 'fais une boîte de 90 de large'],
  ['hauteur 20 mm, ou plutôt 25 mm', 'hauteur 25 mm'],
  ['mets du jazz, non, du rock', 'mets du rock'],
  ['lance une playlist de rap, ou plutôt une playlist de reggae', 'lance une playlist de reggae'],
  ['ajoute du lait à la liste de courses, euh non, de la crème', 'ajoute de la crème à la liste de courses'],
  ['ajoute du lait à la liste de courses, non, à la liste du bricolage', 'ajoute du lait à la liste du bricolage'],
  ['mets du jazz, non, mets du rock', 'mets du rock'],
  ['ouvre le dossier Photos, pardon, le dossier Factures', 'ouvre le dossier Factures'],
];

const DOUTEUSES = [
  // Deux heures, deux nombres : laquelle ? Rien n'est deviné.
  'rappelle-moi à 18 heures d’appeler à 19 heures le garage, non, à 20 heures',
  'mets un minuteur de 10 minutes pour les 2 œufs, non, 12',
  'ajoute des pommes et des poires, non, des bananes',
  // Il annule ou il ajoute.
  'mets du jazz, non, rien',
  'mets un réveil à 6 heures, non, laisse tomber',
  'ajoute des pommes à ma liste, non, des poires aussi',
  // Rien de la même sorte à remplacer.
  'mets du jazz, euh non, rock',
  'allume la lampe, non, éteins tout',
  // Deux reprises.
  'mets un réveil à 6 heures, non, 7 heures, non, 8 heures',
];

const INCHANGEES = [
  'non, rien',
  'non',
  'non merci',
  'une boîte sans couvercle',
  'mets du jazz',
  'rappelle-moi à 18 heures d’appeler le garage',
  'dis-moi si oui ou non il va pleuvoir',
  'je crois que non',
  'il a dit non à tout le monde',
  'moi non plus je ne sais pas',
  'pourquoi non ?',
  'mets plutôt du jazz',
  'je préfère plutôt le rouge',
  'enfin une bonne nouvelle',
  'pardon, mets du jazz',
  'ajoute du pain de mie non tranché à la liste',
  'c’est non négociable pour moi',
  'une vis non filetée de 20 mm',
  'cherche un film non violent pour ce soir',
  'mets Sinon de la chanteuse inventée',
];

describe('se reprendre au milieu d’une phrase', () => {
  it.each(CORRIGEES)('« %s » → « %s »', (dit, attendu) => {
    expect(lireReprise(dit)).toEqual({ kind: 'corrigee', text: attendu });
  });

  it.each(DOUTEUSES)('« %s » : douteuse, rien n’est deviné', (dit) => {
    expect(lireReprise(dit)).toEqual({ kind: 'douteuse' });
  });

  it.each(INCHANGEES)('« %s » n’est pas une reprise', (dit) => {
    expect(lireReprise(dit)).toBeNull();
  });
});
