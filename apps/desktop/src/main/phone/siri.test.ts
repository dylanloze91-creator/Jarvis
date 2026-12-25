import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  SIRI_BAD_KEY,
  SIRI_BUSY,
  SIRI_CONFIRMATION_REFUSAL,
  SIRI_FAILED,
  SIRI_LATE_READY,
  SIRI_MISSION_PROPOSAL,
  SIRI_NOTHING_HEARD,
  SIRI_SESSION_IDLE_MS,
  SIRI_STILL_WORKING,
  SIRI_TITLE_PREFIX,
  SIRI_TOO_LONG,
  createMessage,
  newConversation,
  withMessages,
  type Conversation,
  type PhoneNotification,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { PhoneFileShare } from './partage.js';
import { PhoneServer } from './server.js';
import type { SiriSender } from './siri.js';
import { PhoneStore } from './store.js';

/**
 * Priorité 5 : parler à Jarvis sans ouvrir la page (raccourci de l'iPhone). Vrai serveur du
 * téléphone sur un vrai port, fausse session de discussion qui rejoue ce qu'un tour enverrait.
 * Le raccourci lui-même est joué par de simples requêtes : jamais essayé sur un vrai iPhone.
 */
const base = mkdtempSync(join(tmpdir(), 'jarvis-phone-siri-'));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const IMAGES = join(base, 'liste', 'images');
mkdirSync(join(IMAGES, 'perso'), { recursive: true });
const IMAGE = join(IMAGES, 'perso', 'chat-001.png');
writeFileSync(IMAGE, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));

interface Reply {
  status: number;
  type: string;
  raw: string;
  json: Record<string, unknown>;
}

interface CallOptions {
  token?: string;
  body?: unknown;
  method?: string;
  contentType?: string;
  host?: string;
}

