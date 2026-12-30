import { describe, expect, it } from 'vitest';
import { derniereValeur, lireReprise, repriseAnnulee } from './reprise.js';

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
  ['mets un minuteur de 10 minutes, en fait 12', 'mets un minuteur de 12 minutes'],
  ['mets un minuteur de 10 minutes, attends, 12', 'mets un minuteur de 12 minutes'],
  ['mets un réveil à 6 heures, je me suis trompé, 7 heures', 'mets un réveil à 7 heures'],
  ['mets le volume à 30, correction 45', 'mets le volume à 45'],
  ['mets le volume à 30, désolé, 45', 'mets le volume à 45'],
  ['mets le volume à 30, je rectifie, 45', 'mets le volume à 45'],
  ['mets un réveil à 6 heures, oula non, 7 heures', 'mets un réveil à 7 heures'],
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
  // Vérificateur, correcteur et testeur, 30/12 : des marques que la liste d'avant ne connaissait pas, ou aucune marque.
  'mets du jazz, en fait du rock',
  // Relecture du 30/12 : la valeur d'après est celle qu'il écarte, ou n'est pas pour le premier emplacement.
  'mets un minuteur de 10 minutes, non pas 12',
  'mets le volume à 30 et la luminosité à, euh, 50',
  'rappelle-moi dans 10 minutes de mettre le four à, euh, 180',
  'mets un minuteur de 10 minutes et le volume à, enfin, 30',
  // La phrase finit sur la marque.
  'mets un minuteur de 10 minutes, non',
  'ajoute du lait à la liste de courses, non',
  'mets du jazz, annule',
  'demain, non, après-demain',
  'mets du métal, de la soul plutôt',
  'mets un réveil à 6 heures, je me suis trompé, 7 heures et demie',
  'mets un réveil à 6 heures trente, non, 7',
  'crée un dossier Photos, euh, Images',
  'je m’appelle Alice, non, Alix',
  'j’habite à Lyon, enfin non, à Nantes',
  'quel temps fait-il à Lyon, non, à Nantes',
  'quel est le cours de Airbus, non, de Nvidia',
  'note que le code du garage est bleu, enfin non, rouge',
  'mets le volume à 30, mettons plutôt à 45 pour cent',
  'c’est 45 que je voulais dire pour le volume',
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
  // Relecture du 30/12 : des phrases ordinaires que le repérage d'avant prenait pour des reprises.
  'bon, laisse tomber',
  // Testeur, 30/12 : « dire non à quelqu'un » n'est pas se reprendre.
  'rappelle-moi à 18 heures de dire non à Paul',
  'rappelle-moi de répondre non au devis',
  'ma mère, elle, annule toujours ses rappels',
  'le soir, oublie pas la lumière',
  'ah, non',
  'ajoute des yaourts non sucrés à la liste de courses',
  'ajoute de l’eau non gazeuse à la liste',
  'ajoute de la pâte à tarte mince à la liste',
  'ajoute à la liste de courses 6 œufs, du lait et 2 baguettes',
  'rappelle-moi de demander pardon à Marie',
  'rappelle-moi de faire la correction des copies à 18 heures',
  'rappelle-moi d’appeler enfin le garage à 18 heures',
  'rappelle-moi plutôt demain d’appeler le garage',
  'rappelle-moi le 12 à 18 heures, salle 4',
  'mets un minuteur de euh 10 minutes',
  'dis-moi euh la météo',
  'mets-moi plutôt du rock',
  'monte le son plutôt',
  'arrête la musique finalement',
  'tu peux mettre pause en fait',
  'mets Sum 41, piste 3',
  'quelle heure est-il finalement',
  'combien font 12 fois 3, plus 4',
  'note : digicode 4521, étage 3',
  'je voudrais plutôt 3 mm d’épaisseur',
  'fais-le plus haut finalement',
  'plus large en fait',
  'fais-moi plutôt une boîte de 80 par 60 par 40',
  // Une liste de cotes n'est pas une reprise.
  'fais une boîte de 80, 60 et 40',
  'fais une boîte de largeur 60, hauteur 40',
  'largeur 50, hauteur 30, profondeur 20',
  'une boîte de 100 par 60, paroi de 2',
  'ajoute 3 pommes, 2 poires',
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

