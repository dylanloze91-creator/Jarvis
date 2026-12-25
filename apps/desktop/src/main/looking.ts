import { LOOKING_AFTER_MS, lookingPhrase, type OrchestraTeam } from '@jarvis/core';
import type { ChatEvent } from '../shared/ipc.js';

/** Dès qu'un de ces événements part, Jarvis a répondu, ou c'est à l'utilisateur de répondre. */
const ANSWERS: ReadonlySet<ChatEvent['type']> = new Set(['delta', 'confirm', 'mission_proposal', 'atelier', 'error', 'done']);

/**
 * « Je regarde. » pendant un tour qui dure (lot 5a). À l'écran dès que l'équipe est choisie ; à la voix
 * une seule fois, et seulement si rien n'est sorti au bout d'environ une seconde.
 */
export class Looking {
  private timer: ReturnType<typeof setTimeout> | null;
  private team: OrchestraTeam | null = null;
  private slow: string | null = null;

  constructor(
    private readonly emit: (event: ChatEvent) => void,
    private readonly turn: { text: string; voice: boolean; startedAt: number; signal: AbortSignal; afterMs?: number | undefined },
  ) {
    this.timer = setTimeout(() => this.tell(true), Math.max(0, turn.startedAt + (turn.afterMs ?? LOOKING_AFTER_MS) - Date.now()));
    this.timer.unref?.();
    turn.signal.addEventListener('abort', () => this.over(), { once: true });
  }

  /** L'équipe est choisie. `slow` : un modèle lent, qui donne déjà ses propres nouvelles à l'écran. */
  chosen(team: OrchestraTeam, slow: string | null = null): void {
    this.team = team;
    this.slow = slow;
    // Une simple conversation répond vite, et l'écran montre déjà que Jarvis réfléchit.
    if (this.timer && !slow && team !== 'conversation' && team !== 'code') this.tell(false);
  }

  /** À appeler pour chaque événement du tour. */
  saw(event: ChatEvent): void {
    if (ANSWERS.has(event.type)) this.over();
  }

  over(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private tell(aloud: boolean): void {
    const phrase = lookingPhrase(this.team, this.turn.text);
    if (aloud) this.timer = null;
    this.emit({
      type: 'waiting',
      message: this.slow ? `${this.slow} réfléchit…` : phrase.replace(/\.$/u, '…'),
      elapsedMs: Date.now() - this.turn.startedAt,
      ...(aloud && this.turn.voice ? { say: phrase } : {}),
    });
  }
}
