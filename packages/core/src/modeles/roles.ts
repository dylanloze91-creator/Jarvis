/**
 * Quel modèle sert à quoi. Trois rôles : **la tête** (le travail lourd), **le code** (les missions) et
 * **la discussion** (celui qui parle vite). Le reste de Jarvis demande un rôle, jamais un nom de modèle.
 */
import { MODELE_TETE, TETE_REPOND_A_TOUT, type Cerveau } from './fiches.js';

export const ROLES_MODELE = ['tete', 'discussion', 'code'] as const;
export type RoleModele = (typeof ROLES_MODELE)[number];

/** Le bloc `orchestra` des réglages, réduit à ce qui choisit la tête. Les noms de champs sont ceux déjà enregistrés. */
export interface ReglageTete {
  cerveau?: Cerveau | undefined;
  qwen4Model?: string | undefined;
}
interface ReglageEquipes extends ReglageTete {
  enabled?: boolean | undefined;
  brain?: string | undefined;
  teams?: Partial<Record<string, { model: string; place?: string | undefined }>> | undefined;
}
export interface ReglagesModeles {
  provider?: string | undefined;
  model: string;
  orchestra?: ReglageEquipes | undefined;
  developer?: { codeModel: string; roleModels?: { CODER?: string | undefined } | undefined } | undefined;
}

/** Le modèle choisi pour la tête, sinon celui proposé d'origine. */
export function modeleTete(orchestra: ReglageTete | undefined): string {
  return orchestra?.qwen4Model?.trim() || MODELE_TETE;
}

/** La tête trie et répond pour toutes les équipes (« un seul modèle »). */
export function teteRepondATout(orchestra: { cerveau?: string | undefined } | undefined): boolean {
  return orchestra?.cerveau === TETE_REPOND_A_TOUT;
}

/** Les réglages comme si ce modèle était la tête, à part des autres : pour l'examen seulement, jamais enregistrés. */
export function avecTete<T extends ReglagesModeles>(settings: T, modele: string): T {
  return { ...settings, orchestra: { enabled: true, brain: '', qwen4Model: modele } } as T;
}

/** Le modèle qui tient ce rôle aujourd'hui, d'après les réglages ; vide : aucun n'est choisi. */
export function modeleDe(role: RoleModele, settings: ReglagesModeles): string {
  const { orchestra, developer } = settings;
  if (role === 'code') return developer?.roleModels?.CODER?.trim() || developer?.codeModel.trim() || '';
  if (role === 'tete') return (!teteRepondATout(orchestra) && orchestra?.teams?.tete?.model.trim()) || modeleTete(orchestra);
  if (orchestra?.enabled !== true) return settings.model.trim();
  return teteRepondATout(orchestra) ? modeleTete(orchestra) : orchestra.brain?.trim() || settings.model.trim();
}

/**
 * La tête, quand elle a un modèle à elle. Vide si le même modèle sert aussi à parler ou à une équipe sur la carte : il
 * garde alors le contexte habituel, sinon la discussion entière déborderait de la carte graphique.
 */
export function teteAPart(settings: ReglagesModeles): string {
  const tete = modeleDe('tete', settings);
  const { orchestra } = settings;
  if (teteRepondATout(orchestra)) return tete;
  const ailleurs = [orchestra?.brain, ...Object.entries(orchestra?.teams ?? {}).flatMap(([equipe, une]) => (equipe !== 'tete' && une?.place !== 'processeur' ? [une?.model] : []))];
  return ailleurs.some((modele) => modele?.trim() === tete) ? '' : tete;
}
