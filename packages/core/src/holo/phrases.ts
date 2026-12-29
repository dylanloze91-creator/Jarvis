/**
 * Holo desk — les phrases dites à Jarvis, lues par règles (aucun modèle) :
 * « ouvre le Holo desk », « ferme le Holo desk », « annule », « remets la pièce en place ».
 *
 * La phrase entière doit être l'ordre. « annule » et « remets… » ne comptent que si le Holo desk
 * est ouvert : c'est l'appelant qui le vérifie. Aucune phrase d'ici ne lance une impression.
 */
import { plier } from '../atelier/lecture.js';
import type { Settings } from '../settings.js';

export type OrdreHolo = 'ouvrir' | 'fermer' | 'annuler' | 'remettre';

/** « holo desk » et ce que la dictée en fait : « holodesk », « olo desk », « hollow desk », « au lot desque »… */
const NOM = '(?:h?ol+o+w?|au lot?|allo|halo) ?d(?:e|i)s(?:k|que|c)';
const TETE = '(?:(?:dis |ok |hey |eh )?jarvis )?(?:s il te plait )?(?:tu peux |peux tu |est ce que tu peux )?';
const FIN = '(?: s il te plait| jarvis| merci)*';

const OUVRIR = new RegExp(`^${TETE}(?:ouvre|ouvrir|lance|lancer|affiche|afficher|montre|demarre|demarrer|mets)(?: moi)? (?:le |l |mon )?${NOM}${FIN}$`);
const FERMER = new RegExp(`^${TETE}(?:ferme|fermer|quitte|quitter|coupe|couper|arrete|arreter|eteins|eteindre)(?: moi)? (?:le |l |mon )?${NOM}${FIN}$`);
const ANNULER = new RegExp(`^${TETE}(?:annule|annuler|annule ca|annule le dernier changement|reviens en arriere|version d avant|la version d avant|remets la version d avant)${FIN}$`);
const REMETTRE = new RegExp(`^${TETE}(?:remets|remettre|replace|replacer) (?:la piece|la) (?:en place|a sa place|au milieu|au centre)${FIN}$`);

/** « Oui, supprime » répond peut-être à une autre question : ne compte que si une partie est allumée. */
const DEBUT_DEGAGER = '(?:(?:ok|allez|vas y|alors) )*((?:(?:oui|bon|et|ok) )+)?';

/** « dégage ça », « supprime », « enlève cette partie », « vire ce trou » : ce qui est montré du doigt, jamais « enlève le rebord » (l'atelier le lit). */
const DEGAGER = new RegExp(
  `^${DEBUT_DEGAGER}${TETE}(?:degage|degager|(efface|effacer)|supprime|supprimer|enleve|enlever|retire|retirer|vire|virer|ote|oter)(?: moi)?` +
    '(?: (?:ca(?: la)?|cela|(l|le|la|les)|cel(?:le|ui) (?:la|ci)|(?:cette|la) (?:partie|zone)(?: la)?|ce (?:morceau|bout|truc|machin|coin)(?: la)?|(?:ce|cet|cette|ces) (trou|ouverture|fenetre|encoche|rebord|nervure|plot|bossage|ecran|carte)s?(?: la)?))?' +
    `(?: de la piece| que je (?:te )?montre)?${FIN}$`,
);

/**
 * `null` : la phrase ne parle pas de ce qui est montré. `mot` : ce qu'elle nomme (« ce trou »), pour ne pas enlever autre chose.
 * `siAllume` : « enlève-le », « efface ça » parlent aussi d'autre chose ; ils ne comptent que si une partie est allumée.
 */
export function lireDegager(texte: string): { mot: string | null; siAllume: boolean } | null {
  const lu = DEGAGER.exec(nettoyer(texte));
  return lu ? { mot: lu[4] ?? null, siAllume: Boolean(lu[1] ?? lu[2] ?? lu[3]) } : null;
}

/** « Enlève le trou », sans dire lequel : s'il y en a plusieurs et que rien n'est allumé, il faut demander. */
const NOMMEE = new RegExp(`^${TETE}(?:enleve|enlever|retire|retirer|supprime|supprimer)(?: moi)? (?:le |la |l )(trou|ouverture|fenetre|encoche|rebord|nervure|plot|bossage|ecran|carte)${FIN}$`);
export const lirePartieNommee = (texte: string): string | null => NOMMEE.exec(nettoyer(texte))?.[1] ?? null;

const nettoyer = (texte: string): string => plier(texte).replace(/[.,-]/g, ' ').replace(/\s+/g, ' ').trim();

export function lireOrdreHolo(texte: string): OrdreHolo | null {
  const t = nettoyer(texte);
  if (!t || t.length > 80) return null;
  if (OUVRIR.test(t)) return 'ouvrir';
  if (FERMER.test(t)) return 'fermer';
  if (ANNULER.test(t)) return 'annuler';
  if (REMETTRE.test(t)) return 'remettre';
  return null;
}

/** `existe` : un Jarvis avec sa fenêtre (pas l'essai sans fenêtre). Coupé tant qu'il n'est pas activé. */
export function holoActif(settings: Pick<Settings, 'holo'>, existe: boolean): boolean {
  return existe && settings.holo?.enabled === true;
}

export const HOLO_COUPE = 'Le Holo desk est coupé. Active-le dans Réglages → Ce que Jarvis sait faire → Holo desk.';
export const HOLO_OUVERT = 'Holo desk ouvert. Pince la pièce pour l’attraper.';
export const HOLO_FERME = 'Holo desk fermé, la caméra est coupée.';
export const HOLO_PAS_OUVERT = 'Le Holo desk n’est pas ouvert.';
export const HOLO_ENCEINTE = 'Le Holo desk s’ouvre sur le PC : demande-le-moi depuis la fenêtre de Jarvis.';
