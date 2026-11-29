import { useCallback, useEffect, useRef, useState } from 'react';
import type { AtelierEtat, PhotoDiscussion, ChatAttachment, ChatMessage, ChatMissionEnvelope, Conversation } from '@jarvis/core';
import type { ChatAttachmentInput, ChatEvent } from '../../../shared/ipc';

export type ChatItem =
  | { kind: 'user'; id: string; text: string; attachments?: ChatAttachment[] }
  | { kind: 'assistant'; id: string; text: string; streaming: boolean }
  | {
      kind: 'tool';
      id: string;
      name: string;
      status: 'running' | 'ok' | 'error' | 'denied';
      content: string;
      /** Dernière étape française, affichée pendant que l'outil tourne. */
      progress?: string;
      /** 5.0.64 : phrase française de l'outil (`summarize`), à la place du nom technique. */
      summary?: string;
    }
  | { kind: 'error'; id: string; text: string }
  /** 5.0.60 : équipe et modèle choisis par le chef d'orchestre pour ce tour. */
  | {
      kind: 'route';
      id: string;
      label: string;
      model: string;
      how: 'calcul' | 'express' | 'cerveau' | 'trieur' | 'mission-directe' | 'direct';
      validation?: {
        phrase: string;
        context: string;
        proposedTeam: string;
        path: 'express' | 'cerveau' | 'trieur';
        teams: { id: string; label: string }[];
      };
    }
  /** 5.0.62 : phrase entendue pendant la discussion vocale, jugée pas pour Jarvis (rien n'est enregistré). */
  | { kind: 'ignored'; id: string; text: string }
  /** Mode direct d'Imager : le modèle a répondu sans Imager à ce qui ressemblait à une demande d'image. */
  | { kind: 'imager_offer'; id: string; text: string }
  | { kind: 'chat_mission'; id: string; envelope: ChatMissionEnvelope }
  /** Atelier 3D : la pièce en 3D, sous la réponse qui la décrit. */
  | { kind: 'atelier'; id: string; etat: Extract<AtelierEtat, { etape: 'piece' }> }
  /** Les yeux (Jarvis Test) : la photo de la caméra de l'imprimante, sous la réponse. */
  | { kind: 'yeux'; id: string; photo: PhotoDiscussion }
  /** « L'assistant qui sait » (Jarvis Test) : les boutons « Ça a marché » / « C'était faux » sous la réponse. */
  | { kind: 'savoir'; id: string; entreeId: string; conversationId: string | null; retour?: 'marche' | 'faux'; ia?: boolean };

export interface PendingConfirmation {
  requestId: string;
  toolName: string;
  details: string;
  command?: string;
  forced?: boolean;
}

let localId = 0;
const nextId = (): string => `local-${(localId += 1)}`;

export interface UseChatOptions {
  /** Appelé avec le texte final de l'assistant à chaque tour, pour la réponse vocale. */
  onAssistantFinal?: (text: string) => void;
  /** 5.0.62 : une phrase de suivi vocale ne s'adressait pas à Jarvis (aucun tour lancé). */
  onNotAddressed?: (text: string) => void;
}

