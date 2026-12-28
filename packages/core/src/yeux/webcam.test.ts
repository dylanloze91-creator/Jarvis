import { describe, expect, it } from 'vitest';
import { parseSettings } from '../settings.js';
import { demandeWebcam, pieceInterdite, webcamsPermises } from './webcam.js';

const bureau = { nom: 'Webcam A', piece: 'bureau' };
const salon = { nom: 'Webcam B', piece: 'salon' };
const deux = [bureau, salon];

describe('« regarde le bureau »', () => {
  it.each([
    ['regarde le bureau', bureau, ''],
    ['Jarvis, regarde le salon s’il te plaît', salon, ''],
    ['tu peux jeter un œil au bureau ?', bureau, ''],
    ['regarde le bureau et dis-moi si la lampe est allumée', bureau, 'regarde le bureau et dis-moi si la lampe est allumée'],
    ['regarde le salon, le chat est là ?', salon, 'regarde le salon, le chat est là ?'],
    ['qu’est-ce que tu vois sur la webcam du bureau ?', bureau, ''],
    ['prends une photo avec la webcam du salon', salon, ''],
    ['montre-moi la webcam du bureau', bureau, ''],
    ['regarde avec la webcam du bureau ce que je tiens', bureau, 'regarde avec la webcam du bureau ce que je tiens'],
    ['regarde la webcam du bureau maintenant', bureau, ''],
    ['tu vois quoi sur la webcam du bureau là', bureau, ''],
    ['regarde dans le bureau s’il y a quelqu’un', bureau, 'regarde dans le bureau s’il y a quelqu’un'],
    ['regarde le bureau s’il y a de la lumière', bureau, 'regarde le bureau s’il y a de la lumière'],
    ['regarde le bureau maintenant', bureau, ''],
  ])('« %s »', (text, webcam, question) => expect(demandeWebcam(text, deux)).toEqual({ webcam, question }));

  it('une seule webcam : pas besoin de la nommer ; plusieurs : il demande', () => {
    expect(demandeWebcam('regarde par la webcam', [bureau])).toEqual({ webcam: bureau, question: '' });
    expect(demandeWebcam('regarde par la webcam', deux)).toEqual({ dit: 'Quelle webcam : « bureau » ou « salon » ?' });
    expect(demandeWebcam('regarde la webcam du garage', deux)).toMatchObject({ dit: expect.stringContaining('garage') });
  });

  it.each([
    'regarde le bureau, il y a quoi comme fichiers ?',
    'regarde le bureau de mon PC',
    'montre-moi le bureau',
    'regarde sur le bureau il y a combien de PDF',
    'regarde sur le bureau : j’ai mis le zip ?',
    'regarde sur le bureau si le jeu Steam est là',
    'regarde sur mon bureau et dis-moi ce qu’il y a à ranger',
    'regarde la webcam du port de Nice',
    'range le bureau',
    'regarde le bureau et ferme Chrome',
    'regarde les prix des webcams',
    'regarde la webcam Logitech C920 sur Amazon',
    'c’est quoi la meilleure webcam ?',
    'montre-moi la caméra de l’imprimante',
    'regarde la météo',
    'regarde mes mails',
    'regarde le bureaucrate',
    'éteins la lampe du bureau',
    'regarde si le salon de l’auto est ouvert',
  ])('« %s » n’est pas pour la webcam', (text) => expect(demandeWebcam(text, deux)).toBeNull());

  it.each(['le bureau', 'mon bureau', 'Bureau', ' bureau '])('la pièce écrite « %s » se dit « le bureau »', (piece) => {
    const webcam = { nom: 'A', piece };
    expect(demandeWebcam('regarde le bureau', [webcam])).toEqual({ webcam, question: '' });
    expect(demandeWebcam('regarde la webcam du bureau', [webcam])).toEqual({ webcam, question: '' });
  });

  it('aucune webcam permise : rien ne change', () => {
    expect(demandeWebcam('regarde le bureau', [])).toBeNull();
    expect(parseSettings({})).not.toHaveProperty('yeux');
    expect(parseSettings({ yeux: { enabled: true } }).yeux).toEqual({ enabled: true });
  });

  it('jamais une chambre ni une salle de bain', () => {
    for (const piece of ['chambre', 'Chambre d’amis', 'ma chambre', 'salle de bain', 'WC', 'suite parentale', 'ch. parentale', 'sdb', 'bedroom']) expect(pieceInterdite(piece), piece).toBe(true);
    for (const piece of ['bureau', 'salon', 'atelier', 'antichambre']) expect(pieceInterdite(piece), piece).toBe(false);
    expect(webcamsPermises([bureau, { nom: 'X', piece: 'chambre' }, { nom: '', piece: 'salon' }])).toEqual([bureau]);
  });
});
