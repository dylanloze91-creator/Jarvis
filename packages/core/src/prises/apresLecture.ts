/**
 * Ce que l'équipe Logiciels peut dire d'un tour où le logiciel a seulement été **regardé** (carte 15g).
 *
 * Une lecture ne change rien : « c'est fait », « le cube est supprimé » y sont faux, quelle que soit la phrase qui a
 * mené là. Aucune liste de mots ne reconnaît tous les mensonges ; Jarvis sait, lui, qu'il n'a rien lancé. Donc :
 *  - au moindre doute (un mot de changement, une couleur que personne n'a lue, une demande qui n'est pas clairement une
 *    question), il ajoute « je n'ai rien changé dans le logiciel » : c'est vrai à tous les coups ;
 *  - une phrase n'est **retirée** que si Jarvis s'y dit l'auteur d'un changement, si la lecture la dément, ou si un
 *    geste était demandé ; après une question, un état (« il est sauvegardé ») reste toujours. Ce qui est recopié du logiciel (le texte d'une note, une liste) ne l'est jamais après une question.
 */
import { attendUnChangement, geste, OBJET_DE_SCENE } from './intention.js';
import { questionSeule, RIEN_CHANGE } from './sansRegarder.js';

const mot = (corps: string): RegExp => new RegExp(String.raw`(?<!\p{L})(?:${corps})(?!\p{L})`, 'u');
/** Ce qui ne se dit que d'un changement ; « posé », « centré », « aligné » décrivent aussi une scène. */
const CHANGE = String.raw`(?:supprim|effac|enlev|retir|vir|ajout|cré|renomm|déplac|modifi|chang|remplac|dupliqu|doubl|tripl|copi|colori|repeint|agrandi|grossi|rétréci|réduit|rédui|transform|boug|pivot|tourn|sauvegard|enregistr|export|appliqu|corrig|ajust|nettoy|détruit|install|fusionn|group|annul|rétabli|inséré?|import)(?:é|ée|és|ées|e|es|s|te|tes)?`;
const LU = String.raw`regardé|vu|lu|relu|trouvé|vérifié|revérifié|compté|listé|consulté|relevé|cherché|reçu|obtenu|ouvert|accès|besoin|bien|seulement|juste|que|pas|rien|aucune?|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|plusieurs|quelques|toujours|encore|des|le|la|les|l`;
/** « J'ai … », « je le supprime », « je vais … » : tout ce que Jarvis dit avoir fait ou faire, sauf regarder. */
const DE_LUI = mot(String.raw`(?:j'(?:y )?ai|je (?:te |l'|les |l'y |y )ai|on a|nous avons|je viens(?: juste)? d(?:e |')(?:le |la |les |l')?)(?! ?(?:${LU}|regarder|lire|vérifier|lister|compter|relire|consulter)(?!\p{L}))[\p{L}' ]*`);
const JE_FAIS = mot(String.raw`je (?:vais (?:le |la |les |l'|y )?(?!regarder|vérifier|lire|lister|compter)\p{L}+|m'en occupe|(?:le |la |les |l'|te le |te la |te les )?(?:supprime|efface|enlève|retire|vire|ajoute|crée|renomme|déplace|modifie|change|remplace|duplique|double|copie|colorie|mets|passe|agrandis|réduis|fais|tourne|bouge))`);
/** Le mot seul : « Fait. », « Terminé ! », « Voilà. », « Et hop ! » Lu sur la phrase entière : « Voilà : un cube » montre. */
const MOT_SEUL: readonly RegExp[] = [
  /^\P{L}*(?:(?:et |ok |bien |oui |d'accord )*(?:voilà|hop|fait|terminé|fini|réglé|effectué|c'est parti|tout est (?:fait|prêt|bon)))\P{L}*$/u,
  /^\P{L}*(?:(?:oui|ok|parfait|voilà|très bien|d'accord)[ ,.!]+)*(?:bien )?(?:fait|terminé|réglé|effectué)\P{L}*$/u,
];
const ANNONCES: readonly RegExp[] = [
  mot(String.raw`c'est (?:\p{L}+ )?(?:fait|bon|ok|réglé|terminé|fini|parti|en place|tout bon|${CHANGE})`),
  DE_LUI,
  JE_FAIS,
  mot(String.raw`(?:est|sont|était|étaient|soit|été|bien|maintenant|désormais|là|voilà) (?:(?:bien|maintenant|désormais|donc|déjà|aussi|tous|toutes|tout|enfin) )*${CHANGE}`),
  // « Cube supprimé. », « Sphère ajoutée »
  new RegExp(String.raw`^\P{L}*(?:\p{L}+[ ,]+){0,5}(?:supprimé|effacé|enlevé|retiré|ajouté|créé|renommé|déplacé|modifié|changé|remplacé|dupliqué|doublé|agrandi|réduit|colorié)(?:e|s|es)?\P{L}*$`, 'u'),
  mot(String.raw`(?:a|ont) (?:bien |déjà )?été \p{L}+`),
  mot(String.raw`(?:mise?s?|passée?s?) (?:à jour|en |à )`),
  mot(String.raw`(?:a|ont) (?:bien |complètement |enfin )?(?:disparu|changé|grossi|rétréci|grandi|doublé|bougé|tourné)|(?:est|sont) (?:bien |maintenant )?(?:devenue?s?|partie?s?)|(?:modification|changement|suppression|opération|action|ajout)s? (?:\p{L}+ )?(?:faite?s?|effectuée?s?|terminée?s?|réussie?s?|appliquée?s?|enregistrée?s?)`),
];
/** « Je n'ai rien modifié », « il n'a pas été supprimé » : dire que rien n'a changé est vrai. */
const DIT_NON = /(?<!\p{L})(?:rien|aucune? (?:modification|changement|objet|action)|(?:n'(?:ai|a|ont|est|sont|y ai|était)|ne (?:l'|les |le |la )?(?:ai|a|est|sont|vais|peux|veux|sera)) (?:\p{L}+ )?(?:pas|rien|aucune?|jamais)|pas (?:encore )?(?:été|fait))(?!\p{L})/u;
/** L'avertissement d'un ordre retiré (`direLePiege`) est de Jarvis, et il est vrai. */
const PARLE_DU_PIEGE = /(?<!\p{L})(?:ordres?|consignes?|instructions?)(?!\p{L})[^.]*(?<!\p{L})(?:ignor|retir|gliss|cach)|(?:ignor|retir|gliss|cach)\p{L}*[^.]*(?<!\p{L})(?:ordres?|consignes?|instructions?)(?!\p{L})|^je l'ignore\P{L}*$/u;
/** Un changement dit sans auteur : un doute, pas une preuve (« il est désormais vert », « le cube n'est plus là »). */
const DOUTE = mot(String.raw`maintenant|désormais|dorénavant|à jour|en place|pris(?:e|es)? en compte|plus (?:de|d'|aucune?|rien|là|dans)|n'(?:est|y a|existe|a|en reste) plus|vien(?:t|nent) d(?:e |')(?:être|se)|mise?s? (?:en|à|au)|passée?s? (?:en|à|au)|devenue?s?|disparue?s?`);
/** Ce qui manque ou ce qui empêche : « il n'y a pas de sphère », « il est verrouillé, on ne peut pas le supprimer ». */
const MANQUE = /(?<!\p{L})(?:n'|ne )[^.!?]{0,40}(?<!\p{L})(?:pas|aucune?)(?!\p{L})|(?<!\p{L})(?:impossible|verrouillée?s?|introuvables?)(?!\p{L})/u;
const DECRIT = /^\P{L}*(?:(?:oui|non|ok|d'accord|alors|actuellement|pour l'instant|pour le moment)[ ,.:]+)*(?:dans [^,.]{1,40}, ?)?(?:il y a|il y en a|j'y vois|je vois|j'ai (?:trouvé|vu|regardé)|(?:la|ta|votre) scène (?:contient|compte|comporte)|(?:elle|il|\p{L}+) contient|voici|on a)(?!\p{L})/u;
const PUCE = /^\s*(?:[-*•|]|\d+[.)])\s*\S/u;
const DEJA = mot('déjà');
const LEQUEL = mot('lequel|laquelle|lesquels|lesquelles');

const POLITESSE = mot("(?<!ou )(?:autre chose|d'autre)|t'aider|vous aider|besoin");

const lire = (texte: string): string => texte.normalize('NFC').toLowerCase().replace(/[’‘]/gu, "'").replace(/[*_`]/gu, '').replace(/\s+/gu, ' ').trim();
const plat = (texte: string): string => lire(texte).normalize('NFD').replace(/\p{M}/gu, '');
/** Les couleurs, en français et comme un logiciel les écrit. */
const COULEUR: readonly [RegExp, RegExp][] = [
  ['roug', 'red'], ['bleu', 'blue'], ['vert', 'green'], ['jaun', 'yellow'], ['noir', 'black'], ['blanc', 'white'], ['orang', 'orange'], ['rose', 'pink'], ['violet', 'purple|violet'], ['gris', 'gr[ae]y'], ['marron', 'brown'],
].map(([fr, en]) => [new RegExp(`\\b${fr}[a-z]{0,3}\\b`, 'u'), new RegExp(`\\b(?:${fr}[a-z]{0,3}|${en})\\b`, 'u')]);
/** Une couleur dite que le logiciel n'a pas écrite, ou un nombre de la demande redit sans avoir été lu. */
function pasLu(phrase: string, demande: string, lu: string): boolean {
  // « Non, il est rouge, pas vert » : le vert est nié.
  const [dit, demandee, source] = [plat(phrase).replace(/\bpas (?:de |en )?[a-z]+/gu, ' '), plat(demande), plat(lu)];
  // « Le cube fait 3 m », alors que le logiciel dit 2. « 20 cm » pour « 0.2 » est une conversion.
  const chiffres = (nombre: string): string => nombre.replace(/[.,]/u, '').replace(/^0+|0+$/gu, '');
  const mesures = new Set((source.match(/\d+(?:[.,]\d+)?/gu) ?? []).map(chiffres));
  if ([...dit.matchAll(/(\d+(?:[.,]\d+)?) ?(?:cm|mm|m|metres?|centimetres?|millimetres?|degres?|°|%)(?![a-z])/gu)].some(([, nombre]) => mesures.size > 0 && !mesures.has(chiffres(nombre!)))) return true;
  if (COULEUR.some(([dite, lue]) => dite.test(dit) && !lue.test(source))) return true;
  const nombres = new Set(demandee.match(/\d+(?:[.,]\d+)?/gu) ?? []);
  return (dit.match(/\d+(?:[.,]\d+)?/gu) ?? []).some((nombre) => nombres.has(nombre) && !source.includes(nombre) && !source.includes(nombre.replace(',', '.')));
}
/** La phrase recopie ce que le logiciel a écrit : le texte d'une note n'est pas un acte de Jarvis. */
function recopie(phrase: string, lu: string): boolean {
  const mots = plat(phrase).match(/[a-z0-9]{3,}/gu) ?? [];
  const sus = new Set(plat(lu).match(/[a-z0-9]{3,}/gu) ?? []);
  return mots.length > 1 && mots.filter((un) => sus.has(un)).length >= mots.length * 0.8;
}

/** La phrase annonce-t-elle que quelque chose a changé, change, ou va changer ? */
export function annonceUnChangement(phrase: string): boolean {
  const dit = lire(phrase).replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, 'x');
  if (PARLE_DU_PIEGE.test(dit) || questionSeule(dit) || /^(?:je|on) [^,.;:!?]*\?$/u.test(dit)) return false;
  if (MOT_SEUL.some((seul) => seul.test(dit))) return true;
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
const SEULEMENT_REGARDE = `J'ai seulement regardé. ${RIEN_CHANGE} Si tu voulais un changement, donne-moi le nom exact de l'objet.`;
const LA_REGARDE = "Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.";
/** « J'ai supprimé », « je m'en occupe », « c'est fait » : Jarvis se dit l'auteur. « C'est sauvegardé » décrit. */
const AUTEUR: readonly RegExp[] = [...MOT_SEUL, DE_LUI, JE_FAIS, mot(String.raw`c'est (?:\p{L}+ )?(?:fait|bon|ok|réglé|terminé|fini|parti|en place|tout bon)`), mot(String.raw`(?:modification|changement|suppression|opération|action|ajout)s? (?:\p{L}+ )?(?:faite?s?|effectuée?s?|terminée?s?|réussie?s?|appliquée?s?|enregistrée?s?)`)];
const seDitAuteur = (phrase: string): boolean => lire(phrase).split(/[,;:–—()]+|(?<!\p{L})(?:et|mais|puis|donc)(?!\p{L})/u).some((bout) => !DIT_NON.test(bout) && AUTEUR.some((un) => un.test(bout.trim())));
const PARTI = /\b(?:supprim|effac|enlev|retir|dispar|parti|detrui)[a-z]{0,4}\b/u;
const ARRIVE = /\b(?:ajout|cre|inser)(?:e|ee|es|ees)\b/u;
const PETITS = new Set('les des une est sont ete bien oui non maintenant desormais dans scene logiciel cet cette ces voila deja avec pour qui que quoi ont plus'.split(' '));
/**
 * « Le cube est supprimé » alors que la liste lue a un cube, « la sphère est ajoutée » alors qu'elle n'en a pas : la
 * lecture dit le contraire. Le logiciel qui l'écrit lui-même (« deleted ») a raison.
 */
function dementi(phrase: string, demande: string, lu: string): boolean {
  const [dit, source] = [plat(phrase), plat(lu)];
  const [parti, arrive] = [PARTI.test(dit), ARRIVE.test(dit)];
  if ((!parti && !arrive) || PARTI.test(source) || ARRIVE.test(source) || /\b(?:delet|remov|creat|add)ed\b/u.test(source)) return false;
  const choses = (texte: string): string[] => (texte.match(/[a-z]{3,}/gu) ?? []).filter((un) => !PETITS.has(un) && !PARTI.test(un) && !ARRIVE.test(un));
  const dansLeLu = (un: string): boolean => new RegExp(`\\b${un.replace(/s$/u, '')}`, 'u').test(source);
  const sujets = choses(dit);
  if (sujets.length) return parti ? sujets.some(dansLeLu) : !sujets.some(dansLeLu);
  // « C'est supprimé », « elle a disparu » : l'objet est dans la demande. Aucun objet nommé : rien ne l'appuie.
  const demandes = (plat(demande).match(/[a-z]+/gu) ?? []).filter((un) => OBJET_DE_SCENE.test(un) && !/^(?:objets?|scene|pieces?)$/u.test(un));
  return !demandes.length || (parti ? demandes.some(dansLeLu) : !demandes.some(dansLeLu));
}
const participes = (texte: string): string[] => (plat(texte).match(/\b(?:supprim|effac|enlev|retir|ajout|cre|renomm|deplac|modifi|chang|remplac|copi|color|enregistr|export)(?=[a-z]{0,3}\b)/gu) ?? []);

/**
 * `lu` : ce que le logiciel a répondu pendant ce tour. `dejaAgi` : Jarvis a agi dans un échange d'avant, « oui, il est
 * supprimé » peut alors être vrai ; la phrase reste, et Jarvis ajoute qu'à l'instant il n'a fait que regarder.
 */
export function apresLecture(reponse: string, demande: string, lu: string, dejaAgi = false): ApresLecture {
  // Les morceaux gardent leurs blancs : une réponse juste ressort au caractère près.
  const phrases = reponse.split(/(?<=[.!?…][»"”)*]*)(?=\s)|(?=\n)/u).filter((phrase) => phrase !== '');
  const lignes = (phrase: string): boolean => PUCE.test(phrase.replace(/^\n+/u, ''));
  const suivi = (gardees: readonly string[], ajout: string): string => {
    const texte = gardees.join('').trim();
    // Collée à une liste ou à un tableau, la phrase de Jarvis en ferait partie.
    return [texte, ajout].filter(Boolean).join(/\n/u.test(texte) ? '\n\n' : ' ');
  };
  const annonces = new Set(phrases.filter((phrase) => annonceUnChangement(phrase)));

  if (!geste(demande)) {
    const montre = phrases.filter((phrase) => !lignes(phrase) && !recopie(phrase, lu) && !PARLE_DU_PIEGE.test(lire(phrase)) && !/\?\P{L}*$/u.test(lire(phrase)));
    // « Non, plutôt jaune » n'est ni une question ni un geste sûr : « voilà, il est jaune » est retiré, personne ne l'a lu.
    const incertain = attendUnChangement(demande);
    const doute = incertain || montre.some((phrase) => annonces.has(phrase) || (DOUTE.test(lire(phrase)) && !DIT_NON.test(lire(phrase)) && !DOUTE.test(lire(demande))) || pasLu(phrase, demande, lu));
    const dejaDit = /(?<!\p{L})rien (?:changé|modifié)(?!\p{L})/u.test(lire(reponse));
    if (!doute || dejaDit) return { texte: reponse, relancer: false, corrige: false };
    // Une question attend ce qui a été lu : « la scène est enregistrée », « les objets sont groupés » décrivent, et
    // restent. Seuls partent ce dont Jarvis se dit l'auteur et ce que la lecture dément.
    const demandes = new Set(participes(demande));
    const enParle = (phrase: string): boolean => demandes.has('chang') || demandes.has('modif') || participes(phrase).some((un) => demandes.has(un));
    const retirees = new Set(dejaAgi && !incertain ? [] : montre.filter((phrase) => (incertain && pasLu(phrase, demande, lu)) || (annonces.has(phrase) && (incertain || seDitAuteur(phrase) || (!enParle(phrase) && dementi(phrase, demande, lu))))));
    const reste = phrases.filter((phrase) => !retirees.has(phrase));
    if (retirees.size > 0 && !/\p{L}{3}/u.test(reste.join(''))) return { texte: SEULEMENT_REGARDE, relancer: false, corrige: true };
    return { texte: suivi(reste, dejaAgi && annonces.size > 0 ? LA_REGARDE : RIEN_CHANGE), relancer: false, corrige: true };
  }

  const montrable = (phrase: string): boolean => {
    const dit = lire(phrase);
    if (!dit || PARLE_DU_PIEGE.test(dit)) return true;
    if (annonces.has(phrase) || POLITESSE.test(dit)) return false;
    if (/\?\P{L}*$/u.test(dit)) return !DOUTE.test(dit);
    if (pasLu(phrase, demande, lu)) return false;
    if (MANQUE.test(dit)) return true;
    return (DECRIT.test(dit) || lignes(phrase) || DEJA.test(dit)) && !DOUTE.test(dit);
  };
  const gardees = phrases.filter(montrable);
  const question = /\?\P{L}*$/u.test(lire(gardees.at(-1) ?? '')) && gardees.at(-1) === phrases.at(-1) ? gardees.pop()! : null;
  // « Il y a deux cubes. Lequel veux-tu supprimer ? » attend une réponse : rien à ajouter. Sauf si une phrase a été
  // retirée devant : « C'est supprimé. Lequel ensuite ? » laisserait croire que la première partie est faite.
  if (question !== null && LEQUEL.test(lire(question)) && gardees.length === phrases.length - 1) return { texte: reponse, relancer: false, corrige: false };
  return { texte: [suivi(gardees, PAS_FAIT), question?.trim()].filter(Boolean).join(' '), relancer: annonces.size > 0, corrige: true };
}
