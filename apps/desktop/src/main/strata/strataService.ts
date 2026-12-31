/**
 * Qwen 4 par Strata (tâche 05d, réglage `settings.strata`, absent = Jarvis d'avant). Ce service est le **gardien** : lui
 * seul sait où vit Qwen 4 (Strata ou Ollama) et lui seul le fait changer de côté, une décision à la fois. Le chemin des
 * demandes est dans le cœur (`strataFetch`), qui lui demande où aller avant chaque demande.
 *
 * La règle : Qwen 4 ne tient jamais deux fois. On ne passe d'un côté à l'autre que si l'autre a rendu la carte, et ce
 * sont les serveurs qui le disent : Strata répond « occupé » tant qu'une réponse est en cours (elle n'est jamais coupée),
 * et la liste d'Ollama est relue après le déchargement. Dans le doute, la demande échoue en le disant plutôt que de
 * charger en double.
 *
 * Boucle locale seulement, rien n'est envoyé dehors, les variables d'Ollama ne bougent pas.
 */
import { freemem } from 'node:os';
import { ProviderError, STRATA_SERT, strataFetch, strataLocalUrl, type Settings, type StrataEntry, type StrataTransport } from '@jarvis/core';
import { FREE_RAM_BYTES, STRATA_RAM_BYTES, StrataProcess, strataLaunchPlan, type StrataLaunchPlan } from './strataLauncher.js';

export const STRATA_DEFAULT_URL = 'http://127.0.0.1:8099';
/** La phrase d'un relais n'est à dire qu'au moment où il arrive. */
const NOTICE_MS = 6_000;
/** Depuis Ollama, Jarvis ne retente Strata qu'à ce rythme. */
const RETRY_MS = 30_000;
const WATCH_MS = 30_000;
const UNKNOWN = 'Strata ne dit pas encore s’il a la tête chargée : je ne la charge pas ailleurs sans le savoir. Réessaie dans un instant.';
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
  /** Jarvis d'essai : `false`, il ne décharge jamais un modèle d'Ollama ni d'un Strata qu'il n'a pas lancé (la Live s'en sert peut-être). */
  mayUnload?: () => boolean;
  fetch?: typeof fetch;
  process?: StrataProcess;
  freeRam?: () => number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
}

/** La connexion a été refusée : rien n'écoute là. Un délai dépassé ou une autre erreur n'en disent rien. */
function refused(error: unknown): boolean {
  for (let one: unknown = error, depth = 0; one && depth < 4; depth += 1) {
    const { code, cause, errors } = one as { code?: unknown; cause?: unknown; errors?: unknown };
    if (code === 'ECONNREFUSED') return true;
    // Plusieurs adresses essayées (« localhost ») : refusée partout.
    if (Array.isArray(errors) && errors.length && errors.every((each) => (each as { code?: unknown }).code === 'ECONNREFUSED')) return true;
    one = cause;
  }
  return false;
}

/** Ce que Strata a répondu quand on lui a demandé la carte. */
type Freed = 'libre' | 'occupe' | 'bloque';

export class StrataService {
  private deps: StrataDeps | null = null;
  private process = new StrataProcess();
  /**
   * Où vit Qwen 4 pour Jarvis. « ollama » : Strata n'a rien de chargé, vérifié. « strata » : c'est lui qui sert.
   * `null` : Jarvis ne le sait pas (au démarrage : un Strata lancé à la main, ou celui de la Live, a peut-être déjà le
   * modèle). Rien n'est tenu pour acquis : tant que ce n'est pas vu chez Strata, aucune demande ne part nulle part.
   */
  private home: Home | null = null;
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
  /** Un jeu tourne : Strata rend la carte dès que sa réponse en cours est finie, et ne se prépare pas. */
  private held = false;
  private holdTimer: ReturnType<typeof setInterval> | null = null;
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

