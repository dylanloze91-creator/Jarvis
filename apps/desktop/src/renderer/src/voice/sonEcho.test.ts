import { describe, expect, it } from 'vitest';
import { motsDits, nombreDit, sansSonEcho } from './sonEcho';

describe('ce que le micro reprend de Jarvis pendant un appel (18b)', () => {
  it.each([
    [0, 'zero'], [14, 'quatorze'], [17, 'dix sept'], [21, 'vingt et un'], [71, 'soixante et onze'], [80, 'quatre vingt'], [81, 'quatre vingt un'], [95, 'quatre vingt quinze'],
    [168, 'cent soixante huit'], [1000, 'mille'], [1250, 'mille deux cent cinquante'], [2_000_003, 'deux million trois'],
  ])('%i se dit « %s »', (n, dit) => expect(nombreDit(n)).toBe(dit));

  it.each([
    ['12 × 14 = 168.', 'Douze fois quatorze égale cent soixante-huit.'],
    ['12 x 14', '12 × 14'],
    ['Il est 02 h 48.', 'Il est 2h48.'],
    ['Il est 2 heures 48', 'il est 02:48'],
    ['15 % de 1 250 € = 187,5 €', '15 pour cent de 1250 euros égale 187.5 euros'],
    ['10 − 3 = 7', 'dix moins trois égal sept'],
    ['20 °C', 'vingt degrés'],
    ['80 mm', 'quatre-vingts millimètres'],
  ])('« %s » et « %s » se prononcent pareil', (a, b) => expect(motsDits(a)).toEqual(motsDits(b)));

  // Renvoi du 2 janvier : sur haut-parleurs, il se répondait après un calcul.
  it.each([
    ['12 fois', '12 × 14 = 168.'],
    ['Douze fois quatorze', '12 × 14 = 168.'],
    ['12 fois 14 égale', '12 × 14 = 168.'],
    ['égale 168', '12 × 14 = 168.'],
    ['est égal à 168.', '12 × 14 = 168.'],
    ['168', '12 × 14 = 168.'],
    ['68.', '12 × 14 = 168.'],
    ['il est 2h48', 'Il est 02 h 48.'],
    ['2h48.', 'Il est 02 h 48.'],
    ['Vendredi 2 janvier', 'Nous sommes le vendredi 2 janvier 2027.'],
    ['36 euros', '15 % de 240 € = 36 €.'],
    ['En pause.', 'En pause.'],
    ['minuteur de 10 minutes', 'C’est parti pour un minuteur de 10 min.'],
    ['il était une fois un marchand', 'Il était une fois un marchand de nuages.'],
  ])('« %s » repris de « %s » : c’était lui', (entendu, dit) => expect(sansSonEcho(entendu, dit)).toBe(''));

  it.each([
    ['douze fois quinze', '12 × 14 = 168.'],
    ['et divisé par deux', '12 × 14 = 168.'],
    ['168 plus 12', '12 × 14 = 168.'],
    ['quelle heure est-il', '12 × 14 = 168.'],
    ['plutôt cinq minutes', 'C’est parti pour un minuteur de 10 min.'],
    ['et demain', 'Il fait 12 °C à Lyon aujourd’hui.'],
    ['oui', '12 × 14 = 168.'],
    ['9 h 30', 'Tu préfères 9 h 30 ou 10 h ?'],
    ['neuf heures', 'Tu préfères 9 h ou 10 h ?'],
    ['du jazz', 'J’ai du jazz et du rock, dis-moi.'],
    ['annule', 'Dis annule pour arrêter.'],
    ['12 fois', null],
  ])('« %s » dit pendant « %s » reste une demande', (entendu, dit) => expect(sansSonEcho(entendu, dit)).toBe(entendu));

  it('« stop » écrit à la suite de ses mots à lui reste un « stop »', () => {
    expect(sansSonEcho('12 fois 14 égale stop', '12 × 14 = 168.')).toBe('stop');
    expect(sansSonEcho('un fichier. Stop.', 'J’ai besoin de ton accord pour supprimer un fichier, regarde l’écran.')).toBe('Stop.');
    expect(sansSonEcho('pour supprimer un fichier tais-toi', 'J’ai besoin de ton accord pour supprimer un fichier, regarde l’écran.')).toBe('tais-toi');
    expect(sansSonEcho('la musique stop', 'Tu veux que je mette de la musique ?')).toBe('stop');
  });
});
