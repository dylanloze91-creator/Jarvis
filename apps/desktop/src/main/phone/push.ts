import { join } from 'node:path';
import {
  allowedPushEndpoint,
  phoneTestNotification,
  pushPayload,
  pushServiceOf,
  type PhoneNotification,
  type PhonePushSubscription,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';
import { fromBase64Url, generateVapidKeys, sendPush, validVapidKeys, type PushSendResult, type VapidKeys } from './webPush.js';

/**
 * Bases du quotidien — notifications des téléphones reliés.
 *
 * État dans `userData/phone-push.json`, hors de `settings.json` et hors de la sauvegarde : les
 * clés du PC (créées au premier besoin, la clé privée ne quitte jamais le PC) et un abonnement par
 * appareil relié. Un abonnement disparaît avec son appareil, quand le téléphone le demande, ou
 * quand le service de notification répond qu'il n'existe plus.
 */

/**
 * Contact joint à chaque envoi (exigé par Apple : une adresse `https:` ou `mailto:`). C'est la page
 * publique du projet : rien de personnel, ni nom de machine ni adresse du réseau privé.
 */
export const VAPID_SUBJECT = 'https://github.com/dylanloze91-creator/Jarvis';

interface StoredSubscription {
  deviceId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: number;
}

interface PushFile {
  vapid: (VapidKeys & { createdAt: number }) | null;
  subscriptions: StoredSubscription[];
}

function readFileState(raw: unknown): PushFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('phone-push.json : objet attendu');
  const data = raw as { vapid?: unknown; subscriptions?: unknown };
  const keys = data.vapid as Partial<VapidKeys & { createdAt: number }> | null | undefined;
  const vapid =
    keys && typeof keys.publicKey === 'string' && typeof keys.privateKey === 'string' && validVapidKeys(keys as VapidKeys)
      ? { publicKey: keys.publicKey, privateKey: keys.privateKey, createdAt: typeof keys.createdAt === 'number' ? keys.createdAt : 0 }
      : null;
  const subscriptions = Array.isArray(data.subscriptions)
    ? data.subscriptions.filter(
        (entry): entry is StoredSubscription =>
          !!entry &&
          typeof entry === 'object' &&
          typeof (entry as StoredSubscription).deviceId === 'string' &&
          typeof (entry as StoredSubscription).endpoint === 'string' &&
          typeof (entry as StoredSubscription).p256dh === 'string' &&
          typeof (entry as StoredSubscription).auth === 'string' &&
          typeof (entry as StoredSubscription).createdAt === 'number' &&
          // Une adresse hors de la liste fermée n'est pas gardée, même écrite à la main dans le fichier.
          allowedPushEndpoint((entry as StoredSubscription).endpoint),
      )
    : [];
  // Sans les clés du PC, les abonnements ne servent plus à rien (ils sont liés à la clé publique).
  return { vapid, subscriptions: vapid ? subscriptions : [] };
}

const parsePushFile = jsonParser(readFileState);

