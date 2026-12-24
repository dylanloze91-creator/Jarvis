import { cp, rename, rm, stat } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { z } from 'zod';
import { defineTool, overwriteQuestion, toolFailure, toolSuccess, type ToolResult } from '@jarvis/core';
import { errnoOf, fileFailure, pathExists } from './platform/fileCheck.js';
import { moveToTrash } from './platform/trash.js';

const pathPair = {
  source: z.string().min(1).describe('Chemin absolu du fichier ou dossier source.'),
  destination: z.string().min(1).describe('Chemin absolu de destination.'),
  overwrite: z.boolean().default(false).describe('Écraser la destination si elle existe déjà.'),
};

export const moveFileTool = defineTool({
  name: 'move_file',
  description: 'Déplace ou renomme un fichier ou un dossier vers un nouveau chemin.',
  risk: 'confirm',
  category: 'files',
  isDestructive: (input: { overwrite?: boolean }) => Boolean(input.overwrite),
  // Écraser demande toujours l'accord, même si la catégorie Fichiers est réglée sur « jamais ».
  confirmAlways: ({ overwrite }) => overwrite,
  precheck: checkPaths,
  schema: z.object(pathPair),
  summarize: ({ source, destination, overwrite }) =>
    `Déplacer « ${source} » vers « ${destination} »${overwrite ? ' (écrase la destination si elle existe)' : ''}.`,
  execute: async ({ source, destination, overwrite }) => {
    const selfMove = await checkNotIntoItself(source, destination);
    if (selfMove) return selfMove;
    const guard = await checkDestination(destination, overwrite);
    if (guard) return guard;

    try {
      await rename(source, destination);
    } catch (error) {
      // EXDEV : source et destination ne sont pas sur le même volume, rename() échoue.
      if (errnoOf(error) !== 'EXDEV') return explainFileFailure('déplacé', source, destination, error);
      try {
        await cp(source, destination, {
          recursive: true,
          force: overwrite,
          errorOnExist: !overwrite,
        });
      } catch (copyError) {
        return explainFileFailure('déplacé', source, destination, copyError);
      }
      // L'original n'est retiré que si la copie est bien arrivée, à la bonne taille.
      const missing = await copyProblem(source, destination);
      if (missing) return missing;
      try {
        await rm(source, { recursive: true, force: true });
      } catch (removeError) {
        return fileFailure(
          `« ${source} » est bien copié dans « ${destination} », mais l'original n'a pas été retiré`,
          removeError,
        );
      }
    }
    return checkMoved(source, destination);
  },
});

export const copyFileTool = defineTool({
  name: 'copy_file',
  description: 'Copie un fichier ou un dossier (récursivement) vers un nouveau chemin.',
  risk: 'confirm',
  category: 'files',
  isDestructive: (input: { overwrite?: boolean }) => Boolean(input.overwrite),
  confirmAlways: ({ overwrite }) => overwrite,
  precheck: checkPaths,
  schema: z.object(pathPair),
  summarize: ({ source, destination, overwrite }) =>
    `Copier « ${source} » vers « ${destination} »${overwrite ? ' (écrase la destination si elle existe)' : ''}.`,
  execute: async ({ source, destination, overwrite }) => {
    const selfCopy = await checkNotIntoItself(source, destination);
    if (selfCopy) return selfCopy;
    const guard = await checkDestination(destination, overwrite);
    if (guard) return guard;

    try {
      await cp(source, destination, {
        recursive: true,
        force: overwrite,
        errorOnExist: !overwrite,
      });
    } catch (error) {
      return explainFileFailure('copié', source, destination, error);
    }
    return (
      (await copyProblem(source, destination)) ??
      toolSuccess(`Copié : ${source} → ${destination}`, { source, destination })
    );
  },
});

export const deleteFileTool = defineTool({
  name: 'delete_file',
  description:
    'Envoie un fichier ou un dossier à la corbeille (jamais un effacement définitif). Action irréversible sans passage par la corbeille du système : demande toujours confirmation.',
  risk: 'confirm',
  category: 'files',
  forceConfirm: true,
  isDestructive: true,
  schema: z.object({
    path: z.string().min(1).describe('Chemin absolu du fichier ou dossier à supprimer.'),
  }),
  summarize: ({ path }) => `Envoyer « ${path} » à la corbeille.`,
  describeCommand: ({ path }) => `Corbeille : ${path}`,
  execute: async ({ path }) => {
    const result = await moveToTrash(path);
    return {
      ok: result.ok,
      content: result.message,
      ...(result.outcome ? { outcome: result.outcome } : {}),
      data: { path },
    };
  },
});

