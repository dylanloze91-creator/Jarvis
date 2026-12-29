/**
 * Qwen 4 par Strata (tâche 05d, réglage `settings.strata`, absent = Jarvis d'avant). Ce service dit si Strata doit
 * servir, compte ce qui passe par lui et ce qui retombe sur Ollama, et tient la règle « jamais Qwen 4 chargé deux fois ».
 * Le chemin lui-même est dans le cœur (`strataFetch`).
 *
 * Premier temps : Strata est lancé à la main (ou par le testeur) ; Jarvis s'en sert, le surveille et lui fait rendre la
 * carte. Boucle locale seulement, rien n'est envoyé dehors, les variables d'Ollama ne bougent pas.
 */
import { StrataLauncher, strataLaunchPlan, type StrataLaunchPlan } from './strataLauncher.js';
import { isQwen4, strataFetch, strataLocalUrl, type Settings, type StrataTransport } from '@jarvis/core';

export const STRATA_DEFAULT_URL = 'http://127.0.0.1:8099';
/** Une phrase de relais reste à dire pendant ce temps. */
const NOTICE_MS = 120_000;
const CHECK_MS = 60_000;
const WATCH_MS = 30_000;
/** Après trois lancements ratés de suite, Jarvis attend avant de réessayer. */
const MAX_FAILED_STARTS = 3;
const RETRY_AFTER_MS = 10 * 60_000;

export interface StrataStatus {
  wanted: boolean;
  state: 'coupe' | 'pret' | 'absent' | 'demarrage';
  /** Phrase française pour les réglages et le journal. */
  detail: string;
  /** Demandes servies par Strata, et demandes retombées sur Ollama, depuis le lancement. */
  served: number;
  relays: number;
  /** Jetons que Strata lit au plus (fixé à son lancement). */
  maxContext: number | null;
}

export interface StrataDeps {
  getSettings: () => Pick<Settings, 'strata' | 'vx' | 'provider'>;
  /** Les serveurs Ollama où Qwen 4 pourrait être resté chargé. */
  ollamaUrls: () => string[];
  fetch?: typeof fetch;
  /** Où noter que Jarvis a lancé Strata. */
  stateFile?: () => string;
  /** Lance et arrête Strata. Absent : celui du PC. Essais : remplacé. */
  launcher?: StrataLauncher;
  now?: () => number;
  log?: (line: string) => void;
}

export class StrataService {
  private deps: StrataDeps | null = null;
  private served = 0;
  private relays = 0;
  private lastRelay: { at: number; why: string } | null = null;
  private maxContext: number | null = null;
  private alive: boolean | null = null;
  /** Qwen 4 a pu être chargé dans Ollama (relais, lancement) : à vérifier avant de servir par Strata. */
  private ollamaChecked = 0;
  private launcher = new StrataLauncher();
  /** Un jeu a la carte : Strata ne se relance pas tout seul. */
  private held = false;
  private starting = false;
  private failedStarts = 0;
  private lastFailure = 0;
  private startProblem: string | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private queue: Promise<void> = Promise.resolve();

  configure(deps: StrataDeps): void {
    this.deps = deps;
    this.launcher = deps.launcher ?? new StrataLauncher({ log: deps.log, stateFile: deps.stateFile });
  }

  /** Ce que Jarvis lancerait, s'il lance Strata lui-même. */
  private plan(): StrataLaunchPlan | { error: string } | null {
    const base = this.base();
    if (!base) return null;
    return strataLaunchPlan(this.deps?.getSettings().strata, Number(new URL(base).port) || 80);
  }

  /**
   * Met Strata en accord avec le réglage : appelé au démarrage, après un enregistrement des réglages, toutes les trente
   * secondes et après un relais. Lancé par Jarvis et tombé : relancé. Un appel à la fois ; ne lève jamais.
   */
  sync(): Promise<void> {
    const next = this.queue.then(() => this.apply()).catch(() => undefined);
    this.queue = next;
    return next;
  }

