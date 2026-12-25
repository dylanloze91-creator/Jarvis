/**
 * Bases du quotidien (listes, rappels, notes) — lecture d'une phrase dictée, sans modèle.
 *
 * Les règles lisent une forme simple de la phrase (minuscules, sans accent, apostrophes et traits
 * d'union devenus des espaces), et le texte à garder (la tâche, la note) est repris dans la phrase
 * d'origine, avec ses majuscules et ses accents. `map` relie chaque caractère de la forme simple à
 * sa place dans l'origine.
 */

export interface Phrase {
  /** La phrase telle qu'elle a été dite ou tapée. */
  original: string;
  /** Forme simple, une seule espace entre les mots. */
  plain: string;
  /** `map[i]` = place, dans `original`, du caractère `plain[i]`. */
  map: number[];
}

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

/** Minuscules sans accent d'un caractère (« É » → « e », « œ » → « oe »). Vide : ce n'est ni une lettre ni un chiffre. */
function simple(char: string): string {
  if (char === 'œ' || char === 'Œ') return 'oe';
  if (char === 'æ' || char === 'Æ') return 'ae';
  const base = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /^[a-z0-9]+$/.test(base) ? base : '';
}

export function toPhrase(text: string): Phrase {
  // Lettres accentuées en un seul caractère : une lettre de la forme simple = un caractère d'origine.
  const original = text.normalize('NFC');
  let plain = '';
  const map: number[] = [];
  const push = (text: string, at: number): void => {
    for (const char of text) {
      if (char === ' ' && (plain === '' || plain.endsWith(' '))) continue;
      plain += char;
      map.push(at);
    }
  };
  const chars = Array.from(original);
  let at = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const char = chars[i]!;
    const letters = simple(char);
    if (letters) push(letters, at);
    else if ((char === ':' || char === ',' || char === '.') && isDigit(chars[i - 1]) && isDigit(chars[i + 1])) push(char, at);
    else if (char === ':') push(' : ', at);
    // Espace, apostrophe, trait d'union, ponctuation : une espace.
    else push(' ', at);
    at += char.length;
  }
  if (plain.endsWith(' ')) {
    plain = plain.slice(0, -1);
    map.pop();
  }
  return { original, plain, map };
}

