/**
 * Bases du quotidien — les sorties d'un rappel qui sonne (« canaux »).
 *
 * Un canal reçoit chaque annonce (`announce`) et l'ordre de se taire (`quiet`) ; le service
 * (`service.ts`) les appelle tous, et un canal en échec ne gêne pas les autres. Canaux d'aujourd'hui :
 * la fenêtre du PC (ci-dessous) et les enceintes (`speaker/pensebeteChannel.ts`). Le téléphone se branche de
 * la même façon : `pensebete.addChannel({ id: 'telephone', announce, quiet })`.
 */
import type { Announcement } from '@jarvis/core';
import type { PenseBeteAnnouncePayload } from '../../shared/ipc.js';
import type { AnnounceChannel } from './service.js';

/** Ce que la fenêtre reçoit pour une annonce : de quoi sonner, parler et écrire une ligne. */
export function announcePayload(announcement: Announcement): PenseBeteAnnouncePayload {
  return {
    id: announcement.reminder.id,
    kind: announcement.reminder.kind,
    title: announcement.title,
    text: announcement.text,
    missed: announcement.missed,
    repeat: announcement.repeat,
  };
}

export interface WindowChannelDeps {
  /** Envoie l'annonce à la fenêtre (son, voix, ligne à l'écran). */
  send(payload: PenseBeteAnnouncePayload): void;
  /** Dit à la fenêtre de se taire. */
  quiet(): void;
  /**
   * Notification de Windows, pour une fenêtre cachée ou un autre programme au premier plan. Muette :
   * le son vient de la fenêtre. Absent : pas de notification.
   */
  notify?(title: string, body: string): void;
}

/** La fenêtre du PC : son, voix, notification de Windows, ligne dans la discussion. */
export function windowAnnounceChannel(deps: WindowChannelDeps): AnnounceChannel {
  return {
    id: 'fenetre',
    announce(announcement) {
      deps.send(announcePayload(announcement));
      // Une notification par rappel, pas une par répétition.
      if (announcement.repeat === 0) deps.notify?.(announcement.title, announcement.text);
    },
    quiet() {
      deps.quiet();
    },
  };
}