function call(port: number, path: string, options: CallOptions = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? (payload ? 'POST' : 'GET'),
        headers: {
          Host: options.host ?? 'pc-essai.tail1a2b.ts.net',
          ...(payload ? { 'Content-Type': options.contentType ?? 'application/json' } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let json: Record<string, unknown> = {};
          try {
            json = JSON.parse(raw) as Record<string, unknown>;
          } catch {
            json = {};
          }
          resolve({ status: res.statusCode ?? 0, type: String(res.headers['content-type'] ?? ''), raw, json });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

type Script = (sender: SiriSender, input: SendChatInput) => Promise<void> | void;

let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

let stores = 0;
async function setup(
  build: (conversations: Map<string, Conversation>) => Script,
  options: { deadlineMs?: number; withSiri?: boolean; withFiles?: boolean; shared?: boolean } = {},
) {
  const clock = { now: Date.UTC(2026, 11, 24, 9, 0, 0) };
  const file = join(base, `phone-${(stores += 1)}.json`);
  const store = new PhoneStore(() => file);
  await store.load();
  const conversations = new Map<string, Conversation>();
  const script = build(conversations);
  /** Ce que la session de la PAGE a reçu : le raccourci ne doit jamais passer par elle. */
  const pageTurns: string[] = [];
  const sessions: string[] = [];
  const inputs: SendChatInput[] = [];
  const confirmations: Array<{ id: string; approved: boolean }> = [];
  const cancelled: string[] = [];
  const notified: Array<{ deviceId: string; notification: PhoneNotification }> = [];
  const files = new PhoneFileShare({ roots: () => [IMAGES], now: () => clock.now });
  const server = new PhoneServer({
    store,
    chat: { send: async (_sender, input) => void pageTurns.push(input.text), respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async (id) => conversations.get(id) ?? null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    now: () => clock.now,
    ...(options.withFiles ? { files } : {}),
    push: {
      status: async () => ({ publicKey: 'cle-publique', subscribed: true }),
      subscribe: async () => ({ ok: true }),
      unsubscribe: async () => undefined,
      test: async () => ({ ok: true }),
      notifyDevice: async (deviceId, notification) => {
        notified.push({ deviceId, notification });
        return true;
      },
    },
    ...(options.withSiri === false
      ? {}
      : {
          siri: {
            deadlineMs: options.deadlineMs,
            ...(options.shared ? { sharedDiscussion: () => true } : {}),
            conversations: {
              update: async (id: string, change: (stored: Conversation | null) => Conversation | null) => {
                const next = change(conversations.get(id) ?? null);
                if (next) conversations.set(id, next);
                return next;
              },
            },
            chatFor: (shortcutId: string) => {
              sessions.push(shortcutId);
              return {
                send: async (sender: SiriSender, input: SendChatInput) => {
                  inputs.push(input);
                  await script(sender, input);
                },
                respondConfirmation: (id: string, approved: boolean) => void confirmations.push({ id, approved }),
                cancel: () => void cancelled.push(shortcutId),
              };
            },
          },
        }),
  });
  await server.start(0);
  closers.push(() => server.stop());
  const port = server.port!;
  const pair = async (name: string) => {
    const { code } = server.startPairing();
    const reply = (await call(port, '/api/pair', { body: { code, name } })).json as { token: string; device: { id: string } };
    return { token: reply.token, id: reply.device.id };
  };
  const phone = await pair('iPhone');
  /** La page du téléphone crée la clé du raccourci ; elle n'est rendue qu'ici. */
  const createKey = async (token = phone.token): Promise<string> => {
    const reply = await call(port, '/api/raccourci', { token, body: { action: 'create' } });
    expect(reply.status).toBe(200);
    return reply.json.secret as string;
  };
  /** Le raccourci : une phrase dictée, une réponse à dire. */
  const siri = (key: string | undefined, texte: unknown) => call(port, '/api/siri', { token: key, body: { texte } });
  return { server, store, file, port, clock, conversations, pageTurns, sessions, inputs, confirmations, cancelled, notified, pair, phone, createKey, siri };
}

/** Rejoue un tour : la réponse s'écrit, puis la discussion (continuée si elle existe) est enregistrée. */
function answering(
  conversations: Map<string, Conversation>,
  text: string | ((input: SendChatInput) => string),
  during?: (send: (event: ChatEvent) => void, input: SendChatInput) => Promise<void> | void,
  /** Une réponse faite pour l'oral (la fin d'un plan). */
  whole = false,
): Script {
  return async (sender, input) => {
    const existing = input.conversationId ? conversations.get(input.conversationId) : undefined;
    const conversation = existing ?? newConversation();
    const user = createMessage('user', input.text);
    const send = (event: ChatEvent): void => sender.send('chat:event', event);
    send({ type: 'started', conversationId: conversation.id, message: user });
    await during?.(send, input);
    const said = typeof text === 'function' ? text(input) : text;
    if (said) send({ type: 'delta', text: said, ...(whole ? { whole: true as const } : {}) });
    const messages = [...(existing?.messages ?? []), user, ...(said ? [createMessage('assistant', said)] : [])];
    conversations.set(conversation.id, withMessages(conversation, messages));
    send({ type: 'done', conversationId: conversation.id, messages });
  };
}

async function until(check: () => Promise<boolean> | boolean, what: string): Promise<void> {
  for (let tries = 0; tries < 400; tries += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`jamais arrivé : ${what}`);
}

describe('la clé du raccourci', () => {
  it('sans le raccourci branché : ni route pour Siri, ni clé à créer', async () => {
    const made = await setup((conversations) => answering(conversations, 'Bonjour.'), { withSiri: false });
    expect((await call(made.port, '/api/siri', { token: made.phone.token, body: { texte: 'bonjour' } })).status).toBe(404);
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token })).status).toBe(404);
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'create' } })).status).toBe(404);
  });

  it('se crée depuis un téléphone relié, n’est rendue qu’une fois, et seule son empreinte est sur le PC', async () => {
    const made = await setup(() => () => undefined);
    // Sans téléphone relié : rien.
    expect((await call(made.port, '/api/raccourci')).status).toBe(401);
    expect((await call(made.port, '/api/raccourci', { body: { action: 'create' } })).status).toBe(401);
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token })).json).toEqual({
      key: null,
      path: '/api/siri',
      conversationId: null,
      pending: null,
    });
    expect(readFileSync(made.file, 'utf8')).not.toContain('shortcuts');

    const created = await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'create' } });
    const secret = created.json.secret as string;
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(created.json).toMatchObject({ ok: true, key: { createdAt: made.clock.now }, path: '/api/siri' });
    // Relue : la date, jamais la clé.
    const again = await call(made.port, '/api/raccourci', { token: made.phone.token });
    expect(again.json).toEqual({ key: { createdAt: made.clock.now }, path: '/api/siri', conversationId: null, pending: null });
    expect(again.raw).not.toContain(secret);
    const onDisk = readFileSync(made.file, 'utf8');
    expect(onDisk).not.toContain(secret);
    expect(onDisk).toContain(createHash('sha256').update(secret, 'utf8').digest('hex'));
    // Une demande que la page ne sait pas faire est refusée.
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'montre-la-cle' } })).status).toBe(400);
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token, method: 'DELETE' })).status).toBe(405);
  });

  it('n’ouvre que la route du raccourci : ni réglages, ni discussions, ni fichiers, ni listes', async () => {
    const made = await setup((conversations) => answering(conversations, 'Il est neuf heures.'));
    const key = await made.createKey();
    for (const path of ['/api/me', '/api/turn', '/api/conversation?id=abc', '/api/quotidien', '/api/settings', '/api/push', '/api/raccourci', '/api/fichier/abcdef']) {
      const reply = await call(made.port, path, { token: key });
      expect([path, reply.status]).toEqual([path, 401]);
    }
    for (const [path, body] of [
      ['/api/chat', { text: 'bonjour' }],
      ['/api/confirm', { requestId: 'c1', approved: true }],
      ['/api/cancel', {}],
      ['/api/settings', { path: 'voice.enabled', value: true }],
      ['/api/quotidien', { type: 'list-add', list: 'courses', text: 'lait' }],
      ['/api/raccourci', { action: 'create' }],
      ['/api/push', { action: 'test' }],
    ] as const) {
      const reply = await call(made.port, path, { token: key, body });
      expect([path, reply.status]).toEqual([path, 401]);
    }
    expect(made.pageTurns).toEqual([]);
    // Et le jeton du téléphone n'est pas une clé de raccourci.
    const wrong = await made.siri(made.phone.token, 'bonjour');
    expect(wrong.status).toBe(401);
    expect(wrong.json).toMatchObject({ dire: SIRI_BAD_KEY, continuer: 'non' });
    expect((await made.siri(undefined, 'bonjour')).status).toBe(401);
    expect((await made.siri('x'.repeat(43), 'bonjour')).status).toBe(401);
    expect(made.inputs).toEqual([]);
    // La vraie clé, elle, passe.
    expect((await made.siri(key, 'Quelle heure est-il ?')).json).toEqual({ dire: 'Il est neuf heures.', continuer: 'non' });
  });

  it('POST en JSON seulement, sur une adresse reconnue seulement', async () => {
    const made = await setup((conversations) => answering(conversations, 'Bonjour.'));
    const key = await made.createKey();
    expect((await call(made.port, '/api/siri', { token: key })).status).toBe(405);
    expect((await call(made.port, '/api/siri?texte=bonjour', { token: key })).status).toBe(405);
    const plain = await call(made.port, '/api/siri', { token: key, body: 'texte=bonjour', contentType: 'text/plain' });
    expect(plain.status).toBe(415);
    expect(plain.json.dire).toBe('Format attendu : JSON.');
    const form = await call(made.port, '/api/siri', { token: key, body: 'texte=bonjour', contentType: 'application/x-www-form-urlencoded' });
    expect(form.status).toBe(415);
    expect((await call(made.port, '/api/siri', { token: key, body: { texte: 'bonjour' }, host: 'jarvis.exemple.com' })).status).toBe(421);
    expect((await call(made.port, '/api/siri', { token: key, body: { texte: 'bonjour' }, host: '192.168.1.20:53130' })).status).toBe(421);
    const empty = await made.siri(key, '   ');
    expect([empty.status, empty.json.dire]).toEqual([400, SIRI_NOTHING_HEARD]);
    const missing = await call(made.port, '/api/siri', { token: key, body: { autre: 'bonjour' } });
    expect([missing.status, missing.json.dire]).toEqual([400, SIRI_NOTHING_HEARD]);
    const long = await made.siri(key, 'a'.repeat(4001));
    expect([long.status, long.json.dire]).toEqual([413, SIRI_TOO_LONG]);
    expect(made.inputs).toEqual([]);
    // Une adresse locale (essai sur le PC) est acceptée, comme pour la page.
    const local = await call(made.port, '/api/siri', { token: key, body: { text: 'bonjour' }, host: `127.0.0.1:${made.port}` });
    expect(local.json).toEqual({ dire: 'Bonjour.', continuer: 'non' });
  });

  it('remplacée, supprimée, ou téléphone retiré : l’ancienne clé ne marche plus', async () => {
    const made = await setup((conversations) => answering(conversations, 'Oui.'));
    const first = await made.createKey();
    expect((await made.siri(first, 'tu es là ?')).status).toBe(200);
    const second = await made.createKey();
    expect(second).not.toBe(first);
    expect((await made.siri(first, 'tu es là ?')).status).toBe(401);
    expect((await made.siri(second, 'tu es là ?')).status).toBe(200);
    // Une clé, une session de discussion : la nouvelle clé ne reprend pas celle de l'ancienne.
    expect(made.sessions).toHaveLength(2);
    expect(made.inputs.map((input) => input.conversationId)).toEqual([null, null]);

    // Un autre téléphone a sa propre clé et sa propre discussion.
    const other = await made.pair('iPad');
    const otherKey = await made.createKey(other.token);
    expect((await made.siri(otherKey, 'et toi ?')).status).toBe(200);
    expect(made.sessions).toHaveLength(3);
    expect((await made.siri(second, 'toujours là ?')).status).toBe(200);

    const removed = await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'remove' } });
    expect(removed.json).toMatchObject({ ok: true, key: null });
    expect((await made.siri(second, 'tu es là ?')).status).toBe(401);
    expect((await made.siri(otherKey, 'tu es là ?')).status).toBe(200);

    // Téléphone retiré depuis le PC : sa clé part avec lui.
    await made.store.removeDevice(other.id);
    made.server.forgetDevice(other.id);
    expect((await made.siri(otherKey, 'tu es là ?')).status).toBe(401);
    expect(readFileSync(made.file, 'utf8')).not.toContain('shortcuts');
  });
});

