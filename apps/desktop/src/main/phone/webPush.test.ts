import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  PUSH_PLAINTEXT_MAX,
  VAPID_LIFETIME_SECONDS,
  decryptPushMessage,
  encryptPushMessage,
  fromBase64Url,
  generateVapidKeys,
  sendPush,
  toBase64Url,
  validVapidKeys,
  vapidAuthorization,
  type PushTarget,
} from './webPush.js';

/**
 * Chiffrement des notifications (RFC 8291) et signature des envois (RFC 8292), avec `node:crypto`
 * seul. Le vecteur d'essai est celui de la RFC 8291, annexe A, relu sur rfc-editor.org le
 * 24 décembre 2026 : mêmes entrées, même résultat à l'octet près.
 */
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  header: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  ciphertext: '8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ',
};

/** Un faux téléphone : sa paire de clés et son secret, comme `PushSubscription` les donne. */
function fakePhone(endpoint = 'https://web.push.apple.com/abonnement-essai') {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const target: PushTarget = { endpoint, p256dh: toBase64Url(ecdh.getPublicKey()), auth: toBase64Url(auth) };
  return { target, privateKey: ecdh.getPrivateKey(), auth };
}

describe('chiffrement d’une notification (RFC 8291)', () => {
  it('donne exactement le résultat de l’annexe A de la RFC', () => {
    const body = encryptPushMessage({
      plaintext: Buffer.from(RFC.plaintext, 'utf8'),
      p256dh: fromBase64Url(RFC.uaPublic),
      auth: fromBase64Url(RFC.auth),
      salt: fromBase64Url(RFC.salt),
      localPrivateKey: fromBase64Url(RFC.asPrivate),
    });
    const expected = Buffer.concat([fromBase64Url(RFC.header), fromBase64Url(RFC.ciphertext)]);
    expect(fromBase64Url(RFC.header)).toHaveLength(86);
    expect(body.equals(expected)).toBe(true);
    // La clé éphémère de l'en-tête est bien la clé publique du serveur de la RFC.
    expect(toBase64Url(body.subarray(21, 86))).toBe(RFC.asPublic);
  });

  it('le téléphone de la RFC relit le message', () => {
    const body = Buffer.concat([fromBase64Url(RFC.header), fromBase64Url(RFC.ciphertext)]);
    const clear = decryptPushMessage({ body, privateKey: fromBase64Url(RFC.uaPrivate), auth: fromBase64Url(RFC.auth) });
    expect(clear.toString('utf8')).toBe(RFC.plaintext);
  });

  it('aller-retour avec des clés tirées au hasard, accents compris', () => {
    const phone = fakePhone();
    const text = JSON.stringify({ title: 'Rappel', body: 'Rappel : appeler le garage à 8 h, côté « entrée ».' });
    const body = encryptPushMessage({ plaintext: Buffer.from(text, 'utf8'), p256dh: fromBase64Url(phone.target.p256dh), auth: phone.auth });
    expect(decryptPushMessage({ body, privateKey: phone.privateKey, auth: phone.auth }).toString('utf8')).toBe(text);
    // Le texte n'apparaît pas en clair dans ce qui part sur Internet.
    expect(body.toString('latin1')).not.toContain('garage');
    // Deux envois du même texte ne se ressemblent pas (sel et clé éphémère neufs).
    const again = encryptPushMessage({ plaintext: Buffer.from(text, 'utf8'), p256dh: fromBase64Url(phone.target.p256dh), auth: phone.auth });
    expect(again.equals(body)).toBe(false);
  });

  it('un autre téléphone, ou un mauvais secret, ne relit rien', () => {
    const phone = fakePhone();
    const other = fakePhone();
    const body = encryptPushMessage({ plaintext: Buffer.from('secret', 'utf8'), p256dh: fromBase64Url(phone.target.p256dh), auth: phone.auth });
    expect(() => decryptPushMessage({ body, privateKey: other.privateKey, auth: phone.auth })).toThrow();
    expect(() => decryptPushMessage({ body, privateKey: phone.privateKey, auth: randomBytes(16) })).toThrow();
  });

  it('refuse une clé de téléphone qui n’en est pas une, un secret trop court, un message trop long', () => {
    const phone = fakePhone();
    const key = fromBase64Url(phone.target.p256dh);
    expect(() => encryptPushMessage({ plaintext: Buffer.from('x'), p256dh: key.subarray(0, 40), auth: phone.auth })).toThrow(/clé du téléphone/);
    expect(() => encryptPushMessage({ plaintext: Buffer.from('x'), p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]), auth: phone.auth })).toThrow();
    expect(() => encryptPushMessage({ plaintext: Buffer.from('x'), p256dh: key, auth: Buffer.alloc(8) })).toThrow(/secret du téléphone/);
    expect(() => encryptPushMessage({ plaintext: Buffer.alloc(PUSH_PLAINTEXT_MAX + 1), p256dh: key, auth: phone.auth })).toThrow(/trop long/);
  });
});

