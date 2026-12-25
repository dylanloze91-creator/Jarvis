import {
  createMessage,
  readRecap,
  recapRequest,
  recapWithoutModel,
  recapWork,
  RECAP_SYSTEM_PROMPT,
  type ConversationRecap,
  type ConversationStore,
  type LLMProvider,
} from '@jarvis/core';

/** Le modèle qui résume, tel que la discussion s'en sert déjà : rien n'est chargé pour un résumé. */
export interface RecapModel {
  provider: LLMProvider;
  /** Est-il déjà en mémoire ? Sinon, le résumé attend. */
  loaded: () => Promise<boolean>;
}

export interface RecapKeeperDeps {
  store: ConversationStore;
  /** `null` : pas de chef d'orchestre, la discussion part entière au modèle, comme avant. */
  model: () => RecapModel | null;
  /** Un tour, une mission, une image, un entraînement : la carte graphique sert, le résumé attend. */
  busy: () => boolean;
  now?: () => number;
  delayMs?: number;
  log?: (line: string) => void;
}

/** Après la réponse : une question de suite arrive souvent dans les secondes qui suivent. */
const DELAY_MS = 3_000;
const DEADLINE_MS = 90_000;
const REPLY_TOKENS = 700;
/** Après un résumé raté, il faut autant de nouveaux messages avant de réessayer. */
const RETRY_AFTER_MESSAGES = 4;

/**
 * Met à jour le résumé d'une discussion après la réponse, en arrière-plan (outils manquants, lot 5a). Un
 * nouveau tour, sur n'importe quel appareil, l'arrête net. Un résumé raté laisse l'ancien ; la discussion
 * enregistrée, elle, n'est jamais raccourcie.
 */
export class RecapKeeper {
  private readonly waiting = new Set<string>();
  private readonly failedAt = new Map<string, number>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: AbortController | null = null;

  constructor(private readonly deps: RecapKeeperDeps) {}

  /** Un tour vient de finir dans cette discussion. */
  after(conversationId: string): void {
    this.waiting.add(conversationId);
    this.schedule();
  }

  /** Jarvis a mieux à faire : le résumé en cours s'arrête, il repartira après la réponse. */
  cancel(): void {
    this.running?.abort();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Plus rien en cours : ce qui attendait repart. */
  resume(delayMs?: number): void {
    if (this.waiting.size) this.schedule(delayMs);
  }

  private schedule(delayMs?: number): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.pass();
    }, delayMs ?? this.deps.delayMs ?? DELAY_MS);
    this.timer.unref?.();
  }

  private async pass(): Promise<void> {
    if (!this.waiting.size) return;
    if (this.running || this.deps.busy()) return this.schedule();
    const controller = new AbortController();
    this.running = controller;
    try {
      for (const id of [...this.waiting]) {
        const more = await this.update(id, controller.signal).catch(() => false);
        // Arrêté par un tour : la discussion reste à résumer, le tour qui finit relance.
        if (controller.signal.aborted) return;
        if (!more) this.waiting.delete(id);
      }
    } finally {
      this.running = null;
    }
    if (this.waiting.size) this.schedule();
  }

  /** Une mise à jour ; vrai s'il reste des échanges à résumer. */
  private async update(id: string, signal: AbortSignal): Promise<boolean> {
    const now = this.deps.now ?? Date.now;
    const conversation = await this.deps.store.get(id);
    const work = conversation && recapWork(conversation, now());
    if (!conversation || !work) return false;
    if (conversation.messages.length < (this.failedAt.get(id) ?? 0) + RETRY_AFTER_MESSAGES) return false;
    let recap: ConversationRecap;
    if (work.empty) recap = recapWithoutModel(work, now());
    else {
      const model = this.deps.model();
      if (!model || !(await model.loaded())) return false;
      const reply = await this.ask(model.provider, recapRequest(work), AbortSignal.any([signal, AbortSignal.timeout(DEADLINE_MS)]));
      if (signal.aborted) return true;
      const read = reply === null ? null : readRecap(reply, work, now());
      if (!read) {
        this.failedAt.set(id, conversation.messages.length);
        this.deps.log?.('[jarvis] résumé de la discussion illisible : l’ancien est gardé.');
        return false;
      }
      if (read.refused.length) this.deps.log?.(`[jarvis] résumé de la discussion : ${read.refused.length} ligne(s) écartée(s).`);
      recap = read.recap;
    }
    this.failedAt.delete(id);
    const saved = await this.deps.store.update(id, (stored) => {
      // Effacé, supprimé ou mis à jour entre-temps : celui-ci ne compte plus.
      if (!stored || stored.recap?.updatedAt !== work.before?.updatedAt || !stored.messages.some((message) => message.id === work.upTo)) return null;
      return { ...stored, recap };
    });
    return saved?.recap === recap && recapWork(saved, now()) !== null;
  }

  private async ask(provider: LLMProvider, request: string, signal: AbortSignal): Promise<string | null> {
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system: RECAP_SYSTEM_PROMPT,
        messages: [createMessage('user', request)],
        temperature: 0,
        maxTokens: REPLY_TOKENS,
        signal,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') return null;
      }
    } catch {
      return null;
    }
    return reply;
  }
}
