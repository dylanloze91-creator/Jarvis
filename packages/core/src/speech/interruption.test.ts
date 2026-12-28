import { describe, expect, it } from 'vitest';
import { asksToGoOn, classifyInterruption } from './interruption.js';

const WAKE = { word: 'jarvis', variants: [] };
const SAID = 'La mémoire vive sert à garder ce que le processeur utilise en ce moment, c’est bon à savoir.';
const judge = (heard: string, after = true, said = SAID, audible = true) => {
  const out = classifyInterruption(heard, said, WAKE, after, audible);
  return out.kind === 'speech' ? out.text : out.kind;
};

describe('ce qui a été dit pendant qu’il parlait', () => {
  it.each(['stop', 'Stop !', 'Arrête.', 'Chut', 'Tais-toi', 'Ça suffit', 'OK merci', 'Jarvis, stop', 'mémoire vive stop'])('%s : il se tait', (heard) => {
    expect(judge(heard, false)).toBe('stop');
  });
  it.each(['Attends', 'Attends une seconde', 'Non attends', 'Jarvis', 'Une minute'])('%s : il écoute', (heard) => {
    expect(judge(heard)).toBe('wait');
  });
  it.each(['Continue', 'Vas-y continue', 'Oui, continue'])('%s : il reprend', (heard) => {
    expect(judge(heard)).toBe('resume');
    expect(asksToGoOn(heard, WAKE)).toBe(true);
  });
  it.each(['', 'le processeur utilise en ce moment', 'garder ce que le processeur', 'c’est bon à savoir'])('son écho « %s » : il reprend', (heard) => {
    expect(judge(heard, false)).toBe('resume');
  });
  it('« Jarvis » dit par lui-même ne le coupe pas', () => {
    expect(judge('Jarvis', false, 'Je suis Jarvis, ton assistant.')).toBe('resume');
    expect(judge('Jarvis', false)).toBe('wait');
  });
  it.each([
    ['Arrête la musique', 'Arrête la musique'],
    ['Attends-toi à de la pluie demain ?', 'Attends-toi à de la pluie demain'],
    ['Continue la liste de courses', 'Continue la liste de courses'],
    ['ce que le processeur Quelle heure est-il ?', 'Quelle heure est-il'],
    ['Jarvis, mets du jazz', 'mets du jazz'],
  ])('« %s » est une demande', (heard, text) => expect(judge(heard)).toBe(text));
  it('ses mots repris par quelqu’un, après lui : une demande', () => {
    expect(judge('Le processeur ?')).toBe('Le processeur');
  });
  it.each(['La mémoire morte c’est quoi', 'Le processeur, il chauffe', 'En ce moment, il fait quel temps'])('« %s » n’est pas amputée', (heard) => {
    expect(judge(heard)).toBe(heard);
  });
  it('une réponse courte à sa question n’est pas son écho', () => {
    expect(judge('Oui', false, 'Tu veux que je le fasse, oui ou non ?')).toBe('Oui');
    expect(judge('Le premier', false, 'Le premier ou le second ?', false)).toBe('Le premier');
  });
});
