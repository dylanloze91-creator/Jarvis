import { describe, expect, it } from 'vitest';
import { SIRI_DETAIL, SpokenHead, asksForMore, readMore, readingAfter, shortSpeech, speechSentences } from './shortSpeech.js';

const LONG =
  'La Corsair RM1000x est la meilleure des deux. Elle coûte 189 €.\n\nVoici pourquoi :\n- elle est plus silencieuse\n- sa garantie dure dix ans\n- ses câbles se détachent\n\nL’autre chauffe plus. Elle est aussi plus vieille. Son ventilateur s’entend. Je te la déconseille.';

describe('une ou deux phrases à l’oral', () => {
  it('la tête d’une réponse longue, puis où lire le reste', () => {
    expect(shortSpeech(LONG, SIRI_DETAIL)).toBe('La Corsair RM1000x est la meilleure des deux. Elle coûte 189 €. Le détail est dans Jarvis.');
    expect(shortSpeech('Il est 14 h.', SIRI_DETAIL)).toBe('Il est 14 h.');
    expect(shortSpeech('C’est fait. Le fichier est sur le Bureau.', SIRI_DETAIL)).toBe('C’est fait. Le fichier est sur le Bureau.');
  });

  it('une question se dit : juste après les deux phrases, ou à la fin d’une réponse entière', () => {
    expect(shortSpeech('J’ai trouvé deux fichiers. L’un est de mars, l’autre de juin. Lequel tu veux ?', SIRI_DETAIL)).toBe(
      'J’ai trouvé deux fichiers. L’un est de mars, l’autre de juin. Lequel tu veux ?',
    );
    expect(shortSpeech('Un. Deux. Trois. Quatre. Je l’ajoute à ta liste ?', SIRI_DETAIL)).toBe('Un. Deux. Le détail est dans Jarvis. Je l’ajoute à ta liste ?');
  });

  it('une phrase commencée avant sa fin et une annonce de liste ne comptent pas pour une phrase', () => {
    const head = new SpokenHead();
    expect(['Il fait doux à Lyon aujourd’hui,', 'avec un peu de vent.', 'Prends une veste.', 'Demain, il pleut.'].map((piece) => head.take(piece))).toEqual([true, true, true, false]);
    const list = '## Alimentations\n\nVoici les trois :\n- la rouge, à 189 €\n- la bleue, à 160 €\n- la verte, à 99 €';
    expect(speechSentences(list).slice(0, readingAfter(list)!.next)).toEqual(['Alimentations', 'Voici les trois :', 'la rouge, à 189 €', 'la bleue, à 160 €']);
    expect(shortSpeech(list, SIRI_DETAIL)).toBe('Alimentations\nVoici les trois :\nla rouge, à 189 €\nla bleue, à 160 €\nLe détail est dans Jarvis.');
    expect(readingAfter('Ta liste :\n- pain\n- lait\n- œufs')).toBeNull();
  });

  it('une première phrase très longue suffit', () => {
    expect(readingAfter(`${'mot '.repeat(90)}fin. La suite est ici.`)?.next).toBe(1);
  });
});

describe('« dis-m’en plus »', () => {
  it('la suite se lit par morceaux, sans rien redire ni oublier', () => {
    const first = readMore(readingAfter(LONG)!);
    expect(first.text).toBe('Voici pourquoi :\nelle est plus silencieuse\nsa garantie dure dix ans\nses câbles se détachent\nL’autre chauffe plus.\nIl en reste : dis « la suite ».');
    const second = readMore(first.place!);
    expect(second).toEqual({ text: 'Elle est aussi plus vieille.\nSon ventilateur s’entend.\nJe te la déconseille.', place: null });
  });

  it('rien de plus à dire : pas de suite', () => {
    expect(readingAfter('Il est 14 h.')).toBeNull();
    expect(readingAfter('Le code est prêt.\n```ts\nconst a = 1;\n```')).toBeNull();
    expect(readingAfter('')).toBeNull();
  });

  it.each([
    'Dis-m’en plus.',
    'dis m en plus',
    'Dis-moi en plus, s’il te plaît',
    'dis man plus',
    'Jarvis, dis-m’en un peu plus',
    'Et la suite ?',
    'Donne-moi le détail',
    'Donne-moi plus de détails.',
    'lis-moi le reste',
    'Continue.',
    'Vas-y, développe',
    'Tu peux m’en dire plus ?',
    'tu peux me donner les détails',
  ])('demande la suite : « %s »', (text) => {
    expect(asksForMore(text)).toBe(true);
  });

  it.each([
    'dis-moi l’heure',
    'Donne-moi le détail de mes dépenses',
    'Il n’y en a plus',
    'monte le son un peu plus',
    'mets la suite de l’album',
    'continue la musique',
    'raconte-moi une histoire',
    'plus fort',
  ])('autre chose : « %s »', (text) => {
    expect(asksForMore(text)).toBe(false);
  });
});
