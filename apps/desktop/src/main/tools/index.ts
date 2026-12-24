import {
  type ChatAttachment,
  ToolManager,
  type MarketDataProviderRegistry,
  type PorteCao,
  type SearchProviderRegistry,
  type Settings,
} from '@jarvis/core';
import { getSystemInfoTool } from './system.js';
import { getCurrentTimeTool } from './time.js';
import { createFolderTool } from './files.js';
import { listProcessesTool } from './processes.js';
import { getActiveWindowTool } from './active-window.js';
import { searchFilesTool } from './search-files.js';
import { readFileTool } from './read-file.js';
import { getSystemErrorsTool } from './system-errors.js';
import { openApplicationTool, closeApplicationTool } from './applications.js';
import { moveFileTool, copyFileTool, deleteFileTool } from './filesystem.js';
import { takeScreenshotTool } from './screenshot.js';
import { runCommandTool } from './shell.js';
import {
  createCurrentInfoSearchTool,
  createWebSearchTool,
  createWebResearchTool,
  fetchPageTool,
} from './web.js';
import { createGetStockQuoteTool } from './stocks.js';
import { createSpotifyTools } from './spotify.js';
import { createYoutubeTranscriptTool } from './youtube.js';
import type { SpotifyBridge } from '../media/SpotifyBridge.js';
import type { SiteBlockBridge } from '../siteblock/SiteBlockBridge.js';
import { createSiteBlockTools } from './siteblock.js';
import type { PersonalizationStore } from '../personalization.js';
import { createPersonalizationTools } from './personalization.js';
import type { KnowledgeStore } from '../knowledge.js';
import { createKnowledgeTools } from './knowledge.js';
import type { GoogleRuntime } from '../google/runtime.js';
import { createGoogleTools } from './google.js';
import type { RoverClient } from '../rover/RoverClient.js';
import { createRoverTools } from './rover.js';
import { createCaoTools } from './cao.js';
import type { ImagesService } from '../images/ImagesService.js';
import { createImagesTools } from './images.js';
import { createSpeakerScreenTools, type SpeakerScreenPort } from './speakerScreen.js';
import { createPenseBeteTools, type PenseBetePort } from './pensebete.js';
import { createTeamOnlyTools, type TeamToolsPort } from './equipes/index.js';

export interface YoutubeSummarize {
  (
    url: string,
    onProgress: (message: string) => void,
    signal?: AbortSignal,
  ): Promise<{ ok: boolean; content: string }>;
}

export interface ToolManagerDeps {
  getSettings: () => Settings;
  searchRegistry: SearchProviderRegistry;
  marketDataRegistry: MarketDataProviderRegistry;
  spotify: SpotifyBridge;
  siteBlock: SiteBlockBridge;
  personalization: PersonalizationStore;
  knowledge: KnowledgeStore;
  /** Écoute YouTube. Absent dans les tests qui ne construisent pas le catalogue complet. */
  summarizeYoutube?: YoutubeSummarize;
  /** Google Workspace. Ses outils ne sont proposés au modèle qu'une fois un compte connecté. */
  google?: GoogleRuntime;
  /** Robot Jarvis Rover. Ses outils ne sont proposés qu'une fois son adresse réglée, et seulement sur un tour qui parle du robot. */
  rover?: RoverClient;
  /** Modélisation 3D (FreeCAD). Ses outils `cao_*` ne sont dans le catalogue que si cette porte est donnée. */
  cao?: PorteCao;
  /** Outils 3D proposés ou non, lu à chaque tour (réglage `orchestra.outils3d`, FreeCAD présent). Absent : toujours. */
  caoActif?: () => boolean;
  /** Module images (Forge + SDXL). Ses outils ne sont proposés que si `images.enabled` est vrai. */
  images?: ImagesService;
  /** Module images : ouvre une image produite dans la visionneuse (`shell.openPath`, côté main). */
  openImagePath?: (path: string) => Promise<string | void>;
  /** Module images : le message de l'utilisateur en cours (texte mot pour mot, photos), posé par la session de chat. */
  currentTurn?: () => { text: string; attachments?: ChatAttachment[] } | null;
  /** Écran des enceintes. Son outil n'est proposé que si une enceinte est reliée. */
  speakerScreen?: SpeakerScreenPort;
  /**
   * Bases du quotidien (listes de choses à faire, rappels, minuteurs, réveils, carnet de notes).
   * Ses outils ne sont au catalogue que si ce service est donné ; l'agent ne les propose que sur un tour qui en parle.
   */
  pensebete?: PenseBetePort;
  /**
   * Outils réservés aux équipes du chef d'orchestre (24 décembre 2026, `equipes/`) : jamais dans le
   * catalogue du chat seul (`schemas()`), et absents du profil modeste.
   */
  teamTools?: TeamToolsPort;
  /**
   * Profil modeste seulement : Spotify reste enregistré mais absent du prompt
   * tant que le compte n’est pas connecté. Ignoré sur les autres profils.
   */
  spotifyConnected?: () => boolean;
}