  private sleep(ms: number): Promise<void> {
    return (this.deps?.sleep ?? ((wait: number) => new Promise<void>((resolve) => setTimeout(resolve, wait))))(ms);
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
    if (!settings || settings.strata?.enabled !== true || settings.provider !== 'ollama') return 'La tête passe par Ollama, comme avant.';
    // VX charge encore Qwen 4 dans Ollama : les deux ensemble, ce serait le modèle chargé deux fois.
    if (settings.vx?.enabled === true) return 'VX se sert encore de la tête par Ollama : Strata attend que VX passe par lui aussi.';
    if (!strataLocalUrl(settings.strata.url?.trim() || STRATA_DEFAULT_URL)) return 'L’adresse de Strata n’est pas sur ce PC : la tête passe par Ollama.';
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
    sleep: (ms) => this.sleep(ms),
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
      // Le réglage ne veut plus de Strata. Il finit une réponse : rien n'est chargé à côté, la demande le dit.
      if (!(await this.leaveStrata())) throw new ProviderError('Strata finit une réponse et garde la carte graphique : je ne charge pas mon grand modèle une seconde fois. Réessaie dans un instant.', 503);
      return null;
    }
    // L'adresse a changé : l'ancien Strata rend d'abord la carte.
    if (this.home === 'strata' && this.lastBase !== base && !(await this.leaveStrata())) throw new ProviderError('Strata finit une réponse à son ancienne adresse : réessaie dans un instant.', 503);
    if (this.home === null) await this.locate(base);
    if (this.home === 'ollama') await this.comeBack(base);
    if (this.home === null) throw new ProviderError(UNKNOWN, 503);
    if (this.home === 'strata') {
      this.served += 1;
      return { base };
    }
    this.relays += 1;
    const why = this.reason ?? 'Strata n’est pas prêt';
    this.lastRelay = { at: this.now(), why };
    this.log(`${why} : Ollama prend le relais (${this.relays} fois depuis le lancement).`);
    for (const tell of this.listeners) tell(`${why} : je passe par Ollama, ce sera plus lent.`);
    return { base: null };
  }

  /** Strata n'a pas répondu à une demande. Vrai : la carte est libre de son côté, Ollama peut servir. */
  private async failed(why: string): Promise<boolean> {
    if (this.home !== 'strata') return this.home === 'ollama';
    if ((await this.freeStrata(this.base() ?? this.lastBase)) !== 'libre') return false;
    this.toOllama(why);
    this.lastTry = this.now();
    return true;
  }

  private toOllama(why: string | null): void {
    this.home = 'ollama';
    this.reason = why;
    this.lastTry = Number.NEGATIVE_INFINITY;
  }

  /**
   * Où est Qwen 4 ? Jarvis le demande à Strata avant de rien servir. Lève si Strata ne le dit pas (lent, en erreur) ou
   * si Ollama ne donne pas sa liste alors que Strata a le modèle : charger ailleurs sans savoir, ce serait deux fois.
   */
  private async locate(base: string): Promise<void> {
    const health = await this.health(base);
    if (!health) {
      // Seule une connexion refusée dit que Strata n'est pas là, donc qu'il ne tient rien.
      if (!(await this.gone(base))) throw new ProviderError(UNKNOWN, 503);
      return this.toOllama(null);
    }
    if (!health.loaded) return this.toOllama(null);
    // Strata a déjà Qwen 4 : c'est lui qui sert. Ollama doit l'avoir quitté, ou ne pas pouvoir le dire n'est pas permis.
    const inOllama = await this.inOllama();
    if (!inOllama) throw new ProviderError(UNKNOWN, 503);
    if (inOllama.length && this.deps?.mayUnload?.() !== false) {
      const stays = await this.leaveOllama(inOllama);
      if (stays) throw new ProviderError(`${stays}, et Strata l’a chargé aussi. Réessaie dans un instant.`, 503);
    }
    this.home = 'strata';
    this.reason = null;
    this.lastBase = base;
  }

  /** D'Ollama vers Strata, si tout le permet. Sinon `reason` dit pourquoi et Ollama continue de servir. */
  private async comeBack(base: string): Promise<void> {
    if (this.held || this.now() - this.lastTry < RETRY_MS) return;
    this.lastTry = this.now();
    const health = (await this.health(base)) ?? (await this.launch(base));
    if (typeof health === 'string') return void (this.reason = health);
    if (!health) return void (this.reason = 'Strata ne répond pas');
    // Quelqu'un d'autre l'a chargé chez Strata entre-temps : « chez Ollama » n'est plus sûr, on repart de ce qu'il dit.
    if (health.loaded) {
      this.home = null;
      return this.locate(base);
    }
    const inOllama = await this.inOllama();
    if (!inOllama) return void (this.reason = 'Ollama ne dit pas ce qu’il a chargé');
    if (inOllama.length && this.deps?.mayUnload?.() === false) return void (this.reason = 'la tête est déjà chargée dans Ollama par un autre Jarvis');
    // Il va charger Qwen 4 : avant de rien décharger, la mémoire doit suffire une fois Ollama vidé, et 8 Go rester libres.
    const free = (this.deps?.freeRam ?? freemem)() + inOllama.reduce((sum, one) => sum + one.ramBytes, 0);
    if (free < STRATA_RAM_BYTES + FREE_RAM_BYTES) {
      const go = (bytes: number): number => Math.floor(bytes / 1024 ** 3);
      return void (this.reason = `Pas assez de mémoire pour charger la tête dans Strata (${go(free)} Go libres, il en faut ${go(STRATA_RAM_BYTES + FREE_RAM_BYTES)} pour en garder 8)`);
    }
    const stays = await this.leaveOllama(inOllama);
    if (stays) return void (this.reason = stays);
    this.home = 'strata';
    this.reason = null;
    this.lastBase = base;
    this.lastRelay = null;
    this.log(`La tête passe par Strata${this.maxContext ? ` (${this.maxContext} jetons au plus)` : ''}.`);
  }

  /** Strata répond-il, et a-t-il le modèle chargé ? `null` : il ne répond pas, ou ce n'est pas lui. */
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

  /**
   * Plus personne à cette adresse ? Vrai seulement si la connexion est refusée. Une réponse lente, une erreur ou un
   * délai dépassé ne prouvent rien : un serveur à court de mémoire est lent, et il tient peut-être encore le modèle.
   */
  private async gone(base: string): Promise<boolean> {
    try {
      await (await this.send(`${base}/health`, { signal: AbortSignal.timeout(1_500) })).text();
      return false;
    } catch (error) {
      return refused(error);
    }
  }

  /** Lance le Strata de Jarvis s'il doit le lancer, et attend qu'il écoute. Une phrase : pourquoi il ne l'est pas. */
  private async launch(base: string): Promise<{ loaded: boolean } | string | null> {
    const plan = this.plan(base);
    if (!plan) return null;
    if ('error' in plan) return plan.error;
    // Lancé depuis longtemps et rien n'écoute : il est arrêté, et le lancement suivant compte comme un de plus.
    if (this.process.running(plan) && this.now() - this.launchedAt > MUTE_MS && (await this.gone(base))) await this.process.stop();
    if (!this.process.running(plan)) {
      // Port ou dossier changé : l'ancien Strata de Jarvis s'arrête avant le nouveau.
      await this.process.stop();
      this.starts = this.starts.filter((at) => this.now() - at < STARTS_WINDOW_MS);
      if (this.starts.length >= MAX_STARTS) return 'Strata s’arrête à chaque lancement : j’attends avant de réessayer';
      const problem = this.process.start(plan);
      if (problem) return problem;
      this.starts.push(this.now());
      this.launchedAt = this.now();
    }
    const until = this.now() + LISTEN_MS;
    for (;;) {
      const health = await this.health(base);
      if (health) return health;
      if (!this.process.running(plan)) {
        this.log(`Strata s’est arrêté au lancement. ${this.process.why()}`);
        return 'Strata n’a pas démarré';
      }
      if (this.now() >= until) return 'Strata est lancé mais ne répond pas encore';
      await this.sleep(500);
    }
  }

  /**
   * Demande la carte à Strata. « libre » : déchargé, rien de chargé, arrêté, ou plus personne à cette adresse.
   * « occupé » : il finit une réponse, elle n'est jamais coupée. « bloqué » : il répond mais ne rend pas la carte.
   */
  private async freeStrata(base: string | null): Promise<Freed> {
    if (!base) return 'libre';
    const ours = this.process.running();
    // Un Jarvis d'essai ne décharge jamais un Strata qu'il n'a pas lancé : celui de la Live, peut-être.
    if (!ours && this.deps?.mayUnload?.() === false) {
      const health = await this.health(base);
      return health?.loaded ? 'bloque' : health || (await this.gone(base)) ? 'libre' : 'bloque';
    }
    try {
      // Strata refuse (415) une demande sans cet en-tête.
      const response = await this.send(`${base}/unload?wait=5`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8_000) });
      const body = (await response.json().catch(() => ({}))) as { status?: string };
      if (response.ok && (body.status === 'unloaded' || body.status === 'not loaded')) return 'libre';
      if (response.status === 409) return 'occupe';
    } catch {
      // Arrêté, ou muet : on regarde ci-dessous lequel des deux.
    }
    // Il ne rend pas la carte sans être occupé : le Strata de Jarvis est arrêté sur-le-champ (il reviendra, sans le modèle).
    if (ours) {
      await this.process.stop();
      this.toOllama(null);
      return 'libre';
    }
    // Lancé à la main : libre seulement si plus personne n'écoute (lent ou muet ne suffit pas).
    return (await this.gone(base)) ? 'libre' : 'bloque';
  }

  /** Le réglage ne veut plus de Strata : il rend la carte là où il servait, et le Strata de Jarvis s'arrête. Faux : il la garde. */
  private async leaveStrata(): Promise<boolean> {
    if (this.home === 'strata' && (await this.freeStrata(this.lastBase)) !== 'libre') return false;
    await this.process.stop();
    this.lastBase = null;
    this.toOllama(null);
    return true;
  }

  /**
   * Les Qwen 4 chargés dans Ollama, avec la mémoire vive que chacun rendra. `null` : un Ollama n'a pas donné sa liste
   * (lent, en erreur) ; on ne sait pas, donc on ne suppose pas qu'il est vide. Un Ollama arrêté n'a rien de chargé.
   */
  private async inOllama(): Promise<Array<{ url: string; name: string; ramBytes: number }> | null> {
    const found: Array<{ url: string; name: string; ramBytes: number }> = [];
    for (const url of new Set((this.deps?.ollamaUrls() ?? []).map((one) => one.replace(/\/+$/, '')))) {
      try {
        const response = await this.send(`${url}/api/ps`, { signal: AbortSignal.timeout(3_000) });
        if (!response.ok) return null;
        const body = (await response.json()) as { models?: Array<{ name?: string; size?: number; size_vram?: number }> };
        if (!Array.isArray(body.models)) return null;
        for (const entry of body.models) if (entry.name && STRATA_SERT(entry.name)) found.push({ url, name: entry.name, ramBytes: Math.max(0, (entry.size ?? 0) - (entry.size_vram ?? 0)) });
      } catch (error) {
        if (!refused(error)) return null;
      }
    }
    return found;
  }

  /** Qwen 4 quitte Ollama, et la liste d'Ollama est relue. Une phrase : il y reste, et c'est Ollama qui sert. */
  private async leaveOllama(loaded: Array<{ url: string; name: string }>): Promise<string | null> {
    if (!loaded.length) return null;
    for (const { url, name } of loaded) {
      try {
        const answer = await this.send(`${url}/api/generate`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: name, keep_alive: 0 }),
          signal: AbortSignal.timeout(20_000),
        });
        await answer.text();
        if (!answer.ok) return 'la tête ne quitte pas Ollama';
      } catch {
        return 'la tête ne quitte pas Ollama';
      }
    }
    // Ollama ne décharge qu'après la réponse en cours : on ne croit que sa liste.
    for (let look = 0; look < 6; look += 1) {
      if ((await this.inOllama())?.length === 0) {
        this.log('La tête a quitté Ollama : elle sert par Strata.');
        return null;
      }
      await this.sleep(500);
    }
    return 'la tête répond encore dans Ollama';
  }

  /**
   * Strata rend la carte (un jeu, Forge, le repos, un autre modèle de code). Vrai si elle est libre. Une réponse en
   * cours chez Strata n'est jamais coupée : c'est alors faux. Ne lève jamais.
   */
  release(): Promise<boolean> {
    return this.alone(async () => {
      const wanted = this.base();
      // Pas encore vu où est Qwen 4 : la carte n'est dite libre que si Strata dit qu'il n'a rien.
      if (this.home === null && wanted) await this.locate(wanted).catch(() => undefined);
      if (this.home === null) return !wanted;
      if (this.home !== 'strata') return true;
      const freed = await this.freeStrata(this.base() ?? this.lastBase);
      if (freed !== 'libre') this.log(freed === 'occupe' ? 'Strata finit une réponse : il garde la carte graphique pour l’instant.' : 'Strata n’a pas rendu la carte graphique.');
      return freed === 'libre';
    }).catch(() => false);
  }

  /**
   * Met Strata en accord avec le réglage : au démarrage, après un enregistrement des réglages, puis toutes les trente
   * secondes. Prépare le retour à Strata hors de toute demande, et relance le Strata de Jarvis s'il est tombé. Ne lève jamais.
   */
  sync(): Promise<void> {
    return this.alone(async () => {
      const base = this.base();
      if (!base) return void (await this.leaveStrata());
      if (this.held) return;
      if (this.home === null) await this.locate(base);
      if (this.home === 'strata' && this.lastBase !== base && !(await this.leaveStrata())) return;
      if (this.home === 'ollama') return this.comeBack(base);
      // Il servait. Un `/health` lent ne dit rien ; seul « plus rien n'écoute » le dit tombé, et la carte est alors libre.
      if (!(await this.gone(base))) return;
      const plan = this.plan(base);
      if (plan && !('error' in plan) && this.process.running(plan)) return;
      this.toOllama('Strata ne répond plus');
      await this.comeBack(base);
    }).catch(() => undefined);
  }

  /** Un jeu s'ouvre (`true`) : la carte est rendue, tout de suite ou dès que Strata a fini sa réponse. */
  async hold(on: boolean): Promise<void> {
    this.held = on;
    if (this.holdTimer) clearInterval(this.holdTimer);
    this.holdTimer = null;
    if (!on) return this.sync();
    if (await this.release()) return;
    this.holdTimer = setInterval(() => {
      void this.release().then((free) => {
        if ((free || !this.held) && this.holdTimer) {
          clearInterval(this.holdTimer);
          this.holdTimer = null;
        }
      });
    }, 3_000);
    this.holdTimer.unref?.();
  }

  /** Surveille Strata tant que Jarvis tourne. Réglage absent : rien n'est lancé, rien n'est lu. */
  start(): void {
    if (this.timer) return;
    void this.sync();
    this.timer = setInterval(() => void this.sync(), WATCH_MS);
    this.timer.unref?.();
  }

  /** Fermeture de Jarvis : son Strata s'arrête avec lui ; un Strata lancé à la main rend seulement la carte. */
  stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (this.holdTimer) clearInterval(this.holdTimer);
    this.timer = this.holdTimer = null;
    // Après ce qui est en cours, et plus rien ensuite : `held` empêche un retour pendant la fermeture.
    this.held = true;
    return this.alone(async () => {
      if (this.process.running()) return this.process.stop();
      if (this.home === 'strata') await this.freeStrata(this.lastBase);
    }).catch(() => undefined);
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
    if (this.home === 'strata') return { wanted, state: 'pret', detail: `La tête passe par Strata${this.maxContext ? `, ${this.maxContext} jetons au plus` : ''}.`, ...counts };
    if (this.home === null) return { wanted, state: 'absent', detail: UNKNOWN, ...counts };
    return { wanted, state: 'absent', detail: `${this.reason ?? 'Strata n’a pas encore été joint'} : la tête passe par Ollama en attendant (${this.relays} fois depuis le lancement).`, ...counts };
  }
}

/** Un seul pour tout Jarvis : c'est lui qui décide où va Qwen 4. */
export const strata = new StrataService();
