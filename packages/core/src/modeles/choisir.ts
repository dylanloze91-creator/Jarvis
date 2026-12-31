/** Changer le modèle d'un rôle : ce qu'il faut enregistrer, et rien d'autre. Un seul réglage par rôle, rempli partout où il compte. */
import { withCodeModelChoice } from '../developer/codeModelChoice.js';
import type { Settings } from '../settings.js';
import { avecModeleTete, modeleDe, teteRepondATout, type RoleModele } from './roles.js';

/** `null` : ce rôle ne peut pas être choisi avec ces réglages (pas de chef d'orchestre, la tête répond à tout). */
export function choisirModele(settings: Settings, role: RoleModele, modele: string): Partial<Settings> | null {
  const nom = modele.trim();
  if (role === 'code') return { developer: withCodeModelChoice(settings.developer, nom) };
  const { orchestra } = settings;
  if (role === 'tete') {
    if (!orchestra?.enabled) return null;
    const { tete: _choix, ...teams } = orchestra.teams ?? {};
    // Une étiquette mise à la main dans la ligne « Tête » des équipes passerait devant : elle s'efface.
    return { orchestra: avecModeleTete({ ...orchestra, ...(orchestra.teams ? { teams } : {}) }, nom) };
  }
  if (!nom) return null;
  if (!orchestra?.enabled) return { model: nom };
  if (teteRepondATout(orchestra)) return null;
  const avant = modeleDe('discussion', settings);
  // Les équipes qui partageaient l'ancien modèle suivent : sinon il faudrait les changer une par une.
  const teams = Object.fromEntries(Object.entries(orchestra.teams ?? {}).map(([equipe, un]) => [equipe, un && equipe !== 'tete' && un.model.trim() === avant ? { ...un, model: nom } : un]));
  return { orchestra: { ...orchestra, brain: nom, ...(orchestra.teams ? { teams } : {}) }, ...(settings.model.trim() === avant ? { model: nom } : {}) } as Partial<Settings>;
}
