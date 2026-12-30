/**
 * Carte 11b, point 3 — le soir, le modèle qui parle réunit les ratés qui se ressemblent. Même cadre que le tri des idées :
 * seulement s'il est déjà chargé, jamais pendant un tour, une mission ou un jeu ; un tour l'arrête net.
 */
import { IdleWork, type IdleWorkDeps } from '../discussion/idleWork.js';
import { isEvening } from '../idees/triDuSoir.js';
import type { RatesService } from './service.js';

export interface TriDesRatesDeps extends IdleWorkDeps {
  rates: Pick<RatesService, 'resteARanger' | 'ranger'>;
}

const QUIET_MS = 6 * 60_000;
const RETRY_AFTER_MS = 6 * 60 * 60_000;
const REPLY_TOKENS = 1_600;

export class TriDesRates extends IdleWork<TriDesRatesDeps> {
  private failedAt = Number.NEGATIVE_INFINITY;

  constructor(deps: TriDesRatesDeps) {
    super(deps, QUIET_MS);
  }

  turnEnded(): void {
    if (isEvening(this.now())) this.after('rates');
  }

  protected async update(_key: string, signal: AbortSignal): Promise<boolean> {
    const now = this.now();
    if (!isEvening(now) || now - this.failedAt < RETRY_AFTER_MS || !(await this.deps.rates.resteARanger())) return false;
    const model = this.deps.model();
    if (!model || !(await model.loaded())) return false;
    const fait = await this.deps.rates
      .ranger(async (system, user) => {
        const reply = await this.ask(model.provider, system, user, REPLY_TOKENS, signal);
        if (reply === null) throw new Error('sans réponse');
        return reply;
      })
      .catch(() => ({ lus: 1, ranges: 0 }));
    if (signal.aborted) return true;
    if (fait.lus && !fait.ranges) this.failedAt = now;
    this.deps.log?.(fait.ranges ? `tri des ratés : ${fait.ranges} rangé(s).` : 'tri des ratés : réponse illisible, rien n’a changé.');
    return fait.ranges > 0 && (await this.deps.rates.resteARanger());
  }
}
