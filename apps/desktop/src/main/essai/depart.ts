import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AuditEntry, Settings } from '@jarvis/core';
import { reglagesDepuisLive } from './reglages.js';

/** Réglages de départ : ceux de la Live, lus seulement, réduits à la liste fermée de `reglages.ts`. */
export async function reglagesDeDepart(appData = process.env.APPDATA ?? ''): Promise<Settings> {
  try {
    return reglagesDepuisLive(JSON.parse(await readFile(join(appData, '@jarvis', 'desktop', 'settings.json'), 'utf8')));
  } catch {
    return reglagesDepuisLive({});
  }
}

/** Les modèles déjà chargés quand l'essai démarre : ils servent à quelqu'un d'autre, il ne les décharge pas. */
export async function modelesDejaCharges(baseUrl: string, doFetch: typeof fetch = fetch): Promise<Set<string>> {
  try {
    const reponse = await doFetch(`${(baseUrl.trim() || 'http://127.0.0.1:11434').replace(/\/+$/, '')}/api/ps`, { signal: AbortSignal.timeout(3_000) });
    const corps = (await reponse.json()) as { models?: { name?: unknown }[] };
    return new Set((corps.models ?? []).flatMap((modele) => (typeof modele.name === 'string' ? [modele.name] : [])));
  } catch {
    return new Set();
  }
}

/** Écoute le journal d'audit : la porte y lit les outils appelés pendant un tour. */
export function ecouterJournal(journal: { append(entree: AuditEntry): Promise<void> }): (ecoute: (entree: AuditEntry) => void) => () => void {
  const ecoutes = new Set<(entree: AuditEntry) => void>();
  const ajouter = journal.append.bind(journal);
  journal.append = (entree) => {
    for (const ecoute of ecoutes) ecoute(entree);
    return ajouter(entree);
  };
  return (ecoute) => {
    ecoutes.add(ecoute);
    return () => ecoutes.delete(ecoute);
  };
}