describe('clés et signature du PC (RFC 8292)', () => {
  it('crée une paire de clés P-256 utilisable, différente à chaque fois', () => {
    const keys = generateVapidKeys();
    expect(fromBase64Url(keys.publicKey)).toHaveLength(65);
    expect(fromBase64Url(keys.privateKey)).toHaveLength(32);
    expect(validVapidKeys(keys)).toBe(true);
    expect(generateVapidKeys().privateKey).not.toBe(keys.privateKey);
    expect(validVapidKeys({ publicKey: keys.publicKey, privateKey: generateVapidKeys().privateKey })).toBe(false);
    expect(validVapidKeys({ publicKey: 'abc', privateKey: 'def' })).toBe(false);
  });

  it('signe un jeton que la clé publique vérifie, pour le bon service, avec une échéance courte', () => {
    const keys = generateVapidKeys();
    const nowMs = Date.UTC(2026, 11, 24, 8, 0, 0);
    const header = vapidAuthorization({ endpoint: 'https://web.push.apple.com/abc/def', subject: 'https://exemple.test/jarvis', keys, nowMs });
    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(fromBase64Url(head!).toString('utf8'))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(fromBase64Url(claims!).toString('utf8'))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: Math.floor(nowMs / 1000) + VAPID_LIFETIME_SECONDS,
      sub: 'https://exemple.test/jarvis',
    });
    // Apple refuse une échéance à plus de 24 h.
    expect(VAPID_LIFETIME_SECONDS).toBeLessThanOrEqual(24 * 3600);
    const pub = fromBase64Url(keys.publicKey);
    const publicKey = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: toBase64Url(pub.subarray(1, 33)), y: toBase64Url(pub.subarray(33, 65)) } });
    expect(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, fromBase64Url(signature!))).toBe(true);
    // La clé privée n'est nulle part dans l'en-tête.
    expect(header).not.toContain(keys.privateKey);
  });
});

/**
 * Faux service de notification, sur un vrai port local. L'envoi vise toujours une adresse `https`
 * de la liste fermée : le `fetch` des essais ne fait que la détourner vers ce port.
 */
