import {
  readRecap,
  recapRequest,
  recapWithoutModel,
  recapWork,
  RECAP_SYSTEM_PROMPT,
  type ConversationRecap,
  type ConversationStore,
} from '@jarvis/core';
import { IdleWork, type IdleWorkDeps } from './idleWork.js';

export interface RecapKeeperDeps extends IdleWorkDeps {
  store: ConversationStore;
}

/** Après la réponse : une question de suite arrive souvent dans les secondes qui suivent. */
const DELAY_MS = 3_000;
const REPLY_TOKENS = 700;
/** Après un résumé raté, il faut autant de nouveaux messages avant de réessayer. */
const RETRY_AFTER_MESSAGES = 4;

/**
 * Met à jour le résumé d'une discussion après la réponse, en arrière-plan (outils manquants, lot 5a). Un
 * nouveau tour, sur n'importe quel appareil, l'arrête net. Un résumé raté laisse l'ancien ; la discussion
 * enregistrée, elle, n'est jamais raccourcie.
 */
export class RecapKeeper extends IdleWork<RecapKeeperDeps> {
  private readonly failedAt = new Map<string, number>();

  constructor(deps: RecapKeeperDeps) {
    super(deps, DELAY_MS);
  }

  /** Une mise à jour ; vrai s'il reste des échanges à résumer. */
  protected async update(id: string, signal: AbortSignal): Promise<boolean> {
    const now = (): number => this.now();
    const conversation = await this.deps.store.get(id);
    const work = conversation && recapWork(conversation, now());
    if (!conversation || !work) return false;
    if (conversation.messages.length < (this.failedAt.get(id) ?? 0) + RETRY_AFTER_MESSAGES) return false;
    let recap: ConversationRecap;
    if (work.empty) recap = recapWithoutModel(work, now());
    else {
      const model = this.deps.model();
      if (!model || !(await model.loaded())) return false;
      const reply = await this.ask(model.provider, RECAP_SYSTEM_PROMPT, recapRequest(work), REPLY_TOKENS, signal);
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
}
