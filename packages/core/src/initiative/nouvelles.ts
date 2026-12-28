/**
 * Les nouvelles et la décision de les dire (outils manquants, lot 6). Pur.
 *
 * `decideNews` est la seule à dire « maintenant », « plus tard » ou « jamais ». La nuit, pendant une
 * discussion, moins de dix minutes après la dernière, ou au plafond de l'heure : elles attendent, et
 * arrivent en une seule fois.
 */
import type { PrintEvent } from '../imprimante/suivi.js';
import { printEventSentence } from '../imprimante/suivi.js';
import { alertSentence, type Followed } from '../bourse/index.js';
import { sayMoment } from '../pensebete/temps.js';
import { isNight, morningAfter, NEWS_GROUP_MS, NEWS_PER_HOUR, type InitiativeLevel, type InitiativeState, type News, type NewsSort, type Night } from './etat.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Finie à 23 h, dite à 8 h : la nouvelle tient une nuit, pas deux. */
const NEWS_TTL_MS = 14 * HOUR;
/** Un travail plus court se voit arriver : ce n'est pas une nouvelle. */
export const LONG_WORK_MS = 3 * MINUTE;
/** Pendant une discussion : revenir voir. */
export const NEWS_BUSY_RETRY_MS = 5_000;

/** L'événement de l'imprimante vaut-il une nouvelle ? Commencée, reprise ou annulée : quelqu'un vient de le faire. */
export function printNews(event: PrintEvent, next: boolean, now: number): News | null {
  if (event.kind !== 'finie' && event.kind !== 'ratee' && event.kind !== 'en-pause') return null;
  return {
    id: `impression:${event.kind}:${event.filename.slice(0, 120)}:${Math.round(now / (10 * MINUTE))}`,
    sort: 'impression',
    at: now,
    expiresAt: now + NEWS_TTL_MS,
    what: { about: 'impression', event: event.kind, name: event.filename.slice(0, 200), seconds: Math.round(event.seconds), next: next && event.kind === 'finie' },
  };
}

export interface FinishedWork {
  conversationId: string;
  /** Le modèle qui a travaillé ; `null` : une demande en plusieurs étapes. */
  model: string | null;
  askedAt: number;
  endedAt: number;
  failed: boolean;
}

/** Un travail de plus de trois minutes est fini. */
export function workNews(work: FinishedWork): News | null {
  if (work.endedAt - work.askedAt < LONG_WORK_MS) return null;
  return {
    id: `travail:${work.conversationId}:${work.askedAt}`.slice(0, 200),
    sort: 'travail',
    at: work.endedAt,
    expiresAt: work.endedAt + NEWS_TTL_MS,
    what: { about: 'travail', model: work.model, askedAt: work.askedAt, failed: work.failed },
  };
}

/** Une valeur suivie a beaucoup bougé dans la journée. `id` : une fois par valeur et par jour. */
export function alertNews(value: Followed, alert: { id: string; percent: number }, asOf: string, now: number): News {
  return { id: alert.id, sort: 'bourse', at: now, expiresAt: now + NEWS_TTL_MS, what: { about: 'alerte', name: value.name, percent: alert.percent, asOf } };
}

export function reportNews(day: string, headline: string, report: string, now: number): News {
  return { id: `point-bourse:${day}`, sort: 'bourse', at: now, expiresAt: now + 2 * NEWS_TTL_MS, what: { about: 'point-bourse', headline, report: report.slice(0, 8_000) } };
}

/** La phrase entière, pour la maison. Dite plus tard, elle garde la bonne heure. */
export function newsSentence(news: News, now: Date): string {
  const { what } = news;
  if (what.about === 'impression') return printEventSentence({ kind: what.event, filename: what.name, seconds: what.seconds });
  if (what.about === 'alerte') return alertSentence({ name: what.name }, what.percent, what.asOf, now);
  if (what.about === 'point-bourse') return what.headline;
  const asked = `ce que tu m’as demandé ${sayMoment(new Date(what.askedAt), now)}`;
  if (what.failed) return `${what.model ? `${what.model} s’est` : 'Je me suis'} arrêté avant la fin de ${asked}.`;
  return `${what.model ? `${what.model} a` : 'J’ai'} fini ${asked} : la réponse est dans la discussion.`;
}

/** La même, sans nom de fichier ni contenu : elle passe par un serveur qui n'est pas à lui (ntfy). */
export function neutralSentence(news: News): string {
  const { what } = news;
  if (what.about === 'impression') {
    return what.event === 'finie' ? 'L’impression est finie.' : what.event === 'ratee' ? 'L’impression s’est arrêtée sur une erreur.' : 'L’impression est en pause.';
  }
  if (what.about === 'alerte') return 'Une des valeurs que tu suis a beaucoup bougé.';
  if (what.about === 'point-bourse') return 'Ton point de la semaine est prêt.';
  return what.failed ? 'Le long travail s’est arrêté avant la fin.' : 'C’est prêt : la réponse est dans la discussion.';
}

/** Le « oui » dit aussi que le plateau est vide (`NEXT_PRINT_REQUEST`) : la question doit le demander. */
export const NEXT_PRINT_QUESTION = 'Il y en a une autre dans la file : le plateau est vide et je la lance ?';
/** Une enceinte ne lance jamais d'impression : elle ne pose pas la question. */
export const NEXT_PRINT_SPEAKER = 'Il y en a une autre dans la file : tu peux la lancer depuis le PC ou le téléphone, quand le plateau est vide.';
/** « Oui » vaut cette phrase : l'atelier la connaît, relit la file et montre sa carte. */
export const NEXT_PRINT_REQUEST = 'Le plateau est vide, lance la suivante.';

