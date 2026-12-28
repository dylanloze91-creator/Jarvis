import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Le Jarvis d'essai de l'équipe (28 décembre 2026) : le même programme, avec ses propres données, et
 * rien de ce qui est réservé à la Live (mot de réveil, enceintes, téléphone, raccourci, mises à jour).
 *
 * Deux façons de l'avoir :
 * - depuis le code : `JARVIS_ESSAI=1` (posé par `scripts/essai.mjs`) ;
 * - installé : `jarvisEssai: true` dans le `package.json` de l'installateur (`scripts/essai-builder.cjs`).
 * Sans l'une ni l'autre, `essai` vaut `null` et la Live ne change en rien.
 *
 * Ce n'est pas l'ancien « Jarvis Test » 5.1.0 (branche `claude/dev`), qui reste installé avec ses données.
 */
export const ESSAI_NOM = 'Jarvis Test Equipe';
export const ESSAI_APP_ID = 'com.thedexios.jarvis.equipe';

/** Ports des deux serveurs de modèles d'un essai : jamais ceux de la Live (11435 et 11436). */
export const ESSAI_SERVER_PORTS = { parole: 11445, tete: 11446 } as const;

export interface Essai {
  /** Tout ce que l'essai écrit est là-dedans : données, documents, pièces 3D, images. */
  racine: string;
  /** Aucune fenêtre, aucune icône, aucune notification : on lui parle par la porte (`porte.ts`). */
  sansFenetre: boolean;
}

export function lireEssai(env: Record<string, string | undefined>, installe: boolean): Essai | null {
  if (!installe && env.JARVIS_ESSAI !== '1') return null;
  const base = process.platform === 'win32' ? 'C:\\dev\\jarvis-data\\jarvis-essai' : join(homedir(), 'jarvis-essai');
  // L'installé et celui du code ont chacun leur dossier : ils peuvent tourner ensemble.
  const racine = resolve(env.JARVIS_ESSAI_DIR?.trim() || join(base, installe ? 'installe' : 'code'));
  // Les données de la Live sont sous AppData : un essai n'y écrit jamais, même mal réglé.
  if (/(?:^|[\\/])appdata[\\/]roaming(?:[\\/]|$)/i.test(racine)) throw new Error(`Dossier d'essai refusé : ${racine}`);
  return { racine, sansFenetre: env.JARVIS_ESSAI_SANS_FENETRE === '1' };
}

function installeEssai(): boolean {
  try {
    const pkg = createRequire(import.meta.url)('../../package.json') as { jarvisEssai?: unknown };
    return pkg.jarvisEssai === true;
  } catch {
    return false;
  }
}

/** `null` : la Live (ou un lancement de développement ordinaire). */
export const essai: Essai | null = lireEssai(process.env, installeEssai());

/** Le dossier habituel, ou sa place dans le dossier d'essai. */
export function dossierDe(nom: string, habituel: string): string {
  return essai ? join(essai.racine, nom) : habituel;
}
