/**
 * 22 décembre 2026 — un modèle est-il chargé dans Ollama (`/api/ps`) ? Sert seulement aux
 * nouvelles d'attente de la discussion (« Je charge Qwen 4… » tant qu'il n'est pas là, « Qwen 4
 * réfléchit… » ensuite). Lecture seule, bornée à 1,5 s. Ollama arrêté ou lent : `null` (on ne
 * sait pas), la nouvelle reste neutre.
 */
import { ollamaDescriptor } from '@jarvis/core';
import { sameModel } from './ollamaInstalled.js';

const TIMEOUT_MS = 1_500;

export interface LoadedModels {
  isLoaded(baseUrl: string | undefined, model: string): Promise<boolean | null>;
}

export function createLoadedModels(fetchImpl: typeof fetch = fetch): LoadedModels {
  return {
    async isLoaded(baseUrl, model) {
      const url = (baseUrl?.trim() || ollamaDescriptor.defaultBaseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
      try {
        const response = await fetchImpl(`${url}/api/ps`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) return null;
        const body = (await response.json()) as { models?: Array<{ name?: string; model?: string }> };
        return (body.models ?? []).some((entry) => sameModel(entry.name ?? entry.model ?? '', model));
      } catch {
        return null;
      }
    },
  };
}