export function useChat(options: UseChatOptions = {}) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  const onAssistantFinal = useRef(options.onAssistantFinal);
  onAssistantFinal.current = options.onAssistantFinal;
  const onNotAddressed = useRef(options.onNotAddressed);
  onNotAddressed.current = options.onNotAddressed;
  /** Un tour est en cours côté main (entre `started` et `done`). */
  const turnRunning = useRef(false);

  useEffect(() => {
    return window.jarvis.chat.onEvent((event: ChatEvent) => {
      switch (event.type) {
        case 'started': {
          turnRunning.current = true;
          setConversationId(event.conversationId);
          setItems((current) => [
            ...closeStreaming(current),
            {
              kind: 'user',
              id: event.message.id,
              text: event.message.content,
              ...(event.message.attachments?.length ? { attachments: event.message.attachments } : {}),
            },
            // Les yeux (étape 2) : la photo jointe montrée à Jarvis, gardée en mémoire seulement.
            ...(event.message.yeux ? [{ kind: 'yeux' as const, id: `yeux-${event.message.id}`, photo: event.message.yeux }] : []),
          ]);
          break;
        }
        case 'notice': {
          setItems((current) => [...current, { kind: 'assistant', id: nextId(), text: event.text, streaming: false }]);
          onAssistantFinal.current?.(event.text);
          break;
        }
        case 'delta': {
          const id = nextId();
          setItems((current) => appendDelta(current, id, event.text));
          break;
        }
        case 'route': {
          setItems((current) => [
            ...closeStreaming(current),
            {
              kind: 'route',
              id: nextId(),
              label: event.label,
              model: event.model,
              how: event.how,
              ...(event.validation ? { validation: event.validation } : {}),
            },
          ]);
          break;
        }
        case 'tool_start': {
          setItems((current) => [
            ...closeStreaming(current),
            {
              kind: 'tool',
              id: event.callId,
              name: event.toolName,
              status: 'running',
              content: '',
              ...(event.summary ? { summary: event.summary } : {}),
            },
          ]);
          break;
        }
        case 'tool_progress': {
          setItems((current) =>
            current.map((item) =>
              item.kind === 'tool' && item.id === event.callId
                ? { ...item, progress: event.message }
                : item,
            ),
          );
          break;
        }
        case 'tool_result': {
          setItems((current) =>
            current.map((item) =>
              item.kind === 'tool' && item.id === event.callId
                ? { ...item, status: event.status, content: event.content, progress: undefined }
                : item,
            ),
          );
          break;
        }
        case 'mission_proposal': {
          setItems((current) => [
            ...closeStreaming(current),
            { kind: 'chat_mission', id: event.message.id, envelope: event.message.chatMission! },
          ]);
          onAssistantFinal.current?.(event.voiceHint);
          break;
        }
        case 'atelier': {
          const etat = event.etat;
          if (etat.etape !== 'piece') break;
          setItems((current) => [...closeStreaming(current), { kind: 'atelier', id: `atelier-${event.messageId}`, etat }]);
          break;
        }
        case 'yeux': {
          const photo = event.photo;
          setItems((current) => [...closeStreaming(current), { kind: 'yeux', id: `yeux-${event.messageId}`, photo }]);
          break;
        }
        case 'mission_card': {
          // Développeur facile : la carte apparaît, rien de plus n'est dit (la phrase vient d'être dite).
          setItems((current) => [
            ...closeStreaming(current),
            { kind: 'chat_mission', id: event.message.id, envelope: event.message.chatMission! },
          ]);
          break;
        }
        case 'mission_update': {
          setItems((current) =>
            current.map((item) =>
              item.kind === 'chat_mission' && item.id === event.messageId
                ? { ...item, envelope: event.envelope }
                : item,
            ),
          );
          if (event.voiceHint) onAssistantFinal.current?.(event.voiceHint);
          break;
        }
        case 'confirm': {
          setConfirmation({
            requestId: event.requestId,
            toolName: event.toolName,
            details: event.details,
            command: event.command,
            forced: event.forced,
          });
          break;
        }
        case 'error': {
          setItems((current) => [...current, { kind: 'error', id: nextId(), text: event.message }]);
          break;
        }
        case 'imager_offer': {
          setItems((current) => [...closeStreaming(current), { kind: 'imager_offer', id: nextId(), text: event.text }]);
          break;
        }
        case 'not_addressed': {
          // Aucun tour n'a démarré pour cette phrase : on ne libère que si rien d'autre ne tourne.
          if (!turnRunning.current) setBusy(false);
          setItems((current) => [...current, { kind: 'ignored', id: nextId(), text: event.text }]);
          onNotAddressed.current?.(event.text);
          break;
        }
        case 'done': {
          turnRunning.current = false;
          setConfirmation(null);
          setBusy(false);
          setConversationId(event.conversationId);
          setItems(closeStreaming);
          const lastAssistant = [...event.messages]
            .reverse()
            .find((message) => message.role === 'assistant' && message.content.trim().length > 0);
          onAssistantFinal.current?.(lastAssistant?.content ?? '');
          // L'assistant qui sait : les boutons de retour sous la réponse de ce tour.
          const savoir = lastAssistant?.savoir;
          if (lastAssistant && savoir?.entreeId) {
            const item = savoirItem(lastAssistant.id, savoir, event.conversationId);
            setItems((current) => (current.some((x) => x.id === item.id) ? current : [...current, item]));
          }
          break;
        }
      }
    });
  }, []);

  const send = useCallback(
    (text: string, source: 'voice' | 'text' = 'text', extra: { followUp?: boolean; attachments?: ChatAttachmentInput[] } = {}) => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || (busy && source !== 'voice')) return;
      setBusy(true);
      void window.jarvis.chat
        .send({
          conversationId,
          text: trimmed,
          source,
          ...(extra.followUp ? { followUp: true } : {}),
          ...(extra.attachments?.length ? { attachments: extra.attachments } : {}),
        })
        .catch(() => {
          setItems((current) => [
            ...current,
            {
              kind: 'error',
              id: nextId(),
              text: "Le message n'a pas pu être envoyé. Réessaie dans un instant.",
            },
          ]);
          setConfirmation(null);
          setBusy(false);
          onAssistantFinal.current?.('');
        });
    },
    [busy, conversationId],
  );

  const cancel = useCallback(() => {
    void window.jarvis.chat.cancel();
    setConfirmation(null);
    setBusy(false);
  }, []);

  const respond = useCallback((requestId: string, approved: boolean) => {
    setConfirmation(null);
    void window.jarvis.chat.respondConfirmation(requestId, approved);
  }, []);

  const reset = useCallback(() => {
    setItems([]);
    setConversationId(null);
    setConfirmation(null);
  }, []);

  const load = useCallback((conversation: Conversation) => {
    setItems(toItems(conversation.messages));
    setConversationId(conversation.id);
    setConfirmation(null);
    void window.jarvis.chat.reloadConversationMissions(conversation.id);
  }, []);

  return { items, busy, confirmation, conversationId, send, cancel, respond, reset, load };
}

