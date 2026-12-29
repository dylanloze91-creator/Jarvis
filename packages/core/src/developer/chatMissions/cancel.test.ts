import { describe, expect, it } from 'vitest';
import { asksToCancelIt, asksToCancelMission, maybeCancelsMission } from './cancel.js';
import { directMissionRequest } from './detect.js';
import { trackFromMission } from './envelope.js';
import { createMission } from '../engine/mission.js';

describe('annuler une mission par la phrase (tâche 03i)', () => {
  it.each(['Annule la mission en cours', 'annule la mission', 'Jarvis, arrête la mission s’il te plaît', 'Tu peux annuler la mission ?', 'Abandonne cette mission.', 'laisse tomber la mission', 'euh annule la mission en cours s’il te plaît', 'euh finalement annule la mission', 'En fait, arrête la mission', 'bon ben du coup annule la mission', 'Non mais attends, annule la mission stp', 'annule la mission finalement', 'heu… annule la mission', 'stop la mission', 'Stop, la mission !', 'coupe la mission', 'annule-moi la mission', 'annulez-moi cette mission', 'arrête-moi cette mission stp', 'on annule la mission', 'il faut arrêter la mission'])('oui : %s', (text) => {
    expect(asksToCancelMission(text)).toBe(true);
  });
  it.each(['Ajoute un bouton pour annuler la mission', 'Comment annuler la mission ?', 'Annule mon rendez-vous de demain', 'arrête la musique', 'annule', 'Annule la mission impossible de ma liste de films'])('non : %s', (text) => {
    expect(asksToCancelMission(text)).toBe(false);
  });
  it('une phrase moins claire se reconnaît, une autre demande non', () => {
    for (const text of ['je crois que je préfère annuler la mission', 'annule la mission et mets de la musique', 'tu veux bien arrêter cette fichue mission ?']) {
      expect(asksToCancelMission(text)).toBe(false);
      expect(maybeCancelsMission(text)).toBe(true);
    }
    for (const text of ['Ajoute un bouton pour annuler la mission', 'Comment annuler la mission ?', 'arrête la musique', 'où en est la mission ?', 'arrête la musique, la mission peut attendre', 'stoppe la musique pendant la mission', 'annule mon rappel pour la mission', 'annule le minuteur de la mission', 'arrête le minuteur et dis-moi où en est la mission', 'Annule la mission impossible de ma liste de films', 'annule la commission de demain'])
      expect(maybeCancelsMission(text)).toBe(false);
  });
  it('« cette histoire de mission » : dite, elle aussi (essai du 29 décembre)', () => {
    for (const text of ['arrête un peu avec cette histoire de mission là', 'laisse tomber cette histoire de mission', 'arrête avec ta mission']) expect(maybeCancelsMission(text)).toBe(true);
    // Un verbe que la règle ne connaît pas : dit aussi, jamais laissé à un modèle.
    for (const text of ['débranche-moi cette mission', 'tue la mission', 'éteins la mission en cours', 'termine la mission', 'il faut terminer la mission', 'termine la mission maintenant', 'finis la mission', 'mets la mission en pause']) {
      expect(asksToCancelMission(text)).toBe(false);
      expect(maybeCancelsMission(text)).toBe(true);
    }
    for (const text of ['mets la musique en pause', 'lance la mission', 'relance la mission', 'reprends la mission', 'continue la mission', 'montre-moi la mission', 'résume la mission', 'vérifie la mission', 'coupe la musique de la mission']) {
      expect(asksToCancelMission(text)).toBe(false);
      expect(maybeCancelsMission(text)).toBe(false);
    }
    for (const text of ['arrête un peu avec cette histoire de chat', 'arrête un peu la musique', 'raconte-moi une histoire de mission sur la lune']) expect(maybeCancelsMission(text)).toBe(false);
  });
  it('« annule-la » seul se lit aussi, avec son contexte', () => {
    expect(asksToCancelIt('annule-la')).toBe(true);
    // « Arrête ça » vise peut-être la musique ou la voix.
    for (const text of ['annule le minuteur', 'arrête ça', 'arrête tout', 'stop', 'annule']) expect(asksToCancelIt(text)).toBe(false);
  });
});

describe('carte de mission dans la discussion (tâche 03i)', () => {
  it('montre les questions, pas leur nombre', () => {
    const mission = createMission({ id: 'm', projectId: 'jarvis', kind: 'modify', request: 'x', skipQuestions: false, now: 1 });
    mission.status = 'waiting-answers';
    mission.goal = { goal: 'x', criteria: [], constraints: [], questions: ['Quelle couleur ?', 'Quel nom ?'] };
    expect(trackFromMission(mission).waitingQuestions).toEqual(['Quelle couleur ?', 'Quel nom ?']);
  });

  it('une création n’est pas annoncée comme un bug parce qu’elle parle d’une erreur', () => {
    const type = (text: string) => directMissionRequest(text)?.type;
    expect(type('Écris une fonction compter dans packages/core/src/tasses/tasses.ts. Si le nom est déjà pris, une erreur en français.')).toBe('modifier');
    expect(type('Crée un programme qui affiche une erreur si le fichier est vide')).toBe('nouveau-projet');
    expect(type('Corrige le bug du bouton')).toBe('corriger');
    expect(type('Il y a un bug dans la fonction de tri, répare-la')).toBe('corriger');
  });
});
