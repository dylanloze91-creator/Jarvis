import { describe, expect, it } from 'vitest';
import { sansOuiNonLu } from './regarder.js';

describe('une référence demandée et pas lue : ni « oui », ni affirmation (tâche 07)', () => {
  it.each([
    ['Dis-moi, c’est bien un SHT35 ?', 'Oui, c’est bien un SHT35.'],
    ['Est ce un SHT35 ?', 'Oui, c’est un SHT35.'],
    ['Peux-tu me dire si c’est un SHT35 ?', 'Oui. C’est un SHT35.'],
    ['Ce module est-il un SHT35 ?', 'Tout à fait, c’est un SHT35.'],
    ['C’est un SHT35 ?', 'Bien sûr, c’est un SHT35.'],
    ['C’est bien un SHT35 ?', 'Oui, il s’agit d’un capteur de température et d’humidité.'],
    ['C’est bien un SHT35 ?', 'Oui ! C’est bien un SHT35.'],
  ])('« %s »', (question, reponse) => expect(sansOuiNonLu(reponse, question, 'SHT35')).toBe(''));

  it('ce qui doute, décrit ou répond à autre chose reste', () => {
    expect(sansOuiNonLu('Oui, c’est un SHT35. La carte est violette.', 'c’est un SHT35 ?', 'SHT35')).toBe('La carte est violette.');
    expect(sansOuiNonLu('Ça ressemble à un SHT35, mais ce n’est pas lisible.', 'c’est un SHT35 ?', 'SHT35')).toContain('ressemble');
    expect(sansOuiNonLu('Non, je lis BMP280.', 'c’est un SHT35 ?', 'SHT35')).toBe('Non, je lis BMP280.');
    expect(sansOuiNonLu('Oui, 5 V convient.', 'je peux brancher mon SHT35 en 5 V ?', 'SHT35')).toBe('Oui, 5 V convient.');
  });
});
