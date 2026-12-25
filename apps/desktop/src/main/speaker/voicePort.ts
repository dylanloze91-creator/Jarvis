import { speakerVolume } from '@jarvis/core';
import type { TeamSpeakersPort } from '../tools/equipes/enceintes.js';
import type { SpeakerServer } from './server.js';
import type { SpeakerStore } from './store.js';

/** Les outils des enceintes (`tools/equipes/enceintes.ts`) sur le vrai pont. Pont coupé : aucune enceinte. */
export function createSpeakersPort(store: SpeakerStore, server: () => SpeakerServer): TeamSpeakersPort {
  return {
    linked: () =>
      store.enabled && server().running
        ? store
            .speakers()
            .filter((speaker) => !speaker.pending)
            .map(({ id, name, volume, muted, reminders }) => ({ id, name, volume: speakerVolume(volume), muted: muted === true, reminders: reminders === true }))
        : [],
    setVolume: (changes) => store.setVolume(changes),
    setReminders: (id) => store.setReminderSpeaker(id),
    say: (ids, text) => server().say(ids, text),
  };
}