  private async apply(): Promise<void> {
    const plan = this.plan();
    if (!this.base() || !plan || 'error' in plan) {
      this.startProblem = plan && 'error' in plan ? plan.error : null;
      // Réglage coupé : le Strata que Jarvis a lancé s'arrête ; un Strata lancé à la main n'est pas touché.
      if (!this.base() && this.lastPlan) await this.launcher.stop(this.lastPlan);
      if (this.base()) await this.check();
      return;
    }
    this.lastPlan = plan;
    if ((await this.check()) || this.held) {
      this.failedStarts = 0;
      this.startProblem = null;
      return;
    }
    if (this.failedStarts >= MAX_FAILED_STARTS && this.now() - this.lastFailure < RETRY_AFTER_MS) return;
    this.starting = true;
    try {
      // Qwen 4 quitte Ollama avant que Strata le charge : jamais les deux.
      this.ollamaChecked = 0;
      await this.leaveOllama();
      this.startProblem = await this.launcher.start(plan);
      if (!this.startProblem && !(await this.check())) this.startProblem = 'Strata est lancé mais ne répond pas encore.';
    } finally {
      this.starting = false;
    }
    if (this.startProblem) {
      this.failedStarts += 1;
      this.lastFailure = this.now();
      this.log(this.startProblem);
    } else {
      this.failedStarts = 0;
      this.log('Strata est prêt.');
    }
  }

  private lastPlan: StrataLaunchPlan | null = null;

  /** Surveille Strata tant que Jarvis tourne. */
  start(): void {
    if (this.timer) return;
    void this.sync();
    this.timer = setInterval(() => void this.sync(), WATCH_MS);
    this.timer.unref?.();
  }

