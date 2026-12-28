/**
 * Le grand contexte de la tête (28 décembre 2026).
 *
 * Qwen 4 reçoit 131 072 jetons au lieu de 8 192, sur un PC dont la mémoire le permet. Mesuré sur ce
 * genre de PC (64 Go) : tout est retrouvé dans un texte de 99 600 jetons, et il reste 25 Go libres, contre
 * 33 Go avec 8 192.
 *
 * La taille ne dépend que du modèle, de sa place et du PC, jamais de la demande : Ollama recharge un
 * modèle (65 s) dès qu'on le demande avec une autre taille. VX suit la même règle (`BRAIN_NUM_CTX`).
 */
import type { ModelPlace } from '../agent/orchestraTeams.js';
import { estimateTokens, exchangesOf } from '../history/budget.js';
import { OLLAMA_RECOMMENDED_NUM_CTX } from '../providers/ollama.js';
import type { ChatMessage } from '../types.js';

export const HEAD_NUM_CTX = 131_072;
/** Un PC vendu « 64 Go » en montre un peu moins à Windows. */
export const HEAD_MIN_RAM_BYTES = 60 * 1024 ** 3;

/** Contexte demandé pour un modèle du chef d'orchestre. `ramBytes` : mémoire du PC, 0 si inconnue. */
export function modelNumCtx(model: string, place: ModelPlace, ramBytes = 0): number {
  const head = place === 'carte' && /^qwen4:35b/i.test(model.trim());
  return head && ramBytes >= HEAD_MIN_RAM_BYTES ? HEAD_NUM_CTX : OLLAMA_RECOMMENDED_NUM_CTX;
}

/** Au-delà, le texte ne tient plus, avec les outils et la consigne, chez le petit modèle qui parle. */
const LONG_TEXT_TOKENS = 4_000;
const LONG_TEXT_CHARS = 10_000;
/** Un long texte reste entier sous les yeux de la tête pendant ce nombre d'échanges. */
const LONG_TEXT_EXCHANGES = 10;
/** Où se trouve la demande quand un long texte est collé : au début ou à la fin. */
const REQUEST_CHARS = 200;

export function isLongText(text: string): boolean {
  return text.length >= LONG_TEXT_CHARS && estimateTokens(text) >= LONG_TEXT_TOKENS;
}

/** La première phrase et la dernière ligne (si elle est courte) : les règles ne lisent pas le reste comme un ordre. */
export function requestOfLongText(text: string): string {
  const whole = text.trim();
  const first = whole.slice(0, REQUEST_CHARS).split(/\n|(?<=[.:?!…])\s/u, 1)[0]!;
  const last = whole.slice(whole.lastIndexOf('\n') + 1).trim();
  return last.length <= REQUEST_CHARS ? `${first}\n${last}` : first;
}

const NOT_ABOUT = /\b(?:il (?:y a|fait|est|faut|faudrait|me|te)|est[- ]il|fait[- ]il|y a-t-il|faut[- ]il)\b/giu;
const ELSEWHERE = /\b(?:internet|le web|le net|google|en ligne|actualit[ée]s?|m[ée]t[ée]o|cherche|trouve[- ]moi)(?![\p{L}])/iu;
const ABOUT_TEXT =
  /(?<![\p{L}])(?:il|elle|ils|elles|dont|dedans|texte|article|document|histoire|récit|chapitre|partie|passage|paragraphe|page|phrase|début|fin|suite|résumé|résume|auteur|auteure|autrice|personnages?)(?![\p{L}])/iu;

/** « Quelle est la meilleure partie ? », « il dit quoi des prix actuels ? » : la phrase parle du long texte, pas du monde. */
export function refersToText(text: string): boolean {
  return !ELSEWHERE.test(text) && ABOUT_TEXT.test(text.replace(NOT_ABOUT, ' '));
}

/** « Retiens ceci : … », « garde ça en mémoire : … » : la mémoire, pas la tête. « Que faut-il en retenir ? » est une question. */
export function asksToKeep(text: string): boolean {
  return /^\W*(?:jarvis,?\s+)?(?:(?:peux[- ]tu|tu peux|il faut que tu|je veux que tu)\s+)?(?:(?:me|te|bien|le|la)\s+)*(?:retiens|retenir|retiennes|souviens[- ]toi|m[ée]morise[rs]?|garde[rs]?\s.{0,20}en m[ée]moire)(?![\p{L}])/iu.test(text);
}

/** Le premier long texte donné dans les derniers échanges ; `null` : aucun. */
export function longTextFrom(messages: readonly ChatMessage[]): string | null {
  const recent = exchangesOf(messages).slice(-LONG_TEXT_EXCHANGES).flat();
  return recent.find((message) => message.role === 'user' && isLongText(message.content))?.id ?? null;
}

/** Ce que le résumé remplace, sans le long texte ni ce qui le suit : la tête les garde mot pour mot. */
export function coveredBefore(messages: readonly ChatMessage[], covered: ReadonlySet<string>, from: string): ReadonlySet<string> {
  const at = messages.findIndex((message) => message.id === from);
  return new Set(messages.slice(0, Math.max(0, at)).filter((message) => covered.has(message.id)).map((message) => message.id));
}

/** Vitesse de lecture mesurée de Qwen 4 sur une RTX 3080 (99 618 jetons en 226 s). */
const READ_TOKENS_PER_SECOND = 440;

/** Minutes de lecture d'un long texte, au plus ; 0 : pas la peine d'en parler. */
export function readingMinutes(text: string): number {
  return isLongText(text) ? Math.ceil(estimateTokens(text) / READ_TOKENS_PER_SECOND / 60) : 0;
}

/** Ollama n'a pas la mémoire qu'il faut pour cette taille. */
export function isOutOfMemory(message: string): boolean {
  return /requires more system memory|out of memory|failed to allocate|unable to allocate|not enough memory/i.test(message);
}
