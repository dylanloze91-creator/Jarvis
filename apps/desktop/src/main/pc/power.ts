/**
 * Veille, arrêt et redémarrage du PC (outils manquants, lot 3a, 24 décembre 2026).
 *
 * Le délai est tenu par **Jarvis**, pas par Windows : `shutdown /t 60` ferme les applications de force
 * au bout du délai (Windows ajoute `/f` tout seul), et un document non enregistré serait perdu. Ici,
 * `shutdown /s /t 0` part à la fin du délai, sans `/f` : Windows montre les applications qui empêchent
 * l'arrêt. Jarvis fermé pendant le délai : rien ne s'éteint.
 */
import type { PowerAction } from '@jarvis/core';
import { run, runPowerShell, type RunResult } from '../tools/platform/exec.js';

/** Le temps d'entendre l'annonce et de dire « annule ». */
export const POWER_DELAY_MS: Record<PowerAction, number> = { eteindre: 60_000, redemarrer: 60_000, veille: 10_000 };

const SLEEP_SCRIPT =
  "Add-Type -AssemblyName System.Windows.Forms; if (-not [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)) { exit 1 }";

export interface PowerPending {
  action: PowerAction;
  at: number;
}

export interface PowerDeps {
  shutdown?: (args: string[]) => Promise<RunResult>;
  suspend?: () => Promise<RunResult>;
  /** Windows a refusé à la fin du délai : personne n'attend plus la réponse, il faut le dire. */
  onFailure?: (action: PowerAction, reason: string) => void;
  delays?: Partial<Record<PowerAction, number>>;
}

export class PowerControl {
  private waiting: (PowerPending & { timer: ReturnType<typeof setTimeout> }) | null = null;

  constructor(private readonly deps: PowerDeps = {}) {}

  delayMs(action: PowerAction): number {
    return this.deps.delays?.[action] ?? POWER_DELAY_MS[action];
  }

  pending(): PowerPending | null {
    return this.waiting ? { action: this.waiting.action, at: this.waiting.at } : null;
  }

  /** Une nouvelle demande acceptée remplace celle qui attendait. */
  schedule(action: PowerAction): PowerPending {
    this.cancel();
    const delay = this.delayMs(action);
    const at = Date.now() + delay;
    this.waiting = {
      action,
      at,
      timer: setTimeout(() => {
        this.waiting = null;
        void this.perform(action);
      }, delay),
    };
    return { action, at };
  }

  /** Rend ce qui a été annulé, ou `null` s'il n'y avait rien. */
  cancel(): PowerAction | null {
    if (!this.waiting) return null;
    clearTimeout(this.waiting.timer);
    const { action } = this.waiting;
    this.waiting = null;
    return action;
  }

  private async perform(action: PowerAction): Promise<void> {
    const shutdown = this.deps.shutdown ?? ((args: string[]) => run('shutdown.exe', args, { timeoutMs: 20_000 }));
    const suspend = this.deps.suspend ?? (() => runPowerShell(SLEEP_SCRIPT, { timeoutMs: 60_000 }));
    try {
      const result = await (action === 'veille' ? suspend() : shutdown([action === 'eteindre' ? '/s' : '/r', '/t', '0']));
      // Au réveil, le script de la veille a dépassé son délai : c'est normal, le PC dormait.
      if (result.code !== 0 && !result.timedOut) this.deps.onFailure?.(action, (result.stderr || result.stdout || `code ${result.code}`).trim());
    } catch (error) {
      this.deps.onFailure?.(action, error instanceof Error ? error.message : String(error));
    }
  }
}
