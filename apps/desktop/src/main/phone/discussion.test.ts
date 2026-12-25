import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createMessage, InMemoryConversationStore, newConversation, type ChatMessage } from '@jarvis/core';
import { CurrentDiscussion } from '../discussion/current.js';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer } from './server.js';
import { PhoneStore } from './store.js';

/**
 * Lot 5a — la page du téléphone suit la discussion commune au PC et aux enceintes : vrai serveur sur un
 * port local, vrai script de la page, faux navigateur. Phrases inventées.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-commune-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

let stores = 0;
async function setup(shared = true) {
  const number = (stores += 1);
  const phones = new PhoneStore(() => join(dir, `phone-${number}.json`));
  await phones.load();
  const store = new InMemoryConversationStore();
  const clock = { now: 1_000 };
  const discussion = new CurrentDiscussion({ file: () => join(dir, `en-cours-${number}.json`), store, enabled: () => shared, now: () => (clock.now += 1) });
  const server = new PhoneServer({
    store: phones,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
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
