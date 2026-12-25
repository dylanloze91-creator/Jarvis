import type { WebContents } from 'electron';
import {
  isSpotifyDeviceQuestion,
  type ChatMessage,
  type PlanRun,
  type StepTurn,
} from '@jarvis/core';
import type { ChatEvent } from '../shared/ipc.js';

/** Un plan en pause : Jarvis attend une réponse (deux minutes, comme ses autres questions). */
export interface PausedPlan {
  run: PlanRun;
  /** Le message de la demande, où le plan est montré coché. */
  messageId: string;
  at: number;
}

/** Une étape jouée comme un tour ordinaire de la discussion. */
export interface StepOfTurn {
  plan: string;
  index: number;
  /** La phrase est la réponse de l'utilisateur à la question de l'étape : elle se montre. */
  answer: boolean;
  /** Ce que l'équipe doit savoir du plan. */
  note: string;
  /** L'étape reprend un fichier trouvé juste avant. */
  files: boolean;
}

/**
 * Ce qu'un appareil reçoit pendant une étape : les outils, les cartes et les nouvelles d'attente. Ni le
 * début ni la fin du tour (le plan a les siens), ni les phrases de l'étape : la réponse finale les
 * reprend. Tout ce qui s'est passé est gardé pour juger l'étape.
 */
export function stepRelay(sender: WebContents, channel: string, shown: { answer: boolean }) {
  const tools: StepTurn['tools'] = [];
  let reply = '';
  let error: string | null = null;
  let asks = false;
  let answered = false;
  let finished = false;
  let secret = false;
  const pass = (event: ChatEvent): void => {
    if (!sender.isDestroyed()) sender.send(channel, event);
  };
  const relay = {
    isDestroyed: () => sender.isDestroyed(),
    send: (_channel: string, event: ChatEvent): void => {
      switch (event.type) {
        case 'started':
          if (shown.answer) pass(event);
          break;
        case 'delta':
          break;
        case 'error':
          error = event.message;
          break;
        case 'done':
          finished = true;
          {
            const last = lastReply(event.messages);
            reply = last?.content.trim() ?? '';
            // Lu dans le presse-papiers : la réponse finale le répète, elle est privée aussi.
            if (last?.private) secret = true;
          }
          break;
        case 'tool_result':
          tools.push({ name: event.toolName, status: event.status, content: event.content });
          if (event.asks || (event.status === 'ok' && isSpotifyDeviceQuestion(event.content))) asks = true;
          pass({ ...event, step: true });
          break;
        case 'confirm':
          pass({ ...event, step: true });
          break;
        case 'mission_proposal':
          answered = true;
          pass(event);
          break;
        case 'atelier':
          answered = true;
          pass(event);
          break;
        default:
          pass(event);
      }
    },
    once: (event: string, listener: () => void) => sender.once(event as 'destroyed', listener),
    removeListener: (event: string, listener: () => void) => sender.removeListener(event as 'destroyed', listener),
  };
  return {
    sender: relay as unknown as WebContents,
    secret: (): boolean => secret,
    result: (how: { question: boolean; cancelled: boolean }): StepTurn => ({
      tools,
      reply: reply || error || '',
      question: how.question || asks,
      ...(answered ? { answered: true } : {}),
      ...(error ? { error } : {}),
      ...(how.cancelled || !finished ? { cancelled: true } : {}),
    }),
  };
}

function lastReply(messages: readonly ChatMessage[]): ChatMessage | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!;
    if (message.role === 'user') return null;
    if (message.role === 'assistant' && message.content.trim()) return message;
  }
  return null;
}
