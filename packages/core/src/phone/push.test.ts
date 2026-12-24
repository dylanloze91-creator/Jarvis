import { describe, expect, it } from 'vitest';
import type { Announcement } from '../pensebete/rappels.js';
import {
  PUSH_BODY_MAX,
  allowedPushEndpoint,
  phoneNotificationFor,
  phonePushRequestSchema,
  phoneTestNotification,
  pushPayload,
  pushServiceOf,
} from './push.js';

const P256DH = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';

function announcement(over: Partial<Announcement> = {}, kind: 'rappel' | 'minuteur' | 'reveil' = 'rappel'): Announcement {
  return {
    reminder: { id: 'r-1', kind, text: 'appeler le garage', dueAt: 1, createdAt: 0, state: 'sonne' } as Announcement['reminder'],
    text: 'Rappel : appeler le garage.',
    title: 'Rappel',
    missed: false,
    repeat: 0,
    ...over,
  };
}

describe('services de notification acceptés', () => {
  it('accepte Apple, Google, Mozilla et Microsoft, en https seulement', () => {
    expect(pushServiceOf('https://web.push.apple.com/QOabc123')).toBe('Apple');
    expect(pushServiceOf('https://api.push.apple.com/3/device/abc')).toBe('Apple');
    expect(pushServiceOf('https://fcm.googleapis.com/fcm/send/abc:def')).toBe('Google');
    expect(pushServiceOf('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe('Mozilla');
    expect(pushServiceOf('https://wns2-par02p.notify.windows.com/w/?token=abc')).toBe('Microsoft');
  });

  it('refuse toute autre adresse : un téléphone relié ne fait pas appeler n’importe quoi au PC', () => {
    for (const endpoint of [
      'http://web.push.apple.com/abc', // pas en https
      'https://192.168.1.1/admin', // une machine de la maison
      'https://127.0.0.1:11434/api/generate', // la boucle locale
      'https://localhost/abc',
      'https://exemple.test/push',
      'https://push.apple.com.exemple.test/abc', // le bon nom en préfixe seulement
      'https://fauxpush.apple.com/abc', // pas un sous-domaine de push.apple.com
      'https://evil-fcm.googleapis.com/abc',
      'https://sub.fcm.googleapis.com/abc', // nom exact seulement
      'https://web.push.apple.com:8443/abc', // port choisi
      'https://user:secret@web.push.apple.com/abc', // identifiants dans l'adresse
      'https://web.push.apple.com.', // rien après le nom
      'ftp://web.push.apple.com/abc',
      'file:///C:/Windows/win.ini',
      'pas une adresse',
      '',
      `https://web.push.apple.com/${'a'.repeat(1_100)}`, // trop longue
    ]) {
      expect(allowedPushEndpoint(endpoint), endpoint).toBe(false);
    }
  });

  it('la casse du nom ne change rien', () => {
    expect(allowedPushEndpoint('https://WEB.PUSH.APPLE.COM/abc')).toBe(true);
  });
});

describe('demandes du téléphone', () => {
  it('lit un abonnement, un désabonnement et une demande d’essai', () => {
    const subscribe = phonePushRequestSchema.safeParse({
      action: 'subscribe',
      subscription: { endpoint: 'https://web.push.apple.com/abc', expirationTime: null, keys: { p256dh: P256DH, auth: AUTH } },
    });
    expect(subscribe.success).toBe(true);
    expect(phonePushRequestSchema.safeParse({ action: 'unsubscribe' }).success).toBe(true);
    expect(phonePushRequestSchema.safeParse({ action: 'test' }).success).toBe(true);
  });

  it('refuse une action inconnue et des clés mal formées', () => {
    expect(phonePushRequestSchema.safeParse({ action: 'envoyer', text: 'x' }).success).toBe(false);
    expect(phonePushRequestSchema.safeParse({ action: 'subscribe' }).success).toBe(false);
    expect(
      phonePushRequestSchema.safeParse({ action: 'subscribe', subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'court', auth: AUTH } } }).success,
    ).toBe(false);
    expect(
      phonePushRequestSchema.safeParse({ action: 'subscribe', subscription: { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: P256DH, auth: 'avec espace !' } } }).success,
    ).toBe(false);
  });
});

describe('ce qu’un rappel devient sur le téléphone', () => {
  it('une notification à la première sonnerie, avec le titre, la phrase et une étiquette par rappel', () => {
    expect(phoneNotificationFor(announcement())).toEqual({
      title: 'Rappel',
      body: 'Rappel : appeler le garage.',
      tag: 'rappel-r-1',
      ttlSeconds: 12 * 3600,
      url: '/#rappels',
    });
  });

  it('rien pour une répétition : une notification par rappel, pas une par sonnerie', () => {
    expect(phoneNotificationFor(announcement({ repeat: 1 }))).toBeNull();
    expect(phoneNotificationFor(announcement({ repeat: 4 }, 'reveil'))).toBeNull();
  });

  it('un rappel manqué pendant que le PC était éteint est envoyé aussi', () => {
    const missed = phoneNotificationFor(announcement({ missed: true, text: 'Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h : appeler le garage.' }));
    expect(missed?.body).toContain('Pendant que le PC était éteint');
  });

  it('un minuteur périmé n’est pas gardé longtemps par le service, un rappel si', () => {
    expect(phoneNotificationFor(announcement({}, 'minuteur'))?.ttlSeconds).toBe(15 * 60);
    expect(phoneNotificationFor(announcement({}, 'reveil'))?.ttlSeconds).toBe(3600);
  });

  it('le message envoyé est court, sur une ligne, et n’ouvre qu’un chemin de la page', () => {
    const long = phoneNotificationFor(announcement({ text: `Rappel :\n${'très long '.repeat(80)}` }))!;
    const payload = JSON.parse(pushPayload(long)) as { title: string; body: string; tag: string; url: string };
    expect(payload.body.length).toBeLessThanOrEqual(PUSH_BODY_MAX);
    expect(payload.body).not.toContain('\n');
    expect(payload.body.endsWith('…')).toBe(true);
    expect(payload.url).toBe('/#rappels');
    expect(Buffer.byteLength(pushPayload(long), 'utf8')).toBeLessThan(2_000);
  });

  it('la notification d’essai ne porte aucune donnée', () => {
    expect(JSON.parse(pushPayload(phoneTestNotification()))).toEqual({
      title: 'Jarvis',
      body: 'Les notifications marchent sur ce téléphone.',
      tag: 'essai',
      url: '/',
    });
  });
});
