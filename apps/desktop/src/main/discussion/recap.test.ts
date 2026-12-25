import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMessage, InMemoryConversationStore, newConversation, type ChatMessage, type LLMProvider } from '@jarvis/core';
import { RecapKeeper, type RecapKeeperDeps } from './recap.js';

/** Le résumé en arrière-plan (outils manquants, lot 5a) : après la réponse, et jamais au détriment d'un tour. */
const talk = (): ChatMessage[] => [
  createMessage('user', 'Le portail, je le veux en bleu nuit'),
  createMessage('assistant', 'D’accord.'),
  ...Array.from({ length: 14 }, (_, index) => [createMessage('user', `Parle-moi des hiboux, ${index}`), createMessage('assistant', 'Ils chassent la nuit.')]).flat(),
];
const GOOD = 'DÉCISIONS\n- Portail en bleu nuit\nSUJETS\n- les hiboux\nÀ FAIRE\n- rien\nFAITS\n- rien';

async function setup(answers: (string | Error | Promise<string>)[], deps: Partial<RecapKeeperDeps> = {}) {
  const store = new InMemoryConversationStore();
  const conversation = newConversation(talk());
  await store.save(conversation);
  const requests: string[] = [];
  let aborted = 0;
  const provider = {
    async *streamChat(request: Parameters<LLMProvider['streamChat']>[0]) {
      requests.push(request.messages[0]!.content);
      request.signal?.addEventListener('abort', () => (aborted += 1));
      const answer = answers.shift() ?? GOOD;
      if (answer instanceof Error) throw answer;
      const text = await Promise.race([answer, new Promise<never>((_, reject) => request.signal?.addEventListener('abort', () => reject(new Error('arrêté'))))]);
      yield { type: 'text' as const, delta: text };
    },
  } as unknown as LLMProvider;
  const state = { busy: false, loaded: true };
  const keeper = new RecapKeeper({
    store,
    model: () => ({ provider, loaded: async () => state.loaded }),
    busy: () => state.busy,
    ...deps,
  });
  const recap = async () => (await store.get(conversation.id))?.recap;
  return { store, conversation, requests, state, keeper, recap, stops: () => aborted };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('le résumé d’une discussion, en arrière-plan', () => {
  it('trois secondes après la réponse ; les messages ne bougent pas, la date de la discussion non plus', async () => {
    const made = await setup([]);
    made.keeper.after(made.conversation.id);
    await wait(2_000);
    expect(made.requests).toEqual([]);
    await wait(2_000);
    expect((await made.recap())!.decisions).toEqual(['Portail en bleu nuit']);
    const stored = (await made.store.get(made.conversation.id))!;
    expect(stored.messages).toEqual(made.conversation.messages);
    expect(stored.updatedAt).toBe(made.conversation.updatedAt);
    await wait(60_000);
    expect(made.requests).toHaveLength(1);
  });

  it('un nouveau tour l’arrête net ; il repart quand tout est calme', async () => {
    const made = await setup([new Promise<string>(() => undefined)]);
    made.keeper.after(made.conversation.id);
    await wait(3_500);
    expect(made.requests).toHaveLength(1);
    made.state.busy = true;
    made.keeper.cancel();
    await wait(10_000);
    expect(made.stops()).toBeGreaterThan(0);
    expect(await made.recap()).toBeUndefined();
    made.state.busy = false;
    made.keeper.resume();
    await wait(3_500);
    expect((await made.recap())!.decisions).toEqual(['Portail en bleu nuit']);
  });

  it('carte graphique prise : il attend ; modèle pas chargé : il ne le charge pas', async () => {
    const made = await setup([]);
    made.state.busy = true;
    made.keeper.after(made.conversation.id);
    await wait(20_000);
    expect(made.requests).toEqual([]);
    made.state.busy = false;
    made.state.loaded = false;
    await wait(4_000);
    expect(made.requests).toEqual([]);
    expect(await made.recap()).toBeUndefined();
  });

  it.each([
    ['illisible', 'Bien sûr, voici le résumé.'],
    ['en panne', new Error('panne')],
  ])('%s : l’ancien résumé reste, et il ne réessaie qu’après quatre nouveaux messages', async (_, answer) => {
    const made = await setup([answer]);
    const old = { upTo: made.conversation.messages[1]!.id, decisions: ['Le portail'], sujets: [], aFaire: [], faits: [], updatedAt: 5 };
    await made.store.save({ ...made.conversation, recap: old });
    made.keeper.after(made.conversation.id);
    await wait(4_000);
    expect(await made.recap()).toEqual(old);
    made.keeper.after(made.conversation.id);
    await wait(4_000);
    expect(made.requests).toHaveLength(1);
    await made.store.update(made.conversation.id, (stored) => ({ ...stored!, messages: [...stored!.messages, ...talk().slice(0, 4)] }));
    made.keeper.after(made.conversation.id);
    await wait(4_000);
    expect(made.requests).toHaveLength(2);
    expect((await made.recap())!.updatedAt).not.toBe(5);
  });

  it('discussion supprimée, ou résumé effacé pendant qu’il s’écrit : rien n’est remis', async () => {
    let finish: (text: string) => void = () => undefined;
    const made = await setup([new Promise<string>((resolve) => (finish = resolve))]);
    made.keeper.after(made.conversation.id);
    await wait(3_500);
    await made.store.remove(made.conversation.id);
    finish(GOOD);
    await wait(100);
    expect(await made.store.get(made.conversation.id)).toBeNull();
  });

  it('sans chef d’orchestre : aucun modèle n’est appelé', async () => {
    const made = await setup([], { model: () => null });
    made.keeper.after(made.conversation.id);
    await wait(10_000);
    expect(made.requests).toEqual([]);
  });
});
