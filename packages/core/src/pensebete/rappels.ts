/**
 * Bases du quotidien — rappels, minuteurs et réveils. Pur : un carnet en entrée, un carnet et une
 * phrase en sortie. L'horloge (quand sonner, quoi rattraper au rallumage) est décidée ici ; le
 * processus principal ne fait qu'attendre et prévenir les canaux (fenêtre, enceintes, téléphone).
 */
import { z } from 'zod';
import { plainOf } from './phrase.js';
import { enumerate, matchScore, type PenseBeteReply } from './taches.js';
import { sayClock, sayDay, sayDuration, sayMoment } from './temps.js';

export const REMINDER_KINDS = ['rappel', 'minuteur', 'reveil'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** `attente` : armé ; `sonne` : a sonné, pas encore vu ; `fini` : vu ; `annule` : annulé (reprenable). */
export const REMINDER_STATES = ['attente', 'sonne', 'fini', 'annule'] as const;
export type ReminderState = (typeof REMINDER_STATES)[number];

export const MAX_REMINDER_TEXT = 200;
/** Rappels, minuteurs et réveils armés en même temps. */
export const MAX_ACTIVE_REMINDERS = 50;
/** Au-delà, les plus anciens finis ou annulés sortent du fichier (ils ont plus de 30 jours ou dépassent ce nombre). */
export const MAX_PAST_REMINDERS = 200;
const TWO_YEARS = 2 * 366 * 24 * 3600 * 1000;
/** Plus tard que cela après l'heure prévue : le PC était éteint ou en veille, c'est un rattrapage. */
export const LATE_AFTER_MS = 90_000;

const reminderSchema = z.object({
  id: z.string().min(1).max(60),
  kind: z.enum(REMINDER_KINDS),
  text: z.string().max(MAX_REMINDER_TEXT),
  createdAt: z.number(),
  dueAt: z.number(),
  state: z.enum(REMINDER_STATES),
  /** Durée demandée (minuteurs). */
  durationMs: z.number().optional(),
  /** Première sonnerie. */
  firedAt: z.number().optional(),
  /** Sonné en retard : le PC était éteint ou en veille à l'heure prévue. */
  missed: z.boolean().optional(),
  /** Nombre d'annonces déjà faites. */
  rings: z.number().optional(),
  /** Prochaine répétition tant que personne n'a répondu. */
  nextRingAt: z.number().optional(),
  doneAt: z.number().optional(),
});
export const reminderBookSchema = z.object({ version: z.literal(1), reminders: z.array(reminderSchema) });

export type Reminder = z.infer<typeof reminderSchema>;
export type ReminderBook = z.infer<typeof reminderBookSchema>;

export interface ReminderOutcome {
  book: ReminderBook;
  reply: PenseBeteReply;
}

export function emptyReminderBook(): ReminderBook {
  return { version: 1, reminders: [] };
}

/** Combien de fois et à quel rythme une annonce se répète tant que personne ne répond. */
export const RING_POLICY: Record<ReminderKind, { max: number; everyMs: number }> = {
  rappel: { max: 2, everyMs: 120_000 },
  minuteur: { max: 3, everyMs: 30_000 },
  reveil: { max: 10, everyMs: 30_000 },
};

const KIND_LABEL: Record<ReminderKind, string> = { rappel: 'rappel', minuteur: 'minuteur', reveil: 'réveil' };

export function kindLabel(kind: ReminderKind, plural = false): string {
  return `${KIND_LABEL[kind]}${plural ? 's' : ''}`;
}

/** Texte d'un rappel dicté : sans espace en trop ni point final. */
export function tidyReminderText(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, ' ').trim().replace(/[\s.;,]+$/u, '').slice(0, MAX_REMINDER_TEXT).trim();
}

function withoutNextRing(reminder: Reminder): Reminder {
  const copy = { ...reminder };
  delete copy.nextRingAt;
  return copy;
}

function active(book: ReminderBook): Reminder[] {
  return book.reminders.filter((reminder) => reminder.state === 'attente');
}

