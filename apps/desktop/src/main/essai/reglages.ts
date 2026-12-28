import { join } from 'node:path';
import { parseSettings, type Settings } from '@jarvis/core';

/**
 * Ce qu'un essai reprend de la Live au premier lancement : de quoi répondre comme elle (modèles, chef
 * d'orchestre, caractère, recherche). Liste fermée : ni clé, ni compte, ni lieu, ni appareil.
 */
const REPRIS = [
  'provider',
  'model',
  'baseUrl',
  'systemPrompt',
  'temperature',
  'fallbackModel',
  'searchProvider',
  'marketDataProvider',
  'toolPolicies',
  'ollamaNumCtx',
  'orchestra',
  'persona',
  'developer',
  'images',
  'machine',
] as const satisfies readonly (keyof Settings)[];

export function reglagesDepuisLive(live: unknown): Settings {
  const source = (live && typeof live === 'object' ? live : {}) as Record<string, unknown>;
  const repris: Record<string, unknown> = {};
  for (const cle of REPRIS) if (source[cle] !== undefined) repris[cle] = source[cle];
  return parseSettings(repris);
}

/**
 * Ce qu'un essai n'a jamais, quels que soient ses réglages : écoute, lancement avec Windows, comptes,
 * imprimante, robot, entraînement, et les dossiers de la Live.
 */
export function reglagesEssai(settings: Settings, racine: string): Settings {
  const { homeLocation: _lieu, roverBaseUrl: _robot, roverToken: _jeton, backup: _sauvegarde, ...reste } = settings;
  const { trieurDataDir: _trieur, teamValidation: _validation, ...orchestra } = settings.orchestra ?? { enabled: false, brain: '' };
  return parseSettings({
    ...reste,
    launchAtLogin: false,
    spotifyClientId: '',
    googleClientId: '',
    googleClientSecret: '',
    siteBlockToken: '',
    // Décochée, pas absente : sans réglage, l'atelier 3D joint l'imprimante à son adresse par défaut.
    printer: { enabled: false },
    // Allumés : le testeur doit pouvoir essayer une photo sans toucher aux réglages de la Live.
    yeux: { enabled: true },
    voice: { ...settings.voice, enabled: false, wakeLearning: false },
    localLearning: { ...settings.localLearning, enabled: false, autoTrain: false },
    developer: {
      ...settings.developer,
      repoPath: '',
      worktreeRoot: join(racine, 'taches'),
      projectsRoot: join(racine, 'projets'),
      periodicWebResearch: false,
    },
    ...(settings.orchestra ? { orchestra } : {}),
    // Forge n'est jamais lancé : la demande d'image est comprise, puis Jarvis dit qu'il ne l'a pas.
    ...(settings.images
      ? { images: { ...settings.images, forgeDir: join(racine, 'sans-forge'), forgeUrl: 'http://127.0.0.1:9', outputRoot: join(racine, 'images') } }
      : {}),
  });
}
