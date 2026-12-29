/**
 * Modèles libérés après usage : voir `packages/core/src/agent/modelIdle.ts`.
 *
 * Toutes les minutes, si Jarvis n'a pas servi depuis `MODEL_IDLE_RELEASE_MS` et que rien n'est en
 * cours, les modèles de discussion encore chargés dans Ollama sont déchargés (`keep_alive: 0`, par
 * requête : les variables du serveur Ollama ne sont jamais touchées). Une fois libérés, plus rien
 * n'est demandé à Ollama jusqu'au prochain usage.
 */
import {
  MODEL_IDLE_CHECK_MS,
  MODEL_IDLE_RELEASE_MS,
  idleLongEnough,
  modelsToRelease,
  ollamaDescriptor,
  type Settings,
} from '@jarvis/core';

const LIST_DEADLINE_MS = 5_000;
const UNLOAD_DEADLINE_MS = 20_000;

export interface ModelIdleReleaseDeps {
  getSettings: () => Settings;
  /** Vrai tant qu'un tour, une mission, une image ou un entraînement est en cours. */
  busy: () => boolean;
  /**
   * Une carte graphique par modèle : les serveurs de modèles lancés par Jarvis, quand ils tournent.
   * Leurs modèles sont libérés comme ceux du serveur habituel. Absent : le serveur habituel seul.
   */
  extraBaseUrls?: () => string[];
  /** Ce qui tient la carte hors d'Ollama (Qwen 4 par Strata) la rend au même moment. Ne lève jamais. */
  alsoRelease?: () => Promise<void>;
  /** Jarvis d'essai : modèle jamais déchargé d'ici, la Live s'en sert peut-être. */
  spare?: (model: string) => boolean;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
  idleMs?: number;
  checkMs?: number;
}

/** Le plus long que Jarvis attend, en quittant, la libération de ses modèles. */
export const QUIT_RELEASE_MAX_MS = 4_000;

/**
 * Attend la libération des modèles avant de quitter, sans jamais bloquer la sortie plus de
 * `maxMs` ni lever (Ollama arrêté, lent : Jarvis quitte quand même).
 */
export async function releaseBeforeQuit(release: () => Promise<unknown>, maxMs = QUIT_RELEASE_MAX_MS): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([release().catch(() => undefined), new Promise<void>((resolve) => (timer = setTimeout(resolve, maxMs)))]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export class ModelIdleRelease {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastUse: number;
  /** Déjà libérés depuis le dernier usage : on ne redemande rien à Ollama. */
  private released = false;
  private running = false;

  constructor(private readonly deps: ModelIdleReleaseDeps) {
    this.lastUse = this.now();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  private baseUrl(): string {
    const settings = this.deps.getSettings();
    const custom = settings.provider === 'ollama' ? settings.baseUrl.trim() : '';
    return (custom || ollamaDescriptor.defaultBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  }

  /** Jarvis vient de servir (tour de discussion, réveil d'une enceinte, préchauffage). */
  noteUse(): void {
    this.lastUse = this.now();
    this.released = false;
  }

  /** Vrai quand Jarvis est au repos depuis assez longtemps : rien ne doit être prolongé. */
  idle(): boolean {
    return idleLongEnough({ now: this.now(), lastUse: this.lastUse, busy: this.deps.busy(), idleMs: this.deps.idleMs ?? MODEL_IDLE_RELEASE_MS });
  }

  /** Fermeture de Jarvis : libère tout de suite ses modèles de discussion, sauf si un travail est en cours. */
  releaseNow(): Promise<string[]> {
    return this.check(true);
  }

  /** Un jeu s'ouvre : libère tout de suite, même si une mission attend en pause. Rend `false` si un tour est encore en cours. */
  async releaseForGame(talking: () => boolean): Promise<boolean> {
    if (talking()) return false;
    this.released = false;
    await this.check(true, talking);
    return true;
  }

  /** Un contrôle : rend les modèles libérés (vide si rien à faire). Ne lève jamais. */
  async check(now = false, busy = this.deps.busy): Promise<string[]> {
    if (this.running || this.released) return [];
    if (now ? busy() : !this.idle()) return [];
    this.running = true;
    try {
      const settings = this.deps.getSettings();
      if (settings.provider !== 'ollama') {
        this.released = true;
        return [];
      }
      // D'abord : Ollama arrêté ne doit pas empêcher Strata de rendre la carte.
      await this.deps.alsoRelease?.();
      const doFetch = this.deps.fetch ?? fetch;
      const freed: string[] = [];
      const extra = (this.deps.extraBaseUrls?.() ?? []).map((url) => url.replace(/\/+$/, ''));
      for (const base of [...new Set([this.baseUrl(), ...extra])]) {
        let loaded: string[] = [];
        try {
          const response = await doFetch(`${base}/api/ps`, { signal: AbortSignal.timeout(LIST_DEADLINE_MS) });
          const body = (await response.json()) as { models?: { name?: unknown }[] };
          loaded = (body.models ?? []).flatMap((model) => (typeof model.name === 'string' ? [model.name] : []));
        } catch (error) {
          // Le serveur habituel injoignable : comme avant, on réessaiera. Un serveur de Jarvis arrêté : on passe.
          if (base === this.baseUrl()) throw error;
          continue;
        }
        for (const model of modelsToRelease(settings, loaded)) {
          if (this.deps.spare?.(model)) continue;
          // Un tour a pu commencer pendant la lecture de la liste : on ne décharge plus rien.
          if (now ? busy() : !this.idle()) return freed;
          const answer = await doFetch(`${base}/api/generate`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model, keep_alive: 0 }),
            signal: AbortSignal.timeout(UNLOAD_DEADLINE_MS),
          });
          await answer.text();
          if (answer.ok) freed.push(model);
        }
      }
      this.released = true;
      if (freed.length) this.deps.log?.(`[modèles] au repos : ${freed.join(', ')} libéré${freed.length > 1 ? 's' : ''} (carte graphique rendue).`);
      return freed;
    } catch {
      // Ollama arrêté ou injoignable : rien à libérer, on réessaiera au prochain contrôle.
      return [];
    } finally {
      this.running = false;
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.check(), this.deps.checkMs ?? MODEL_IDLE_CHECK_MS);
    this.timer.unref?.();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
