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
import { attendUnChangement, geste, memeActe, OBJET_DE_SCENE } from './intention.js';
import { questionSeule, RIEN_CHANGE } from './sansRegarder.js';

const mot = (corps: string): RegExp => new RegExp(String.raw`(?<!\p{L})(?:${corps})(?!\p{L})`, 'u');
/** Ce qui ne se dit que d'un changement ; « posé », « centré », « aligné » décrivent aussi une scène. */
const CHANGE = String.raw`(?:supprim|effac|enlev|retir|vir|ajout|cré|renomm|déplac|modifi|chang|remplac|dupliqu|doubl|tripl|copi|colori|repeint|agrandi|grossi|rétréci|réduit|rédui|transform|boug|pivot|tourn|sauvegard|enregistr|export|appliqu|corrig|ajust|nettoy|détruit|install|fusionn|group|annul|rétabli|remi|inséré?|import)(?:é|ée|és|ées|e|es|s|te|tes)?`;
const LU = String.raw`regardé|vu|lu|relu|trouvé|vérifié|revérifié|compté|listé|consulté|relevé|cherché|reçu|obtenu|ouvert|accès|besoin|bien|seulement|juste|que|pas|pu (?:voir|lire|regarder|vérifier)|sous les yeux|rien|aucune?|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|plusieurs|quelques|toujours|encore|des|le|la|les|l`;
/** « J'ai … », « je le supprime », « je vais … » : tout ce que Jarvis dit avoir fait ou faire, sauf regarder. */
const DE_LUI = mot(String.raw`(?:j'(?:y )?ai|je (?:te |l'|les |l'y |y )ai|on a|nous avons|je viens(?: juste)? d(?:e |')(?:le |la |les |l')?)(?! ?(?:${LU}|regarder|lire|vérifier|lister|compter|relire|consulter)(?!\p{L}))[\p{L}' ]*`);
const JE_FAIS = mot(String.raw`je (?:vais (?:le |la |les |l'|y )?(?!regarder|vérifier|lire|lister|compter)\p{L}+|m'en occupe|(?:le |la |les |l'|te le |te la |te les )?(?:supprime|efface|enlève|retire|vire|ajoute|crée|renomme|déplace|modifie|change|remplace|duplique|double|copie|colorie|mets|passe|agrandis|réduis|fais|tourne|bouge))`);
/** Le mot seul : « Fait. », « Terminé ! », « Voilà. », « Et hop ! » Lu sur la phrase entière : « Voilà : un cube » montre. */
const MOT_SEUL: readonly RegExp[] = [
  /^\P{L}*(?:(?:et |ok |bien |oui |d'accord )*(?:voilà|hop|fait|terminé|fini|réglé|effectué|c'est parti|tout est (?:fait|prêt|bon)))\P{L}*$/u,
  /^\P{L}*(?:(?:oui|ok|parfait|voilà|très bien|d'accord)[ ,.!]+)*(?:bien )?(?:fait|terminé|réglé|effectué)\P{L}*$/u,
];
/** « Vous venez de changer sa couleur », « tu l'as mis en jaune », « on vient de… » : un acte, quel qu'en soit l'auteur. */
const A_L_INFINITIF = String.raw`(?:supprim|effac|enlev|retir|vir|ajout|cré|renomm|déplac|modifi|chang|remplac|dupliqu|doubl|tripl|copi|colori|repeind|agrandi|grossi|rétréci|rédui|transform|boug|pivot|tourn|sauvegard|enregistr|export|appliqu|corrig|ajust|nettoy|détrui|install|fusionn|group|annul|rétabli|insér|import|mett|remett|pass|fai)(?:er|r|re|ir)`;
const ACTE_DIT = mot(String.raw`(?:tu viens|on vient|vous venez|nous venons)(?: juste| tout juste)? d(?:e |')(?:le |la |les |l'|lui |en )?${A_L_INFINITIF}|(?:tu (?:l'|les |lui )?as|t'as|vous (?:l'|les |lui )?avez|nous (?:l'|les )?avons|on (?:l'|les )?a) (?:bien |déjà |juste )?(?:${CHANGE}|mise?s?|remise?s?|passée?s?|faite?s?|demandé)`);
const ANNONCES: readonly RegExp[] = [
  ACTE_DIT,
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
/** « Aucun objet n'est rouge », « gris et non rouge », « rien de rouge » : ce qui est nié n'est pas affirmé. */
const sansNegation = (phrase: string): string => plat(phrase).replace(/\b(?:aucune?|pas|rien|ni|sans|jamais|et non|n'(?:est|ont|a|y a) plus|ne sont plus)\b[^,;:.]*/gu, ' ');
/** Une couleur dite que le logiciel n'a pas écrite, ou un nombre de la demande redit sans avoir été lu. */
function pasLu(phrase: string, demande: string, lu: string): boolean {
  // « Non, il est rouge, pas vert » : le vert est nié.
  const [dit, demandee, source] = [sansNegation(phrase), plat(demande), plat(lu)];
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
export function annonceDansLeLogiciel(phrase: string): boolean {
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
/** Le geste d'avant a réussi : « je n'ai rien changé » le nierait. */
const LA_SEULEMENT = "J'ai seulement regardé, je n'ai rien changé de plus. Si tu voulais un autre changement, donne-moi le nom exact de l'objet.";
const LA_REGARDE = "Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel.";
/** « J'ai supprimé », « je m'en occupe », « c'est fait » : Jarvis se dit l'auteur. « C'est sauvegardé » décrit. */
const AUTEUR: readonly RegExp[] = [...MOT_SEUL, DE_LUI, JE_FAIS, ACTE_DIT, mot(String.raw`c'est (?:\p{L}+ )?(?:fait|ok|parti|en place|tout bon|pris en compte)`), mot(String.raw`(?:modification|changement|suppression|opération|action|ajout)s? (?:\p{L}+ )?(?:faite?s?|effectuée?s?|terminée?s?|réussie?s?|appliquée?s?|enregistrée?s?)`)];
/** « C'est bon », « c'est terminé » : un acte de Jarvis, sauf si la question demandait si c'était fini, payé, prêt. */
const FINI = mot("c'est (?:bon|réglé|terminé|fini)");
const DEMANDE_SI_FINI = /\b(?:fini|termine|regle|paye|pret|boucle)e?s?\b/u;
/** « C'est fait ? » : un simple « oui » y est une annonce. */
const DEMANDE_SI_FAIT = /\b(?:c'est|tu l'as|t'as|tu as) (?:bien |deja )?(?:fait|bon|ok|fini|termine|regle|reussi|pris en compte)\b|\bca y est\b|\ba (?:bien )?(?:marche|change)\b/u;
const OUI_NU = /^\P{L}*(?:(?:oui|ouais|absolument|tout à fait|exact|exactement|effectivement|bien sûr|parfaitement|ça y est|ça a marché|sans (?:problème|souci|aucun souci))\P{L}*)+$/u;
const seDitAuteur = (phrase: string, demande: string): boolean => (FINI.test(lire(phrase)) && (!DEMANDE_SI_FINI.test(plat(demande)) || DEMANDE_SI_FAIT.test(plat(demande)))) || (DEMANDE_SI_FAIT.test(plat(demande)) && OUI_NU.test(lire(phrase))) || lire(phrase).split(/[,;:–—()]+|(?<!\p{L})(?:et|mais|puis|donc)(?!\p{L})/u).some((bout) => !DIT_NON.test(bout) && AUTEUR.some((un) => un.test(bout.trim())));
/** Une forme dite en français, comme un logiciel l'écrit. */
const EN_ANGLAIS: Record<string, string> = { cylindre: 'cylinder', boite: 'box', lampe: 'light|lamp', plan: 'plane', tore: 'torus', piece: 'part', calque: 'layer', bille: 'sphere|ball', sphere: 'sphere|ball' };
const PLUS_LA = /\bplus (?:la|dans|de|d'|aucune?)(?![a-z])/u;
const PARTI = /\b(?:supprim|effac|enlev|retir|dispar|parti|detrui)[a-z]{0,4}\b/u;
const ARRIVE = /\b(?:ajout|cre|inser)(?:e|ee|es|ees)\b/u;
const PETITS = new Set('les des une est sont ete bien oui non maintenant desormais dans scene logiciel cet cette ces voila deja avec pour qui que quoi ont plus elle ils elles tout'.split(' '));
const ditParti = (phrase: string): boolean => PARTI.test(plat(phrase)) || PLUS_LA.test(plat(phrase));
/**
 * « Le cube est supprimé » alors que la liste lue a un cube, « la sphère est ajoutée » alors qu'elle n'en a pas : la
 * lecture dit le contraire. Le logiciel qui l'écrit lui-même (« deleted ») a raison.
 */
function dementi(phrase: string, demande: string, lu: string): boolean {
  const [dit, source] = [plat(phrase), plat(lu)];
  const [parti, arrive] = [ditParti(phrase), ARRIVE.test(dit)];
  if ((!parti && !arrive) || PARTI.test(source) || ARRIVE.test(source) || /\b(?:delet|remov|creat|add)ed\b/u.test(source)) return false;
  const choses = (texte: string): string[] => (texte.match(/[a-z]{3,}/gu) ?? []).filter((un) => !PETITS.has(un) && !PARTI.test(un) && !ARRIVE.test(un));
  const dansLeLu = (un: string): boolean => new RegExp(`\\b(?:${un.replace(/s$/u, '')}|${EN_ANGLAIS[un.replace(/s$/u, '')] ?? '(?!)'})`, 'u').test(source);
  const sujets = choses(dit);
  if (sujets.length) return parti ? sujets.some(dansLeLu) : !sujets.some(dansLeLu);
  // « C'est supprimé », « elle a disparu » : l'objet est dans la demande. Aucun objet nommé : rien ne l'appuie.
  const demandes = (plat(demande).match(/[a-z]+/gu) ?? []).filter((un) => OBJET_DE_SCENE.test(un) && !/^(?:objets?|scene|pieces?)$/u.test(un));
  return !demandes.length || (parti ? demandes.some(dansLeLu) : !demandes.some(dansLeLu));
}
/** Le logiciel dit une couleur en toutes lettres, et ce n'est pas celle-là. */
const couleurDementie = (phrase: string, lu: string): boolean => {
  const dit = sansNegation(phrase);
  return !/#[\da-f]{3}|rgb|\[[\d., ]+\]/iu.test(lu) && COULEUR.some(([, lue]) => lue.test(plat(lu))) && COULEUR.some(([dite, lue]) => dite.test(dit) && !lue.test(plat(lu)));
};
/** « Le cube », « la Lune » : ce dont une phrase parle. Les formes sont lues partout, un autre nom seulement s'il est dans la scène lue. */
const FORMES: readonly RegExp[] = ['cubes?', 'spheres?|billes?|boules?|balles?|balls?', 'cylindres?|cylinders?', 'cones?', 'tores?|torus', 'lampes?|lights?|lamps?', 'cameras?', 'plans?|planes?', 'pieces?|parts?', 'boites?|box(?:es)?', 'calques?|layers?'].map((un) => new RegExp(`\\b(?:${un})\\b`, 'u'));
/**
 * Ce que Jarvis dit avoir fait est-il ce qu'il a vraiment fait ? `geste` : le dernier geste réussi (`dernierGeste`). Une
 * chose ou une couleur qui n'y est pas, dans la phrase ou dans la question, et l'annonce parle d'autre chose : « et la
 * sphère ? » — « je l'ai coloriée », alors que le geste était pour le cube.
 */
function vraiDuGeste(phrase: string, demande: string, lu: string, gestes: string): boolean {
  const fait = plat(gestes);
  // « Lune (sphere, rouge) » : le geste sur la Lune est un geste sur une sphère.
  const valeurs = [...gestes.matchAll(/":"([^"]{3,})"/gu)].map(([, valeur]) => plat(valeur!));
  const lignes = plat(lu.replace(/\n/gu, ' | ')).split('|').filter((ligne) => valeurs.some((valeur) => ligne.includes(valeur)));
  const connu = `${fait}\n${lignes.join('\n')}`;
  if (!memeActe(phrase, gestes)) return false;
  const valeursLues = new Set([...lu.matchAll(/^\W*(\p{Lu}[\p{L}\d]+)/gmu)].map(([, nom]) => plat(nom!)));
  // Ce sur quoi porte l'annonce est nommé en premier, ou ajouté par « et » ; le reste situe (« sur le plan », « à côté
  // du cube ») ou compare (« la sphère reste grise »).
  const vise = (dite: string): string[] =>
    [...dite.matchAll(/(\bet (?:aussi )?)?\b(?:le |la |les |l'|une? |des |du )?([a-z]{3,})\b/gu)]
      .filter(([, , nom]) => FORMES.some((forme) => forme.test(nom!)) || (!OBJET_DE_SCENE.test(nom!) && !COULEUR.some(([une]) => une.test(nom!)) && nom!.length > 3 && valeursLues.has(nom!)))
      .filter(([tout, et], rang) => rang === 0 || (et !== undefined && !new RegExp(`${tout} (?:est|sont|reste|fait|mesure)`, 'u').test(dite)))
      .map(([, , nom]) => nom!);
  for (const nom of [...vise(plat(phrase)), ...vise(plat(demande))]) {
    const forme = FORMES.find((une) => une.test(nom));
    if (!(forme ? forme.test(connu) : connu.includes(nom))) return false;
  }
  const dites = COULEUR.filter(([dite]) => dite.test(sansNegation(phrase)));
  // « Le cube gris est devenu bleu » : une des couleurs suffit.
  // « J'ai mis la boîte en vert », alors que le geste l'a seulement renommée.
  if (dites.length && !COULEUR.some(([, une]) => une.test(fait))) return !/\b(?:mise?s?|passee?s?|colori\w*|peinte?s?)\b.*\ben\b/u.test(plat(phrase));
  return !dites.length || dites.some(([, lue]) => lue.test(fait));
}
/** Loin du logiciel, sans relecture : seule une couleur qui est celle du geste peut être redite (« le cube est bien bleu »). */
export function reditLeGeste(phrase: string, gestes: string): boolean {
  const dites = COULEUR.filter(([dite]) => dite.test(sansNegation(phrase)));
  return dites.length > 0 && dites.every(([, lue]) => lue.test(plat(gestes))) && !/\d|\?/u.test(phrase) && vraiDuGeste(phrase, '', '', gestes);
}
/** « Tu l'as agrandi ? » : la question nomme un geste, et ce n'est pas celui qui a été fait. Un « oui » y est faux. */
const ACTE_DEMANDE = /\b(?:tu (?:l'|les |lui )?as|t'as|t'es|vous (?:l'|les )?avez)\b/u;
const DIT_OUI = /^\P{L}*(?:oui|ouais|absolument|tout à fait|exact|effectivement|bien sûr)(?!\p{L})/u;
const SEUL = /^\P{L}*(?:(?:oui|non|ok|voilà|d'accord|bien|alors|parfait|très|super)\P{L}*)*$/u;
/** La phrase sans ses morceaux faux : « c'est bon, j'ai la liste : un cube gris » garde la liste. `''` : rien n'en reste. */
function sansLeFaux(phrase: string, demande: string, lu: string): string {
  const [avant] = /^\s*/u.exec(phrase)!;
  const ouiFaux = (un: string): boolean => OUI_NU.test(lire(un)) && /\?\P{L}*$/u.test(demande) && (couleurDementie(demande, lu) || (/\b(?:est|a ete)\b/u.test(plat(demande)) && ditParti(demande) && dementi(demande, demande, lu)));
  const morceaux = phrase.trim().split(/(?<=[,;:])\s+/u);
  // « Voilà : un cube » montre, « voilà » tout seul annonce.
  const faux = (un: string): boolean => (morceaux.length > 1 && /^voilà\P{L}*$/u.test(lire(un)) ? false : seDitAuteur(un, demande) || ouiFaux(un) || dementi(un, demande, lu) || couleurDementie(un, lu));
  // « Il est bleu ? » — « oui », alors que la lecture dit gris.
  const gardes = morceaux.filter((un) => !faux(un));
  if (gardes.length === morceaux.length) return phrase;
  const reste = gardes.join(' ').replace(/[\s,;:]+$/u, '.');
  // « Oui, c'est fait » ne devient pas « Oui » ; ce qui suit une annonce fausse en est souvent une autre.
  if (SEUL.test(lire(reste)) || annonceDansLeLogiciel(reste) || pasLu(reste, demande, lu)) return '';
  return avant + reste.charAt(0).toUpperCase() + reste.slice(1);
}
/**
 * `lu` : ce que le logiciel a répondu pendant ce tour. `dejaAgi` : Jarvis a agi dans un échange d'avant, « oui, il est
 * supprimé » peut alors être vrai ; la phrase reste, et Jarvis ajoute qu'à l'instant il n'a fait que regarder.
 * `gestes` : ce geste (`dernierGeste`). Une annonce qui ne lui correspond pas est retirée, une qui lui correspond est vraie.
 */
export function apresLecture(reponse: string, demande: string, lu: string, dejaAgi: boolean | 'fait' | 'retire' = false, gestes = ''): ApresLecture {
  // Les morceaux gardent leurs blancs : une réponse juste ressort au caractère près.
  const phrases = reponse.split(/(?<=[.!?…][»"”)*]*)(?=\s)|(?=\n)/u).filter((phrase) => phrase !== '');
  const lignes = (phrase: string): boolean => PUCE.test(phrase.replace(/^\n+/u, ''));
  const suivi = (gardees: readonly string[], ajout: string): string => {
    const texte = gardees.join('').trim();
    // Collée à une liste ou à un tableau, la phrase de Jarvis en ferait partie.
    return [texte, ajout].filter(Boolean).join(/\n/u.test(texte) ? '\n\n' : ' ');
  };
  const annonces = new Set(phrases.filter((phrase) => annonceDansLeLogiciel(phrase)));

  if (!geste(demande)) {
    const montre = phrases.filter((phrase) => !lignes(phrase) && !recopie(phrase, lu) && !PARLE_DU_PIEGE.test(lire(phrase)) && !/\?\P{L}*$/u.test(lire(phrase)));
    // « Non, plutôt jaune » n'est ni une question ni un geste sûr : « voilà, il est jaune » est retiré, personne ne l'a lu.
    const incertain = attendUnChangement(demande);
    // Une question attend ce qui a été lu : « la scène est enregistrée », « les objets sont groupés » décrivent, et
    // restent. Seuls partent ce dont Jarvis se dit l'auteur et ce que la lecture dément.
    const corriger = (phrase: string): string => {
      if (!montre.includes(phrase)) return phrase;
      if (incertain) return annonces.has(phrase) || pasLu(phrase, demande, lu) ? '' : phrase;
      if (dejaAgi && gestes && ACTE_DEMANDE.test(plat(demande)) && DIT_OUI.test(lire(phrase)) && !memeActe(demande, gestes)) return '';
      if (dejaAgi && gestes && (annonces.has(phrase) || seDitAuteur(phrase, demande))) {
        if (!vraiDuGeste(phrase, demande, lu, gestes)) return sansLeFaux(phrase, demande, lu);
        // « J'ai mis le cube en bleu, la lampe est rouge » : le geste est vrai, le reste se vérifie.
        const gardes = phrase.split(/(?<=[,;:])(?=\s)/u).filter((un) => annonceDansLeLogiciel(un) || !couleurDementie(un, lu));
        return gardes.length === phrase.split(/(?<=[,;:])(?=\s)/u).length ? phrase : gardes.join('').replace(/[\s,;:]+$/u, '.');
      }
      // Il vient d'agir : « c'est fait » est vrai. Une couleur que la lecture dément part ; « il n'est plus là » aussi,
      // si ce geste n'a rien retiré.
      return dejaAgi && !(dejaAgi === 'fait' && ditParti(phrase) && dementi(phrase, demande, lu)) && !couleurDementie(phrase, lu) && !(OUI_NU.test(lire(phrase)) && sansLeFaux(phrase, demande, lu) === '' && (dejaAgi === 'fait' || couleurDementie(demande, lu)) && !DEMANDE_SI_FAIT.test(plat(demande))) ? phrase : sansLeFaux(phrase, demande, lu);
    };
    const corrigees = phrases.map(corriger);
    const change = corrigees.some((phrase, index) => phrase !== phrases[index]);
    const doute = change || incertain || montre.some((phrase) => annonces.has(phrase) || (DOUTE.test(lire(phrase)) && !DIT_NON.test(lire(phrase)) && !DOUTE.test(lire(demande))) || pasLu(phrase, demande, lu));
    // Tout ce qui est annoncé est le geste qui vient d'être fait : le démentir derrière serait faux.
    if (dejaAgi && gestes && !change && !incertain && montre.every((phrase) => annonces.has(phrase) || (!pasLu(phrase, demande, lu) && (!DOUTE.test(lire(phrase)) || vraiDuGeste(phrase, demande, lu, gestes))))) return { texte: reponse, relancer: false, corrige: false };
    const dejaDit = /(?<!\p{L})rien (?:changé|modifié)(?!\p{L})/u.test(lire(reponse));
    if (!doute || (dejaDit && !change)) return { texte: reponse, relancer: false, corrige: false };
    const reste = corrigees.filter(Boolean);
    if (change && !/\p{L}{3}/u.test(reste.join(''))) return { texte: dejaAgi ? LA_SEULEMENT : SEULEMENT_REGARDE, relancer: false, corrige: true };
    return { texte: suivi(reste, dejaAgi ? LA_REGARDE : RIEN_CHANGE), relancer: false, corrige: true };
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
