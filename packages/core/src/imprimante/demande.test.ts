import { describe, expect, it } from 'vitest';
import { readSaid } from '../agent/said.js';
import { asksPrinterState, looksLikePrinterIntent, printerCannot, printerFocus, printerOrder, PRINTER_CANNOT_HEAT, PRINTER_CANNOT_POWER } from './demande.js';

const order = (text: string) => printerOrder(readSaid(text));

describe('imprimante 3D : les ordres évidents', () => {
  it.each([
    'où en est l’impression ?',
    'Jarvis, où en est l’imprimante ?',
    'elle en est où l’impression',
    'l’impression en est où ?',
    'ou en est limpression',
    'il reste combien de temps sur l’imprimante ?',
    'Combien de temps il reste pour l’impression ?',
    'il reste combien de temps à l’impression',
    'combien de temps encore pour l’impression ?',
    'l’impression finit quand ?',
    'dans combien de temps l’impression est finie ?',
    'est-ce que l’impression est finie ?',
    'l’impression est terminée ?',
    'l’imprimante est allumée ?',
    'est-ce que l’imprimante imprime toujours ?',
    'l’imprimante fait quoi ?',
    'quelle est la température du plateau ?',
    'la buse est à combien ?',
    'l’état de l’imprimante 3D',
  ])('lire l’état : %s', (text) => {
    expect(order(text)).toEqual({ tool: 'imprimante_etat', arguments: {} });
  });

  it.each([
    ['mets l’impression en pause', 'imprimante_pause'],
    ['Jarvis, tu peux mettre l’imprimante en pause ?', 'imprimante_pause'],
    ['mets l’impression en pose', 'imprimante_pause'],
    ['mé limpression en pose', 'imprimante_pause'],
    ['fé une foto de limprimante', 'imprimante_photo'],
    ['fais une pause de l’impression', 'imprimante_pause'],
    ['reprends l’impression', 'imprimante_reprendre'],
    ['continue l’impression s’il te plaît', 'imprimante_reprendre'],
    ['annule l’impression', 'imprimante_annuler'],
    ['arrête l’imprimante', 'imprimante_annuler'],
    ['stoppe l’impression en cours', 'imprimante_annuler'],
    ['quels fichiers il y a sur l’imprimante ?', 'imprimante_fichiers'],
    ['montre-moi les fichiers de l’imprimante', 'imprimante_fichiers'],
    ['liste les fichiers sur l’imprimante', 'imprimante_fichiers'],
    ['montre-moi l’imprimante', 'imprimante_photo'],
    ['prends une photo de l’impression', 'imprimante_photo'],
    ['montre la caméra de l’imprimante', 'imprimante_photo'],
  ])('%s', (text, tool) => {
    expect(order(text)?.tool).toBe(tool);
  });

  it('une photo demandée sur le téléphone', () => {
    expect(order('envoie-moi une photo de l’impression sur mon téléphone')).toEqual({ tool: 'imprimante_photo', arguments: { ou: 'telephone' } });
  });

  it.each([
    ['lance cale_porte.gcode', 'cale_porte'],
    ['imprime le fichier Cale-Porte v2.gcode', 'Cale-Porte v2'],
    ['lance le fichier cale de porte sur l’imprimante', 'cale de porte'],
    ['lance l’impression du fichier cale de porte', 'cale de porte'],
    ['relance la dernière impression', 'dernier'],
    ['réimprime le dernier fichier', 'dernier'],
  ])('lancer un fichier : %s', (text, fichier) => {
    expect(order(text)).toEqual({ tool: 'imprimante_lancer', arguments: { fichier } });
  });

  it.each([
    'imprime-la',
    'imprime ce document',
    'imprime le fichier devis.pdf',
    'imprime cette page sur l’imprimante',
    'lance l’impression',
    'lance l’impression de la version 2',
    'le plateau est vide, lance la suivante',
    'pause',
    'mets la musique en pause',
    'annule',
    'il reste combien de temps ?',
    'il reste combien de temps sur le minuteur ?',
    'j’ai l’impression que tu te trompes',
    'j’ai lancé une impression ce matin',
    'quelle imprimante 3D tu me conseilles ?',
    'lance Spotify',
    'lance le fichier vacances',
    'mets l’impression en pause et baisse la musique',
    'n’annule pas l’impression',
    'si l’impression est finie, éteins le PC',
  ])('pas ici : %s', (text) => {
    expect(order(text)).toBeNull();
  });

  it('la question dit ce qui l’intéresse', () => {
    expect(printerFocus('il reste combien de temps sur l’imprimante ?')).toBe('temps');
    expect(printerFocus('quelle est la température du plateau ?')).toBe('temperatures');
    expect(printerFocus('où en est l’impression ?')).toBe('tout');
  });
});

describe('imprimante 3D : l’équipe', () => {
  it.each(['tu peux me dire si l’imprimante a bientôt fini', 'regarde les fichiers de l’imprimante et lance celui du support', 'mets en pause l’impression 3D en cours'])('oui : %s', (text) => {
    expect(looksLikePrinterIntent(text)).toBe(true);
  });
  it.each([
    'j’ai l’impression que l’imprimante chauffe',
    'imprime ce document sur l’imprimante',
    'l’imprimante n’a plus d’encre, il reste une cartouche ?',
    'c’est quoi une imprimante 3D ?',
    'quel est le prix d’une imprimante 3D qui a fini ses tests',
    'donne-moi ton impression',
    'mets la musique en pause',
    'l’impression de ce rapport coûte cher',
    'cherche un tuto pour nettoyer la buse de l’imprimante',
    'comment changer la buse de l’imprimante 3D ?',
    'trouve sur internet la température du plateau pour le PETG sur l’imprimante',
  ])('non : %s', (text) => {
    expect(looksLikePrinterIntent(text)).toBe(false);
  });
});

describe('imprimante 3D : une question sur son état, lue avant le modèle', () => {
  it.each(['où en est l’impression ?', 'L’imprimante 3D, elle chauffe à combien en ce moment ?', 'dis, l’impression elle avance là ?', 'il reste encore longtemps à l’imprimante ?'])('oui : %s', (text) => {
    expect(asksPrinterState(text)).toBe(true);
  });
  it.each([
    'mets l’impression en pause',
    'continue l’impression',
    'lance le fichier cale sur l’imprimante',
    'quels fichiers il reste sur l’imprimante ?',
    'préviens-moi quand l’impression est finie',
    'j’ai l’impression qu’il reste du monde',
    'quel temps fait-il ?',
  ])('non : %s', (text) => {
    expect(asksPrinterState(text)).toBe(false);
  });
});

describe('imprimante 3D : ce que Jarvis ne fait pas', () => {
  const cannot = (text: string) => printerCannot(readSaid(text).plain);
  it.each(['chauffe le plateau à 60', 'préchauffe l’imprimante', 'mets la buse à 210', 'monte la température du plateau'])('chauffer : %s', (text) => {
    expect(cannot(text)).toBe(PRINTER_CANNOT_HEAT);
  });
  it.each(['éteins l’imprimante', 'allume l’imprimante 3D', 'redémarre Klipper'])('allumer, éteindre : %s', (text) => {
    expect(cannot(text)).toBe(PRINTER_CANNOT_POWER);
  });
  it.each(['mets l’imprimante en pause', 'le plateau est vide', 'éteins le PC', 'chauffe le salon', 'monte le son', 'mets le plateau à la poubelle'])('rien à dire : %s', (text) => {
    expect(cannot(text)).toBeNull();
  });
});