interface Received {
  path: string;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

let servers: Server[] = [];
afterEach(async () => {
  await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  servers = [];
});

async function fakePushService(reply: { status: number; body?: string; delayMs?: number }) {
  const received: Received[] = [];
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      received.push({ path: req.url ?? '', headers: req.headers, body: Buffer.concat(chunks) });
      setTimeout(() => {
        res.writeHead(reply.status, { 'Content-Type': 'application/json' });
        res.end(reply.body ?? '');
      }, reply.delayMs ?? 0);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  const port = (server.address() as AddressInfo).port;
  const calls: string[] = [];
  const viaLocal: typeof fetch = (input, init) => {
    const url = new URL(String(input));
    calls.push(url.origin);
    return fetch(`http://127.0.0.1:${port}${url.pathname}${url.search}`, init);
  };
  return { received, calls, fetch: viaLocal };
}

describe('envoi à un service de notification', () => {
  const keys = generateVapidKeys();
  const options = { keys, subject: 'https://exemple.test/jarvis', ttlSeconds: 900 };

  it('poste le message chiffré avec les en-têtes attendus ; le téléphone le relit', async () => {
    const service = await fakePushService({ status: 201 });
    const phone = fakePhone('https://web.push.apple.com/abonnement-essai');
    const payload = JSON.stringify({ title: 'Minuteur', body: 'Ton minuteur de 10 minutes est terminé.' });
    const result = await sendPush(phone.target, payload, { ...options, fetch: service.fetch });
    expect(result).toEqual({ status: 'sent', service: 'Apple' });
    expect(service.calls).toEqual(['https://web.push.apple.com']);
    expect(service.received).toHaveLength(1);
    const call = service.received[0]!;
    expect(call.path).toBe('/abonnement-essai');
    expect(call.headers['content-encoding']).toBe('aes128gcm');
    expect(call.headers['content-type']).toBe('application/octet-stream');
    expect(call.headers.ttl).toBe('900');
    expect(call.headers.urgency).toBe('high');
    expect(String(call.headers.authorization)).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=/);
    expect(String(call.headers.authorization)).toContain(`k=${keys.publicKey}`);
    expect(call.body.toString('latin1')).not.toContain('minuteur');
    expect(decryptPushMessage({ body: call.body, privateKey: phone.privateKey, auth: phone.auth }).toString('utf8')).toBe(payload);
  });

  it('404 ou 410 : l’abonnement n’existe plus', async () => {
    for (const status of [404, 410]) {
      const service = await fakePushService({ status });
      expect(await sendPush(fakePhone().target, '{}', { ...options, fetch: service.fetch })).toEqual({ status: 'gone', service: 'Apple' });
    }
  });

  it('un refus garde son code et une raison courte, sans rien d’autre', async () => {
    const service = await fakePushService({ status: 403, body: JSON.stringify({ reason: 'BadJwtToken', detail: '<script>x</script>' }) });
    expect(await sendPush(fakePhone().target, '{}', { ...options, fetch: service.fetch })).toEqual({
      status: 'refused',
      service: 'Apple',
      code: 403,
      reason: 'BadJwtToken',
    });
    const odd = await fakePushService({ status: 429, body: 'pas du JSON' });
    expect(await sendPush(fakePhone().target, '{}', { ...options, fetch: odd.fetch })).toEqual({ status: 'refused', service: 'Apple', code: 429, reason: '' });
  });

  it('un service qui ne répond pas est abandonné au bout du délai', async () => {
    const service = await fakePushService({ status: 201, delayMs: 800 });
    const result = await sendPush(fakePhone().target, '{}', { ...options, fetch: service.fetch, timeoutMs: 60 });
    expect(result).toEqual({ status: 'failed', service: 'Apple', error: 'délai dépassé' });
  });

  it('une adresse hors de la liste fermée n’est jamais appelée', async () => {
    let called = 0;
    const spy: typeof fetch = async () => {
      called += 1;
      return new Response('', { status: 201 });
    };
    for (const endpoint of ['https://192.168.1.1/admin', 'http://web.push.apple.com/abc', 'https://exemple.test/push', 'http://127.0.0.1:11434/api/generate']) {
      const result = await sendPush(fakePhone(endpoint).target, '{}', { ...options, fetch: spy });
      expect(result.status, endpoint).toBe('blocked');
    }
    expect(called).toBe(0);
  });

  it('une clé de téléphone illisible ne part pas', async () => {
    let called = 0;
    const spy: typeof fetch = async () => {
      called += 1;
      return new Response('', { status: 201 });
    };
    const result = await sendPush({ endpoint: 'https://web.push.apple.com/abc', p256dh: 'AAAA', auth: 'AAAA' }, '{}', { ...options, fetch: spy });
    expect(result.status).toBe('blocked');
    expect(called).toBe(0);
  });

  it('l’envoi interdit les redirections : le service ne peut pas faire suivre l’appel ailleurs', async () => {
    let seen: RequestInit | undefined;
    const spy: typeof fetch = async (_input, init) => {
      seen = init;
      return new Response('', { status: 201 });
    };
    await sendPush(fakePhone().target, '{}', { ...options, fetch: spy });
    expect(seen?.redirect).toBe('error');
    expect(seen?.method).toBe('POST');
  });
});
