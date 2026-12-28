import { describe, expect, it } from 'vitest';
import { consigneReponseYeux, finirReponseYeux, RIEN_CHERCHE } from './regarder.js';
import { pieceABrancher, referencesRelues, referencesSansPreuve, reponseReferenceIllisible, sansMesureInventee, sansReferenceInventee, sansSourceInventee, textesSurs } from './preuves.js';

describe('une référence se prouve', () => {
  it('retrouvée par la relecture, même en morceaux ou à une lettre près', () => {
    expect(referencesRelues(['MAX98357A'], ['MAX98357'])).toEqual(['MAX98357A']);
    expect(referencesRelues(['ESP32-S3-WROOM-1'], ['ESP32-S3', 'WROOM-1'])).toEqual(['ESP32-S3-WROOM-1']);
    expect(referencesRelues(['SHT35'], ['MAX9???7A', 'GND'])).toEqual([]);
    expect(referencesRelues(['SHT35'], [])).toEqual([]);
  });

  it('une phrase qui cite une référence sans preuve est retirée', () => {
    expect(referencesSansPreuve(["C'est le SHT35."], ['MAX98357A'])).toEqual(['SHT35']);
    expect(sansReferenceInventee('Une carte violette. C’est le SHT35, un capteur.', [])).toBe('Une carte violette.');
    expect(sansReferenceInventee('C’est le MAX98357A.', ['MAX98357A'])).toBe('C’est le MAX98357A.');
  });

  it('pièce à brancher, ou simple objet', () => {
    expect(pieceABrancher("C'est quoi cette carte ?", ['Une carte électronique violette.'])).toBe(true);
    expect(pieceABrancher("C'est quoi ?", ['Une imprimante 3D sur une table.'])).toBe(false);
  });

  it('la réponse illisible ne donne que les textes retrouvés à chaque lecture', () => {
    expect(textesSurs(['GND', 'SDA'], [['GND'], ['gnd', 'LRC']])).toEqual(['GND']);
    expect(reponseReferenceIllisible(['GND'])).toMatch(/pas à lire sa référence[\s\S]*GND/u);
  });
});

describe('une source se prouve', () => {
  it.each([
    ['D’après <site> fiables, c’est une box.', 'C’est une box.'],
    ["C'est une Creality, confirmée par la recherche web.", "C'est une Creality."],
    ["D'après les bases de données, c'est un micro.", "C'est un micro."],
    ["Selon analog.com, c'est un ampli.", "C'est un ampli."],
  ])('%s', (dit, attendu) => expect(sansSourceInventee(dit, [])).toBe(attendu));

  it.each(['Je n’ai rien cherché sur Internet.', 'D’après la photo, c’est une box.', "D'après ce que je vois, le plateau est vide."])('gardé : %s', (dit) => expect(sansSourceInventee(dit, [])).toBe(dit));

  it('une vraie source reste, une autre part', () => {
    const vraies = ['https://www.analog.com/max'];
    expect(sansSourceInventee("D'après analog.com, 2,5 à 5,5 V.", vraies)).toBe("D'après analog.com, 2,5 à 5,5 V.");
    expect(sansSourceInventee("D'après exemple.fr, 12 V.", vraies)).toBe('12 V.');
  });

  it('la consigne ne contient plus de modèle à recopier', () => {
    expect(consigneReponseYeux(false)).not.toContain('<site>');
    expect(consigneReponseYeux(false)).toContain('ne cite aucun site');
  });

  it('une tension sans appui est retirée', () => {
    expect(sansMesureInventee('Un ampli. Il marche de 2,4 à 5,5 V.', ['MAX98357A'])).toBe('Un ampli.');
    expect(sansMesureInventee('Il marche de 2,5 à 5,5 V.', ['Alimentation de 2.5V à 5.5V'])).toBe('Il marche de 2,5 à 5,5 V.');
  });

  it('photo privée : « rien cherché » est toujours dit, à l’oral aussi', () => {
    for (const oral of [true, false]) expect(finirReponseYeux({ texte: 'Une box.', question: 'c’est quoi ?', recherches: [], modeleVision: 'm', oral, prive: true })).toContain(RIEN_CHERCHE);
  });
});
