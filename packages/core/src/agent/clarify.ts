import { musicDoubtQuery } from '../media/playIntent.js';
import type { ChatMessage } from '../types.js';
import { VAGUE_OFF_CHOICES, VAGUE_OFF_QUESTION, vagueOff } from './pcIntents.js';

/**
 * 22 décembre 2026 — quand Jarvis doute, il demande (décisions de l'utilisateur après ses essais
 * sur le téléphone) :
 *
 * - une demande qui ressemble à de la musique sans être claire : « Tu veux que je mette de la
 *   musique ? » (rien n'est lancé avant le « oui ») ;
 * - une phrase incompréhensible : « Je n'ai pas compris, tu peux répéter ? » ;
 * - un chiffre ou une unité mal transcrits dans une phrase claire (« deux alimentations de
 *   B ouates ») : « Tu veux dire 1000 watts ? ».
 *
 * Tout est fait par règles, sans modèle. La question reste en mémoire deux minutes dans la session :
 * « oui » rejoue la demande corrigée, « non » l'abandonne, une autre phrase est une nouvelle demande.
 */
export const MUSIC_DOUBT_QUESTION = 'Tu veux que je mette de la musique ?';
export const NOT_UNDERSTOOD_REPLY = 'Je n’ai pas compris, tu peux répéter ?';
export const CLARIFICATION_TTL_MS = 2 * 60_000;

export interface PendingClarification {
  /**
   * `precision` (24 décembre 2026) : la question vient d'une équipe du chef d'orchestre
   * (outil `demander_precision`), pas d'une règle. La réponse complète la phrase d'origine.
   */
  kind: 'musique' | 'unite' | 'precision';
  /** La phrase d'origine, mot pour mot. */
  original: string;
  /** La demande rejouée si l'utilisateur dit oui ; `null` : il manque encore la valeur. */
  replay: string | null;
  /** Unité devinée (« watts ») et morceau de phrase à remplacer (« B ouates »). */
  unit?: string;
  heard?: string;
  /** Genre `precision` : l'équipe qui a posé la question (la demande complétée lui revient). */
  team?: string;
  /** Genre `precision` : la question posée, et les choix proposés (trois au plus). */
  question?: string;
  choices?: readonly string[];
  /** Carte 04k — l'équipe de chaque choix : celle qu'il choisit reçoit la demande, aucune règle ne la reprend. */
  teams?: readonly string[];
  /** Genre `precision` : ce qui complète la demande quand la réponse est « oui » (« oui, remplace « notes.txt » »). */
  yes?: string;
  askedAt: number;
}

export interface Clarification {
  question: string;
  pending: PendingClarification;
}

/* ------------------------------------------------------------------ */
/* Musique : un doute                                                  */
/* ------------------------------------------------------------------ */

/** Un titre dit seul, ou un verbe de musique suivi d'une vraie phrase : Jarvis demande avant de jouer. */
export function musicDoubt(text: string, now: number = Date.now()): Clarification | null {
  const query = musicDoubtQuery(text);
  if (!query) return null;
  return {
    question: MUSIC_DOUBT_QUESTION,
    pending: { kind: 'musique', original: text.trim(), replay: `mets ${query}`, askedAt: now },
  };
}

/* ------------------------------------------------------------------ */
/* Unité ou chiffre mal transcrits                                     */
/* ------------------------------------------------------------------ */

interface UnitRule {
  /** Nom de l'unité, au pluriel, tel que Jarvis le dit. */
  unit: string;
  /** Ce que la dictée écrit à la place (sans accents, minuscules). */
  heard: RegExp;
  /** L'unité écrite juste, pour retrouver une valeur dite plus tôt (« 1000 W »). */
  written: RegExp;
}

const UNIT_RULES: readonly UnitRule[] = [
  { unit: 'watts', heard: /^(?:ouates?|ouattes?|wattes?|ouat|ouats|watte)$/, written: /^(?:w|watts?)$/ },
  { unit: 'kilowatts', heard: /^(?:kiloouates?|kilo-ouates?|kilouates?)$/, written: /^(?:kw|kilowatts?)$/ },
  { unit: 'volts', heard: /^(?:voltes?|volte)$/, written: /^(?:v|volts?)$/ },
  { unit: 'ampères', heard: /^(?:emperes?|enperes?|ampaires?)$/, written: /^(?:a|amperes?)$/ },
  { unit: 'hertz', heard: /^(?:herts?|hertze?s)$/, written: /^(?:hz|hertz)$/ },
];
/** Seules ces unités font poser la question sans chiffre devant : « ouates » ne veut rien dire d'autre ici. */
const ASKABLE_UNITS = new Set(['watts', 'kilowatts']);

