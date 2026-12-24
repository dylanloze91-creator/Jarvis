import { lstat } from 'node:fs/promises';
import { toolFailure, type ToolResult } from '@jarvis/core';

/**
 * § 8 des outils manquants (24 décembre 2026) : relire le disque après une action sur un fichier,
 * et dire un échec en une phrase française. Avant, un fichier ouvert dans Word donnait
 * « Échec du déplacement : EBUSY: resource busy or locked, rename 'C:\\…' ».
 */

const WAIT_STEP_MS = 100;

/** Le chemin existe-t-il encore ? Un accès refusé compte comme « oui » : on ne dit jamais « parti » sans le savoir. */
export async function pathExists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    const code = errnoOf(error);
    return code !== 'ENOENT' && code !== 'ENOTDIR';
  }
}

/** Attend (peu) qu'un chemin disparaisse : la corbeille de Windows rend la main un instant trop tôt. */
export async function waitUntilGone(path: string, timeoutMs = 1_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (!(await pathExists(path))) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, WAIT_STEP_MS));
  }
}

export function errnoOf(error: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

/** Le fichier est-il tenu par un autre programme ? (`EBUSY` sous Windows ; ce n'est pas un refus de droits.) */
export function isLockedError(error: unknown): boolean {
  return errnoOf(error) === 'EBUSY' || errnoOf(error) === 'ETXTBSY';
}

/** « Ferme ce programme » : le même conseil partout où un fichier est tenu ouvert. */
export const LOCKED_REASON =
  'il est ouvert dans un autre programme. Ferme ce programme, puis redemande-le-moi';

function reasonOf(error: unknown): string | null {
  switch (errnoOf(error)) {
    case 'EBUSY':
    case 'ETXTBSY':
      return LOCKED_REASON;
    case 'EPERM':
    case 'EACCES':
      return "Windows refuse l'accès (fichier protégé, ou ouvert dans un autre programme)";
    case 'ENOENT':
      return 'le chemin est introuvable';
    case 'EEXIST':
    case 'ERR_FS_CP_EEXIST':
      return 'il existe déjà un élément du même nom à cet endroit';
    case 'ENOTEMPTY':
      return "le dossier d'arrivée n'est pas vide";
    case 'ENOTDIR':
      return "un élément du chemin n'est pas un dossier";
    case 'ENOSPC':
      return 'le disque est plein';
    case 'EROFS':
      return 'ce disque est en lecture seule';
    case 'ENAMETOOLONG':
      return 'le nom ou le chemin est trop long pour Windows';
    case 'EINVAL':
      return "ce nom n'est pas accepté par Windows";
    default:
      return null;
  }
}

/** Échec d'une action sur un fichier : ce qui n'a pas été fait, puis la raison en français. */
export function fileFailure(notDone: string, error: unknown): ToolResult {
  const technical = error instanceof Error ? error.message : String(error);
  const reason = reasonOf(error) ?? technical.replace(/\s+/g, ' ').trim();
  return toolFailure(isLockedError(error) ? 'recoverable' : 'definitive', `Échec : ${notDone}, car ${reason}.`, technical);
}
