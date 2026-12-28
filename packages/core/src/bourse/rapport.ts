/**
 * Le point de la semaine, écrit par du code : aucun modèle, aucun conseil, aucune prévision. Une raison est
 * le titre d'un article, mot pour mot, avec son lien ; sans titre qui parle de cette valeur et de ce
 * mouvement, Jarvis dit qu'il n'a pas trouvé.
 */
import { pressNames } from './connues.js';
import { sayClock, sayDay } from '../pensebete/temps.js';
import { dayBefore, isOld, weekMove, type Followed, type PriceHistory, type WeekMove } from './calcul.js';

export interface Article {
  title: string;
  url: string;
  source?: string;
  /** Date de parution, ISO 8601. */
  publishedAt?: string;
}

/** Un mouvement qui se suffit : « recule ». Un montant est exigé pour les autres : « gagne 3 % », jamais « gagne un contrat ». */
const UP = "bondit|bondissent|grimpe|grimpent|s'envole|s'envolent|progresse|progressent|rebondit|rebondissent|flambe|flambent|decolle|decollent|monte|montent";
const UP_BY = 'gagne|gagnent|prend|prennent|avance|avancent';
const UP_NOUN = 'hausse|envolee|progression|rebond';
const DOWN = "chute|chutent|baisse|baissent|recule|reculent|plonge|plongent|degringole|degringolent|s'effondre|s'effondrent|devisse|devissent|trebuche|trebuchent|decroche|decrochent|glisse|glissent";
const DOWN_BY = 'perd|perdent|cede|cedent|lache|lachent';
const DOWN_NOUN = 'baisse|chute|recul|repli|effondrement';

