/**
 * Changer le modèle d'un rôle : la liste exacte de ce qui change, et de quoi revenir. « Revenir » remet les mêmes
 * champs dans l'état d'avant, y compris le modèle d'une équipe ; il ne touche à rien d'autre.
 */
import { withCodeModelChoice } from '../developer/codeModelChoice.js';
import type { Settings } from '../settings.js';
import { MODELE_TETE } from './fiches.js';
import { modeleDe, teteRepondATout, type RoleModele } from './roles.js';

/** Un champ des réglages (`['orchestra', 'brain']`) et sa valeur ; sans `valeur`, il est retiré. */
export interface ChangementReglage {
  chemin: string[];
  valeur?: unknown;
}

type Bloc = Record<string, unknown>;

/** Ce qu'il faut changer pour ce choix. `null` : ce rôle ne se choisit pas avec ces réglages (pas de chef d'orchestre, la tête répond à tout). */
export function choisirModele(settings: Settings, role: RoleModele, modele: string): ChangementReglage[] | null {
  const nom = modele.trim();
  if (role === 'code') {
    const { codeModel, roleModels } = withCodeModelChoice(settings.developer, nom);
    return [{ chemin: ['developer', 'codeModel'], valeur: codeModel }, { chemin: ['developer', 'roleModels', 'CODER'], ...(roleModels?.CODER ? { valeur: roleModels.CODER } : {}) }];
  }
  const { orchestra } = settings;
  if (role === 'tete') {
    if (!orchestra?.enabled) return null;
    // Une étiquette mise à la main dans la ligne « Tête » des équipes passerait devant : elle s'efface.
    const ligne: ChangementReglage[] = orchestra.teams?.tete ? [{ chemin: ['orchestra', 'teams', 'tete'] }] : [];
    return [{ chemin: ['orchestra', 'qwen4Model'], ...(nom && nom !== MODELE_TETE ? { valeur: nom } : {}) }, ...ligne];
  }
  if (!nom) return null;
  if (!orchestra?.enabled) return [{ chemin: ['model'], valeur: nom }];
  if (teteRepondATout(orchestra)) return null;
  const avant = modeleDe('discussion', settings);
  // Les équipes qui partageaient l'ancien modèle suivent : sinon il faudrait les changer une par une.
  const equipes = Object.entries(orchestra.teams ?? {}).flatMap(([equipe, une]) => (une && equipe !== 'tete' && une.model.trim() === avant ? [{ chemin: ['orchestra', 'teams', equipe, 'model'], valeur: nom }] : []));
  return [{ chemin: ['orchestra', 'brain'], valeur: nom }, ...equipes, ...(settings.model.trim() === avant ? [{ chemin: ['model'], valeur: nom }] : [])];
}

/** Les blocs à enregistrer, et les changements qui les défont. Un champ dont le bloc ou l'équipe a disparu est laissé. */
export function appliquerChangements(settings: Settings, changements: readonly ChangementReglage[]): { patch: Partial<Settings>; retour: ChangementReglage[] } {
  const patch: Bloc = {};
  const retour: ChangementReglage[] = [];
  for (const { chemin, valeur } of changements) {
    const [tete, ...suite] = chemin;
    if (!tete) continue;
    const racine: Bloc = tete in patch ? patch : { [tete]: structuredClone((settings as unknown as Bloc)[tete]) };
    let parent: Bloc | undefined = racine;
    chemin.slice(0, -1).forEach((cle, i) => {
      // `teams` ou `roleModels` peut manquer : il ne tient que les choix faits. Une équipe, elle, a aussi sa place.
      if (parent && i === 1 && chemin.length === 3 && valeur !== undefined) parent[cle] ??= {};
      parent = typeof parent?.[cle] === 'object' && parent[cle] !== null ? (parent[cle] as Bloc) : undefined;
    });
    const dernier = suite.at(-1) ?? tete;
    if (!parent) continue;
    retour.unshift({ chemin, ...(parent[dernier] !== undefined ? { valeur: parent[dernier] } : {}) });
    if (valeur === undefined) {
      delete parent[dernier];
      const [bloc, liste] = [racine[tete] as Bloc, suite[0]];
      if (chemin.length === 3 && liste && !Object.keys(parent).length) delete bloc[liste];
    }
    else parent[dernier] = valeur;
    patch[tete] = racine[tete];
  }
  return { patch: patch as Partial<Settings>, retour };
}
