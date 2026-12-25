import { randomBytes } from 'node:crypto';
import {
  SIRI_BUSY,
  SIRI_FAILED,
  SIRI_REPLY_DEADLINE_MS,
  SIRI_SESSION_IDLE_MS,
  SIRI_STILL_WORKING,
  SIRI_TITLE_PREFIX,
  scrubSharedPaths,
  siriAnswer,
  siriSpeech,
  type ChatMessage,
  type ConversationStore,
  type SiriAnswer,
  type SiriOutcome,
} from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../../shared/ipc.js';
import type { PhoneFilesBridge } from './partage.js';
import type { PhoneShortcut } from './store.js';

/**
 * Parler à Jarvis depuis un raccourci de l'iPhone (« Dis Siri, Jarvis »), sans ouvrir la page.
 *
 * - Une discussion par clé de raccourci, continuée tant que les demandes s'enchaînent (nouvelle
 *   après dix minutes de silence), enregistrée dans l'historique du PC sous « Siri · … ».
 * - Rien de plus que la page du téléphone : mêmes outils, mêmes règles. Mais il n'y a pas d'écran
 *   pour lire une carte : **toute confirmation est refusée d'office**, comme pour une enceinte, et
 *   Jarvis le dit. Une mission proposée n'est jamais lancée d'ici.
 * - Une demande à la fois par clé. Si Jarvis n'a pas fini dans le délai, le raccourci reçoit une
 *   phrase d'attente et le tour continue sur le PC : la réponse se lit dans Jarvis, sur le téléphone.
 */

/** La session de chat d'une clé : la même forme que celle de la page du téléphone. */
export interface SiriChat {
  send(sender: SiriSender, input: SendChatInput): Promise<void>;
  respondConfirmation(requestId: string, approved: boolean): void;
  cancel(): void;
}

export interface SiriSender {
  isDestroyed(): boolean;
  send(channel: string, event: ChatEvent): void;
  once(event: 'destroyed', listener: () => void): void;
  removeListener(event: 'destroyed', listener: () => void): void;
}

export interface PhoneSiriDeps {
  /** Une session de chat par clé de raccourci (jamais celle de la page ni de la fenêtre). */
  chatFor: (shortcutId: string) => SiriChat;
  /** Historique du PC, pour préfixer le titre de la discussion. */
  conversations?: Pick<ConversationStore, 'update'>;
  /** Discussion commune au PC, au téléphone et aux enceintes : la demande va dans celle en cours. */
  sharedDiscussion?: () => boolean;
  /** Fichiers fabriqués pendant le tour : offerts au téléphone qui a créé la clé. */
  files?: PhoneFilesBridge;
  /** La réponse est arrivée après la phrase d'attente : le téléphone peut être prévenu. */
  onLateAnswer?: (deviceId: string, ok: boolean) => void;
  /** Délai de réponse au raccourci. Absent : 25 s. */
  deadlineMs?: number;
  now?: () => number;
  log?: (line: string) => void;
}

/** Où en est la dernière demande restée sans réponse dite : en cours, ou prête à lire. */
export type SiriPending = 'running' | 'ready' | null;

interface SiriSession {
  shortcutId: string;
  deviceId: string;
  chat: SiriChat;
  conversationId: string | null;
  busy: boolean;
  lastAt: number;
  pending: SiriPending;
}

function lastAssistant(messages: readonly ChatMessage[]): { text: string; id: string | null } {
  const lastUser = messages.map((message) => message.role).lastIndexOf('user');
  const answers = messages.slice(lastUser + 1).filter((message) => message.role === 'assistant' && !message.news && message.content.trim());
  return {
    text: answers.map((message) => message.content.trim()).join('\n'),
    id: answers.length ? answers[answers.length - 1]!.id : null,
  };
}

export class PhoneSiri {
  private readonly sessions = new Map<string, SiriSession>();

  constructor(private readonly deps: PhoneSiriDeps) {}

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  /** Ce que la page du téléphone montre pour sa clé : la discussion et une réponse en attente. */
  view(shortcut: PhoneShortcut | null): { conversationId: string | null; pending: SiriPending } {
    const session = shortcut ? this.sessions.get(shortcut.id) : undefined;
    return { conversationId: session?.conversationId ?? null, pending: session?.pending ?? null };
  }

  /** La page a montré la réponse en attente. */
  seen(shortcut: PhoneShortcut | null): void {
    const session = shortcut ? this.sessions.get(shortcut.id) : undefined;
    if (session && session.pending === 'ready') session.pending = null;
  }

  /** Clé supprimée ou remplacée : sa discussion s'arrête là, un tour en cours est annulé. */
  forget(shortcutId: string): void {
    const session = this.sessions.get(shortcutId);
    if (!session) return;
    this.sessions.delete(shortcutId);
    if (session.busy) session.chat.cancel();
  }

  /** Téléphone retiré : sa clé n'existe plus, sa session non plus. */
  forgetDevice(deviceId: string): void {
    for (const session of [...this.sessions.values()]) if (session.deviceId === deviceId) this.forget(session.shortcutId);
  }

  /** Arrêt du serveur : plus aucun tour ne doit continuer pour un raccourci. */
  stop(): void {
    for (const session of [...this.sessions.values()]) this.forget(session.shortcutId);
  }