const EDGE = /^[\s,;:.!?«»"“”'’()\-–—…]+|[\s,;:.!?«»"“”'’()\-–—…]+$/gu;

/** Le texte d'origine qui correspond à `plain[start, end)`, sans ponctuation autour. */
export function originalSlice(phrase: Phrase, start: number, end: number = phrase.plain.length): string {
  const from = Math.max(0, start);
  const to = Math.min(phrase.plain.length, end);
  if (to <= from) return '';
  let first = from;
  while (first < to && phrase.plain[first] === ' ') first += 1;
  let last = to - 1;
  while (last > first && phrase.plain[last] === ' ') last -= 1;
  if (first > last) return '';
  const begin = phrase.map[first]!;
  const lastAt = phrase.map[last]!;
  const code = phrase.original.codePointAt(lastAt);
  const stop = lastAt + (code !== undefined && code > 0xffff ? 2 : 1);
  return phrase.original.slice(begin, Math.max(stop, begin)).replace(EDGE, '').trim();
}

/** « take five » → « Take Five » : les mêmes mots, tels qu'ils ont été dits dans la phrase. */
export function asOriginallySaid(text: string, simplified: string): string {
  const phrase = toPhrase(text);
  const wanted = plainOf(simplified);
  const at = wanted ? ` ${phrase.plain} `.indexOf(` ${wanted} `) : -1;
  return at < 0 ? simplified.trim() : originalSlice(phrase, at, at + wanted.length);
}

/** Forme simple d'un texte seul (comparaisons de noms de listes, recherche). */
export function plainOf(text: string): string {
  return toPhrase(text).plain;
}

/* ------------------------------------------------------------------ */
/* Début et fin de phrase : le mot de réveil et la politesse           */
/* ------------------------------------------------------------------ */

/** « Jarvis » tel que la dictée l'écrit parfois en tête de phrase. */
const WAKE =
  '(?:jarvis|jarvi|jarvy|jarvie|jarvys|jarviz|jarves|jarvish|j arvis|j arvi|djarvis|d jarvis|tjarvis|jarvice|jarviss|charvis|javis|jervis|yarvis|jarbis|gervais|jarvisse|jar vis)';
const LEAD = new RegExp(
  `^(?:(?:ok|okay|hey|he|eh|dis moi|dis|dit|bon|alors|allo|euh|heu|et|bonjour|salut|bonsoir|s il te plait|stp) )*(?:${WAKE} )?` +
    '(?:(?:s il te plait|stp|bon|alors|euh|heu|dis moi|dis) )*',
);
const ASK = new RegExp(
  '^(?:(?:est ce que |es ce que )?(?:tu peux|tu pourrais|tu veux bien|tu voudrais bien|tu sais|tu saurais|tu peut) (?:s il te plait )?|' +
    '(?:peux|pourrais|veux|voudrais|peut) tu (?:s il te plait )?|' +
    '(?:j aimerais|je voudrais|je veux|je souhaite|je souhaiterais|j aimerai|je voudrai) (?:bien )?que tu |' +
    '(?:il faut|il faudrait|faut|faudrait) que tu |' +
    '(?:j ai|j aurais|j aurai) besoin que tu |(?:ce|ca) serait (?:bien|cool|top) que tu |' +
    '(?:j aimerais|je voudrais|je veux|j aimerai|je voudrai) (?:bien )?(?=(?:que tu |)(?:un |une |le |la |mon |ma )?(?:minuteur|minuterie|timer|rappel|reveil|alarme)\\b)|' +
    'merci de |vas y |va y |allez )',
);
const TAIL = / (?:s il te plait|s il vous plait|stp|svp|merci|merci beaucoup|merci d avance|jarvis|steuplait|si tu peux|si possible)$/;

export interface Trimmed {
  /** Forme simple sans le mot de réveil, la formule de demande ni la politesse de fin. */
  text: string;
  /** Décalage de `text` dans `phrase.plain`. */
  offset: number;
  /** La phrase commençait par « tu peux », « est-ce que tu peux »… : le verbe est à l'infinitif. */
  asked: boolean;
}

export function trimRequest(phrase: Phrase): Trimmed {
  let text = phrase.plain;
  let offset = 0;
  let asked = false;
  const lead = LEAD.exec(text);
  if (lead && lead[0].length > 0 && lead[0].length < text.length) {
    offset += lead[0].length;
    text = text.slice(lead[0].length);
  }
  for (let i = 0; i < 2; i += 1) {
    const ask = ASK.exec(text);
    if (!ask || ask[0].length === 0 || ask[0].length >= text.length) break;
    asked = true;
    offset += ask[0].length;
    text = text.slice(ask[0].length);
  }
  for (let i = 0; i < 3; i += 1) {
    const tail = TAIL.exec(text);
    if (!tail) break;
    text = text.slice(0, tail.index);
  }
  return { text, offset, asked };
}

/* ------------------------------------------------------------------ */
/* Nombres écrits en lettres                                           */
/* ------------------------------------------------------------------ */

const UNITS: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
};
const TENS: Record<string, number> = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60 };

/** Source d'expression régulière d'un nombre : chiffres, ou lettres (« vingt cinq », « quatre vingt dix »). */
export const NUMBER_SOURCE =
  '(?:\\d+(?:[.,]\\d+)?|(?:(?:zero|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cent|cents|et)(?: |\\b))+)';

/** Lit un nombre écrit en chiffres ou en lettres (0 à 999). `null` : ce n'en est pas un. */
export function readNumber(text: string): number | null {
  const source = text.trim();
  if (!source) return null;
  if (/^\d+(?:[.,]\d+)?$/.test(source)) return Number(source.replace(',', '.'));
  const words = source.split(' ').filter((word) => word && word !== 'et');
  if (words.length === 0) return null;
  let total = 0;
  let current = 0;
  let seen = false;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    if (word === 'cent' || word === 'cents') {
      current = (current === 0 ? 1 : current) * 100;
      total += current;
      current = 0;
      seen = true;
    } else if (word === 'quatre' && (words[i + 1] === 'vingt' || words[i + 1] === 'vingts')) {
      current += 80;
      i += 1;
      seen = true;
    } else if (word in TENS) {
      current += TENS[word]!;
      seen = true;
    } else if (word in UNITS) {
      current += UNITS[word]!;
      seen = true;
    } else {
      return null;
    }
  }
  return seen ? total + current : null;
}