describe('une demande dictée', () => {
  it('réponse nettoyée pour l’oreille, dite d’un bloc, discussion enregistrée sous « Siri · »', async () => {
    const written = [
      '## Météo',
      '',
      'Il fait **12 °C** à Lyon, avec du `vent`.',
      '',
      '- pluie ce soir',
      '',
      '```js',
      'console.log(1)',
      '```',
      '',
      'Sources (recherche web du 24 décembre 2026) :',
      '- [1] Météo — exemple (exemple.fr), 24 décembre — https://exemple.fr/meteo',
    ].join('\n');
    const made = await setup((conversations) => answering(conversations, written));
    const key = await made.createKey();
    const reply = await made.siri(key, '  Quel temps   fait-il à Lyon ? ');
    expect(reply.status).toBe(200);
    expect(reply.type).toContain('application/json');
    expect(reply.json).toEqual({ dire: 'Météo\nIl fait 12 °C à Lyon, avec du vent.\npluie ce soir', continuer: 'non' });
    // La phrase arrive à la session du raccourci comme une phrase dite depuis le téléphone.
    expect(made.inputs).toEqual([{ conversationId: null, text: 'Quel temps fait-il à Lyon ?', source: 'voice', place: { kind: 'telephone', siri: true } }]);
    expect(made.pageTurns).toEqual([]);
    const [saved] = [...made.conversations.values()];
    expect(saved!.title.startsWith(SIRI_TITLE_PREFIX)).toBe(true);
    // La page du téléphone voit où relire cette discussion.
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token })).json).toMatchObject({ conversationId: saved!.id, pending: null });
  });

  it('Jarvis pose une question : « continuer » vaut oui, et la suite reste dans la même discussion', async () => {
    const made = await setup((conversations) =>
      answering(conversations, (input) => (/lait/.test(input.text) && !/courses/.test(input.text) ? 'Sur quelle liste ?' : 'C’est noté.')));
    const key = await made.createKey();
    expect((await made.siri(key, 'Ajoute du lait')).json).toEqual({ dire: 'Sur quelle liste ?', continuer: 'oui' });
    expect((await made.siri(key, 'Les courses')).json).toEqual({ dire: 'C’est noté.', continuer: 'non' });
    const [conversation] = [...made.conversations.values()];
    expect(made.inputs.map((input) => input.conversationId)).toEqual([null, conversation!.id]);
    expect(made.conversations.size).toBe(1);
    expect(made.sessions).toHaveLength(1);
    // Le titre n'est préfixé qu'une fois.
    expect(conversation!.title.split(SIRI_TITLE_PREFIX)).toHaveLength(2);

    // Dix minutes sans rien demander : une nouvelle discussion.
    made.clock.now += SIRI_SESSION_IDLE_MS + 1000;
    expect((await made.siri(key, 'Bonjour')).status).toBe(200);
    expect(made.inputs[2]!.conversationId).toBeNull();
    expect(made.conversations.size).toBe(2);
    expect(made.sessions).toHaveLength(1);
  });

  it('discussion commune (lot 5a) : la demande va dans celle en cours, sans titre « Siri · »', async () => {
    const made = await setup((conversations) => answering(conversations, 'Bonjour.'), { shared: true });
    const key = await made.createKey();
    await made.siri(key, 'Bonjour');
    await made.siri(key, 'Et demain ?');
    expect(made.inputs.map((input) => input.conversationId)).toEqual([null, null]);
    expect([...made.conversations.values()].some((conversation) => conversation.title.startsWith(SIRI_TITLE_PREFIX))).toBe(false);
  });

  it('une action à confirmer est refusée d’office, et Jarvis le dit', async () => {
    const made = await setup((conversations) =>
      answering(conversations, 'Tu as refusé : je n’ai rien supprimé.', (send) => {
        send({ type: 'confirm', requestId: 'carte-1', toolName: 'delete_file', details: 'Supprimer notes.txt' });
      }),
    );
    const key = await made.createKey();
    const reply = await made.siri(key, 'Supprime le fichier notes.txt');
    expect(reply.json).toEqual({ dire: SIRI_CONFIRMATION_REFUSAL, continuer: 'non' });
    expect(SIRI_CONFIRMATION_REFUSAL).toBe('Pour ça, il me faut ton accord : ouvre Jarvis sur le téléphone ou le PC.');
    // Refusée tout de suite, jamais acceptée.
    expect(made.confirmations).toEqual([{ id: 'carte-1', approved: false }]);
  });

  it('une étape qui demande un accord est refusée, et Siri dit la fin du plan', async () => {
    const said = 'Je me suis arrêté à l’étape 2. Fait : la musique. Pas fait : « supprime notes.txt ».';
    const made = await setup((conversations) =>
      answering(conversations, said, (send) => {
        send({ type: 'confirm', requestId: 'carte-1', toolName: 'delete_file', details: 'Supprimer notes.txt', step: true });
      }, true),
    );
    const key = await made.createKey();
    expect((await made.siri(key, 'Mets du jazz et supprime notes.txt')).json).toEqual({ dire: said, continuer: 'non' });
    expect(made.confirmations).toEqual([{ id: 'carte-1', approved: false }]);
  });

  it('une mission proposée n’est jamais lancée d’ici', async () => {
    const made = await setup((conversations) =>
      answering(conversations, '', (send) => {
        send({ type: 'mission_proposal', message: createMessage('assistant', 'Mission proposée.'), voiceHint: 'Mission proposée.' });
      }),
    );
    const key = await made.createKey();
    expect((await made.siri(key, 'Crée-moi un script qui range mes photos')).json).toEqual({ dire: SIRI_MISSION_PROPOSAL, continuer: 'non' });
    expect(made.confirmations).toEqual([]);
  });

  it('tour en échec : une phrase à dire, jamais une erreur brute', async () => {
    const made = await setup(() => () => {
      throw new Error('ECONNREFUSED 127.0.0.1');
    });
    const key = await made.createKey();
    const reply = await made.siri(key, 'Bonjour');
    expect(reply.status).toBe(200);
    expect(reply.json).toEqual({ dire: SIRI_FAILED, continuer: 'non' });
    // Une erreur dite par Jarvis (en français) est répétée telle quelle.
    const other = await setup((conversations) =>
      answering(conversations, '', (send) => {
        send({ type: 'error', message: 'Je n’arrive pas à joindre le modèle. Vérifie qu’Ollama est lancé.' });
      }),
    );
    const otherKey = await other.createKey();
    expect((await other.siri(otherKey, 'Bonjour')).json).toEqual({
      dire: 'Je n’arrive pas à joindre le modèle. Vérifie qu’Ollama est lancé.',
      continuer: 'non',
    });
  });

  it('réponse trop longue à venir : phrase d’attente, le tour continue, la page retrouve la réponse', async () => {
    let release: () => void = () => undefined;
    const made = await setup((conversations) =>
      answering(conversations, 'La Corsair est la plus sûre.', async (_send, input) => {
        if (/compare/i.test(input.text)) await new Promise<void>((resolve) => (release = resolve));
      }),
      { deadlineMs: 60 },
    );
    const key = await made.createKey();
    const late = await made.siri(key, 'Compare deux alimentations');
    expect(late.status).toBe(200);
    expect(late.json).toEqual({ dire: SIRI_STILL_WORKING, continuer: 'non', enCours: true });
    expect(SIRI_STILL_WORKING).toBe('Je travaille encore dessus, la réponse sera dans Jarvis sur ton téléphone.');
    const [conversation] = [...made.conversations.keys()];
    const running = await call(made.port, '/api/raccourci', { token: made.phone.token });
    expect(running.json).toMatchObject({ pending: 'running' });
    expect(made.notified).toEqual([]);

    // Une demande à la fois : la suivante est refusée avec une phrase, pas mise en file.
    const busy = await made.siri(key, 'Et sinon ?');
    expect([busy.status, busy.json]).toEqual([429, { dire: SIRI_BUSY, continuer: 'non' }]);
    expect(made.inputs).toHaveLength(1);

    // Le tour finit sur le PC : la page du téléphone le voit, et une notification part.
    release();
    await until(async () => (await call(made.port, '/api/raccourci', { token: made.phone.token })).json.pending === 'ready', 'la réponse prête');
    const ready = await call(made.port, '/api/raccourci', { token: made.phone.token });
    expect(ready.json).toMatchObject({ pending: 'ready' });
    const conversationId = ready.json.conversationId as string;
    expect(conversationId).toBeTruthy();
    expect(conversation === undefined || conversation === conversationId).toBe(true);
    expect(made.notified).toEqual([
      { deviceId: made.phone.id, notification: { title: 'Jarvis', body: SIRI_LATE_READY, tag: 'raccourci', ttlSeconds: 3600, url: '/#siri' } },
    ]);
    const read = await call(made.port, `/api/conversation?id=${conversationId}`, { token: made.phone.token });
    expect((read.json.messages as Array<{ role: string; content: string }>).map((message) => message.content)).toEqual([
      'Compare deux alimentations',
      'La Corsair est la plus sûre.',
    ]);
    // Lue : le bandeau s'efface. Et le raccourci répond de nouveau.
    expect((await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'seen' } })).json).toMatchObject({ pending: null });
    expect((await made.siri(key, 'Merci')).json).toEqual({ dire: 'La Corsair est la plus sûre.', continuer: 'non' });
    expect(made.inputs[1]!.conversationId).toBe(conversationId);
  });

  it('clé supprimée pendant qu’un tour travaille : le tour est arrêté', async () => {
    let release: () => void = () => undefined;
    const made = await setup((conversations) =>
      answering(conversations, 'Fini.', async () => {
        await new Promise<void>((resolve) => (release = resolve));
      }),
      { deadlineMs: 40 },
    );
    const key = await made.createKey();
    expect((await made.siri(key, 'Travaille longtemps')).json).toMatchObject({ enCours: true });
    await call(made.port, '/api/raccourci', { token: made.phone.token, body: { action: 'remove' } });
    expect(made.cancelled).toHaveLength(1);
    release();
    await new Promise((resolve) => setTimeout(resolve, 30));
    // Plus de clé : rien n'est annoncé au téléphone pour ce tour.
    expect(made.notified).toEqual([]);
  });

  it('un fichier fabriqué pendant la demande : son chemin n’est jamais dit, et il attend dans la discussion', async () => {
    const made = await setup((conversations) =>
      answering(conversations, `C’est fait. Image enregistrée : ${IMAGE}`), { withFiles: true });
    const key = await made.createKey();
    const reply = await made.siri(key, 'Génère une image de chat');
    expect(reply.json).toEqual({ dire: 'C’est fait. Image enregistrée : chat-001.png', continuer: 'non' });
    expect(reply.raw).not.toContain('liste');
    const [conversation] = [...made.conversations.values()];
    const read = await call(made.port, `/api/conversation?id=${conversation!.id}`, { token: made.phone.token });
    expect(read.raw).not.toContain('liste');
    const answer = (read.json.messages as Array<{ role: string; content: string; files?: Array<{ id: string; nom: string; genre: string; url: string }> }>)[1]!;
    expect(answer.content).toBe('C’est fait. Image enregistrée : chat-001.png');
    expect(answer.files).toHaveLength(1);
    expect(answer.files![0]).toMatchObject({ nom: 'chat-001.png', genre: 'image' });
    // Le fichier se lit avec le jeton du téléphone, jamais avec la clé du raccourci.
    expect((await call(made.port, answer.files![0]!.url, { token: made.phone.token })).status).toBe(200);
    expect((await call(made.port, answer.files![0]!.url, { token: key })).status).toBe(401);
  });
});

