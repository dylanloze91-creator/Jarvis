/**
 * Claude en renfort pour les photos, côté PC : le réglage, la clé du coffre, l'appel HTTP et le
 * registre des dépenses des yeux (`userData/yeux/renfort.json`, écriture sûre, hors de `settings.json`).
 * Les règles (quand appeler, plafond, ce qui est dit) sont dans `@jarvis/core` (`yeux/renfortYeux.ts`).
 */
import { join } from 'node:path';
import { callClaude, emptyRenfortLedger, parseRenfortLedger, type ClaudeCaller, type RenfortLedger, type Settings } from '@jarvis/core';
import { readStateFile, writeStateFile } from '../safeFile.js';
import type { ClaudeYeux } from './regarder.js';

export const FICHIER_RENFORT_YEUX = 'renfort.json';

export function creerClaudeYeux(options: {
  getSettings: () => Settings;
  /** Le dossier des yeux dans `userData`. */
  dossier: () => string;
  /** Appel remplacé dans les essais (faux Claude). Absent : l'API d'Anthropic. */
  claude?: (cle: string) => ClaudeCaller;
}): ClaudeYeux {
  const chemin = () => join(options.dossier(), FICHIER_RENFORT_YEUX);
  const parse = (bytes: Buffer): RenfortLedger => parseRenfortLedger(bytes.toString('utf8'));
  return {
    actif: () => options.getSettings().yeux?.claude?.enabled === true,
    cle: () => options.getSettings().developer?.renfort?.apiKey?.trim() ?? '',
    caller: (cle) => (options.claude ?? ((k: string) => callClaude(fetch, k)))(cle),
    registre: {
      async lire() {
        const lu = await readStateFile(chemin(), parse);
        if (lu.status === 'absent') return emptyRenfortLedger();
        // Abîmé et sans copie : mieux vaut ne pas appeler Claude que repartir d'un compteur à zéro.
        if (lu.status === 'damaged') throw new Error('registre des dépenses illisible');
        return lu.value;
      },
      ecrire: (ledger) => writeStateFile(chemin(), `${JSON.stringify(ledger, null, 2)}\n`, { parse }),
    },
  };
}
