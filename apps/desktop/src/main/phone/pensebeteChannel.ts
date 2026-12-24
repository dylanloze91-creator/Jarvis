import { phoneNotificationFor, type PhoneNotification } from '@jarvis/core';
import type { AnnounceChannel } from '../pensebete/service.js';

/**
 * Bases du quotidien — le canal « téléphone » d'un rappel qui sonne.
 *
 * Une notification par rappel (la première sonnerie, ou l'annonce d'un rappel manqué), jamais une
 * par répétition. Le canal ne sait pas comment la notification voyage : `notify` est aujourd'hui
 * l'envoi Web Push aux téléphones abonnés (`PhonePush.notifyAll`). Un autre moyen (une appli de
 * notification, par exemple) se branche sans rien défaire : soit en ajoutant son envoi dans
 * `notify`, soit par un canal à lui (`pensebete.addChannel`) qui repart de `phoneNotificationFor`.
 *
 * `quiet` n'existe pas : une notification déjà partie ne se rappelle pas (iOS exige d'ailleurs
 * qu'un message reçu soit toujours montré).
 */
export interface PhoneAnnounceDeps {
  /** Envoie la notification aux téléphones. Ne doit pas lever pour un téléphone injoignable. */
  notify(notification: PhoneNotification): unknown;
}

export function phoneAnnounceChannel(deps: PhoneAnnounceDeps): AnnounceChannel {
  return {
    id: 'telephone',
    async announce(announcement) {
      const notification = phoneNotificationFor(announcement);
      if (notification) await deps.notify(notification);
    },
  };
}