/**
 * Catalogue des outils exposés au modèle. Point d'extension principal : pour
 * ajouter une capacité, écrire un `defineTool` et l'ajouter ici. Rien d'autre
 * n'est à modifier — ni l'agent, ni l'IPC, ni l'interface.
 */
export function createToolManager(deps: ToolManagerDeps): ToolManager {
  if (deps.getSettings().machine?.profile === 'modest') return createModestToolManager(deps);
  return createFullToolManager(deps);
}

/**
 * Catalogue 0.4.25. Ne pas y ajouter d’outil : le test de référence compare
 * cette liste, profil complet ou réglages déjà présents.
 */
function createFullToolManager(deps: ToolManagerDeps): ToolManager {
  return new ToolManager().registerAll([
    // Lecture — niveau safe
    getSystemInfoTool,
    listProcessesTool,
    getActiveWindowTool,
    searchFilesTool,
    readFileTool,
    getSystemErrorsTool,
    createWebSearchTool(deps),
    createWebResearchTool(deps),
    fetchPageTool,
    createCurrentInfoSearchTool(deps),
    createYoutubeTranscriptTool({
      summarize:
        deps.summarizeYoutube ??
        (async () => ({
          ok: false,
          content: "L'écoute YouTube n'est pas disponible dans ce processus.",
        })),
    }),
    createGetStockQuoteTool(deps),
    ...createSpotifyTools(deps),
    ...createSiteBlockTools(deps),
    ...createPersonalizationTools(deps.personalization),
    ...createKnowledgeTools(deps.knowledge, deps.getSettings),
    // Action — niveau confirm
    createFolderTool,
    openApplicationTool,
    closeApplicationTool,
    moveFileTool,
    copyFileTool,
    deleteFileTool,
    takeScreenshotTool,
    runCommandTool,
    // Google Workspace — absents du catalogue tant qu'aucun compte n'est connecté
    ...(deps.google ? createGoogleTools(deps.google) : []),
    // Robot — absents du catalogue tant qu'aucune adresse n'est réglée
    ...(deps.rover ? createRoverTools(deps.rover) : []),
    ...(deps.cao ? createCaoTools(deps.cao, deps.caoActif) : []),
    // Images — absents du catalogue tant que le module n'est pas activé
    ...imagesToolsIfEnabled(deps),
    ...(deps.speakerScreen ? createSpeakerScreenTools(deps.speakerScreen) : []),
    ...(deps.pensebete ? createPenseBeteTools(deps.pensebete) : []),
    // Équipes du chef d'orchestre seulement : marqués `teamsOnly`, invisibles du chat seul.
    ...(deps.teamTools ? createTeamOnlyTools(deps.teamTools) : []),
  ]);
}

/** Les outils d'image n'entrent au catalogue qu'avec `images.enabled` : le catalogue d'avant ne change pas sinon. */
function imagesToolsIfEnabled(deps: ToolManagerDeps) {
  return deps.images && deps.getSettings().images?.enabled
    ? createImagesTools(deps.images, deps.openImagePath ? { openPath: deps.openImagePath, currentTurn: deps.currentTurn } : {})
    : [];
}

/** Liste courte : heure, notes, ouvrir une application, recherche web. */
function createModestToolManager(deps: ToolManagerDeps): ToolManager {
  const notes = createKnowledgeTools(deps.knowledge, deps.getSettings).filter(
    (tool) => tool.name === 'remember_jarvis' || tool.name === 'search_jarvis_memory',
  );
  const spotify = createSpotifyTools(deps).map((tool) => ({
    ...tool,
    isAvailable: () => deps.spotifyConnected?.() ?? false,
    unavailableMessage: () =>
      'Spotify n’est pas connecté. Le compte se branche dans Réglages ; rien n’est chargé avant.',
  }));
  return new ToolManager().registerAll([
    getCurrentTimeTool,
    ...notes,
    openApplicationTool,
    createWebSearchTool(deps),
    createCurrentInfoSearchTool(deps),
    ...spotify,
    ...(deps.google ? createGoogleTools(deps.google) : []),
    ...(deps.rover ? createRoverTools(deps.rover) : []),
    ...(deps.cao ? createCaoTools(deps.cao, deps.caoActif) : []),
    ...imagesToolsIfEnabled(deps),
    ...(deps.speakerScreen ? createSpeakerScreenTools(deps.speakerScreen) : []),
    ...(deps.pensebete ? createPenseBeteTools(deps.pensebete) : []),
  ]);
}
