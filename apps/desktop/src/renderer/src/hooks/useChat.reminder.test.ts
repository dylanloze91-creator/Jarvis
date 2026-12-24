import { describe, expect, it } from 'vitest';
import { withReminderNotice, type ChatItem } from './useChat';

const REMINDER: Extract<ChatItem, { kind: 'reminder' }> = {
  kind: 'reminder',
  id: 'local-1',
  reminderId: 'r1',
  title: 'Rappel',
  text: 'Rappel : appeler le garage.',
  missed: false,
};

describe('ligne d’un rappel qui sonne dans la discussion', () => {
  it('s’ajoute à la fin de la discussion', () => {
    const items: ChatItem[] = [
      { kind: 'user', id: 'u1', text: 'Bonjour' },
      { kind: 'assistant', id: 'a1', text: 'Bonjour.', streaming: false },
    ];
    expect(withReminderNotice(items, REMINDER).map((item) => item.kind)).toEqual(['user', 'assistant', 'reminder']);
    expect(withReminderNotice([], REMINDER)).toEqual([REMINDER]);
  });

  it('pendant qu’une réponse s’écrit, se place avant la bulle en cours (la réponse continue dans la même bulle)', () => {
    const items: ChatItem[] = [
      { kind: 'user', id: 'u1', text: 'Raconte' },
      { kind: 'assistant', id: 'a1', text: 'Il était une', streaming: true },
    ];
    const next = withReminderNotice(items, REMINDER);
    expect(next.map((item) => item.kind)).toEqual(['user', 'reminder', 'assistant']);
    expect(next.at(-1)).toMatchObject({ kind: 'assistant', streaming: true });
  });
});
