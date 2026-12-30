import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhoneServer } from './server.js';
import { PhoneStore } from './store.js';

/** Carte 09e — la boîte à idées depuis le téléphone : vrai serveur, idées inventées. */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-idees-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

interface Idea {
  id: string;
  texte: string;
  date: string;
  projet: string | null;
  etat: string;
  propose?: { titre: string; projet: string | null; commeTexte: string | null };
}
let phones = 0;
async function setup(start: Idea[] | null) {
  const store = new PhoneStore(() => join(dir, `phone-${(phones += 1)}.json`));
  await store.load();
  let ideas = start ?? [];
  const choices: string[] = [];
  const server = new PhoneServer({
    store,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.86',
    phoneVoice: async () => 'device',
    settings: { view: () => ({ sections: [], pcOnly: '' }) as never, change: async () => ({ ok: true }) },
    ...(start
      ? {
          ideas: {
            fresh: async () => ideas,
            decide: async (id, choix) => {
              choices.push(`${id}:${choix}`);
              if (!ideas.some((one) => one.id === id)) return { ok: false, text: 'Cette idée n’est plus à trier.' };
              ideas = ideas.filter((one) => one.id !== id);
              return { ok: true, text: 'Gardée.' };
            },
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
  const call = (body?: unknown, key = token, method = body ? 'POST' : 'GET') =>
    fetch(`http://127.0.0.1:${port}/api/idees`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  return { call, choices, port, token };
}

const idea = (id: string, texte: string): Idea => ({ id, texte, date: '2026-12-30T08:00:00.000Z', projet: null, etat: 'neuve' });

describe('la boîte à idées, sur le téléphone (carte 09e)', () => {
  it('jeton exigé ; absent si ce Jarvis n’a pas de boîte à idées', async () => {
    const made = await setup([idea('a', 'Un minuteur qui parle')]);
    expect((await made.call(undefined, 'x'.repeat(43))).status).toBe(401);
    expect((await made.call({ id: 'a', choix: 'garder' }, 'x'.repeat(43))).status).toBe(401);
    expect(made.choices).toEqual([]);
    expect((await (await setup(null)).call()).status).toBe(404);
  });

  it('la liste ne porte que ce que la page montre', async () => {
    const made = await setup([idea('a', 'Un minuteur qui parle'), idea('b', 'Une liste par pièce')]);
    const got = await made.call();
    expect(got.status).toBe(200);
    expect(await got.json()).toEqual({
      idees: [
        { id: 'a', texte: 'Un minuteur qui parle', date: '2026-12-30T08:00:00.000Z', projet: null },
        { id: 'b', texte: 'Une liste par pièce', date: '2026-12-30T08:00:00.000Z', projet: null },
      ],
    });
  });

  it('un choix : garder, écarter ou donner, et la liste revient à jour', async () => {
    const made = await setup([idea('a', 'Un minuteur qui parle'), idea('b', 'Une liste par pièce')]);
    const done = await made.call({ id: 'a', choix: 'donner' });
    expect(done.status).toBe(200);
    const body = (await done.json()) as { ok: boolean; text: string; idees: { id: string }[] };
    expect(body.ok).toBe(true);
    expect(body.idees.map((one) => one.id)).toEqual(['b']);
    expect(made.choices).toEqual(['a:donner']);
    // Une idée déjà triée : c'est dit, sans erreur.
    expect(((await (await made.call({ id: 'a', choix: 'garder' })).json()) as { ok: boolean }).ok).toBe(false);
  });

  it.each([{ id: 'a', choix: 'supprimer' }, { id: 'a' }, { choix: 'garder' }, { id: '', choix: 'garder' }, { id: 'a', choix: 'garder', chemin: 'C:/ailleurs' }, { id: 'x'.repeat(81), choix: 'garder' }, ['a', 'garder']])(
    'un choix illisible est refusé, rien n’est fait : %j',
    async (body) => {
      const made = await setup([idea('a', 'Un minuteur qui parle')]);
      expect((await made.call(body)).status).toBe(400);
      expect(made.choices).toEqual([]);
    }
  );

  it('ni PUT ni DELETE', async () => {
    const made = await setup([idea('a', 'Un minuteur qui parle')]);
    expect((await made.call(undefined, undefined, 'DELETE')).status).toBe(405);
  });

  it('sur la page : la liste, garder d’un appui, donner à l’équipe en deux', async () => {
    const made = await setup([{ ...idea('a', 'Un minuteur qui parle'), propose: { titre: 'Minuteur bavard', projet: 'Quotidien', commeTexte: 'Un chrono qui parle' } }, idea('b', 'Une liste par pièce')]);
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('open-settings').hidden, 'les réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => !page.byId('ideas-entry').hidden, 'l’entrée');
    page.byId('open-ideas').dispatch('click');
    const body = page.byId('ideas-body');
    await waitFor(() => body.textContent.includes('Un minuteur qui parle'), 'la liste');
    expect(body.textContent).toContain('Le 30 décembre 2026');
    // Ce que le tri du soir a proposé, à côté du texte dit.
    expect(body.textContent).toContain('Proposé par le tri : « Minuteur bavard », projet Quotidien.');
    expect(body.textContent).toContain('Ressemble à : « Un chrono qui parle »');

    page.find(body, 'Donner à l’équipe')[0]!.dispatch('click');
    expect(made.choices).toEqual([]);
    page.find(body, 'Sûr ? Appuie encore')[0]!.dispatch('click');
    await waitFor(() => !body.textContent.includes('Un minuteur qui parle'), 'le don');
    page.find(body, 'Garder')[0]!.dispatch('click');
    await waitFor(() => body.textContent.includes('Rien à trier.'), 'la liste vide');
    expect(made.choices).toEqual(['a:donner', 'b:garder']);
  });

  it('sans boîte à idées, l’entrée reste cachée', async () => {
    const made = await setup(null);
    const page = runPhonePage({ port: made.port, token: made.token });
    await waitFor(() => !page.byId('open-settings').hidden, 'les réglages');
    page.byId('open-settings').dispatch('click');
    await waitFor(() => page.byId('settings-status').textContent !== 'Chargement…', 'les réglages chargés');
    expect(page.byId('ideas-entry').hidden).toBe(true);
  });
});
