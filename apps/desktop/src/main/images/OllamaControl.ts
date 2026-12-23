import type { OllamaLoadOptions } from '@jarvis/core';

/**
 * Décharger et recharger les modèles d'Ollama autour d'une génération d'image :
 * la RTX 2060 (6 Go) ne peut pas garder le 7B et SDXL en même temps.
 * Rien ici ne modifie les réglages du serveur Ollama : seules des requêtes
 * `keep_alive` sur `/api/generate`, comme le fait le chat.
 */

export interface LoadedModel {
  name: string;
  sizeVram?: number;
}

export class OllamaControl {
  constructor(
    private readonly baseUrl: string = 'http://127.0.0.1:11434',
    private readonly fetchImpl: typeof fetch = fetch,
    /** Jarvis Test : mêmes `num_ctx` / `num_gpu` que le chat, sinon Ollama recharge le modèle. */
    private readonly optionsFor?: (model: string) => OllamaLoadOptions,
    /**
     * Une carte graphique par modèle : les autres serveurs de modèles à vider avant une image
     * (`baseUrl` est alors celui du cerveau qui parle, où le modèle est rechargé). Vide : comme avant.
     */
    private readonly others: readonly string[] = [],
  ) {}

  /** Modèles actuellement chargés (`/api/ps`), tous serveurs confondus. Ollama arrêté : liste vide. */
  async loaded(): Promise<LoadedModel[]> {
    const all: LoadedModel[] = [];
    for (const url of this.servers()) {
      for (const model of await this.loadedOn(url)) if (!all.some((entry) => entry.name === model.name)) all.push(model);
    }
    return all;
  }

  private servers(): string[] {
    return [...new Set([this.baseUrl, ...this.others])];
  }

  private async loadedOn(url: string): Promise<LoadedModel[]> {
    try {
      const response = await this.fetchImpl(`${url}/api/ps`, { signal: AbortSignal.timeout(5_000) });
      if (!response.ok) return [];
      const body = (await response.json()) as { models?: { name?: string; model?: string; size_vram?: number }[] };
      return (body.models ?? [])
        .map((model) => ({ name: model.name ?? model.model ?? '', ...(model.size_vram !== undefined ? { sizeVram: model.size_vram } : {}) }))
        .filter((model) => model.name);
    } catch {
      return [];
    }
  }

  /** Décharge tous les modèles chargés (`keep_alive: 0`). Renvoie les noms déchargés. */
  async unloadAll(): Promise<string[]> {
    const unloaded: string[] = [];
    for (const url of this.servers()) {
      for (const model of await this.loadedOn(url)) {
        try {
          await this.generate(model.name, 0, 30_000, url);
          if (!unloaded.includes(model.name)) unloaded.push(model.name);
        } catch {
          // Un modèle qui refuse de se décharger : Forge le verra dans la mémoire restante ; on continue.
        }
      }
    }
    return unloaded;
  }

  /** Charge un modèle (requête vide) en le gardant `keepAlive` ; vrai si Ollama a répondu. */
  async preload(model: string, keepAlive: string | number): Promise<boolean> {
    try {
      await this.generate(model, keepAlive, 180_000);
      return true;
    } catch {
      return false;
    }
  }

  private async generate(model: string, keepAlive: string | number, timeoutMs: number, url = this.baseUrl): Promise<void> {
    const response = await this.fetchImpl(`${url}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        keep_alive: keepAlive,
        stream: false,
        ...(this.optionsFor ? { options: this.optionsFor(model) } : {}),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`Ollama a répondu ${response.status}`);
    await response.text();
  }
}
