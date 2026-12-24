import { createECDH, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { parseSettings, type Announcement } from '@jarvis/core';
import { PenseBeteService } from '../pensebete/service.js';
import { PHONE_HTML, PHONE_JS, PHONE_SW } from './page.js';
import { phoneAnnounceChannel } from './pensebeteChannel.js';
import { PhonePush, PhonePushStore, VAPID_SUBJECT } from './push.js';
import { PhoneServer } from './server.js';
import { PhoneService } from './service.js';
import { PhoneStore } from './store.js';
import { decryptPushMessage, fromBase64Url, toBase64Url } from './webPush.js';

/**
 * Notifications des rappels sur le téléphone, de bout en bout sans téléphone : vrai serveur du
 * téléphone sur un vrai port, vrai état sur le disque (dossier temporaire), et un faux service de
 * notification local qui reçoit ce que le PC enverrait à Apple. Jamais essayé sur un vrai iPhone.
 */
const dir = mkdtempSync(join(tmpdir(), 'jarvis-phone-push-'));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

interface Reply {
  status: number;
  body: string;
  headers: Record<string, string | string[] | undefined>;
}

function call(port: number, path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const payload = options.body === undefined ? undefined : JSON.stringify(options.body);
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: options.method ?? (payload ? 'POST' : 'GET'),
        headers: {
          Host: 'pc-essai.tail1a2b.ts.net',
          ...(payload ? { 'Content-Type': 'application/json' } : {}),
          ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(closers.map((close) => close()));
  closers = [];
});

/** Le faux service de notification : il note ce qu'il reçoit et répond le code voulu. */
async function fakePushService() {
  const state = { status: 201 };
  const received: { path: string; body: Buffer; ttl: string }[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      received.push({ path: req.url ?? '', body: Buffer.concat(chunks), ttl: String(req.headers.ttl ?? '') });
      res.writeHead(state.status);
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closers.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const port = (server.address() as AddressInfo).port;
  const hosts: string[] = [];
  const viaLocal: typeof fetch = (input, init) => {
    const url = new URL(String(input));
    hosts.push(url.host);
    return fetch(`http://127.0.0.1:${port}${url.pathname}`, init);
  };
  return { state, received, hosts, fetch: viaLocal };
}

/** Un faux téléphone abonné : ce que `PushSubscription.toJSON()` rendrait, et de quoi relire. */
function fakeSubscription(endpoint: string) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return {
    json: { endpoint, expirationTime: null, keys: { p256dh: toBase64Url(ecdh.getPublicKey()), auth: toBase64Url(auth) } },
    read: (body: Buffer) => JSON.parse(decryptPushMessage({ body, privateKey: ecdh.getPrivateKey(), auth }).toString('utf8')) as Record<string, string>,
  };
}

let folders = 0;
async function setup(options: { withPush?: boolean } = {}) {
  const folder = join(dir, `essai-${(folders += 1)}`);
  const logs: string[] = [];
  const service = await fakePushService();
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  await store.setEnabled(true);
  const pushFile = join(folder, 'phone-push.json');
  const push = new PhonePush({
    store: new PhonePushStore(() => pushFile),
    deviceIds: () => store.devices().map((device) => device.id),
    enabled: () => store.enabled,
    fetch: service.fetch,
    log: (line) => logs.push(line),
  });
  const phone = new PhoneService({
    store,
    port: 0,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    tailscale: async () => {
      throw new Error('absent');
    },
    log: (line) => logs.push(line),
    ...(options.withPush === false ? {} : { push, onDeviceRemoved: (id: string) => push.forgetDevice(id), deviceNotifications: (id: string) => push.hasDevice(id) }),
  });
  await phone.init();
  closers.push(() => phone.stop());
  const port = phone.server.port!;
  const pairDevice = async (name: string) => {
    const { code } = phone.server.startPairing();
    const paired = JSON.parse((await call(port, '/api/pair', { body: { code, name } })).body) as { token: string; device: { id: string } };
    return { token: paired.token, id: paired.device.id };
  };
  const device = await pairDevice('iPhone');
  return { folder, logs, service, store, push, pushFile, phone, port, pairDevice, ...device };
}

function announcement(over: Partial<Announcement> = {}): Announcement {
  return {
    reminder: { id: 'r-42', kind: 'rappel', text: 'sortir le linge', dueAt: 1, createdAt: 0, state: 'sonne' } as Announcement['reminder'],
    text: 'Rappel : sortir le linge.',
    title: 'Rappel',
    missed: false,
    repeat: 0,
    ...over,
  };
}

describe('la page et son service worker', () => {
  it('sert le service worker à la racine, et la page n’autorise que lui', async () => {
    const { port } = await setup();
    const sw = await call(port, '/sw.js');
    expect(sw.status).toBe(200);
    expect(String(sw.headers['content-type'])).toContain('text/javascript');
    expect(sw.body).toBe(PHONE_SW);
    const page = await call(port, '/');
    const policy = String(page.headers['content-security-policy']);
    expect(policy).toContain("worker-src 'self'");
    // Rien d'autre n'a été assoupli.
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'self'");
    expect(policy).toContain("connect-src 'self'");
    expect(policy).not.toMatch(/unsafe|\*|https:/);
  });

  it('le service worker montre toujours une notification et n’ouvre qu’un chemin de la page', () => {
    expect(PHONE_SW).toContain("self.addEventListener('push'");
    expect(PHONE_SW).toContain('event.waitUntil(self.registration.showNotification(title, options))');
    expect(PHONE_SW).toContain("self.addEventListener('notificationclick'");
    expect(PHONE_SW).toContain("value.charAt(0) === '/' && value.charAt(1) !== '/'");
    // Pas de cache, pas d'interception des requêtes, pas d'import : il ne sert qu'aux notifications.
    expect(PHONE_SW).not.toMatch(/addEventListener\('fetch'|caches\.|importScripts|eval\(/);
    // Le fichier est un `String.raw` : ni accent grave ni « dollar accolade ».
    expect(PHONE_SW).not.toMatch(/`|\$\{/);
    expect(() => new Function(PHONE_SW)).not.toThrow();
  });

  it('la permission n’est demandée que dans le geste du bouton « Activer les notifications »', () => {
    expect(PHONE_HTML).toContain('<button id="push-enable" type="button" hidden>Activer les notifications</button>');
    expect(PHONE_HTML).toContain('<button id="push-disable" type="button" class="ghost" hidden>Désactiver</button>');
    expect(PHONE_JS.split('requestPermission').length - 1).toBe(1);
    expect(PHONE_JS.split("register('/sw.js')").length - 1).toBe(1);
    const enable = PHONE_JS.slice(PHONE_JS.indexOf('function enablePush()'), PHONE_JS.indexOf('function disablePush()'));
    expect(enable).toContain('requestPermission');
    expect(enable).toContain("register('/sw.js')");
    expect(PHONE_JS).toContain("$('push-enable').addEventListener('click', enablePush);");
    // Le refus est expliqué avant, et l'autre moyen est dit quand ce n'est pas possible.
    expect(PHONE_JS).toContain('si tu refuses, il ne reposera plus la question');
    expect(PHONE_JS).toContain('Sur iPhone, Jarvis ne peut envoyer des notifications que s’il est sur l’écran d’accueil (iOS 16.4 ou plus récent)');
    expect(PHONE_JS).toContain('onglet « Rappels »');
    expect(PHONE_JS).toContain('ntfy');
    expect(PHONE_JS).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
  });
});

describe('abonnement d’un téléphone relié', () => {
  it('exige le jeton, donne la clé publique du PC et jamais la clé privée', async () => {
    const { port, token, pushFile } = await setup();
    expect((await call(port, '/api/push')).status).toBe(401);
    expect((await call(port, '/api/push', { token: 'x'.repeat(43) })).status).toBe(401);
    expect(existsSync(pushFile)).toBe(false);
    const status = await call(port, '/api/push', { token });
    expect(status.status).toBe(200);
    const data = JSON.parse(status.body) as { publicKey: string; subscribed: boolean };
    expect(Object.keys(data).sort()).toEqual(['publicKey', 'subscribed']);
    expect(fromBase64Url(data.publicKey)).toHaveLength(65);
    expect(data.subscribed).toBe(false);
    // Les clés sont créées au premier besoin, dans un fichier à part de `settings.json`.
    const file = JSON.parse(readFileSync(pushFile, 'utf8')) as { vapid: { publicKey: string; privateKey: string } };
    expect(file.vapid.publicKey).toBe(data.publicKey);
    expect(status.body).not.toContain(file.vapid.privateKey);
    // Les mêmes clés au second appel.
    expect((JSON.parse((await call(port, '/api/push', { token })).body) as { publicKey: string }).publicKey).toBe(data.publicKey);
    expect('phonePush' in parseSettings({})).toBe(false);
  });

  it('refuse une adresse d’abonnement hors des services connus, sans rien enregistrer', async () => {
    const { port, token, push, id } = await setup();
    for (const endpoint of ['https://192.168.1.1/admin', 'http://127.0.0.1:11434/api/generate', 'https://exemple.test/push', 'http://web.push.apple.com/abc']) {
      const reply = await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: fakeSubscription(endpoint).json } });
      expect(reply.status, endpoint).toBe(400);
    }
    expect(push.hasDevice(id)).toBe(false);
    // Des clés qui ne sont pas celles d'un téléphone sont refusées aussi.
    const bad = await call(port, '/api/push', {
      token,
      body: { action: 'subscribe', subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'A'.repeat(87), auth: 'A'.repeat(22) } } },
    });
    expect(bad.status).toBe(400);
    expect((await call(port, '/api/push', { token, body: { action: 'autre' } })).status).toBe(400);
    expect((await call(port, '/api/push', { token, method: 'DELETE' })).status).toBe(405);
  });

  it('s’abonne, reçoit l’essai chiffré, se désabonne', async () => {
    const { port, token, service, phone } = await setup();
    const sub = fakeSubscription('https://web.push.apple.com/abonnement-1');
    const noSub = await call(port, '/api/push', { token, body: { action: 'test' } });
    expect(noSub.status).toBe(502);
    expect(JSON.parse(noSub.body)).toEqual({ error: 'Ce téléphone n’a pas activé les notifications.' });

    expect((await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: sub.json } })).status).toBe(200);
    expect(JSON.parse((await call(port, '/api/push', { token })).body)).toMatchObject({ subscribed: true });
    expect((await phone.status(false)).devices[0]).toMatchObject({ name: 'iPhone', notifications: true });

    expect((await call(port, '/api/push', { token, body: { action: 'test' } })).status).toBe(200);
    expect(service.hosts).toEqual(['web.push.apple.com']);
    expect(service.received).toHaveLength(1);
    expect(service.received[0]!.path).toBe('/abonnement-1');
    expect(sub.read(service.received[0]!.body)).toEqual({ title: 'Jarvis', body: 'Les notifications marchent sur ce téléphone.', tag: 'essai', url: '/' });

    expect(JSON.parse((await call(port, '/api/push', { token, body: { action: 'unsubscribe' } })).body)).toEqual({ ok: true, subscribed: false });
    expect(JSON.parse((await call(port, '/api/push', { token })).body)).toMatchObject({ subscribed: false });
    expect((await phone.status(false)).devices[0]).not.toHaveProperty('notifications');
  });

  it('sans les notifications branchées, la route n’existe pas', async () => {
    const { port, token } = await setup({ withPush: false });
    expect((await call(port, '/api/push', { token })).status).toBe(404);
  });
});

describe('un rappel qui sonne arrive sur les téléphones abonnés', () => {
  it('le canal « telephone » envoie une notification par rappel, chiffrée pour chaque téléphone', async () => {
    const { port, token, service, push, pairDevice } = await setup();
    const first = fakeSubscription('https://web.push.apple.com/telephone-1');
    const other = await pairDevice('iPad');
    const second = fakeSubscription('https://fcm.googleapis.com/fcm/send/telephone-2');
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: first.json } });
    await call(port, '/api/push', { token: other.token, body: { action: 'subscribe', subscription: second.json } });

    const channel = phoneAnnounceChannel({ notify: (notification) => push.notifyAll(notification) });
    expect(channel.id).toBe('telephone');
    await channel.announce(announcement());
    expect(service.received.map((entry) => entry.path).sort()).toEqual(['/fcm/send/telephone-2', '/telephone-1']);
    const toFirst = service.received.find((entry) => entry.path === '/telephone-1')!;
    expect(first.read(toFirst.body)).toEqual({ title: 'Rappel', body: 'Rappel : sortir le linge.', tag: 'rappel-r-42', url: '/#rappels' });
    expect(toFirst.ttl).toBe(String(12 * 3600));
    // Chacun ne relit que le sien.
    expect(() => second.read(toFirst.body)).toThrow();

    // Les répétitions de la sonnerie ne renvoient rien.
    await channel.announce(announcement({ repeat: 1 }));
    await channel.announce(announcement({ repeat: 2 }));
    expect(service.received).toHaveLength(2);
  });

  it('branché sur le vrai service des rappels : un minuteur fini part vers le téléphone', async () => {
    const { port, token, service, push, folder } = await setup();
    const sub = fakeSubscription('https://web.push.apple.com/telephone-1');
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: sub.json } });
    let clock = new Date(2026, 11, 24, 10, 0, 0).getTime();
    const timers: { run: () => void; at: number; live: boolean }[] = [];
    const pensebete = new PenseBeteService({
      dir: join(folder, 'etat'),
      notesDir: () => join(folder, 'Notes'),
      now: () => clock,
      timers: {
        set: (run, ms) => {
          const timer = { run, at: clock + ms, live: true };
          timers.push(timer);
          return timer;
        },
        clear: (handle) => {
          (handle as { live: boolean }).live = false;
        },
      },
    });
    const sent: Promise<unknown>[] = [];
    pensebete.addChannel(
      phoneAnnounceChannel({
        notify: (notification) => {
          const sending = push.notifyAll(notification);
          sent.push(sending);
          return sending;
        },
      }),
    );
    await pensebete.start();
    expect((await pensebete.act({ type: 'reminder-create', kind: 'minuteur', durationMs: 10 * 60_000, text: 'les pâtes' })).ok).toBe(true);
    // Le temps passe : la sonnerie, puis ses répétitions (qui ne renvoient rien au téléphone).
    const end = clock + 13 * 60_000;
    for (let guard = 0; guard < 500; guard += 1) {
      const next = timers.filter((timer) => timer.live && timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      next.live = false;
      clock = Math.max(clock, next.at);
      next.run();
      await pensebete.idle();
    }
    await Promise.all(sent);
    pensebete.stop();
    expect(service.received).toHaveLength(1);
    const shown = sub.read(service.received[0]!.body);
    expect(shown.body).toContain('minuteur');
    expect(shown.body).toContain('les pâtes');
    expect(service.received[0]!.ttl).toBe(String(15 * 60));
  });

  it('le journal ne porte ni le texte du rappel ni l’adresse de l’abonnement', async () => {
    const { port, token, service, push, logs } = await setup();
    const sub = fakeSubscription('https://web.push.apple.com/adresse-secrete-de-l-abonnement');
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: sub.json } });
    service.state.status = 403;
    expect(await push.notifyAll({ title: 'Rappel', body: 'Rappel : sortir le linge.', tag: 'rappel-1', ttlSeconds: 60 })).toBe(0);
    service.state.status = 500;
    await push.notifyAll({ title: 'Rappel', body: 'Rappel : sortir le linge.', tag: 'rappel-1', ttlSeconds: 60 });
    const journal = logs.join('\n');
    expect(journal).toContain('notification refusée par Apple (code 403)');
    expect(journal).toContain('code 500');
    expect(journal).not.toContain('linge');
    expect(journal).not.toContain('adresse-secrete');
    expect(journal).not.toContain(sub.json.keys.auth);
    // Refusé n'est pas « disparu » : l'abonnement est gardé.
    expect(JSON.parse((await call(port, '/api/push', { token })).body)).toMatchObject({ subscribed: true });
  });

  it('410 : l’abonnement est retiré ; appareil retiré : son abonnement part avec lui', async () => {
    const { port, token, service, push, phone, id, pairDevice, pushFile } = await setup();
    const sub = fakeSubscription('https://web.push.apple.com/telephone-1');
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: sub.json } });
    service.state.status = 410;
    expect(await push.notifyAll({ title: 'Rappel', body: 'x', tag: 't', ttlSeconds: 60 })).toBe(0);
    expect(push.hasDevice(id)).toBe(false);
    expect(readFileSync(pushFile, 'utf8')).not.toContain('telephone-1');

    service.state.status = 201;
    const other = await pairDevice('iPad');
    const second = fakeSubscription('https://web.push.apple.com/telephone-2');
    await call(port, '/api/push', { token: other.token, body: { action: 'subscribe', subscription: second.json } });
    expect(push.hasDevice(other.id)).toBe(true);
    await phone.revoke(other.id);
    expect(push.hasDevice(other.id)).toBe(false);
    expect(readFileSync(pushFile, 'utf8')).not.toContain('telephone-2');
    const before = service.received.length;
    expect(await push.notifyAll({ title: 'Rappel', body: 'x', tag: 't', ttlSeconds: 60 })).toBe(0);
    expect(service.received).toHaveLength(before);
  });

  it('un abonnement dont l’appareil a disparu sans prévenir n’est jamais servi', async () => {
    const { port, token, service, push, store, id } = await setup();
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: fakeSubscription('https://web.push.apple.com/telephone-1').json } });
    // Retiré directement dans l'état (plus ancien appareil chassé par un onzième, par exemple).
    await store.removeDevice(id);
    expect(await push.notifyAll({ title: 'Rappel', body: 'x', tag: 't', ttlSeconds: 60 })).toBe(0);
    expect(service.received).toHaveLength(0);
    expect(push.hasDevice(id)).toBe(false);
  });

  it('accès depuis le téléphone coupé : rien n’est envoyé', async () => {
    const { port, token, service, push, store } = await setup();
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: fakeSubscription('https://web.push.apple.com/telephone-1').json } });
    await store.setEnabled(false);
    expect(await push.notifyAll({ title: 'Rappel', body: 'x', tag: 't', ttlSeconds: 60 })).toBe(0);
    expect(service.received).toHaveLength(0);
  });

  it('les clés et les abonnements survivent à un redémarrage ; un fichier trafiqué ne fait appeler personne', async () => {
    const { port, token, pushFile, store, service } = await setup();
    const sub = fakeSubscription('https://web.push.apple.com/telephone-1');
    await call(port, '/api/push', { token, body: { action: 'subscribe', subscription: sub.json } });
    const key = (JSON.parse((await call(port, '/api/push', { token })).body) as { publicKey: string }).publicKey;
    const restarted = new PhonePush({
      store: new PhonePushStore(() => pushFile),
      deviceIds: () => store.devices().map((device) => device.id),
      enabled: () => true,
      fetch: service.fetch,
    });
    const id = store.devices()[0]!.id;
    expect(await restarted.status(id)).toEqual({ publicKey: key, subscribed: true });
    expect(await restarted.notifyAll({ title: 'Rappel', body: 'après redémarrage', tag: 't', ttlSeconds: 60 })).toBe(1);
    expect(sub.read(service.received.at(-1)!.body).body).toBe('après redémarrage');

    // Une adresse écrite à la main dans le fichier, hors de la liste fermée, est ignorée à la lecture.
    const tampered = join(dir, `trafique-${folders}.json`);
    const content = JSON.parse(readFileSync(pushFile, 'utf8')) as { subscriptions: { endpoint: string }[] };
    content.subscriptions[0]!.endpoint = 'https://192.168.1.1/admin';
    const { writeFileSync } = await import('node:fs');
    writeFileSync(tampered, JSON.stringify(content));
    let called = 0;
    const spy: typeof fetch = async () => {
      called += 1;
      return new Response('', { status: 201 });
    };
    const fromTampered = new PhonePush({ store: new PhonePushStore(() => tampered), deviceIds: () => [id], enabled: () => true, fetch: spy });
    expect(await fromTampered.notifyAll({ title: 'Rappel', body: 'x', tag: 't', ttlSeconds: 60 })).toBe(0);
    expect(called).toBe(0);
  });

  it('le contact joint aux envois ne dit rien de la machine ni du réseau privé', () => {
    expect(VAPID_SUBJECT).toMatch(/^https:\/\/github\.com\//);
    expect(VAPID_SUBJECT).not.toMatch(/ts\.net|localhost|@/);
  });
});

describe('serveur seul, sans service des notifications', () => {
  it('un `PhoneServer` sans `push` répond 404 et sert quand même le service worker', async () => {
    const folder = join(dir, `seul-${(folders += 1)}`);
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
    });
    await server.start(0);
    closers.push(() => server.stop());
    const { code } = server.startPairing();
    const token = (JSON.parse((await call(server.port!, '/api/pair', { body: { code, name: 'iPhone' } })).body) as { token: string }).token;
    expect((await call(server.port!, '/api/push', { token })).status).toBe(404);
    expect((await call(server.port!, '/sw.js')).status).toBe(200);
  });
});
