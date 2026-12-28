/**
 * Yahoo Finance, sans clé : trouver une valeur par son nom, lire son cours et ses clôtures. Rien d'autre
 * que le nom demandé ou le symbole ne part.
 */
import { listedInParis } from '../market/chooseListing.js';
import { dayBefore, percentBetween, type DayClose, type Followed, type PriceHistory } from './calcul.js';
import { knownValues, valueKey } from './connues.js';
import { knownCrypto } from './cryptos.js';

const TIMEOUT_MS = 10_000;

export interface MarketSourceOptions {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

async function readJson(url: URL, options: MarketSourceOptions): Promise<unknown> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await (options.fetchImpl ?? fetch)(url, {
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; Jarvis/1.0)' },
  });
  if (!response.ok) throw new Error(`Yahoo Finance a répondu HTTP ${response.status}.`);
  return response.json();
}

interface Candidate {
  symbol: string;
  shortname?: string;
  longname?: string;
  quoteType?: string;
  exchange?: string;
  exchDisp?: string;
}

const KINDS = new Set(['EQUITY', 'ETF', 'INDEX', 'CRYPTOCURRENCY']);
/** La forme de la société ne la désigne pas : « Airbus SE » et « AIRBUS » sont la même. */
const LEGAL = /(?<=\S)[ ,]+(?:s\.? ?a\.?|s\.? ?e\.?|n\.? ?v\.?|a\.? ?g\.?|p\.? ?l\.? ?c\.?|inc\.?|corp\.?|corporation|co\.?|company|ltd\.?|limited|societe europeenne|societe anonyme|(?:societe )?en commandite par actions|aktiengesellschaft|incorporated|com|group|groupe|holdings?)$/;
const LEAD = /^(?:the |l'|la |le |compagnie (?:generale )?(?:des etablissements |de |des )?)/;

export function companyKey(name: string): string {
  // Les formes à points (« S.A. », « Amazon.com ») d'abord.
  let key = valueKey(name.replace(/\b(?:S\.A\.|S\.E\.|N\.V\.)/gi, (form) => form.replace(/\./g, '')).replace(/,/g, ' '));
  for (let turn = 0; turn < 4; turn += 1) {
    const next = key.replace(LEGAL, '').replace(/[ ,.]+$/, '');
    if (next === key) break;
    key = next;
  }
  const short = key.replace(LEAD, '');
  return short.length > 1 ? short : key;
}

function shown(name: string): string {
  const cut = name.replace(/\s+/g, ' ').trim().split(/ - |,/)[0]!.trim();
  const bare = cut.replace(/^(?:The |Compagnie (?:Générale )?(?:des Établissements |de |des )?)/, '');
  const kept = bare.replace(/(?:[ ,]+(?:S\.?A\.?|S\.?E\.?|N\.?V\.?|AG|PLC|Plc|Inc\.?|Corp\.?|Corporation|Company|Co\.|Ltd\.?|Limited|Société (?:anonyme|européenne|en commandite par actions)))+$/, '').trim() || cut;
  // « AIRBUS » se lit « Airbus » ; « LVMH » ou « BNP » restent des sigles.
  return kept.replace(/\p{Lu}{5,}/gu, (word) => word[0]! + word.slice(1).toLowerCase()).slice(0, 80);
}

export type FoundValue =
  | { kind: 'trouve'; value: Followed; exact: boolean }
  /** Plusieurs valeurs portent ce nom : à lui de choisir. */
  | { kind: 'choix'; values: Followed[] }
  | { kind: 'rien' };

/**
 * Une même société cotée sur dix places n'est pas une ambiguïté : Paris d'abord, puis la première que donne
 * la source. Deux sociétés différentes qui commencent par ce nom en sont une, sauf si l'une le porte exactement.
 */
export function chooseValue(name: string, candidates: readonly Candidate[]): FoundValue {
  const asked = companyKey(name);
  const groups = new Map<string, Candidate[]>();
  for (const one of candidates) {
    if (!one.symbol || !KINDS.has(one.quoteType ?? '')) continue;
    const full = one.longname ?? one.shortname ?? '';
    const names = [companyKey(full), companyKey(one.shortname ?? '')];
    const symbol = one.symbol.toUpperCase() === name.trim().toUpperCase();
    // « Tokenized Stock », « 3x Leverage… » : un produit dérivé, pas la société.
    if (!symbol && /\btokeni[sz]ed\b|\b\d+x\b/i.test(full)) continue;
    const starts = names.some((key) => ` ${key} `.includes(` ${asked} `));
    if (!symbol && !starts) continue;
    const key = names.includes(asked) ? asked : names[0] || one.symbol;
    groups.set(key, [...(groups.get(key) ?? []), one]);
  }
  const value = (group: readonly Candidate[]): Followed => {
    const chosen = group.find((one) => one.symbol.startsWith('^')) ?? group.find(listedInParis) ?? group[0]!;
    return {
      symbol: chosen.symbol,
      name: shown(chosen.shortname && /^\p{Lu}{2,5}$/u.test(chosen.shortname) ? chosen.shortname : (chosen.longname ?? chosen.shortname ?? chosen.symbol)),
      kind: chosen.quoteType === 'CRYPTOCURRENCY' ? 'crypto' : 'action',
      ...(chosen.quoteType === 'INDEX' ? { points: true } : {}),
    };
  };
  const same = groups.get(asked) ?? null;
  if (same) return { kind: 'trouve', value: value(same), exact: true };
  // Une société passe avant les fonds qui portent son nom.
  const firms = [...groups.values()].filter((group) => group.some((one) => one.quoteType === 'EQUITY'));
  const all = (firms.length ? firms : [...groups.values()]).map(value);
  if (!all.length) return { kind: 'rien' };
  return all.length === 1 ? { kind: 'trouve', value: all[0]!, exact: all[0]!.symbol.toUpperCase() === name.trim().toUpperCase() } : { kind: 'choix', values: all.slice(0, 3) };
}

export async function findValue(name: string, options: MarketSourceOptions = {}): Promise<FoundValue> {
  const crypto = knownCrypto(name);
  if (crypto) return { kind: 'trouve', value: { ...crypto, kind: 'crypto' }, exact: true };
  const known = knownValues(name);
  if (known.length) return known.length === 1 ? { kind: 'trouve', value: known[0]!, exact: true } : { kind: 'choix', values: known };
  const url = new URL('https://query2.finance.yahoo.com/v1/finance/search');
  // Avec un accent, la source ne trouve pas « L'Oréal ».
  url.searchParams.set('q', name.normalize('NFD').replace(/\p{M}/gu, ''));
  url.searchParams.set('quotesCount', '10');
  url.searchParams.set('newsCount', '0');
  const payload = (await readJson(url, options)) as { quotes?: Candidate[] } | null;
  const found = chooseValue(name, Array.isArray(payload?.quotes) ? payload.quotes : []);
  // Une crypto hors de la liste : la même en euros.
  if (found.kind === 'trouve' && found.value.kind === 'crypto') {
    return { ...found, value: { ...found.value, symbol: found.value.symbol.replace(/-[A-Z]{3}$/, '-EUR'), name: found.value.name.replace(/ (?:USD|EUR|CAD|GBP)$/i, '') } };
  }
  return found;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const dayAt = (seconds: number, offset: number): string => new Date((seconds + offset) * 1000).toISOString().slice(0, 10);

export async function readHistory(value: Followed, options: MarketSourceOptions = {}): Promise<PriceHistory> {
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(value.symbol)}`);
  url.searchParams.set('range', '1mo');
  url.searchParams.set('interval', '1d');
  const payload = (await readJson(url, options)) as {
    chart?: { result?: Array<{ meta?: Record<string, unknown>; timestamp?: unknown[]; indicators?: { quote?: Array<{ close?: unknown[] }> } }> | null };
  } | null;
  const result = payload?.chart?.result?.[0];
  const meta = result?.meta;
  const price = meta?.regularMarketPrice;
  const at = meta?.regularMarketTime;
  if (!finite(price) || price <= 0 || !finite(at)) throw new Error('Cours absent chez Yahoo Finance.');
  const offset = finite(meta?.gmtoffset) ? meta.gmtoffset : 0;
  const day = dayAt(at, offset);
  const closes: DayClose[] = [];
  for (const [index, seconds] of (result?.timestamp ?? []).entries()) {
    const close = result?.indicators?.quote?.[0]?.close?.[index];
    if (finite(seconds) && finite(close) && close > 0) closes.push({ day: dayAt(seconds, offset), close });
  }
  closes.sort((a, b) => a.day.localeCompare(b.day));
  // Une crypto cote sans arrêt : la source glisse sur vingt-quatre heures, et le même mouvement compterait
  // deux jours. On part de la dernière clôture d'un jour d'avant.
  const said = meta?.regularMarketChangePercent;
  const last = closes.filter((one) => one.day < day && one.day >= dayBefore(day, 5)).at(-1);
  const computed = last ? percentBetween(last.close, price) : null;
  return {
    symbol: value.symbol,
    price,
    currency: typeof meta?.currency === 'string' ? meta.currency : '',
    asOf: new Date(at * 1000).toISOString(),
    day,
    dayPercent: value.kind === 'action' && finite(said) ? said : computed,
    closes,
  };
}
