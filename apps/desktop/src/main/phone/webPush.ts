import { createCipheriv, createDecipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';
import { pushServiceOf } from '@jarvis/core';

/**
 * Bases du quotidien — envoi d'une notification au téléphone (Web Push), avec `node:crypto` seul.
 *
 * - RFC 8291 : le message est chiffré pour le téléphone (`aes128gcm`). Le service de notification
 *   (Apple, Google…) le transporte sans pouvoir le lire.
 * - RFC 8292 (VAPID) : le PC signe chaque envoi avec sa clé privée ; le téléphone ne reçoit que
 *   les messages signés par la clé publique à laquelle il s'est abonné.
 *
 * Aucune dépendance : pas de bibliothèque `web-push`. Le chiffrement est vérifié contre le vecteur
 * d'essai de la RFC 8291 (annexe A) dans `webPush.test.ts`.
 */

const CURVE = 'prime256v1';
/** Taille d'un enregistrement `aes128gcm` (valeur de la RFC, un seul enregistrement par message). */
const RECORD_SIZE = 4096;
/** Message en clair le plus long accepté : loin sous les 4 096 octets des services de notification. */
export const PUSH_PLAINTEXT_MAX = 3_000;
/** Durée de vie de la signature d'un envoi (Apple refuse plus de 24 h). */
export const VAPID_LIFETIME_SECONDS = 12 * 3600;
/** Délai d'un envoi : au-delà, il est abandonné. */
export const PUSH_SEND_TIMEOUT_MS = 10_000;

export function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

export function fromBase64Url(text: string): Buffer {
  return Buffer.from(text.replace(/=+$/, ''), 'base64url');
}

/** Clés du PC pour signer ses envois. La clé privée ne quitte jamais le PC. */
export interface VapidKeys {
  /** Point P-256 non compressé (65 octets), en base64url : c'est elle que le téléphone reçoit. */
  publicKey: string;
  /** Scalaire privé (32 octets), en base64url. */
  privateKey: string;
}

function leftPad(bytes: Buffer, length: number): Buffer {
  return bytes.length >= length ? bytes : Buffer.concat([Buffer.alloc(length - bytes.length), bytes]);
}

export function generateVapidKeys(): VapidKeys {
  const ecdh = createECDH(CURVE);
  ecdh.generateKeys();
  return { publicKey: toBase64Url(ecdh.getPublicKey()), privateKey: toBase64Url(leftPad(ecdh.getPrivateKey(), 32)) };
}

/** Vrai si ces deux chaînes forment une paire de clés P-256 utilisable. */
export function validVapidKeys(keys: VapidKeys): boolean {
  try {
    const priv = fromBase64Url(keys.privateKey);
    const pub = fromBase64Url(keys.publicKey);
    if (priv.length !== 32 || pub.length !== 65 || pub[0] !== 4) return false;
    const ecdh = createECDH(CURVE);
    ecdh.setPrivateKey(priv);
    return ecdh.getPublicKey().equals(pub);
  } catch {
    return false;
  }
}

/**
 * En-tête `Authorization` d'un envoi (RFC 8292) : un jeton signé ES256 qui nomme le service visé
 * (`aud`), une échéance (`exp`) et un contact (`sub`), suivi de la clé publique du PC.
 */
export function vapidAuthorization(input: { endpoint: string; subject: string; keys: VapidKeys; nowMs: number }): string {
  const pub = fromBase64Url(input.keys.publicKey);
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: toBase64Url(fromBase64Url(input.keys.privateKey)),
      x: toBase64Url(pub.subarray(1, 33)),
      y: toBase64Url(pub.subarray(33, 65)),
    },
  });
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = toBase64Url(
    Buffer.from(
      JSON.stringify({
        aud: new URL(input.endpoint).origin,
        exp: Math.floor(input.nowMs / 1000) + VAPID_LIFETIME_SECONDS,
        sub: input.subject,
      }),
    ),
  );
  const signature = sign('sha256', Buffer.from(`${header}.${claims}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${header}.${claims}.${toBase64Url(signature)}, k=${toBase64Url(pub)}`;
}

function hkdf(ikm: Buffer, salt: Buffer, info: Buffer, length: number): Buffer {
  return Buffer.from(hkdfSync('sha256', ikm, salt, info, length));
}

/** Clé et nonce du contenu (RFC 8291, § 3.4), les mêmes des deux côtés. */
function contentKeys(input: { secret: Buffer; auth: Buffer; salt: Buffer; uaPublic: Buffer; asPublic: Buffer }): { cek: Buffer; nonce: Buffer } {
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'ascii'), input.uaPublic, input.asPublic]);
  const ikm = hkdf(input.secret, input.auth, keyInfo, 32);
  return {
    cek: hkdf(ikm, input.salt, Buffer.from('Content-Encoding: aes128gcm\0', 'ascii'), 16),
    nonce: hkdf(ikm, input.salt, Buffer.from('Content-Encoding: nonce\0', 'ascii'), 12),
  };
}

export interface PushEncryptInput {
  plaintext: Uint8Array;
  /** Clé publique du téléphone (65 octets). */
  p256dh: Uint8Array;
  /** Secret d'authentification du téléphone (16 octets). */
  auth: Uint8Array;
  /** Essais seulement : sel et clé éphémère imposés (vecteur de la RFC). Absents : tirés au hasard. */
  salt?: Uint8Array;
  localPrivateKey?: Uint8Array;
}

