import { createMessage, type LLMProvider } from '@jarvis/core';

/** Le modèle qui parle, tel que la discussion s'en sert déjà : rien n'est chargé pour un travail d'arrière-plan. */
export interface IdleModel {
  provider: LLMProvider;
  /** Est-il déjà en mémoire ? Sinon, le travail attend. */
  loaded: () => Promise<boolean>;
}

export interface IdleWorkDeps {
  /** `null` : pas de chef d'orchestre, rien ne se fait en arrière-plan. */
  model: () => IdleModel | null;
  /** Un tour, une mission, une image, un entraînement : la carte graphique sert, le travail attend. */
  busy: () => boolean;
  now?: () => number;
  delayMs?: number;
  log?: (line: string) => void;
}

const DEADLINE_MS = 90_000;

/**
 * Un travail fait après la réponse, quand Jarvis n'a rien d'autre à faire (outils manquants, lots 5a et
 * 5b) : résumer une longue discussion, relever ce qui est durable. Un nouveau tour, sur n'importe quel
 * appareil, l'arrête net ; il repart après.
 */
export abstract class IdleWork<Deps extends IdleWorkDeps = IdleWorkDeps> {
  private readonly waiting = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: AbortController | null = null;

  constructor(
    protected readonly deps: Deps,
    /** Le calme attendu après la réponse. */
    private readonly quietMs: number,
  ) {}

  /** Un passage sur cette discussion ; vrai s'il en reste. */
  protected abstract update(conversationId: string, signal: AbortSignal): Promise<boolean>;

  get working(): boolean {
    return this.running !== null;
  }

  /** Un tour vient de finir dans cette discussion. */
  after(conversationId: string): void {
    this.waiting.add(conversationId);
    this.schedule();
  }

  /** Jarvis a mieux à faire : le passage en cours s'arrête, il repartira après la réponse. */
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
    }, delayMs ?? this.deps.delayMs ?? this.quietMs);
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
        // Arrêté par un tour : la discussion reste à faire, le tour qui finit relance.
        if (controller.signal.aborted) return;
        if (!more) this.waiting.delete(id);
      }
    } finally {
      this.running = null;
    }
    if (this.waiting.size) this.schedule();
  }

  protected now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** La réponse du modèle ; `null` : arrêté, trop long ou en erreur. */
  protected async ask(provider: LLMProvider, system: string, request: string, maxTokens: number, signal: AbortSignal): Promise<string | null> {
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system,
        messages: [createMessage('user', request)],
        temperature: 0,
        maxTokens,
        signal: AbortSignal.any([signal, AbortSignal.timeout(DEADLINE_MS)]),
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