/** Une ligne pour dire un rappel : « appeler le garage, demain à 8 h », « minuteur de 10 minutes, encore 4 minutes ». */
export function describeReminder(reminder: Reminder, now: number): string {
  const due = new Date(reminder.dueAt);
  const current = new Date(now);
  if (reminder.kind === 'minuteur') {
    const name = reminder.durationMs ? `minuteur de ${sayDuration(reminder.durationMs)}` : 'minuteur';
    const label = reminder.text ? `${name} (${reminder.text})` : name;
    return reminder.dueAt > now ? `${label}, encore ${sayDuration(reminder.dueAt - now)}` : `${label}, terminé à ${sayClock(due)}`;
  }
  if (reminder.kind === 'reveil') {
    const label = reminder.text ? `réveil (${reminder.text})` : 'réveil';
    return `${label} ${sayMoment(due, current)}`;
  }
  return `${reminder.text || 'rappel sans texte'}, ${sayMoment(due, current)}`;
}

export function createReminder(
  book: ReminderBook,
  input: { kind: ReminderKind; dueAt: number; text?: string; durationMs?: number; defaultedTime?: boolean },
  now: number,
  makeId: () => string,
): ReminderOutcome & { reminder?: Reminder } {
  const text = tidyReminderText(input.text ?? '');
  if (!Number.isFinite(input.dueAt) || input.dueAt <= now) {
    return { book, reply: { ok: false, text: 'Ce moment est déjà passé. Donne-moi un autre moment.' } };
  }
  if (input.dueAt - now > TWO_YEARS) return { book, reply: { ok: false, text: "C'est trop loin : je garde les rappels jusqu'à deux ans." } };
  if (active(book).length >= MAX_ACTIVE_REMINDERS) {
    return { book, reply: { ok: false, text: `Tu as déjà ${MAX_ACTIVE_REMINDERS} rappels en attente : annules-en un d'abord.` } };
  }
  const reminder: Reminder = {
    id: makeId(),
    kind: input.kind,
    text,
    createdAt: now,
    dueAt: Math.round(input.dueAt),
    state: 'attente',
    ...(input.durationMs ? { durationMs: Math.round(input.durationMs) } : {}),
  };
  const due = new Date(reminder.dueAt);
  const current = new Date(now);
  const sameDay = sayDay(due, current) === "aujourd'hui";
  let said: string;
  if (input.kind === 'minuteur') {
    const length = sayDuration(input.durationMs ?? reminder.dueAt - now);
    said = `Minuteur de ${length} lancé${text ? ` pour ${text}` : ''}. Il sonnera à ${sayClock(due)}.`;
  } else if (input.kind === 'reveil') {
    said = `Réveil réglé ${sameDay ? `aujourd'hui à ${sayClock(due)}` : sayMoment(due, current)}${text ? ` : ${text}` : ''}.`;
  } else {
    const when =
      input.durationMs && input.durationMs < 24 * 3600 * 1000
        ? `dans ${sayDuration(input.durationMs)}, à ${sayClock(due)}`
        : sameDay
          ? `aujourd'hui à ${sayClock(due)}`
          : sayMoment(due, current);
    const chosen = input.defaultedTime ? " (tu n'as pas dit d'heure, j'ai pris celle-là)" : '';
    said = text ? `D'accord, je te le rappelle ${when}${chosen} : ${text}.` : `D'accord, je te préviens ${when}${chosen}.`;
  }
  return { book: { version: 1, reminders: [...book.reminders, reminder] }, reminder, reply: { ok: true, changed: true, text: said } };
}

export interface ReminderSelector {
  id?: string;
  kind?: ReminderKind;
  /** Quelques mots du rappel (« garage »), ou sa durée (« 10 minutes »). */
  query?: string;
  all?: boolean;
}

function matches(reminder: Reminder, selector: ReminderSelector, now: number): boolean {
  if (selector.id) return reminder.id === selector.id;
  if (selector.kind && reminder.kind !== selector.kind) return false;
  if (!selector.query || !selector.query.trim()) return true;
  const about = `${reminder.text} ${reminder.durationMs ? sayDuration(reminder.durationMs) : ''} ${describeReminder(reminder, now)}`;
  const wanted = plainOf(selector.query);
  return matchScore(selector.query, about) > 0 || (wanted.length >= 3 && plainOf(about).includes(wanted));
}

