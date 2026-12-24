import { createECDH, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runPhonePage, waitFor } from './pageHarness.testkit.js';
import { PhonePush, PhonePushStore } from './push.js';
import { PhoneServer } from './server.js';
import { PhoneStore } from './store.js';
import { fromBase64Url, toBase64Url } from './webPush.js';

/**
 * L'écran « Ce téléphone » de la page : le script tourne pour de vrai, dans un faux document et un
 * faux navigateur (permission, service worker, abonnement), face à un vrai serveur du téléphone.
 * Ce n'est pas un iPhone : Safari peut se comporter autrement.
 */
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

interface BrowserOptions {
  /** Ce que la personne répond à la question du téléphone. */
  answer?: 'granted' | 'denied';
  /** Permission déjà donnée ou refusée avant l'ouverture. */
  permission?: 'default' | 'granted' | 'denied';
  /** Un navigateur sans notifications (page ouverte dans Safari, vieil iOS). */
  unsupported?: boolean;
  standalone?: boolean;
}

/** Faux navigateur : assez de `Notification`, `serviceWorker` et `PushManager` pour la page. */
function fakeBrowser(options: BrowserOptions = {}) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const calls = { permission: 0, register: [] as string[], subscribe: [] as { userVisibleOnly?: boolean; key: string }[], unsubscribe: 0 };
  const notification = {
    permission: options.permission ?? 'default',
    requestPermission: (done?: (value: string) => void) => {
      calls.permission += 1;
      notification.permission = options.answer ?? 'granted';
      done?.(notification.permission);
      return Promise.resolve(notification.permission);
    },
  };
  let current: unknown = null;
  let registered = false;
  const registration = {
    pushManager: {
      getSubscription: async () => current,
      subscribe: async (wanted: { userVisibleOnly?: boolean; applicationServerKey: Uint8Array }) => {
        const key = Buffer.from(wanted.applicationServerKey);
        calls.subscribe.push({ userVisibleOnly: wanted.userVisibleOnly, key: toBase64Url(key) });
        current = {
          options: { applicationServerKey: key.buffer.slice(key.byteOffset, key.byteOffset + key.byteLength) },
          toJSON: () => ({
            endpoint: 'https://web.push.apple.com/abonnement-de-la-page',
            expirationTime: null,
            keys: { p256dh: toBase64Url(ecdh.getPublicKey()), auth: toBase64Url(randomBytes(16)) },
          }),
          unsubscribe: async () => {
            calls.unsubscribe += 1;
            current = null;
            return true;
          },
        };
        return current;
      },
    },
  };
  const serviceWorker = {
    register: async (path: string) => {
      calls.register.push(path);
      registered = true;
      return registration;
    },
    get ready() {
      return Promise.resolve(registration);
    },
    getRegistration: async () => (registered ? registration : undefined),
    addEventListener: () => undefined,
  };
  const navigator = options.unsupported
    ? { userAgent: 'iPhone', standalone: options.standalone ?? false }
    : { userAgent: 'iPhone', standalone: options.standalone ?? true, serviceWorker };
  const windowExtras = options.unsupported ? {} : { Notification: notification, PushManager: function PushManager() {} };
  return { calls, navigator, windowExtras, serviceWorker };
}