export class PhonePushStore {
  private state: PushFile = { vapid: null, subscriptions: [] };
  private loaded = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: () => string) {}

  static inUserData(userData: () => string): PhonePushStore {
    return new PhonePushStore(() => join(userData(), 'phone-push.json'));
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    this.state = { vapid: null, subscriptions: [] };
    const read = await readStateFile(this.filePath(), parsePushFile).catch(() => null);
    if (read && (read.status === 'ok' || read.status === 'restored')) this.state = read.value;
    this.loaded = true;
  }

  /** Les clés du PC, créées et écrites au premier besoin. */
  async keys(now = Date.now()): Promise<VapidKeys> {
    await this.load();
    if (!this.state.vapid) {
      this.state = { vapid: { ...generateVapidKeys(), createdAt: now }, subscriptions: [] };
      await this.save();
    }
    return { publicKey: this.state.vapid!.publicKey, privateKey: this.state.vapid!.privateKey };
  }

  has(deviceId: string): boolean {
    return this.state.subscriptions.some((entry) => entry.deviceId === deviceId);
  }

  subscriptions(): readonly StoredSubscription[] {
    return this.state.subscriptions;
  }

  /** Un abonnement par appareil : le nouveau remplace l'ancien. */
  async put(deviceId: string, subscription: PhonePushSubscription, now = Date.now()): Promise<void> {
    await this.keys(now);
    const entry: StoredSubscription = {
      deviceId,
      endpoint: subscription.endpoint,
      p256dh: subscription.keys.p256dh.replace(/=+$/, ''),
      auth: subscription.keys.auth.replace(/=+$/, ''),
      createdAt: now,
    };
    this.state = {
      ...this.state,
      // La même adresse ne sert qu'à un appareil (téléphone relié une seconde fois).
      subscriptions: [...this.state.subscriptions.filter((other) => other.deviceId !== deviceId && other.endpoint !== entry.endpoint), entry],
    };
    await this.save();
  }

  /** Garde seulement les abonnements qui passent le filtre. Rend le nombre retiré. */
  async keep(filter: (entry: StoredSubscription) => boolean): Promise<number> {
    await this.load();
    const kept = this.state.subscriptions.filter(filter);
    const removed = this.state.subscriptions.length - kept.length;
    if (removed === 0) return 0;
    this.state = { ...this.state, subscriptions: kept };
    await this.save();
    return removed;
  }

  private save(): Promise<void> {
    const snapshot = JSON.stringify(this.state, null, 2);
    this.writing = this.writing
      .catch(() => undefined)
      .then(async () => {
        await writeStateFile(this.filePath(), snapshot, { mode: 0o600, parse: parsePushFile });
      });
    return this.writing;
  }
}

export interface PhonePushDeps {
  store: PhonePushStore;
  /** Identifiants des appareils encore reliés : un abonnement sans appareil est retiré. */
  deviceIds: () => string[];
  /** Faux : rien n'est envoyé (accès depuis le téléphone coupé). */
  enabled: () => boolean;
  fetch?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  log?: (line: string) => void;
}

/** Ce que la page du téléphone peut demander : son état, s'abonner, se désabonner, un essai. */
export interface PhonePushBridge {
  status(deviceId: string): Promise<{ publicKey: string; subscribed: boolean }>;
  subscribe(deviceId: string, subscription: PhonePushSubscription): Promise<{ ok: true } | { ok: false; error: string }>;
  unsubscribe(deviceId: string): Promise<void>;
  test(deviceId: string): Promise<{ ok: true } | { ok: false; error: string }>;
  /** Une notification pour ce téléphone seulement (réponse arrivée après coup). Faux : rien n'est parti. */
  notifyDevice?(deviceId: string, notification: PhoneNotification): Promise<boolean>;
}

const REFUSED_ENDPOINT = 'Ce service de notification n’est pas reconnu par Jarvis.';

export class PhonePush implements PhonePushBridge {
  constructor(private readonly deps: PhonePushDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  async status(deviceId: string): Promise<{ publicKey: string; subscribed: boolean }> {
    const keys = await this.deps.store.keys(this.now());
    return { publicKey: keys.publicKey, subscribed: this.deps.store.has(deviceId) };
  }

  /** Vrai si cet appareil reçoit les notifications (pour l'écran des réglages du PC). */
  hasDevice(deviceId: string): boolean {
    return this.deps.store.has(deviceId);
  }

  /** Au moins un téléphone relié peut recevoir une notification. */
  async reachesSomeone(): Promise<boolean> {
    if (!this.deps.enabled()) return false;
    await this.deps.store.load();
    return this.deps.deviceIds().some((id) => this.deps.store.has(id));
  }

  async subscribe(deviceId: string, subscription: PhonePushSubscription): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!allowedPushEndpoint(subscription.endpoint)) return { ok: false, error: REFUSED_ENDPOINT };
    let p256dh: Buffer;
    let auth: Buffer;
    try {
      p256dh = fromBase64Url(subscription.keys.p256dh);
      auth = fromBase64Url(subscription.keys.auth);
    } catch {
      return { ok: false, error: 'Abonnement illisible.' };
    }
    if (p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return { ok: false, error: 'Abonnement illisible.' };
    await this.deps.store.put(deviceId, subscription, this.now());
    this.deps.log?.(`[téléphone] notifications activées pour un appareil (service ${pushServiceOf(subscription.endpoint)})`);
    return { ok: true };
  }

