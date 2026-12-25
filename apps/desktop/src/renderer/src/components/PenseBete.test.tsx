import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ChatItem } from '@/hooks/useChat';
import { Messages } from './Messages';
import { countdown } from './PenseBetePanel';

describe('bases du quotidien à l’écran', () => {
  it('compte à rebours lisible d’un coup d’œil', () => {
    expect(countdown(0)).toBe('maintenant');
    expect(countdown(-5_000)).toBe('maintenant');
    expect(countdown(42_000)).toBe('encore 42 s');
    expect(countdown(9 * 60_000 + 5_000)).toBe('encore 9 min 05 s');
    expect(countdown(2 * 3_600_000 + 7 * 60_000)).toBe('encore 2 h 07');
  });

  it('un rappel qui sonne : sa ligne dans la discussion, avec « C’est vu »', () => {
    const items: ChatItem[] = [
      { kind: 'reminder', id: 'l1', reminderId: 'r1', title: 'Rappel', text: 'Rappel : appeler le garage.', missed: false },
    ];
    const html = renderToStaticMarkup(<Messages items={items} />);
    expect(html).toContain('Rappel : appeler le garage.');
    expect(html).toContain('C’est vu');
    expect(html).toContain('rappel');
  });

  it('un rappel manqué pendant que le PC était éteint : dit « manqué », sans bouton', () => {
    const items: ChatItem[] = [
      {
        kind: 'reminder',
        id: 'l2',
        reminderId: 'r2',
        title: 'Rappel manqué',
        text: 'Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h : sortir les poubelles.',
        missed: true,
      },
    ];
    const html = renderToStaticMarkup(<Messages items={items} />);
    expect(html).toContain('sortir les poubelles');
    expect(html).toContain('manqué');
    expect(html).not.toContain('C’est vu');
  });

  it('ce qui vient d’être retenu : discret, avec « Oublie ça » (lot 5b)', () => {
    const html = renderToStaticMarkup(<Messages items={[{ kind: 'retained', id: 'r', facts: [{ id: 'f', content: 'Chien : Rex' }] }]} />);
    expect(html).toContain('Retenu : Chien : Rex');
    expect(html).toContain('Oublie ça');
  });
});
