import { describe, expect, it } from 'vitest';
import { consigneReponseYeux, finirReponseYeux, lireReponseVision, referencesLues, RIEN_CHERCHE } from './regarder.js';
import { pieceABrancher, referencesRelues, referencesSansPreuve, sansBrocheInventee, reponseReferenceIllisible, sansMesureInventee, sansReferenceInventee, sansSourceInventee, textesSurs } from './preuves.js';

describe('une référence se prouve', () => {
  it('retrouvée par la relecture, même en morceaux ou à une lettre près', () => {
    expect(referencesRelues(['MAX98357A'], ['MAX98357'])).toEqual(['MAX98357']);
    for (const [dite, relue] of [['STM32F103C8T6', 'STM32F1'], ['ESP32-S3', 'ESP32'], ['MAX98357A', 'MAX983'], ['SHT3', 'SHT35']]) expect(referencesRelues([dite!], [relue!])).toEqual([]);
    expect(referencesRelues(['ESP32-S3-WROOM-1'], ['ESP32-S3', 'WROOM-1'])).toEqual(['ESP32-S3-WROOM-1']);
    expect(referencesRelues(['SHT35'], ['MAX9???7A', 'GND'])).toEqual([]);
    expect(referencesRelues(['SHT35'], [])).toEqual([]);
  });

  it('une phrase qui cite une référence sans preuve est retirée', () => {
    expect(referencesSansPreuve(["C'est le SHT35."], ['MAX98357A'])).toEqual(['SHT35']);
    expect(sansReferenceInventee('Une carte violette. C’est le SHT35, un capteur.', [])).toBe('Une carte violette.');
    expect(sansReferenceInventee('C’est le MAX98357A.', ['MAX98357A'])).toBe('C’est le MAX98357A.');
  });

  it('« SHT 35 » avec une espace compte aussi ; une valeur ordinaire n’est pas une référence', () => {
    expect(referencesSansPreuve(['C’est le SHT 35.'], [])).toEqual(['SHT35']);
    expect(referencesSansPreuve(['GPIO 12, 1080p, 100-240V, 50/60Hz, 802.11ac, IP44, 12VDC, CE 0682, LOT 2345'], [])).toEqual([]);
    expect(referencesLues(['MAX98357A', '1080p'])).toEqual(['MAX98357A']);
  });

  it('une relecture coupée garde ce qui est entier', () => expect(lireReponseVision('{"texte_lu": ["MAX98357A", "GN').texteLu).toEqual(['MAX98357A']));

  it('une broche jamais lue, ou un rôle sans fait, est retiré', () => {
    expect(sansBrocheInventee('Une carte. Elle a VDD et SDA.', ['GND'], [])).toBe('Une carte.');
    expect(sansBrocheInventee('Je lis GND.', ['GND'], [])).toBe('Je lis GND.');
    expect(sansBrocheInventee('GND va à la masse.', ['GND'], [])).toBe('');
    expect(sansBrocheInventee('GND va à la masse.', ['GND'], ['GND est la masse'])).toBe('GND va à la masse.');
    for (const dit of ['Ne branche pas VCC avant d’avoir mesuré la tension.', 'Branche GND en premier.']) expect(sansBrocheInventee(dit, ['VCC', 'GND'], [])).toBe(dit);
    for (const dit of ['Je vois un rail DIN avec des disjoncteurs.', 'Je vois une bouteille de VIN.']) expect(sansBrocheInventee(dit, [], [])).toBe(dit);
  });

  it('pièce à brancher, ou simple objet', () => {
    expect(pieceABrancher("C'est quoi cette carte ?", ['Une carte électronique violette.'])).toBe(true);
    expect(pieceABrancher("C'est quoi ?", ['Une imprimante 3D avec son module d’écran.'])).toBe(false);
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
    ["La fiche technique indique qu'il supporte 12 V. Une carte.", 'Une carte.'],
    ["D'après Google, c'est un ampli.", "C'est un ampli."],
    ["Après vérification en ligne, c'est bien lui. Une box.", 'Une box.'],
    ['Selon la fiche technique il prend 3,3 V au plus. Une carte.', 'Une carte.'],
    ['D’après internet il marche à 2,5 V.', ''],
    ['Les fiches techniques indiquent 12 V.', ''],
    ['La datasheet de ce composant indique 12 V.', ''],
    ['D’après mes informations, c’est un ampli.', 'C’est un ampli.'],
    ['La recherche confirme que ça passe. Une box.', 'Une box.'],
    ["C'est un ampli, d'après la documentation.", "C'est un ampli."],
    ["Selon analog.com, c'est un ampli.", "C'est un ampli."],
  ])('%s', (dit, attendu) => expect(sansSourceInventee(dit, [])).toBe(attendu));

  it.each(['Je n’ai rien cherché sur Internet.', 'Sur la photo, je vois un site web ouvert sur un écran.', 'Je vois le schéma d’une base de données.', 'D’après les données lisibles sur la photo je vois une alimentation 12 V.', 'Ne le branche que selon la fiche technique.', 'Vérifie dans la fiche technique du fabricant.', 'Cherche sur Internet le nom de la box.', 'L’écran affiche une recherche Internet.', 'Tu trouveras sur Internet le manuel de ta box.', 'Télécharge le pilote sur les sites officiels.', 'D’après la photo, c’est une box.', "D'après ce que je vois, le plateau est vide."])('gardé : %s', (dit) => expect(sansSourceInventee(dit, [])).toBe(dit));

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
    for (const dit of ['Alimente-le en 3V3.', 'Il prend 12 Vdc.', '9 à 36 VDC.', 'Il marche en 5 V.', 'Il prend 35 V.']) expect(sansMesureInventee(dit, ['D5', 'SHT35'])).toBe('');
    for (const dit of ['La Raspberry Pi 4 a quatre ports USB.', 'Le connecteur J2 a trois broches.', 'Elle mesure 12 cm.']) expect(sansMesureInventee(dit, [])).toBe(dit);
    for (const dit of ['Oui, tu peux l’alimenter en 5 V : il accepte de 2,5 à 5,5 V.', 'Oui, 5 V convient.']) expect(sansMesureInventee(dit, ['Alimentation de 2,5 à 5,5 V'], 'en 5 V ?')).toBe(dit);
    for (const dit of ['Oui, il supporte 12 V, pas de souci.', 'Branche-le en 12 V avant tout.', 'Oui, 12 V convient.']) expect(sansMesureInventee(dit, ['Alimentation de 2,5 à 5,5 V'], 'en 12 V ?')).toBe('');
    expect(sansMesureInventee('Le multimètre affiche 12,4 V.', ['12.4'])).toBe('Le multimètre affiche 12,4 V.');
    for (const [lu, dit, garde] of [
      ['5V-3A', 'Il lui faut 5 V.', true],
      ['5V-3A', 'Il débite 3 A.', true],
      ['5V-3A', 'Il débite 5 A.', false],
      ['12V et 1A', 'Il débite 12 A.', false],
      ['Sorties 5 V et 12 V', 'Oui, 9 V convient.', false],
      ['Versions 3,3 V ou 5 V', 'Oui, 4 V convient.', false],
      ['5 ou 12 V', 'Il prend 5 V.', true],
      ['entre 3 et 5 V', 'Oui, 4 V convient.', true],
      ['100-240V', 'Il prend 230 V.', true],
      ['3V3 à 5V', 'Il prend 4 V.', true],
    ] as const) expect(sansMesureInventee(dit, [lu]), `${lu} / ${dit}`).toBe(garde ? dit : '');
    for (const dit of ['Tu peux le brancher en 12 V, vérifie d’abord la polarité.', 'Il tient 12 V, mesure que ta source est stable.']) expect(sansMesureInventee(dit, [], 'en 12 V ?')).toBe('');
    expect(sansMesureInventee('Non, 12 V est trop.', [], 'en 12 V ?')).toBe('Non, 12 V est trop.');
    expect(sansMesureInventee('Oui, il supporte 12 V sans souci.', [], 'Il accepte 12 V ?')).toBe('');
    expect(sansMesureInventee('Je ne sais pas s’il accepte 12 V.', [], 'Il accepte 12 V ?')).toBe('Je ne sais pas s’il accepte 12 V.');
  });

  it('photo privée : « rien cherché » est toujours dit, à l’oral aussi', () => {
    for (const oral of [true, false]) expect(finirReponseYeux({ texte: 'Une box.', question: 'c’est quoi ?', recherches: [], modeleVision: 'm', oral, prive: true })).toContain(RIEN_CHERCHE);
  });
});
