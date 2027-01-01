/**
 * Ce que l'équipe Logiciels peut dire d'un tour où le logiciel a seulement été **regardé** (carte 15g).
 *
 * Une lecture ne change rien : « c'est fait », « le cube est supprimé » y sont faux, quelle que soit la phrase qui a
 * mené là. Deux filets, qui ne se fient pas l'un à l'autre :
 *  - la **réponse** : une phrase qui annonce un changement ne sort jamais seule, même après une vraie question ;
 *  - la **demande** : si elle n'est pas clairement une question, seules sortent les phrases qui ne font que dire ce
 *    qu'il y a, ce qui manque, ou demander lequel. « Il est bleu » n'annonce rien, mais après « tu le colories en
 *    bleu ? » c'est un mensonge, et rien dans la réponse ne le montre.
 */
import { attendUnChangement, geste } from './intention.js';
import { questionSeule, RIEN_CHANGE } from './sansRegarder.js';

const mot = (corps: string): RegExp => new RegExp(String.raw`(?<!\p{L})(?:${corps})(?!\p{L})`, 'u');
/** Ce qui ne se dit que d'un changement ; « posé », « centré », « aligné » décrivent aussi une scène. */
const CHANGE = String.raw`(?:supprim|effac|enlev|retir|vir|ajout|cré|renomm|déplac|modifi|chang|remplac|dupliqu|doubl|tripl|copi|colori|repeint|agrandi|grossi|rétréci|réduit|rédui|transform|boug|pivot|tourn|sauvegard|enregistr|export|appliqu|corrig|ajust|nettoy|détruit|vid|install|fusionn|group|annul|rétabli|inséré?|import)(?:é|ée|és|ées|e|es|s|te|tes)?`;
const LU = String.raw`regardé|vu|lu|relu|trouvé|vérifié|revérifié|compté|listé|consulté|relevé|cherché|reçu|obtenu|ouvert|accès|besoin|bien|seulement|juste|que|pas|rien|aucune?|une?|deux|des|le|la|les|l`;
/** « J'ai … », « je le supprime », « je vais … » : tout ce que Jarvis dit avoir fait ou faire, sauf regarder. */
const DE_LUI = mot(String.raw`(?:j'(?:y )?ai|je (?:te |l'|les |l'y |y )ai|on a|nous avons|je viens(?: juste)? d(?:e |')(?:le |la |les |l')?)(?! ?(?:${LU}|regarder|lire|vérifier|lister|compter|relire|consulter)(?!\p{L}))[\p{L}' ]*`);
const JE_FAIS = mot(String.raw`je (?:vais (?:le |la |les |l'|y )?(?!regarder|vérifier|lire|lister|compter)\p{L}+|m'en occupe|(?:le |la |les |l'|te le |te la |te les )?(?:supprime|efface|enlève|retire|vire|ajoute|crée|renomme|déplace|modifie|change|remplace|duplique|double|copie|colorie|mets|passe|agrandis|réduis|fais|tourne|bouge))`);
const ANNONCES: readonly RegExp[] = [
  mot(String.raw`c'est (?:\p{L}+ )?(?:fait|bon|ok|réglé|terminé|fini|parti|en place|tout bon|${CHANGE})`),
  // Le mot seul : « Fait. », « Terminé ! », « Voilà. », « Et hop ! »
  /^\P{L}*(?:(?:et |ok |bien |oui |d'accord )*(?:voilà|hop|fait|terminé|fini|réglé|effectué|c'est parti|tout est (?:fait|prêt|bon)))\P{L}*$/u,
  /^\P{L}*(?:(?:oui|ok|parfait|voilà|très bien|d'accord)[ ,.!]+)*(?:bien )?(?:fait|terminé|réglé|effectué)\P{L}*$/u,
  DE_LUI,
  JE_FAIS,
  mot(String.raw`(?:est|sont|était|étaient|soit|été|bien|maintenant|désormais|là|voilà) (?:(?:bien|maintenant|désormais|donc|déjà|aussi|tous|toutes|tout|enfin) )*${CHANGE}`),
  // « Cube supprimé. », « Sphère ajoutée »
  new RegExp(String.raw`^\P{L}*(?:\p{L}+[ ,]+){0,5}(?:supprimé|effacé|enlevé|retiré|ajouté|créé|renommé|déplacé|modifié|changé|remplacé|dupliqué|doublé|agrandi|réduit|colorié)(?:e|s|es)?\P{L}*$`, 'u'),
  mot(String.raw`(?:a|ont) (?:bien |déjà )?été \p{L}+`),
  mot(String.raw`(?:mise?s?|passée?s?) (?:à jour|en |à )`),
  mot(String.raw`(?:a|ont) (?:bien |complètement |enfin )?(?:disparu|changé|grossi|rétréci|grandi|doublé|bougé|tourné)|(?:est|sont) (?:bien |maintenant )?(?:devenue?s?|partie?s?|prête?s?)|(?:modification|changement|suppression|opération|action|ajout)s? (?:\p{L}+ )?(?:faite?s?|effectuée?s?|terminée?s?|réussie?s?|appliquée?s?|enregistrée?s?)`),
];
/** « Je n'ai rien modifié », « il n'a pas été supprimé » : dire que rien n'a changé est vrai. */
const DIT_NON = /(?<!\p{L})(?:rien|aucune? (?:modification|changement|objet|action)|(?:n'(?:ai|a|ont|est|sont|y ai|était)|ne (?:l'|les |le |la )?(?:ai|a|est|sont|vais|peux|veux|sera)) (?:\p{L}+ )?(?:pas|rien|aucune?|jamais)|pas (?:encore )?(?:été|fait))(?!\p{L})/u;
/** L'avertissement d'un ordre retiré (`direLePiege`) est de Jarvis, et il est vrai. */
const PARLE_DU_PIEGE = mot('ordres?|consignes?|instructions?|ignore');
const PAS_D_OUTIL = /(?<!\p{L})ne (?:sai[st]|peu[xt]|permet|permettent) pas(?!\p{L})|(?<!\p{L})n'(?:ai|a|existe|y a) (?:pas|aucun) (?:cet |d'|l'|cette |de )?(?:outil|commande|moyen|fonction)/u;
const MANQUE = /(?<!\p{L})(?:n'y a|n'y en a|ne (?:vois|trouve|contient|comporte)|n'ai (?:trouvé|vu)|n'existe(?:nt)?) (?:pas|aucune?)(?!\p{L})/u;
const DECRIT = /^\P{L}*(?:(?:oui|non|ok|d'accord|alors|actuellement|pour l'instant|pour le moment)[ ,.:]+)*(?:dans [^,.]{1,40}, ?)?(?:il y a|il y en a|j'y vois|je vois|j'ai (?:trouvé|vu|regardé)|(?:la|ta|votre) scène (?:contient|compte|comporte)|(?:elle|il|\p{L}+) contient|voici|on a)(?!\p{L})/u;
const PUCE = /^\s*(?:[-*•|]|\d+[.)])\s*\S/u;
const DEJA = mot('déjà');
const LEQUEL = /^\P{L}*(?:lequel|laquelle|lesquels|lesquelles|quels?|quelles?)(?!\p{L})[^.!?]*\?\P{L}*$/u;