describe('les clés dans le fichier d’état du téléphone', () => {
  const fresh = async (name: string, content?: unknown) => {
    const file = join(base, `${name}.json`);
    if (content !== undefined) writeFileSync(file, JSON.stringify(content));
    const store = new PhoneStore(() => file);
    await store.load();
    return { file, store, reopen: async () => {
      const again = new PhoneStore(() => file);
      await again.load();
      return again;
    } };
  };

  it('un fichier d’avant se lit tel quel, et ne gagne rien tant qu’aucune clé n’existe', async () => {
    const hash = createHash('sha256').update('jeton-d-avant', 'utf8').digest('hex');
    const { store, file } = await fresh('etat-avant', { enabled: true, devices: [{ id: 'tel-1', name: 'iPhone', createdAt: 1, tokenHash: hash }] });
    expect(store.devices()).toEqual([{ id: 'tel-1', name: 'iPhone', createdAt: 1 }]);
    expect(store.shortcutOf('tel-1')).toBeNull();
    await store.setEnabled(true);
    expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')) as object)).toEqual(['enabled', 'devices']);
  });

  it('la clé survit à un redémarrage, une seule par téléphone, et ne vaut pas pour un jeton d’appareil', async () => {
    const { store, reopen } = await fresh('etat-cle');
    const { device, token } = await store.addDevice('iPhone', 10);
    expect(await store.createShortcut('inconnu', 20)).toBeNull();
    const first = await store.createShortcut(device.id, 20);
    const second = await store.createShortcut(device.id, 30);
    expect(store.shortcutOf(device.id)).toEqual({ id: second!.shortcut.id, deviceId: device.id, createdAt: 30 });
    const again = await reopen();
    expect(again.verifyShortcut(first!.token)).toBeNull();
    expect(again.verifyShortcut(second!.token)).toEqual({
      shortcut: { id: second!.shortcut.id, deviceId: device.id, createdAt: 30 },
      device: { id: device.id, name: 'iPhone', createdAt: 10 },
    });
    // Les deux sortes de clés ne se confondent jamais.
    expect(again.verify(second!.token)).toBeNull();
    expect(again.verifyShortcut(token)).toBeNull();
    expect(again.verifyShortcut('')).toBeNull();
    expect(again.verifyShortcut('x'.repeat(300))).toBeNull();
    expect(await again.removeShortcut(device.id)).toBe(true);
    expect(await again.removeShortcut(device.id)).toBe(false);
    expect(again.verifyShortcut(second!.token)).toBeNull();
  });

  it('une clé ne survit jamais à son téléphone', async () => {
    const hash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');
    // Fichier retouché à la main : une clé dont le téléphone n'existe plus est ignorée.
    const orphan = await fresh('etat-orpheline', {
      enabled: true,
      devices: [{ id: 'tel-1', name: 'iPhone', createdAt: 1, tokenHash: hash('a') }],
      shortcuts: [
        { id: 'r1', deviceId: 'tel-1', createdAt: 2, tokenHash: hash('cle-du-telephone-un') },
        { id: 'r2', deviceId: 'tel-parti', createdAt: 2, tokenHash: hash('cle-orpheline') },
        { id: 'r3', deviceId: 'tel-1', createdAt: 2, tokenHash: 'pas-une-empreinte' },
      ],
    });
    expect(orphan.store.verifyShortcut('cle-du-telephone-un')?.shortcut.id).toBe('r1');
    expect(orphan.store.verifyShortcut('cle-orpheline')).toBeNull();

    // Au-delà de dix téléphones, le plus ancien est retiré : sa clé part avec lui.
    const { store } = await fresh('etat-plafond');
    const oldest = await store.addDevice('Premier', 1);
    const key = await store.createShortcut(oldest.device.id, 2);
    expect(store.verifyShortcut(key!.token)).not.toBeNull();
    for (let index = 0; index < 10; index += 1) await store.addDevice(`Suivant ${index}`, 10 + index);
    expect(store.devices().some((device) => device.id === oldest.device.id)).toBe(false);
    expect(store.verifyShortcut(key!.token)).toBeNull();
    expect(store.shortcutOf(oldest.device.id)).toBeNull();
  });
});
