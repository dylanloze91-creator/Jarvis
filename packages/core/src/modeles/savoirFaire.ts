/**
 * Ce qu'un modèle sait faire : outils, images, réflexion, taille de contexte. Sa fiche d'abord (`fiches.ts`), sinon ce
 * qu'Ollama en a dit la dernière fois que Jarvis a lu la liste des modèles installés. Rien de connu : les réglages d'avant.
 */
import type { OllamaModelInfo } from '../providers/ollamaStatus.js';
import { ficheDe } from './fiches.js';

export interface SavoirFaire {
  /** `null` : Ollama ne l'a pas dit. */
  outils: boolean | null;
  images: boolean | null;
  reflexion: boolean;
  /** Jetons qu'il peut lire d'un coup ; `null` : inconnu. */
  contexte: number | null;
}

type Vu = Pick<OllamaModelInfo, 'name' | 'supportsTools' | 'contextLength'> & { capabilities?: readonly string[] | undefined };
const vus = new Map<string, Vu>();
const cle = (modele: string): string => {
  const nom = modele.trim().toLowerCase();
  return nom.includes(':') ? nom : `${nom}:latest`;
};

/** À chaque lecture de la liste d'Ollama : ce que chaque modèle installé sait faire. */
export function noterModeles(modeles: readonly Vu[]): void {
  for (const modele of modeles) vus.set(cle(modele.name), modele);
}

export function oublierModeles(): void {
  vus.clear();
}

export function savoirFaire(modele: string): SavoirFaire {
  const fiche = ficheDe(modele);
  const vu = vus.get(cle(modele));
  const dit = vu?.capabilities;
  return {
    outils: dit ? dit.includes('tools') : null,
    images: dit ? dit.includes('vision') : null,
    reflexion: fiche?.reflexion ?? dit?.includes('thinking') ?? false,
    contexte: vu?.contextLength ?? fiche?.contexteMesure ?? null,
  };
}

/** Sa réflexion est coupée quand l'utilisateur attend la réponse. Un modèle sans réflexion ne reçoit pas ce réglage : Ollama le refuserait. */
export const saitReflechir = (modele: string): boolean => savoirFaire(modele).reflexion;

export const STRATA_SERT = (modele: string): boolean => ficheDe(modele)?.strata === true;

/** Contexte prudent d'une tête qui n'a pas été mesurée sur ce genre de PC. */
const CONTEXTE_PRUDENT = 65_536;

/** Le plus grand contexte à demander à un modèle choisi comme tête, sur un PC qui a la mémoire ; `null` : on ne sait pas. */
export function grandContexteDe(modele: string): number | null {
  const mesure = ficheDe(modele)?.contexteMesure;
  if (mesure) return mesure;
  const contexte = savoirFaire(modele).contexte;
  return contexte ? Math.min(contexte, CONTEXTE_PRUDENT) : null;
}