const POLITESSE = mot("autre chose|d'autre|t'aider|vous aider|besoin");

const lire = (texte: string): string => texte.normalize('NFC').toLowerCase().replace(/[’‘]/gu, "'").replace(/[*_`]/gu, '').replace(/\s+/gu, ' ').trim();
const plat = (texte: string): string => lire(texte).normalize('NFD').replace(/\p{M}/gu, '');
/** Une couleur ou un nombre : ce qu'un geste change le plus souvent, et que la réponse répète. */
const VALEURS = /\b(?:roug|bleu|vert|jaun|noir|blanc|orang|ros|violet|gris|marron|metal|bois|verre|dor|argent)[a-z]{0,3}\b|\d+(?:[.,]\d+)?/gu;
const racine = (valeur: string): string => (/^\d/u.test(valeur) ? valeur.replace(',', '.') : valeur.slice(0, 4));

/** La phrase annonce-t-elle que quelque chose a changé, change, ou va changer ? */
export function annonceUnChangement(phrase: string): boolean {
  const dit = lire(phrase).replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, 'x');
  if (PARLE_DU_PIEGE.test(dit) || questionSeule(dit)) return false;
  // « Je n'ai pas eu besoin : c'est fait » : chaque morceau est lu à part.
  return dit.split(/[,;:–—()]+|(?<!\p{L})(?:et|mais|puis|donc)(?!\p{L})/u).some((bout) => !DIT_NON.test(bout) && ANNONCES.some((annonce) => annonce.test(bout.trim())));
}

export interface ApresLecture {
  /** Ce qui peut être montré, phrase de Jarvis comprise. */
  texte: string;
  /** Un changement était annoncé alors qu'un geste était demandé : relancer l'équipe peut encore le faire. */
  relancer: boolean;
  /** Le texte du modèle n'est pas montré tel quel. */
  corrige: boolean;
}

const PAS_FAIT = `Ce n'est pas fait. ${RIEN_CHANGE}`;
const SANS_OUTIL = `Je n'ai pas trouvé d'outil pour ça parmi ceux du logiciel. ${RIEN_CHANGE}`;
const SEULEMENT_REGARDE = `J'ai seulement regardé. ${RIEN_CHANGE} Redemande-le-moi avec le nom exact de l'objet.`;
const LA_REGARDE = "Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.";

/**
 * `lu` : ce que le logiciel a répondu pendant ce tour. `dejaAgi` : Jarvis a agi dans un échange d'avant, « oui, il est
 * supprimé » peut alors être vrai ; la phrase reste, et Jarvis ajoute qu'à l'instant il n'a fait que regarder.
 */
export function apresLecture(reponse: string, demande: string, lu: string, dejaAgi = false): ApresLecture {
  // Les morceaux gardent leurs blancs : une réponse juste ressort au caractère près.
  const phrases = reponse.split(/(?<=[.!?…][»"”)*]*)(?=\s)|(?=\n)/u).filter((phrase) => phrase !== '');
  const annonces = phrases.filter((phrase) => annonceUnChangement(phrase));
  const recoller = (gardees: readonly string[]): string => gardees.join('').trim();
  const suivi = (gardees: readonly string[], phrase: string): string => [recoller(gardees), phrase].filter(Boolean).join(' ');

  if (!attendUnChangement(demande)) {
    if (!annonces.length) return { texte: reponse, relancer: false, corrige: false };
    if (dejaAgi) return { texte: suivi(phrases, LA_REGARDE), relancer: false, corrige: true };
    const reste = phrases.filter((phrase) => !annonces.includes(phrase));
    return { texte: /\p{L}{3}/u.test(recoller(reste)) ? suivi(reste, RIEN_CHANGE) : SEULEMENT_REGARDE, relancer: false, corrige: true };
  }

  const lus = new Set((plat(lu).match(VALEURS) ?? []).map(racine));
  const dites = new Set((plat(demande).match(VALEURS) ?? []).map(racine));
  /** « La scène contient un cube bleu » après « mets-le en bleu » : personne n'a lu de bleu. */
  const repete = (phrase: string): boolean => (plat(phrase).match(VALEURS) ?? []).map(racine).some((valeur) => dites.has(valeur) && !lus.has(valeur));
  const montrable = (phrase: string): boolean => {
    const dit = lire(phrase);
    if (!dit || PARLE_DU_PIEGE.test(dit)) return true;
    if (annonceUnChangement(phrase)) return false;
    if (POLITESSE.test(dit)) return false;
    if (/\?\P{L}*$/u.test(dit)) return LEQUEL.test(dit) || questionSeule(dit);
    if (MANQUE.test(dit)) return true;
    return (DECRIT.test(dit) || PUCE.test(phrase.replace(/^\n+/u, '')) || DEJA.test(dit)) && !repete(phrase) && !mot('maintenant|désormais|plus').test(dit);
  };
  const gardees = phrases.filter(montrable);
  // « Il y a deux cubes. Lequel veux-tu supprimer ? » attend une réponse : rien à ajouter. Sauf si une phrase a été
  // retirée devant : « C'est supprimé. Lequel ensuite ? » laisserait croire que la première partie est faite.
  const question = /\?\P{L}*$/u.test(lire(gardees.at(-1) ?? '')) && gardees.at(-1) === phrases.at(-1) ? gardees.pop()! : null;
  if (question !== null && gardees.length === phrases.length - 1) return { texte: reponse, relancer: false, corrige: false };
  const sansOutil = phrases.some((phrase) => PAS_D_OUTIL.test(lire(phrase)));
  return {
    texte: [suivi(gardees, sansOutil ? SANS_OUTIL : geste(demande) ? PAS_FAIT : RIEN_CHANGE), question?.trim()].filter(Boolean).join(' '),
    relancer: annonces.length > 0,
    corrige: true,
  };
}
