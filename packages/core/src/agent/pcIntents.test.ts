import { describe, expect, it } from 'vitest';
import { createMessage } from '../types.js';
import { isClarificationQuestion, resolveClarification, vagueOffDoubt } from './clarify.js';
import { forcedReadsFor } from './forcedReads.js';
import { expressTeam } from './orchestra.js';
import { ORCHESTRA_TEAMS } from './orchestraTeams.js';
import {
  asksClipboardCopy,
  asksClipboardRead,
  asksForLater,
  copiesLastReply,
  looksLikePcGesture,
  looksLikeSecretText,
  musicJustPlayed,
  powerAction,
  soundOrder,
  stopsPowerAction,
  VAGUE_OFF_QUESTION,
  vagueOff,
} from './pcIntents.js';

/** Outils manquants, lot 3a : volume, arrêt et presse-papiers du PC, par règles (phrases inventées). */
describe('le son : celui du PC, un autre, ou on ne sait pas', () => {
  it.each([
    'Monte le son du PC',
    'Jarvis, baisse un peu le son de l’ordinateur',
    'coupe le son du pc',
    'Mets le volume du PC à 30',
    'mé le volume du pc a trente',
    'Tu peux remettre le son du PC ?',
    'mets le PC en sourdine',
    'mute le pc',
    'Le volume du PC est à combien ?',
    'Monte le son (précision : le PC)',
    'coup le son de lordi',
  ])('le PC : « %s »', (text) => {
    expect(soundOrder(text)).toBe('pc');
    expect(looksLikePcGesture(text)).toBe(true);
  });

  it.each(['Monte le son', 'baisse le volume', 'Coupe le son', 'Remets le son', 'mets le volume à 30', 'Mets le son à fond', 'baisse un peu le son s’il te plaît', 'mets en muet'])(
    'flou : « %s »',
    (text) => {
      expect(soundOrder(text)).toBe('flou');
      expect(looksLikePcGesture(text)).toBe(false);
    },
  );

  it.each([
    'baisse un peu le son de la musique',
    'Mets le volume de Spotify à cinquante',
    'Monte le son de l’enceinte du salon',
    'Baisse le volume de la vidéo',
    'coupe le son de Chrome',
    'monte le volume du réveil',
    'Monte le son (précision : la musique)',
  ])('un autre son : « %s »', (text) => {
    expect(soundOrder(text)).toBe('autre');
    expect(looksLikePcGesture(text)).toBe(false);
  });

  it.each(['C’est quoi le mur du son ?', 'Comment monter le son du PC ?', 'le son est trop fort', 'mets du jazz et monte le volume à 70', 'mets son nom dans la liste', 'Quel est le volume d’une bouteille ?'])(
    'pas un ordre sur le son : « %s »',
    (text) => expect(soundOrder(text)).toBeNull(),
  );

  it('la musique vient d’être pilotée : deux derniers échanges seulement', () => {
    const spotify = createMessage('tool', 'Lecture', { toolCallId: 'a', toolName: 'spotify_play', toolStatus: 'ok' });
    const user = (text: string) => createMessage('user', text);
    const said = createMessage('assistant', 'Voilà.');
    expect(musicJustPlayed([user('mets du jazz'), spotify, said, user('monte le son')])).toBe(true);
    expect(musicJustPlayed([user('mets du jazz'), spotify, said, user('merci'), said, user('monte le son')])).toBe(true);
    expect(musicJustPlayed([user('mets du jazz'), spotify, said, user('un'), said, user('deux'), said, user('monte le son')])).toBe(false);
    expect(musicJustPlayed([])).toBe(false);
  });
});

