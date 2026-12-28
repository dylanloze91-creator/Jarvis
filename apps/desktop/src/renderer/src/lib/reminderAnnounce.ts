import type { ReminderKind } from '@jarvis/core';
import type { PenseBeteAnnouncePayload } from '../../../shared/ipc';

/**
 * Ce que fait la fenêtre du PC quand un rappel, un minuteur ou un réveil sonne : une ligne dans la
 * discussion, la sonnerie, puis la phrase dite par la voix de Jarvis. `null` = se taire (« stop »,
 * « c'est bon », rappel décalé ou annulé). Sans son ni voix ici : tout passe par `deps`, pour les essais.
 */
export interface ReminderAnnouncerDeps {
  /** Joue la sonnerie ; la promesse se termine à la fin du son. */
  chime(kind: ReminderKind): Promise<void>;
  stopChime(): void;
  /** Dit la phrase avec la voix réglée (ne fait rien si la voix est coupée). */
  speak(text: string): void;
  stopSpeaking(): void;
  /** Oublie une phrase qui attendait encore la fin d'une dictée. */
  forget?(text: string): void;
  /** Ce que la voix dit en ce moment, ou `null`. */
  speakingText(): string | null;
  /** Écrit la ligne dans la discussion. */
  notice(announcement: PenseBeteAnnouncePayload): void;
}

export interface ReminderAnnouncer {
  handle(announcement: PenseBeteAnnouncePayload | null): void;
}

export function createReminderAnnouncer(deps: ReminderAnnouncerDeps): ReminderAnnouncer {
  /** Change à chaque annonce et à chaque « tais-toi » : une sonnerie finie trop tard ne parle plus. */
  let turn = 0;
  let lastSpoken: string | null = null;
  return {
    handle(announcement) {
      // Lot 6 : une nouvelle déjà dite par une enceinte ou partie sur le téléphone s'écrit, sans couper personne.
      if (announcement?.news === 'muette') return deps.notice(announcement);
      turn += 1;
      const mine = turn;
      if (!announcement) {
        deps.stopChime();
        // On ne coupe que l'annonce : une réponse de Jarvis en cours n'est pas touchée.
        if (lastSpoken !== null && deps.speakingText() === lastSpoken) deps.stopSpeaking();
        if (lastSpoken !== null) deps.forget?.(lastSpoken);
        lastSpoken = null;
        return;
      }
      // Une ligne par rappel, pas une par répétition.
      if (announcement.repeat === 0) deps.notice(announcement);
      const say = (): void => {
        if (mine !== turn) return;
        lastSpoken = announcement.aloud ?? announcement.text;
        deps.speak(lastSpoken);
      };
      // Une nouvelle, ou un rappel manqué pendant que le PC était éteint : la phrase, sans sonnerie.
      if (announcement.missed || announcement.news) {
        say();
        return;
      }
      void deps.chime(announcement.kind).then(say, say);
    },
  };
}
