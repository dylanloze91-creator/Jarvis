import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceLabel, hiddenStep, type AtelierEtat, type ChatAttachment, type ChatMessage, type ChatMissionEnvelope, type ChatPlan, type Conversation, type PhotoDiscussion, type VideoJointe } from '@jarvis/core';
import type { ChatAttachmentInput, ChatEvent } from '../../../shared/ipc';

export type ChatItem =
  | {
      kind: 'user';
      id: string;
      text: string;
      attachments?: ChatAttachment[];
      /** La photo montrée aux yeux de Jarvis avec cette question. */
      yeux?: PhotoDiscussion;
      /** Venue d'un autre appareil : « Salon », « Téléphone ». */
      from?: string;
      /** Demande en plusieurs étapes : où en est chacune. */
      plan?: ChatPlan;
    }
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
      how: 'calcul' | 'express' | 'ordre' | 'cerveau' | 'trieur' | 'mission-directe' | 'direct' | 'changement';
      /** Filet de sécurité : l'équipe qui a passé la demande à celle-ci. */
      from?: string;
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
  /** Bases du quotidien : un rappel, un minuteur ou un réveil vient de sonner (ligne d'écran, pas enregistrée). */
  | {
      kind: 'reminder';
      id: string;
      reminderId: string;
      title: string;
      text: string;
      missed: boolean;
      /** Lot 6 : une nouvelle de Jarvis, pas un rappel. `question` : elle attend « oui » ou « non ». */
      news?: 'dite' | 'question';
    }
  /** Lot 5b : Jarvis vient de retenir quelque chose tout seul. */
  | { kind: 'retained'; id: string; facts: { id: string; content: string }[] };

/** Ce qu'il faut pour écrire la ligne d'un rappel qui sonne. */
export type ReminderNotice = Omit<Extract<ChatItem, { kind: 'reminder' }>, 'kind' | 'id'>;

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
  onAssistantFinal?: (text: string, news?: string) => void;
  /** Une phrase à dire tout de suite, pendant que la réponse se prépare (« D’accord, je fais ça en deux étapes. »). */
  onSay?: (text: string) => void;
  /** 5.0.62 : une phrase de suivi vocale ne s'adressait pas à Jarvis (aucun tour lancé). */
  onNotAddressed?: (text: string) => void;
}

const RIEN_A_DIRE = { reponse: '', nouvelle: '' };

/**
 * Ce qui se dit à voix haute à la fin d'un tour : la réponse à la dernière phrase, jamais celle d'une phrase d'avant. Un tour
 * sans réponse ne dit rien. `nouvelle` : ce que Jarvis ajoute de lui-même, dit après (sources retirées).
 */
export function aDireDuTour(messages: readonly ChatMessage[]): { reponse: string; nouvelle: string } {
  const dites = messages.slice(messages.findLastIndex((message) => message.role === 'user') + 1).filter((message) => message.role === 'assistant' && message.content.trim().length > 0);
  return { reponse: dites.findLast((message) => !message.news)?.content ?? '', nouvelle: dites.at(-1)?.news ? dites.at(-1)!.content : '' };
}

