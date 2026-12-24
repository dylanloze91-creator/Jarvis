import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { createMessage, newConversation, withMessages, PHONE_SHARE_MAX_PER_TURN, type ChatMessage, type Conversation } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { FakeElement, runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PHONE_JS } from './page.js';
import { PhoneFileShare } from './partage.js';
import { PhoneServer, type PhoneSender } from './server.js';
import { PhoneStore } from './store.js';

/**
 * Priorité 4 : recevoir sur le téléphone ce que Jarvis fabrique. Vrai serveur du téléphone sur un
 * vrai port, faux fichiers dans des dossiers temporaires (une « liste fermée » d'essai), fausse
 * session de discussion qui rejoue ce qu'un tour enverrait. Jamais essayé sur un vrai iPhone.
 */
const base = mkdtempSync(join(tmpdir(), 'jarvis-phone-partage-'));
afterAll(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const IMAGES = join(base, 'liste', 'images');
const ATELIER = join(base, 'liste', 'atelier');
const CAPTURES = join(base, 'liste', 'captures');
const AILLEURS = join(base, 'ailleurs');
for (const folder of [join(IMAGES, 'perso', '2026-12-24'), join(ATELIER, 'boite-80'), CAPTURES, AILLEURS]) mkdirSync(folder, { recursive: true });

/** Un PNG d'un pixel : assez pour être un vrai fichier image. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const IMAGE = join(IMAGES, 'perso', '2026-12-24', 'chat-001.png');
const STL = join(ATELIER, 'boite-80', 'boite-v1.stl');
const CAPTURE = join(CAPTURES, 'capture-2026-12-24.png');
const SECRET = join(AILLEURS, 'secret.png');
writeFileSync(IMAGE, PNG);
writeFileSync(STL, 'solid boite\nendsolid boite\n');
writeFileSync(CAPTURE, PNG);
writeFileSync(SECRET, PNG);
writeFileSync(join(IMAGES, 'perso', 'page.html'), '<script>alert(1)</script>');
writeFileSync(join(IMAGES, 'perso', 'vide.png'), '');

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

function call(port: number, path: string, options: { token?: string; body?: unknown } = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: payload ? 'POST' : 'GET',
        headers: {
          Host: 'pc-essai.tail1a2b.ts.net',
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

type Script = (sender: PhoneSender, input: SendChatInput) => Promise<void> | void;

let closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

let stores = 0;
async function setup(script: Script, options: { withFiles?: boolean } = {}) {
  const clock = { now: Date.UTC(2026, 11, 24, 9, 0, 0) };
  const store = new PhoneStore(() => join(base, `phone-${(stores += 1)}.json`));
  await store.load();
  const conversations = new Map<string, Conversation>();
  const files = new PhoneFileShare({ roots: () => [IMAGES, ATELIER, CAPTURES], now: () => clock.now });
  const server = new PhoneServer({
    store,
    chat: { send: async (sender, input) => void (await script(sender, input)), respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async (id) => conversations.get(id) ?? null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    now: () => clock.now,
    ...(options.withFiles === false ? {} : { files }),
  });
  await server.start(0);
  closers.push(() => server.stop());
  const port = server.port!;
  const pair = async (name: string) => {
    const { code } = server.startPairing();
    const reply = JSON.parse((await call(port, '/api/pair', { body: { code, name } })).body.toString('utf8')) as { token: string; device: { id: string } };
    return { token: reply.token, id: reply.device.id };
  };
  const phone = await pair('iPhone');
  /** Envoie une demande et rend les lignes du flux, plus le texte brut reçu. */
  const ask = async (text: string, token = phone.token) => {
    const reply = await call(port, '/api/chat', { token, body: { text } });
    const raw = reply.body.toString('utf8');
    return { raw, lines: raw.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>) };
  };
  return { server, port, clock, files, conversations, pair, phone, ask };
}