/**
 * Le texte s'accumule dans la dernière bulle tant qu'elle est en cours. Un
 * appel d'outil la referme, si bien que la suite de la réponse s'affiche dans
 * une nouvelle bulle, après le résultat de l'outil.
 */
function appendDelta(current: ChatItem[], id: string, text: string): ChatItem[] {
  const last = current.at(-1);
  if (last?.kind === 'assistant' && last.streaming) {
    return [...current.slice(0, -1), { ...last, text: last.text + text }];
  }
  return [...current, { kind: 'assistant', id, text, streaming: true }];
}

function closeStreaming(items: ChatItem[]): ChatItem[] {
  return items.map((item) =>
    item.kind === 'assistant' && item.streaming ? { ...item, streaming: false } : item,
  );
}

function savoirItem(messageId: string, savoir: NonNullable<ChatMessage['savoir']>, conversationId: string | null): Extract<ChatItem, { kind: 'savoir' }> {
  return {
    kind: 'savoir',
    id: `savoir-${messageId}`,
    entreeId: savoir.entreeId ?? '',
    conversationId,
    ...(savoir.retour ? { retour: savoir.retour } : {}),
    ...(savoir.ia ? { ia: true } : {}),
  };
}

export function toItems(messages: ChatMessage[]): ChatItem[] {
  const items: ChatItem[] = [];
  for (const message of messages) {
    if (message.role === 'user') {
      items.push({
        kind: 'user',
        id: message.id,
        text: message.content,
        ...(message.attachments?.length ? { attachments: message.attachments } : {}),
      });
      if (message.yeux) items.push({ kind: 'yeux', id: `yeux-${message.id}`, photo: message.yeux });
    } else if (message.role === 'assistant' && message.content.trim().length > 0) {
      items.push({ kind: 'assistant', id: message.id, text: message.content, streaming: false });
      if (message.atelier?.etape === 'piece') items.push({ kind: 'atelier', id: `atelier-${message.id}`, etat: message.atelier });
      if (message.yeux) items.push({ kind: 'yeux', id: `yeux-${message.id}`, photo: message.yeux });
      if (message.savoir?.entreeId) items.push(savoirItem(message.id, message.savoir, null));
    } else if (message.chatMission) {
      items.push({ kind: 'chat_mission', id: message.id, envelope: message.chatMission });
    } else if (message.role === 'tool') {
      items.push({
        kind: 'tool',
        id: message.id,
        name: message.toolName ?? 'outil',
        status: message.toolStatus ?? inferToolStatus(message.content),
        content: message.content,
      });
    }
  }
  return items;
}

/** Historique d'avant 0.4.10 : pas de statut enregistré, seuls les textes fixes du Tool Manager le trahissent. */
function inferToolStatus(content: string): 'ok' | 'error' | 'denied' {
  if (/^L'utilisateur a refusé cette action\./.test(content)) return 'denied';
  if (/^L'outil « .+ » est désactivé par la politique de sécurité\./.test(content)) return 'denied';
  if (/^Outil inconnu : /.test(content)) return 'error';
  return 'ok';
}
