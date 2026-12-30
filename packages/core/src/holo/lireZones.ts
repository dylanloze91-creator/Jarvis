/**
 * Holo desk — la seule porte d'entrée des phrases de couleurs (carte 08c).
 *
 * Trois étapes, sans modèle :
 *  1. la phrase entière doit parler de ce sujet, sinon elle suit son chemin (« l'intérieur de ma voiture est
 *     noir », « mets la lumière en rouge », « fais une boîte rouge ») ;
 *  2. chaque zone dite reçoit sa couleur : « les murs extérieurs », « les endroits où il faut un support »
 *     deviennent « l'extérieur », « les supports », une zone et une couleur à la fois ;
 *  3. `couleurs.ts` lit cette phrase simple. S'il manque une zone ou une couleur, Jarvis demande : jamais une
 *     partie de la demande présentée comme toute la demande.
 */
import { plier } from '../atelier/lecture.js';
import { lireCouleurs } from './couleurs.js';
import type { CouleursDites } from './teintes.js';

const COULEUR = '(?:jaune|rouge|bleue?|verte?|orange|violet(?:te)?|rose|blanc(?:he)?|noire?|gris(?:e)?)s?';
/** Des couleurs que le Holo desk n'a pas : il le dit, la phrase ne part pas ailleurs. */
const AUTRE_COULEUR = '(?:marron|turquoise|beige|cyan|doree?|argentee?|mauve|bordeaux|magenta)s?';
const VERBE = '(?:re)?(?:met(?:s|tre|tez)|colori(?:e|er|ez)|colore(?:r|z)?|pein(?:s|dre)|passe(?:r)?|affiche(?:r)?|montre(?:r)?|voir|fais|faire)';
const OTER = '(?:enleve|retire|supprime|efface|vire|ote)(?:r|z)?';
const INTERIEUR = '(?:interieur(?:e?s?)|dedans)';
const EXTERIEUR = '(?:exterieur(?:e?s?)|dehors)';
const SUPPORT = '(?:supports?|surplombs?|soutenir)';
const AUTOUR = '(?:parois?|murs?|faces?|cotes?|endroits?|zones?|piece|boite|couleurs?)';
const LIEN =
  '(?:le|la|les|l|du|de|des|d|un|une|en|a|au|aux|et|puis|ou|il|faut|faudra|faudrait|tou(?:t|s|te|tes)|qui|ont|aura|auront|besoin|avec|sans|sur|pour|moi|me|ca|plutot|aussi|maintenant|je|veux|voudrais|que|tu|peux|pourrais|est ce|s|te|plait|stp|merci|jarvis|ok|alors|finalement|par|comme|avant|clair|fonce)';
const DU_SUJET = new RegExp(`^(?:(?:${[COULEUR, AUTRE_COULEUR, VERBE, OTER, INTERIEUR, EXTERIEUR, SUPPORT, AUTOUR, LIEN].join('|')})(?: |$))+$`, 'u');
/** « Fais une boîte rouge », « mets un support à l'extérieur » : un objet à fabriquer, pour l'atelier. */
const FABRIQUER = /(?:^| )(?:fais|faire)(?: moi)? (?:.* )?une?(?: |$)|(?:^| )(?:mets|mettre)(?: moi)? (?:un|des) supports?(?: |$)/u;

const dit = (motif: string) => new RegExp(`(?:^| )(?:${motif})(?= |$)`, 'u');
const A_VERBE = dit(VERBE);
const A_OTER = dit(OTER);
const A_COULEUR = dit(`${COULEUR}|${AUTRE_COULEUR}`);
const A_ZONE = dit([INTERIEUR, EXTERIEUR, SUPPORT, AUTOUR].join('|'));
const LE_MOT_COULEUR = dit('couleurs?');
const OU_SOUTENIR = new RegExp(`(?:^| )(?:montre|montrer|affiche|afficher|voir)(?: moi)? (?:.* )?${SUPPORT}(?: |$)`, 'u');
const MORCEAUX = new RegExp(`(?:^| )(?:(${INTERIEUR})|(${EXTERIEUR})|(${SUPPORT})|(${COULEUR})|(${AUTRE_COULEUR}))(?= |$)`, 'gu');

export const HOLO_QUELLES_ZONES =
  'Dis-moi chaque zone et sa couleur : « l’intérieur en jaune, l’extérieur en rouge, les supports en bleu ». J’ai le jaune, le rouge, le bleu, le vert, l’orange, le violet, le rose, le blanc, le noir et le gris. « Enlève les couleurs » remet comme avant.';

/** « l'interieur en jaune et les supports en bleu » : une couleur par zone, ou `null` si l'une des deux manque. */
function phraseSimple(texte: string): { phrase: string; zones: number } | null {
  const suite = [...texte.matchAll(MORCEAUX)].map((m) => (m[1] ? 'l\'interieur' : m[2] ? 'l\'exterieur' : m[3] ? 'les supports' : m[4] ? { couleur: m[4] } : null));
  if (suite.length === 0 || suite.includes(null)) return null;
  // « En bleu les supports » : la couleur vient avant ses zones. À l'envers, c'est la même liste.
  const couleurDAbord = typeof suite[0] === 'object';
  if (couleurDAbord) suite.reverse();
  const paires = new Map<string, string>();
  let attente: string[] = [];
  for (const morceau of suite) {
    if (typeof morceau === 'string') attente.push(morceau);
    else if (attente.length === 0) return null;
    else {
      // À l'envers, la première couleur rencontrée est la dernière dite : c'est elle qui reste.
      for (const zone of attente) if (!couleurDAbord || !paires.has(zone)) paires.set(zone, morceau!.couleur);
      attente = [];
    }
  }
  if (attente.length > 0) return null;
  const liste = [...paires];
  if (couleurDAbord) liste.reverse();
  return { phrase: `mets ${liste.map(([zone, couleur]) => `${zone} en ${couleur}`).join(' et ')}`, zones: liste.length };
}

/** `incomplet` : c'est bien une demande de couleur pour la pièce, mais il manque une zone ou une couleur. */
export function lireZonesDites(phrase: string): CouleursDites | 'incomplet' {
  const texte = plier(phrase).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!texte || texte.length > 240 || !DU_SUJET.test(texte) || FABRIQUER.test(texte)) return null;
  const couleur = A_COULEUR.test(texte);
  const zoneOuCouleur = couleur || dit([INTERIEUR, EXTERIEUR, SUPPORT].join('|')).test(texte);
  if (A_OTER.test(texte)) {
    if (LE_MOT_COULEUR.test(texte) && !zoneOuCouleur) return 'enlever';
    // « Enlève l'extérieur » ne parle pas de couleur ; « enlève le jaune », « la couleur de l'intérieur » si.
    return couleur || LE_MOT_COULEUR.test(texte) ? 'incomplet' : null;
  }
  if (!zoneOuCouleur && lireCouleurs(phrase) === 'enlever') return 'enlever';
  const simple = phraseSimple(texte);
  if (simple) {
    const lu = lireCouleurs(simple.phrase);
    return Array.isArray(lu) && lu.length === simple.zones ? lu : 'incomplet';
  }
  if (!couleur && OU_SOUTENIR.test(texte)) return 'incomplet';
  const demande = A_VERBE.test(texte) || / en /u.test(` ${texte} `);
  return demande && (couleur || LE_MOT_COULEUR.test(texte)) && (A_ZONE.test(texte) || /^en /u.test(texte)) ? 'incomplet' : null;
}