/** Ceux qui sonnent encore (annonce répétée) ou ont sonné sans que personne ne réponde. */
export function ringing(book: ReminderBook): Reminder[] {
  return book.reminders.filter((reminder) => reminder.state === 'sonne');
}

/**
 * Choisit le ou les rappels visés : celui qui sonne d'abord, sinon ceux en attente.
 * Plusieurs possibles sans « tous » : `ambiguous`, la réponse les cite.
 */
function select(book: ReminderBook, selector: ReminderSelector, now: number, pools: ReminderState[][]): { hits: Reminder[]; ambiguous: boolean } {
  for (const states of pools) {
    const hits = book.reminders.filter((reminder) => states.includes(reminder.state) && matches(reminder, selector, now));
    if (hits.length === 0) continue;
    if (selector.all || selector.id || hits.length === 1) return { hits, ambiguous: false };
    return { hits, ambiguous: true };
  }
  return { hits: [], ambiguous: false };
}

function nothing(selector: ReminderSelector): string {
  const what = selector.kind ? kindLabel(selector.kind) : 'rappel, minuteur ni réveil';
  return selector.query ? `Je ne trouve pas de ${what} pour « ${selector.query} ».` : `Tu n'as pas de ${what} en cours.`;
}

function which(hits: Reminder[], now: number): string {
  return `Tu en as ${hits.length} : ${hits.slice(0, 5).map((hit) => describeReminder(hit, now)).join(' ; ')}. Lequel ? Redis-le avec un mot de plus, ou dis « tous ».`;
}

/** Annuler : ce qui sonne est arrêté (`fini`), ce qui attend est annulé (reprenable). */
export function cancelReminders(book: ReminderBook, selector: ReminderSelector, now: number): ReminderOutcome {
  const { hits, ambiguous } = select(book, selector, now, [['sonne'], ['attente']]);
  if (hits.length === 0) return { book, reply: { ok: false, text: nothing(selector) } };
  if (ambiguous) return { book, reply: { ok: false, text: which(hits, now) } };
  const ids = new Set(hits.map((hit) => hit.id));
  const reminders = book.reminders.map((reminder): Reminder => {
    if (!ids.has(reminder.id)) return reminder;
    return { ...withoutNextRing(reminder), state: reminder.state === 'sonne' ? 'fini' : 'annule', doneAt: now };
  });
  const stopped = hits.filter((hit) => hit.state === 'sonne');
  const text =
    stopped.length === hits.length
      ? hits.length === 1
        ? "D'accord, j'arrête."
        : "D'accord, j'arrête tout."
      : hits.length === 1
        ? `C'est annulé : ${describeReminder(hits[0]!, now)}.`
        : `C'est annulé : ${enumerate(hits.slice(0, 6).map((hit) => describeReminder(hit, now)))}.`;
  return { book: { version: 1, reminders }, reply: { ok: true, changed: true, text } };
}

/** « C'est bon », « stop » pendant une sonnerie : tout ce qui sonne est vu. */
export function acknowledgeReminders(book: ReminderBook, selector: ReminderSelector, now: number): ReminderOutcome {
  const hits = ringing(book).filter((reminder) => matches(reminder, selector, now));
  if (hits.length === 0) return { book, reply: { ok: true, text: 'Rien ne sonne.' } };
  const ids = new Set(hits.map((hit) => hit.id));
  const reminders = book.reminders.map((reminder): Reminder => {
    if (!ids.has(reminder.id)) return reminder;
    return { ...withoutNextRing(reminder), state: 'fini', doneAt: now };
  });
  return { book: { version: 1, reminders }, reply: { ok: true, changed: true, text: "D'accord." } };
}

/**
 * Décaler : d'une durée (`byMs`, à partir de l'heure prévue, ou de maintenant si elle est passée)
 * ou à un moment précis (`dueAt`). Un rappel qui vient de sonner est réarmé.
 */
