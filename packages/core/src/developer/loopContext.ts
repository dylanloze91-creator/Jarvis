import { estimateTokens, fitToContext, messagesTokens } from '../history/budget.js';
import type { ChatMessage } from '../types.js';

/**
 * La boucle du modèle de code doit tenir dans son contexte. Au-delà, Ollama retire le début sans le dire :
 * la consigne et la demande partent en premier. Ici, on retire dans l'ordre inverse de ce qui sert :
 * les vieux résultats d'outils (le modèle peut les redemander), puis le contenu des vieux appels
 * d'écriture (il est dans le fichier), et seulement après, on raccourcit le reste.
 */

export interface LoopRoom {
  system: string;
  tools: readonly unknown[];
  limit: number;
  /** Place gardée pour la réponse. */
  reserve?: number;
}

/** Les derniers résultats restent entiers : c'est sur eux que le modèle travaille. */
const KEEP_LAST_RESULTS = 2;
/** Un résultat plus court que ça ne vaut pas la peine d'être retiré. */
const SHORT_RESULT_TOKENS = 80;
const TEMPLATE_TOKENS = 220;
const LONG_ARGUMENT = 400;

export const OLD_RESULT =
  '[Ancien résultat retiré pour faire de la place. Refais l’appel si tu en as encore besoin.]';
const OLD_ARGUMENT = '[contenu déjà traité, retiré pour faire de la place]';

function lighterCalls(message: ChatMessage): ChatMessage {
  if (!message.toolCalls?.length) return message;
  return {
    ...message,
    toolCalls: message.toolCalls.map((call) => ({
      ...call,
      arguments: Object.fromEntries(
        Object.entries(call.arguments).map(([name, value]) => [
          name,
          typeof value === 'string' && value.length > LONG_ARGUMENT ? OLD_ARGUMENT : value,
        ]),
      ),
    })),
  };
}

export function fitLoopMessages(
  messages: readonly ChatMessage[],
  room: LoopRoom,
): { messages: ChatMessage[]; trimmed: ReadonlySet<string> } {
  const trimmed = new Set<string>();
  // La réponse ne peut pas réserver plus de la moitié du contexte.
  const reserve = Math.min(room.reserve ?? 1_000, Math.floor(room.limit / 2));
  const free =
    room.limit -
    reserve -
    TEMPLATE_TOKENS -
    estimateTokens(room.system) -
    (room.tools.length ? estimateTokens(JSON.stringify(room.tools)) : 0);
  let kept = [...messages];
  if (messagesTokens(kept) <= free) return { messages: kept, trimmed };

  // La réflexion des vieux tours part d'abord : ce qu'elle a donné est dans les appels et les fichiers.
  const lastAnswer = kept.findLastIndex((message) => message.role === 'assistant');
  kept = kept.map((message, index) => {
    if (!message.thinking || index === lastAnswer) return message;
    const { thinking: _old, ...rest } = message;
    return rest;
  });
  if (messagesTokens(kept) <= free) return { messages: kept, trimmed };

  const results = kept.flatMap((message, index) => (message.role === 'tool' ? [index] : []));
  const old = results.slice(0, Math.max(0, results.length - KEEP_LAST_RESULTS));
  for (const index of old) {
    const message = kept[index]!;
    if (estimateTokens(message.content) <= SHORT_RESULT_TOKENS) continue;
    kept[index] = { ...message, content: OLD_RESULT };
    trimmed.add(message.id);
    if (messagesTokens(kept) <= free) return { messages: kept, trimmed };
  }

  const lastCall = kept.findLastIndex((message) => message.toolCalls?.length);
  kept = kept.map((message, index) => (index < lastCall ? lighterCalls(message) : message));
  if (messagesTokens(kept) <= free) return { messages: kept, trimmed };

  const before = kept;
  const fitted = fitToContext(kept, { ...room, reserve, turnFrom: 0 });
  fitted.forEach((message, index) => {
    if (message.role === 'tool' && message.content !== before[index]?.content) trimmed.add(message.id);
  });
  return { messages: fitted, trimmed };
}
