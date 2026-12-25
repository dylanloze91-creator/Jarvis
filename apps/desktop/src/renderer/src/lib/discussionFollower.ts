import type { Conversation } from '@jarvis/core';
import type { DiscussionChange, DiscussionState } from '../../../shared/ipc';

/** Ce que la fenêtre montre en ce moment. */
export interface ShownChat {
  conversationId: string | null;
  busy: boolean;
  load(conversation: Conversation): void;
  reset(): void;
}

/**
 * La discussion commune, côté fenêtre (lot 5a) : elle reprend celle en cours à l'ouverture, puis se
 * rafraîchit quand le téléphone, Siri ou une enceinte y a parlé. Une vieille discussion ouverte depuis
 * l'historique n'est pas dérangée, un tour de la fenêtre non plus (la relecture attend sa fin). Rien n'est
 * lu à voix haute ici : chaque appareil dit ses propres réponses.
 */
export class DiscussionFollower {
  /** La discussion en cours, telle que le PC l'a dite en dernier. */
  private current: string | null = null;
  /** Un autre appareil a parlé pendant un tour de la fenêtre. */
  private stale = false;

  constructor(
    private readonly chat: () => ShownChat,
    private readonly api: {
      state(): Promise<DiscussionState>;
      startNew(): Promise<void>;
      get(id: string): Promise<Conversation | null>;
    },
  ) {}

  async open(): Promise<void> {
    const state = await this.api.state();
    if (!state.shared || !state.id || this.current) return;
    this.current = state.id;
    if (this.chat().conversationId === null) await this.refresh();
  }

  async change(change: DiscussionChange): Promise<void> {
    const shown = this.chat().conversationId;
    const follows = shown === null || shown === this.current || shown === change.id;
    this.current = change.id;
    if (follows && change.from?.kind !== 'fenetre') await this.refresh();
  }

  /** Le tour de la fenêtre est fini : ce qui s'est dit ailleurs pendant ce temps s'affiche. */
  async turnEnded(): Promise<void> {
    if (!this.stale) return;
    this.stale = false;
    await this.refresh();
  }

  /** « Nouvelle discussion » : une page blanche ici, et pour tous les appareils si la discussion est commune. */
  startNew(): void {
    this.chat().reset();
    void this.api.startNew().catch(() => undefined);
  }

  private async refresh(): Promise<void> {
    const id = this.current;
    if (!id) return;
    if (this.wait()) return;
    const conversation = await this.api.get(id).catch(() => null);
    if (this.current !== id || this.wait()) return;
    if (conversation) this.chat().load(conversation);
    else this.chat().reset();
  }

  private wait(): boolean {
    if (this.chat().busy) this.stale = true;
    return this.chat().busy;
  }
}
