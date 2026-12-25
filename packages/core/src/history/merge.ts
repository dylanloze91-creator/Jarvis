import type { ChatMessage, Conversation } from '../types.js';

/**
 * La même discussion sur le PC, le téléphone et les enceintes (outils manquants, lot 5a, 25 décembre
 * 2026) : deux appareils peuvent parler en même temps. Avant, chaque tour réécrivait toute la
 * discussion telle qu'il l'avait lue au départ : le dernier qui finissait effaçait les messages de
 * l'autre. Un tour ne fait plus qu'**ajouter ses messages** à la discussion enregistrée.
 */

/** Un appel d'outil resté sans résultat (tour coupé au milieu) ne se relit pas : le modèle s'y perdrait. */
function closedCalls(messages: readonly ChatMessage[]): ChatMessage[] {
  const answered = new Set(messages.filter((message) => message.role === 'tool').map((message) => message.toolCallId));
  return messages.flatMap((message) => {
    if (!message.toolCalls?.length || message.toolCalls.every((call) => answered.has(call.id))) return [message];
    const toolCalls = message.toolCalls.filter((call) => answered.has(call.id));
    if (toolCalls.length) return [{ ...message, toolCalls }];
    if (!message.content.trim()) return [];
    const { toolCalls: _dropped, ...rest } = message;
    return [rest];
  });
}

/**
 * Le bloc d'un tour (la phrase, puis ce qui y répond) dans la discussion enregistrée. La phrase y est
 * déjà : le bloc prend sa place, d'un seul tenant, même si un autre appareil a parlé entre-temps.
 * Sinon il va à la fin. Rien d'autre ne bouge, rien n'est retiré.
 */
export function mergeTurn(stored: readonly ChatMessage[], turn: readonly ChatMessage[]): ChatMessage[] {
  const block = closedCalls(turn);
  const ids = new Set(turn.map((message) => message.id));
  const at = stored.findIndex((message) => ids.has(message.id));
  if (at < 0) return [...stored, ...block];
  const before = stored.slice(0, at);
  const after = stored.slice(at).filter((message) => !ids.has(message.id));
  return [...before, ...block, ...after];
}

/** La discussion jusqu'à la fin de ce tour : ce que l'appareil qui a parlé montre et lit à voix haute. */
export function upToTurn(messages: readonly ChatMessage[], turn: readonly ChatMessage[]): ChatMessage[] {
  const ids = new Set(turn.map((message) => message.id));
  const last = messages.reduce((found, message, index) => (ids.has(message.id) ? index : found), -1);
  return last < 0 ? [...messages] : messages.slice(0, last + 1);
}

/**
 * Ce qu'un tour lit de la discussion : sans la phrase d'un autre tour encore en cours (ou coupé avant
 * d'avoir répondu), à laquelle le modèle répondrait aussi.
 */
export function settledMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.some((message) => message.pending) ? messages.filter((message) => !message.pending) : [...messages];
}

/** Un message de la discussion, modifié sur place (carte de mission). `null` : il n'y est pas. */
export function patchMessage(conversation: Conversation, id: string, change: (message: ChatMessage) => ChatMessage): Conversation | null {
  if (!conversation.messages.some((message) => message.id === id)) return null;
  return { ...conversation, updatedAt: Date.now(), messages: conversation.messages.map((message) => (message.id === id ? change(message) : message)) };
}
