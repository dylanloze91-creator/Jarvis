import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AuditEntry, Settings } from '@jarvis/core';
import { reglagesDepuisLive } from './reglages.js';

/** Réglages de départ : ceux de la Live, lus seulement, réduits à la liste fermée de `reglages.ts`. `null` : illisibles. */
export async function reglagesDeDepart(appData = process.env.APPDATA ?? ''): Promise<Settings | null> {
  try {
    return reglagesDepuisLive(JSON.parse(await readFile(join(appData, '@jarvis', 'desktop', 'settings.json'), 'utf8')));
  } catch {
    return null;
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