/** Le corps `aes128gcm` d'un message : en-tête (sel, taille, clé éphémère) puis le texte chiffré. */
export function encryptPushMessage(input: PushEncryptInput): Buffer {
  const plaintext = Buffer.from(input.plaintext);
  const uaPublic = Buffer.from(input.p256dh);
  const auth = Buffer.from(input.auth);
  if (plaintext.length > PUSH_PLAINTEXT_MAX) throw new Error('message trop long pour une notification');
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('clé du téléphone invalide');
  if (auth.length !== 16) throw new Error('secret du téléphone invalide');
  const salt = input.salt ? Buffer.from(input.salt) : randomBytes(16);
  if (salt.length !== 16) throw new Error('sel invalide');
  const ecdh = createECDH(CURVE);
  if (input.localPrivateKey) ecdh.setPrivateKey(Buffer.from(input.localPrivateKey));
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  // Lève une erreur si la clé du téléphone n'est pas un point de la courbe.
  const secret = ecdh.computeSecret(uaPublic);
  const { cek, nonce } = contentKeys({ secret, auth, salt, uaPublic, asPublic });
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  // 0x02 : fin du dernier (et seul) enregistrement.
  const encrypted = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header[20] = asPublic.length;
  return Buffer.concat([header, asPublic, encrypted]);
}

/**
 * Le chemin inverse, tel que le téléphone le fait. Sert aux essais (aller-retour, faux service de
 * notification) : Jarvis ne déchiffre jamais rien en fonctionnement.
 */
export function decryptPushMessage(input: { body: Uint8Array; privateKey: Uint8Array; auth: Uint8Array }): Buffer {
  const body = Buffer.from(input.body);
  if (body.length < 21 + 65 + 17) throw new Error('message trop court');
  const salt = body.subarray(0, 16);
  const keyLength = body[20]!;
  const asPublic = body.subarray(21, 21 + keyLength);
  const encrypted = body.subarray(21 + keyLength);
  const ecdh = createECDH(CURVE);
  ecdh.setPrivateKey(Buffer.from(input.privateKey));
  const secret = ecdh.computeSecret(asPublic);
  const { cek, nonce } = contentKeys({ secret, auth: Buffer.from(input.auth), salt, uaPublic: ecdh.getPublicKey(), asPublic });
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(encrypted.subarray(encrypted.length - 16));
  const record = Buffer.concat([decipher.update(encrypted.subarray(0, encrypted.length - 16)), decipher.final()]);
  // Retire le remplissage : des zéros éventuels puis le délimiteur 0x02.
  let end = record.length - 1;
  while (end >= 0 && record[end] === 0) end -= 1;
  if (end < 0 || record[end] !== 2) throw new Error('délimiteur absent');
  return record.subarray(0, end);
}

/** L'abonnement d'un téléphone, tel qu'il est gardé sur le PC. */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushSendResult =
  /** Le service de notification a accepté le message. */
  | { status: 'sent'; service: string }
  /** L'abonnement n'existe plus (404 ou 410) : à retirer. */
  | { status: 'gone'; service: string }
  /** Le service a refusé (signature, quota…) : l'abonnement est gardé. */
  | { status: 'refused'; service: string; code: number; reason: string }
  /** Pas de réponse (réseau, délai). */
  | { status: 'failed'; service: string; error: string }
  /** Adresse hors de la liste fermée, ou abonnement illisible : rien n'est envoyé. */
  | { status: 'blocked'; error: string };

export interface PushSendOptions {
  keys: VapidKeys;
  /** Contact du serveur d'application (`mailto:` ou `https:`), exigé par Apple. */
  subject: string;
  ttlSeconds: number;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
}

/** Raison donnée par le service (« BadJwtToken »…), réduite à quelques caractères sûrs pour le journal. */
function refusalReason(text: string): string {
  try {
    const data = JSON.parse(text) as { reason?: unknown; message?: unknown };
    const raw = typeof data.reason === 'string' ? data.reason : typeof data.message === 'string' ? data.message : '';
    return raw.replace(/[^A-Za-z0-9 _.-]/g, '').slice(0, 80);
  } catch {
    return '';
  }
}

/**
 * Envoie un message chiffré à un abonnement. Ne lève jamais : le résultat dit ce qui s'est passé.
 * L'adresse est revérifiée ici (liste fermée, `https`) et une redirection est une erreur : le
 * service ne peut pas faire suivre l'appel du PC vers une autre adresse.
 */
export async function sendPush(target: PushTarget, payload: string, options: PushSendOptions): Promise<PushSendResult> {
  const service = pushServiceOf(target.endpoint);
  if (!service) return { status: 'blocked', error: 'adresse de notification refusée' };
  let body: Buffer;
  let authorization: string;
  try {
    body = encryptPushMessage({ plaintext: Buffer.from(payload, 'utf8'), p256dh: fromBase64Url(target.p256dh), auth: fromBase64Url(target.auth) });
    authorization = vapidAuthorization({ endpoint: target.endpoint, subject: options.subject, keys: options.keys, nowMs: (options.now ?? Date.now)() });
  } catch (error) {
    return { status: 'blocked', error: error instanceof Error ? error.message : String(error) };
  }
  try {
    const response = await (options.fetch ?? fetch)(target.endpoint, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(Math.max(0, Math.round(options.ttlSeconds))),
        Urgency: 'high',
      },
      // Copie dans un tampon à soi : `fetch` veut des octets, pas une vue sur la réserve de Node.
      body: new Uint8Array(body),
      redirect: 'error',
      signal: AbortSignal.timeout(options.timeoutMs ?? PUSH_SEND_TIMEOUT_MS),
    });
    if (response.status >= 200 && response.status < 300) return { status: 'sent', service };
    if (response.status === 404 || response.status === 410) return { status: 'gone', service };
    const reason = refusalReason(await response.text().catch(() => ''));
    return { status: 'refused', service, code: response.status, reason };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    return { status: 'failed', service, error: name === 'TimeoutError' || name === 'AbortError' ? 'délai dépassé' : 'service injoignable' };
  }
}