/** Rejoue un tour : la réponse arrive par morceaux, puis la discussion est enregistrée. */
function turn(conversations: Map<string, Conversation> | null, parts: { tool?: string; chunks: string[] }): Script {
  return (sender, input) => {
    const conversation = newConversation();
    const user = createMessage('user', input.text);
    const send = (event: ChatEvent): void => sender.send('chat:event', event);
    send({ type: 'started', conversationId: conversation.id, message: user });
    const messages: ChatMessage[] = [user];
    if (parts.tool) {
      send({ type: 'tool_start', callId: 'c1', toolName: 'generer_image', summary: `Image rangée dans ${IMAGES}.` } as ChatEvent);
      send({ type: 'tool_result', callId: 'c1', toolName: 'generer_image', status: 'ok', content: parts.tool } as ChatEvent);
      messages.push(createMessage('tool', parts.tool, { toolName: 'generer_image' }));
    }
    for (const chunk of parts.chunks) send({ type: 'delta', text: chunk });
    const answer = createMessage('assistant', parts.chunks.join(''));
    messages.push(answer);
    conversations?.set(conversation.id, withMessages(conversation, messages));
    send({ type: 'done', conversationId: conversation.id, messages });
  };
}

function expectNoPcPath(text: string): void {
  expect(text).not.toContain(base);
  expect(text).not.toContain(base.replace(/\\/g, '\\\\'));
  expect(text).not.toContain(base.replace(/\\/g, '/'));
  expect(text.toLowerCase()).not.toContain('jarvis-phone-partage-');
}

describe('liste fermée de dossiers et de types', () => {
  const share = () => new PhoneFileShare({ roots: () => [IMAGES, ATELIER, CAPTURES] });

  it('offre un fichier des dossiers de la liste, sous un identifiant opaque, sans jamais son chemin', () => {
    const files = share();
    const offered = files.offer('tel-1', 'tour-1', IMAGE)!;
    expect(offered).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), nom: 'chat-001.png', genre: 'image', taille: PNG.length });
    expectNoPcPath(JSON.stringify(offered));
    expect(files.offer('tel-1', 'tour-1', STL)).toMatchObject({ nom: 'boite-v1.stl', genre: 'fichier' });
    // Le même fichier redemandé garde son lien ; un autre téléphone a le sien.
    expect(files.offer('tel-1', 'tour-2', IMAGE)!.id).toBe(offered.id);
    expect(files.offer('tel-2', 'tour-9', IMAGE)!.id).not.toBe(offered.id);
  });

  it('refuse tout le reste : hors liste, remontée de dossier, type interdit, dossier, fichier vide ou absent', () => {
    const files = share();
    for (const path of [
      SECRET,
      join(IMAGES, '..', '..', 'ailleurs', 'secret.png'),
      join(IMAGES, 'perso', 'page.html'),
      join(IMAGES, 'perso', 'vide.png'),
      join(IMAGES, 'perso', 'absent.png'),
      join(IMAGES, 'perso'),
      IMAGES,
      'C:\\Windows\\System32\\drivers\\etc\\hosts',
      '/etc/passwd',
      'chat-001.png',
      '',
      `${IMAGE}\0.png`,
    ]) {
      expect(files.offer('tel-1', 'tour-1', path), path).toBeNull();
    }
  });

  it('un lien qui sort du dossier n’est pas suivi', () => {
    const link = join(IMAGES, 'perso', 'lien.png');
    try {
      symlinkSync(SECRET, link);
    } catch {
      return; // Windows sans le droit de créer des liens : rien à essayer ici.
    }
    expect(share().offer('tel-1', 'tour-1', link)).toBeNull();
  });

  it('un fichier trop gros n’est pas offert ; un dossier trop vague n’entre pas dans la liste', () => {
    const small = new PhoneFileShare({ roots: () => [IMAGES], maxBytes: 10 });
    expect(small.offer('tel-1', 'tour-1', IMAGE)).toBeNull();
    const vague = new PhoneFileShare({ roots: () => ['C:\\', '/', 'C:\\Users', '/home', 'images', ''] });
    expect(vague.roots()).toEqual([]);
    expect(vague.offer('tel-1', 'tour-1', IMAGE)).toBeNull();
  });

  it('un tour ne joint pas plus de fichiers que le plafond', () => {
    const folder = join(IMAGES, 'perso', 'serie');
    mkdirSync(folder, { recursive: true });
    const files = share();
    const offered = Array.from({ length: PHONE_SHARE_MAX_PER_TURN + 3 }, (_, index) => {
      const path = join(folder, `image-${index}.png`);
      writeFileSync(path, PNG);
      return files.offer('tel-1', 'tour-1', path);
    });
    expect(offered.filter(Boolean)).toHaveLength(PHONE_SHARE_MAX_PER_TURN);
    // Le tour suivant peut de nouveau en joindre.
    expect(files.offer('tel-1', 'tour-2', join(folder, `image-${PHONE_SHARE_MAX_PER_TURN + 1}.png`))).not.toBeNull();
  });

  it('lecture : pour ce téléphone seulement, tant que le lien vit, et le fichier est revérifié', async () => {
    const clock = { now: 1_000_000 };
    const files = new PhoneFileShare({ roots: () => [IMAGES], now: () => clock.now, ttlMs: 60_000 });
    const moving = join(IMAGES, 'perso', 'bouge.png');
    writeFileSync(moving, PNG);
    const offered = files.offer('tel-1', 'tour-1', moving)!;
    const opened = await files.open('tel-1', offered.id);
    expect(opened).toMatchObject({ mime: 'image/png', nom: 'bouge.png' });
    expect(Buffer.from(opened!.data).equals(PNG)).toBe(true);
    expect(await files.open('tel-2', offered.id)).toBeNull();
    expect(await files.open('tel-1', 'f'.repeat(32))).toBeNull();
    expect(await files.open('tel-1', moving)).toBeNull();
    // Le fichier disparaît du PC : le lien ne rend plus rien.
    rmSync(moving);
    expect(await files.open('tel-1', offered.id)).toBeNull();
    writeFileSync(moving, PNG);
    expect(await files.open('tel-1', offered.id)).not.toBeNull();
    clock.now += 60_001;
    expect(await files.open('tel-1', offered.id)).toBeNull();
    expect(files.known('tel-1', moving)).toBeNull();
  });

  it('appareil retiré : ses liens tombent', async () => {
    const files = share();
    const offered = files.offer('tel-1', 'tour-1', IMAGE)!;
    files.forgetDevice('tel-1');
    expect(await files.open('tel-1', offered.id)).toBeNull();
  });
});

