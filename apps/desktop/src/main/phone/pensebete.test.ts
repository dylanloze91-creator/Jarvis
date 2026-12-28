import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import type { PenseBeteSnapshot } from '@jarvis/core';
import { PenseBeteService } from '../pensebete/service.js';
import { PHONE_CSS, PHONE_HTML, PHONE_JS } from './page.js';
import { PHONE_NOTE_MAX_CHARS, PhoneServer } from './server.js';
import { PhoneStore } from './store.js';

/**
 * Bases du quotidien sur le téléphone : `GET` / `POST /api/quotidien` et `GET /api/quotidien/note`,
 * sur un vrai port local, avec le vrai service (fichiers dans un dossier temporaire).
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-quotidien-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

interface Reply {
  status: number;
  body: string;
}

function call(port: number, path: string, options: { method?: string; token?: string; body?: unknown; raw?: string; host?: string } = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? (payload ? 'POST' : 'GET'),
        headers: {
          Host: options.host ?? 'pc-essai.tail1a2b.ts.net',
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let servers: PhoneServer[] = [];
afterEach(async () => {
  await Promise.all(servers.map((server) => server.stop()));
  servers = [];
});

let folders = 0;
async function setup(wired = true) {
  const folder = join(dir, `essai-${(folders += 1)}`);
  const notes = join(folder, 'Notes de Jarvis');
  const service = new PenseBeteService({
    dir: join(folder, 'etat'),
    notesDir: () => notes,
    now: () => new Date(2026, 11, 23, 14, 0, 0).getTime(),
    timers: { set: () => null, clear: () => undefined },
  });
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  const server = new PhoneServer({
    store,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(wired
      ? {
          pensebete: {
            snapshot: () => service.snapshot(),
            act: async (action) => {
              const result = await service.act(action);
              return { ok: result.ok, text: result.text };
            },
            readNote: (name) => service.readNote(name),
          },
        }
      : {}),
  });
  await server.start(0);
  servers.push(server);
  const port = server.port!;
  const { code } = server.startPairing();
  const paired = await call(port, '/api/pair', { body: { code, name: 'iPhone' } });
  const token = (JSON.parse(paired.body) as { token: string }).token;
  return { port, token, service, notes, folder };
}

type View = Omit<PenseBeteSnapshot, 'notesFolder'>;

describe('listes, rappels et notes sur le téléphone', () => {
  it('la page porte l’écran, caché tant que le PC ne le sert pas, et n’écrit jamais de HTML', () => {
    expect(PHONE_HTML).toContain('<button id="open-daily" type="button" class="icon" aria-label="Listes, rappels et notes" hidden>');
    expect(PHONE_HTML).toContain('<main id="view-daily" class="settings" hidden>');
    expect(PHONE_HTML).not.toMatch(/\sstyle=/);
    expect(PHONE_JS).toContain("'/api/quotidien'");
    expect(PHONE_JS).toContain("'/api/quotidien/note?name=' + encodeURIComponent(name)");
    expect(PHONE_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
    expect(PHONE_CSS).toContain('.daily-row');
    // Un `String.raw` : ni accent grave, ni « dollar accolade » dans le script.
    expect(PHONE_JS).not.toMatch(/`|\$\{/);
    expect(() => new Function(PHONE_JS)).not.toThrow();
  });

  it('exige le jeton, refuse un autre hôte ; sans le service la route n’existe pas', async () => {
    const { port, token, service } = await setup();
    expect((await call(port, '/api/quotidien')).status).toBe(401);
    expect((await call(port, '/api/quotidien', { token: 'x'.repeat(43) })).status).toBe(401);
    expect((await call(port, '/api/quotidien', { body: { type: 'task-add', texts: ['pain'] } })).status).toBe(401);
    expect((await call(port, '/api/quotidien/note?name=rover')).status).toBe(401);
    expect((await call(port, '/api/quotidien', { token, host: 'site-piege.example' })).status).toBe(421);
    expect((await service.snapshot()).lists[0]!.open).toEqual([]);
    const bare = await setup(false);
    expect((await call(bare.port, '/api/quotidien', { token: bare.token })).status).toBe(404);
    expect((await call(bare.port, '/api/quotidien', { token: bare.token, body: { type: 'lists-read' } })).status).toBe(404);
    expect((await call(bare.port, '/api/quotidien/note?name=rover', { token: bare.token })).status).toBe(404);
  });

  it('voir et modifier les listes : ajouter, cocher, reprendre, changer de liste, supprimer', async () => {
    const { port, token, service } = await setup();
    const act = async (body: unknown) => JSON.parse((await call(port, '/api/quotidien', { token, body })).body) as { ok: boolean; text: string; view: View };
    const added = await act({ type: 'task-add', texts: ['acheter des inserts M3'] });
    expect(added).toMatchObject({ ok: true, text: "C'est ajouté à ta liste : acheter des inserts M3." });
    expect(added.view.lists[0]!.open.map((item) => item.text)).toEqual(['acheter des inserts M3']);
    await act({ type: 'list-create', name: 'rover' });
    await act({ type: 'task-add', texts: ['des roues'], list: 'rover' });
    const checked = await act({ type: 'task-check', query: 'acheter des inserts M3', list: 'Perso' });
    expect(checked.view.lists[0]).toMatchObject({ open: [], past: [{ text: 'acheter des inserts M3', state: 'done' }] });
    const back = await act({ type: 'task-uncheck', query: 'acheter des inserts M3', list: 'Perso' });
    expect(back.view.lists[0]!.open).toHaveLength(1);
    const gone = await act({ type: 'list-delete', name: 'rover', confirmed: true });
    expect(gone.view.lists.map((list) => list.name)).toEqual(['Perso']);
    // Le PC voit la même chose.
    expect((await service.snapshot()).lists.map((list) => list.name)).toEqual(['Perso']);
    const view = JSON.parse((await call(port, '/api/quotidien', { token })).body) as Record<string, unknown>;
    expect(Object.keys(view).sort()).toEqual(['lists', 'notes', 'now', 'reminders']);
  });

  it('voir, créer, décaler et annuler les rappels', async () => {
    const { port, token } = await setup();
    const act = async (body: unknown) => JSON.parse((await call(port, '/api/quotidien', { token, body })).body) as { ok: boolean; text: string; view: View };
    const made = await act({ type: 'reminder-create', kind: 'rappel', when: 'demain à 8 h', text: 'appeler le garage' });
    expect(made.text).toBe("D'accord, je te le rappelle demain à 8 h : appeler le garage.");
    const id = made.view.reminders[0]!.id;
    expect(made.view.reminders[0]).toMatchObject({ kind: 'rappel', state: 'attente', label: 'appeler le garage, demain à 8 h' });
    const later = await act({ type: 'reminder-postpone', id, byMs: 3_600_000 });
    expect(later.view.reminders[0]!.dueAt).toBe(made.view.reminders[0]!.dueAt + 3_600_000);
    await act({ type: 'reminder-create', kind: 'minuteur', durationMs: 600_000 });
    const cancelled = await act({ type: 'reminder-cancel', id });
    expect(cancelled.view.reminders.map((reminder) => `${reminder.kind}:${reminder.state}`)).toEqual(['minuteur:attente', 'rappel:annule']);
    const bad = await act({ type: 'reminder-create', kind: 'rappel', when: 'un de ces jours', text: 'x' });
    expect(bad.ok).toBe(false);
  });

  it('lire les notes : le texte, jamais le dossier du PC ; une longue note est coupée', async () => {
    const { port, token, service, notes, folder } = await setup();
    await service.act({ type: 'note-write', text: 'changer les roulements avant', note: 'rover' });
    const view = await call(port, '/api/quotidien', { token });
    expect(view.body).not.toContain('Notes de Jarvis');
    expect(view.body).not.toContain(folder.replace(/\\/g, '\\\\'));
    expect((JSON.parse(view.body) as View).notes.map((note) => note.name)).toEqual(['rover']);
    const note = JSON.parse((await call(port, `/api/quotidien/note?name=${encodeURIComponent('rover')}`, { token })).body) as { name: string; content: string; cut: boolean };
    expect(note).toMatchObject({ name: 'rover', content: '23/12/2026 14:00 — changer les roulements avant\n', cut: false });
    expect((await call(port, '/api/quotidien/note?name=inconnue', { token })).status).toBe(404);
    expect((await call(port, '/api/quotidien/note', { token })).status).toBe(400);
    expect((await call(port, `/api/quotidien/note?name=${'x'.repeat(121)}`, { token })).status).toBe(400);
    // Un nom qui ressemble à un chemin ne sort pas du dossier des notes.
    expect((await call(port, `/api/quotidien/note?name=${encodeURIComponent('..\\etat\\taches')}`, { token })).status).toBe(404);
    // Écrire depuis le téléphone : même fichier que sur le PC.
    const wrote = JSON.parse((await call(port, '/api/quotidien', { token, body: { type: 'note-write', text: 'vérifier la courroie', note: 'rover' } })).body) as { ok: boolean };
    expect(wrote.ok).toBe(true);
    expect(readFileSync(join(notes, 'rover.txt'), 'utf8')).toContain('vérifier la courroie');
    for (let i = 0; i < 80; i += 1) await service.act({ type: 'note-write', text: 'x'.repeat(990), note: 'longue' });
    const long = JSON.parse((await call(port, `/api/quotidien/note?name=longue`, { token })).body) as { content: string; cut: boolean };
    expect(long.cut).toBe(true);
    expect(long.content.length).toBe(PHONE_NOTE_MAX_CHARS);
    // 80 écritures relues sur le disque : plus de 5 s quand toute la suite tourne à côté.
  }, 30_000);

  it('refuse une action inconnue, trop longue ou mal formée, et une autre méthode', async () => {
    const { port, token, service } = await setup();
    const before = JSON.stringify(await service.snapshot());
    for (const body of [
      { type: 'tout-effacer' },
      { type: 'task-add', texts: [] },
      { type: 'task-add', texts: ['x'.repeat(5_000)] },
      { type: 'task-add', texts: Array.from({ length: 200 }, () => 'pain') },
      { type: 'note-write', text: 'x'.repeat(20_000) },
      { type: 'reminder-postpone', id: 'r1', byMs: -5 },
      { type: 'reminder-create', kind: 'bombe', durationMs: 1000 },
      'task-add',
      null,
    ]) {
      expect((await call(port, '/api/quotidien', { token, body })).status, JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect((await call(port, '/api/quotidien', { token, raw: '{pas du json' })).status).toBe(400);
    expect((await call(port, '/api/quotidien', { token, method: 'DELETE' })).status).toBe(405);
    expect(JSON.stringify(await service.snapshot())).toBe(before);
  });
});
