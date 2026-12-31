import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { SendChatInput } from '../../shared/ipc.js';
import { AnswerTokens } from '../initiative/questions.js';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer, type PhoneInitiativeBridge } from './server.js';
import { PhoneStore } from './store.js';

/** Lot 6 — maison ou dehors et la question d'une nouvelle, au téléphone : vrai serveur, vrai script de la page. */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-initiative-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

const QUESTION = 'L’impression de « <b>boîte</b> » est finie. Je la lance ?';

let phones = 0;
async function setup(kind: 'allumé' | 'éteint' | 'absent' = 'allumé') {
  const store = new PhoneStore(() => join(dir, `phone-${(phones += 1)}.json`));
  await store.load();
  const world = { away: false, now: 1_000_000, question: null as { text: string; ready: boolean } | null };
  const tokens = new AnswerTokens(() => world.now);
  const sent: SendChatInput[] = [];
  const view = async () => ({ on: kind === 'allumé', away: world.away, since: 0, question: world.question });
  const initiative: PhoneInitiativeBridge = {
    on: () => kind === 'allumé',
    view,
    setMode: async (away) => ((world.away = away), away ? 'C’est noté, tu es dehors.' : 'Bon retour !'),
    pending: (token) => (world.question && tokens.valid(token) ? world.question.text : null),
    answered: (token, yes) => {
      if (!tokens.use(token) || !world.question) return false;
      world.question = yes ? { ...world.question, ready: true } : null;
      return true;
    },
    claim: () => world.question !== null,
    take: () => {
      if (!world.question?.ready) return false;
      world.question = null;
      return true;
    },
  };
  const server = new PhoneServer({
    store,
    chat: {
      send: async (sender, input) => {
        sent.push(input);
        sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
      },
      respondConfirmation: () => undefined,
      cancel: () => undefined,
    },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(kind === 'absent' ? {} : { initiative }),
    push: {
      status: async () => ({ publicKey: 'cle', subscribed: false }),
      subscribe: async () => ({ ok: true as const }),
      unsubscribe: async () => undefined,
      test: async () => ({ ok: true as const, message: '' }),
    },
  });
  await server.start(0);
  closers.push(() => server.stop());
  const base = `http://127.0.0.1:${server.port!}`;
  const paired = await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: server.startPairing().code, name: 'iPhone' }) });
  const { token } = (await paired.json()) as { token: string };
  const post = (path: string, body: string, type = 'application/json', key?: string) =>
    fetch(base + path, { method: 'POST', headers: { 'Content-Type': type, ...(key ? { Authorization: `Bearer ${key}` } : {}) }, body });
  return { base, port: server.port!, token, world, tokens, sent, post };
}

describe('la réponse à une notification', () => {
  it('la petite page montre la question, sans script ni texte interprété ; la regarder n’use pas le jeton', async () => {
    const made = await setup();
    made.world.question = { text: QUESTION, ready: false };
    const token = made.tokens.issue();
    for (let look = 0; look < 2; look += 1) {
      const page = await fetch(`${made.base}/r/${token}`);
      const html = await page.text();
      expect(page.status).toBe(200);
      expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(page.headers.get('cache-control')).toBe('no-store');
      expect(html).not.toMatch(/<script|<b>/);
      expect(html).toContain(`action="/api/reponse/${token}"`);
    }
    expect((await fetch(`${made.base}/r/${'x'.repeat(22)}`)).status).toBe(410);
  });

  it('un jeton, une réponse : par la page ou par le bouton, puis plus rien', async () => {
    const made = await setup();
    made.world.question = { text: QUESTION, ready: false };
    const token = made.tokens.issue();
    expect((await made.post(`/api/reponse/${token}`, '{"r":"peut-être"}')).status).toBe(400);
    const yes = await made.post(`/api/reponse/${token}`, 'r=oui', 'application/x-www-form-urlencoded');
    expect(yes.status).toBe(200);
    expect(await yes.text()).toContain('Rien n’est lancé avant.');
    expect(made.sent).toEqual([]);
    expect((await made.post(`/api/reponse/${token}`, '{"r":"oui"}')).status).toBe(410);
    expect((await fetch(`${made.base}/r/${token}`)).status).toBe(410);

    made.world.question = { text: QUESTION, ready: false };
    const late = made.tokens.issue();
    made.world.now += 11 * 60_000;
    expect((await made.post(`/api/reponse/${late}`, '{"r":"oui"}')).status).toBe(410);
  });

  it('le jeton d’une question n’ouvre rien d’autre', async () => {
    const made = await setup();
    made.world.question = { text: QUESTION, ready: false };
    const token = made.tokens.issue();
    for (const path of ['/api/mode', '/api/chat', '/api/settings']) expect((await made.post(path, '{}', 'application/json', token)).status, path).toBe(401);
  });
});

