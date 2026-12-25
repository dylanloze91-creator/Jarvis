import type { OrchestraTeam } from './orchestraTeams.js';
import { foldRequest, order } from './teamIntents.js';

/**
 * « Je regarde. », « Je cherche. » : une phrase courte quand la réponse va se faire attendre (outils
 * manquants, lot 5a, 25 décembre 2026). Règles seules, d'après l'équipe et la demande. Elle dit ce que
 * Jarvis commence, jamais un résultat : « Je lance ça » n'est pas « c'est lancé ».
 */

/** À la voix, passé ce délai sans un mot, Jarvis dit qu'il s'en occupe. Une réponse plus rapide n'est jamais précédée de rien. */
export const LOOKING_AFTER_MS = 1_200;

const SEARCHES = new RegExp(`${order('cherche\\w*|recherche\\w*|trouve\\w*|retrouve\\w*|compare\\w*|renseigne\\w*')}|^ou (?:est|sont|se trouve)`, 'u');
const LAUNCHES = new RegExp(order('lance\\w*|relance\\w*|mets|met|mettre|remets|joue\\w*|ouvre|ouvrir|demarre\\w*|allume\\w*|genere\\w*|dessine\\w*|refais|cree|creer|prepare\\w*|imprime\\w*'), 'u');
const DOES = new RegExp(
  order('fais|faire|baisse\\w*|monte|monter|augmente\\w*|coupe\\w*|ferme\\w*|arrete\\w*|eteins|eteindre|verrouille\\w*|bloque\\w*|debloque\\w*|ajoute\\w*|enleve\\w*|retire\\w*|supprime\\w*|efface\\w*|range\\w*|deplace\\w*|copie\\w*|renomme\\w*|enregistre\\w*|ecris|ecrire|envoie|envoyer|reponds|note|noter|retiens|retenir|change\\w*|regle\\w*|active\\w*|desactive\\w*|annonce\\w*|compresse\\w*|zippe\\w*|rappelle|previens|tamise\\w*|allume\\w*|rallume\\w*|reprends|reprendre|annule\\w*'),
  'u',
);
const WEATHER = /(?:^| )(?:meteo|temps|temperature|degres|pluie|pleut|pleuvoir|neige|vent)(?![a-z])/u;

/** `null` : l'équipe n'est pas encore choisie, Jarvis ne promet rien. */
export function lookingPhrase(team: OrchestraTeam | null, text: string): string {
  const request = foldRequest(text);
  if (team === 'conversation' || team === 'code' || team === 'tete') return 'Je réfléchis.';
  if (SEARCHES.test(request)) return 'Je cherche.';
  if (team === null) return 'Je regarde.';
  // Une lumière se règle, une impression se lance après avoir regardé l'imprimante et montré la carte.
  if (team === 'maison' || team === 'imprimante') return DOES.test(request) || LAUNCHES.test(request) ? 'Je m’en occupe.' : 'Je regarde.';
  if (LAUNCHES.test(request) || (team === 'images' && !/^(?:tu peux )?(?:me )?(?:re)?montre/u.test(request))) return 'Je lance ça.';
  if (DOES.test(request)) return 'Je m’en occupe.';
  return team === 'web' && !WEATHER.test(request) ? 'Je cherche.' : 'Je regarde.';
}
