/**
 * La phrase d'un ordre direct, sans politesse ni ponctuation, et les mots communs des réglages
 * (« monte », « baisse », « à 40 », « de 10 »). Sorti de `directOrders.ts` au lot 4 pour servir aussi à
 * l'imprimante et aux lumières. Pur.
 */
import { NUMBER_SOURCE, originalSlice, readNumber, toPhrase, trimRequest } from '../pensebete/phrase.js';

export interface Said {
  /** Mots simples : minuscules, sans accent ni ponctuation. */
  plain: string;
  /** Les mots d'origine à partir de cette place de `plain`. */
  from(start: number, end?: number): string;
  original: string;
}

const LAST_WORDS = / (?:s il te plait|s il vous plait|stp|svp|merci|maintenant|tout de suite|immediatement|vite|vas y|allez)$/u;
/** « Ouvre l'appli (précision : Discord) » : la réponse à la question complète la phrase. */
export const PRECISION = /\s*\(précision\s*:\s*(.*?)\)\s*[.!?]*\s*$/iu;

export function readSaid(text: string): Said {
  const phrase = toPhrase(text.replace(PRECISION, ' $1'));
  const trimmed = trimRequest(phrase);
  let plain = trimmed.text;
  while (LAST_WORDS.test(plain)) plain = plain.replace(LAST_WORDS, '');
  return {
    plain,
    from: (start, end = plain.length) => originalSlice(phrase, trimmed.offset + start, trimmed.offset + end),
    original: phrase.original,
  };
}

export const whole = (pattern: string): RegExp => new RegExp(`^(?:${pattern})$`, 'u');

/* ------------------------------------------------------------------ */
/* Les mots d'un réglage                                               */
/* ------------------------------------------------------------------ */

export const UP = 'monte[sz]?|monter|augmente[sz]?|augmenter|hausse[sz]?|hausser|remonte[sz]?|remonter';
export const DOWN = 'baisse[sz]?|baisser|baises?|diminue[sz]?|diminuer|rebaisse[sz]?|rebaisser|reduis|reduire';
export const SET = 'mets|mettre|met|mes|regle[sz]?|regler|passe[sz]?|passer';
export const A_BIT = 'un (?:tout )?(?:petit )?peu';
export const PERCENT = '(?: ?pour ?cents?| ?pourcentage)?';
export const TO = `(?: (?:(?:a|au|sur) (?:${NUMBER_SOURCE}${PERCENT}|fond|la moitie|moitie|max|maximum)))`;
export const BY = `(?: de ${NUMBER_SOURCE}${PERCENT})`;

/** « à trente pour cent », « à fond », « à la moitié », « de dix » → le nombre. */
export function amount(words: string): number | null {
  if (/ (?:fond|max|maximum)$/u.test(words)) return 100;
  if (/ moitie$/u.test(words)) return 50;
  const value = readNumber(words.trim().replace(/^(?:a|au|sur|de) /u, '').replace(new RegExp(`${PERCENT}$`, 'u'), ''));
  return value !== null && value >= 0 && value <= 100 ? value : null;
}
