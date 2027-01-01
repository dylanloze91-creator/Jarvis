import { describe, expect, it } from 'vitest';
import { parseSettings, type AtelierEtat } from '@jarvis/core';
import { messagesPourAtelier, unifiedChatSubmitTarget } from './unifiedChatSubmit';

/**
 * Essai du 24 novembre dans Jarvis Test : « Fais une fenêtre pour l'écran sur le dessus », dit avec
 * une boîte à l'écran, ouvrait le panneau Développeur (verbe « fais » + « fenêtre ») au lieu de
 * percer la boîte. L'atelier passe maintenant avant, dans Jarvis Test seulement.
 */
const settings = parseSettings({ developer: { enabled: true } });
const piece: Extract<AtelierEtat, { etape: 'piece' }> = {
  etape: 'piece',
  gabarit: 'boite',
  nom: 'boîte',
  dossier: 'boite-1',
  versionChoisie: 1,
  plateau: { x: 250, y: 250 },
  versions: [{ numero: 1, valeurs: { longueur: 80, largeur: 50, hauteur: 30 }, fiche: '', mesures: [], taille: [80, 50, 30], stl: 'v1.stl' }],
};
const items = [
  { kind: 'user', id: 'u1', text: 'Fais-moi une boîte de 80 par 50 par 30' },
  { kind: 'assistant', id: 'a1', text: 'Boîte de 80 × 50 × 30 mm.', streaming: false },
  { kind: 'atelier', id: 'atelier-a1', etat: piece },
];

describe('discussion unifiée : atelier avant le panneau Développeur', () => {
  const phrase = "Fais une fenêtre pour l'écran sur le dessus";

  it('sans atelier (Jarvis Live), la décision d’avant ne change pas', () => {
    // C'est l'aiguillage d'avant qui prenait la phrase pour une appli.
    expect(unifiedChatSubmitTarget(phrase, settings)).toBe('developer');
    expect(unifiedChatSubmitTarget(phrase, settings, null)).toBe('developer');
  });

  it('pièce à l’écran : la phrase part à la discussion (l’atelier)', () => {
    expect(unifiedChatSubmitTarget(phrase, settings, messagesPourAtelier(items))).toBe('chat');
  });

  it('une vraie demande d’appli garde le panneau Développeur', () => {
    const appli = 'Crée une application avec une fenêtre de connexion';
    expect(unifiedChatSubmitTarget(appli, settings, messagesPourAtelier(items))).toBe(unifiedChatSubmitTarget(appli, settings));
  });

  it('la pièce suit la réponse dans les messages relus par l’atelier', () => {
    expect(messagesPourAtelier(items)).toEqual([{ role: 'user' }, { role: 'assistant' }, { role: 'assistant', atelier: piece }]);
  });
});

describe('commandes et dépenses (cartes 15b et 15f)', () => {
  it.each(['Ajoute une commande de deux bandeaux pour Camille', 'Change la commande de Camille : quarante euros', 'Modifie la commande de Camille : 40 euros', 'Exporte mes commandes', 'Exporte mes dépenses', 'Annule la dernière dépense'])('reste dans la discussion : « %s »', (dit) => expect(unifiedChatSubmitTarget(dit, settings)).toBe('chat'));
  it('« crée une application de commandes » reste du code', () => expect(unifiedChatSubmitTarget('Crée une application de commandes', settings)).toBe('developer'));
});

/** Essai du 30 décembre (carte 11a) : ces phrases ouvraient le Développeur, et rien n'arrivait à l'équipe. */
describe('discussion unifiée : les phrases pour l’équipe passent avant le panneau Développeur', () => {
  const equipe = parseSettings({ provider: 'ollama', developer: { enabled: true }, orchestra: { enabled: true, brain: 'qwen2.5:7b' } });

  it.each([
    'Ajoute ça aux tâches : un bouton rouge',
    'Ajoute ça aux tâches : acheter du lait',
    'Ajoute ça aux tâches : corriger le code du jeu',
    'Ajoute ça aux tâches de l’équipe : une sonnette',
    'Idée pour l’équipe : ajouter un bouton dans l’application',
    'J’ai une idée pour l’équipe : créer une page de réglages',
    'Dis au senior d’ajouter un bouton rouge dans l’application',
    'Dis au senior de corriger le test',
    'Jarvis, dis à l’équipe de corriger le code',
    'Demande au testeur de changer la page d’accueil de l’appli',
    'Ma réponse : ajoute un bouton dans l’application',
    'Dis-leur que je veux un jeu avec des niveaux',
    'Note une idée : ajouter un bouton dans l’application',
    'Nouvelle idée : créer une application de recettes',
    'J’ai une idée : créer un jeu',
    'Creuse l’idée d’une application de recettes cette nuit',
  ])('« %s »', (dit) => {
    expect(unifiedChatSubmitTarget(dit, equipe)).toBe('chat');
  });

  it.each(['Crée une application avec une fenêtre de connexion', 'Ajoute un bouton dans mon application', 'Oui, crée-moi un jeu de serpent'])(
    'une demande de code garde le Développeur : « %s »',
    (dit) => expect(unifiedChatSubmitTarget(dit, equipe)).toBe('developer'),
  );

  it('sans chef d’orchestre, personne ne lit ces phrases : la décision d’avant', () => {
    expect(unifiedChatSubmitTarget('Dis au senior de corriger le test', settings)).toBe('developer');
  });
});

describe('« où j’en étais ? » (carte 15a)', () => {
  it.each(['Fais le point sur le jeu Pong', 'Où j’en étais sur mon site web ?', 'Où j’en étais ?'])('reste dans la discussion : « %s »', (dit) => expect(unifiedChatSubmitTarget(dit, settings)).toBe('chat'));
  it('« crée un jeu Pong » va toujours au Développeur', () => expect(unifiedChatSubmitTarget('Crée un jeu Pong', settings)).toBe('developer'));
});
