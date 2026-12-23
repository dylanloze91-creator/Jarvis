import { describe, expect, it } from 'vitest';
import {
  acknowledgeReminders,
  cancelReminders,
  createReminder,
  emptyReminderBook,
  fireDue,
  hushRinging,
  isRingingNow,
  nextWakeAt,
  postponeReminder,
  readReminders,
  reminderBookSchema,
  settleRung,
} from './rappels.js';

/** Mercredi 23 décembre 2026, 14 h. */
const NOW = new Date(2026, 11, 23, 14, 0, 0).getTime();
const MIN = 60_000;
function ids(): () => string {
  let n = 0;
  return () => `r${(n += 1)}`;
}

describe('rappels, minuteurs, réveils', () => {
  it('crée et dit quand ça sonnera', () => {
    const id = ids();
    const timer = createReminder(emptyReminderBook(), { kind: 'minuteur', dueAt: NOW + 10 * MIN, durationMs: 10 * MIN }, NOW, id);
    expect(timer.reply.text).toBe('Minuteur de 10 minutes lancé. Il sonnera à 14 h 10.');
    const reminder = createReminder(timer.book, { kind: 'rappel', dueAt: new Date(2026, 11, 24, 8, 0).getTime(), text: 'sortir les poubelles.' }, NOW, id);
    expect(reminder.reply.text).toBe("D'accord, je te le rappelle demain à 8 h : sortir les poubelles.");
    const soon = createReminder(reminder.book, { kind: 'rappel', dueAt: NOW + 60 * MIN, durationMs: 60 * MIN, text: 'appeler le garage' }, NOW, id);
    expect(soon.reply.text).toBe("D'accord, je te le rappelle dans 1 heure, à 15 h : appeler le garage.");
    const alarm = createReminder(soon.book, { kind: 'reveil', dueAt: new Date(2026, 11, 24, 7, 0).getTime() }, NOW, id);
    expect(alarm.reply.text).toBe('Réveil réglé demain à 7 h.');
    const defaulted = createReminder(alarm.book, { kind: 'rappel', dueAt: new Date(2026, 11, 24, 9, 0).getTime(), text: 'x', defaultedTime: true }, NOW, id);
    expect(defaulted.reply.text).toContain("tu n'as pas dit d'heure");
    expect(createReminder(alarm.book, { kind: 'rappel', dueAt: NOW - 1 }, NOW, id).reply.ok).toBe(false);
    expect(nextWakeAt(alarm.book)).toBe(NOW + 10 * MIN);
    expect(reminderBookSchema.parse(JSON.parse(JSON.stringify(alarm.book)))).toEqual(alarm.book);
    const read = readReminders(alarm.book, undefined, NOW);
    expect(read.text).toContain('Tu en as 4 en attente');
    expect(read.text).toContain('- minuteur de 10 minutes, encore 10 minutes');
    expect(read.text).toContain('- sortir les poubelles, demain à 8 h');
    expect(readReminders(alarm.book, 'reveil', NOW).text).toBe('Tu as un réveil :\n- réveil demain à 7 h');
    expect(readReminders(emptyReminderBook(), undefined, NOW).text).toBe("Tu n'as ni rappel, ni minuteur, ni réveil en attente.");
  });

  it('sonne à l’heure, se répète, puis s’arrête ; « c’est bon » le range', () => {
    const id = ids();
    let book = createReminder(emptyReminderBook(), { kind: 'minuteur', dueAt: NOW + 10 * MIN, durationMs: 10 * MIN, text: 'les pâtes' }, NOW, id).book;
    expect(fireDue(book, NOW + 9 * MIN).announcements).toEqual([]);
    const first = fireDue(book, NOW + 10 * MIN + 500);
    expect(first.announcements).toHaveLength(1);
    expect(first.announcements[0]).toMatchObject({ text: 'Ton minuteur de 10 minutes est terminé : les pâtes.', title: 'Minuteur', missed: false, repeat: 0 });
    book = first.book;
    expect(isRingingNow(book, NOW + 10 * MIN + 600)).toBe(true);
    expect(nextWakeAt(book)).toBe(NOW + 10 * MIN + 500 + 30_000);
    const second = fireDue(book, nextWakeAt(book)!);
    expect(second.announcements[0]).toMatchObject({ repeat: 1 });
    const third = fireDue(second.book, nextWakeAt(second.book)!);
    expect(third.announcements[0]).toMatchObject({ repeat: 2 });
    expect(nextWakeAt(third.book)).toBeNull();
    const ack = acknowledgeReminders(second.book, {}, NOW + 11 * MIN);
    expect(ack.reply).toMatchObject({ ok: true, changed: true });
    expect(ack.book.reminders[0]).toMatchObject({ state: 'fini' });
    expect(nextWakeAt(ack.book)).toBeNull();
    expect(acknowledgeReminders(ack.book, {}, NOW).reply.changed).toBeFalsy();
  });

  it('PC éteint à l’heure prévue : annoncé au rallumage, une fois, comme manqué', () => {
    const id = ids();
    let book = createReminder(emptyReminderBook(), { kind: 'rappel', dueAt: new Date(2026, 11, 24, 8, 0).getTime(), text: 'sortir les poubelles' }, NOW, id).book;
    book = createReminder(book, { kind: 'reveil', dueAt: new Date(2026, 11, 24, 7, 0).getTime() }, NOW, id).book;
    const later = new Date(2026, 11, 24, 10, 30).getTime();
    const fired = fireDue(book, later);
    expect(fired.announcements.map((announcement) => announcement.text)).toEqual([
      "Pendant que le PC était éteint ou en veille, ton réveil de 7 h n'a pas pu sonner.",
      'Pendant que le PC était éteint ou en veille, tu avais un rappel à 8 h : sortir les poubelles.',
    ]);
    expect(fired.announcements.every((announcement) => announcement.missed)).toBe(true);
    expect(fired.announcements[0]!.title).toBe('Réveil manqué');
    // Dit une fois : pas de répétition pour un rattrapage.
    expect(nextWakeAt(fired.book)).toBeNull();
    expect(fireDue(fired.book, later + 5 * MIN).announcements).toEqual([]);
    expect(readReminders(fired.book, undefined, later).text).toContain('2 ont sonné sans réponse');
    // Rangés tout seuls au bout d'un jour.
    expect(settleRung(fired.book, later + 25 * 3600_000).reminders.every((reminder) => reminder.state === 'fini')).toBe(true);
    expect(settleRung(fired.book, later + 3600_000)).toBe(fired.book);
  });

  it('annuler, décaler, se taire', () => {
    const id = ids();
    let book = createReminder(emptyReminderBook(), { kind: 'rappel', dueAt: NOW + 60 * MIN, text: 'appeler le garage' }, NOW, id).book;
    book = createReminder(book, { kind: 'rappel', dueAt: NOW + 120 * MIN, text: 'payer le loyer' }, NOW, id).book;
    expect(cancelReminders(book, { kind: 'rappel' }, NOW).reply.text).toContain('Tu en as 2');
    const cancelled = cancelReminders(book, { kind: 'rappel', query: 'garage' }, NOW);
    expect(cancelled.reply.text).toBe("C'est annulé : appeler le garage, à 15 h.");
    expect(cancelled.book.reminders[0]).toMatchObject({ state: 'annule' });
    expect(cancelReminders(book, { kind: 'minuteur' }, NOW).reply).toMatchObject({ ok: false, text: "Tu n'as pas de minuteur en cours." });
    expect(cancelReminders(book, { kind: 'rappel', all: true }, NOW).book.reminders.every((reminder) => reminder.state === 'annule')).toBe(true);

    const moved = postponeReminder(book, { query: 'garage' }, { byMs: 10 * MIN }, NOW);
    expect(moved.reply.text).toBe("C'est décalé : le rappel « appeler le garage » sonnera à 15 h 10.");
    // Celui qui sonne est réarmé à partir de maintenant.
    const ringing = fireDue(book, NOW + 60 * MIN).book;
    const again = postponeReminder(ringing, {}, { byMs: 5 * MIN }, NOW + 61 * MIN);
    expect(again.book.reminders[0]).toMatchObject({ state: 'attente', dueAt: NOW + 66 * MIN });
    expect(again.reply.text).toBe("C'est décalé : le rappel « appeler le garage » sonnera dans 5 minutes, à 15 h 06.");
    // « Rappelle-le-moi dans dix minutes » juste après « c'est bon ».
    const acked = acknowledgeReminders(ringing, {}, NOW + 61 * MIN).book;
    expect(postponeReminder(acked, {}, { byMs: 10 * MIN }, NOW + 62 * MIN).book.reminders[0]).toMatchObject({ state: 'attente' });
    expect(postponeReminder(emptyReminderBook(), {}, { byMs: MIN }, NOW).reply.ok).toBe(false);

    expect(hushRinging(book)).toBe(book);
    const hushed = hushRinging(ringing);
    expect(hushed.reminders[0]!.nextRingAt).toBeUndefined();
    expect(hushed.reminders[0]!.state).toBe('sonne');
    expect(isRingingNow(hushed, NOW + 62 * MIN)).toBe(true);
    expect(isRingingNow(hushed, NOW + 70 * MIN)).toBe(false);
  });
});
