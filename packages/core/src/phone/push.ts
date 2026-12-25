/**
 * Bases du quotidien — notifications du téléphone (Web Push, RFC 8030 / 8291 / 8292).
 *
 * Ce fichier est pur : la liste fermée des services de notification, la forme d'un abonnement, et
 * ce qu'un rappel devient sur le téléphone. Le chiffrement, les clés et l'envoi vivent dans
 * `apps/desktop/src/main/phone/` (`node:crypto`).
 *
 * Pourquoi une liste fermée : l'adresse d'un abonnement vient du téléphone. Sans contrôle, un
 * téléphone relié pourrait faire appeler au PC n'importe quelle adresse (une machine du réseau de
 * la maison, par exemple). Seuls les services de notification connus sont joints, en `https`.
 */
import { z } from 'zod';
import { describeSize } from '../files/fileRules.js';
import type { Announcement } from '../pensebete/rappels.js';

/**
 * Services de notification acceptés : `exact` = ce nom seulement, `suffix` = ce nom ou un
 * sous-domaine. Apple (Safari, iPhone), Google (Chrome, Android), Mozilla (Firefox), Microsoft (Edge).
 */
export const PUSH_SERVICE_HOSTS: readonly { kind: 'exact' | 'suffix'; host: string; label: string }[] = [
  { kind: 'suffix', host: 'push.apple.com', label: 'Apple' },
  { kind: 'exact', host: 'fcm.googleapis.com', label: 'Google' },
  { kind: 'exact', host: 'jmt17.google.com', label: 'Google' },
  { kind: 'exact', host: 'updates.push.services.mozilla.com', label: 'Mozilla' },
  { kind: 'suffix', host: 'notify.windows.com', label: 'Microsoft' },
];

/** Longueur maximale de l'adresse d'un abonnement. */
export const PUSH_ENDPOINT_MAX = 1_000;

/**
 * Le service de notification de cette adresse, ou `null` si elle est refusée : pas en `https`, port
 * choisi, identifiants dans l'adresse, adresse IP, ou hôte hors de la liste fermée.
 */
export function pushServiceOf(endpoint: string): string | null {
  if (typeof endpoint !== 'string' || endpoint.length > PUSH_ENDPOINT_MAX) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  for (const service of PUSH_SERVICE_HOSTS) {
    if (host === service.host) return service.label;
    if (service.kind === 'suffix' && host.endsWith(`.${service.host}`)) return service.label;
  }
  return null;
}

export function allowedPushEndpoint(endpoint: string): boolean {
  return pushServiceOf(endpoint) !== null;
}

const base64Url = (min: number, max: number) => z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(min).max(max);

/** Ce que `PushSubscription.toJSON()` rend sur le téléphone (seuls ces champs sont lus). */
export const phonePushSubscriptionSchema = z.object({
  endpoint: z.string().min(12).max(PUSH_ENDPOINT_MAX),
  keys: z.object({
    /** Clé publique du téléphone : point P-256 non compressé (65 octets). */
    p256dh: base64Url(80, 100),
    /** Secret d'authentification : 16 octets. */
    auth: base64Url(16, 32),
  }),
});
export type PhonePushSubscription = z.infer<typeof phonePushSubscriptionSchema>;

/** `POST /api/push` : s'abonner, se désabonner, ou demander une notification d'essai. */
export const phonePushRequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('subscribe'), subscription: phonePushSubscriptionSchema }),
  z.object({ action: z.literal('unsubscribe') }),
  z.object({ action: z.literal('test') }),
]);

/** Ce que le téléphone affiche : le titre, le texte, et une étiquette (une notification par rappel). */
export interface PhoneNotification {
  title: string;
  body: string;
  /** Même étiquette = la nouvelle notification remplace l'ancienne. */
  tag: string;
  /** Combien de temps le service de notification garde le message si le téléphone est éteint (secondes). */
  ttlSeconds: number;
  /** Page à ouvrir au toucher (chemin local, jamais une adresse complète). */
  url?: string;
}

/** Un fichier envoyé depuis le PC : son nom et sa taille, jamais son dossier. */
export function phoneFileNotification(file: { id: string; nom: string; taille: number }): PhoneNotification {
  return {
    title: 'Fichier envoyé depuis ton PC',
    body: clip(`${file.nom} (${describeSize(file.taille)})`, PUSH_BODY_MAX),
    tag: `fichier-${file.id}`,
    ttlSeconds: 12 * 3600,
    url: '/#fichiers',
  };
}

export const PUSH_TITLE_MAX = 80;
export const PUSH_BODY_MAX = 300;

/** Durée de garde par sorte : un minuteur périmé n'a plus d'intérêt, un rappel si. */
const PUSH_TTL_SECONDS = { minuteur: 15 * 60, reveil: 60 * 60, rappel: 12 * 3600 } as const;

function clip(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/**
 * La notification d'une annonce de rappel, ou `null` s'il n'y a rien à envoyer : une seule
 * notification par rappel (la première sonnerie), pas une par répétition.
 */
export function phoneNotificationFor(announcement: Announcement): PhoneNotification | null {
  if (announcement.repeat !== 0) return null;
  return {
    title: clip(announcement.title || 'Jarvis', PUSH_TITLE_MAX),
    body: clip(announcement.text, PUSH_BODY_MAX),
    tag: `rappel-${announcement.reminder.id}`.slice(0, 64),
    ttlSeconds: PUSH_TTL_SECONDS[announcement.reminder.kind],
    url: '/#rappels',
  };
}

/** La notification d'essai demandée depuis la page (« Envoyer un essai »). */
export function phoneTestNotification(): PhoneNotification {
  return {
    title: 'Jarvis',
    body: 'Les notifications marchent sur ce téléphone.',
    tag: 'essai',
    ttlSeconds: 5 * 60,
    url: '/',
  };
}

/** Le message envoyé (chiffré) au téléphone : court, lu par le service worker de la page. */
export function pushPayload(notification: PhoneNotification): string {
  return JSON.stringify({
    title: clip(notification.title, PUSH_TITLE_MAX),
    body: clip(notification.body, PUSH_BODY_MAX),
    tag: notification.tag,
    url: notification.url ?? '/',
  });
}
