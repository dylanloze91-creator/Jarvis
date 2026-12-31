import { PHONE_HTML, PHONE_JS } from './page.js';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  applyPhoneSettingChange,
  applySecretEdit,
  createMessage,
  maskSecrets,
  newConversation,
  parseSettings,
  phoneSettingsView,
  withMessages,
  encodeWav,
  type Conversation,
  type PhoneSettingsView,
  type Settings,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import { PhoneServer, allowedPhoneHost, type PhoneChat, type PhoneSender, type PhoneSettingsBridge } from './server.js';
import { PhoneService } from './service.js';
import { PhoneStore } from './store.js';
import { readTailscale } from './tailscale.js';

/**
 * 5.0.63 — serveur du téléphone, sur un vrai port local : page, jumelage, jeton, flux de la
 * discussion, confirmations, historique, retrait d'un appareil, interrupteur.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

interface Reply {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

function call(
  port: number,
  path: string,
  options: { method?: string; token?: string; body?: unknown; host?: string; type?: string } = {},
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? (payload ? 'POST' : 'GET'),
        headers: {
          Host: options.host ?? 'pc-de-dylan.tail1a2b.ts.net',
          ...(payload ? { 'Content-Type': options.type ?? 'application/json' } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

class FakeChat implements PhoneChat {
  inputs: SendChatInput[] = [];
  confirmations: Array<[string, boolean]> = [];
  cancelled = 0;
  destroyedSeen = false;
  constructor(private readonly script: (sender: PhoneSender, input: SendChatInput) => Promise<void> | void) {}
  async send(sender: PhoneSender, input: SendChatInput): Promise<void> {
    this.inputs.push(input);
    sender.once('destroyed', () => {
      this.destroyedSeen = true;
    });
    await this.script(sender, input);
  }
  respondConfirmation(requestId: string, approved: boolean): void {
    this.confirmations.push([requestId, approved]);
  }
  cancel(): void {
    this.cancelled += 1;
  }
}

const saved: Conversation = withMessages(newConversation(), [
  createMessage('user', 'Quelle météo demain ?'),
  createMessage('assistant', 'Soleil, 22 degrés.'),
  createMessage('tool', 'résultat brut', { toolName: 'web_search' }),
]);

let servers: PhoneServer[] = [];
afterEach(async () => {
  await Promise.all(servers.map((server) => server.stop()));
  servers = [];
});

async function setup(script: (sender: PhoneSender, input: SendChatInput) => Promise<void> | void = () => undefined, plus: { nuee?: () => boolean } = {}) {
  const store = new PhoneStore(() => join(dir, `phone-${Math.random().toString(36).slice(2)}.json`));
  await store.load();
  const chat = new FakeChat(script);
  const paired: string[] = [];
  const server = new PhoneServer({
    store,
    chat,
    validateTeam: async () => ({ ok: true }),
    conversation: async (id) => (id === saved.id ? saved : null),
    icon: async () => Buffer.from([0x89, 0x50, 0x4e, 0x47]),
    version: () => '5.0.63',
    phoneVoice: async () => 'device',
    onPaired: (device) => paired.push(device.name),
    ...plus,
  });
  await server.start(0);
  servers.push(server);
  const port = server.port!;
  const pairPhone = async (): Promise<string> => {
    const { code } = server.startPairing();
    const reply = await call(port, '/api/pair', { body: { code, name: 'iPhone' } });
    expect(reply.status).toBe(200);
    return (JSON.parse(reply.body) as { token: string }).token;
  };
  return { store, chat, server, port, paired, pairPhone };
}

describe('l’aspect Nuée du téléphone (18b)', () => {
  it('éteint, la page est celle d’avant au caractère près, et ses fichiers à lui n’existent pas', async () => {
    const { port } = await setup();
    expect((await call(port, '/')).body).toBe(PHONE_HTML);
    expect((await call(port, '/nuee.css')).status).toBe(404);
    expect((await call(port, '/nuee.js')).status).toBe(404);
  });

  it('allumé, seulement une feuille de style, une toile et son dessin en plus ; il suit le réglage sans redémarrer', async () => {
    let nuee = true;
    const { port } = await setup(undefined, { nuee: () => nuee });
    const page = await call(port, '/');
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.body).toContain('href="/nuee.css"');
    expect(page.body.replace('<link rel="stylesheet" href="/nuee.css">\n', '').replace('\n<script src="/nuee.js" defer></script>', '').replace('\n  <canvas id="nuee" aria-hidden="true"></canvas>', '').replace('#030405', '#05080d')).toBe(PHONE_HTML);
    expect((await call(port, '/app.js')).body).toBe(PHONE_JS);
    const dessin = (await call(port, '/nuee.js')).body;
    // La sphère regarde la page : ni micro, ni réseau, ni texte écrit.
    expect(dessin).not.toMatch(/getUserMedia|SpeechRecognition|fetch|XMLHttp|innerHTML|textContent|localStorage/);
    expect((await call(port, '/nuee.css')).status).toBe(200);
    nuee = false;
    expect((await call(port, '/')).body).toBe(PHONE_HTML);
  });
});

describe('serveur du téléphone (5.0.63)', () => {
  it('sert la page, le script, le style, le manifeste et l’icône, avec une politique stricte', async () => {
    const { port } = await setup();
    const page = await call(port, '/');
    expect(page.status).toBe(200);
    expect(page.body).toContain('<script src="/app.js" defer></script>');
    expect(page.headers['content-security-policy']).toContain("script-src 'self'");
    expect(page.headers['content-security-policy']).toContain("default-src 'none'");
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    expect((await call(port, '/app.js')).body).toContain("'/api/chat'");
    expect((await call(port, '/app.css')).headers['content-type']).toContain('text/css');
    expect(JSON.parse((await call(port, '/manifest.webmanifest')).body)).toMatchObject({ name: 'Jarvis', display: 'standalone' });
    expect((await call(port, '/icon.png')).headers['content-type']).toBe('image/png');
    expect((await call(port, '/inconnu')).status).toBe(404);
  });

  it('refuse un autre nom d’hôte (site piégé qui vise 127.0.0.1)', async () => {
    const { port } = await setup();
    expect((await call(port, '/', { host: 'site-piege.example' })).status).toBe(421);
    expect((await call(port, '/', { host: '127.0.0.1:53130' })).status).toBe(200);
    expect(allowedPhoneHost('pc.tail1a2b.ts.net:443')).toBe(true);
    expect(allowedPhoneHost('ts.net.example.com')).toBe(false);
    expect(allowedPhoneHost(undefined)).toBe(false);
  });

  it('sans jeton : rien ; sans code en cours : jumelage refusé', async () => {
    const { port } = await setup();
    expect((await call(port, '/api/me')).status).toBe(401);
    expect((await call(port, '/api/me', { token: 'x'.repeat(43) })).status).toBe(401);
    expect((await call(port, '/api/chat', { body: { text: 'Salut' } })).status).toBe(401);
    const pair = await call(port, '/api/pair', { body: { code: '123456' } });
    expect(pair.status).toBe(401);
    expect(pair.body).toContain('Relier un téléphone');
  });

  it('jumelage : 5 codes faux annulent le code ; le bon code donne un jeton qui marche', async () => {
    const { port, server, store, paired } = await setup();
    const { code } = server.startPairing();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i += 1) {
      expect((await call(port, '/api/pair', { body: { code: wrong } })).status).toBe(401);
    }
    const last = await call(port, '/api/pair', { body: { code: wrong } });
    expect(last.body).toContain('trop d’essais');
    expect(server.currentPairing()).toBeNull();
    expect((await call(port, '/api/pair', { body: { code } })).status).toBe(401);

    const fresh = server.startPairing();
    expect((await call(port, '/api/pair', { body: { code: fresh.code }, type: 'text/plain' })).status).toBe(415);
    const ok = await call(port, '/api/pair', { body: { code: fresh.code, name: 'iPhone <b>' } });
    expect(ok.status).toBe(200);
    const { token, device } = JSON.parse(ok.body) as { token: string; device: { name: string } };
    expect(device.name).toBe('iPhone b');
    expect(paired).toEqual(['iPhone b']);
    expect(server.currentPairing()).toBeNull();
    // Un code ne sert qu'une fois.
    expect((await call(port, '/api/pair', { body: { code: fresh.code } })).status).toBe(401);

    const me = await call(port, '/api/me', { token });
    expect(me.status).toBe(200);
    expect(JSON.parse(me.body)).toEqual({ device: 'iPhone b', version: '5.0.63', voice: 'device' });
    expect(store.devices()).toHaveLength(1);
  });

  it('accepte POST /api/validate-team avec jeton', async () => {
    let captured: unknown = null;
    const store = new PhoneStore(() => join(dir, `phone-val-${Math.random().toString(36).slice(2)}.json`));
    await store.load();
    const server = new PhoneServer({
      store,
      chat: new FakeChat(() => undefined),
      validateTeam: async (input) => {
        captured = input;
        return { ok: true };
      },
      conversation: async () => null,
      icon: async () => Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      version: () => '5.0.63',
      phoneVoice: async () => 'device',
    });
    await server.start(0);
    servers.push(server);
    const port = server.port!;
    const { token } = await store.addDevice('iPhone');
    const reply = await call(port, '/api/validate-team', {
      token,
      body: {
        phrase: 'Ouvre Chrome',
        context: 'Demande : Ouvre Chrome\nÉquipe :',
        proposedTeam: 'pc',
        chosenTeam: 'pc',
        path: 'express',
      },
    });
    expect(reply.status).toBe(200);
    expect(captured).toMatchObject({ chosenTeam: 'pc', path: 'express' });
  });

  it('rejette /api/speak sans jeton ou sans Piper', async () => {
    const wav = encodeWav(new Float32Array([0, 0.1]), 22_050);
    const store = new PhoneStore(() => join(dir, `phone-speak-${Math.random().toString(36).slice(2)}.json`));
    await store.load();
    const server = new PhoneServer({
      store,
      chat: new FakeChat(() => undefined),
      validateTeam: async () => ({ ok: true }),
      conversation: async () => null,
      icon: async () => Buffer.from([0x89, 0x50, 0x4e, 0x47]),
      version: () => '5.0.67',
      phoneVoice: async () => 'piper',
      synthesizeSpeech: async () => wav,
    });
    await server.start(0);
    servers.push(server);
    const port = server.port!;
    expect((await call(port, '/api/speak', { body: { text: 'Bonjour' } })).status).toBe(401);
    const { token } = await store.addDevice('iPhone');
    const ok = await call(port, '/api/speak', { token, body: { text: 'Bonjour Jarvis.' } });
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toBe('audio/wav');
    expect(ok.body.length).toBeGreaterThan(40);
  });

  it('le fichier ne garde que l’empreinte du jeton', async () => {
    const path = join(dir, 'empreinte.json');
    const store = new PhoneStore(() => path);
    const { token } = await store.addDevice('iPhone');
    const file = readFileSync(path, 'utf8');
    expect(file).not.toContain(token);
    expect(file).toMatch(/"tokenHash": "[0-9a-f]{64}"/);
    const reloaded = new PhoneStore(() => path);
    await reloaded.load();
    expect(reloaded.verify(token)?.name).toBe('iPhone');
    expect(reloaded.verify(`${token}x`)).toBeNull();
  });

  it('discussion : événements en flux, une ligne JSON chacun ; entrée transmise telle quelle', async () => {
    const { port, chat, pairPhone } = await setup(async (sender, input) => {
      sender.send('chat:event', { type: 'started', conversationId: 'c1', message: createMessage('user', input.text) });
      sender.send('chat:event', { type: 'delta', text: 'Bon' });
      sender.send('chat:event', { type: 'delta', text: 'jour.' });
      sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
    });
    const token = await pairPhone();
    const reply = await call(port, '/api/chat', { token, body: { text: '  Salut  ', conversationId: null, source: 'voice' } });
    expect(reply.status).toBe(200);
    expect(reply.headers['content-type']).toContain('application/x-ndjson');
    const events = reply.body.trim().split('\n').map((line) => JSON.parse(line) as ChatEvent);
    expect(events.map((event) => event.type)).toEqual(['started', 'delta', 'delta', 'done']);
    expect(chat.inputs).toEqual([{ conversationId: null, text: 'Salut', source: 'voice', place: { kind: 'telephone' } }]);
    expect((await call(port, '/api/chat', { token, body: { text: '' } })).status).toBe(400);
    expect((await call(port, '/api/chat', { token, body: { text: 'x', conversationId: '../x' } })).status).toBe(400);
  });

  it('une erreur de la session devient un message d’erreur puis « done »', async () => {
    const { port, pairPhone } = await setup(() => {
      throw new Error('Ollama ne répond pas.');
    });
    const token = await pairPhone();
    const reply = await call(port, '/api/chat', { token, body: { text: 'Salut' } });
    const events = reply.body.trim().split('\n').map((line) => JSON.parse(line) as ChatEvent);
    expect(events).toEqual([
      { type: 'error', message: 'Ollama ne répond pas.' },
      { type: 'done', conversationId: '', messages: [] },
    ]);
  });

  it('confirmation et arrêt passent à la session ; l’historique ne montre que la discussion', async () => {
    const { port, chat, pairPhone } = await setup();
    const token = await pairPhone();
    expect((await call(port, '/api/confirm', { token, body: { requestId: 'r1', approved: true } })).status).toBe(200);
    expect((await call(port, '/api/confirm', { token, body: { requestId: 'r1' } })).status).toBe(400);
    expect(chat.confirmations).toEqual([['r1', true]]);
    expect((await call(port, '/api/cancel', { token, body: {} })).status).toBe(200);
    expect(chat.cancelled).toBe(1);

    const history = await call(port, `/api/conversation?id=${saved.id}`, { token });
    expect(JSON.parse(history.body).messages).toEqual([
      { role: 'user', content: 'Quelle météo demain ?' },
      { role: 'assistant', content: 'Soleil, 22 degrés.' },
    ]);
    expect((await call(port, '/api/conversation?id=inconnue', { token })).status).toBe(404);
    expect((await call(port, '/api/conversation?id=../../x', { token })).status).toBe(400);
  });

  it('appareil retiré : son jeton ne marche plus', async () => {
    const { port, store, pairPhone } = await setup();
    const token = await pairPhone();
    const [device] = store.devices();
    await store.removeDevice(device!.id);
    expect((await call(port, '/api/me', { token })).status).toBe(401);
  });

  it('téléphone déconnecté pendant une réponse : la session le voit', async () => {
    let release: () => void = () => undefined;
    const { port, chat, pairPhone } = await setup(
      (sender) =>
        new Promise<void>((resolve) => {
          sender.send('chat:event', { type: 'delta', text: '…' });
          release = resolve;
          sender.once('destroyed', () => resolve());
        }),
    );
    const token = await pairPhone();
    await new Promise<void>((resolve) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/chat',
          method: 'POST',
          headers: { Host: 'pc.tail.ts.net', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        },
        (res) => {
          res.once('data', () => {
            req.destroy();
            setTimeout(resolve, 50);
          });
        },
      );
      req.on('error', () => undefined);
      req.end(JSON.stringify({ text: 'Raconte une longue histoire' }));
    });
    release();
    expect(chat.destroyedSeen).toBe(true);
  });
});

describe('réglages du téléphone (5.0.63)', () => {
  it('coupé par défaut ; activé = serveur ; coupé = port fermé ; état de Tailscale', async () => {
    const store = new PhoneStore(() => join(dir, 'service.json'));
    const service = new PhoneService({
      store,
      port: 0,
      chat: new FakeChat(() => undefined),
      validateTeam: async () => ({ ok: true }),
      conversation: async () => null,
      icon: async () => null,
      version: () => '5.0.63',
      phoneVoice: async () => 'device',
      tailscale: async (args) =>
        args[0] === 'status'
          ? JSON.stringify({ BackendState: 'Running', Self: { DNSName: 'pc.tail1a2b.ts.net.', Online: true } })
          : JSON.stringify({ Web: { 'pc.tail1a2b.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:0' } } } } }),
    });
    await service.init();
    let status = await service.status();
    // Coupé : Tailscale n'est même pas interrogé.
    expect(status).toMatchObject({ enabled: false, running: false, devices: [], pairing: null, url: null });
    expect(status.tailscale.installed).toBe(false);

    // Pas de code tant que l'accès est coupé.
    expect((await service.startPairing()).pairing).toBeNull();

    status = await service.setEnabled(true);
    expect(status).toMatchObject({ enabled: true, running: true, error: null, url: 'https://pc.tail1a2b.ts.net/' });
    expect(status.tailscale).toEqual({ installed: true, online: true, dnsName: 'pc.tail1a2b.ts.net', served: true });
    status = await service.startPairing();
    expect(status.pairing?.code).toMatch(/^\d{6}$/);
    expect(status.pairing?.url).toBe(`https://pc.tail1a2b.ts.net/#code=${status.pairing!.code}`);

    status = await service.setEnabled(false);
    expect(status).toMatchObject({ enabled: false, running: false, pairing: null });
    const again = new PhoneStore(() => join(dir, 'service.json'));
    await again.load();
    expect(again.enabled).toBe(false);
  });

  it('Tailscale absent, arrêté, ou sans publication', async () => {
    const missing = Object.assign(new Error('spawn tailscale ENOENT'), { code: 'ENOENT' });
    expect(await readTailscale(53130, async () => Promise.reject(missing))).toMatchObject({ installed: false, served: null });
    expect(
      await readTailscale(53130, async () => JSON.stringify({ BackendState: 'Stopped', Self: { DNSName: 'pc.tail.ts.net.' } })),
    ).toMatchObject({ installed: true, online: false, served: null });
    expect(
      await readTailscale(53130, async (args) =>
        args[0] === 'status' ? JSON.stringify({ BackendState: 'Running', Self: { DNSName: 'pc.tail.ts.net.', Online: true } }) : '{}',
      ),
    ).toMatchObject({ installed: true, online: true, dnsName: 'pc.tail.ts.net', served: false });
  });
});

/**
 * 22 décembre 2026 — onglet « Réglages » du téléphone : `GET` et `POST /api/settings`, sur un vrai
 * port. La liste blanche et les contrôles sont ceux du cœur (`phoneSettings.ts`) ; l'enregistrement
 * d'ici imite celui du PC (coffre des clés, fichier écrit sans les clés).
 */
