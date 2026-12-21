import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PhraseDylan } from '@jarvis/core';
import { cheminsOutils3d, creerExemplesStyle, exemplePourEquipe, lireRecueil } from './brancher.js';

const phrase = (outil: string, plus: Partial<PhraseDylan> = {}): PhraseDylan => ({
  id: `x-${outil}`,
  categorie: 'rover',
  phrase: 'une phrase',
  mal_transcrite: 'une frase',
  intention: 'essai',
  outil,
  parametres: {},
  ...plus,
});

describe('branchement des outils 3D et du mode « exemples »', () => {
  it('les fichiers : à côté de app.asar une fois installée, dans le dépôt en développement', () => {
    const installee = cheminsOutils3d({ isPackaged: true, getAppPath: () => 'X:/ailleurs' }, join('C:', 'Jarvis', 'resources'));
    expect(installee.moteur).toBe(join('C:', 'Jarvis', 'resources', 'cao'));
    expect(installee.tolerances).toBe(join('C:', 'Jarvis', 'resources', 'config', 'tolerances.json'));
    expect(installee.phrases).toBe(join('C:', 'Jarvis', 'resources', 'style-dylan'));
    const dev = cheminsOutils3d({ isPackaged: false, getAppPath: () => process.cwd() }, '');
    expect(lireRecueil(dev.phrases).length).toBeGreaterThanOrEqual(500);
  });

  it('un dossier absent ne casse rien : aucun exemple', () => {
    expect(lireRecueil(join(process.cwd(), 'pas-la'))).toEqual([]);
    expect(creerExemplesStyle(join(process.cwd(), 'pas-la'))('mets pause', 'musique', ['spotify_pause'])).toBe('');
  });

  it('un exemple n’est montré à une équipe que si tous ses outils sont les siens et existent', () => {
    const tous = () => true;
    expect(exemplePourEquipe(phrase('spotify_pause'), 'musique', tous)).toBe(true);
    expect(exemplePourEquipe(phrase('spotify_pause'), 'pc', tous)).toBe(false);
    expect(exemplePourEquipe(phrase('spotify_pause'), 'musique', () => false)).toBe(false);
    expect(exemplePourEquipe(phrase('cao_creer_piece'), 'tete', tous)).toBe(true);
    // Plusieurs étapes : toutes doivent être de l'équipe.
    const etapes = [{ outil: 'spotify_play', parametres: {} }, { outil: 'run_command', parametres: {} }];
    expect(exemplePourEquipe(phrase('spotify_play', { etapes }), 'musique', tous)).toBe(false);
    // Sans outil : pour Conversation, ou une question à poser avant d'agir.
    expect(exemplePourEquipe(phrase('aucun'), 'conversation', tous)).toBe(true);
    expect(exemplePourEquipe(phrase('aucun'), 'fichiers', tous)).toBe(false);
    expect(exemplePourEquipe(phrase('aucun', { intention: 'demander_precision' }), 'fichiers', tous)).toBe(true);
  });
});
