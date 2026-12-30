/**
 * Carte 09e, point 2 — le tri du soir de la boîte à idées, fait quand Jarvis n'a rien d'autre à faire.
 *
 * Même cadre que le résumé des discussions (`IdleWork`) : le modèle qui parle, **seulement s'il est déjà chargé**
 * (rien n'est chargé ni téléchargé pour ça), jamais pendant un tour, une mission, une image ou un jeu ; un nouveau
 * tour l'arrête net. Il ne fait que proposer (`IdeesService.trier`) : le carnet n'est pas touché.
 */
import { IdleWork, type IdleWorkDeps } from '../discussion/idleWork.js';

export interface TriDuSoirDeps extends IdleWorkDeps {
  idees: {
    resteATrier(): Promise<boolean>;
    trier(ask: (system: string, user: string) => Promise<string>): Promise<{ lues: number; proposees: number }>;
  };
}

/** Le calme attendu après la dernière réponse. */
const QUIET_MS = 5 * 60_000;
/** Après un tri raté (réponse illisible), pas de nouvel essai avant. */
const RETRY_AFTER_MS = 6 * 60 * 60_000;
/** Quinze idées par question (`TRI_MAX_IDEES`), un titre et un projet chacune, même en JSON aéré. */
const REPLY_TOKENS = 1_600;
const KEY = 'idees';

/** « Le soir » : de 19 h à minuit, à l'heure du PC. */
export function isEvening(now: number): boolean {
  return new Date(now).getHours() >= 19;
}

export class TriDuSoir extends IdleWork<TriDuSoirDeps> {
  private failedAt = Number.NEGATIVE_INFINITY;

  constructor(deps: TriDuSoirDeps) {
    super(deps, QUIET_MS);
  }

  /** Un tour vient de finir. Le soir, les idées neuves attendent leur tri ; le jour, rien. */
  turnEnded(): void {
    if (isEvening(this.now())) this.after(KEY);
  }

  protected async update(_key: string, signal: AbortSignal): Promise<boolean> {
    const now = this.now();
    if (!isEvening(now) || now - this.failedAt < RETRY_AFTER_MS) return false;
    if (!(await this.deps.idees.resteATrier())) return false;
    const model = this.deps.model();
    // Pas de chef d'orchestre, ou le modèle n'est plus en mémoire : le prochain tour du soir relancera.
    if (!model || !(await model.loaded())) return false;
    const done = await this.deps.idees.trier(async (system, user) => {
      const reply = await this.ask(model.provider, system, user, REPLY_TOKENS, signal);
      if (reply === null) throw new Error('sans réponse');
      return reply;
    });
    // Arrêté par un tour : à refaire après lui.
    if (signal.aborted) return true;
    if (done.lues > 0 && done.proposees === 0) {
      this.failedAt = now;
      this.deps.log?.('tri des idées : réponse illisible, rien n’est proposé.');
    } else if (done.proposees > 0) this.deps.log?.(`tri des idées : ${done.proposees} proposition(s) pour ${done.lues} idée(s).`);
    // Un gros arriéré passe par questions de quinze : s'il en reste et que celle-ci a servi, la suivante part au prochain calme.
    return done.proposees > 0 && (await this.deps.idees.resteATrier());
  }
}