export function postponeReminder(
  book: ReminderBook,
  selector: ReminderSelector & { latest?: boolean; correct?: boolean },
  change: { byMs?: number; dueAt?: number; durationMs?: number },
  now: number,
): ReminderOutcome {
  const recent = (reminder: Reminder): boolean => reminder.state === 'fini' && now - (reminder.doneAt ?? 0) < 15 * 60_000;
  // « Rappelle-le-moi dans dix minutes » juste après avoir dit « c'est bon » : celui qui vient de sonner.
  const last = book.reminders.filter((reminder) => recent(reminder) && matches(reminder, selector, now)).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0];
  const unnamed = !selector.id && !selector.kind && !selector.query;
  let { hits, ambiguous } = select(book, selector, now, [['sonne']]);
  if (hits.length === 0 && unnamed && last) hits = [last];
  if (hits.length === 0) ({ hits, ambiguous } = select(book, selector, now, [['attente']]));
  if (hits.length === 0 && last) {
    hits = [last];
    ambiguous = false;
  }
  if (hits.length === 0) return { book, reply: { ok: false, text: nothing(selector) } };
  if (ambiguous && !selector.all) {
    // Sans précision : le prochain à sonner. Une correction vise le dernier posé.
    hits = [selector.latest ? [...hits].reverse().sort((a, b) => b.createdAt - a.createdAt)[0]! : [...hits].sort((a, b) => a.dueAt - b.dueAt)[0]!];
  }
  const target = hits[0]!;
  const base = target.state === 'attente' && target.dueAt > now ? target.dueAt : now;
  const dueAt = change.dueAt ?? (change.byMs ? base + change.byMs : NaN);
  if (!Number.isFinite(dueAt) || dueAt <= now) return { book, reply: { ok: false, text: 'Ce moment est déjà passé. Donne-moi un autre moment.' } };
  if (dueAt - now > TWO_YEARS) return { book, reply: { ok: false, text: "C'est trop loin : je garde les rappels jusqu'à deux ans." } };
  const moved: Reminder = {
    id: target.id,
    kind: target.kind,
    text: target.text,
    createdAt: target.createdAt,
    dueAt: Math.round(dueAt),
    state: 'attente',
    ...(change.durationMs ?? target.durationMs ? { durationMs: change.durationMs ?? target.durationMs } : {}),
  };
  const reminders = book.reminders.map((reminder) => (reminder.id === target.id ? moved : reminder));
  const due = new Date(moved.dueAt);
  const when = moved.dueAt - now < 3600_000 ? `dans ${sayDuration(moved.dueAt - now)}, à ${sayClock(due)}` : sayMoment(due, new Date(now));
  const name = moved.kind === 'rappel' ? (moved.text ? `le rappel « ${moved.text} »` : 'le rappel') : `le ${kindLabel(moved.kind)}`;
  return { book: { version: 1, reminders }, reply: { ok: true, changed: true, text: `${selector.correct ? "C'est corrigé" : "C'est décalé"} : ${name} sonnera ${when}.` } };
}

export function readReminders(book: ReminderBook, kind: ReminderKind | undefined, now: number): PenseBeteReply {
  const waiting = active(book)
    .filter((reminder) => !kind || reminder.kind === kind)
    .sort((a, b) => a.dueAt - b.dueAt);
  const unseen = ringing(book).filter((reminder) => !kind || reminder.kind === kind);
  const what = kind ? kindLabel(kind) : 'rappel';
  const parts: string[] = [];
  if (unseen.length > 0) {
    parts.push(`${unseen.length === 1 ? 'Un a sonné' : `${unseen.length} ont sonné`} sans réponse : ${unseen.slice(0, 4).map((reminder) => describeReminder(reminder, now)).join(' ; ')}.`);
  }
  if (waiting.length === 0) {
    parts.push(kind ? `Tu n'as pas de ${what} en attente.` : "Tu n'as ni rappel, ni minuteur, ni réveil en attente.");
    return { ok: true, text: parts.join(' ') };
  }
  const head = waiting.length === 1 ? (kind ? `Tu as un ${what}` : 'Tu en as un en attente') : kind ? `Tu as ${waiting.length} ${kindLabel(kind, true)}` : `Tu en as ${waiting.length} en attente`;
  const lines = waiting.map((reminder) => describeReminder(reminder, now));
  parts.push(`${head} :\n${lines.map((line) => `- ${line}`).join('\n')}`);
  const said = lines.slice(0, 5);
  const more = lines.length > 5 ? ' La suite est à l\'écran.' : '';
  const spokenParts = parts.slice(0, -1);
  spokenParts.push(`${head} : ${said.join(' ; ')}.${more}`);
  return { ok: true, text: parts.join('\n'), spoken: spokenParts.join(' ') };
}