async function checkDestination(
  destination: string,
  overwrite: boolean,
): Promise<ToolResult | null> {
  if (overwrite) return null;
  try {
    const there = await stat(destination);
    return {
      ok: false,
      content: `« ${destination} » existe déjà. Relance avec overwrite=true pour l'écraser.`,
      // Une équipe du chef d'orchestre pose la question au lieu de laisser le modèle écraser.
      ask: overwriteQuestion(destination, there.isDirectory()),
    };
  } catch {
    return null;
  }
}

/**
 * Déjà pris, ou un dossier dans lui-même : dit avant la carte, pour ne pas faire confirmer une action
 * qui échouera. `execute` refait les mêmes contrôles.
 */
async function checkPaths({ source, destination, overwrite }: { source: string; destination: string; overwrite: boolean }): Promise<ToolResult | null> {
  if (!(await pathExists(source))) return null; // « introuvable » : la phrase d'`explainFileFailure`.
  return (await checkNotIntoItself(source, destination)) ?? (await checkDestination(destination, overwrite));
}

/** « Déplacé » n'est dit que si le fichier est arrivé **et** n'est plus à l'ancien endroit. */
async function checkMoved(source: string, destination: string): Promise<ToolResult> {
  if (!(await pathExists(destination))) {
    return toolFailure(
      'definitive',
      `Échec : après le déplacement, je ne trouve pas « ${destination} ».`,
      'destination absente après rename',
    );
  }
  // Sous Windows, « Notes.txt » → « notes.txt » est le même chemin : l'ancien nom répond encore.
  const sameEntry = resolve(source).toLowerCase() === resolve(destination).toLowerCase();
  if (!sameEntry && (await pathExists(source))) {
    return toolFailure(
      'definitive',
      `Échec : « ${source} » est toujours à son ancien emplacement, en plus de « ${destination} ».`,
      'source encore présente après rename',
    );
  }
  return toolSuccess(`Déplacé : ${source} → ${destination}`, { source, destination });
}

/** `null` : la copie est là, et un fichier a la même taille que l'original. */
async function copyProblem(source: string, destination: string): Promise<ToolResult | null> {
  try {
    const [from, to] = await Promise.all([stat(source), stat(destination)]);
    if (from.isDirectory() === to.isDirectory() && (from.isDirectory() || from.size === to.size)) return null;
    return toolFailure(
      'definitive',
      `Échec : la copie dans « ${destination} » est incomplète (elle n'a pas la même taille que l'original).`,
      `tailles : ${from.size} → ${to.size}`,
    );
  } catch (error) {
    return toolFailure(
      'definitive',
      `Échec : après la copie, je ne trouve pas « ${destination} ».`,
      error instanceof Error ? error.message : String(error),
    );
  }
}

/** « Introuvable » : dire lequel des deux chemins manque, la source ou le dossier d'arrivée. */
async function explainFileFailure(
  verb: 'déplacé' | 'copié',
  source: string,
  destination: string,
  error: unknown,
): Promise<ToolResult> {
  if (errnoOf(error) === 'ENOENT') {
    const technical = error instanceof Error ? error.message : String(error);
    if (!(await pathExists(source))) {
      return toolFailure('definitive', `Échec : je n'ai rien ${verb}, « ${source} » est introuvable.`, technical);
    }
    const folder = dirname(destination);
    if (!(await pathExists(folder))) {
      return toolFailure('definitive', `Échec : je n'ai rien ${verb}, le dossier « ${folder} » n'existe pas.`, technical);
    }
  }
  return fileFailure(`« ${source} » n'a pas été ${verb}`, error);
}

async function checkNotIntoItself(
  source: string,
  destination: string,
): Promise<{ ok: false; content: string } | null> {
  try {
    const info = await stat(source);
    if (!info.isDirectory()) return null;
  } catch {
    return null; // La source n'existe pas : l'opération elle-même le signalera.
  }

  const rel = relative(resolve(source), resolve(destination));
  const isInside = rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  if (isInside) {
    return {
      ok: false,
      content: `Impossible : « ${destination} » est à l'intérieur de « ${source} ».`,
    };
  }
  return null;
}
