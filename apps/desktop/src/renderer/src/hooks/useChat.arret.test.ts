import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@jarvis/core';
import type { ChatEvent } from '../../../shared/ipc';

/** Ce qui se dit à la fin d'un tour arrêté (carte 18b). React est réduit à ce que `useChat` utilise. */
let cases: { value?: unknown }[] = [];
let rang = 0;
vi.mock('react', () => {
  const une = (faire: () => unknown) => {
    const ici = (cases[rang++] ??= {});
    if (!('value' in ici)) ici.value = faire();
    return ici;
  };
  return {
    useRef: (initial: unknown) => une(() => ({ current: initial })).value,
    useState: (initial: unknown) => {
      const ici = une(() => initial);
      return [ici.value, (suite: unknown) => void (ici.value = typeof suite === 'function' ? (suite as (x: unknown) => unknown)(ici.value) : suite)];
    },
    useCallback: (callback: unknown) => callback,
    useEffect: (effet: () => void) => une(() => (effet(), true)),
  };
});
const { aDireDuTour, useChat } = await import('./useChat');

let recevoir: (event: ChatEvent) => void = () => undefined;
const dites: [string, string | undefined][] = [];
const rendre = () => {
  rang = 0;
  return useChat({ onAssistantFinal: (texte, nouvelle) => void dites.push([texte, nouvelle]) });
};
const message = (role: 'user' | 'assistant', content: string, plus: object = {}): ChatMessage => ({ id: `${role}-${content}`, role, content, createdAt: 0, ...plus }) as never;
const HISTOIRE = [message('user', 'raconte une histoire'), message('assistant', 'Il était une fois…')];
const fini = (messages: ChatMessage[]): void => recevoir({ type: 'done', conversationId: 'c', messages } as ChatEvent);

describe('« stop », puis plus rien', () => {
  beforeEach(() => {
    cases = [];
    dites.length = 0;
    vi.stubGlobal('window', { jarvis: { chat: { onEvent: (ecoute: typeof recevoir) => ((recevoir = ecoute), () => undefined), send: async () => undefined, cancel: async () => undefined } } });
  });

  it('un tour arrêté sans réponse ne relit pas celle d’avant', () => {
    rendre().send('raconte une histoire', 'voice');
    fini(HISTOIRE);
    rendre().send('cherche sur internet', 'voice');
    rendre().cancel();
    fini([...HISTOIRE, message('user', 'cherche sur internet')]);
    expect(dites).toEqual([['Il était une fois…', ''], ['', '']]);
    // Même sans « stop » : un tour sans réponse ne dit rien.
    rendre().send('et alors', 'voice');
    fini([...HISTOIRE, message('user', 'et alors')]);
    expect(dites.at(-1)).toEqual(['', '']);
  });

  it('le début de réponse laissé par un « stop » ne se lit pas ; la demande d’après, si', () => {
    rendre().send('raconte', 'voice');
    rendre().cancel();
    fini([message('user', 'raconte'), message('assistant', 'Il était')]);
    expect(dites).toEqual([['', '']]);
    rendre().send('quelle heure est-il', 'voice');
    fini([message('user', 'raconte'), message('assistant', 'Il était'), message('user', 'quelle heure est-il'), message('assistant', 'Il est midi.')]);
    expect(dites.at(-1)).toEqual(['Il est midi.', '']);
  });

  it('la réponse du tour, puis ce que Jarvis ajoute', () => {
    expect(aDireDuTour([...HISTOIRE, message('assistant', 'Ta pièce est prête.', { news: true })])).toEqual({ reponse: 'Il était une fois…', nouvelle: 'Ta pièce est prête.' });
    expect(aDireDuTour([...HISTOIRE, message('user', 'merci')])).toEqual({ reponse: '', nouvelle: '' });
  });
});
