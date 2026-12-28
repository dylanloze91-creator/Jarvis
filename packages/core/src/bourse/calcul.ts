/**
 * Les chiffres du point de la semaine. Du code, jamais un modèle : chaque nombre vient de la source ou
 * d'une division de deux de ses nombres.
 */
export type ValueKind = 'action' | 'crypto';

/** Une valeur suivie, gardée sur le PC. */
export interface Followed {
  symbol: string;
  /** Le nom dit et affiché. */
  name: string;
  /** Le nom entier chez la source, s'il est différent. */
  official?: string;
  kind: ValueKind;
  /** Un indice (CAC 40) : des points, pas des euros. */
  points?: boolean;
}

/** Une clôture, datée du jour de sa place de cotation (« 2026-12-18 »). */
export interface DayClose {
  day: string;
  close: number;
}

/** Ce que la source dit d'une valeur. */
export interface PriceHistory {
  symbol: string;
  price: number;
  currency: string;
  /** Heure du cours, ISO 8601. */
  asOf: string;
  /** Jour du cours, à l'heure de sa place. */
  day: string;
  /** Écart avec la clôture d'avant, en %. `null` : la source ne le dit pas. */
  dayPercent: number | null;
  /** De la plus ancienne à la plus récente ; un jour sans cours n'y est pas. */
  closes: DayClose[];
}

export function percentBetween(from: number, to: number): number | null {
  return from > 0 && Number.isFinite(from) && Number.isFinite(to) ? ((to - from) / from) * 100 : null;
}

export function dayBefore(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

/** Une clôture de référence plus vieille que cela ne parle plus de « la semaine ». */
const REFERENCE_MAX_DAYS = 12;

export interface WeekMove {
  percent: number;
  /** Le jour de la clôture de départ. */
  since: string;
}

/**
 * La semaine : le dernier cours comparé à la clôture d'il y a sept jours, ou à la dernière d'avant si la
 * bourse était fermée. `null` : pas assez de jours chez la source.
 */
export function weekMove(history: PriceHistory): WeekMove | null {
  const target = dayBefore(history.day, 7);
  const oldest = dayBefore(history.day, REFERENCE_MAX_DAYS);
  const from = history.closes.filter((one) => one.day <= target && one.day >= oldest).at(-1);
  const percent = from ? percentBetween(from.close, history.price) : null;
  return from && percent !== null ? { percent, since: from.day } : null;
}

/** Un cours trop vieux se dit : une action ne cote pas le week-end ni les jours fériés, une crypto toujours. */
export function isOld(history: PriceHistory, kind: ValueKind, now: number): boolean {
  return now - Date.parse(history.asOf) > (kind === 'crypto' ? 2 : 5 * 24) * 3_600_000;
}