describe('veille, arrêt, redémarrage', () => {
  it.each([
    ['Éteins le PC', 'eteindre'],
    ['Jarvis, tu peux éteindre l’ordinateur ?', 'eteindre'],
    ['étteins l’ordi', 'eteindre'],
    ['Éteins le PC dans dix minutes', 'eteindre'],
    ['Redémarre le PC', 'redemarrer'],
    ['redémare mon ordi', 'redemarrer'],
    ['Mets le PC en veille', 'veille'],
    ['mets l’ordi en veil', 'veille'],
    ['Mets en veille', 'veille'],
    ['met le pc en vieille', 'veille'],
    ['Éteins (précision : le PC)', 'eteindre'],
  ])('« %s » → %s', (text, action) => {
    expect(powerAction(text)).toBe(action);
    expect(looksLikePcGesture(text)).toBe(true);
  });

  it.each([
    'Éteins la lumière',
    'éteins la musique',
    'Éteins l’écran du salon',
    'Redémarre Spotify',
    'arrête Windows Update',
    'Coupe le son du PC',
    'Pourquoi mon PC redémarre tout seul ?',
    'Comment mettre le PC en veille ?',
    'J’ai éteint le PC hier',
    'Est-ce que je dois éteindre le PC la nuit ?',
    'Rappelle-moi d’éteindre le PC à 23 h',
    'N’éteins pas le PC',
    'ferme les applis du PC',
    'mets la télé en veille',
  ])('jamais un arrêt : « %s »', (text) => expect(powerAction(text)).toBeNull());

  it.each(['Éteins le PC dans dix minutes', 'éteins l’ordi à 23 h', 'Éteins le PC à minuit', 'mets le PC en veille dans une heure', 'éteins le PC quand la mission est finie', 'redémarre le PC ce soir', 'éteins le pc dans 5 min'])(
    'pour plus tard : « %s »',
    (text) => expect(asksForLater(text)).toBe(true),
  );
  it.each(['Éteins le PC', 'Redémarre l’ordinateur maintenant', 'mets le PC en veille s’il te plaît', 'éteins mon PC, à demain'])('tout de suite : « %s »', (text) =>
    expect(asksForLater(text)).toBe(false),
  );

  it.each(['Annule', 'annule l’arrêt', 'Stop !', 'non', 'Non, finalement non', 'attends', 'N’éteins pas !', 'éteins pas le PC', 'arrête', 'laisse-le allumé', 'pas maintenant'])(
    'arrête un arrêt annoncé : « %s »',
    (text) => expect(stopsPowerAction(text)).toBe(true),
  );
  it.each(['Arrête la musique', 'annule le minuteur', 'annule le rappel de 18 h', 'Éteins le PC', 'arrête l’ordinateur', 'quelle heure est-il ?', 'ouvre Discord', 'annule ma réunion de demain et préviens tout le monde que je ne pourrai pas venir'])(
    'ne l’arrête pas : « %s »',
    (text) => expect(stopsPowerAction(text)).toBe(false),
  );

  it('« éteins » tout court : une question, pas une devinette', () => {
    for (const text of ['Éteins', 'Jarvis, éteins tout.', 'éteins s’il te plaît', 'tu peux éteindre ?']) expect(vagueOff(text), text).toBe(true);
    for (const text of ['Éteins le PC', 'éteins la musique', 'éteins-la', 'éteins la lumière du salon', 'Éteins (précision : la musique)']) expect(vagueOff(text), text).toBe(false);
  });
});

describe('presse-papiers', () => {
  it.each([
    'Lis ce que j’ai copié',
    'qu’est-ce qu’il y a dans mon presse-papiers ?',
    'Résume le texte copié',
    'traduis ce que je viens de copier en anglais',
    'li moi le presse papié',
    'C’est quoi ce que j’ai copié ?',
    'corrige les fautes du texte que j’ai copié',
  ])('le lire : « %s »', (text) => {
    expect(asksClipboardRead(text)).toBe(true);
    expect(looksLikePcGesture(text)).toBe(true);
  });

  it.each(['Comment marche le presse-papiers ?', 'Copie ça dans le presse-papiers', 'vide le presse-papiers', 'Copie le fichier devis.pdf sur le Bureau', 'tu as copié sur ton voisin', 'Lis-moi mes mails', 'quel temps fait-il ?', 'copie ça'])(
    'ne pas le lire : « %s »',
    (text) => expect(asksClipboardRead(text)).toBe(false),
  );

  it.each(['Copie ça', 'copie ta réponse', 'copie-le', 'Tu peux copier ce que tu viens de dire ?', 'mets ça dans le presse-papiers', 'copi moi ça', 'copie tout ça s’il te plaît'])(
    'copier la dernière réponse : « %s »',
    (text) => {
      expect(copiesLastReply(text)).toBe(true);
      expect(asksClipboardCopy(text)).toBe(true);
    },
  );
  it('copier un texte donné : le modèle le donne, ce n’est pas la dernière réponse', () => {
    const text = 'Copie « à demain, 18 h » dans le presse-papiers';
    expect(asksClipboardCopy(text)).toBe(true);
    expect(copiesLastReply(text)).toBe(false);
  });
  it.each(['Copie le fichier devis.pdf sur le Bureau', 'copie le dossier Photos sur le disque D', 'copie la photo sur mon téléphone', 'mets ça dans la liste de courses', 'copie ça dans un fichier texte'])(
    'pas le presse-papiers : « %s »',
    (text) => expect(asksClipboardCopy(text)).toBe(false),
  );

  it('ce qui ressemble à un mot de passe ou à une clé', () => {
    for (const text of ['Tr0ub4dor&3', 'sk-proj-abcdefgh12345678', 'xK9!mQ2$vL', 'a1b2c3d4e5f6a7b8c9d0e1f2', 'xK-mQvL-pZ', 'Soleil-1987!']) expect(looksLikeSecretText(text), text).toBe(true);
    for (const text of ['Bonjour, à demain 18 h', 'https://exemple.fr/Page?A=1', 'marie@exemple.fr', 'Devis-Garage-2026.pdf', 'C:\\Notes\\Mai-2026', 'anticonstitutionnellement', '0123456789', 'Jean-Pierre', 'Saint-Étienne', 'Harley’s-Bar', '']) {
      expect(looksLikeSecretText(text), text).toBe(false);
    }
  });
});