describe('la réponse à une question de Jarvis, reprise', () => {
  it.each([
    ['10 minutes, non, 12', '12 minutes'],
    ['à 7 heures, non, 8 heures', '8 heures'],
    ['à 18 heures, euh non, 19 heures', '19 heures'],
    ['demain, non, après-demain', 'après-demain'],
    ['du jazz, enfin non, du rock', 'du rock'],
  ])('« %s » → « %s »', (dit, attendu) => {
    expect(derniereValeur(dit)).toBe(attendu);
  });
  it.each(['10 minutes', 'oui', 'non', 'des yaourts non sucrés', 'mets un minuteur de dix minutes pour les pâtes et un autre de vingt, non, de trente'])('« %s » : pas une réponse reprise', (dit) => {
    expect(derniereValeur(dit)).toBeNull();
  });
});

describe('une phrase qui finit par une annulation nette (mesuré par le testeur)', () => {
  it.each(['ajoute du thé à la liste, non rien, laisse', 'mets un minuteur de 9 minutes, non, laisse tomber', 'rappelle-moi à 18 heures de sortir, en fait oublie', 'mets du jazz, non, rien', 'ouvre Chrome, enfin non, tant pis', 'ajoute du sel, non non laisse'])('« %s » : annulée', (said) => {
    expect(lireReprise(said)).toEqual({ kind: 'reprise' });
    expect(repriseAnnulee(said)).toBe(true);
  });
  it.each(['le rappel du garage, finalement annule', 'mon réveil de 7 heures, en fait annule', 'le minuteur des pâtes, non, annule', 'la note sur le jardin, en fait oublie'])('« %s » : c’est une vraie demande d’annuler, pas « rien »', (said) => {
    expect(repriseAnnulee(said)).toBe(false);
  });
  it('après un ordre, « non, annule » vaut « rien »', () => {
    expect(repriseAnnulee('mets un minuteur de 10 minutes, non, annule')).toBe(true);
  });
  it.each(['mets du jazz, non, laisse le volume comme ça', 'ajoute du thé, non, du café', 'rappelle-moi de ne rien oublier', 'non rien de grave, ajoute du pain', 'annule le rappel du garage'])('« %s » : pas une annulation', (said) => {
    expect(repriseAnnulee(said)).toBe(false);
  });
});