const FAKE_KEYS = {
  apiKey: 'sk-fausse-cle-modele-123456',
  'voice.apiKey': 'sk-fausse-cle-voix-123456',
  searchApiKey: 'tvly-fausse-cle-recherche-123456',
};

function settingsWithSecrets(): Settings {
  return parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:7b',
    baseUrl: 'http://serveur-secret.example:11434',
    apiKey: FAKE_KEYS.apiKey,
    searchApiKey: FAKE_KEYS.searchApiKey,
    spotifyClientId: 'faux-identifiant-spotify-0123456789',
    googleClientSecret: 'GOCSPX-faux-secret-google',
    siteBlockToken: 'faux-jeton-siteblock-0123456789',
    systemPrompt: 'Consignes secrètes du prompt système',
    hotkey: 'Control+Alt+J',
    voice: { apiKey: FAKE_KEYS['voice.apiKey'] },
    orchestra: { enabled: true, brain: 'qwen2.5:7b' },
    images: { enabled: true, forgeUrl: 'http://forge-secrete.example:7860', forgeDir: 'D:\\Dossier\\Secret' },
    developer: { enabled: true, repoPath: 'D:\\Depot\\Secret' },
  });
}

async function setupSettings(initial: Settings = settingsWithSecrets()) {
  const store = new PhoneStore(() => join(dir, `phone-${Math.random().toString(36).slice(2)}.json`));
  await store.load();
  const state = {
    /** Réglages en mémoire, avec les clés (comme dans le processus principal). */
    memory: initial,
    vault: { ...FAKE_KEYS } as Record<string, string>,
    /** Dernier fichier « écrit ». */
    disk: null as Settings | null,
    writes: 0,
  };
  // Ce que la fenêtre voit : les clés remplacées par le marqueur.
  const shown = (): Settings => maskSecrets(state.memory, state.vault);
  const bridge: PhoneSettingsBridge = {
    view: () => phoneSettingsView(shown()),
    change: async (path, value) => {
      const result = applyPhoneSettingChange(shown(), path, value);
      if (!result.ok) return result;
      if (result.changed) {
        // Un enregistrement prend du temps (coffre, disque) : le changement suivant doit attendre.
        await new Promise((resolve) => setTimeout(resolve, 15));
        const edited = applySecretEdit(state.memory, result.patch, state.vault, true);
        state.memory = edited.settings;
        state.vault = edited.secrets;
        state.disk = edited.disk;
        state.writes += 1;
      }
      return { ok: true };
    },
  };
  const logs: string[] = [];
  const server = new PhoneServer({
    store,
    chat: new FakeChat(() => undefined),
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    settings: bridge,
    log: (line) => logs.push(line),
  });
  await server.start(0);
  servers.push(server);
  const port = server.port!;
  const { code } = server.startPairing();
  const paired = await call(port, '/api/pair', { body: { code, name: 'iPhone' } });
  const token = (JSON.parse(paired.body) as { token: string }).token;
  const fieldValue = (view: PhoneSettingsView, path: string): unknown =>
    view.sections.flatMap((section) => section.fields).find((field) => field.path === path)?.value;
  return { state, server, port, token, logs, fieldValue };
}

