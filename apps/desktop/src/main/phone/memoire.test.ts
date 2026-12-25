import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { RetainedAction, RetainedItem } from '@jarvis/core';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer } from './server.js';
import { PhoneStore } from './store.js';

/** Lot 5b — ce que Jarvis a retenu tout seul, sur la page du téléphone : vrai serveur, vrai script de la page. */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-memoire-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

const item = (id: string, content: string, state: RetainedItem['state'] = 'retenu', device = ''): RetainedItem => ({ id, content, said: `phrase de ${id}`, at: new Date(2026, 11, 25, 9).getTime(), device, state });

let phones = 0;
async function setup(start: RetainedItem[] | null) {
  const store = new PhoneStore(() => join(dir, `phone-${(phones += 1)}.json`));
  await store.load();
  let items = start ?? [];
  let fresh: { id: string; content: string }[] = [];
  const actions: RetainedAction[] = [];
  const server = new PhoneServer({
    store,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    settings: { view: () => ({ sections: [], pcOnly: '' }) as never, change: async () => ({ ok: true }) },
    ...(start
      ? {
          memory: {
            view: async () => ({ on: true, full: false, items }),
            act: async (action) => {
              actions.push(action);
              if (action.type === 'forget') items = items.filter((one) => one.id !== action.id);
              if (action.type === 'confirm') items = items.map((one) => (one.id === action.id ? { ...one, state: 'retenu' } : one));
              if (action.type === 'correct') items = items.map((one) => (one.id === action.id ? { ...one, content: action.text } : one));
              return { ok: true, text: 'C’est noté.' };
            },
            latest: async () => fresh,
          },
        }
      : {}),
  });
  await server.start(0);
  closers.push(() => server.stop());
  const port = server.port!;
  const paired = await fetch(`http://127.0.0.1:${port}/api/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: server.startPairing().code, name: 'iPhone' }),
  });
  const { token } = (await paired.json()) as { token: string };
  const call = async (body?: unknown, key = token) =>
    (
      await fetch(`http://127.0.0.1:${port}/api/memoire`, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
    ).status;
  return { port, token, call, actions, sign: (facts: typeof fresh): void => void (fresh = facts) };
}

describe('ce que Jarvis a retenu, sur le téléphone', () => {
  it('jeton exigé, actions bornées, absent si ce Jarvis ne sait pas le faire', async () => {
    const made = await setup([item('a', 'Chien : Rex')]);
    expect(await made.call(undefined, 'x'.repeat(43))).toBe(401);
    expect(await made.call()).toBe(200);
    expect(await made.call({ type: 'effacer-tout' })).toBe(400);
    expect(await made.call({ type: 'correct', id: 'a', text: '' })).toBe(400);
    expect(await (await setup(null)).call()).toBe(404);
  });

  it('la liste, avec la date et la phrase d’origine ; confirmer, corriger, oublier en deux temps', async () => {
    const made = await setup([item('a', 'Chien : Rex'), item('b', 'Allergie : noix', 'a-confirmer', 'Salon'), item('c', 'Chien : Max', 'ancien')]);
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('open-settings').hidden, 'les réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => !page.byId('memory-entry').hidden, 'l’entrée');
    page.byId('open-memory').dispatch('click');
    const body = page.byId('memory-body');
    await waitFor(() => body.textContent.includes('Chien : Rex'), 'la liste');
    expect(body.textContent).toContain('Le 25 décembre 2026 : « phrase de a »');
    expect(body.textContent).toContain('Allergie : noix (à confirmer)');
    expect(body.textContent).toContain('Le 25 décembre 2026, Salon : « phrase de b »');
    expect(body.textContent).toContain('Anciennes réponses, remplacées');

    page.find(body, 'C’est juste')[0]!.dispatch('click');
    await waitFor(() => !body.textContent.includes('(à confirmer)'), 'la confirmation');

    page.find(body, 'Corriger')[0]!.dispatch('click');
    body.all().find((element) => element.tagName === 'input')!.value = 'Chien : Rexou';
    body.all().find((element) => element.tagName === 'form')!.dispatch('submit');
    await waitFor(() => body.textContent.includes('Chien : Rexou'), 'la correction');

    page.find(body, 'Oublier')[0]!.dispatch('click');
    expect(made.actions).toHaveLength(2);
    page.find(body, 'Sûr ? Appuie encore')[0]!.dispatch('click');
    await waitFor(() => !body.textContent.includes('Rexou'), 'l’oubli');
    expect(made.actions.map((action) => action.type)).toEqual(['confirm', 'correct', 'forget']);
  });

  it('le petit signe, et « Oublie ça »', async () => {
    const made = await setup([item('a', 'Chien : Rex')]);
    made.sign([{ id: 'a', content: 'Chien : Rex' }]);
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('retained-banner').hidden, 'le signe');
    expect(page.byId('retained-text').textContent).toBe('Retenu : Chien : Rex');
    page.byId('retained-forget').dispatch('click');
    await waitFor(() => page.byId('retained-banner').hidden, 'l’oubli');
    expect(made.actions).toEqual([{ type: 'forget', id: 'a' }]);
  });
});