  /** Une demande dictée. Rend toujours une phrase à dire, jamais une erreur brute. */
  async ask(shortcut: PhoneShortcut, text: string): Promise<{ status: number; body: SiriAnswer }> {
    const now = this.now();
    let session = this.sessions.get(shortcut.id);
    if (!session) {
      session = {
        shortcutId: shortcut.id,
        deviceId: shortcut.deviceId,
        chat: this.deps.chatFor(shortcut.id),
        conversationId: null,
        busy: false,
        lastAt: now,
        pending: null,
      };
      this.sessions.set(shortcut.id, session);
    }
    // Une demande à la fois : celle d'avant travaille peut-être encore sur le PC.
    if (session.busy) return { status: 429, body: { dire: SIRI_BUSY, continuer: 'non' } };
    const shared = this.deps.sharedDiscussion?.() === true;
    if (shared || (session.conversationId && now - session.lastAt > SIRI_SESSION_IDLE_MS)) session.conversationId = null;
    session.busy = true;
    session.lastAt = now;
    session.pending = null;

    const live = session;
    const turn = this.runTurn(live, text).finally(() => {
      live.busy = false;
      live.lastAt = this.now();
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<'late'>((resolve) => {
      timer = setTimeout(() => resolve('late'), this.deps.deadlineMs ?? SIRI_REPLY_DEADLINE_MS);
    });
    const first = await Promise.race([turn, late]);
    if (timer) clearTimeout(timer);
    if (first !== 'late') return { status: 200, body: first.answer };

    // Trop long pour Siri : le tour continue sur le PC, la réponse se lira dans Jarvis.
    live.pending = 'running';
    void turn.then((result) => {
      if (this.sessions.get(live.shortcutId) !== live) return;
      live.pending = 'ready';
      try {
        this.deps.onLateAnswer?.(live.deviceId, result.ok);
      } catch {
        /* prévenir le téléphone est un plus : son échec ne change rien */
      }
    });
    return { status: 200, body: { dire: SIRI_STILL_WORKING, continuer: 'non', enCours: true } };
  }

  /** Un tour de la session de la clé. Ne lève jamais. */
  private async runTurn(session: SiriSession, text: string): Promise<{ answer: SiriAnswer; ok: boolean }> {
    const { files } = this.deps;
    const turnId = randomBytes(8).toString('hex');
    const wasNew = session.conversationId === null && this.deps.sharedDiscussion?.() !== true;
    const outcome: SiriOutcome = { reply: '', refused: false, missionProposal: false, error: null };
    const seen: { answerId: string | null; conversationId: string | null; news: string } = { answerId: null, conversationId: session.conversationId, news: '' };
    // Un fichier fabriqué pendant le tour (image, capture, pièce) est offert au téléphone de la clé :
    // il le retrouvera dans la discussion. Son chemin sur le PC n'est jamais dit.
    const scrub = (value: string): string =>
      files
        ? scrubSharedPaths(value, { roots: files.roots(), lookup: (path) => files.offer(session.deviceId, turnId, path) }).text
        : value;
    const sender: SiriSender = {
      isDestroyed: () => false,
      send: (_channel, event) => {
        switch (event.type) {
          case 'started':
            seen.conversationId = event.conversationId;
            session.conversationId = event.conversationId;
            break;
          case 'delta':
            // « Je passe la main à Qwen 4… » n'est pas la réponse.
            if (event.notice) break;
            outcome.reply += event.text;
            if (event.whole) outcome.whole = true;
            break;
          case 'tool_result':
            if (event.status === 'ok') scrub(event.content);
            break;
          case 'confirm':
            // Pas d'écran pour lire la carte : refusée d'office, et Jarvis le dira.
            // Pendant une demande en plusieurs étapes, sa réponse finale le dit avec le reste.
            if (!event.step) outcome.refused = true;
            session.chat.respondConfirmation(event.requestId, false);
            break;
          case 'mission_proposal':
            outcome.missionProposal = true;
            break;
          case 'news':
            seen.news = event.message.content;
            break;
          case 'error':
            outcome.error = event.message;
            break;
          case 'done': {
            const last = lastAssistant(event.messages);
            if (!outcome.reply.trim() && last.text) outcome.reply = last.text;
            seen.answerId = last.id;
            seen.conversationId = event.conversationId;
            session.conversationId = event.conversationId;
            break;
          }
          default:
            break;
        }
      },
      once: () => undefined,
      removeListener: () => undefined,
    };
    let failed = false;
    try {
      await session.chat.send(sender, {
        conversationId: session.conversationId,
        text,
        source: 'voice',
        place: { kind: 'telephone', siri: true },
      });
    } catch (error) {
      failed = true;
      outcome.error = error instanceof Error ? error.message : String(error);
      this.deps.log?.(`[raccourci] tour en échec : ${outcome.error}`);
    }
    outcome.reply = scrub(outcome.reply.trim());
    if (files && seen.conversationId && seen.answerId) files.anchor(session.deviceId, turnId, seen.conversationId, seen.answerId);
    if (wasNew && seen.conversationId) await this.title(seen.conversationId);
    const answer = failed && !outcome.reply ? { dire: SIRI_FAILED, continuer: 'non' as const } : siriAnswer(outcome);
    // Ce que Jarvis ajoute de lui-même vient après : la suite à écouter reste celle de la réponse.
    if (seen.news) answer.dire = siriSpeech(`${answer.dire} ${seen.news}`);
    return { answer, ok: !failed && !outcome.error };
  }

  /** Titre de l'historique préfixé « Siri · » (format inchangé par ailleurs). */
  private async title(conversationId: string): Promise<void> {
    const store = this.deps.conversations;
    if (!store) return;
    try {
      await store.update(conversationId, (conversation) =>
        !conversation || conversation.title.startsWith(SIRI_TITLE_PREFIX)
          ? null
          : { ...conversation, title: `${SIRI_TITLE_PREFIX}${conversation.title}` },
      );
    } catch (error) {
      this.deps.log?.(`[raccourci] titre non changé : ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
