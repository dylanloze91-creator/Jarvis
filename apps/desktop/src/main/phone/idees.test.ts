import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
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
  return { call, choices };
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
});
