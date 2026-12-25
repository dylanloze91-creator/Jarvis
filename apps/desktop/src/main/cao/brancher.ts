/**
 * Branchement des outils 3D et du mode « exemples » dans l'appli (décisions de l'utilisateur,
 * 21 décembre 2026) : où sont les fichiers (dépôt en développement, `resources/` une fois
 * installée), et le recueil « style Dylan » chargé une fois. Rien d'Electron ici : testable seul.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  creerIndexExemples,
  exemplesPourEquipe,
  isSafetyNetTool,
  lirePhrasesDylan,
  phrasePourEquipes,
  teamHasTool,
  TEAM_SPECS,
  type IndexExemples,
  type OrchestraTeam,
  type PhraseDylan,
} from '@jarvis/core';

export interface CheminsOutils3d {
  /** Dossier qui contient `jarvis_cao/` (le moteur Python). */
  moteur: string;
  /** `tolerances.json` : les jeux d'emboîtement. */
  tolerances: string;
  /** Dossier des fichiers `.jsonl` du recueil « style Dylan ». */
  phrases: string;
}

/** Installée : à côté de `app.asar` (`extraResources`). En développement : la racine du dépôt. */
export function cheminsOutils3d(app: { isPackaged: boolean; getAppPath: () => string }, resourcesPath: string): CheminsOutils3d {
  if (app.isPackaged) {
    return {
      moteur: join(resourcesPath, 'cao'),
      tolerances: join(resourcesPath, 'config', 'tolerances.json'),
      phrases: join(resourcesPath, 'style-dylan'),
    };
  }
  const depot = join(app.getAppPath(), '..', '..');
  return {
    moteur: join(depot, 'cao'),
    tolerances: join(depot, 'config', 'tolerances.json'),
    phrases: join(depot, 'data', 'style-dylan'),
  };
}

/** Le recueil lu sur le disque. Dossier absent ou illisible : aucune phrase (le mode ne dit rien). */
export function lireRecueil(dossier: string): PhraseDylan[] {
  if (!existsSync(dossier)) return [];
  try {
    return readdirSync(dossier)
      .filter((f) => f.endsWith('.jsonl'))
      .sort()
      .flatMap((f) => lirePhrasesDylan(readFileSync(join(dossier, f), 'utf8')));
  } catch {
    return [];
  }
}

/**
 * Une phrase du recueil est-elle un bon exemple pour cette équipe ? Oui si chaque outil qu'elle
 * appelle est un outil de l'équipe **et existe** (`existe`) : une équipe ne voit jamais un outil
 * qu'elle n'a pas, ni un outil cité dans le recueil mais pas encore créé. Sans outil (`aucun`) :
 * pour l'équipe Conversation, ou quand l'exemple montre une question à poser avant d'agir.
 * Les outils du filet de sécurité (`demander_precision`) sont à toutes les équipes : il suffit
 * qu'ils existent à ce tour.
 */
export function exemplePourEquipe(phrase: PhraseDylan, equipe: OrchestraTeam, existe: (outil: string) => boolean): boolean {
  const appels = phrase.etapes?.length ? phrase.etapes : [phrase];
  if (appels.every((a) => a.outil === 'aucun')) {
    return TEAM_SPECS[equipe].tools.length === 0 || phrase.intention === 'demander_precision';
  }
  return appels.every((a) => a.outil !== 'aucun' && (isSafetyNetTool(a.outil) || teamHasTool(equipe, a.outil)) && existe(a.outil));
}

/**
 * Le mode « exemples » prêt à l'emploi : `(demande, équipe, outils présents) → bloc de consignes`
 * (ou '' s'il n'y a rien d'assez proche). Le recueil n'est lu qu'au premier appel, et traduit
 * vers les outils que voient les équipes (`phrasePourEquipes` : outils regroupés, question posée
 * par `demander_precision`). `outils` : les noms proposés à l'équipe pour ce tour.
 */
export function creerExemplesStyle(dossier: string): (demande: string, equipe: OrchestraTeam, outils: readonly string[]) => string {
  let index: IndexExemples | null = null;
  return (demande, equipe, outils) => {
    index ??= creerIndexExemples(lireRecueil(dossier).map(phrasePourEquipes));
    const presents = new Set(outils);
    return exemplesPourEquipe(index, demande, (p) => exemplePourEquipe(p, equipe, (o) => presents.has(o))).bloc;
  };
}
