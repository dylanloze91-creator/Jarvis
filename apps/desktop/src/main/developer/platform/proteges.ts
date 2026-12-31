import { dirname, join } from 'node:path';
import { candidateRepoPaths, type Settings } from '@jarvis/core';
import type { DossierProtege } from '../project/suppression.js';

/** Dossiers que Windows donne par leur nom, là où l'utilisateur les a mis (OneDrive compris). */
const PERSONNELS = [
  ['documents', 'Documents', 'ton dossier Documents'],
  ['desktop', 'Desktop', 'ton Bureau'],
  ['downloads', 'Downloads', 'ton dossier Téléchargements'],
  ['pictures', 'Pictures', 'ton dossier Images'],
  ['music', 'Music', 'ton dossier Musique'],
  ['videos', 'Videos', 'ton dossier Vidéos'],
] as const;

export interface PlacesDuPc {
  home: string;
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  settings: Settings;
  /** `app.getPath` d'Electron ; une erreur = dossier inconnu de Windows. */
  getPath(nom: string): string;
  /** Code du Jarvis qui tourne. */
  appPath: string;
  userData: string;
}

/** Ce que « Supprimer » un projet ne touche jamais (carte 18c), relu à chaque demande. */
export function dossiersProteges({ home, platform, env, settings, getPath, appPath, userData }: PlacesDuPc): DossierProtege[] {
  const liste: DossierProtege[] = [];
  const ajouter = (chemin: string | undefined | null, nom: string, dedans = false): void => {
    if (chemin?.trim()) liste.push({ chemin: chemin.trim(), nom, ...(dedans ? { dedans: true as const } : {}) });
  };
  const chemin = (nom: string): string | null => {
    try {
      return getPath(nom);
    } catch {
      return null;
    }
  };
  const { developer } = settings;
  for (const un of [developer.repoPath, ...candidateRepoPaths({ platform, home }), appPath, dirname(process.execPath)]) ajouter(un, 'Jarvis', true);
  ajouter(userData, 'les données de Jarvis', true);
  ajouter(developer.worktreeRoot, 'les copies de travail de Jarvis', true);
  if (platform === 'win32') {
    ajouter('C:\\dev\\jarvis-data', 'les données de l’équipe de Jarvis', true);
    for (const un of [env.SystemRoot ?? 'C:\\Windows', env.ProgramFiles, env['ProgramFiles(x86)'], env.ProgramData]) ajouter(un, 'un dossier de Windows', true);
    for (const un of [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial]) ajouter(un, 'ton OneDrive');
    for (const un of [env.APPDATA, env.LOCALAPPDATA]) ajouter(un, 'les réglages de tes programmes');
  }
  for (const [cle, dossier, nom] of PERSONNELS) {
    ajouter(chemin(cle), nom);
    ajouter(join(home, dossier), nom);
  }
  ajouter(home, 'ton dossier d’utilisateur');
  ajouter(developer.projectsRoot, 'le dossier de tous tes projets');
  return liste;
}
