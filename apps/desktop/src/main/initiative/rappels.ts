/**
 * Les rappels quand il est dehors (outils manquants, lot 6) : rien sur les enceintes, une notification
 * sur le téléphone. La fenêtre du PC ne change pas. À la maison, tout est comme avant.
 */
import type { PhoneNotification } from '@jarvis/core';
import type { AnnounceChannel } from '../pensebete/service.js';

/** Par ntfy, le texte du rappel ne part pas : ce serveur n'est pas à l'utilisateur. */
export const NEUTRAL_REMINDER = 'Un rappel sonne : son texte est dans Jarvis.';

export function homeOnly(channel: AnnounceChannel, away: () => boolean): AnnounceChannel {
  return { ...channel, announce: (announcement) => (away() ? undefined : channel.announce(announcement)) };
}

/**
 * La page du téléphone d'abord : son message est chiffré et porte le texte entier. ntfy seulement
 * dehors, et seulement si aucun téléphone ne l'a reçu : jamais deux notifications.
 */
export function phoneReminder(deps: {
  push(notification: PhoneNotification): Promise<number>;
  ntfy(text: string): Promise<unknown>;
  away(): boolean;
}): (notification: PhoneNotification) => Promise<void> {
  return async (notification) => {
    const received = await deps.push(notification).catch(() => 0);
    if (!received && deps.away()) await deps.ntfy(NEUTRAL_REMINDER);
  };
}