  async unsubscribe(deviceId: string): Promise<void> {
    const removed = await this.deps.store.keep((entry) => entry.deviceId !== deviceId);
    if (removed) this.deps.log?.('[téléphone] notifications désactivées pour un appareil');
  }

  /** L'appareil vient d'être retiré des réglages : son abonnement part avec lui. */
  forgetDevice(deviceId: string): Promise<void> {
    return this.unsubscribe(deviceId);
  }

  async test(deviceId: string): Promise<{ ok: true } | { ok: false; error: string }> {
    const result = await this.sendTo((entry) => entry.deviceId === deviceId, phoneTestNotification());
    const first = result[0];
    if (!first) return { ok: false, error: 'Ce téléphone n’a pas activé les notifications.' };
    if (first.status === 'sent') return { ok: true };
    if (first.status === 'gone') return { ok: false, error: 'L’abonnement de ce téléphone n’existe plus : réactive les notifications.' };
    if (first.status === 'refused') return { ok: false, error: `Le service de notification a refusé l’envoi (code ${first.code}).` };
    if (first.status === 'failed') return { ok: false, error: `Le PC n’a pas pu joindre le service de notification (${first.error}).` };
    return { ok: false, error: REFUSED_ENDPOINT };
  }

  /** Envoie à tous les téléphones abonnés. Rend le nombre d'envois acceptés ; ne lève jamais. */
  async notifyAll(notification: PhoneNotification): Promise<number> {
    if (!this.deps.enabled()) return 0;
    const results = await this.sendTo(() => true, notification);
    return results.filter((result) => result.status === 'sent').length;
  }

  /** Envoie à un seul appareil (réponse tardive du raccourci Siri). Faux si rien n'est parti. */
  async notifyDevice(deviceId: string, notification: PhoneNotification): Promise<boolean> {
    if (!this.deps.enabled()) return false;
    const results = await this.sendTo((entry) => entry.deviceId === deviceId, notification);
    return results.some((result) => result.status === 'sent');
  }

  private async sendTo(filter: (entry: { deviceId: string }) => boolean, notification: PhoneNotification): Promise<PushSendResult[]> {
    const { store } = this.deps;
    await store.load();
    // Un abonnement dont l'appareil n'est plus relié est retiré avant tout envoi.
    const known = new Set(this.deps.deviceIds());
    await store.keep((entry) => known.has(entry.deviceId));
    const targets = store.subscriptions().filter(filter);
    if (targets.length === 0) return [];
    const keys = await store.keys(this.now());
    const payload = pushPayload(notification);
    const results = await Promise.all(
      targets.map((target) =>
        sendPush(target, payload, {
          keys,
          subject: VAPID_SUBJECT,
          ttlSeconds: notification.ttlSeconds,
          ...(this.deps.fetch ? { fetch: this.deps.fetch } : {}),
          ...(this.deps.now ? { now: this.deps.now } : {}),
          ...(this.deps.timeoutMs !== undefined ? { timeoutMs: this.deps.timeoutMs } : {}),
        }),
      ),
    );
    const gone = new Set<string>();
    results.forEach((result, index) => {
      // Le journal ne porte jamais le texte de la notification ni l'adresse de l'abonnement.
      if (result.status === 'gone') {
        gone.add(targets[index]!.endpoint);
        this.deps.log?.(`[téléphone] abonnement de notification retiré : le service ${result.service} ne le connaît plus`);
      } else if (result.status === 'refused') {
        this.deps.log?.(`[téléphone] notification refusée par ${result.service} (code ${result.code}${result.reason ? `, ${result.reason}` : ''})`);
      } else if (result.status === 'failed') {
        this.deps.log?.(`[téléphone] notification non envoyée à ${result.service} : ${result.error}`);
      } else if (result.status === 'blocked') {
        this.deps.log?.(`[téléphone] notification non envoyée : ${result.error}`);
      }
    });
    if (gone.size > 0) await store.keep((entry) => !gone.has(entry.endpoint));
    return results;
  }
}
