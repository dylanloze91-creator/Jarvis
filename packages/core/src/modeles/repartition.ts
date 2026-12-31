import type { OrchestraConfig } from '../agent/orchestraTeams.js';
import { CODEUR_DE_LA_PETITE_CARTE, MODELE_DISCUSSION_FORT } from './fiches.js';

const parle = { model: MODELE_DISCUSSION_FORT, place: 'carte' } as const;

/**
 * Répartition proposée pour le PC de l'utilisateur (RTX 2060 6 Go, 64 Go de RAM), d'après
 * les modèles qu'il a installés. Le cerveau reste sur la carte, et les équipes qui le partagent
 * aussi ; seul le Codeur tourne sur le processeur, pour ne jamais le décharger. Tout se change dans Réglages → Modèle IA.
 *
 * 21 décembre 2026 (décision de l'utilisateur, banc du cerveau) : Musique, Concentration et Mémoire passent sur le même
 * modèle, sur la carte. Sur le processeur, « mets un peu de jazz » attendait jusqu'à 75 s ; sur la carte, 2 s au pire.
 */
export const REPARTITION_PROPOSEE: OrchestraConfig = {
  brain: MODELE_DISCUSSION_FORT,
  teams: { conversation: parle, pc: parle, fichiers: parle, web: parle, google: parle, musique: parle, concentration: parle, memoire: parle, code: { model: CODEUR_DE_LA_PETITE_CARTE, place: 'processeur' } },
};