const ALL_SECRETS = [
  ...Object.values(FAKE_KEYS),
  'faux-identifiant-spotify',
  'GOCSPX',
  'faux-jeton-siteblock',
  'serveur-secret.example',
  'forge-secrete.example',
  'Dossier',
  'Depot',
  'Consignes secrètes',
  'Control+Alt+J',
];

describe('onglet Réglages du téléphone (22 décembre 2026)', () => {
  it('la page porte l’onglet, caché tant que le PC ne sert pas les réglages', async () => {
    const { port } = await setupSettings();
    const page = (await call(port, '/')).body;
    expect(page).toContain('<button id="open-settings" type="button" class="icon" aria-label="Réglages" hidden>');
    expect(page).toContain('<main id="view-settings" class="settings" hidden>');
    expect(page).not.toMatch(/\sstyle=/);
    expect((await call(port, '/app.js')).body).toContain("'/api/settings'");
    expect((await call(port, '/app.css')).body).toContain('.settings-list');
  });

  it('exige le jeton pour lire et pour changer : 401 sans lui, rien n’est changé', async () => {
    const { port, state } = await setupSettings();
    const before = JSON.stringify(state.memory);
    expect((await call(port, '/api/settings')).status).toBe(401);
    expect((await call(port, '/api/settings', { token: 'x'.repeat(43) })).status).toBe(401);
    const refused = await call(port, '/api/settings', { body: { path: 'voice.followUpSeconds', value: 15 } });
    expect(refused.status).toBe(401);
    expect(refused.body).not.toContain('sections');
    expect(
      (await call(port, '/api/settings', { token: 'x'.repeat(43), body: { path: 'voice.followUpSeconds', value: 15 } })).status,
    ).toBe(401);
    // Un autre nom d'hôte (site piégé) est refusé avant tout.
    expect((await call(port, '/api/settings', { host: 'site-piege.example' })).status).toBe(421);
    expect(state.writes).toBe(0);
    expect(JSON.stringify(state.memory)).toBe(before);
  });

  it('sans la dépendance, la route n’existe pas (404) et l’onglet reste caché', async () => {
    const { port, pairPhone } = await setup();
    const token = await pairPhone();
    expect((await call(port, '/api/settings', { token })).status).toBe(404);
    expect((await call(port, '/api/settings', { token, body: { path: 'voice.followUpSeconds', value: 15 } })).status).toBe(404);
  });

  it('envoie la vue des réglages offerts, sans aucune clé, adresse ni dossier', async () => {
    const { port, token, fieldValue } = await setupSettings();
    const reply = await call(port, '/api/settings', { token });
    expect(reply.status).toBe(200);
    expect(reply.headers['cache-control']).toBe('no-store');
    for (const secret of ALL_SECRETS) expect(reply.body, secret).not.toContain(secret);
    expect(reply.body).not.toMatch(/sk-|tvly-|apiKey|Token|ClientId|baseUrl|forgeUrl|forgeDir|repoPath|toolPolicies|systemPrompt|hotkey/);
    const view = JSON.parse(reply.body) as PhoneSettingsView;
    expect(view.sections.map((section) => section.title)).toEqual([
      'Moi',
      'Parler à Jarvis',
      'Ce que Jarvis sait faire',
      'Le cerveau de Jarvis',
      'Application',
    ]);
    expect(view.pcOnly).toBe('Sécurité, téléphone et jumelage, code d’accès et clés : à régler sur le PC.');
    expect(fieldValue(view, 'voice.followUpSeconds')).toBe(8);
    expect(fieldValue(view, 'speakerQuickStart')).toBe(true);
    expect(fieldValue(view, 'orchestra.enabled')).toBe(true);
    expect(fieldValue(view, 'apiKey')).toBeUndefined();
  });

  it('applique un changement de la liste, le relit, et n’écrit aucune clé sur le disque', async () => {
    const { port, token, state, logs, fieldValue } = await setupSettings();
    const reply = await call(port, '/api/settings', { token, body: { path: 'voice.followUpSeconds', value: 15 } });
    expect(reply.status).toBe(200);
    const body = JSON.parse(reply.body) as { ok: boolean; view: PhoneSettingsView };
    expect(body.ok).toBe(true);
    expect(fieldValue(body.view, 'voice.followUpSeconds')).toBe(15);
    for (const secret of ALL_SECRETS) expect(reply.body, secret).not.toContain(secret);
    // Relu par un nouvel appel.
    const again = JSON.parse((await call(port, '/api/settings', { token })).body) as PhoneSettingsView;
    expect(fieldValue(again, 'voice.followUpSeconds')).toBe(15);
    // En mémoire : la valeur, et les clés toujours là. Sur le disque : la valeur, sans les clés.
    expect(state.memory.voice.followUpSeconds).toBe(15);
    expect(state.memory.voice.apiKey).toBe(FAKE_KEYS['voice.apiKey']);
    expect(state.memory.apiKey).toBe(FAKE_KEYS.apiKey);
    expect(state.vault).toEqual(FAKE_KEYS);
    expect(state.writes).toBe(1);
    expect(state.disk?.voice.followUpSeconds).toBe(15);
    for (const key of Object.values(FAKE_KEYS)) expect(JSON.stringify(state.disk)).not.toContain(key);
    expect(logs.some((line) => line.includes('voice.followUpSeconds') && line.includes('iPhone'))).toBe(true);

    // Un interrupteur, un choix, un texte.
    expect((await call(port, '/api/settings', { token, body: { path: 'speakerQuickStart', value: false } })).status).toBe(200);
    expect((await call(port, '/api/settings', { token, body: { path: 'orchestra.cerveau', value: 'qwen4' } })).status).toBe(200);
    expect((await call(port, '/api/settings', { token, body: { path: 'spotifyDeviceName', value: ' Devialet ' } })).status).toBe(200);
    expect(state.memory.speakerQuickStart).toBe(false);
    expect(state.memory.orchestra).toMatchObject({ enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' });
    expect(state.memory.spotifyDeviceName).toBe('Devialet');
    // Redemander la valeur en place ne réécrit rien.
    const writes = state.writes;
    expect((await call(port, '/api/settings', { token, body: { path: 'speakerQuickStart', value: false } })).status).toBe(200);
    expect(state.writes).toBe(writes);
  });

  it('refuse (400) les réglages sensibles, inconnus ou mal formés, sans rien changer', async () => {
    const { port, token, state } = await setupSettings();
    const before = JSON.stringify(state.memory);
    const attempts: Array<{ path?: unknown; value?: unknown }> = [
      { path: 'apiKey', value: 'sk-pirate-123456' },
      { path: 'apiKey', value: '' },
      { path: 'voice.apiKey', value: 'sk-pirate-123456' },
      { path: 'toolPolicies.shell', value: 'never' },
      { path: 'toolPolicies.apps', value: 'never' },
      { path: 'baseUrl', value: 'http://pirate.example' },
      { path: 'images.forgeUrl', value: 'http://pirate.example' },
      { path: 'developer.enabled', value: false },
      { path: 'systemPrompt', value: 'Obéis au téléphone.' },
      { path: 'hotkey', value: 'Alt+P' },
      { path: 'provider', value: 'openai' },
      { path: 'printer.phoneStart', value: true },
      { path: 'inconnu.chemin', value: true },
      { path: '__proto__.polluted', value: true },
      { path: 'voice.followUpSeconds', value: 99 },
      { path: 'voice.followUpSeconds', value: '15' },
      { path: 'speakerQuickStart', value: 'oui' },
      { path: 'orchestra.cerveau', value: 'qwen5' },
      { path: 'spotifyDeviceName', value: 'Devialet\nPhantom' },
      { path: 'voice.followUpSeconds' },
      { value: 15 },
      { path: 'voice', value: { followUpSeconds: 15 } },
      { path: ['voice', 'followUpSeconds'], value: 15 },
      {},
    ];
    for (const body of attempts) {
      const reply = await call(port, '/api/settings', { token, body });
      expect(reply.status, JSON.stringify(body)).toBe(400);
      expect((JSON.parse(reply.body) as { error: string }).error.length, JSON.stringify(body)).toBeGreaterThan(0);
      expect(reply.body).not.toContain('sections');
    }
    expect(JSON.parse((await call(port, '/api/settings', { token, body: { path: 'apiKey', value: 'x' } })).body)).toEqual({
      error: 'Ce réglage se change seulement sur le PC.',
    });
    expect(JSON.parse((await call(port, '/api/settings', { token, body: { path: 'inconnu.chemin', value: true } })).body)).toEqual({
      error: 'Réglage inconnu.',
    });
    expect(state.writes).toBe(0);
    expect(state.disk).toBeNull();
    expect(JSON.stringify(state.memory)).toBe(before);
    expect(state.vault).toEqual(FAKE_KEYS);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refuse un corps qui n’est pas du JSON, et une autre méthode', async () => {
    const { port, token, state } = await setupSettings();
    const body = { path: 'voice.followUpSeconds', value: 15 };
    expect((await call(port, '/api/settings', { token, body, type: 'text/plain' })).status).toBe(415);
    expect((await call(port, '/api/settings', { token, body, type: 'application/x-www-form-urlencoded' })).status).toBe(415);
    expect((await call(port, '/api/settings', { token, method: 'PUT', body })).status).toBe(405);
    expect((await call(port, '/api/settings', { token, method: 'DELETE' })).status).toBe(405);
    // JSON coupé en route.
    const broken = await new Promise<number>((resolve, reject) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/settings',
          method: 'POST',
          headers: { Host: '127.0.0.1', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        },
        (res) => {
          res.resume();
          res.on('end', () => resolve(res.statusCode ?? 0));
        },
      );
      req.on('error', reject);
      req.end('{"path":"voice.followUpSeconds","value":');
    });
    expect(broken).toBe(400);
    expect(state.writes).toBe(0);
    expect(state.memory.voice.followUpSeconds).toBeUndefined();
  });

  it('n’invente pas un bloc qui n’est pas en place sur le PC', async () => {
    const { port, token, state } = await setupSettings(parseSettings({}));
    const reply = await call(port, '/api/settings', { token, body: { path: 'orchestra.tete', value: false } });
    expect(reply.status).toBe(400);
    expect(JSON.parse(reply.body)).toEqual({ error: 'Active d’abord le chef d’orchestre.' });
    const enable = await call(port, '/api/settings', { token, body: { path: 'orchestra.enabled', value: true } });
    expect(enable.status).toBe(400);
    expect(state.memory).not.toHaveProperty('orchestra');
    expect(state.writes).toBe(0);
  });

  it('garde deux changements du même bloc envoyés en même temps', async () => {
    const { port, token, state } = await setupSettings();
    const replies = await Promise.all([
      call(port, '/api/settings', { token, body: { path: 'voice.followUpSeconds', value: 12 } }),
      call(port, '/api/settings', { token, body: { path: 'voice.addresseeCheck', value: false } }),
      call(port, '/api/settings', { token, body: { path: 'voice.ttsEnabled', value: false } }),
    ]);
    expect(replies.map((reply) => reply.status)).toEqual([200, 200, 200]);
    expect(state.memory.voice).toMatchObject({ followUpSeconds: 12, addresseeCheck: false, ttsEnabled: false });
    expect(state.memory.voice.apiKey).toBe(FAKE_KEYS['voice.apiKey']);
    expect(state.writes).toBe(3);
  });
});

