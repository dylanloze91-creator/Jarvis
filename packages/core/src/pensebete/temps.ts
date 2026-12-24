/**
 * Bases du quotidien — lire un moment dans une phrase dictée : « dans une heure », « demain à 8 h »,
 * « dix minutes », « lundi soir », « à midi et demi ». Sans modèle, sur la forme simple de la phrase
 * (`toPhrase`). La lecture des dates de Google (`google/dates.ts`) ne convenait pas : elle ne connaît
 * ni les durées, ni les nombres en lettres, ni une heure dite sans jour. Elle n'est pas modifiée.
 */
import { NUMBER_SOURCE, readNumber } from './phrase.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Un nombre sans « et » ni « cent » (les minutes d'une heure). */
const SMALL_NUMBER =
  '(?:\\d{1,2}|(?:(?:un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante)(?: |\\b))+)';
const UNIT = '(?:heures?|h|minutes?|min|mins|mn|secondes?|sec|s|jours?|semaines?)';
const DURATION_ONE = `(?:\\d+ ?h ?\\d{1,2}\\b|(?:(?:une|1) )?demi heure|(?:(?:un|1) )?quart d heure|trois quarts d heure|${NUMBER_SOURCE} ?${UNIT}\\b)`;
/** Une durée entière : « 1 heure 30 », « une minute trente », « dix minutes », « 2h15 », « une heure et demie ». */
export const DURATION_SOURCE = `${DURATION_ONE}(?: (?:et )?(?:${DURATION_ONE}|demie?\\b|quart\\b|${SMALL_NUMBER}(?! ?${UNIT}\\b)))*`;

const UNIT_MS: Array<[RegExp, number, number]> = [
  // unité, durée, durée de l'unité juste en dessous (« 1 heure 30 » = 30 minutes)
  [/^(?:heures?|h)$/, HOUR, MINUTE],
  [/^(?:minutes?|min|mins|mn)$/, MINUTE, SECOND],
  [/^(?:secondes?|sec|s)$/, SECOND, 0],
  [/^jours?$/, DAY, HOUR],
  [/^semaines?$/, 7 * DAY, DAY],
];

/** Lit une durée entière. `null` : ce n'en est pas une. */
export function readDuration(text: string): number | null {
  let rest = text.trim();
  let total = 0;
  let last = 0; // durée de la dernière unité lue
  let below = 0; // durée de l'unité juste en dessous
  let seen = false;
  const eat = (pattern: RegExp): RegExpExecArray | null => {
    const match = pattern.exec(rest);
    if (match) rest = rest.slice(match[0].length).trimStart();
    return match;
  };
  while (rest) {
    let match: RegExpExecArray | null;
    if ((match = eat(/^(\d+) ?h ?(\d{1,2})\b/))) {
      total += Number(match[1]) * HOUR + Number(match[2]) * MINUTE;
      last = MINUTE;
      below = SECOND;
    } else if (eat(/^(?:(?:une|1) )?demi heure\b/)) {
      total += 30 * MINUTE;
      last = MINUTE;
      below = SECOND;
    } else if (eat(/^trois quarts d heure\b/)) {
      total += 45 * MINUTE;
      last = MINUTE;
      below = SECOND;
    } else if (eat(/^(?:(?:un|1) )?quart d heure\b/)) {
      total += 15 * MINUTE;
      last = MINUTE;
      below = SECOND;
    } else if ((match = eat(new RegExp(`^(?:et )?(${NUMBER_SOURCE}) ?(${UNIT})\\b`)))) {
      const value = readNumber(match[1]!.trim());
      const unit = UNIT_MS.find(([pattern]) => pattern.test(match![2]!));
      if (value === null || !unit) return null;
      total += value * unit[1];
      last = unit[1];
      below = unit[2];
    } else if (last && eat(/^et demie?\b/)) {
      total += last / 2;
    } else if (last && eat(/^et quart\b/)) {
      total += last / 4;
    } else if (below && (match = eat(new RegExp(`^(?:et )?(${SMALL_NUMBER})`)))) {
      const value = readNumber(match[1]!.trim());
      if (value === null) return null;
      total += value * below;
      below = 0;
    } else {
      return null;
    }
    seen = true;
  }
  return seen && total > 0 ? Math.round(total) : null;
}

export interface WhenOptions {
  /**
   * Comment lire « 8 heures » dit sans « dans » ni « à » : une durée (minuteur), une heure
   * d'horloge (réveil), ou rien (rappel : il faut « dans » ou « à »).
   */
  bare?: 'duree' | 'heure' | 'aucun';
}

