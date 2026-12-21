/**
 * Modèles installés dans Ollama (`/api/tags`), gardés une minute. Sert à ne proposer la « tête »
 * (Qwen 4, travail lourd) au cerveau que si son modèle est là : sur un PC sans Qwen 4, rien ne
 * change. Ollama arrêté ou lent : liste vide, la tête n'est pas proposée.
 */
import { ollamaDescriptor } from '@jarvis/core';

const CACHE_MS = 60_000;
const TIMEOUT_MS = 1_500;

export interface InstalledModels {
  has(baseUrl: string | undefined, model: string): Promise<boolean>;
}

/** Même nom à l'étiquette près : `qwen4:35b-a3b` = `qwen4:35b-a3b`, `jarvis` = `jarvis:latest`. */
export function sameModel(installed: string, wanted: string): boolean {
  const a = installed.trim().toLowerCase();
  const b = wanted.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return a === `${b}:latest` || b === `${a}:latest`;
}

export function createInstalledModels(fetchImpl: typeof fetch = fetch, now: () => number = Date.now): InstalledModels {
  let cached: { url: string; at: number; names: string[] } | null = null;
  async function list(baseUrl: string | undefined): Promise<string[]> {
    const url = (baseUrl?.trim() || ollamaDescriptor.defaultBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
    if (cached && cached.url === url && now() - cached.at < CACHE_MS) return cached.names;
    let names: string[] = [];
    try {
      const response = await fetchImpl(`${url}/api/tags`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (response.ok) {
        const body = (await response.json()) as { models?: Array<{ name?: string; model?: string }> };
        names = (body.models ?? []).map((entry) => entry.name ?? entry.model ?? '').filter(Boolean);
      }
    } catch {
      names = [];
    }
    cached = { url, at: now(), names };
    return names;
  }
  return {
    async has(baseUrl, model) {
      const names = await list(baseUrl);
      return names.some((name) => sameModel(name, model));
    },
  };
}
