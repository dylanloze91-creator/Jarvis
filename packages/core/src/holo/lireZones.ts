/**
 * Holo desk — la seule porte d'entrée des phrases de couleurs (carte 08c).
 *
 * `couleurs.ts` lit les zones et les couleurs. Ici, on décide avant si la phrase parle bien de la pièce : tous
 * ses mots doivent être de ce sujet. « L'intérieur de ma voiture est noir » ou « mets la lumière en rouge »
 * suivent leur chemin. Une demande de couleur dont la zone n'est pas comprise reçoit une question : elle ne
 * part jamais vers les images ni vers un changement de la pièce.
 */
import { plier } from '../atelier/lecture.js';
import { lireCouleurs } from './couleurs.js';
import type { CouleursDites } from './teintes.js';

const COULEUR = '(?:jaune|rouge|bleue?|verte?|orange|violet(?:te)?|rose|blanc(?:he)?|noire?|gris(?:e)?)s?';
const VERBE = '(?:re)?(?:met(?:s|tre|tez)|colori(?:e|er|ez)|colore(?:r|z)?|pein(?:s|dre)|passe(?:r)?|affiche(?:r)?|montre(?:r)?|fais|faire)';
const OTER = '(?:enleve|retire|supprime|efface|vire|ote)(?:r|z)?';
const ZONE = '(?:parois?|murs?|faces?|cotes?|interieur(?:e?s?)|exterieur(?:e?s?)|dedans|dehors|supports?|endroits?|zones?|surplombs?|soutenir|piece|boite|couleurs?)';
const LIEN =
  "(?:le|la|les|l|du|de|des|d|un|une|en|a|au|aux|et|puis|ou|la ou|il|faut|faudra|faudrait|tou(?:t|s|te|tes)|qui|ont|a|aura|auront|besoin|avec|sans|sur|pour|moi|ca|plutot|aussi|maintenant|je|veux|voudrais|que|tu|peux|pourrais|est|ce|s|te|plait|stp|merci|jarvis|ok|alors|finalement|remplace|par|comme|avant|clair|fonce)";
const DU_SUJET = new RegExp(`^(?:(?:${COULEUR}|${VERBE}|${OTER}|${ZONE}|${LIEN})(?: |$))+$`, 'u');
const dit = (motif: string) => new RegExp(`(?:^| )${motif}(?: |$)`, 'u');
const [A_COULEUR, A_VERBE, A_OTER, A_ZONE] = [dit(COULEUR), dit(VERBE), dit(OTER), dit(ZONE)];

export const HOLO_QUELLES_ZONES =
  'Dis-moi la zone et sa couleur : « l’intérieur en jaune », « l’extérieur en rouge », « les supports en bleu ». « Enlève les couleurs » remet comme avant.';

/** `incomplet` : c'est bien une demande de couleur pour la pièce, mais il manque la zone ou la couleur. */
export function lireZonesDites(phrase: string): CouleursDites | 'incomplet' {
  const texte = plier(phrase).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!texte || texte.length > 240 || !DU_SUJET.test(texte)) return null;
  const lu = lireCouleurs(phrase);
  // « Enlève l'extérieur » n'est pas une couleur ; « enlève les couleurs » si.
  if (A_OTER.test(texte)) return lu === 'enlever' ? lu : A_COULEUR.test(texte) ? 'incomplet' : null;
  if (lu) return lu;
  const demande = A_VERBE.test(texte) || / en /u.test(` ${texte} `);
  return demande && (A_COULEUR.test(texte) || dit('couleurs?').test(texte)) && (A_ZONE.test(texte) || /^en /u.test(texte)) ? 'incomplet' : null;
}
