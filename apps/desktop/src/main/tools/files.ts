import { mkdir, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { app } from 'electron';
import { z } from 'zod';
import { defineTool, toolFailure, toolSuccess } from '@jarvis/core';
import { fileFailure } from './platform/fileCheck.js';

const locationSchema = z.enum(['documents', 'desktop', 'downloads', 'home']);
type Location = z.infer<typeof locationSchema>;

const locationLabels: Record<Location, string> = {
  documents: 'Documents',
  desktop: 'Bureau',
  downloads: 'Téléchargements',
  home: 'Dossier personnel',
};

/**
 * Outil d'écriture : classé `confirm`, donc le Tool Manager exige l'accord de
 * l'utilisateur avant de l'exécuter. Le chemin est en plus contraint aux
 * dossiers personnels pour qu'un modèle ne puisse pas viser le système.
 */
export const createFolderTool = defineTool({
  name: 'create_folder',
  description:
    "Crée un dossier dans un emplacement personnel de l'utilisateur (Documents, Bureau, Téléchargements ou dossier personnel).",
  risk: 'confirm',
  category: 'files',
  isDestructive: false,
  schema: z.object({
    name: z.string().min(1).max(120).describe('Nom du dossier à créer.'),
    location: locationSchema
      .default('documents')
      .describe('Emplacement parent du nouveau dossier.'),
    subPath: z
      .string()
      .max(200)
      .optional()
      .describe("Sous-chemin relatif optionnel à l'intérieur de l'emplacement."),
  }),
  summarize: ({ name, location, subPath }) => {
    const parent = subPath ? `${locationLabels[location]} / ${subPath}` : locationLabels[location];
    return `Créer le dossier « ${name} » dans ${parent}.`;
  },
  execute: async ({ name, location, subPath }) => {
    const root = app.getPath(location);
    const target = resolve(join(root, subPath ?? '', name));

    if (!isInside(root, target)) {
      return {
        ok: false,
        content: `Chemin refusé : « ${name} » sortirait de ${locationLabels[location]}.`,
      };
    }

    if (await exists(target)) {
      return { ok: false, content: `Le dossier existe déjà : ${target}` };
    }

    try {
      await mkdir(target, { recursive: true });
    } catch (error) {
      return fileFailure(`le dossier « ${target} » n'a pas été créé`, error);
    }
    // « Dossier créé » n'est dit que si le disque le montre (§ 8, 24 décembre 2026).
    const isThere = await stat(target).then(
      (info) => info.isDirectory(),
      () => false,
    );
    if (!isThere) {
      return toolFailure(
        'definitive',
        `Échec : Windows n'a pas signalé d'erreur, mais je ne trouve pas le dossier « ${target} ».`,
        'dossier absent après mkdir',
      );
    }
    return toolSuccess(`Dossier créé : ${target}`, { path: target });
  },
});

function isInside(root: string, target: string): boolean {
  const rel = relative(resolve(root), target);
  return rel.length > 0 && !rel.startsWith('..') && !isAbsolute(rel);
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}
