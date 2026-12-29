/**
 * Qwen 4 par Strata (tâche 05d, réglage `settings.strata`, absent = Jarvis d'avant). Ce service est le **gardien** : lui
 * seul sait où vit Qwen 4 (Strata ou Ollama) et lui seul le fait changer de côté, une décision à la fois. Le chemin des
 * demandes est dans le cœur (`strataFetch`), qui lui demande où aller avant chaque demande.
 *
 * La règle : Qwen 4 ne tient jamais deux fois. On ne passe d'un côté à l'autre que si l'autre a rendu la carte et que
 * plus aucune réponse n'y est en cours. Dans le doute, la demande échoue en le disant plutôt que de charger en double.
 *
 * Boucle locale seulement, rien n'est envoyé dehors, les variables d'Ollama ne bougent pas.
 */
import { freemem } from 'node:os';
import { isQwen4, strataFetch, strataLocalUrl, type Settings, type StrataEntry, type StrataTransport } from '@jarvis/core';
import { FREE_RAM_BYTES, STRATA_RAM_BYTES, StrataProcess, strataLaunchPlan, type StrataLaunchPlan } from './strataLauncher.js';

export const STRATA_DEFAULT_URL = 'http://127.0.0.1:8099';
/** La phrase d'un relais n'est à dire qu'au moment où il arrive. */
const NOTICE_MS = 6_000;
/** Depuis Ollama, Jarvis ne retente Strata qu'à ce rythme. */
const RETRY_MS = 30_000;
const WATCH_MS = 30_000;
/** Au plus tant de lancements par demi-heure : un Strata qui tombe à chaque fois n'est pas relancé sans fin. */
const MAX_STARTS = 3;
const STARTS_WINDOW_MS = 30 * 60_000;
/** Temps laissé à Strata pour écouter après son lancement (il ne charge pas encore le modèle). */
const LISTEN_MS = 30_000;
/** Lancé mais toujours muet après ce temps : il est arrêté, et le lancement suivant compte comme un de plus. */
const MUTE_MS = 120_000;

type Home = 'strata' | 'ollama';

export interface StrataStatus {
  wanted: boolean;
  state: 'coupe' | 'pret' | 'absent';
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
  /** Jarvis d'essai : `false`, il ne décharge jamais un modèle d'Ollama (la Live s'en sert peut-être). */
  mayUnload?: () => boolean;
  /** Un tour est en cours : Strata ne rend pas la carte au milieu d'une réponse. */
  busy?: () => boolean;
  fetch?: typeof fetch;
  process?: StrataProcess;
  freeRam?: () => number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

export class StrataService {
  private deps: StrataDeps | null = null;
  private process = new StrataProcess();
  /** Où vit Qwen 4 pour Jarvis. Au départ Ollama : Strata se mérite (vivant, Ollama vidé, mémoire suffisante). */
  private home: Home = 'ollama';
  private readonly inflight: Record<Home, number> = { strata: 0, ollama: 0 };
  /** Pourquoi Ollama sert alors que Strata est voulu ; `null` : pas encore essayé, ou Strata sert. */
  private reason: string | null = null;
  private lastTry = Number.NEGATIVE_INFINITY;
  private starts: number[] = [];
  private launchedAt = 0;
  /** Dernière adresse où Strata a servi : si le réglage se coupe, c'est là qu'il doit rendre la carte. */
  private lastBase: string | null = null;
  private maxContext: number | null = null;
  private served = 0;
  private relays = 0;
  private lastRelay: { at: number; why: string } | null = null;
  private readonly listeners = new Set<(line: string) => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Un jeu tourne : Strata rend la carte dès qu'aucune réponse n'est en cours, et ne se prépare pas. */
  private held = false;
  /** Une décision à la fois. */
  private lock: Promise<unknown> = Promise.resolve();