/* ------------------------------------------------------------------ */
/* L'horloge : quoi sonner maintenant                                  */
/* ------------------------------------------------------------------ */

export interface Announcement {
  reminder: Reminder;
  /** La phrase à dire et à écrire. */
  text: string;
  /** Titre court (notification, écran). */
  title: string;
  /** L'heure est passée pendant que le PC était éteint ou en veille. */
  missed: boolean;
  /** Première annonce (0) ou répétition (1, 2…). */
  repeat: number;
}

/** La phrase d'une annonce. */
export function announcementText(reminder: Reminder, now: number, missed: boolean): string {
  const due = new Date(reminder.dueAt);
  const current = new Date(now);
  const day = sayDay(due, current);
  const at = day === "aujourd'hui" ? `à ${sayClock(due)}` : `${day} à ${sayClock(due)}`;
  if (missed) {
    const lead = 'Pendant que le PC était éteint ou en veille';
    if (reminder.kind === 'minuteur') {
      return `${lead}, ton minuteur${reminder.durationMs ? ` de ${sayDuration(reminder.durationMs)}` : ''}${reminder.text ? ` (${reminder.text})` : ''} s'est terminé ${at}.`;
    }
    if (reminder.kind === 'reveil') return `${lead}, ton réveil de ${sayClock(due)}${day === "aujourd'hui" ? '' : ` (${day})`} n'a pas pu sonner${reminder.text ? ` : ${reminder.text}` : ''}.`;
    return `${lead}, tu avais un rappel ${at}${reminder.text ? ` : ${reminder.text}` : ''}.`;
  }
  if (reminder.kind === 'minuteur') {
    return `Ton minuteur${reminder.durationMs ? ` de ${sayDuration(reminder.durationMs)}` : ''} est terminé${reminder.text ? ` : ${reminder.text}` : ''}.`;
  }
  if (reminder.kind === 'reveil') return `Il est ${sayClock(current)}, c'est l'heure${reminder.text ? ` : ${reminder.text}` : ' de te réveiller'}.`;
  return reminder.text ? `Rappel : ${reminder.text}.` : "C'est l'heure de ton rappel.";
}

/** Quand le prochain réveil de l'horloge est utile (prochaine échéance ou répétition). `null` : rien n'attend. */
export function nextWakeAt(book: ReminderBook): number | null {
  let next: number | null = null;
  for (const reminder of book.reminders) {
    const at = reminder.state === 'attente' ? reminder.dueAt : reminder.state === 'sonne' ? (reminder.nextRingAt ?? null) : null;
    if (at !== null && (next === null || at < next)) next = at;
  }
  return next;
}

/**
 * Ce qui doit sonner à `now` : les échéances atteintes et les répétitions dues. Rend le carnet à
 * enregistrer et les annonces à faire, les plus anciennes d'abord.
 */