export interface WhenFound {
  at: Date;
  /** `duree` : « dans 10 minutes » ; `heure` : une heure dite ; `jour` : un jour sans heure dite. */
  kind: 'duree' | 'heure' | 'jour';
  /** La durée dite (minuteurs). */
  durationMs?: number;
  /** L'heure n'a pas été dite : Jarvis en a pris une (« demain » → 9 h, « ce soir » → 19 h). */
  defaultedTime: boolean;
  /** Le moment est déjà passé (« aujourd'hui à 8 h » dit l'après-midi). */
  past: boolean;
  /** Morceaux de la phrase qui disent le moment, à retirer du texte du rappel. */
  spans: Array<[number, number]>;
}

const DAYPART = '(?:matin|midi|apres midi|aprem|soir|nuit)';
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const DAY_PATTERN = new RegExp(
  `(?:^| )(?<lead>(?:pour |des |a partir de |d ici )?)(?<day>aujourd hui|ce matin|ce midi|cet apres midi|cette apres midi|cet aprem|ce soir|cette nuit|` +
    `apres demain(?: ${DAYPART})?|demain(?: ${DAYPART})?|` +
    `(?:${WEEKDAYS.join('|')})(?: prochain)?(?: ${DAYPART})?|` +
    `le (?:\\d{1,2}|premier|1er) (?:${MONTHS.join('|')})|la semaine prochaine)(?= |$)`,
);
const PART_HOUR: Record<string, number> = { matin: 8, midi: 12, 'apres midi': 14, aprem: 14, soir: 19, nuit: 22 };
/** Heure prise quand seul le jour est dit (« rappelle-moi demain de… »). */
export const DEFAULT_REMINDER_HOUR = 9;

const TIME_PATTERN = new RegExp(
  `(?:^| )(?<prep>(?:a|vers|pour|des|avant|sur les coups de) )?(?:(?<noon>midi|minuit)|(?<h>${SMALL_NUMBER}) ?(?:heures?|h|:) ?(?<m>${SMALL_NUMBER})?)` +
    `(?<tail> ?et demie?\\b| ?et quart\\b| ?moins le quart\\b| ?moins (?:${SMALL_NUMBER}))?` +
    '(?<suffix> (?:du matin|du mat|du soir|de l apres midi|de l aprem))?(?= |$)',
  'g',
);

interface DayFound { start: number; end: number; date: Date; part: string | null; today: boolean }
interface TimeFound { start: number; end: number; hour: number; minute: number; evening: boolean; prep: boolean }

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function findDay(plain: string, now: Date): DayFound | null {
  const match = DAY_PATTERN.exec(plain);
  if (!match?.groups) return null;
  const text = match.groups.day!;
  const start = match.index + (match[0].startsWith(' ') ? 1 : 0);
  const end = match.index + match[0].length;
  const today = startOfDay(now);
  const partMatch = new RegExp(`(${DAYPART})$`).exec(text);
  let part: string | null = partMatch ? partMatch[1]! : null;
  let date = today;
  let isToday = false;
  if (/^(?:aujourd hui|ce |cet |cette (?:apres midi|nuit))/.test(text)) {
    isToday = true;
    if (text === 'aujourd hui') part = null;
  } else if (text.startsWith('apres demain')) date = addDays(today, 2);
  else if (text.startsWith('demain')) date = addDays(today, 1);
  else if (text === 'la semaine prochaine') date = addDays(today, 7);
  else if (text.startsWith('le ')) {
    const parts = /^le (\d{1,2}|premier|1er) (\w+)$/.exec(text);
    const dayNumber = parts ? (/^\d+$/.test(parts[1]!) ? Number(parts[1]) : 1) : 1;
    const month = parts ? MONTHS.indexOf(parts[2]!) : -1;
    if (month < 0 || dayNumber < 1 || dayNumber > 31) return null;
    date = new Date(now.getFullYear(), month, dayNumber);
    if (date.getTime() < today.getTime()) date = new Date(now.getFullYear() + 1, month, dayNumber);
  } else {
    const weekday = WEEKDAYS.findIndex((name) => text.startsWith(name));
    if (weekday < 0) return null;
    const ahead = (weekday - now.getDay() + 7) % 7;
    date = addDays(today, ahead);
    isToday = ahead === 0; // « lundi à 18 h » dit un lundi matin : aujourd'hui si l'heure est à venir, sinon dans 7 jours
    if (/ prochain/.test(text) && ahead === 0) {
      date = addDays(today, 7);
      isToday = false;
    }
  }
  return { start, end, date, part, today: isToday };
}

