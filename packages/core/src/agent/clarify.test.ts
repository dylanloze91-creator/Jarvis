import { describe, expect, it } from 'vitest';
import { createMessage } from '../types.js';
import {
  CLARIFICATION_TTL_MS,
  looksUnintelligible,
  misheardQuantity,
  MUSIC_DOUBT_QUESTION,
  musicDoubt,
  NOT_UNDERSTOOD_REPLY,
  resolveClarification,
} from './clarify.js';

const NOW = 1_000_000;

describe('musicDoubt : un doute, Jarvis demande avant de jouer', () => {
  it('un titre dit seul', () => {
    const doubt = musicDoubt('On Verra de Nekfeu', NOW);
    expect(doubt?.question).toBe(MUSIC_DOUBT_QUESTION);
    expect(doubt?.question).toBe('Tu veux que je mette de la musique ?');
    expect(doubt?.pending).toMatchObject({ kind: 'musique', replay: 'mets On Verra de Nekfeu' });
  });

  it('rien pour une demande claire ni pour une phrase sans rapport', () => {
    for (const text of [
      'mets On Verra de Nekfeu',
      'Mets de la musique',
      'Réfléchis bien compare-moi deux alimentations de B ouates',
      'Parle-moi de Napoléon',
      'Quelle heure est-il ?',
    ]) {
      expect(musicDoubt(text, NOW), text).toBeNull();
    }
  });

  it('« oui » joue le titre, « non » abandonne, autre chose est une nouvelle demande', () => {
    const pending = musicDoubt('On Verra de Nekfeu', NOW)!.pending;
    for (const yes of ['oui', 'Oui.', 'ouais vas-y', 'Oui s’il te plaît', 'ok', 'exactement']) {
      expect(resolveClarification(pending, yes, NOW + 5_000), yes).toEqual({ action: 'replay', text: 'mets On Verra de Nekfeu' });
    }
    expect(resolveClarification(pending, 'Non merci.', NOW + 5_000)).toEqual({
      action: 'drop',
      reply: 'D’accord, pas de musique. Redis-moi ce que tu voulais.',
    });
    expect(resolveClarification(pending, 'Quelle heure est-il ?', NOW + 5_000)).toEqual({ action: 'ignore' });
    // Trop tard : « oui » ne rejoue plus rien.
    expect(resolveClarification(pending, 'oui', NOW + CLARIFICATION_TTL_MS + 1)).toEqual({ action: 'ignore' });
  });
});

describe('misheardQuantity : « B ouates » = « 1000 watts »', () => {
  const history = [
    createMessage('user', 'Mets de la musique'),
    createMessage('assistant', 'Spotify n’est pas connecté.'),
    createMessage('user', 'Compare-moi deux alimentations de 1000 W'),
    createMessage('assistant', 'Voici deux alimentations…'),
  ];
  const PHRASE = 'Réfléchis bien compare-moi deux alimentations de B ouates';

  it('demande « Tu veux dire 1000 watts ? » avec la valeur dite juste avant', () => {
    const found = misheardQuantity(PHRASE, history, NOW);
    expect(found?.unit).toBe('watts');
    expect(found?.heard).toBe('B ouates');
    expect(found?.corrected).toBeNull();
    expect(found?.clarification?.question).toBe('Tu veux dire 1000 watts ?');
    expect(found?.clarification?.pending.replay).toBe('Réfléchis bien compare-moi deux alimentations de 1000 watts');
  });

  it('sans valeur connue : « Tu veux dire combien de watts ? », et la réponse complète la phrase', () => {
    const found = misheardQuantity(PHRASE, [], NOW);
    expect(found?.clarification?.question).toBe('Tu veux dire combien de watts ?');
    const pending = found!.clarification!.pending;
    expect(pending.replay).toBeNull();
    expect(resolveClarification(pending, '850', NOW + 1_000)).toEqual({
      action: 'replay',
      text: 'Réfléchis bien compare-moi deux alimentations de 850 watts',
    });
    expect(resolveClarification(pending, 'mille watts', NOW + 1_000)).toEqual({
      action: 'replay',
      text: 'Réfléchis bien compare-moi deux alimentations de 1000 watts',
    });
    // « oui » ne donne pas la valeur : la phrase suit le chemin habituel.
    expect(resolveClarification(pending, 'oui', NOW + 1_000)).toEqual({ action: 'ignore' });
  });

  it('« oui » rejoue la phrase corrigée, « non, 850 » prend la valeur donnée, « non » abandonne', () => {
    const pending = misheardQuantity(PHRASE, history, NOW)!.clarification!.pending;
    expect(resolveClarification(pending, 'Oui', NOW + 1_000)).toEqual({
      action: 'replay',
      text: 'Réfléchis bien compare-moi deux alimentations de 1000 watts',
    });
    expect(resolveClarification(pending, 'non, 850', NOW + 1_000)).toEqual({
      action: 'replay',
      text: 'Réfléchis bien compare-moi deux alimentations de 850 watts',
    });
    expect(resolveClarification(pending, 'non', NOW + 1_000)).toEqual({
      action: 'drop',
      reply: 'D’accord. Redis-moi ta demande avec la bonne valeur.',
    });
  });

  it('un chiffre lisible devant : corrigé sans rien demander', () => {
    expect(misheardQuantity('Compare deux alimentations de 1000 ouates', [], NOW)).toMatchObject({
      corrected: 'Compare deux alimentations de 1000 watts',
      clarification: null,
    });
    expect(misheardQuantity('une alimentation de mille ouates', [], NOW)?.corrected).toBe('une alimentation de mille watts');
    expect(misheardQuantity('du 220 voltes', [], NOW)?.corrected).toBe('du 220 volts');
  });

  it('ne touche pas aux phrases sans unité mal entendue', () => {
    for (const text of [
      'Compare-moi deux alimentations de 1000 watts',
      'Achète de la ouate pour le coussin',
      'Fais une volte-face',
      'Quelle heure est-il ?',
    ]) {
      expect(misheardQuantity(text, history, NOW), text).toBeNull();
    }
  });
});