/** Négation, supposition, question, durée qui n'est pas la semaine : le titre ne dit pas que ça vient d'arriver. */
const UNSURE =
  /\?|\b(?:ne|n'\w+|pas|jamais|aucune?|sans|non|evite\w*|resiste\w*|limite\w*|efface\w*|malgre|peut|peuvent|pourra\w*|devra\w*|va|vont|vers|si|risque\w*|attendue?s?|prevue?s?|prevoi\w*|possible|probable|\w+(?:rait|raient)|annee|mois|trimestre|semestre|depuis|en (?:un|une|deux|trois|cinq|dix|\d+) (?:ans?|jours?)|(?:semaine|mois|an) derniere?|20\d\d)\b/;

function fold(text: string): string {
  return text
    .replace(/[’`]/g, "'")
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');
}

const plainWords = (text: string): string[] => fold(text).split(/[^\p{L}\p{N}&]+/u).filter(Boolean);

/** Aussi un mot, un prénom ou un sport : « Léonard de Vinci », « visa étudiant », « Ferrari » en course. */
const OTHER_MEANING = /^(?:orange|vinci|visa|total|apple|meta|carrefour|legrand|coca|amazon|oracle|nike|mercedes|mercedes-benz|ferrari|herm[eè]s|sap|alphabet|spie|safran|intel|dax|adobe)$/i;
const MARKET_WORD = /\b(?:actions?|titres?|bourse|cac|wall street|nasdaq|dow jones|investisseurs?|analystes?|actionnaires?|resultats?|chiffre d'affaires|benefices?|dividendes?|trimestr\w+|previsions?|objectifs? de cours|valorisation|capitalisation)\b/;

/**
 * Le nom entier, dans l'ordre, avec une majuscule : ni « Air France » pour « Air Liquide », ni « vigilance
 * orange » pour Orange, ni « Bitcoin Cash » pour le bitcoin.
 */
function namesIt(name: string, title: string): boolean {
  return pressNames(name).some((one) => (!OTHER_MEANING.test(one) || MARKET_WORD.test(fold(title))) && saysName(one, title));
}

function saysName(name: string, title: string): boolean {
  const wanted = plainWords(name);
  const cased = title.replace(/[’`]/g, "'").split(/[^\p{L}\p{N}&]+/u).filter(Boolean);
  const words = cased.map((word) => fold(word));
  if (!wanted.length) return false;
  return words.some((_, at) => {
    if (!wanted.every((word, index) => words[at + index] === word)) return false;
    const next = words[at + wanted.length] ?? '';
    if (/^(?:bitcoin|ethereum)$/.test(wanted.join(' '))) return !/^(?:cash|classic|gold)$/.test(next);
    // Une autre société dont le nom continue : « Orange Bank », « Total Direct ».
    return cased.slice(at, at + wanted.length).some((word) => /^[\p{Lu}\p{N}]/u.test(word)) && !/^(?:bank|money|cyberdefense|belgium|polska|france)$/.test(next);
  });
}

const PERCENT = String.raw`(?:de |pres de |plus de |environ )*\d[\d,. ]*(?:%|pour cent|points?|euros?|dollars?|€|\$)(?! (?:de|des|du|d'))`;
const ON_MARKET = String.raw`(?:en|a la) bourse|a (?:paris|wall street|new york|francfort|londres)\b|sur les marches|au cac`;
const STOCK = String.raw`(?:l'action|les actions|action|le titre|les titres|titre|le cours|cours)`;

/**
 * Le mouvement est-il celui du cours de cette valeur ? Quelques tournures seulement, et rien d'autre : « L'action X
 * recule… », « X chute en bourse », « X : le titre recule », « X en baisse de 3 % », « baisse de l'action X ».
 * Un titre dit autrement est laissé : une raison manquée se dit, une fausse trompe.
 */
function movesItself(name: string, title: string, up: boolean): boolean {
  const said = fold(title).replace(/\s+/g, ' ').trim();
  if (UNSURE.test(said)) return false;
  const [verb, by, noun] = up ? [UP, UP_BY, UP_NOUN] : [DOWN, DOWN_BY, DOWN_NOUN];
  const who = String.raw`(?:l'|le |la )?${plainWords(name).join("[ '.-]+")}(?: \([^)]*\))?`;
  const adverb = String.raw`(?: (?:encore|fortement|nettement|lourdement|legerement|vivement))?`;
  const inMove = String.raw`en (?:nette |forte |legere |net |fort |leger )?(?:${noun})`;
  const start = String.raw`(?:^|[:;|,.!–—] ?)(?:pourquoi )?`;
  // Ce qui suit le verbe : rien, un montant, la bourse ou une circonstance. Un complément change le sens.
  const after = String.raw`${adverb}(?= ?$| ?[,.;:!|–—]| (?:${PERCENT}|${ON_MARKET})| (?:apres|sous|ce|lundi|mardi|mercredi|jeudi|vendredi|aujourd'hui)\b)`;
  const alone = String.raw`(?:(?:${verb}|(?:est )?${inMove})${after}|(?:${by}) ${PERCENT})`;
  const stock = String.raw`(?:(?:est )?${inMove}|(?:${verb})(?! (?:son|sa|ses|le|la|les|un|une|des)\b)|(?:${by}) ${PERCENT})(?![\p{L}\p{N}])`;
  return [
    `${start}${STOCK} (?:de |d')?${who} ${stock}`,
    `${start}${who} ?[:,–—-] ?${STOCK} ${stock}`,
    `${start}${who}(?: ?[:–—-])? ${alone}`,
    `${start}(?:la |le |l'|forte |nette |net )*(?:${noun}) (?:de l'action|des actions|du titre|du cours)(?: de| d')? ?${who}(?![\\p{L}\\p{N}])`,
    `${start}(?:la |le |l'|forte |nette |net )*(?:${noun}) (?:de |d'|du )${who} (?:${ON_MARKET})`,
  ].some((form) => new RegExp(form, 'u').test(said));
}

/** Un titre de la semaine qui nomme la valeur et dit le même mouvement qu'elle. */
export function pickReason(name: string, percent: number, articles: readonly Article[], now: number): Article | null {
  if (Math.abs(percent) < 0.05) return null;
  return (
    articles.find((one) => {
      const at = one.publishedAt ? Date.parse(one.publishedAt) : NaN;
      if (!/^https?:\/\//.test(one.url) || !(at <= now && at >= now - 8 * 86_400_000)) return false;
      const moves = (up: boolean): boolean => pressNames(name).some((said) => movesItself(said, one.title, up));
      return namesIt(name, one.title) && moves(percent > 0) && !moves(percent < 0);
    }) ?? null
  );
}

export interface ReportRow {
  value: Followed;
  /** `null` : la source n'a pas répondu, ou ne la connaît plus. */
  history: PriceHistory | null;
  reason: Article | null;
}

/** Un titre, huit valeurs, une ligne pour le reste : dix lignes. */
const SHOWN = 8;

export function sayPercent(percent: number): string {
  const amount = Math.abs(percent).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return amount === '0,0' ? 'stable' : `${percent > 0 ? 'en hausse' : 'en baisse'} de ${amount} %`;
}

export function sayPrice(price: number, currency: string): string {
  const digits = price < 1 ? 4 : 2;
  const amount = price.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const sign = { EUR: '€', USD: '$', GBP: '£' }[currency] ?? currency;
  return `${amount} ${sign}`;
}

function sayValue(value: Followed, history: PriceHistory): string {
  return value.points ? sayPrice(history.price, 'points') : sayPrice(history.price, history.currency);
}

/** « Combien vaut le bitcoin ? » */
export function quoteLine(value: Followed, history: PriceHistory, now: Date): string {
  const at = new Date(history.asOf);
  const move = history.dayPercent === null ? '' : `, ${sayPercent(history.dayPercent)} depuis la veille`;
  return `${value.name} : ${sayValue(value, history)}${move} (cours ${isOld(history, value.kind, now.getTime()) ? 'ancien, ' : ''}${ofDay(at, now)} à ${sayClock(at)}).`;
}

const dayDate = (day: string): Date => new Date(`${day}T12:00:00`);

/** « d’aujourd'hui », « d’hier », « du 18 décembre ». */
function ofDay(at: Date, now: Date): string {
  const day = sayDay(at, now);
  return day.startsWith('le ') ? `du ${day.slice(3)}` : /^[aeiouh]/.test(day) ? `d’${day}` : `de ${day}`;
}

function move(row: ReportRow): WeekMove | null {
  return row.history ? weekMove(row.history) : null;
}

function line(row: ReportRow, now: Date): string {
  const { history, value, reason } = row;
  if (!history) return `${value.name} : je n’ai pas pu lire son cours.`;
  const at = new Date(history.asOf);
  const old = isOld(history, value.kind, now.getTime());
  const price = `${sayValue(value, history)}, ${old ? 'dernier cours connu, ' : 'cours '}${ofDay(at, now)} à ${sayClock(at)}`;
  const week = move(row);
  if (!week) return `${value.name} : ${price}. Je n’ai pas le cours d’il y a une semaine.`;
  const usual = week.since >= dayBefore(history.day, 9);
  const since = usual ? '' : ` depuis ${sayDay(dayDate(week.since), now)}`;
  const why =
    sayPercent(week.percent) === 'stable'
      ? ''
      : reason
        ? ` Dans la presse : « ${reason.title.replace(/\s+/g, ' ').trim().slice(0, 160)} » ([${reason.source?.trim() || new URL(reason.url).hostname}](${reason.url})).`
        : ' Je n’ai pas trouvé pourquoi.';
  return `${value.name} : ${sayPercent(week.percent)}${since} (${price}).${why}`;
}

export function byMove(rows: readonly ReportRow[]): ReportRow[] {
  const size = (row: ReportRow): number => Math.abs(move(row)?.percent ?? -1);
  return [...rows].sort((a, b) => (move(b) ? 1 : 0) - (move(a) ? 1 : 0) || size(b) - size(a));
}

export const NOTHING_FOLLOWED = 'Tu ne suis aucune valeur. Dis par exemple « suis Airbus » ou « suis le bitcoin ».';

/** Une phrase, pour la voix : la plus forte variation. `null` : aucun cours lu. */
export function reportHeadline(rows: readonly ReportRow[]): string | null {
  const [first] = byMove(rows);
  const week = first ? move(first) : null;
  return first && week ? `Ton point de la semaine est prêt : ${first.value.name}, ${sayPercent(week.percent)}. Dis « point bourse » pour tout entendre.` : null;
}

export function weekReport(rows: readonly ReportRow[], now: Date): string {
  if (!rows.length) return NOTHING_FOLLOWED;
  const ordered = byMove(rows);
  const left = ordered.length - SHOWN;
  return [
    'Le point de la semaine :',
    ...ordered.slice(0, SHOWN).map((row) => `- ${line(row, now)}`),
    ...(left > 0 ? [left === 1 ? '- Et une autre valeur, qui a moins bougé.' : `- Et ${left} autres valeurs, qui ont moins bougé.`] : []),
  ].join('\n');
}

export const ALERT_ACTION = 5;
export const ALERT_CRYPTO = 10;

/** L'alerte, avec l'heure du cours : dite plus tard, elle reste vraie. */
export function alertSentence(value: Pick<Followed, 'name'>, percent: number, asOf: string, now: Date): string {
  const at = new Date(asOf);
  return `${value.name} a beaucoup bougé : ${sayPercent(percent)} dans la journée (cours ${ofDay(at, now)} à ${sayClock(at)}).`;
}

/** L'alerte du jour : une fois par valeur et par jour, sur un cours du jour seulement. */
export function dayAlert(value: Followed, history: PriceHistory, limits: { action: number; crypto: number }, now: number): { id: string; percent: number } | null {
  const { dayPercent } = history;
  if (dayPercent === null || !Number.isFinite(dayPercent) || now - Date.parse(history.asOf) > 6 * 3_600_000) return null;
  return Math.abs(dayPercent) >= limits[value.kind] ? { id: `bourse:${value.symbol}:${history.day}`, percent: dayPercent } : null;
}
