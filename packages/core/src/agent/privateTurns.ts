/**
 * Contenu privé d'un tour (24 décembre 2026, outils manquants, lot 3a) : ce que l'outil du
 * presse-papiers a lu. Le modèle du tour le reçoit et peut en parler, puis :
 * - le texte lu n'est pas écrit dans l'historique (`sealPrivateMessages`) ;
 * - ni la demande ni la réponse ne vont à la mémoire ni à l'apprentissage (`withoutPrivateTurns`).
 * Le journal d'audit, lui, ne garde que « (contenu non noté) » (`audit/log.ts`).
 */
import type { ChatMessage } from '../types.js';

export const PRIVATE_CONTENT_PLACEHOLDER = '(contenu du presse-papiers : pas gardé dans l’historique)';

/** Les messages tels qu'ils sont enregistrés : le texte lu est retiré, la réponse du tour est marquée. */
export function sealPrivateMessages(messages: readonly ChatMessage[]): ChatMessage[] {
  let inside = false;
  return messages.map((message) => {
    if (message.role === 'user') inside = false;
    if (message.role === 'tool' && message.private) {
      inside = true;
      return { ...message, content: PRIVATE_CONTENT_PLACEHOLDER };
    }
    return inside && message.role === 'assistant' ? { ...message, private: true as const } : message;
  });
}

/** Les réponses tirées d'un contenu privé, masquées pour un appareil qui n'est pas la fenêtre du PC. */
export function hidePrivateAnswers(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.map((message) => (message.private && message.role !== 'user' ? { ...message, content: PRIVATE_ANSWER_ELSEWHERE } : message));
}

/** Ce que le téléphone et les enceintes lisent à la place d'une réponse privée. */
export const PRIVATE_ANSWER_ELSEWHERE = '(Réponse privée, à lire sur le PC.)';

/** Sans les échanges oubliés à la demande de l'utilisateur : le modèle ne les relit plus. */
export function withoutForgotten(messages: readonly ChatMessage[]): ChatMessage[] {
  return messages.filter((message) => !message.forgotten);
}

/** Sans les échanges où quelque chose de privé a été lu (la demande, l'outil et la réponse), ni ceux qui ont été oubliés. */
export function withoutPrivateTurns(messages: readonly ChatMessage[]): ChatMessage[] {
  return turnsOf(messages).filter((turn) => !turn.some((message) => message.private || message.forgotten)).flat();
}

/** Sans les échanges où une photo a été regardée, ni ceux avec VX (demande privée) : ils ne partent jamais vers un service en ligne. */
export function withoutPhotoTurns(messages: readonly ChatMessage[]): ChatMessage[] {
  return turnsOf(messages).filter((turn) => !turn.some((message) => message.yeux || (message.role === 'user' && message.private))).flat();
}

export function turnsOf(messages: readonly ChatMessage[]): ChatMessage[][] {
  const turns: ChatMessage[][] = [];
  for (const message of messages) {
    if (message.role === 'user' || !turns.length) turns.push([]);
    turns.at(-1)!.push(message);
  }
  return turns;
}
