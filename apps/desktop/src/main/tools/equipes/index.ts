/**
 * Les outils réservés aux équipes du chef d'orchestre (24 décembre 2026, outils manquants, lot 3a).
 *
 * **Le chemin à reprendre pour tout nouvel outil d'équipe** (lots 3b et 4) :
 * 1. l'écrire dans un fichier de ce dossier, avec `defineTool` comme les autres ;
 * 2. l'ajouter à `createTeamOnlyTools` ci-dessous, avec son port dans `TeamToolsPort` ;
 * 3. mettre son nom dans `TEAM_SPECS[équipe].tools` (`packages/core/src/agent/orchestraTeams.ts`).
 *
 * `teamOnlyTools` pose la marque `teamsOnly` : l'outil n'est jamais dans `ToolManager.schemas()` (le
 * catalogue du chat sans chef d'orchestre, comparé à des fichiers figés), seulement dans
 * `teamSchemas()`, et il ne s'exécute que depuis une vue d'équipe. `catalog-equipes.test.ts` le prouve.
 */
import { teamOnlyTools, type RegisteredTool } from '@jarvis/core';
import { createTeamSpeakerTools, type TeamSpeakersPort } from './enceintes.js';
import { createTeamFileTools, type TeamFilesPort } from './fichiers.js';
import { createTeamGoogleTools, type TeamGooglePort } from './google.js';
import { createTeamImageTools, type TeamImagesPort } from './images.js';
import { createTeamPrinterTools, type TeamPrinterPort } from './imprimante.js';
import { createTeamInternetTools, type TeamInternetPort } from './internet.js';
import { createTeamLightTools, type TeamLightsPort } from './maison.js';
import { createTeamMusicTools, type TeamMusicPort } from './musique.js';
import { createTeamPcTools, type TeamPcPort } from './pc.js';

export interface TeamToolsPort {
  files?: TeamFilesPort;
  pc?: TeamPcPort;
  internet?: TeamInternetPort;
  speakers?: TeamSpeakersPort;
  images?: TeamImagesPort;
  music?: TeamMusicPort;
  google?: TeamGooglePort;
  printer?: TeamPrinterPort;
  lights?: TeamLightsPort;
}

export function createTeamOnlyTools(port: TeamToolsPort): RegisteredTool[] {
  return teamOnlyTools([
    ...(port.files ? createTeamFileTools(port.files) : []),
    ...(port.pc ? createTeamPcTools(port.pc) : []),
    ...(port.internet ? createTeamInternetTools(port.internet) : []),
    ...(port.speakers ? createTeamSpeakerTools(port.speakers) : []),
    ...(port.images ? createTeamImageTools(port.images) : []),
    ...(port.music ? createTeamMusicTools(port.music) : []),
    ...(port.google ? createTeamGoogleTools(port.google) : []),
    ...(port.printer ? createTeamPrinterTools(port.printer) : []),
    ...(port.lights ? createTeamLightTools(port.lights) : []),
  ]);
}