function findTime(plain: string, accept: (found: { start: number; end: number; prep: boolean }) => boolean): TimeFound | null {
  TIME_PATTERN.lastIndex = 0;
  for (let match = TIME_PATTERN.exec(plain); match; match = TIME_PATTERN.exec(plain)) {
    const groups = match.groups ?? {};
    const start = match.index + (match[0].startsWith(' ') ? 1 : 0);
    const end = match.index + match[0].length;
    // Rester sur la même espace pour la recherche suivante.
    TIME_PATTERN.lastIndex = Math.max(match.index + 1, end);
    const prep = Boolean(groups.prep);
    if (!accept({ start, end, prep })) continue;
    let hour: number;
    let minute = 0;
    if (groups.noon) hour = groups.noon === 'midi' ? 12 : 0;
    else {
      const value = readNumber((groups.h ?? '').trim());
      if (value === null || value > 24) continue;
      hour = value === 24 ? 0 : value;
      if (groups.m) {
        const minutes = readNumber(groups.m.trim());
        if (minutes === null || minutes > 59) continue;
        minute = minutes;
      }
    }
    const tail = (groups.tail ?? '').trim();
    if (tail.startsWith('et demi')) minute = 30;
    else if (tail === 'et quart') minute = 15;
    else if (tail === 'moins le quart') {
      hour = (hour + 23) % 24;
      minute = 45;
    } else if (tail.startsWith('moins ')) {
      const less = readNumber(tail.slice(6).trim());
      if (less !== null && less > 0 && less < 60) {
        hour = (hour + 23) % 24;
        minute = 60 - less;
      }
    }
    const suffix = (groups.suffix ?? '').trim();
    let evening = false;
    if (suffix === 'du soir' || suffix.startsWith('de l apre')) {
      evening = true;
      if (hour < 12) hour += 12;
    } else if (suffix.startsWith('du mat') && hour === 12) hour = 0;
    return { start, end, hour, minute, evening, prep };
  }
  return null;
}

const DURATION_PATTERN = new RegExp(`(?:^| )(?<pre>(?:dans|d ici|apres|pendant|pour|de|sur|a) )?(?<dur>${DURATION_SOURCE})(?= |$)`, 'g');

function findDuration(plain: string, bare: boolean): { start: number; end: number; ms: number; days: boolean } | null {
  DURATION_PATTERN.lastIndex = 0;
  for (let match = DURATION_PATTERN.exec(plain); match; match = DURATION_PATTERN.exec(plain)) {
    const start = match.index + (match[0].startsWith(' ') ? 1 : 0);
    const end = match.index + match[0].length;
    DURATION_PATTERN.lastIndex = Math.max(match.index + 1, end);
    const pre = (match.groups?.pre ?? '').trim();
    const sure = pre === 'dans' || pre === 'd ici';
    if (!sure && !bare) continue;
    const text = match.groups?.dur ?? '';
    const ms = readDuration(text);
    if (ms === null) continue;
    return { start, end, ms, days: /\b(?:jours?|semaines?)\b/.test(text) };
  }
  return null;
}