describe('« A et non B » : c’est A qui est voulu (carte 04q, décision du testeur)', () => {
  it.each([
    ['mets un réveil à 7 heures 5 et non 7 heures 50', 'mets un réveil à 7 heures 5'],
    // Vérificateur, 30/12 : le jour dit après la valeur écartée reste.
    ['mets un réveil à 15 heures et non 16 demain', 'mets un réveil à 15 heures demain'],
    ['mets un réveil à 7 heures et non 8 lundi', 'mets un réveil à 7 heures lundi'],
    ['rappelle-moi d’arroser les tomates à 18 h et non 19 samedi', 'rappelle-moi d’arroser les tomates à 18 h samedi'],
    ['mets un réveil à 6 heures et non 7 heures après-demain matin', 'mets un réveil à 6 heures après-demain matin'],
    ['ajoute 2 baguettes à la liste et non 3 baguettes', 'ajoute 2 baguettes à la liste'],
    // Deuxième renvoi, 30/12 : les minutes de la valeur écartée partent avec elle.
    ['mets un réveil à 6h et non 8h45', 'mets un réveil à 6h'],
    ['mets un réveil à 5 heures et non 9 heures et demie mardi', 'mets un réveil à 5 heures mardi'],
    ['mets un réveil à 5 heures et non 9 heures moins le quart mardi', 'mets un réveil à 5 heures mardi'],
    ['mets un réveil à 5 heures et non 9 heures moins 10', 'mets un réveil à 5 heures'],
    ['mets un réveil à 6h10 et non 6h40', 'mets un réveil à 6h10'],
    ['mets un réveil à 9 heures 10 et non 9 heures 45 samedi matin', 'mets un réveil à 9 heures 10 samedi matin'],
    ['rappelle-moi à 17h et non 18h20 de sortir le chien', 'rappelle-moi à 17h de sortir le chien'],
    ['rappelle-moi de sortir le chien à 17 h 10 et non 17 h 50 demain', 'rappelle-moi de sortir le chien à 17 h 10 demain'],
    ['mets un minuteur de 3 heures et non 1 heure 20 minutes', 'mets un minuteur de 3 heures'],
    ['mets un minuteur de 4 minutes et non 2 minutes 30 secondes pour le thé', 'mets un minuteur de 4 minutes pour le thé'],
    ['mets un réveil à 6 heures et non 9 heures 15 lundi prochain', 'mets un réveil à 6 heures lundi prochain'],
    ['mets un réveil à 8 heures 15 et non 8 heures 45', 'mets un réveil à 8 heures 15'],
    ['mets un minuteur de 10 minutes et non 12', 'mets un minuteur de 10 minutes'],
    ['ajoute 2 baguettes à la liste et non 3', 'ajoute 2 baguettes à la liste'],
    ['mets le volume à 30 et non pas 40, merci', 'mets le volume à 30'],
    ['rappelle-moi à 18 h 30 et non à 19 h', 'rappelle-moi à 18 h 30'],
  ])('« %s » → « %s »', (said, text) => {
    expect(lireReprise(said)).toEqual({ kind: 'corrigee', text });
  });
  // Testeur et relecture, 30/12 : une reprise garde la valeur d'après ; un texte dicté n'est jamais amputé.
  it.each([
    'mets un réveil à 7 heures 40 et non, attends, 8 heures',
    'mets un minuteur de 10 minutes, mais non, 12',
    'mets 10 minutes oh mais non 12',
    'mets le réveil à 9 heures et, non, 10 heures',
    'mets le réveil à 9 heures et... non, 10 heures',
    'mets un réveil à 9 heures, et non, 10 heures',
    'écris à Paul que le rendez-vous est à 14 heures et non 15 heures',
    'note que la réunion est en salle 3 et non 4',
    'retiens que le code du cadenas est 4512 et non 4521',
    'combien font 12 fois 3 et non 4',
  ])('« %s » : jamais rendue avec la première valeur seule', (dit) => {
    const lu = lireReprise(dit);
    if (lu?.kind === 'corrigee') expect(lu.text).toMatch(/8 heures$|12$|10 heures$/);
    else expect(lu?.kind ?? 'reprise').toBe('reprise');
  });
  // Troisième renvoi, 30/12 : ce qui reste après la valeur écartée doit être compris en entier, sinon le modèle décide.
  it.each([
    'mets un réveil à 6 heures et non 9 heures vingt lundi', 'mets un réveil à 6 heures et non 9 heures quarante', 'mets un réveil à 6 heures et non 9 heures cinquante-cinq',
    'rappelle-moi à 6 heures et non 9 heures dix de vider la machine', 'mets un minuteur de 4 minutes et non 5 minutes vingt', 'mets un réveil à 6 heures et non 9 heures pile',
    // Relecture : le moment de la journée de l'heure écartée décalait l'heure gardée de douze heures.
    'mets un réveil à 9 heures et non 4 heures de l’après-midi', 'rappelle-moi à 8 heures et non 5 heures cet après-midi de rentrer le linge', 'mets un réveil à 6 heures et non 18 heures ce soir',
    'mets un réveil à 9 heures et non 1 heure de la nuit', 'rappelle-moi à 9 heures et non 4 heures de rentrer le linge cet aprem',
    'mets un réveil à 6 heures et non 9 heures et des poussières', 'mets un réveil à 6 heures et non 9 heures pétantes demain', 'rappelle-moi à 6 heures et non 9 heures de prendre les deux clés',
  ])('« %s » : un mot du reste n’est pas sûr, au modèle', (phrase) => {
    expect(lireReprise(phrase)).toEqual({ kind: 'reprise' });
  });
  it.each(['mets un réveil à 5 heures et non midi', 'mets un réveil à 5 heures et non neuf heures trente', 'mets un réveil à cinq heures et non minuit et demi', 'mets un réveil à 7 heures et non, attends, à 8 heures pour le train', 'ajoute du lait et non du thé', 'ajoute 3 pommes à la liste et non 5 sacs de riz', 'mets un réveil à 7 heures et non 8 9 demain', 'c’est à 7 heures et non 8 heures ?'])('« %s » : pas récrite, au modèle', (said) => {
    expect(lireReprise(said)).toEqual({ kind: 'reprise' });
  });
});
