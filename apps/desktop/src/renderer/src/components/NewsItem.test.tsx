import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NewsItem } from './Messages';

/** Une nouvelle dite par Jarvis, à l'écran (carte 09g : le point de la semaine sortait en un seul bloc). Valeurs inventées. */
const news = (text: string) => renderToStaticMarkup(<NewsItem busy={false} item={{ id: 'n', kind: 'reminder', reminderId: 'r', title: 'Point de la semaine', text, missed: false, news: 'dite' }} />);

describe('une nouvelle, dans la discussion', () => {
  it('le point de la semaine : une ligne par valeur, un lien court à cliquer', () => {
    const html = news('Le point de la semaine :\n- Exemplia : en hausse de 2,0 %. Dans la presse : « Exemplia bondit » ([Journal](https://exemple.test/une/adresse/longue)).\n- Rivalia : stable.');
    expect(html.match(/<li>/g)).toHaveLength(2);
    expect(html).toContain('href="https://exemple.test/une/adresse/longue"');
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/https:|\[|\]/);
  });

  it('une phrase courte garde sa pastille', () => {
    expect(news('L’impression est finie.')).toContain('tool-chip');
  });
});
