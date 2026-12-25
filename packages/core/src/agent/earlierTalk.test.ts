/** Une question sur ce qui vient d'être dit (outils manquants, lot 5b). Phrases inventées. */
import { describe, expect, it } from 'vitest';
import { createMessage, type ChatMessage } from '../types.js';
import { asksAboutEarlier, earlierTalkNote } from './earlierTalk.js';

const talk = (...pairs: [string, string][]): ChatMessage[] => pairs.flatMap(([said, replied]) => [createMessage('user', said), createMessage('assistant', replied)]);
const chat: [string, string][] = Array.from({ length: 14 }, (_, index) => [`Raconte une anecdote numéro ${index}`, 'Voilà une anecdote.']);

describe('la question porte sur la discussion', () => {
  it.each([
    'Camille passe quel jour déjà ?',
    'On avait choisi laquelle, de perceuse ?',
    'Je devais rappeler qui déjà, pour la fuite ?',
    'C’était quelle couleur déjà, le portail ?',
    'Qu’est-ce qu’on avait dit pour le garage ?',
    'tu m’avais conseillé quoi comme casque',
  ])('« %s »', (text) => expect(asksAboutEarlier(text)).toBe(true));
  it.each(['On est quel jour déjà ?', 'Il est quelle heure déjà ?', 'Tu as déjà envoyé le mail ?', 'Quel temps fait-il ?', 'Tu connais déjà Paris ?', 'Qui a gagné le match ?', 'C’était qui le mail de ce matin ?', 'Quelle chanson déjà ?'])(
    'non : « %s »',
    (text) => expect(asksAboutEarlier(text)).toBe(false),
  );
});

describe('ce qui est relu', () => {
  it('l’échange qui en parle, et celui qui suit', () => {
    const history = talk(['J’hésite entre la perceuse Zorglub 18 volts et la Martel 12 volts', 'La Zorglub est plus lourde.'], ['Ok on part sur la Zorglub 18 volts', 'Entendu.'], ...chat);
    const note = earlierTalkNote('On avait choisi laquelle, de perceuse ?', history)!;
    expect(note).toContain('« Ok on part sur la Zorglub 18 volts »');
    expect(note).toContain('sans outil');
    expect(note).not.toContain('numéro 5');
  });
  it('rien n’en parle : la question suit son chemin', () => {
    expect(earlierTalkNote('C’est quoi déjà la capitale du Pérou ?', talk(['Camille passe jeudi', 'Noté.']))).toBeNull();
    expect(earlierTalkNote('Mets du jazz', talk(['Camille passe jeudi', 'Noté.']))).toBeNull();
  });
  it('un message privé n’est jamais relu', () => {
    const [said, replied] = talk(['Camille passe jeudi', 'Noté.']);
    expect(earlierTalkNote('Camille passe quel jour déjà ?', [{ ...said!, private: true }, { ...replied!, private: true }])).toBeNull();
  });
});
