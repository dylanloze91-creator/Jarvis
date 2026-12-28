import { describe, expect, it } from 'vitest';
import { MISSING_QUESTION, missingQuestion, RepeatFilter } from './teamReply.js';

describe('phrase d’annonce redite (tâche 04e)', () => {
  const SAID = 'Je vais préparer un plan de tournage.';
  const send = (deltas: string[], last = true): string => {
    const filter = new RepeatFilter(SAID);
    return deltas.map((delta) => filter.push(delta)).join('') + filter.end(last);
  };

  it('redite en entier : retirée, la suite reste', () => {
    expect(send(['Je vais ', 'préparer un plan de tournage.', '\n\n', '1. Repérage'])).toBe('1. Repérage');
    expect(send(['Je vais préparer un plan de tournage. Voici.'])).toBe('Voici.');
    expect(send(['Je vais préparer un plan de tournage.'], false)).toBe('');
  });

  it('annonce sans point : jamais coupée au milieu d’une phrase ou d’un mot', () => {
    for (const [said, reply] of [['Je vais vérifier la météo', 'Je vais vérifier la météo de demain : 12 degrés.'], ['Voici ce que je trouve sur ton PC', 'Voici ce que je trouve sur ton PCIe : une carte.']] as const) {
      const filter = new RepeatFilter(said);
      expect([...reply].map((char) => filter.push(char)).join('') + filter.end(true)).toBe(reply);
    }
    const filter = new RepeatFilter('Je vais vérifier la météo');
    expect(filter.push('Je vais vérifier la météo\n12 degrés.')).toBe('12 degrés.');
  });

  it('autre chose : rien ne se perd', () => {
    expect(send(['Je vais ', 'chercher.', ' Voilà.'])).toBe('Je vais chercher. Voilà.');
    expect(send(['Je vais'])).toBe('Je vais');
    expect(send(['Je vais'], false)).toBe('Je vais');
    expect(send(['\n\n1. Repérage'])).toBe('\n\n1. Repérage');
    expect(send(['Je vais préparer un plan de tournage.'])).toBe(SAID);
  });
});

describe('il lui manque quelque chose et il ne demande rien (tâche 04e)', () => {
  it.each([
    'Je dois d’abord comprendre ce qu’est une vidéo « VX » et quel est le contexte de ta demande.',
    'D’accord. Il me faut plus de détails sur le lieu.',
    'J’ai besoin de savoir où tu tournes.',
  ])('« %s » : la question est ajoutée', (text) => expect(missingQuestion(text)).toBe(MISSING_QUESTION));

  it.each([
    'J’ai besoin de savoir où tu tournes. C’est où ?',
    'Voici le plan.\n1. Repérage\n2. Je dois savoir le lieu',
    'Il faut savoir que la France compte 13 régions.',
    'Je dois te prévenir : le prix a changé.',
    'C’est fait, je dois préciser que la boîte fait 3 cm.',
    'Il me faut 10 minutes, le temps de charger les informations.',
    'C’est noté. Si j’ai besoin d’informations je te le dirai.',
    'J’ai besoin de contexte pour bien faire, mais voici déjà une base. Commence par la lumière.',
    '',
  ])('« %s » : rien', (text) => expect(missingQuestion(text)).toBeNull());
});