export function fireDue(book: ReminderBook, now: number): { book: ReminderBook; announcements: Announcement[] } {
  const announcements: Announcement[] = [];
  const reminders = book.reminders.map((reminder): Reminder => {
    if (reminder.state === 'attente' && reminder.dueAt <= now) {
      const missed = now - reminder.dueAt > LATE_AFTER_MS;
      const policy = RING_POLICY[reminder.kind];
      // Un rattrapage se dit une fois : inutile de répéter un réveil de la veille.
      const again = !missed && policy.max > 1;
      const fired: Reminder = {
        ...reminder,
        state: 'sonne',
        firedAt: now,
        rings: 1,
        ...(missed ? { missed: true } : {}),
        ...(again ? { nextRingAt: now + policy.everyMs } : {}),
      };
      announcements.push({
        reminder: fired,
        text: announcementText(reminder, now, missed),
        title: missed ? `${kindLabel(reminder.kind)[0]!.toUpperCase()}${kindLabel(reminder.kind).slice(1)} manqué` : `${kindLabel(reminder.kind)[0]!.toUpperCase()}${kindLabel(reminder.kind).slice(1)}`,
        missed,
        repeat: 0,
      });
      return fired;
    }
    if (reminder.state === 'sonne' && reminder.nextRingAt !== undefined && reminder.nextRingAt <= now) {
      const rings = (reminder.rings ?? 1) + 1;
      const policy = RING_POLICY[reminder.kind];
      const rest = withoutNextRing(reminder);
      // Une répétition très en retard (veille) : on ne rattrape pas toute la série.
      const late = now - reminder.nextRingAt > LATE_AFTER_MS;
      const again = !late && rings < policy.max;
      const fired: Reminder = { ...rest, rings, ...(again ? { nextRingAt: now + policy.everyMs } : {}) };
      announcements.push({
        reminder: fired,
        text: announcementText(reminder, now, false),
        title: `${kindLabel(reminder.kind)[0]!.toUpperCase()}${kindLabel(reminder.kind).slice(1)}`,
        missed: false,
        repeat: rings - 1,
      });
      return fired;
    }
    return reminder;
  });
  if (announcements.length === 0) return { book, announcements };
  announcements.sort((a, b) => a.reminder.dueAt - b.reminder.dueAt);
  return { book: { version: 1, reminders }, announcements };
}

/** Garde le fichier borné : les finis et annulés les plus anciens sortent au-delà de `MAX_PAST_REMINDERS`. */
export function pruneReminders(book: ReminderBook): ReminderBook {
  const past = book.reminders.filter((reminder) => reminder.state === 'fini' || reminder.state === 'annule');
  if (past.length <= MAX_PAST_REMINDERS) return book;
  const drop = new Set(
    [...past]
      .sort((a, b) => (a.doneAt ?? a.dueAt) - (b.doneAt ?? b.dueAt))
      .slice(0, past.length - MAX_PAST_REMINDERS)
      .map((reminder) => reminder.id),
  );
  return { version: 1, reminders: book.reminders.filter((reminder) => !drop.has(reminder.id)) };
}

/** Un rappel sonné sans réponse reste visible ce temps-là, puis il est rangé tout seul. */
export const RUNG_KEPT_MS = 24 * 3600 * 1000;
/** Après une sonnerie, « stop » ou « c'est bon » dits seuls lui répondent pendant ce temps-là. */
export const RINGING_WINDOW_MS = 5 * 60_000;

/** Quelque chose sonne-t-il en ce moment (répétition à venir, ou sonnerie toute récente) ? */
export function isRingingNow(book: ReminderBook, now: number): boolean {
  return book.reminders.some(
    (reminder) => reminder.state === 'sonne' && (reminder.nextRingAt !== undefined || now - (reminder.firedAt ?? 0) < RINGING_WINDOW_MS),
  );
}

/** L'utilisateur parle à Jarvis : les répétitions s'arrêtent (le rappel reste « sonné » jusqu'à sa réponse). */
export function hushRinging(book: ReminderBook): ReminderBook {
  if (!book.reminders.some((reminder) => reminder.state === 'sonne' && reminder.nextRingAt !== undefined)) return book;
  return { version: 1, reminders: book.reminders.map((reminder) => (reminder.state === 'sonne' ? withoutNextRing(reminder) : reminder)) };
}

/** Range les rappels sonnés depuis plus d'un jour sans réponse. */
export function settleRung(book: ReminderBook, now: number): ReminderBook {
  const old = (reminder: Reminder): boolean =>
    reminder.state === 'sonne' && reminder.nextRingAt === undefined && now - (reminder.firedAt ?? reminder.dueAt) > RUNG_KEPT_MS;
  if (!book.reminders.some(old)) return book;
  return {
    version: 1,
    reminders: book.reminders.map((reminder): Reminder => (old(reminder) ? { ...reminder, state: 'fini', doneAt: now } : reminder)),
  };
}