describe('un tour demandé par le téléphone', () => {
  it('l’image générée part comme un fichier joint ; aucun chemin du PC ne part, même coupé en morceaux', async () => {
    const tool = `Image générée (1024×1024, projet perso) :\n- ${IMAGE} — graine 42\nDurée : 61 s.`;
    const reply = `Voilà ton image : ${IMAGE}, elle est dans ${join(IMAGES, 'perso', '2026-12-24')}.`;
    // La réponse arrive par morceaux de 7 caractères : le chemin est coupé une dizaine de fois.
    const chunks = reply.match(/[\s\S]{1,7}/g)!;
    const { ask, port, phone, pair, conversations } = await setup((sender, input) => turn(conversations, { tool, chunks })(sender, input));
    const { raw, lines } = await ask('Génère-moi une image de chat');
    expectNoPcPath(raw);

    const joined = lines.filter((line) => line.type === 'fichier');
    expect(joined).toHaveLength(1);
    expect(joined[0]).toEqual({ type: 'fichier', id: expect.stringMatching(/^[0-9a-f]{32}$/), nom: 'chat-001.png', genre: 'image', taille: PNG.length, url: `/api/fichier/${String(joined[0]!.id)}` });
    const text = lines.filter((line) => line.type === 'delta').map((line) => line.text).join('');
    expect(text).toBe('Voilà ton image : chat-001.png, elle est dans le dossier « 2026-12-24 » du PC.');
    const result = lines.find((line) => line.type === 'tool_result')!;
    expect(result.content).toBe('Image générée (1024×1024, projet perso) :\n- chat-001.png — graine 42\nDurée : 61 s.');
    expect(lines.find((line) => line.type === 'tool_start')!.summary).toBe('Image rangée dans le dossier « images » du PC.');
    // Le fichier est annoncé avant la fin du tour.
    expect(lines.findIndex((line) => line.type === 'fichier')).toBeLessThan(lines.findIndex((line) => line.type === 'done'));

    // Le téléphone lit l'image avec son jeton.
    const url = String(joined[0]!.url);
    const file = await call(port, url, { token: phone.token });
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('image/png');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(String(file.headers['content-disposition'])).toContain("filename*=UTF-8''chat-001.png");
    expect(file.body.equals(PNG)).toBe(true);
    // Pas sans jeton, pas avec le jeton d'un autre téléphone, et pas en devinant.
    expect((await call(port, url)).status).toBe(401);
    const other = await pair('iPad');
    expect((await call(port, url, { token: other.token })).status).toBe(404);
    expect((await call(port, `/api/fichier/${'0'.repeat(32)}`, { token: phone.token })).status).toBe(404);
  });

  it('un chemin n’est jamais accepté du téléphone', async () => {
    const { port, phone } = await setup(() => undefined);
    for (const attempt of [encodeURIComponent(IMAGE), encodeURIComponent(SECRET), '..%2F..%2Fsecret.png', 'chat-001.png', `${'a'.repeat(32)}/../x`]) {
      const reply = await call(port, `/api/fichier/${attempt}`, { token: phone.token });
      expect(reply.status, attempt).toBe(404);
      expect(reply.body.toString('utf8')).toBe(JSON.stringify({ error: 'Fichier expiré : à revoir sur le PC.' }));
    }
    // La demande de discussion n'a aucun champ pour un chemin : il reste du texte, jamais un fichier ouvert.
    const sent = await call(port, '/api/chat', { token: phone.token, body: { text: 'bonjour', path: SECRET, file: SECRET } });
    expect(sent.status).toBe(200);
  });

  it('capture d’écran et fichier de pièce : joints aussi ; un fichier hors liste ou interdit ne l’est pas', async () => {
    const reply = `Capture enregistrée : ${CAPTURE}\nPièce : ${STL}\nAutre : ${SECRET}\nPage : ${join(IMAGES, 'perso', 'page.html')}`;
    const { ask } = await setup(turn(null, { chunks: [reply] }));
    const { lines } = await ask('Prends une capture');
    expect(lines.filter((line) => line.type === 'fichier').map((line) => [line.nom, line.genre])).toEqual([
      ['capture-2026-12-24.png', 'image'],
      ['boite-v1.stl', 'fichier'],
    ]);
    const text = lines.filter((line) => line.type === 'delta').map((line) => line.text).join('');
    // Hors de la liste fermée, le texte n'est pas touché (et rien n'est joint) ; dans la liste, le nom seul.
    expect(text).toBe(`Capture enregistrée : capture-2026-12-24.png\nPièce : boite-v1.stl\nAutre : ${SECRET}\nPage : page.html`);
  });

  it('une réponse non diffusée (arrivée d’un bloc à la fin) joint quand même ses fichiers', async () => {
    const { ask } = await setup((sender, input) => {
      const conversation = newConversation();
      const user = createMessage('user', input.text);
      sender.send('chat:event', { type: 'started', conversationId: conversation.id, message: user });
      sender.send('chat:event', { type: 'done', conversationId: conversation.id, messages: [user, createMessage('assistant', `Image : ${IMAGE}`)] });
    });
    const { raw, lines } = await ask('/image un chat');
    expectNoPcPath(raw);
    expect(lines.map((line) => line.type)).toEqual(['started', 'fichier', 'done']);
    const done = lines.at(-1) as { messages: { role: string; content: string }[] };
    expect(done.messages.at(-1)!.content).toBe('Image : chat-001.png');
  });

  it('relecture de la discussion : le fichier revient tant que le lien vit, puis « à revoir sur le PC », jamais un chemin', async () => {
    const tool = `Image générée :\n- ${IMAGE} — graine 42`;
    const { ask, port, phone, clock, conversations } = await setup((sender, input) => turn(conversations, { tool, chunks: ['Voilà ', 'ton image.'] })(sender, input));
    const { lines } = await ask('Génère une image');
    const id = String(lines.find((line) => line.type === 'fichier')!.id);
    const conversationId = String(lines.find((line) => line.type === 'started')!.conversationId);

    // La réponse ne cite pas le fichier : il reste rattaché à elle.
    const first = await call(port, `/api/conversation?id=${conversationId}`, { token: phone.token });
    expectNoPcPath(first.body.toString('utf8'));
    const messages = (JSON.parse(first.body.toString('utf8')) as { messages: { role: string; content: string; files?: { id: string; url: string }[] }[] }).messages;
    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(messages[1]!.files).toEqual([{ type: 'fichier', id, nom: 'chat-001.png', genre: 'image', taille: PNG.length, url: `/api/fichier/${id}` }]);
    expect((await call(port, `/api/fichier/${id}`, { token: phone.token })).status).toBe(200);

    // Un jour plus tard, le lien a expiré.
    clock.now += 24 * 3600_000 + 1;
    expect((await call(port, `/api/fichier/${id}`, { token: phone.token })).status).toBe(404);
    const later = JSON.parse((await call(port, `/api/conversation?id=${conversationId}`, { token: phone.token })).body.toString('utf8')) as { messages: { files?: unknown[] }[] };
    expect(later.messages[1]!.files).toBeUndefined();
  });

  it('relecture d’une réponse qui citait le chemin : nom du fichier et « à revoir sur le PC » une fois le lien tombé', async () => {
    const { ask, port, phone, clock, conversations } = await setup((sender, input) => turn(conversations, { chunks: [`Image : ${IMAGE}`] })(sender, input));
    const { lines } = await ask('Génère une image');
    const conversationId = String(lines.find((line) => line.type === 'started')!.conversationId);
    const read = async () => {
      const reply = await call(port, `/api/conversation?id=${conversationId}`, { token: phone.token });
      expectNoPcPath(reply.body.toString('utf8'));
      return (JSON.parse(reply.body.toString('utf8')) as { messages: { content: string; files?: unknown[] }[] }).messages[1]!;
    };
    expect(await read()).toMatchObject({ content: 'Image : chat-001.png', files: [{ nom: 'chat-001.png' }] });
    clock.now += 24 * 3600_000 + 1;
    expect(await read()).toEqual({ role: 'assistant', content: 'Image : chat-001.png (à revoir sur le PC)' });
  });

  it('un autre téléphone qui relit la même discussion ne reçoit pas le fichier', async () => {
    const { ask, port, pair, conversations } = await setup((sender, input) => turn(conversations, { chunks: [`Image : ${IMAGE}`] })(sender, input));
    const { lines } = await ask('Génère une image');
    const conversationId = String(lines.find((line) => line.type === 'started')!.conversationId);
    const other = await pair('iPad');
    const reply = await call(port, `/api/conversation?id=${conversationId}`, { token: other.token });
    expectNoPcPath(reply.body.toString('utf8'));
    expect((JSON.parse(reply.body.toString('utf8')) as { messages: { content: string; files?: unknown[] }[] }).messages[1]).toEqual({
      role: 'assistant',
      content: 'Image : chat-001.png (à revoir sur le PC)',
    });
  });

  it('téléphone parti avant la fin : le tour continue, et le fichier l’attend à son retour', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let finished: () => void = () => undefined;
    const end = new Promise<void>((resolve) => (finished = resolve));
    const { port, phone, conversations } = await setup(async (sender, input) => {
      const conversation = newConversation();
      const user = createMessage('user', input.text);
      sender.send('chat:event', { type: 'started', conversationId: conversation.id, message: user });
      await gate;
      const answer = createMessage('assistant', `Image : ${IMAGE}`);
      sender.send('chat:event', { type: 'delta', text: answer.content });
      conversations.set(conversation.id, withMessages(conversation, [user, answer]));
      sender.send('chat:event', { type: 'done', conversationId: conversation.id, messages: [user, answer] });
      finished();
    });
    // Le téléphone envoie sa demande puis coupe (écran verrouillé).
    await new Promise<void>((resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port, path: '/api/chat', method: 'POST', headers: { Host: 'pc-essai.tail1a2b.ts.net', 'Content-Type': 'application/json', Authorization: `Bearer ${phone.token}` } },
        (res) => {
          res.once('data', () => {
            req.destroy();
            resolve();
          });
        },
      );
      req.on('error', (error) => ((error as NodeJS.ErrnoException).code === 'ECONNRESET' ? resolve() : reject(error)));
      req.end(JSON.stringify({ text: 'Génère une image' }));
    });
    release();
    await end;
    const state = JSON.parse((await call(port, '/api/turn', { token: phone.token })).body.toString('utf8')) as { turn: { reply: string; conversationId: string; active: boolean } };
    expect(state.turn.active).toBe(false);
    expect(state.turn.reply).toBe('Image : chat-001.png');
    const reply = JSON.parse((await call(port, `/api/conversation?id=${state.turn.conversationId}`, { token: phone.token })).body.toString('utf8')) as {
      messages: { files?: { url: string }[] }[];
    };
    const url = reply.messages[1]!.files![0]!.url;
    expect((await call(port, url, { token: phone.token })).body.equals(PNG)).toBe(true);
  });

  it('sans le partage branché, rien ne change : textes tels quels, pas de route', async () => {
    const { ask, port, phone } = await setup(turn(null, { chunks: [`Image : ${IMAGE}`] }), { withFiles: false });
    const { lines } = await ask('Génère une image');
    expect(lines.map((line) => line.type)).toEqual(['started', 'delta', 'done']);
    expect(lines[1]!.text).toBe(`Image : ${IMAGE}`);
    expect((await call(port, `/api/fichier/${'a'.repeat(32)}`, { token: phone.token })).status).toBe(404);
  });
});

