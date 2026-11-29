/**
 * Ce qu'une réponse de « l'assistant qui sait » porte dans la discussion, pour l'interface : les
 * boutons « Ça a marché » et « C'était faux », et ce qui ne doit jamais partir à l'entraînement.
 * Fichier sans dépendance : `types.ts` le lit.
 */
export interface SavoirMessage {
  /** L'entrée du carnet de cette réponse : les boutons s'y rattachent. */
  entreeId?: string;
  confiance?: 'sur' | 'probable' | 'pas-sur';
  /** Réponse redonnée depuis le carnet, sans recherche. */
  carnet?: boolean;
  /** Réponse écrite par Claude : jamais dans un jeu d'entraînement. */
  ia?: boolean;
  /** Calcul exact, sans modèle. */
  calcul?: boolean;
  /** Retour déjà donné par l'utilisateur. */
  retour?: 'marche' | 'faux';
}