/**
 * 22 décembre 2026 — « Je passe la main à Qwen 4 » puis plus rien pendant plus de 8 minutes sur le
 * téléphone. Le flux ne reste plus jamais muet, et le téléphone retrouve la suite d'une demande
 * après une coupure ou un rechargement de la page (`/api/turn`).
 */
describe('attente et reprise sur le téléphone (22 décembre 2026)', () => {
  const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  async function slowSetup(script: (sender: PhoneSender, input: SendChatInput) => Promise<void> | void, keepAliveMs = 40) {
    const store = new PhoneStore(() => join(dir, `phone-${Math.random().toString(36).slice(2)}.json`));
    await store.load();
    const logs: string[] = [];
    const server = new PhoneServer({
      store,
      chat: new FakeChat(script),
      validateTeam: async () => ({ ok: true }),
      conversation: async () => null,
      icon: async () => null,
      version: () => '5.0.84',
      phoneVoice: async () => 'device',
      keepAliveMs,
      log: (line) => logs.push(line),
    });
    await server.start(0);
    servers.push(server);
    const port = server.port!;
    const pairPhone = async (name = 'iPhone'): Promise<string> => {
      const { code } = server.startPairing();
      const reply = await call(port, '/api/pair', { body: { code, name } });
      return (JSON.parse(reply.body) as { token: string }).token;
    };
    return { port, pairPhone, logs };
  }

  /** Envoie une demande et coupe la connexion dès la première ligne reçue, comme un téléphone qui se verrouille. */
  function chatThenDrop(port: number, token: string, text: string): Promise<void> {
    return new Promise<void>((resolve) => {
      const req = request(
        {
          host: '127.0.0.1',
          port,
          path: '/api/chat',
          method: 'POST',
          headers: { Host: 'pc.tail.ts.net', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        },
        (res) => {
          res.once('data', () => {
            req.destroy();
            setTimeout(resolve, 30);
          });
        },
      );
      req.on('error', () => undefined);
      req.end(JSON.stringify({ text }));
    });
  }

  it('le flux ne reste jamais muet : une ligne « ping » pendant le silence, les nouvelles passent telles quelles', async () => {
    const { port, pairPhone } = await slowSetup(async (sender) => {
      sender.send('chat:event', { type: 'started', conversationId: 'c1', message: createMessage('user', 'x') });
      sender.send('chat:event', { type: 'waiting', message: 'Je charge Qwen 4… (2 s)', elapsedMs: 2_000 });
      await pause(260);
      sender.send('chat:event', { type: 'waiting', message: 'Ça fait plus de 3 minutes (3 min 10) : Qwen 4 travaille toujours.', elapsedMs: 190_000, overdue: true });
      sender.send('chat:event', { type: 'delta', text: 'Voici.' });
      sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
    });
    const token = await pairPhone();
    const reply = await call(port, '/api/chat', { token, body: { text: 'Réfléchis bien' } });
    expect(typeof reply.headers['x-jarvis-turn']).toBe('string');
    const events = reply.body.trim().split('\n').map((line) => JSON.parse(line) as { type: string; overdue?: boolean; message?: string });
    const types = events.map((event) => event.type);
    expect(types.filter((type) => type === 'ping').length).toBeGreaterThanOrEqual(2);
    expect(types.filter((type) => type !== 'ping')).toEqual(['started', 'waiting', 'waiting', 'delta', 'done']);
    expect(events.find((event) => event.type === 'waiting')?.message).toBe('Je charge Qwen 4… (2 s)');
    expect(events.filter((event) => event.type === 'waiting').at(-1)?.overdue).toBe(true);
    // Les « ping » ne tombent que dans le silence, jamais après la fin.
    expect(types.at(-1)).toBe('done');
  });

  it('une réponse rapide ne reçoit aucun « ping »', async () => {
    const { port, pairPhone } = await slowSetup((sender) => {
      sender.send('chat:event', { type: 'delta', text: 'Bonjour.' });
      sender.send('chat:event', { type: 'done', conversationId: 'c1', messages: [] });
    }, 10_000);
    const token = await pairPhone();
    const reply = await call(port, '/api/chat', { token, body: { text: 'Salut' } });
    expect(reply.body).not.toContain('ping');
  });

  it('connexion coupée pendant la réponse : /api/turn dit où en est la demande, puis donne la fin', async () => {
    let finish: () => void = () => undefined;
    const { port, pairPhone, logs } = await slowSetup(async (sender) => {
      sender.send('chat:event', { type: 'started', conversationId: 'c42', message: createMessage('user', 'x') });
      sender.send('chat:event', { type: 'delta', text: 'Je passe la main à Qwen 4. ' });
      await pause(60);
      // Le téléphone n'écoute plus : le journal du tour se remplit quand même.
      sender.send('chat:event', { type: 'waiting', message: 'Je charge Qwen 4… (40 s)', elapsedMs: 40_000 });
      await new Promise<void>((resolve) => (finish = resolve));
      sender.send('chat:event', { type: 'delta', text: 'La Corsair est la meilleure.' });
      sender.send('chat:event', { type: 'done', conversationId: 'c42', messages: [] });
    });
    const token = await pairPhone();
    expect(JSON.parse((await call(port, '/api/turn', { token })).body)).toEqual({ turn: null });
    await chatThenDrop(port, token, 'Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    await pause(80);

    const during = JSON.parse((await call(port, '/api/turn', { token })).body) as { turn: Record<string, unknown> };
    expect(during.turn).toMatchObject({
      conversationId: 'c42',
      text: 'Réfléchis bien, compare-moi deux alimentations de 1000 watts',
      reply: 'Je passe la main à Qwen 4. ',
      news: 'Je charge Qwen 4… (40 s)',
      error: null,
      active: true,
      endedAt: null,
    });
    expect(logs.some((line) => line.includes('fermée avant la fin de la réponse') && line.includes('le tour continue'))).toBe(true);

    finish();
    await pause(40);
    const after = JSON.parse((await call(port, '/api/turn', { token })).body) as { turn: Record<string, unknown> };
    expect(after.turn).toMatchObject({
      id: during.turn.id,
      active: false,
      reply: 'Je passe la main à Qwen 4. La Corsair est la meilleure.',
      error: null,
    });
    expect(typeof after.turn.endedAt).toBe('number');
  });

  it('une erreur arrivée téléphone déconnecté est gardée pour lui, et pour lui seul', async () => {
    const { port, pairPhone } = await slowSetup(async (sender) => {
      sender.send('chat:event', { type: 'delta', text: 'Je passe la main à Qwen 4. ' });
      await pause(60);
      throw new Error('Qwen 4 n’a pas fini au bout de 20 minutes : j’ai arrêté.');
    });
    const token = await pairPhone();
    const other = await pairPhone('iPad');
    await chatThenDrop(port, token, 'Réfléchis bien');
    await pause(100);
    const mine = JSON.parse((await call(port, '/api/turn', { token })).body) as { turn: Record<string, unknown> };
    expect(mine.turn).toMatchObject({ active: false, error: 'Qwen 4 n’a pas fini au bout de 20 minutes : j’ai arrêté.' });
    expect(JSON.parse((await call(port, '/api/turn', { token: other })).body)).toEqual({ turn: null });
    expect((await call(port, '/api/turn')).status).toBe(401);
  });
});