describe('la page du téléphone montre le fichier et le laisse enregistrer', () => {
  /** Tous les éléments sous un autre, lui compris. */
  const under = (element: FakeElement): FakeElement[] => [element, ...element.all()];
  const shared: unknown[] = [];
  const pageFor = async (script: Script, navigator: Record<string, unknown> = {}) => {
    const made = await setup(script);
    const page = runPhonePage({ port: made.port, token: made.phone.token, navigator });
    // La page finit de s'ouvrir (discussion relue, tour en cours demandé au PC) avant qu'on lui parle :
    // sinon sa question « où en est la demande ? » croiserait la demande de l'essai.
    await waitFor(() => page.requests.includes('GET /api/turn'), 'la page ouverte');
    await new Promise((resolve) => setTimeout(resolve, 60));
    const say = (text: string): void => {
      page.byId('input').value = text;
      page.byId('composer').dispatch('submit');
    };
    return { ...made, page, say };
  };

  it('image dans la discussion, bouton « Enregistrer » : la feuille de partage reçoit le fichier', async () => {
    shared.length = 0;
    const tool = `Image générée :\n- ${IMAGE} — graine 42`;
    const conversations = new Map<string, Conversation>();
    const { page, say } = await pageFor((sender, input) => turn(conversations, { tool, chunks: ['Voilà ton image.'] })(sender, input), {
      canShare: (data: { files?: unknown[] }) => Array.isArray(data.files) && data.files.length === 1,
      share: (data: { files: unknown[] }) => {
        shared.push(...data.files);
        return Promise.resolve();
      },
    });
    say('Génère une image de chat');
    const list = page.byId('messages');
    await waitFor(() => under(list).some((element) => element.tagName === 'img'), 'l’image affichée');
    const img = under(list).find((element) => element.tagName === 'img')!;
    expect(img.src.startsWith('blob:')).toBe(true);
    expect(img.alt).toBe('chat-001.png');
    const card = list.children.find((element) => element.className === 'card shared')!;
    expect(card.textContent).toContain('chat-001.png · 1 Ko');
    const button = under(card).find((element) => element.tagName === 'button')!;
    await waitFor(() => button.textContent === 'Enregistrer' && !button.disabled, 'le bouton prêt');
    button.dispatch('click');
    expect(shared).toHaveLength(1);
    const file = shared[0] as File;
    expect(file.name).toBe('chat-001.png');
    expect(file.type).toBe('image/png');
    expect(Buffer.from(await file.arrayBuffer()).equals(PNG)).toBe(true);
    // Nulle part dans la page : le chemin du PC.
    expectNoPcPath(list.textContent);
  });

  it('téléphone qui ne sait pas partager un fichier : téléchargement par un lien', async () => {
    const conversations = new Map<string, Conversation>();
    const { page, say } = await pageFor((sender, input) => turn(conversations, { chunks: [`Pièce prête : ${STL}`] })(sender, input));
    say('Fais-moi une boîte');
    const list = page.byId('messages');
    await waitFor(() => under(list).some((element) => element.tagName === 'button' && element.textContent === 'Enregistrer' && !element.disabled), 'le fichier prêt');
    const card = list.children.find((element) => element.className === 'card shared')!;
    expect(card.textContent).toContain('boite-v1.stl');
    expect(under(card).some((element) => element.tagName === 'img')).toBe(false);
    const downloads: FakeElement[] = [];
    const original = FakeElement.prototype.click;
    FakeElement.prototype.click = function click(this: FakeElement) {
      downloads.push(this);
      original.call(this);
    };
    try {
      under(card).find((element) => element.tagName === 'button')!.dispatch('click');
    } finally {
      FakeElement.prototype.click = original;
    }
    expect(downloads).toHaveLength(1);
    expect(downloads[0]!.tagName).toBe('a');
    expect(downloads[0]!.download).toBe('boite-v1.stl');
    expect(downloads[0]!.href.startsWith('blob:')).toBe(true);
    // La bulle de la réponse dit le nom, pas le dossier.
    expect(list.textContent).toContain('Pièce prête : boite-v1.stl');
    expectNoPcPath(list.textContent);
  });

  it('relecture : l’image revient sous la réponse ; lien expiré : « à revoir sur le PC »', async () => {
    const conversations = new Map<string, Conversation>();
    const made = await setup((sender, input) => turn(conversations, { chunks: [`Image : ${IMAGE}`] })(sender, input));
    const { lines } = await made.ask('Génère une image');
    const conversationId = String(lines.find((line) => line.type === 'started')!.conversationId);
    made.conversations.set(conversationId, conversations.get(conversationId)!);

    // Le téléphone rouvre la page : la discussion est relue sur le PC, l'image revient.
    const reopened = runPhonePage({ port: made.port, token: made.phone.token, stored: { 'jarvis.phone.conversation': conversationId } });
    const list = reopened.byId('messages');
    await waitFor(() => under(list).some((element) => element.tagName === 'img'), 'l’image relue');
    expect(list.children.map((element) => element.className)).toEqual(['msg user', 'msg assistant', 'card shared']);
    expect(list.children[1]!.textContent).toBe('Image : chat-001.png');
    expectNoPcPath(list.textContent);

    // Le lendemain : le lien a expiré, la page le dit sans jamais montrer un chemin.
    made.clock.now += 24 * 3600_000 + 1;
    const later = runPhonePage({ port: made.port, token: made.phone.token, stored: { 'jarvis.phone.conversation': conversationId } });
    const laterList = later.byId('messages');
    await waitFor(() => laterList.children.length >= 2, 'la discussion relue');
    expect(laterList.children.map((element) => element.className)).toEqual(['msg user', 'msg assistant']);
    expect(laterList.children[1]!.textContent).toBe('Image : chat-001.png (à revoir sur le PC)');
    expectNoPcPath(laterList.textContent);
  });

  it('lien tombé entre la relecture et l’affichage : la page dit où revoir le fichier', async () => {
    const conversations = new Map<string, Conversation>();
    const made = await setup((sender, input) => turn(conversations, { chunks: [`Image : ${IMAGE}`] })(sender, input));
    const { lines } = await made.ask('Génère une image');
    const conversationId = String(lines.find((line) => line.type === 'started')!.conversationId);
    made.conversations.set(conversationId, conversations.get(conversationId)!);
    // L'appareil est oublié du partage juste après la relecture (Jarvis relancé, par exemple).
    const open = made.files.open.bind(made.files);
    made.files.open = async () => null;
    const page = runPhonePage({ port: made.port, token: made.phone.token, stored: { 'jarvis.phone.conversation': conversationId } });
    const list = page.byId('messages');
    await waitFor(() => list.textContent.includes('le lien a expiré'), 'le lien expiré dit');
    made.files.open = open;
    expect(list.textContent).toContain('chat-001.png : à revoir sur le PC (le lien a expiré).');
    expect(under(list).some((element) => element.tagName === 'img')).toBe(false);
    expect(under(list).some((element) => element.tagName === 'button')).toBe(false);
    expectNoPcPath(list.textContent);
  });

  it('le script de la page reste sans HTML injecté', () => {
    expect(PHONE_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
    expect(PHONE_JS).toContain("case 'fichier':");
    expect(PHONE_JS).toContain('à revoir sur le PC');
  });
});

/** « Envoie devis.pdf sur mon téléphone » (outils manquants, lot 3a) : un fichier choisi par l'utilisateur, hors des dossiers de la liste. */
describe('fichier envoyé depuis le PC', () => {
  const under = (element: FakeElement): FakeElement[] => [element, ...element.all()];
  const DEVIS = join(AILLEURS, 'devis.pdf');
  writeFileSync(DEVIS, '%PDF-1.4 essai');

  it('offert à ce téléphone seulement, sans son chemin ; un tour du téléphone ne peut pas s’en servir', async () => {
    const files = new PhoneFileShare({ roots: () => [IMAGES] });
    expect(files.offer('tel-1', 'tour-1', DEVIS)).toBeNull();
    const sent = files.send('tel-1', DEVIS)!;
    expect(sent).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), nom: 'devis.pdf', genre: 'fichier', taille: 14, quand: expect.any(Number) });
    expect(files.sentTo('tel-1')).toEqual([sent]);
    expect(files.sentTo('tel-2')).toEqual([]);
    expect(await files.open('tel-2', sent.id)).toBeNull();
    expect(await files.open('tel-1', sent.id)).toMatchObject({ mime: 'application/pdf', nom: 'devis.pdf' });
    // Le chemin d'un fichier envoyé, vu dans un texte du téléphone, ne le joint toujours pas.
    expect(files.offer('tel-1', 'tour-1', DEVIS)).toBeNull();
    expect(files.known('tel-1', DEVIS)).toBeNull();
    // Renvoyé : un seul lien, le nouveau.
    const again = files.send('tel-1', DEVIS)!;
    expect(files.sentTo('tel-1').map((file) => file.id)).toEqual([again.id]);
    files.forgetDevice('tel-1');
    expect(files.sentTo('tel-1')).toEqual([]);
  });

  it('jamais une page web, un programme, une archive ; et le lien tombe au bout d’un jour', async () => {
    const clock = { now: 1_000 };
    const files = new PhoneFileShare({ roots: () => [], now: () => clock.now });
    for (const name of ['page.html', 'dessin.svg', 'a.exe', 'tout.zip', 'a.js', 'sans-extension']) {
      writeFileSync(join(AILLEURS, name), 'x');
      expect(files.send('tel-1', join(AILLEURS, name)), name).toBeNull();
    }
    expect(files.send('tel-1', AILLEURS)).toBeNull();
    expect(files.send('tel-1', 'devis.pdf')).toBeNull();
    const sent = files.send('tel-1', DEVIS)!;
    clock.now += 24 * 3600_000 + 1;
    expect(files.sentTo('tel-1')).toEqual([]);
    expect(await files.open('tel-1', sent.id)).toBeNull();
  });

  it('sur le téléphone : une carte à l’ouverture, chargée seulement au toucher', async () => {
    const { port, phone, files, pair } = await setup(() => undefined);
    const other = await pair('iPad');
    expect(JSON.parse((await call(port, '/api/envois', { token: phone.token })).body.toString('utf8'))).toEqual({ files: [] });
    expect((await call(port, '/api/envois')).status).toBe(401);
    files.send(phone.id, DEVIS);
    const reply = await call(port, '/api/envois', { token: phone.token });
    expectNoPcPath(reply.body.toString('utf8'));
    const [file] = (JSON.parse(reply.body.toString('utf8')) as { files: { id: string; url: string; nom: string; quand: number }[] }).files;
    expect(file).toMatchObject({ nom: 'devis.pdf', url: `/api/fichier/${file!.id}`, quand: expect.any(Number) });
    expect((await call(port, file!.url, { token: phone.token })).headers['content-type']).toBe('application/pdf');
    expect((await call(port, file!.url, { token: other.token })).status).toBe(404);

    const page = runPhonePage({ port, token: phone.token, hash: '#fichiers' });
    const list = page.byId('messages');
    await waitFor(() => list.children.some((element) => element.className === 'card shared'), 'la carte du fichier');
    const card = list.children.find((element) => element.className === 'card shared')!;
    expect(card.textContent).toContain('Fichier envoyé depuis ton PC');
    expect(card.textContent).toContain('devis.pdf');
    const button = under(card).find((element) => element.tagName === 'button')!;
    expect(button.textContent).toContain('Préparer le fichier');
    expect(page.requests.some((request) => request.includes('/api/fichier/'))).toBe(false);
    button.dispatch('click');
    await waitFor(() => button.textContent === 'Enregistrer' && !button.disabled, 'le fichier prêt');
    expectNoPcPath(list.textContent);
  });

  it('touché trop tard : la page le dit au lieu d’une carte vide', async () => {
    const { port, phone } = await setup(() => undefined);
    const page = runPhonePage({ port, token: phone.token, hash: '#fichiers' });
    await waitFor(() => page.byId('status').textContent.includes('plus disponible'), 'la phrase');
    expect(page.byId('messages').children.some((element) => element.className === 'card shared')).toBe(false);
  });
});
