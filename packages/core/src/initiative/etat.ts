/**
 * « Prendre les devants » (outils manquants, lot 6) — un seul endroit décide s'il faut dire quelque
 * chose, quand et comment ; les sources (imprimante, travail de Qwen 4, listes) ne font que donner des
 * nouvelles. Pur, sans modèle : une nouvelle est une phrase écrite d'avance avec ses vraies valeurs.
 *
 * Ici : les réglages, la nuit, et l'état gardé sur le disque (maison ou dehors, nouvelles en attente,
 * trace de ce qui a déjà été dit).
 */
import { z } from 'zod';
import { activeOrchestra } from '../agent/orchestra.js';
import type { Settings } from '../settings.js';

export const INITIATIVE_LEVELS = ['discret', 'normal', 'bavard'] as const;
export type InitiativeLevel = (typeof INITIATIVE_LEVELS)[number];

export const NEWS_SORTS = ['impression', 'travail', 'taches', 'bourse'] as const;
export type NewsSort = (typeof NEWS_SORTS)[number];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Plusieurs nouvelles en dix minutes : une seule prise de parole. */
export const NEWS_GROUP_MS = 10 * MINUTE;
/** Prises de parole par heure, selon le niveau. */
export const NEWS_PER_HOUR: Readonly<Record<InitiativeLevel, number>> = { discret: 1, normal: 3, bavard: 6 };
export const NIGHT_START_DEFAULT = 22;
export const NIGHT_END_DEFAULT = 8;
/** Une phrase dite à la maison juste après « je sors » ne fait pas rentrer : on sort en parlant. */
export const LEAVING_GRACE_MS = 10 * MINUTE;
/** « Bavard » : après ce silence, Jarvis refait le point. */
export const BAVARD_SILENCE_MS = 4 * HOUR;
/** Une journée de Jarvis commence à 4 h : une phrase dite à minuit et demi est encore d'hier. */
const DAY_STARTS_AT = 4;

/** Coupé par défaut, et seulement avec le chef d'orchestre : sinon, le chat d'avant. */
export function initiativeOn(settings: Settings): boolean {
  return settings.initiative?.enabled === true && activeOrchestra(settings) !== null;
}

export function initiativeLevel(settings: Settings): InitiativeLevel {
  return settings.initiative?.level ?? 'normal';
}

/** Cette sorte de nouvelle est-elle voulue ? Les impressions : le réglage de l'atelier 3D, coupé tant qu'il n'est pas demandé. */
export function newsWanted(settings: Settings, sort: NewsSort): boolean {
  if (sort === 'impression') return settings.printer?.announce === true;
  if (sort === 'bourse') return settings.bourse?.report !== false || settings.bourse?.alerts !== false;
  return sort === 'travail' ? settings.initiative?.longWork !== false : settings.initiative?.tasks !== false;
}

export interface Night {
  start: number;
  end: number;
}

export function nightOf(settings: Settings): Night {
  return { start: settings.initiative?.nightStart ?? NIGHT_START_DEFAULT, end: settings.initiative?.nightEnd ?? NIGHT_END_DEFAULT };
}

/** Début et fin égaux : pas de nuit. L'heure est celle du PC, changement d'heure compris. */
export function isNight(now: Date, night: Night): boolean {
  const hour = now.getHours();
  if (night.start === night.end) return false;
  return night.start < night.end ? hour >= night.start && hour < night.end : hour >= night.start || hour < night.end;
}

/** La prochaine fin de nuit. */
export function morningAfter(now: Date, night: Night): Date {
  const morning = new Date(now.getFullYear(), now.getMonth(), now.getDate(), night.end);
  return morning.getTime() > now.getTime() ? morning : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, night.end);
}

const two = (value: number): string => String(value).padStart(2, '0');

/** Le jour d'une phrase (« 2026-12-25 »), et celui d'avant avec `back: 1`. */
export function dayKey(now: Date, back = 0): string {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back - (now.getHours() < DAY_STARTS_AT ? 1 : 0), 12);
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

/** Quand finit la journée en cours (4 h du matin). */
export function endOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getHours() < DAY_STARTS_AT ? 0 : 1), DAY_STARTS_AT);
}

/* ------------------------------------------------------------------ */
/* Gardé sur le disque                                                 */
/* ------------------------------------------------------------------ */

const newsSchema = z.object({
  /** La même nouvelle a toujours le même identifiant : elle ne se dit qu'une fois. */
  id: z.string().min(1).max(200),
  sort: z.enum(NEWS_SORTS),
  at: z.number(),
  expiresAt: z.number(),
  what: z.discriminatedUnion('about', [
    z.object({
      about: z.literal('impression'),
      event: z.enum(['finie', 'ratee', 'en-pause']),
      /** Nom de la pièce, dit à la maison seulement. */
      name: z.string().max(200),
      seconds: z.number(),
      /** Il y a une autre pièce dans la file d'attente. */
      next: z.boolean(),
    }),
    z.object({
      about: z.literal('travail'),
      /** « Qwen 4 » ; `null` : une demande en plusieurs étapes. */
      model: z.string().max(80).nullable(),
      askedAt: z.number(),
      failed: z.boolean(),
    }),
    z.object({
      about: z.literal('alerte'),
      name: z.string().max(120),
      percent: z.number(),
      asOf: z.string().max(40),
    }),
    z.object({
      about: z.literal('point-bourse'),
      headline: z.string().max(400),
      /** Le point entier : écrit dans la fenêtre, jamais lu à voix haute ni envoyé par ntfy. */
      report: z.string().max(8_000),
    }),
  ]),
});
export type News = z.infer<typeof newsSchema>;

export const initiativeStateSchema = z.object({
  version: z.literal(1),
  mode: z.object({ away: z.boolean(), since: z.number() }),
  /** Le dernier message de l'utilisateur, d'où qu'il vienne. */
  heardAt: z.number().nullable(),
  /** Le jour où le point du retour a déjà été fait. */
  returnDay: z.string().max(10).nullable(),
  pending: z.array(newsSchema),
  /** Nouvelles déjà dites : après un redémarrage ou un réveil du PC, aucune ne revient. */
  told: z.array(z.object({ id: z.string().max(200), at: z.number() })),
  /** Heures des dernières prises de parole (le plafond par heure). */
  spokenAt: z.array(z.number()),
  /** La dernière nouvelle dite : « tais-toi avec ça » parle d'elle. */
  last: z.object({ sort: z.enum(NEWS_SORTS), at: z.number() }).nullable(),
  /** Tâches qui traînent déjà citées, et leur jour. */
  stale: z.array(z.object({ id: z.string().max(60), day: z.string().max(10) })),
});
export type InitiativeState = z.infer<typeof initiativeStateSchema>;

export function emptyInitiativeState(now: number): InitiativeState {
  return { version: 1, mode: { away: false, since: now }, heardAt: null, returnDay: null, pending: [], told: [], spokenAt: [], last: null, stale: [] };
}

const PENDING_KEPT = 30;
const TOLD_KEPT = 200;
const STALE_KEPT = 60;

export function trimState(state: InitiativeState, now: number): InitiativeState {
  return {
    ...state,
    pending: state.pending.slice(-PENDING_KEPT),
    told: state.told.slice(-TOLD_KEPT),
    spokenAt: state.spokenAt.filter((at) => at > now - HOUR && at <= now),
    stale: state.stale.slice(-STALE_KEPT),
  };
}
