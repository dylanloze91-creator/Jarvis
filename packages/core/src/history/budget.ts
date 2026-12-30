import type { ChatMessage } from '../types.js';

/**
 * Tout ce qu'une équipe envoie à son modèle doit tenir dans son contexte (outils manquants, lot 5a) :
 * au-delà, Ollama coupe le début sans le dire, et la première chose perdue est ce que l'utilisateur a dit.
 * Rien n'est retiré de la discussion enregistrée : seul ce qui part au modèle est choisi ici.
 */

/** Gardé pour la réponse du modèle. */
export const REPLY_RESERVE_TOKENS = 1_000;
/** Ce que le gabarit du modèle ajoute autour des outils et de la discussion. */
const TEMPLATE_TOKENS = 220;
const MESSAGE_TOKENS = 7;
/** Un résultat d'outil d'un échange passé : l'essentiel est dans la réponse qui le suit. */
const PAST_RESULT_TOKENS = 220;
const SHORTEST_TOKENS = 60;

const CUT = '\n[… la suite est coupée : trop long …]';

const PIECES = /(\p{L}[\p{L}\p{M}]*)|(\d)|(\s+)|([^\p{L}\d\s])/gu;

/**
 * Combien de jetons fait un texte, en comptant large. Calé le 25 décembre 2026 sur le vrai découpage de
 * Qwen 2.5 (français, JSON, code, chemins, chiffres) : 10 à 25 % au-dessus, jamais en dessous sur un message entier.
 */
export function estimateTokens(text: string): number {
  let total = 0;
  let spaced = false;
  for (const [, word, digit, space, sign] of text.matchAll(PIECES)) {
    if (word !== undefined) {
      const marks = word.match(/\P{ASCII}/gu)?.length ?? 0;
      const capitals = word.slice(1).replace(/[^A-Z]/gu, '').length;
      total += word.length <= 3 && !marks ? 1 : 0.55 + 0.2 * word.length + 0.35 * marks + 0.4 * capitals;
    } else if (digit !== undefined) total += spaced ? 2 : 1;
    else if (space !== undefined) total += space === ' ' ? 0 : 1;
    else if (sign !== undefined) total += sign.codePointAt(0)! > 0x2fff ? 3 : sign.codePointAt(0)! > 0x7f ? 1 : 0.8;
    spaced = space !== undefined;
  }
  return Math.ceil(total * 1.05);
}

const sizeOf = (message: ChatMessage): number =>
  MESSAGE_TOKENS + estimateTokens(message.content) + (message.thinking ? estimateTokens(message.thinking) : 0) + (message.toolCalls?.length ? estimateTokens(JSON.stringify(message.toolCalls.map(({ name, arguments: args }) => ({ name, args })))) + 12 : 0);
const sum = (messages: readonly ChatMessage[]): number => messages.reduce((total, message) => total + sizeOf(message), 0);

export const messagesTokens = sum;

/** Le début du texte, en `tokens` jetons au plus, avec la marque de la coupe. */
export function clipTokens(text: string, tokens: number): string {
  const whole = estimateTokens(text);
  if (whole <= tokens) return text;
  const room = Math.max(1, tokens - estimateTokens(CUT));
  let length = Math.floor((text.length * room) / whole);
  while (length > 0 && estimateTokens(text.slice(0, length)) > room) length = Math.floor(length * 0.9);
  return `${text.slice(0, length).trimEnd()}${CUT}`;
}

/** Un texte collé trop long pour le modèle : son début et sa fin, où se trouve en général la demande. */
function clipMiddle(text: string, tokens: number): string {
  if (estimateTokens(text) <= tokens) return text;
  const tail = text.slice(-Math.min(600, Math.floor(text.length / 4)));
  return `${clipTokens(text, Math.max(SHORTEST_TOKENS, tokens - estimateTokens(tail)))}\n${tail}`;
}