const NUMBER_WORDS = new Set([
  'zero', 'un', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize',
  'quatorze', 'quinze', 'seize', 'vingt', 'vingts', 'trente', 'quarante', 'cinquante', 'soixante', 'cent', 'cents', 'mille', 'et',
]);

/** Petits mots qui peuvent précéder une unité sans être un chiffre mal entendu. */
const LINK_WORDS = new Set([
  'de', 'des', 'du', 'd', 'en', 'les', 'le', 'la', 'l', 'a', 'au', 'aux', 'par', 'pour', 'avec', 'et', 'ou', 'combien', 'quels', 'quelles',
  'plusieurs', 'quelques', 'mes', 'tes', 'ses', 'ces', 'nos', 'vos', 'leurs',
]);

function fold(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9-]/g, '');
}

function isNumberToken(folded: string): boolean {
  if (!folded) return false;
  if (/^\d+(?:[.,]\d+)?k?$/.test(folded)) return true;
  return folded.split('-').every((part) => NUMBER_WORDS.has(part));
}

interface Token {
  raw: string;
  folded: string;
  start: number;
  end: number;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)) {
    const raw = match[0];
    tokens.push({ raw, folded: fold(raw), start: match.index, end: match.index + raw.length });
  }
  return tokens;
}

/** « 1000 W », « 850 watts » dits plus tôt dans la discussion, du plus récent au plus ancien. */
function recentValue(history: readonly ChatMessage[], rule: UnitRule): string | null {
  const users = history.filter((message) => message.role === 'user').slice(-6).reverse();
  for (const message of users) {
    const tokens = tokenize(typeof message.content === 'string' ? message.content : '');
    for (let i = tokens.length - 1; i >= 1; i -= 1) {
      const unit = tokens[i];
      const value = tokens[i - 1];
      if (unit && value && rule.written.test(unit.folded) && /^\d+(?:[.,]\d+)?$/.test(value.folded)) return value.raw;
    }
    // « 1000W » collé.
    const glued = /(\d+(?:[.,]\d+)?)\s?(?:w|kw|v|go|gb|hz)\b/iu.exec(typeof message.content === 'string' ? message.content : '');
    if (glued?.[1] && rule.written.test(fold(glued[0].replace(glued[1], '')))) return glued[1];
  }
  return null;
}

export interface MisheardQuantity {
  /** Unité devinée (« watts »). */
  unit: string;
  /** Le morceau de phrase entendu (« B ouates », « ouates »). */
  heard: string;
  /** La valeur est lisible (« mille ouates ») : la phrase corrigée, sans rien demander. */
  corrected: string | null;
  /** Sinon, la question à poser et ce qu'il faut retenir. */
  clarification: Clarification | null;
}

/**
 * Une unité écrite comme la dictée l'entend (« ouates » pour « watts »). Avec un chiffre lisible
 * devant, la phrase est corrigée sans rien demander. Sinon (« B ouates », « de ouates »), Jarvis
 * demande : avec la valeur dite plus tôt dans la discussion (« Tu veux dire 1000 watts ? »), ou
 * sans (« Tu veux dire combien de watts ? »).
 */
