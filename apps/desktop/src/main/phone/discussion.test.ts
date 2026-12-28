import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createMessage, InMemoryConversationStore, newConversation, type ChatMessage, type ChatPlan, type PlanStepState } from '@jarvis/core';
import type { ChatEvent } from '../../shared/ipc.js';
import { CurrentDiscussion } from '../discussion/current.js';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer, type PhoneServerDeps } from './server.js';
import { PhoneStore } from './store.js';

/**
 * Lot 5a — la page du téléphone suit la discussion commune au PC et aux enceintes : vrai serveur sur un
 * port local, vrai script de la page, faux navigateur. Phrases inventées.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-commune-'));
afterAll(() => rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

let stores = 0;
async function setup(shared = true, send: PhoneServerDeps['chat']['send'] = async () => undefined) {
  const number = (stores += 1);
  const phones = new PhoneStore(() => join(dir, `phone-${number}.json`));
  await phones.load();
  const store = new InMemoryConversationStore();
  const clock = { now: 1_000 };
  const discussion = new CurrentDiscussion({ file: () => join(dir, `en-cours-${number}.json`), store, enabled: () => shared, now: () => (clock.now += 1) });
  const server = new PhoneServer({
    store: phones,
    chat: { send, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: (id) => store.get(id),
    discussion: {
      state: async () => (discussion.on() ? { id: await discussion.peek(), changedAt: discussion.changedAt } : null),
      startNew: () => discussion.startNew({ kind: 'telephone' }),
    },
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
  });
  await server.start(0);
  closers.push(() => server.stop());
  const port = server.port!;
  const { code } = server.startPairing();
  const paired = await fetch(`http://127.0.0.1:${port}/api/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, name: 'iPhone' }),
  });
  const { token } = (await paired.json()) as { token: string };
  const get = async (path: string, key = token) => {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, { headers: { Authorization: `Bearer ${key}` } });
    return { status: response.status, json: (await response.json()) as Record<string, unknown> };
  };
  const speak = async (messages: ChatMessage[], from: 'fenetre' | 'enceinte' = 'enceinte') => {
    const id = await discussion.current();
    await store.update(id, (stored) => ({ ...(stored ?? { ...newConversation(), id }), messages: [...(stored?.messages ?? []), ...messages] }));
    await discussion.note(id, 'reponse', { kind: from });
    return id;
  };
  return { port, token, store, discussion, get, speak };
}

describe('la page du téléphone et la discussion commune', () => {
  it('jeton exigé ; réglage coupé : « pas commune »', async () => {
    const made = await setup(false);
    expect((await made.get('/api/discussion', 'x'.repeat(43))).status).toBe(401);
    expect((await made.get('/api/discussion')).json).toEqual({ shared: false, id: null });
  });

  it('à l’ouverture, la page montre la discussion commencée ailleurs, et d’où vient chaque phrase', async () => {
    const made = await setup();
    await made.speak([createMessage('user', 'Mets du jazz', { from: { kind: 'enceinte', name: 'Salon' } }), createMessage('assistant', 'C’est parti.')]);
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => page.byId('messages').textContent.includes('C’est parti.'), 'la réponse');
    expect(page.byId('messages').querySelectorAll('.from').map((element) => element.textContent)).toEqual(['Salon']);
  });

  it('une phrase dite ailleurs arrive sur la page ouverte ; sans nouveauté, rien n’est rechargé', async () => {
    const made = await setup();
    await made.speak([createMessage('user', 'Un', { from: { kind: 'fenetre' } }), createMessage('assistant', 'Premier.')], 'fenetre');
    const page = runPhonePage({ port: made.port, token: made.token, syncMs: 20 });
    await waitFor(() => page.byId('messages').textContent.includes('Premier.'), 'la première réponse');
    await waitFor(() => page.requests.filter((request) => request === 'GET /api/discussion').length > 3, 'plusieurs passages');
    expect(page.requests.filter((request) => request.startsWith('GET /api/conversation'))).toHaveLength(1);
    await made.speak([createMessage('user', 'Deux', { from: { kind: 'enceinte', name: 'Salon' } }), createMessage('assistant', 'Second.')]);
    await waitFor(() => page.byId('messages').textContent.includes('Second.'), 'la réponse de l’enceinte');
  });

  it('deux ouvertures qui se chevauchent pendant qu’une autre discussion commence : c’est la nouvelle qui s’affiche', async () => {
    const made = await setup();
    await made.speak([createMessage('user', 'Un'), createMessage('assistant', 'Premier.')]);
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let opened = 0;
    // La seconde ouverture attend sa réponse de /api/me jusqu'à ce que la première ait fini.
    const slow = async (path: string, init: RequestInit) => {
      const response = await fetch(`http://127.0.0.1:${made.port}${path}`, init);
      if (path === '/api/me' && (opened += 1) === 2) await held;
      return response;
    };
    const page = runPhonePage({ port: made.port, token: made.token, globals: { fetch: slow } });
    page.fire('visibilitychange');
    await waitFor(() => page.byId('messages').textContent.includes('Premier.'), 'la première discussion');
    await made.discussion.startNew({ kind: 'fenetre' });
    await made.speak([createMessage('user', 'Deux'), createMessage('assistant', 'Second.')]);
    release();
    await waitFor(() => page.byId('messages').textContent.includes('Second.'), 'la nouvelle discussion');
    expect(page.byId('messages').textContent).not.toContain('Premier.');
  });

  it('« Nouvelle » touchée pendant la connexion vaut pour tous', async () => {
    const made = await setup();
    const first = await made.speak([createMessage('user', 'Un'), createMessage('assistant', 'Premier.')]);
    const page = runPhonePage({ port: made.port, token: made.token, syncMs: 20 });
    page.byId('new').dispatch('click');
    await waitFor(() => page.requests.filter((request) => request === 'GET /api/discussion').length > 3, 'plusieurs passages');
    expect(await made.discussion.current()).not.toBe(first);
    expect(page.byId('messages').textContent).not.toContain('Premier.');
  });

  it('« Nouvelle » sur le téléphone ouvre une page blanche pour tous ; sur le PC, elle vide la page', async () => {
    const made = await setup();
    const first = await made.speak([createMessage('user', 'Un'), createMessage('assistant', 'Premier.')]);
    const page = runPhonePage({ port: made.port, token: made.token, syncMs: 20 });
    await waitFor(() => page.byId('messages').textContent.includes('Premier.'), 'la première réponse');
    page.byId('new').dispatch('click');
    await waitFor(() => page.requests.includes('POST /api/discussion'), 'la demande');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(await made.discussion.current()).not.toBe(first);
    expect(page.byId('messages').textContent).not.toContain('Premier.');
    await made.speak([createMessage('user', 'Deux'), createMessage('assistant', 'Second.')]);
    await waitFor(() => page.byId('messages').textContent.includes('Second.'), 'la suite');
    await made.discussion.startNew({ kind: 'fenetre' });
    await waitFor(() => !page.byId('messages').textContent.includes('Second.'), 'la page blanche');
    // L'ancienne discussion reste entière.
    expect((await made.store.get(first))!.messages).toHaveLength(2);
  });

  describe('une demande en plusieurs étapes', () => {
    const plan = (id: string, ...states: PlanStepState[]): ChatPlan => ({
      id,
      steps: states.map((state, index) => ({ text: ['mets du jazz', 'ouvre Word'][index]!, state })),
      state: states.every((state) => state === 'fait') ? 'fini' : 'cours',
    });

    it('rouverte : la phrase, ses étapes cochées et la fin ; ce que chaque étape a dit reste caché', async () => {
      const made = await setup();
      const asked = createMessage('user', 'mets du jazz et ouvre Word', { plan: plan('p1', 'fait', 'fait') });
      await made.speak([
        asked,
        createMessage('user', 'mets du jazz', { step: { plan: 'p1', index: 0 } }),
        createMessage('assistant', 'Lecture lancée.', { step: { plan: 'p1', index: 0 } }),
        createMessage('assistant', 'C’est fait.', { planTalk: 'p1' }),
      ]);
      const page = runPhonePage({ port: made.port, token: made.token });
      await waitFor(() => page.byId('messages').textContent.includes('C’est fait.'), 'la fin');
      expect(page.byId('messages').querySelectorAll('.plan').map((card) => card.children.map((line) => line.textContent))).toEqual([['✓mets du jazz', '✓ouvre Word']]);
      expect(page.byId('messages').textContent).not.toContain('Lecture lancée');
    });

    it('en direct : la même carte avance ; l’ouverture se dit, la réponse la suit sans la couper', async () => {
      const spoken: string[] = [];
      const ended: Array<() => void> = [];
      const made = await setup(true, async (sender, input) => {
        const asked = createMessage('user', input.text, { plan: plan('p1', 'cours', 'attente') });
        const event = (sent: ChatEvent) => sender.send('chat:event', sent);
        event({ type: 'started', conversationId: 'c1', message: asked });
        event({ type: 'plan', messageId: asked.id, plan: asked.plan! });
        event({ type: 'waiting', message: 'D’accord, je fais ça en deux étapes.', elapsedMs: 0, say: 'D’accord, je fais ça en deux étapes.' });
        event({ type: 'plan', messageId: asked.id, plan: plan('p1', 'fait', 'fait') });
        event({ type: 'delta', text: 'C’est fait.', whole: true });
        const messages = [{ ...asked, plan: plan('p1', 'fait', 'fait') }, createMessage('assistant', 'C’est fait.', { planTalk: 'p1' })];
        await made.store.update('c1', () => ({ ...newConversation(), id: 'c1', messages }));
        event({ type: 'done', conversationId: 'c1', messages });
      });
      class Utterance {
        onend?: () => void;
        constructor(readonly text: string) {}
      }
      const page = runPhonePage({
        port: made.port,
        token: made.token,
        globals: { SpeechSynthesisUtterance: Utterance },
        windowExtras: {
          speechSynthesis: {
            cancel: () => undefined,
            getVoices: () => [],
            speak: (utterance: Utterance) => {
              // La page débloque la voix de l'iPhone par une phrase vide, au premier appui.
              if (!utterance.text.trim()) return;
              spoken.push(utterance.text);
              ended.push(() => utterance.onend?.());
            },
          },
        },
      });
      await waitFor(() => page.requests.includes('GET /api/discussion'), 'la page prête');
      page.byId('input').value = 'mets du jazz et ouvre Word';
      page.byId('composer').dispatch('submit');
      await waitFor(() => page.byId('messages').textContent.includes('C’est fait.'), 'la réponse');
      expect(page.byId('messages').querySelectorAll('.plan').map((card) => card.textContent)).toEqual(['✓mets du jazz✓ouvre Word']);
      await waitFor(() => spoken.length > 0, 'l’ouverture');
      expect(spoken).toEqual(['D’accord, je fais ça en deux étapes.']);
      await new Promise((resolve) => setTimeout(resolve, 60));
      ended[0]!();
      expect(spoken).toEqual(['D’accord, je fais ça en deux étapes.', 'C’est fait.']);
    });
  });

  it('une réponse tirée du presse-papiers du PC ne va pas sur le téléphone', async () => {
    const made = await setup();
    const id = await made.speak([
      createMessage('user', 'Lis mon presse-papiers', { private: true }),
      createMessage('assistant', 'Code SECRET-77', { private: true }),
    ]);
    const { json } = await made.get(`/api/conversation?id=${id}`);
    expect(JSON.stringify(json)).not.toContain('SECRET-77');
    expect(JSON.stringify(json)).toContain('à lire sur le PC');
  });
});
