import type { Announcement, SpeakerScreenInfo } from '@jarvis/core';
import type { AnnounceChannel } from '../pensebete/service.js';
import { SPEAKER_SCREEN_ALL, type SpeakerAnnouncement } from './server.js';

/**
 * Bases du quotidien — le canal « enceintes » d'un rappel qui sonne.
 *
 * Une enceinte ne reçoit rien toute seule : c'est elle qui appelle le PC. L'annonce attend donc son
 * prochain appel (`SpeakerServer.announce`) : 5 s au plus avec le programme de la carte qui pose la
 * question `GET /api/speaker/annonce`, 30 s au plus (le signe de vie) avec un programme plus ancien.
 * Si le pont est coupé ou qu'aucune enceinte n'est reliée, rien ne se passe.
 */
export interface SpeakerAnnounceDeps {
  /** Fait sonner et dire l'annonce sur toutes les enceintes reliées. */
  announce(info: SpeakerAnnouncement): number;
  /** Oublie les annonces pas encore parties. */
  quiet(): void;
  /** Écrit sur l'écran des enceintes qui en ont un. Absent : pas d'écran. */
  show?(target: string, info: SpeakerScreenInfo): number;
}

/** Durée d'affichage d'une annonce sur l'écran d'une enceinte. */
export const SPEAKER_ANNOUNCE_SCREEN_SECONDS = 60;

/** Ce que l'écran montre : le texte du rappel, sinon la phrase entière. */
function screenLine(announcement: Announcement): string {
  return announcement.reminder.text || announcement.text;
}

export function speakerAnnounceChannel(deps: SpeakerAnnounceDeps): AnnounceChannel {
  return {
    id: 'enceintes',
    announce(announcement) {
      if (announcement.repeat === 0) {
        deps.show?.(SPEAKER_SCREEN_ALL, { title: announcement.title, line: screenLine(announcement), seconds: SPEAKER_ANNOUNCE_SCREEN_SECONDS });
      }
      // Manqué pendant que le PC était éteint : l'écran seulement, jamais de son. Le PC peut se
      // rallumer la nuit (mise à jour de Windows) et l'enceinte est peut-être dans la chambre.
      if (announcement.missed) return;
      deps.announce({ id: announcement.reminder.id, kind: announcement.reminder.kind, text: announcement.text });
    },
    quiet() {
      deps.quiet();
    },
  };
}