describe('looksUnintelligible', () => {
  it('des hésitations ou de la ponctuation seule', () => {
    for (const text of ['euh', 'Euh… hum.', 'hmm', '...', '?', 'heu ben']) {
      expect(looksUnintelligible(text), text).toBe(true);
    }
    expect(NOT_UNDERSTOOD_REPLY).toBe('Je n’ai pas compris, tu peux répéter ?');
  });

  it('un mot seul reste une vraie réponse', () => {
    for (const text of ['oui', 'stop', 'Lyon', 'ah', 'a', 'euh mets du jazz', 'Réfléchis bien compare-moi deux alimentations']) {
      expect(looksUnintelligible(text), text).toBe(false);
    }
    expect(looksUnintelligible('')).toBe(false);
  });
});

describe('la question d’un outil (lot 2 bis)', () => {
  it('« oui » complète la demande avec ce que la question proposait ; « non » abandonne ; un ordre précis passe tel quel', async () => {
    const { precisionPending } = await import('./clarify.js');
    const pending = precisionPending(
      { team: 'fichiers', original: 'Déplace notes.txt dans Archives.', question: 'Un fichier notes.txt existe déjà dans Archives. Je le remplace ?', yes: 'oui, remplace « notes.txt »' },
      NOW,
    );
    const answer = (text: string) => resolveClarification(pending, text, NOW + 1_000);
    expect(answer('Oui')).toEqual({ action: 'replay', text: 'Déplace notes.txt dans Archives (précision : oui, remplace « notes.txt »)' });
    expect(answer('non')).toEqual({ action: 'drop', reply: 'D’accord, je laisse tomber.' });
    expect(answer('Remplace-le')).toEqual({ action: 'replay', text: 'Déplace notes.txt dans Archives (précision : Remplace-le)' });
  });
});

describe('isClarificationQuestion', () => {
  it('reconnaît les trois questions de Jarvis, et rien d’autre', async () => {
    const { isClarificationQuestion, MUSIC_DOUBT_QUESTION, NOT_UNDERSTOOD_REPLY, misheardQuantity } = await import('./clarify.js');
    expect(isClarificationQuestion(MUSIC_DOUBT_QUESTION)).toBe(true);
    expect(isClarificationQuestion(NOT_UNDERSTOOD_REPLY)).toBe(true);
    const asked = misheardQuantity('Réfléchis bien compare-moi deux alimentations de B ouates', []);
    expect(asked?.clarification?.question).toBe('Tu veux dire combien de watts ?');
    expect(isClarificationQuestion(asked!.clarification!.question)).toBe(true);
    expect(isClarificationQuestion('Tu veux dire 1000 watts ?')).toBe(true);
    expect(isClarificationQuestion('Voici le comparatif. Tu veux dire autre chose ?')).toBe(false);
    expect(isClarificationQuestion('C’est parti.')).toBe(false);
  });
});