export interface GroupedNews {
  text: string;
  /** Pour la fenêtre : le point de la semaine y est écrit en entier. */
  written: string;
  neutral: string;
  /** Une question attend un « oui » : la pièce suivante de la file. */
  asks: boolean;
}

/** Plusieurs nouvelles, une seule prise de parole. Trois en toutes lettres, le reste en nombre. */
export function groupNews(news: readonly News[], now: Date): GroupedNews {
  // La question vient en dernier, et une seule fois.
  const next = news.filter((one) => one.what.about === 'impression' && one.what.next).at(-1);
  // Le point de la semaine ne revient pas avant sept jours : il n'est jamais « une autre nouvelle ».
  const rest = news.filter((one) => one !== next);
  const weekly = rest.filter((one) => one.what.about === 'point-bourse');
  const ordered = [...rest.filter((one) => !weekly.includes(one)), ...weekly, ...(next ? [next] : [])];
  const told = ordered.slice(-3);
  const left = ordered.length - told.length;
  const more = left > 0 ? [left === 1 ? 'Et une autre nouvelle.' : `Et ${left} autres nouvelles.`] : [];
  const neutral = [...new Set(told.map(neutralSentence))];
  return {
    text: [...told.map((one) => newsSentence(one, now)), ...more].join(' '),
    written: [...told.map((one) => (one.what.about === 'point-bourse' ? `\n\n${one.what.report}\n\n` : newsSentence(one, now))), ...more]
      .join(' ')
      // Une ligne vide autour du point : sans elle, la phrase d'après se colle à la dernière valeur.
      .replace(/ *\n\n */g, '\n\n')
      .trim(),
    neutral: neutral.join(' '),
    asks: next !== undefined,
  };
}

/** Une nouvelle arrive. Déjà dite ou déjà en attente : rien ne change. La plus récente remplace celle du même sujet. */
export function addNews(state: InitiativeState, news: News): InitiativeState {
  if (state.told.some((one) => one.id === news.id) || state.pending.some((one) => one.id === news.id)) return state;
  const replaces = (one: News): boolean => one.what.about === 'impression' && news.what.about === 'impression' && one.what.event === 'en-pause';
  return { ...state, pending: [...state.pending.filter((one) => !replaces(one)), news] };
}

/** Elle n'intéresse plus personne : l'impression a repris, il a déjà lu la réponse. */
export function dropNews(state: InitiativeState, stale: (news: News) => boolean): InitiativeState {
  const pending = state.pending.filter((one) => !stale(one));
  return pending.length === state.pending.length ? state : { ...state, pending };
}

export interface NewsMoment {
  now: Date;
  level: InitiativeLevel;
  night: Night;
  /** Une discussion, une dictée ou une lecture est en cours. */
  busy: boolean;
  wanted: (sort: NewsSort) => boolean;
}

export type NewsDecision = { kind: 'rien' } | { kind: 'attendre'; until: number } | { kind: 'dire'; news: News[] };

/** Ce qui peut encore se dire : ni périmé, ni coupé dans les réglages. */
export function livingNews(state: InitiativeState, moment: Pick<NewsMoment, 'now' | 'wanted'>): News[] {
  const now = moment.now.getTime();
  return state.pending.filter((one) => one.expiresAt > now && moment.wanted(one.sort));
}

export function decideNews(state: InitiativeState, moment: NewsMoment): NewsDecision {
  const news = livingNews(state, moment);
  if (!news.length) return { kind: 'rien' };
  const now = moment.now.getTime();
  if (isNight(moment.now, moment.night)) return { kind: 'attendre', until: morningAfter(moment.now, moment.night).getTime() };
  // Une horloge reculée (changement d'heure, PC remis à l'heure) ne bloque rien : le futur ne compte pas.
  const spoken = state.spokenAt.filter((at) => at <= now && at > now - HOUR).sort((a, b) => a - b);
  const last = spoken.at(-1);
  if (last !== undefined && now - last < NEWS_GROUP_MS) return { kind: 'attendre', until: last + NEWS_GROUP_MS };
  const cap = NEWS_PER_HOUR[moment.level];
  if (spoken.length >= cap) return { kind: 'attendre', until: spoken[spoken.length - cap]! + HOUR };
  if (moment.busy) return { kind: 'attendre', until: now + NEWS_BUSY_RETRY_MS };
  return { kind: 'dire', news };
}

/** Écrit **avant** de parler : si Jarvis s'arrête au milieu, la nouvelle se perd, elle ne se répète pas. */
export function markTold(state: InitiativeState, news: readonly News[], now: number, how: { aloud: boolean } = { aloud: true }): InitiativeState {
  const ids = new Set(news.map((one) => one.id));
  if (!ids.size) return state;
  return {
    ...state,
    pending: state.pending.filter((one) => !ids.has(one.id)),
    told: [...state.told, ...news.map((one) => ({ id: one.id, at: now }))],
    ...(how.aloud ? { spokenAt: [...state.spokenAt, now] } : {}),
    last: { sort: news.at(-1)!.sort, at: now },
  };
}