async function open(browser: ReturnType<typeof fakeBrowser>, options: { withPush?: boolean; hash?: string } = {}) {
  const folder = await mkdtemp(join(tmpdir(), 'jarvis-phone-page-push-'));
  const store = new PhoneStore(() => join(folder, 'phone.json'));
  await store.load();
  const sent: string[] = [];
  const push = new PhonePush({
    store: new PhonePushStore(() => join(folder, 'phone-push.json')),
    deviceIds: () => store.devices().map((device) => device.id),
    enabled: () => true,
    // Faux service de notification : il note l'adresse appelée et répond « reçu ».
    fetch: async (input) => {
      sent.push(String(input));
      return new Response('', { status: 201 });
    },
  });
  const server = new PhoneServer({
    store,
    chat: { send: async () => undefined, respondConfirmation: () => undefined, cancel: () => undefined },
    validateTeam: async () => ({ ok: true }),
    conversation: async () => null,
    icon: async () => null,
    version: () => '5.0.84',
    phoneVoice: async () => 'device',
    ...(options.withPush === false ? {} : { push }),
  });
  await server.start(0);
  cleanups.push(async () => {
    await server.stop();
    // Une écriture de l'état peut finir juste après la fin de l'essai : le ménage réessaie.
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const { code } = server.startPairing();
  const paired = await fetch(`http://127.0.0.1:${server.port!}/api/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, name: 'iPhone' }),
  });
  const { token, device } = (await paired.json()) as { token: string; device: { id: string } };
  const page = runPhonePage({ port: server.port!, token, navigator: browser.navigator, windowExtras: browser.windowExtras, hash: options.hash });
  return { page, push, sent, deviceId: device.id };
}

describe('page du téléphone — notifications des rappels', () => {
  it('rien n’est demandé à l’ouverture ; un appui sur « Activer » demande, abonne et le dit au PC', async () => {
    const browser = fakeBrowser();
    const { page, push, sent, deviceId } = await open(browser);
    await waitFor(() => !page.byId('device-entry').hidden, 'l’entrée « Ce téléphone »');
    expect(page.byId('daily-push').hidden).toBe(false);
    expect(page.byId('view-device').hidden).toBe(true);
    // Ouvrir la page puis l'écran ne pose aucune question au téléphone.
    page.byId('open-device').dispatch('click');
    expect(page.byId('view-device').hidden).toBe(false);
    await waitFor(() => !page.byId('push-enable').hidden, 'le bouton « Activer »');
    expect(page.byId('push-state').textContent).toBe('Notifications pas encore activées.');
    expect(page.byId('push-help').textContent).toContain('si tu refuses, il ne reposera plus la question');
    expect(browser.calls).toMatchObject({ permission: 0, register: [], subscribe: [] });
    expect(push.hasDevice(deviceId)).toBe(false);

    page.byId('push-enable').dispatch('click');
    // La question part dans le geste même, pas après une attente.
    expect(browser.calls.permission).toBe(1);
    await waitFor(() => page.byId('device-status').textContent === 'Notifications activées.', 'l’abonnement');
    expect(browser.calls.register).toEqual(['/sw.js']);
    const key = (await push.status(deviceId)).publicKey;
    expect(browser.calls.subscribe).toEqual([{ userVisibleOnly: true, key }]);
    expect(fromBase64Url(key)).toHaveLength(65);
    expect(push.hasDevice(deviceId)).toBe(true);
    expect(page.byId('push-state').textContent).toBe('Notifications activées sur ce téléphone.');
    expect(page.byId('push-enable').hidden).toBe(true);
    expect(page.byId('push-test').hidden).toBe(false);
    expect(page.byId('push-disable').hidden).toBe(false);

    page.byId('push-test').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent.startsWith('Essai envoyé'), 'l’essai');
    expect(sent).toEqual(['https://web.push.apple.com/abonnement-de-la-page']);

    page.byId('push-disable').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent === 'Notifications désactivées.', 'la désactivation');
    expect(browser.calls.unsubscribe).toBe(1);
    expect(push.hasDevice(deviceId)).toBe(false);
    expect(page.byId('push-enable').hidden).toBe(false);
    // Une seule question en tout : la désactivation n'en repose pas.
    expect(browser.calls.permission).toBe(1);
  });

  it('refus : rien n’est enregistré, et la page explique où l’autoriser', async () => {
    const browser = fakeBrowser({ answer: 'denied' });
    const { page, push, deviceId } = await open(browser);
    await waitFor(() => !page.byId('device-entry').hidden, 'l’entrée');
    page.byId('open-device').dispatch('click');
    await waitFor(() => !page.byId('push-enable').hidden, 'le bouton');
    page.byId('push-enable').dispatch('click');
    await waitFor(() => page.byId('device-status').textContent === 'Autorisation non donnée.', 'le refus');
    expect(browser.calls.register).toEqual([]);
    expect(browser.calls.subscribe).toEqual([]);
    expect(push.hasDevice(deviceId)).toBe(false);
    expect(page.byId('push-state').textContent).toBe('Les notifications sont refusées pour Jarvis sur ce téléphone.');
    expect(page.byId('push-help').textContent).toContain('Réglages du téléphone → Notifications → Jarvis');
    expect(page.byId('push-help').textContent).toContain('onglet « Rappels »');
    expect(page.byId('push-enable').hidden).toBe(true);
  });

  it('page ouverte dans Safari (pas sur l’écran d’accueil) : elle le dit et propose l’autre moyen', async () => {
    const browser = fakeBrowser({ unsupported: true, standalone: false });
    const { page } = await open(browser);
    await waitFor(() => !page.byId('device-entry').hidden, 'l’entrée');
    page.byId('open-device').dispatch('click');
    expect(page.byId('push-state').textContent).toBe('Pas de notification possible ici pour l’instant.');
    const help = page.byId('push-help').textContent;
    expect(help).toContain('« Sur l’écran d’accueil »');
    expect(help).toContain('iOS 16.4');
    expect(help).toContain('onglet « Rappels »');
    expect(help).toContain('ntfy');
    expect(page.byId('push-enable').hidden).toBe(true);
    expect(page.byId('push-test').hidden).toBe(true);
  });

  it('téléphone déjà abonné que le PC a oublié : l’abonnement est redit sans rien redemander', async () => {
    const browser = fakeBrowser({ permission: 'granted' });
    // Le téléphone a déjà un abonnement (fait lors d'une visite d'avant).
    await browser.serviceWorker.register('/sw.js');
    const registration = await browser.serviceWorker.ready;
    await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(65) });
    browser.calls.subscribe.length = 0;
    const { page, push, deviceId } = await open(browser);
    await waitFor(() => push.hasDevice(deviceId), 'l’abonnement redit au PC');
    expect(browser.calls.permission).toBe(0);
    page.byId('open-device').dispatch('click');
    await waitFor(() => page.byId('push-state').textContent === 'Notifications activées sur ce téléphone.', 'l’état');
  });

  it('un Jarvis sans les notifications : l’écran n’est pas proposé', async () => {
    const browser = fakeBrowser();
    const { page } = await open(browser, { withPush: false });
    await waitFor(() => page.requests.includes('GET /api/push'), 'la question au PC');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(page.byId('daily-push').hidden).toBe(true);
    expect(browser.calls.permission).toBe(0);
  });
});
