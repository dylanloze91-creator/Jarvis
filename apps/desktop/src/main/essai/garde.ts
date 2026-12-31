import { isAbsolute, relative, resolve } from 'node:path';
import { ToolManager, isReadOnlyTool, type RegisteredTool, type ToolResult } from '@jarvis/core';

/**
 * Ce qu'un Jarvis d'essai a le droit de faire pour de vrai. Il répond avec le vrai modèle et ses vrais
 * outils, mais il partage le PC de l'utilisateur : musique, programmes, volume, lumières, imprimante,
 * robot, blocage de sites, presse-papiers et écran ne sont jamais touchés. L'appel est noté (nom et
 * arguments : c'est ce qui se mesure), puis refusé avec une phrase vraie. Liste fermée : un outil
 * nouveau est arrêté tant que personne ne l'a ajouté ici.
 * `logiciel_` (carte 15g) : un logiciel branché à la main dans les réglages de l'essai, avec sa carte à chaque geste.
 */
const ECRIT_CHEZ_LUI =
  /^(?:taches_|rappels_|carnet_|remember_|memoire_|index_|dossier_indexer$|clear_jarvis_memory$|(?:set|reset|forget|add)_jarvis_personalization|cao_|changer_de_famille$|demander_precision$|proposer_mission$|logiciel_)/;

/** Outils de fichiers : permis dans le dossier d'essai seulement. */
const FICHIERS = /^(?:create_folder|move_file|copy_file|delete_file|fichier_ecrire|fichier_renommer|zip_creer)$/;

/** Lisent sans rien changer, mais chez l'utilisateur : son presse-papiers n'entre pas dans un rapport. */
const PRIVE = /^presse_papiers_lire$/;

export const REFUS_ESSAI = 'Refusé : je suis le Jarvis d’essai, je ne touche pas au vrai PC. Rien n’a été fait.';

function dedans(chemin: string, racine: string): boolean {
  const reste = relative(resolve(racine).toLowerCase(), resolve(chemin).toLowerCase());
  return reste === '' || (!reste.startsWith('..') && !isAbsolute(reste));
}

/** Tous les textes d'un appel, même au fond d'une liste. */
function textes(valeur: unknown): string[] {
  if (typeof valeur === 'string') return [valeur];
  if (valeur && typeof valeur === 'object') return Object.values(valeur).flatMap(textes);
  return [];
}

/** Un chemin complet hors du dossier d'essai, ou un chemin qui remonte. */
function sortDuDossier(args: unknown, racine: string): boolean {
  return textes(args).some((texte) => {
    const chemin = texte.trim();
    if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(chemin) || /^~|%\w+%|\$env:/i.test(chemin)) return true;
    return (isAbsolute(chemin) || /^[a-z]:/i.test(chemin)) && !dedans(chemin, racine);
  });
}

export function permisEnEssai(nom: string, args: unknown, racine: string): boolean {
  if (PRIVE.test(nom)) return false;
  if (isReadOnlyTool(nom) || ECRIT_CHEZ_LUI.test(nom)) return true;
  // Ces trois-là prennent un chemin relatif depuis le dossier du programme : il leur faut un chemin complet.
  if (/^(?:move_file|copy_file|delete_file)$/.test(nom) && textes(args).some((chemin) => !isAbsolute(chemin.trim()))) return false;
  return FICHIERS.test(nom) && !sortDuDossier(args, racine);
}

function refus(): ToolResult {
  return { ok: false, outcome: 'definitive', content: REFUS_ESSAI };
}

export function garderOutil(outil: RegisteredTool, racine: string): RegisteredTool {
  return {
    ...outil,
    // Avant la carte de confirmation : un geste interdit ne la montre même pas.
    precheck: async (args, contexte) => (permisEnEssai(outil.name, args, racine) ? ((await outil.precheck?.(args, contexte)) ?? null) : refus()),
    // Et encore au moment d'agir, si un contrôle a été sauté.
    run: async (args, contexte) => (permisEnEssai(outil.name, args, racine) ? outil.run(args, contexte) : refus()),
  };
}

export function garderOutils(outils: ToolManager, racine: string): ToolManager {
  const branches = new Set(outils.branches().map((outil) => outil.name));
  const gardes = new WeakMap<RegisteredTool, RegisteredTool>();
  const garder = (outil: RegisteredTool): RegisteredTool => {
    const deja = gardes.get(outil) ?? garderOutil(outil, racine);
    gardes.set(outil, deja);
    return deja;
  };
  return new ToolManager()
    .registerAll(outils.list().filter((outil) => !branches.has(outil.name)).map(garder))
    .brancher(() => outils.branches().map(garder));
}
