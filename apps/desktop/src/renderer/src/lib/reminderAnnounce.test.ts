import { describe, expect, it } from 'vitest';
import type { PenseBeteAnnouncePayload } from '../../../shared/ipc';
import { createReminderAnnouncer } from './reminderAnnounce';

function setup() {
  const log: string[] = [];
  let speaking: string | null = null;
  let endChime: (() => void) | null = null;
  const announcer = createReminderAnnouncer({
    chime: (kind) => {
      log.push(`sonnerie:${kind}`);
      return new Promise((resolve) => {
        endChime = resolve;
      });
    },
    stopChime: () => log.push('sonnerie coupée'),
    speak: (text) => {
      speaking = text;
      log.push(`dit:${text}`);
    },
    stopSpeaking: () => {
      speaking = null;
      log.push('voix coupée');
    },
    speakingText: () => speaking,
    notice: (announcement) => log.push(`ligne:${announcement.title}`),
  });
  return {
    announcer,
    log,
    finishChime: async () => {
      endChime?.();
      await Promise.resolve();
      await Promise.resolve();
    },
    setSpeaking: (text: string | null) => {
      speaking = text;
    },
  };
}

const RAPPEL: PenseBeteAnnouncePayload = { id: 'r1', kind: 'rappel', title: 'Rappel', text: 'Rappel : appeler le garage.', missed: false, repeat: 0 };

describe('un rappel sonne dans la fenêtre du PC', () => {
  it('une ligne, la sonnerie, puis la phrase une fois la sonnerie finie', async () => {
    const { announcer, log, finishChime } = setup();
    announcer.handle(RAPPEL);
    expect(log).toEqual(['ligne:Rappel', 'sonnerie:rappel']);
    await finishChime();
    expect(log).toEqual(['ligne:Rappel', 'sonnerie:rappel', 'dit:Rappel : appeler le garage.']);
  });

  it('une répétition sonne et parle encore, sans nouvelle ligne', async () => {
    const { announcer, log, finishChime } = setup();
    announcer.handle({ ...RAPPEL, kind: 'minuteur', repeat: 2 });
    await finishChime();
    expect(log).toEqual(['sonnerie:minuteur', 'dit:Rappel : appeler le garage.']);
  });

  it('manqué pendant que le PC était éteint : la ligne et la phrase, sans sonnerie', () => {
    const { announcer, log } = setup();
    announcer.handle({ ...RAPPEL, missed: true, text: 'Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h.' });
    expect(log).toEqual(['ligne:Rappel', 'dit:Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h.']);
  });

  it('« tais-toi » pendant la sonnerie : elle est coupée et la phrase n’est jamais dite', async () => {
    const { announcer, log, finishChime } = setup();
    announcer.handle(RAPPEL);
    announcer.handle(null);
    await finishChime();
    expect(log).toEqual(['ligne:Rappel', 'sonnerie:rappel', 'sonnerie coupée']);
  });

  it('« tais-toi » pendant la phrase : la voix est coupée ; une réponse de Jarvis en cours ne l’est pas', async () => {
    const first = setup();
    first.announcer.handle(RAPPEL);
    await first.finishChime();
    first.announcer.handle(null);
    expect(first.log.at(-1)).toBe('voix coupée');

    const second = setup();
    second.announcer.handle(RAPPEL);
    await second.finishChime();
    second.setSpeaking('Il est 15 heures.');
    second.announcer.handle(null);
    expect(second.log).not.toContain('voix coupée');
    // Sans annonce avant, « tais-toi » ne coupe rien non plus.
    const third = setup();
    third.setSpeaking('Il est 15 heures.');
    third.announcer.handle(null);
    expect(third.log).toEqual(['sonnerie coupée']);
  });
});