export function useChat(options: UseChatOptions = {}) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);
  /** Nouvelle d'attente (« Je charge Qwen 4… ») : affichée près de la saisie, jamais dans la discussion. */
  const [waiting, setWaiting] = useState<string | null>(null);
  const onAssistantFinal = useRef(options.onAssistantFinal);
  onAssistantFinal.current = options.onAssistantFinal;
  const onSay = useRef(options.onSay);
  onSay.current = options.onSay;
  const onNotAddressed = useRef(options.onNotAddressed);
  onNotAddressed.current = options.onNotAddressed;
  /** Un tour est en cours côté main (entre `started` et `done`). */
  const turnRunning = useRef(false);
  /** « Stop », ou le bouton : ce que ce tour a laissé ne se dit pas. */
  const arrete = useRef(false);

  useEffect(() => {
    return window.jarvis.chat.onEvent((event: ChatEvent) => {
      switch (event.type) {
        case 'waiting': {
          setWaiting(event.message);
          if (event.say) onSay.current?.(event.say);
          break;
        }
        case 'plan': {
          setItems((current) => withPlan(current, event.messageId, event.plan));
          break;
        }
        case 'started': {
          turnRunning.current = true;
          setWaiting(null);
          setConversationId(event.conversationId);
          setItems((current) => [
            ...closeStreaming(current),
            {
              kind: 'user',
              id: event.message.id,
              text: event.message.content,
              ...(event.message.attachments?.length ? { attachments: event.message.attachments } : {}),
              ...(event.message.yeux ? { yeux: event.message.yeux } : {}),
              ...(event.message.plan ? { plan: event.message.plan } : {}),
            },
          ]);
          break;
        }
        case 'delta': {
          const id = nextId();
          setItems((current) => appendDelta(current, id, event.text));
          // L'annonce « Je passe la main à Qwen 4 » n'efface pas la nouvelle : la réponse, si.
          if (event.text.trim() && !event.text.startsWith('Je passe la main')) setWaiting(null);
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
              ...(event.from ? { from: event.from } : {}),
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
        case 'news': {
          setItems((current) => [...closeStreaming(current), { kind: 'assistant', id: event.message.id, text: event.message.content, streaming: false }]);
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
        case 'mission_update': {
          setItems((current) =>
            current.map((item) =>
              item.kind === 'chat_mission' && item.id === event.messageId
                ? { ...item, envelope: event.envelope }
                : item,
            ),
          );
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
          setWaiting(null);
          setConfirmation(null);
          setBusy(false);
          setConversationId(event.conversationId);
          setItems(closeStreaming);
          const { reponse, nouvelle } = arrete.current ? RIEN_A_DIRE : aDireDuTour(event.messages);
          arrete.current = false;
          onAssistantFinal.current?.(reponse, nouvelle);
          break;
        }
      }
    });
  }, []);

  const send = useCallback(
    (text: string, source: 'voice' | 'text' = 'text', extra: { followUp?: boolean; attachments?: ChatAttachmentInput[]; video?: VideoJointe } = {}) => {
      const trimmed = text.trim();
      if (trimmed.length === 0 || (busy && source !== 'voice')) return;
      setBusy(true);
      arrete.current = false;
      void window.jarvis.chat
        .send({
          conversationId,
          text: trimmed,
          source,
          ...(extra.followUp ? { followUp: true } : {}),
          ...(extra.attachments?.length ? { attachments: extra.attachments } : {}),
          ...(extra.video ? { video: extra.video } : {}),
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
    arrete.current = busy;
    void window.jarvis.chat.cancel();
    setConfirmation(null);
    setWaiting(null);
    setBusy(false);
  }, [busy]);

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

  /** Un rappel sonne : sa ligne s'ajoute à la discussion affichée (rien n'est enregistré). */
  const notice = useCallback((reminder: ReminderNotice) => {
    setItems((current) => withNotice(current, { kind: 'reminder', id: nextId(), ...reminder }));
  }, []);

  /** Le petit signe « Retenu : … · Oublie ça » ; un seul à la fois. */
  const retained = useCallback((facts: { id: string; content: string }[]) => {
    if (facts.length) setItems((current) => withNotice(current.filter((item) => item.kind !== 'retained'), { kind: 'retained', id: nextId(), facts }));
  }, []);

  return { items, busy, waiting, confirmation, conversationId, send, cancel, respond, reset, load, notice, retained };
}

/**
 * La ligne d'un rappel qui sonne, ou de ce qui vient d'être retenu. Pendant qu'une réponse s'écrit, elle se place juste avant la bulle
 * en cours : le texte de la réponse continue dans la même bulle.
 */
export function withNotice(items: ChatItem[], notice: Extract<ChatItem, { kind: 'reminder' | 'retained' }>): ChatItem[] {
  const last = items.at(-1);
  if (last?.kind === 'assistant' && last.streaming) return [...items.slice(0, -1), notice, last];
  return [...items, notice];
}

/** Les cases d'une demande en plusieurs étapes avancent sous la phrase de l'utilisateur. */
export function withPlan(items: ChatItem[], messageId: string, plan: ChatPlan): ChatItem[] {
  return items.map((item) => (item.kind === 'user' && item.id === messageId ? { ...item, plan } : item));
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

export function toItems(messages: ChatMessage[]): ChatItem[] {
  const items: ChatItem[] = [];
  for (const message of messages) {
    // La phrase et la réponse d'une étape : le plan coché et la réponse finale les disent déjà.
    if (hiddenStep(message)) continue;
    if (message.role === 'user') {
      items.push({
        kind: 'user',
        id: message.id,
        text: message.content,
        ...(message.attachments?.length ? { attachments: message.attachments } : {}),
        ...(message.yeux ? { yeux: message.yeux } : {}),
        ...(message.from && message.from.kind !== 'fenetre' ? { from: deviceLabel(message.from) } : {}),
        ...(message.plan ? { plan: message.plan } : {}),
      });
    } else if (message.role === 'assistant' && message.content.trim().length > 0) {
      items.push({ kind: 'assistant', id: message.id, text: message.content, streaming: false });
      if (message.atelier?.etape === 'piece') items.push({ kind: 'atelier', id: `atelier-${message.id}`, etat: message.atelier });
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