const clipResults = (messages: readonly ChatMessage[], tokens: number): ChatMessage[] =>
  messages.map((message) => (message.role === 'tool' ? { ...message, content: clipTokens(message.content, tokens) } : message));

/** Les échanges d'une discussion : une phrase de l'utilisateur et tout ce qui la suit. */
export function exchangesOf(messages: readonly ChatMessage[]): ChatMessage[][] {
  const exchanges: ChatMessage[][] = [];
  for (const message of messages) {
    if (message.role === 'user' || !exchanges.length) exchanges.push([]);
    exchanges.at(-1)!.push(message);
  }
  return exchanges;
}

export interface ContextRoom {
  system: string;
  tools: readonly unknown[];
  /** Taille du contexte du modèle (`num_ctx`). */
  limit: number;
  /** Rang de la phrase du tour en cours : elle et ce qui la suit ne sont jamais retirés. */
  turnFrom: number;
  reserve?: number;
  /** Messages que le résumé de la discussion couvre déjà : ils ne partent pas. */
  covered?: ReadonlySet<string>;
}

/**
 * Les messages à envoyer. Tout tient : rien ne change. Sinon, dans l'ordre : les longs résultats
 * d'outils des échanges passés, puis les échanges les plus anciens, entiers ; et seulement après, les
 * résultats du tour en cours et un texte collé trop long.
 */
export function fitToContext(messages: readonly ChatMessage[], room: ContextRoom): ChatMessage[] {
  const free =
    room.limit - (room.reserve ?? REPLY_RESERVE_TOKENS) - TEMPLATE_TOKENS - estimateTokens(room.system) - (room.tools.length ? estimateTokens(JSON.stringify(room.tools)) : 0);
  const { covered } = room;
  const past = messages.slice(0, room.turnFrom).filter((message) => !covered?.has(message.id));
  const current = messages.slice(room.turnFrom);
  if (sum(past) + sum(current) <= free) return [...past, ...current];
  const turn = fitTurn(current, free);
  let left = free - sum(turn);
  const kept: ChatMessage[][] = [];
  for (const [index, exchange] of exchangesOf(past).reverse().entries()) {
    // Le dernier échange garde ses résultats entiers s'ils tiennent : « et le deuxième ? » s'y réfère.
    const fits = [...(index === 0 ? [exchange] : []), clipResults(exchange, PAST_RESULT_TOKENS), ...(index === 0 ? [clipResults(exchange, SHORTEST_TOKENS)] : [])].find(
      (version) => sum(version) <= left,
    );
    if (!fits) break;
    kept.unshift(fits);
    left -= sum(fits);
  }
  return [...kept.flat(), ...turn];
}

/** Le tour en cours : tous ses messages, les textes les plus longs raccourcis s'il le faut. */
function fitTurn(turn: readonly ChatMessage[], free: number): ChatMessage[] {
  if (sum(turn) <= free) return [...turn];
  const results = turn.filter((message) => message.role === 'tool');
  if (results.length) {
    let cap = Math.max(...results.map((message) => estimateTokens(message.content)));
    while (cap > SHORTEST_TOKENS) {
      cap = Math.max(SHORTEST_TOKENS, Math.floor(cap * 0.85));
      const shorter = clipResults(turn, cap);
      if (sum(shorter) <= free) return shorter;
    }
  }
  const shortened = clipResults(turn, SHORTEST_TOKENS);
  let cap = Math.max(...shortened.map((message) => estimateTokens(message.content)));
  while (cap > SHORTEST_TOKENS) {
    cap = Math.max(SHORTEST_TOKENS, Math.floor(cap * 0.85));
    const shorter = shortened.map((message) => ({ ...message, content: clipMiddle(message.content, cap) }));
    if (sum(shorter) <= free) return shorter;
  }
  return shortened.map((message) => ({ ...message, content: clipMiddle(message.content, SHORTEST_TOKENS) }));
}