  configure(deps: StrataDeps): void {
    this.deps = deps;
    this.process = deps.process ?? new StrataProcess({ ...(deps.log ? { log: deps.log } : {}) });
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

  private alone<T>(work: () => Promise<T>): Promise<T> {
    const next = this.lock.then(work, work);
    this.lock = next.catch(() => undefined);
    return next;
  }

  /** Pourquoi Strata ne sert pas du tout, ou `null` s'il doit servir. */
  private refusal(): string | null {
    const settings = this.deps?.getSettings();
    if (!settings || settings.strata?.enabled !== true || settings.provider !== 'ollama') return 'Qwen 4 passe par Ollama, comme avant.';
    // VX charge encore Qwen 4 dans Ollama : les deux ensemble, ce serait le modèle chargé deux fois.
    if (settings.vx?.enabled === true) return 'VX se sert encore de Qwen 4 par Ollama : Strata attend que VX passe par lui aussi.';
    if (!strataLocalUrl(settings.strata.url?.trim() || STRATA_DEFAULT_URL)) return 'L’adresse de Strata n’est pas sur ce PC : Qwen 4 passe par Ollama.';
    return null;
  }

  /** Adresse de Strata s'il est voulu. */
  base(): string | null {
    if (this.refusal()) return null;
    return strataLocalUrl(this.deps?.getSettings().strata?.url?.trim() || STRATA_DEFAULT_URL);
  }

  private plan(base: string): StrataLaunchPlan | { error: string } | null {
    return strataLaunchPlan(this.deps?.getSettings().strata, Number(new URL(base).port) || 80);
  }

  readonly transport: StrataTransport = {
    enter: () => this.alone(() => this.enter()),
    failed: (why) => this.alone(() => this.failed(why)),
    send: (input, init) => this.send(input, init),
    sleep: (ms) => (this.deps?.sleep ?? ((wait: number) => new Promise<void>((resolve) => setTimeout(resolve, wait))))(ms),
  };

  /** `fetch` pour les appels qui ne passent pas par un fournisseur (atelier, préchauffage, images). */
  readonly fetch: typeof fetch = (input, init) => strataFetch(fetch, this.transport)(input, init);

  /** Un relais vers Ollama est aussi dit à qui écoute (le journal d'une mission). Rend de quoi ne plus écouter. */
  listen(tell: (line: string) => void): () => void {
    this.listeners.add(tell);
    return () => this.listeners.delete(tell);
  }

  /** Avant chaque demande à Qwen 4 : où elle part. */
  private async enter(): Promise<StrataEntry | null> {
    const base = this.base();
    if (!base) {
      await this.leaveStrata();
      return null;
    }
    if (this.home === 'ollama') await this.comeBack(base);
    const home = this.home;
    this.inflight[home] += 1;
    if (home === 'strata') this.served += 1;
    else {
      this.relays += 1;
      const why = this.reason ?? 'Strata n’est pas prêt';
      this.lastRelay = { at: this.now(), why };
      this.log(`${why} : Ollama prend le relais (${this.relays} fois depuis le lancement).`);
      for (const tell of this.listeners) tell(`${why} : Qwen 4 passe par Ollama, ce sera plus lent.`);
    }
    return { base: home === 'strata' ? base : null, done: () => void (this.inflight[home] -= 1) };
  }

  /** Strata n'a pas répondu à une demande. Vrai : la carte est libre de son côté, Ollama peut servir. */
  private async failed(why: string): Promise<boolean> {
    if (this.home === 'ollama') return true;
    const base = this.base();
    // Une autre réponse est en cours chez lui : il ne peut pas rendre la carte, rien n'est chargé ailleurs.
    if (this.inflight.strata > 0 || !(await this.freeStrata(base))) return false;
    this.home = 'ollama';
    this.reason = why;
    this.lastTry = this.now();
    return true;
  }

  /** D'Ollama vers Strata, si tout le permet. Sinon `reason` dit pourquoi et Ollama continue de servir. */
  private async comeBack(base: string): Promise<void> {
    // Une réponse est en cours sur Ollama, ou l'essai précédent est trop récent : on reste.
    if (this.inflight.ollama > 0 || this.now() - this.lastTry < RETRY_MS) return;
    this.lastTry = this.now();
    const health = (await this.health(base)) ?? (await this.launch(base));
    if (typeof health === 'string') return void (this.reason = health);
    if (!health) return void (this.reason = 'Strata ne répond pas');
    // Il va charger Qwen 4 : la mémoire doit suffire une fois Ollama vidé, et 8 Go rester libres.
    const stays = await this.leaveOllama();
    if (stays) return void (this.reason = stays);
    if (!health.loaded) {
      const free = (this.deps?.freeRam ?? freemem)();
      if (free < STRATA_RAM_BYTES + FREE_RAM_BYTES) {
        const go = (bytes: number): number => Math.floor(bytes / 1024 ** 3);
        return void (this.reason = `Pas assez de mémoire pour charger Qwen 4 dans Strata (${go(free)} Go libres, il en faut ${go(STRATA_RAM_BYTES + FREE_RAM_BYTES)} pour en garder 8)`);
      }
    }
    this.home = 'strata';
    this.reason = null;
    this.lastBase = base;
    this.lastRelay = null;
    this.log(`Qwen 4 passe par Strata${this.maxContext ? ` (${this.maxContext} jetons au plus)` : ''}.`);
  }

  /** Strata répond-il, et a-t-il le modèle chargé ? `null` : il ne répond pas. */
  private async health(base: string): Promise<{ loaded: boolean } | null> {
    try {
      const response = await this.send(`${base}/health`, { signal: AbortSignal.timeout(1_500) });
      const body = (await response.json()) as { service?: string; max_context?: number; loaded?: boolean };
      // Un autre programme sur ce port n'est pas pris pour lui.
      if (!response.ok || body.service !== 'strata') return null;
      if (typeof body.max_context === 'number' && body.max_context > 0) this.maxContext = body.max_context;
      return { loaded: body.loaded === true };
    } catch {
      return null;
    }
  }

  /** Lance le Strata de Jarvis s'il doit le lancer, et attend qu'il écoute. Une phrase : pourquoi il ne l'est pas. */
  private async launch(base: string): Promise<{ loaded: boolean } | string | null> {
    const plan = this.plan(base);
    if (!plan) return null;
    if ('error' in plan) return plan.error;
    if (this.process.running(plan) && this.now() - this.launchedAt > MUTE_MS) await this.process.stop();
    if (!this.process.running(plan)) {
      // Port ou dossier changé : l'ancien Strata de Jarvis s'arrête avant le nouveau.
      await this.process.stop();
      this.starts = this.starts.filter((at) => this.now() - at < STARTS_WINDOW_MS);
      if (this.starts.length >= MAX_STARTS) return 'Strata s’arrête à chaque lancement : j’attends avant de réessayer';
      this.starts.push(this.now());
      this.launchedAt = this.now();
      const problem = this.process.start(plan);
      if (problem) return problem;
    }
    const sleep = this.deps?.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const until = this.now() + LISTEN_MS;
    for (;;) {
      const health = await this.health(base);
      if (health) return health;
      if (!this.process.running(plan)) {
        this.log(`Strata s’est arrêté au lancement. ${this.process.why()}`);
        return 'Strata n’a pas démarré';
      }
      if (this.now() >= until) return 'Strata est lancé mais ne répond pas encore';
      await sleep(500);
    }
  }

  /** Strata rend la carte à cette adresse. Vrai : elle est libre (déchargé, arrêté, ou plus personne ne répond). */
  private async freeStrata(base: string | null): Promise<boolean> {
    if (!base) return true;
    try {
      const response = await this.send(`${base}/unload?wait=5`, { method: 'POST', signal: AbortSignal.timeout(7_000) });
      await response.text();
      if (response.ok) return true;
    } catch {
      // Arrêté, ou muet : on regarde ci-dessous lequel des deux.
    }
    // Il n'a pas rendu la carte : le Strata de Jarvis est arrêté sur-le-champ (il reviendra, sans le modèle).
    if (this.process.running()) {
      await this.process.stop();
      return true;
    }
    // Lancé à la main : libre seulement s'il ne répond plus du tout.
    return (await this.health(base)) === null && !(await this.answers(base));
  }

  private async answers(base: string): Promise<boolean> {
    try {
      await this.send(`${base}/health`, { signal: AbortSignal.timeout(1_500) });
      return true;
    } catch {
      return false;
    }
  }

  /** Le réglage ne veut plus de Strata : il rend la carte là où il servait, et le Strata de Jarvis s'arrête. */
  private async leaveStrata(): Promise<void> {
    if (this.lastBase && this.inflight.strata === 0) {
      await this.freeStrata(this.lastBase);
      this.lastBase = null;
    }
    if (this.inflight.strata === 0) await this.process.stop();
    this.home = 'ollama';
    this.reason = null;
    this.lastTry = Number.NEGATIVE_INFINITY;
  }

  /** Qwen 4 quitte Ollama avant que Strata serve. Une phrase : il y reste, et c'est Ollama qui sert. */
  private async leaveOllama(): Promise<string | null> {
    for (const url of new Set((this.deps?.ollamaUrls() ?? []).map((one) => one.replace(/\/+$/, '')))) {
      let loaded: string[] = [];
      try {
        const response = await this.send(`${url}/api/ps`, { signal: AbortSignal.timeout(1_500) });
        const body = (await response.json()) as { models?: Array<{ name?: string }> };
        loaded = (body.models ?? []).flatMap((entry) => (entry.name && isQwen4(entry.name) ? [entry.name] : []));
      } catch {
        // Ollama arrêté : rien n'y est chargé.
        continue;
      }
      if (loaded.length && this.deps?.mayUnload?.() === false) return 'Qwen 4 est déjà chargé dans Ollama par un autre Jarvis';
      for (const model of loaded) {
        try {
          const answer = await this.send(`${url}/api/generate`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model, keep_alive: 0 }),
            signal: AbortSignal.timeout(20_000),
          });
          await answer.text();
          if (!answer.ok) return 'Qwen 4 ne quitte pas Ollama';
          this.log(`« ${model} » quitte Ollama : il sert par Strata.`);
        } catch {
          return 'Qwen 4 ne quitte pas Ollama';
        }
      }
    }
    return null;
  }

  /**
   * Strata rend la carte (un jeu, Forge, le repos, un autre modèle de code). Vrai si elle est libre. `force` : même si
   * un tour est en cours ailleurs ; une réponse en cours chez Strata n'est jamais coupée pour autant. Ne lève jamais.
   */
  release(force = false): Promise<boolean> {
    return this.alone(async () => {
      const base = this.base() ?? this.lastBase;
      if (!base || this.home !== 'strata') return true;
      if (this.inflight.strata > 0 || (!force && this.deps?.busy?.())) return false;
      const free = await this.freeStrata(base);
      if (!free) this.log('Strata n’a pas rendu la carte graphique.');
      return free;
    }).catch(() => false);
  }

  /**
   * Met Strata en accord avec le réglage : au démarrage, après un enregistrement des réglages, puis toutes les trente
   * secondes. Prépare le retour à Strata hors de toute demande, et relance le Strata de Jarvis s'il est tombé. Ne lève jamais.
   */
  sync(): Promise<void> {
    return this.alone(async () => {
      const base = this.base();
      if (!base) return this.leaveStrata();
      if (this.held) {
        if (this.home === 'strata' && this.inflight.strata === 0 && (await this.health(base))?.loaded) await this.freeStrata(base);
        return;
      }
      if (this.home === 'ollama') return this.comeBack(base);
      // Tombé pendant qu'il servait, sans demande en cours : le sien est relancé (il ne charge rien avant la demande).
      if (this.inflight.strata === 0 && !(await this.health(base))) {
        this.home = 'ollama';
        this.reason = 'Strata ne répond plus';
        this.lastTry = Number.NEGATIVE_INFINITY;
        await this.comeBack(base);
      }
    }).catch(() => undefined);
  }

  /** Un jeu s'ouvre (`true`) : la carte est rendue, tout de suite ou dès la fin de la réponse en cours. */
  async hold(on: boolean): Promise<void> {
    this.held = on;
    await this.sync();
  }

  /** Surveille Strata tant que Jarvis tourne. Réglage absent : rien n'est lancé, rien n'est lu. */
  start(): void {
    if (this.timer) return;
    void this.sync();
    this.timer = setInterval(() => void this.sync(), WATCH_MS);
    this.timer.unref?.();
  }

  /** Fermeture de Jarvis : son Strata s'arrête avec lui ; un Strata lancé à la main rend seulement la carte. */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.process.running()) return this.process.stop();
    if (this.home === 'strata' && this.inflight.strata === 0) await this.freeStrata(this.lastBase).catch(() => false);
  }

  /** À dire pendant l'attente : Ollama vient de prendre le relais. */
  notice(): string | null {
    if (!this.lastRelay || this.now() - this.lastRelay.at > NOTICE_MS || this.refusal()) return null;
    return `${this.lastRelay.why} : je passe par Ollama, ce sera plus lent`;
  }

  /** Jetons que Strata lit au plus, s'il sert et qu'il l'a dit. */
  contextLimit(): number | null {
    return this.home === 'strata' && this.base() ? this.maxContext : null;
  }

  status(): StrataStatus {
    const refusal = this.refusal();
    const wanted = this.deps?.getSettings().strata?.enabled === true;
    const counts = { served: this.served, relays: this.relays, maxContext: this.maxContext };
    if (refusal) return { wanted, state: 'coupe', detail: refusal, ...counts };
    if (this.home === 'strata') return { wanted, state: 'pret', detail: `Qwen 4 passe par Strata${this.maxContext ? `, ${this.maxContext} jetons au plus` : ''}.`, ...counts };
    return { wanted, state: 'absent', detail: `${this.reason ?? 'Strata n’a pas encore été joint'} : Qwen 4 passe par Ollama en attendant (${this.relays} fois depuis le lancement).`, ...counts };
  }
}

/** Un seul pour tout Jarvis : c'est lui qui décide où va Qwen 4. */
export const strata = new StrataService();
