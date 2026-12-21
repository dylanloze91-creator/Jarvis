/**
 * Choix du cerveau du chef d'orchestre (branche `qwen4-cerveau`). Pur : pas de réseau, pas de disque.
 *
 * `orchestra.cerveau` absent ou `'actuel'` : les réglages d'avant, à l'identique (le 7B et ses équipes).
 * `'qwen4'` : un seul modèle, Qwen 4 35B-A3B, fait le tri **et** répond pour toutes les équipes.
 * Un seul modèle gardé en mémoire : plus de chargement d'un petit modèle sur le processeur entre
 * deux demandes, et le trieur (s'il est réglé) n'est pas utilisé, Qwen 4 trie mieux que lui.
 * Le bloc `teams` et `router` restent dans `settings.json` : revenir à `'actuel'` les retrouve.
 */
import type { ModelPlace, OrchestraTeam, TeamAssignment } from './orchestraTeams.js';

export const BRAIN_CHOICES = ['actuel', 'qwen4'] as const;
export type BrainChoice = (typeof BRAIN_CHOICES)[number];

/** Étiquette Ollama de Qwen 4 35B-A3B (Q4_K_M, bibliothèque Ollama). */
export const QWEN4_DEFAULT_MODEL = 'qwen4:35b-a3b';

export interface BrainChoiceOrchestra {
  enabled: boolean;
  brain: string;
  teams?: Partial<Record<OrchestraTeam, TeamAssignment>> | undefined;
  router?: { model: string; place: ModelPlace } | undefined;
  cerveau?: BrainChoice | undefined;
  /** Autre étiquette pour Qwen 4 (un autre réglage de compression). Vide : `QWEN4_DEFAULT_MODEL`. */
  qwen4Model?: string | undefined;
}

/** Modèle Qwen 4 utilisé quand il est choisi. */
export function qwen4ModelOf(orchestra: { qwen4Model?: string | undefined } | undefined): string {
  return orchestra?.qwen4Model?.trim() || QWEN4_DEFAULT_MODEL;
}

/**
 * Réglages du chef d'orchestre tels qu'ils s'appliquent : inchangés sauf si Qwen 4 est choisi,
 * auquel cas le cerveau est Qwen 4, aucune équipe n'a de modèle à part (toutes = le cerveau, sur la
 * carte) et le trieur n'est pas consulté. Renvoie le même objet quand rien ne change.
 */
export function applyBrainChoice<T extends BrainChoiceOrchestra>(orchestra: T): T;
export function applyBrainChoice<T extends BrainChoiceOrchestra>(orchestra: T | undefined): T | undefined;
export function applyBrainChoice<T extends BrainChoiceOrchestra>(orchestra: T | undefined): T | undefined {
  if (!orchestra || orchestra.cerveau !== 'qwen4') return orchestra;
  const { router: _router, teams: _teams, ...rest } = orchestra;
  return { ...rest, brain: qwen4ModelOf(orchestra), teams: {} } as unknown as T;
}

/** Vrai si le cerveau choisi est Qwen 4 (orchestre allumé). */
export function usesQwen4(orchestra: BrainChoiceOrchestra | undefined): boolean {
  return orchestra?.enabled === true && orchestra.cerveau === 'qwen4';
}

/* ------------------------------------------------------------------ */
/* La « tête » : Qwen 4 pour le travail lourd (21 décembre 2026)       */
/* ------------------------------------------------------------------ */

/** Équipe du travail lourd (`TEAM_SPECS.tete`). */
export const TETE_TEAM = 'tete' as const;

/** Phrase dite avant que la tête réponde (son premier chargement prend une à deux minutes). */
export const TETE_HANDOFF_NOTICE =
  'Je passe la main à Qwen 4, ma tête pour le travail lourd : sa réponse peut prendre une à deux minutes.';

export interface TeteOrchestra extends BrainChoiceOrchestra {
  /** `false` : jamais de tête, le 7B garde tout. Absent : la tête est proposée si son modèle est installé. */
  tete?: boolean | undefined;
}

/** Vrai sauf si l'utilisateur a coupé la tête (`orchestra.tete: false`). */
export function teteOn(orchestra: TeteOrchestra | undefined): boolean {
  return orchestra?.enabled === true && orchestra.tete !== false;
}

/**
 * Modèle de la tête : celui choisi pour l'équipe `tete` dans les réglages, sinon Qwen 4
 * (`qwen4Model`, sinon `QWEN4_DEFAULT_MODEL`), toujours sur la carte.
 */
export function teteAssignment(orchestra: TeteOrchestra | undefined): TeamAssignment {
  const chosen = orchestra?.teams?.tete;
  if (chosen?.model.trim()) return { model: chosen.model.trim(), place: chosen.place };
  return { model: qwen4ModelOf(orchestra), place: 'carte' };
}

/**
 * Vrai si la tête doit annoncer qu'elle prend la main : son modèle n'est pas déjà le cerveau
 * (avec `cerveau: 'qwen4'`, Qwen 4 répond déjà à tout, il n'y a rien à annoncer).
 */
export function teteIsHandoff(brain: string, tete: TeamAssignment): boolean {
  return tete.model.trim() !== brain.trim();
}