/** Cherche un moment dans la forme simple d'une phrase. `null` : aucun. */
export function findWhen(plain: string, now: Date, options: WhenOptions = {}): WhenFound | null {
  const bare = options.bare ?? 'aucun';
  const duration = findDuration(plain, bare === 'duree');
  if (duration && !duration.days) {
    return {
      at: new Date(now.getTime() + duration.ms),
      kind: 'duree',
      durationMs: duration.ms,
      defaultedTime: false,
      past: false,
      spans: [[duration.start, duration.end]],
    };
  }
  const day = duration ? null : findDay(plain, now);
  const anchor = duration ?? day;
  const time = findTime(plain, ({ start, end, prep }) => {
    if (duration && start >= duration.start && end <= duration.end) return false;
    if (prep || bare === 'heure') return true;
    // Sans « à » : seulement collée au jour (« demain 8 h », « 8 h demain »).
    return Boolean(anchor) && (start === anchor!.end + 1 || end + 1 === anchor!.start || start === anchor!.end || end === anchor!.start);
  });
  if (!duration && !day && !time) return null;

  const spans: Array<[number, number]> = [];
  if (duration) spans.push([duration.start, duration.end]);
  if (day) spans.push([day.start, day.end]);
  if (time) spans.push([time.start, time.end]);
  spans.sort((a, b) => a[0] - b[0]);

  let date = startOfDay(now);
  let explicitDay = false;
  let today = true;
  if (duration) {
    date = addDays(date, Math.round(duration.ms / DAY));
    explicitDay = true;
    today = false;
  } else if (day) {
    date = day.date;
    explicitDay = true;
    today = day.today;
  }

  let hour: number;
  let minute = 0;
  let defaultedTime = false;
  if (time) {
    hour = time.hour;
    minute = time.minute;
    // « ce soir à 8 h », « demain après-midi à 3 h »
    if (day?.part && (day.part === 'soir' || day.part === 'apres midi' || day.part === 'aprem') && hour < 12 && !time.evening) hour += 12;
    if (day?.part === 'nuit' && hour >= 6 && hour < 12) hour += 12;
  } else if (day?.part) {
    hour = PART_HOUR[day.part] ?? DEFAULT_REMINDER_HOUR;
    defaultedTime = day.part !== 'midi';
  } else if (duration) {
    // « dans deux jours » : à la même heure qu'aujourd'hui.
    hour = now.getHours();
    minute = now.getMinutes();
  } else {
    hour = DEFAULT_REMINDER_HOUR;
    defaultedTime = true;
  }

  let at = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute, 0, 0);
  let past = false;
  if (at.getTime() <= now.getTime()) {
    if (!explicitDay) at = new Date(at.getTime() + DAY);
    else if (today && day && WEEKDAYS.some((name) => plain.slice(day.start, day.end).includes(name))) {
      at = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7, hour, minute, 0, 0);
    } else if (today && time && time.hour < 12 && !time.evening && at.getTime() + 12 * HOUR > now.getTime() && !day?.part) {
      // « aujourd'hui à 8 h » dit l'après-midi : 20 h.
      at = new Date(at.getTime() + 12 * HOUR);
    } else if (today && defaultedTime) {
      // « aujourd'hui », « ce matin » sans heure, et l'heure par défaut est passée : dans une heure.
      at = new Date(now.getTime() + HOUR);
    } else past = true;
  }
  return { at, kind: time ? 'heure' : 'jour', defaultedTime, past, spans };
}

/* ------------------------------------------------------------------ */
/* Dire un moment ou une durée                                         */
/* ------------------------------------------------------------------ */

function plural(value: number, word: string): string {
  return `${value} ${word}${value > 1 ? 's' : ''}`;
}

/** « 10 minutes », « 1 heure 30 », « 45 secondes », « 2 jours ». */
export function sayDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / SECOND));
  if (seconds < 60) return plural(seconds, 'seconde');
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return rest && minutes < 10 ? `${plural(minutes, 'minute')} ${rest}` : plural(Math.round(seconds / 60), 'minute');
  }
  if (seconds < 86_400) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    if (minutes === 60) return plural(hours + 1, 'heure');
    return minutes ? `${plural(hours, 'heure')} ${String(minutes).padStart(2, '0')}` : plural(hours, 'heure');
  }
  const days = Math.floor(seconds / 86_400);
  const hours = Math.round((seconds % 86_400) / 3600);
  return hours ? `${plural(days, 'jour')} et ${plural(hours, 'heure')}` : plural(days, 'jour');
}

/** « 8 h », « 15 h 42 », « midi », « minuit ». */
export function sayClock(date: Date): string {
  const hour = date.getHours();
  const minute = date.getMinutes();
  if (minute === 0 && hour === 12) return 'midi';
  if (minute === 0 && hour === 0) return 'minuit';
  return minute ? `${hour} h ${String(minute).padStart(2, '0')}` : `${hour} h`;
}

const WEEKDAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTH_NAMES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « aujourd'hui », « demain », « hier », « lundi », « le 3 janvier ». */
export function sayDay(date: Date, now: Date): string {
  const days = Math.round((startOfDay(date).getTime() - startOfDay(now).getTime()) / DAY);
  if (days === 0) return "aujourd'hui";
  if (days === 1) return 'demain';
  if (days === -1) return 'hier';
  if (days > 1 && days < 7) return WEEKDAY_NAMES[date.getDay()]!;
  const dayNumber = date.getDate() === 1 ? '1er' : String(date.getDate());
  const year = date.getFullYear() === now.getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `le ${dayNumber} ${MONTH_NAMES[date.getMonth()]!}${year}`;
}

/** « à 15 h 42 » (le jour même), « demain à 8 h », « lundi à 9 h », « le 3 janvier à midi ». */
export function sayMoment(date: Date, now: Date): string {
  const clock = sayClock(date);
  const at = `à ${clock}`;
  const day = sayDay(date, now);
  return day === "aujourd'hui" ? at : `${day} ${at}`;
}