  /** Fermeture de Jarvis : le Strata qu'il a lancé s'arrête avec lui. */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.queue;
    if (this.lastPlan) await this.launcher.stop(this.lastPlan);
  }

  /** Un jeu s'ouvre ou se ferme : pendant la partie, Strata rend la carte et ne revient pas tout seul. */
  async hold(on: boolean): Promise<void> {
    this.held = on;
    if (on) await this.release();
    else await this.sync();
  }

  private now(): number {
    return (this.deps?.now ?? Date.now)();
  }

  private get send(): typeof fetch {
    return this.deps?.fetch ?? fetch;
  }

  private log(line: string): void {
    this.deps?.log?.(`[strata] ${line}`);
  }

  /** Pourquoi Strata ne sert pas, ou `null` s'il doit servir. */
  private refusal(): string | null {
    const settings = this.deps?.getSettings();
    if (!settings || settings.strata?.enabled !== true || settings.provider !== 'ollama') return 'Qwen 4 passe par Ollama, comme avant.';
    // VX charge encore Qwen 4 dans Ollama : les deux ensemble, ce serait le modèle chargé deux fois.
    if (settings.vx?.enabled === true) return 'VX se sert encore de Qwen 4 par Ollama : Strata attend que VX passe par lui aussi.';
    if (!strataLocalUrl(settings.strata.url?.trim() || STRATA_DEFAULT_URL)) return 'L’adresse de Strata n’est pas sur ce PC : Qwen 4 passe par Ollama.';
    return null;
  }

  /** Adresse de Strata s'il doit servir. Strata arrêté : l'adresse quand même, le relais vers Ollama se dit et se compte. */
  base(): string | null {
    if (this.refusal()) return null;
    return strataLocalUrl(this.deps?.getSettings().strata?.url?.trim() || STRATA_DEFAULT_URL);
  }

  readonly transport: StrataTransport = {
    base: () => this.base(),
    send: (input, init) => this.send(input, init),
    beforeServe: () => this.leaveOllama(),
    onServed: () => {
      this.served += 1;
      this.alive = true;
    },
    onRelay: (why) => {
      this.relays += 1;
      this.alive = false;
      this.lastRelay = { at: this.now(), why };
      this.ollamaChecked = 0;
      this.log(`${why} : Ollama prend le relais (${this.relays} fois depuis le lancement).`);
      // Lancé par Jarvis : il essaie de le relancer tout de suite.
      if (this.timer) void this.sync();
    },
    // Strata encore là mais en erreur : il rend la carte avant qu'Ollama charge Qwen 4.
    beforeRelay: () => this.release(),
  };

  /** `fetch` pour les appels qui ne passent pas par un fournisseur (atelier, préchauffage, images). */
  readonly fetch: typeof fetch = (input, init) => strataFetch(fetch, this.transport)(input, init);

  /** À dire pendant l'attente : Ollama a pris le relais il y a peu. */
  notice(): string | null {
    if (!this.lastRelay || this.now() - this.lastRelay.at > NOTICE_MS || this.refusal()) return null;
    return `${this.lastRelay.why} : je passe par Ollama, ce sera plus lent.`;
  }

  /** Jetons que Strata lit au plus, s'il sert et qu'il l'a dit. */
  contextLimit(): number | null {
    return this.base() ? this.maxContext : null;
  }

  status(): StrataStatus {
    const refusal = this.refusal();
    const wanted = this.deps?.getSettings().strata?.enabled === true;
    const counts = { served: this.served, relays: this.relays, maxContext: this.maxContext };
    if (refusal) return { wanted, state: 'coupe', detail: refusal, ...counts };
    if (this.starting) return { wanted, state: 'demarrage', detail: 'Je lance Strata, Qwen 4 arrive…', ...counts };
    if (this.startProblem && this.alive !== true) return { wanted, state: 'absent', detail: `${this.startProblem} Qwen 4 passe par Ollama en attendant.`, ...counts };
    if (this.alive === false) return { wanted, state: 'absent', detail: `Strata ne répond pas : Qwen 4 passe par Ollama en attendant (${this.relays} fois depuis le lancement).`, ...counts };
    return { wanted, state: 'pret', detail: `Qwen 4 passe par Strata${this.maxContext ? `, ${this.maxContext} jetons au plus` : ''}.`, ...counts };
  }

  /** Strata répond-il ? Lit aussi la taille qu'il accepte. Ne lève jamais. */
  async check(): Promise<boolean> {
    const base = this.base();
    if (!base) return false;
    try {
      const response = await this.send(`${base}/health`, { signal: AbortSignal.timeout(1_500) });
      const body = (await response.json()) as { service?: string; max_context?: number };
      this.alive = response.ok && body.service === 'strata';
      if (this.alive && typeof body.max_context === 'number' && body.max_context > 0) this.maxContext = body.max_context;
    } catch {
      this.alive = false;
    }
    return this.alive === true;
  }

  /** Strata rend la carte (un jeu, Forge, le repos). Sans effet s'il est arrêté. Ne lève jamais. */
  async release(): Promise<void> {
    const base = this.base();
    if (!base) return;
    try {
      const response = await this.send(`${base}/unload?wait=8`, { method: 'POST', signal: AbortSignal.timeout(9_000) });
      await response.text();
      if (response.ok) return;
    } catch {
      // Arrêté : la carte est déjà libre. Bloqué : on l'arrête ci-dessous.
    }
    // Il n'a pas rendu la carte à temps : Jarvis arrête le Strata qu'il a lancé (il reviendra).
    if (this.lastPlan && this.launcher.owns()) await this.launcher.stop(this.lastPlan);
  }

  /** Avant de servir par Strata : Qwen 4 ne reste pas chargé dans Ollama. Une vérification par minute au plus. */
  private async leaveOllama(): Promise<void> {
    if (this.now() - this.ollamaChecked < CHECK_MS) return;
    this.ollamaChecked = this.now();
    for (const url of new Set((this.deps?.ollamaUrls() ?? []).map((one) => one.replace(/\/+$/, '')))) {
      try {
        const response = await this.send(`${url}/api/ps`, { signal: AbortSignal.timeout(1_500) });
        const body = (await response.json()) as { models?: Array<{ name?: string }> };
        for (const model of (body.models ?? []).flatMap((entry) => (entry.name && isQwen4(entry.name) ? [entry.name] : []))) {
          const answer = await this.send(`${url}/api/generate`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model, keep_alive: 0 }),
            signal: AbortSignal.timeout(20_000),
          });
          await answer.text();
          this.log(`« ${model} » quitte Ollama : il sert par Strata.`);
        }
      } catch {
        // Ollama arrêté : rien n'y est chargé.
      }
    }
  }
}

/** Un seul pour tout Jarvis : c'est lui qui décide où va Qwen 4. */
export const strata = new StrataService();