describe('maison ou dehors', () => {
  it('jeton du téléphone exigé ; 404 sans chef d’orchestre ou sans initiative, et la page est celle d’avant', async () => {
    const made = await setup();
    expect((await fetch(`${made.base}/api/mode`)).status).toBe(401);
    expect((await made.post('/api/mode', '{"away":"oui"}', 'application/json', made.token)).status).toBe(400);
    for (const kind of ['éteint', 'absent'] as const) {
      const off = await setup(kind);
      expect((await fetch(`${off.base}/api/mode`, { headers: { Authorization: `Bearer ${off.token}` } })).status).toBe(404);
      const page = runPhonePage({ port: off.port, token: off.token });
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect([page.byId('mode').hidden, page.byId('question-banner').hidden]).toEqual([true, true]);
    }
  });

  it('le bouton change de mode et montre la phrase de Jarvis', async () => {
    const made = await setup();
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('mode').hidden, 'le bouton');
    page.byId('mode').dispatch('click');
    await waitFor(() => page.byId('messages').textContent.includes('tu es dehors'), 'la phrase');
    expect(made.world.away).toBe(true);
    expect(page.byId('mode').textContent).toBe('🚶');
  });

  it('dehors sur un téléphone pas abonné : un bouton mène à « activer les notifications »', async () => {
    const made = await setup();
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('mode').hidden && !page.byId('device-entry').hidden, 'les boutons');
    page.byId('mode').dispatch('click');
    await waitFor(() => page.byId('messages').textContent.includes('Activer les notifications'), 'le bouton');
    const note = page.byId('messages').children.at(-1)!;
    note.dispatch('click');
    expect(page.byId('view-device').hidden).toBe(false);
  });

  it('« oui » donné dans la notification : la page le dit à Jarvis, une seule fois', async () => {
    const made = await setup();
    made.world.question = { text: QUESTION, ready: true };
    runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => made.sent.length > 0, 'le oui');
    runPhonePage({ port: made.port, token: made.token });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(made.sent.map((input) => input.text)).toEqual(['Oui']);
  });

  it('sans réponse dans la notification, la page pose la question', async () => {
    const made = await setup();
    made.world.question = { text: QUESTION, ready: false };
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('question-banner').hidden, 'la question');
    expect(page.byId('question-text').textContent).toBe(QUESTION);
    page.byId('question-no').dispatch('click');
    await waitFor(() => made.sent.length > 0, 'le non');
    expect(made.sent[0]!.text).toBe('Non');

    // Tombée entre-temps : rien n'est envoyé.
    const late = await setup();
    late.world.question = { text: QUESTION, ready: false };
    const other = runPhonePage({ port: late.port, token: late.token });
    await waitFor(() => !other.byId('question-banner').hidden, 'la question');
    late.world.question = null;
    other.byId('question-yes').dispatch('click');
    await waitFor(() => other.byId('messages').textContent.includes('n’attend plus'), 'trop tard');
    expect(late.sent).toEqual([]);
  });
});