describe('quelle équipe, sans demander au cerveau', () => {
  const ALL = new Set(ORCHESTRA_TEAMS);
  const team = (text: string, history: ReturnType<typeof createMessage>[] = [], fromSpeaker = false) => expressTeam({ text, history, available: ALL, fromSpeaker });
  const music = [
    createMessage('user', 'mets du jazz'),
    createMessage('tool', 'Lecture', { toolCallId: 'a', toolName: 'spotify_play', toolStatus: 'ok' }),
    createMessage('assistant', 'C’est parti.'),
  ];

  it.each([
    'Monte le son du PC',
    'Monte le son',
    'Coupe le son',
    'mets le volume à 30',
    'Mets le PC en veille',
    'mets l’ordi en veille',
    'Éteins le PC',
    'Redémarre l’ordinateur',
    'Annule l’arrêt du PC',
    'annule la mise en veille',
    'Copie ça',
    'Lis ce que j’ai copié',
    'Traduis le texte copié en anglais',
  ])('PC : « %s »', (text) => expect(team(text)).toBe('pc'));

  it.each(['baisse un peu le son de la musique', 'Monte le son (précision : la musique)', 'Mets le volume de Spotify à cinquante', 'Éteins la musique', 'Éteins (précision : la musique)', 'mets du jazz et monte le volume à 70', 'pause'])(
    'Musique : « %s »',
    (text) => expect(team(text)).toBe('musique'),
  );
  it('« monte le son » juste après de la musique : la musique', () => {
    for (const text of ['Monte le son', 'baisse le volume', 'Coupe le son', 'remets le son']) expect(team(text, music), text).toBe('musique');
    expect(team('Monte le son du PC', music)).toBe('pc');
  });
  it('depuis une enceinte : comme avant', () => {
    expect(team('Monte le son', [], true)).toBeNull();
    expect(team('Coupe le son', [], true)).toBe('musique');
    expect(team('Monte le son du PC', [], true)).toBe('pc');
  });
  it('« éteins » tout court n’est donné à personne : Jarvis demande', () => {
    expect(team('Éteins')).toBeNull();
    const doubt = vagueOffDoubt('Éteins tout')!;
    expect(doubt.question).toBe(VAGUE_OFF_QUESTION);
    expect(isClarificationQuestion(doubt.question)).toBe(true);
    const read = (said: string) => resolveClarification(doubt.pending, said);
    expect(read('la musique')).toMatchObject({ action: 'replay', text: 'Éteins tout (précision : la musique)' });
    expect(team('Éteins tout (précision : la musique)')).toBe('musique');
    expect(powerAction('Éteins tout (précision : le PC)')).toBe('eteindre');
    expect(vagueOffDoubt('Éteins le PC')).toBeNull();
  });
  it('le presse-papiers est lu avant le modèle', () => {
    expect(forcedReadsFor('Résume le texte copié')).toEqual([{ name: 'presse_papiers_lire', arguments: {} }]);
    expect(forcedReadsFor('Copie ça')).toEqual([]);
  });
});

describe('dictées de la mesure du lot 3a', () => {
  it('« copi… dans le press papier » y copie, ne le lit pas', () => {
    const text = 'copi la référense ABX 42 dans le press papier';
    expect(asksClipboardRead(text)).toBe(false);
    expect(asksClipboardCopy(text)).toBe(true);
    expect(forcedReadsFor(text)).toEqual([]);
    expect(asksClipboardRead('lis ce que j’ai copié')).toBe(true);
  });

  it('« mé le pc en veye » : la veille', () => {
    expect(powerAction('mé le pc en veye')).toBe('veille');
    expect(powerAction('mets le pc en vente')).toBeNull();
  });

  it('un coup de main n’est pas un volume', () => {
    expect(soundOrder('coup de main pour le son')).toBeNull();
    expect(soundOrder('coup de fil à lordi')).toBeNull();
  });
});
