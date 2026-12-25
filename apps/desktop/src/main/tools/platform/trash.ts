import { constants } from 'node:fs';
import { access, mkdir, open, rename, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { basename, join } from 'node:path';
import type { ToolOutcomeKind } from '@jarvis/core';
import { psQuote, run, runPowerShell } from './exec.js';
import { isLockedError, LOCKED_REASON, waitUntilGone } from './fileCheck.js';

export interface TrashResult {
  ok: boolean;
  message: string;
  outcome?: ToolOutcomeKind;
}

/**
 * Envoie un fichier ou un dossier à la corbeille plutôt que de l'effacer
 * définitivement, sur les trois systèmes, sans dépendance native à compiler :
 * - Windows : l'assembly `Microsoft.VisualBasic`, intégrée au .NET Framework,
 *   expose `FileSystem.DeleteFile`/`DeleteDirectory` avec l'option
 *   `SendToRecycleBin`. Aucune installation supplémentaire n'est nécessaire.
 * - macOS : AppleScript demande au Finder de supprimer le fichier, ce qui le
 *   place dans la corbeille.
 * - Linux : implémentation directe de la spécification XDG Trash (déplacement
 *   vers `~/.local/share/Trash/files` + fichier `.trashinfo`), reconnue par
 *   les gestionnaires de fichiers GNOME et KDE.
 */
export async function moveToTrash(targetPath: string): Promise<TrashResult> {
  try {
    await access(targetPath, constants.F_OK);
  } catch {
    return { ok: false, message: `Chemin introuvable : ${targetPath}` };
  }

  const sent = await sendToTrash(targetPath);
  if (!sent.ok) return sent;
  // « Envoyé à la corbeille » n'est dit que si le fichier n'est plus à sa place (§ 8, 24 décembre 2026).
  if (await waitUntilGone(targetPath)) return sent;
  return {
    ok: false,
    outcome: 'definitive',
    message: `Échec : « ${targetPath} » est toujours à sa place, il n'est pas parti à la corbeille.`,
  };
}

async function sendToTrash(targetPath: string): Promise<TrashResult> {
  if (process.platform === 'win32') return trashOnWindows(targetPath);
  if (process.platform === 'darwin') return trashOnMac(targetPath);
  if (process.platform === 'linux') return trashOnLinux(targetPath);
  return {
    ok: false,
    message: `Corbeille non prise en charge sur cette plateforme (${process.platform}).`,
  };
}

/**
 * Un fichier tenu par un autre programme (Word, Excel…) : Windows ouvrirait une boîte de dialogue
 * que personne ne voit depuis Jarvis, et la commande attendrait 15 s. On le sait avant, en
 * l'ouvrant sans rien y écrire.
 */
async function isLocked(path: string): Promise<boolean> {
  try {
    await (await open(path, 'r+')).close();
    return false;
  } catch (error) {
    return isLockedError(error);
  }
}

async function trashOnWindows(targetPath: string): Promise<TrashResult> {
  const info = await stat(targetPath);
  if (info.isFile() && (await isLocked(targetPath))) {
    return {
      ok: false,
      outcome: 'recoverable',
      message: `Échec : « ${targetPath} » n'a pas été supprimé, car ${LOCKED_REASON}.`,
    };
  }
  const method = info.isDirectory() ? 'DeleteDirectory' : 'DeleteFile';
  const script = [
    'Add-Type -AssemblyName Microsoft.VisualBasic;',
    `[Microsoft.VisualBasic.FileIO.FileSystem]::${method}(${psQuote(targetPath)}, 'OnlyErrorDialogs', 'SendToRecycleBin')`,
  ].join(' ');

  const result = await runPowerShell(script, { timeoutMs: 15_000 });
  if (result.code === 0 && !result.timedOut) {
    return { ok: true, message: `Envoyé à la corbeille : ${targetPath}` };
  }
  if (result.timedOut) {
    return {
      ok: false,
      outcome: 'timeout',
      message: `Échec : Windows n'a pas répondu en 15 secondes pour envoyer « ${targetPath} » à la corbeille. Il est peut-être ouvert dans un autre programme.`,
    };
  }
  return {
    ok: false,
    message: `Échec de l'envoi à la corbeille : ${result.stderr || result.stdout || 'erreur inconnue'}`,
  };
}

async function trashOnMac(targetPath: string): Promise<TrashResult> {
  const script = `tell application "Finder" to delete POSIX file "${targetPath.replace(/"/g, '\\"')}"`;
  const result = await run('osascript', ['-e', script], { timeoutMs: 15_000 });
  if (result.code === 0) {
    return { ok: true, message: `Envoyé à la corbeille : ${targetPath}` };
  }
  return {
    ok: false,
    message: `Échec de l'envoi à la corbeille : ${result.stderr || 'erreur inconnue'}`,
  };
}

async function trashOnLinux(targetPath: string): Promise<TrashResult> {
  const dataHome = process.env.XDG_DATA_HOME || join(os.homedir(), '.local', 'share');
  const trashDir = join(dataHome, 'Trash');
  const filesDir = join(trashDir, 'files');
  const infoDir = join(trashDir, 'info');
  await mkdir(filesDir, { recursive: true });
  await mkdir(infoDir, { recursive: true });

  const name = basename(targetPath);
  const { destination, trashName } = await uniqueDestination(filesDir, name);

  await rename(targetPath, destination);
  await writeFile(
    join(infoDir, `${trashName}.trashinfo`),
    [
      '[Trash Info]',
      `Path=${encodeTrashPath(targetPath)}`,
      `DeletionDate=${new Date().toISOString().replace(/\.\d+Z$/, '')}`,
      '',
    ].join('\n'),
    'utf8',
  );

  return { ok: true, message: `Envoyé à la corbeille (${trashDir}) : ${targetPath}` };
}

async function uniqueDestination(
  filesDir: string,
  name: string,
): Promise<{ destination: string; trashName: string }> {
  let candidate = name;
  let attempt = 0;
  while (await exists(join(filesDir, candidate))) {
    attempt += 1;
    candidate = `${name}.${attempt}`;
  }
  return { destination: join(filesDir, candidate), trashName: candidate };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/** La spécification XDG exige une URI-encodage des chemins, `/` conservés. */
function encodeTrashPath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}