export function misheardQuantity(
  text: string,
  history: readonly ChatMessage[] = [],
  now: number = Date.now(),
): MisheardQuantity | null {
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (!token) continue;
    const rule = UNIT_RULES.find((entry) => entry.heard.test(token.folded));
    if (!rule) continue;
    // « de la ouate » (le coton) : pas une unité.
    const before = tokens[i - 1];
    if (rule.unit === 'watts' && before && /^(?:la|une|cette|sa|ma|ta)$/.test(before.folded)) continue;
    if (before && isNumberToken(before.folded) && before.folded !== 'et' && before.folded !== 'un' && before.folded !== 'une') {
      const corrected = `${text.slice(0, token.start)}${rule.unit}${text.slice(token.end)}`;
      return { unit: rule.unit, heard: token.raw, corrected, clarification: null };
    }
    if (!ASKABLE_UNITS.has(rule.unit)) continue;
    // Le mot d'avant est-il un chiffre mal entendu (« B », « mil ») ou un simple mot de liaison ?
    const odd = before && !LINK_WORDS.has(before.folded) && before.folded.length <= 3 && before.end >= token.start - 2;
    const from = odd && before ? before.start : token.start;
    const heard = text.slice(from, token.end);
    const value = recentValue(history, rule);
    const replay = value ? `${text.slice(0, from)}${value} ${rule.unit}${text.slice(token.end)}` : null;
    return {
      unit: rule.unit,
      heard,
      corrected: null,
      clarification: {
        question: value ? `Tu veux dire ${value} ${rule.unit} ?` : `Tu veux dire combien de ${rule.unit} ?`,
        pending: { kind: 'unite', original: text.trim(), replay, unit: rule.unit, heard, askedAt: now },
      },
    };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Phrase incompréhensible                                             */
/* ------------------------------------------------------------------ */

const FILLERS = /^(?:e+u+h+|h+e+u+|h+u+m+|h+m+|m+h+|b+a+h+|b+e+n+|h+e+i+n+|p+f+)$/;

/**
 * Rien à comprendre : aucun mot (ponctuation seule) ou seulement des hésitations (« euh… », « hum »).
 * Volontairement étroit : un mot seul (« oui », « stop », « Lyon ») reste une vraie réponse. Les
 * phrases sans queue ni tête sont jugées par le cerveau (étiquette `incompris`, `orchestra.ts`).
 */
export function looksUnintelligible(text: string): boolean {
  const words = tokenize(text).map((token) => token.folded).filter(Boolean);
  if (words.length === 0) return text.trim().length > 0;
  return words.length <= 4 && words.every((word) => FILLERS.test(word));
}

/* ------------------------------------------------------------------ */
/* La réponse à la question                                            */
/* ------------------------------------------------------------------ */

const YES = /^(?:oui|ouais|ouai|yes|yep|ok|okay|d accord|vas y|allez|exactement|c est ca|tout a fait|voila|affirmatif|carrement|bien sur|s il te plait|stp|oui oui)(?: (?:oui|vas y|c est ca|exactement|merci|s il te plait|stp|bien sur|jarvis|mets la|lance|c est bon))*$/;
const NO = /^(?:non|nan|no|nope|pas du tout|surtout pas|laisse tomber|annule|non merci|oublie|rien)(?: (?:non|merci|pas du tout|laisse tomber|jarvis|c est bon|pas de musique))*$/;

function foldSentence(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type ClarificationAnswer =
  /** « oui », ou la valeur donnée : la demande est rejouée avec ce texte. */
  | { action: 'replay'; text: string; team?: string }
  /** « non » : la question est abandonnée, Jarvis le dit. */
  | { action: 'drop'; reply: string }
  /** Autre chose (ou question trop ancienne) : une nouvelle demande, traitée comme d'habitude. */
  | { action: 'ignore' };

export function resolveClarification(
  pending: PendingClarification,
  answer: string,
  now: number = Date.now(),
): ClarificationAnswer {
  if (now - pending.askedAt > CLARIFICATION_TTL_MS) return { action: 'ignore' };
  const folded = foldSentence(answer);
  if (!folded) return { action: 'ignore' };
  if (pending.kind === 'precision') return resolvePrecision(pending, answer, folded);
  if (pending.kind === 'unite' && pending.unit && pending.heard) {
    // « non, 850 », « 850 watts », « mille » : la valeur donnée remplace le mot mal entendu.
    const given = /(?:^|\s)(\d+(?:[.,]\d+)?)(?:\s|$)/.exec(folded.replace(/\bmille\b/g, '1000'));
    const words = folded.split(' ');
    if (given?.[1] && words.length <= 5) {
      const at = pending.original.indexOf(pending.heard);
      if (at >= 0) {
        return {
          action: 'replay',
          text: `${pending.original.slice(0, at)}${given[1]} ${pending.unit}${pending.original.slice(at + pending.heard.length)}`,
        };
      }
    }
  }
  if (YES.test(folded)) return pending.replay ? { action: 'replay', text: pending.replay } : { action: 'ignore' };
  if (NO.test(folded)) {
    return {
      action: 'drop',
      reply:
        pending.kind === 'musique'
          ? 'D’accord, pas de musique. Redis-moi ce que tu voulais.'
          : 'D’accord. Redis-moi ta demande avec la bonne valeur.',
    };
  }
  return { action: 'ignore' };
}

/* ------------------------------------------------------------------ */
/* La question d'une équipe (`demander_precision`)                     */
/* ------------------------------------------------------------------ */

/** La question d'une équipe, gardée en attente de la réponse. */
export function precisionPending(
  asked: { team: string; original: string; question: string; choices?: readonly string[]; teams?: readonly string[]; yes?: string },
  now: number = Date.now(),
): PendingClarification {
  return {
    kind: 'precision',
    original: asked.original.trim(),
    replay: null,
    team: asked.team,
    question: asked.question,
    choices: [...(asked.choices ?? [])].slice(0, 3),
    ...(asked.teams ? { teams: [...asked.teams] } : {}),
    ...(asked.yes ? { yes: asked.yes } : {}),
    askedAt: now,
  };
}

/**
 * « Éteins. », « Éteins tout. » : la musique ou le PC ? (24 décembre 2026, outils manquants, lot 3a.)
 * La demande complétée (« Éteins (précision : le PC) ») repasse par les règles, d'où l'équipe
 * Conversation, qui n'a pas d'outil : « la musique » va à la Musique, « le PC » à l'équipe PC.
 */
export function vagueOffDoubt(text: string, now: number = Date.now()): Clarification | null {
  if (!vagueOff(text)) return null;
  return {
    question: VAGUE_OFF_QUESTION,
    pending: precisionPending({ team: 'conversation', original: text, question: VAGUE_OFF_QUESTION, choices: VAGUE_OFF_CHOICES }, now),
  };
}

/** La phrase d'origine, complétée par la réponse : c'est elle qui est rejouée dans la même équipe. */
export function completedRequest(original: string, answer: string): string {
  const request = original.trim().replace(/[\s.!?…:;,]+$/u, '');
  const said = answer.replace(/\s+/g, ' ').trim().replace(/[\s.!…]+$/u, '');
  return `${request} (précision : ${said})`;
}

const DROP = /^(?:non|nan|non merci|laisse tomber|annule|oublie|rien|laisse|tant pis|aucun|aucune|ni l un ni l autre)(?: (?:non|merci|laisse tomber|jarvis|c est bon|finalement|tant pis))*$/;
const ORDINALS: ReadonlyArray<readonly [RegExp, number]> = [
  [/^(?:1|un|une|premier|premiere|le premier|la premiere|le 1|la 1|le 1er|la 1ere|choix 1|numero 1)$/, 0],
  [/^(?:2|deux|deuxieme|second|seconde|le deuxieme|la deuxieme|le second|la seconde|le 2|la 2|choix 2|numero 2)$/, 1],
  [/^(?:3|trois|troisieme|le troisieme|la troisieme|le 3|la 3|choix 3|numero 3)$/, 2],
];
const LAST = /^(?:le dernier|la derniere|dernier|derniere)$/;
const NEW_REQUEST = /^(?:non )?(?:laisse tomber|annule|oublie ca|tant pis|finalement non) ./;

/**
 * Réponse à la question d'une équipe : « non » ou « laisse tomber » abandonne ; « le deuxième » ou
 * un des choix proposés donne ce choix ; toute autre réponse courte complète la demande. Une
 * réponse longue qui ne reprend aucun choix est une nouvelle demande.
 */
function resolvePrecision(pending: PendingClarification, answer: string, folded: string): ClarificationAnswer {
  if (DROP.test(folded)) return { action: 'drop', reply: 'D’accord, je laisse tomber.' };
  const choices = pending.choices ?? [];
  const bare = folded
    .replace(/^(?:(?:oui|ok|alors|euh|ben|bah) )+/, '')
    .replace(/(?: (?:s il te plait|stp|merci|jarvis))+$/, '')
    .trim();
  const replay = (choice: string): ClarificationAnswer => {
    const team = pending.teams?.[choices.indexOf(choice)];
    return { action: 'replay', text: completedRequest(pending.original, choice), ...(team ? { team } : {}) };
  };
  const picked = LAST.test(bare) ? choices.at(-1) : choices[ORDINALS.find(([pattern]) => pattern.test(bare))?.[1] ?? -1];
  if (picked) return replay(picked);
  for (const choice of choices) {
    const key = foldSentence(choice);
    if (key && (bare === key || bare.endsWith(` ${key}`) || bare.startsWith(`${key} `))) {
      return replay(choice);
    }
  }
  // « oui » tout seul ne choisit pas entre plusieurs choix ; il répond à une question sans choix, ou à un seul choix.
  if (YES.test(folded)) {
    return choices.length >= 2
      ? { action: 'ignore' }
      : { action: 'replay', text: completedRequest(pending.original, pending.yes ?? choices[0] ?? 'oui') };
  }
  // « laisse tomber, mets plutôt… » ou une longue phrase : une nouvelle demande, traitée comme d'habitude.
  if (NEW_REQUEST.test(folded) || folded.split(' ').length > 25) return { action: 'ignore' };
  return { action: 'replay', text: completedRequest(pending.original, answer) };
}

/**
 * Jarvis vient-il de poser une de ces questions (« Tu veux que je mette de la musique ? », « Tu veux
 * dire 1000 watts ? », « Je n’ai pas compris, tu peux répéter ? ») ? L'enceinte garde alors le micro
 * ouvert pour la réponse, même si la discussion sans mot de réveil est coupée dans les réglages.
 */
export function isClarificationQuestion(text: string): boolean {
  const said = text.trim();
  return /^Tu parles de quoi : [^?]{1,120} \?$/.test(said) || said === MUSIC_DOUBT_QUESTION || said === VAGUE_OFF_QUESTION || said === NOT_UNDERSTOOD_REPLY || /^Tu veux dire [^?]{1,60} \?$/.test(said);
}
