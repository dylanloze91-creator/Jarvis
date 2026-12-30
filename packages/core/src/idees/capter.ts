import { readRequest } from '../agent/claimGuard.js';
import { toPhrase, trimRequest } from '../pensebete/phrase.js';

/**
 * La boîte à idées, capter (carte 09e) : « Jarvis, idée… », « j'ai une idée pour VX : … ». Par règles, avant tout modèle.
 *
 * Trois façons d'annoncer une idée, et rien d'autre :
 * 1. « idée » en premier mot (la voix retire « Jarvis » avant la session) : tout ce qui suit est l'idée, sauf une
 *    demande d'idées (« idée de recette », « idée de cadeau ») ou une expression (« idée reçue », « idée de génie ») ;
 * 2. « j'ai une idée », « il me vient une idée »… : seulement suivie d'une ponctuation, d'un projet (« pour VX : »)
 *    ou d'une tournure qui la dit (« c'est de », « on pourrait », « et si »). « J'ai une idée fixe », « j'ai une idée de
 *    cadeau pour Paul », « j'ai une idée mais je l'ai oubliée » ne sont pas des idées à garder ;
 * 3. « note une idée : … », « nouvelle idée : … », « ajoute à mes idées : … » : avec une ponctuation.
 *
 * Deuxième renvoi du même genre (30/12) : allonger la liste des petits mots ne finit jamais (« écoute », « ça y est »,
 * « en plus »…). Deux règles de forme la remplacent :
 * - **avant l'annonce**, quatre mots au plus, n'importe lesquels, sauf ce qui changerait le sens (`introLibre`) : un
 *   ordre (« éteins tout, j'ai une idée : … » perdrait l'ordre), une négation, quelqu'un d'autre, un objet ;
 * - **un deux-points** après l'annonce, même qualifiée (« idée de nom pour le rover : Taupe »), sépare toujours : qui
 *   dicte la suite donne l'idée, il n'en demande pas une.
 *
 * Le texte gardé est repris mot pour mot dans ce qui a été dit, hésitations comprises. Capter ne fait rien d'autre :
 * « idée : éteindre les lumières quand je pars » n'éteint rien. Il n'y a **pas** de « phrase suivante » : après « j'ai
 * une idée » tout court, Jarvis demande de la dire en commençant par « idée » ; sinon un « stop » ou un « éteins tout »
 * dit ensuite serait avalé comme une idée.
 */
export interface IdeeDictee {
  /** Ce qui a été dit après l'annonce, tel quel. Vide : l'idée n'a pas encore été dite (« j'ai une idée »). */
  texte: string;
  /** « idée pour VX : … » : le projet, tel qu'il a été dit. */
  projet: string | null;
}

/** Les petits mots d'une phrase dictée : hésitations et mots de liaison. Ils passent partout avant et dans l'annonce. */
const PETIT = '(?:euh|heu|hum|bon|ben|bah|beh|alors|donc|tiens|ah|oh|attends|au fait|sinon|aussi|et|en fait|du coup|comment dire|voila|voici|d accord|eh bien|avant d oublier|avant que j oublie)';
/** Zéro, un ou plusieurs petits mots, chacun suivi d'une espace. */
const HESITE = `(?:${PETIT} )*`;
/** « J'ai une idée » : au présent ou à l'instant, à la première personne. */
const J_AI =
  `(?:(?:j ai ${HESITE}(?:eu )?(?:comme )?|je viens ${HESITE}d avoir |il me vient |il m est venu )${HESITE}` +
  `(?:(?:encore|aussi) )?${HESITE}une ${HESITE}(?:(?:encore|aussi|autre|nouvelle|petite|grosse|bonne|super|excellente|geniale) ${HESITE})*idee)`;
/** « Note une idée », « nouvelle idée », « ajoute à mes idées » : une ponctuation doit suivre. */
const NOTE =
  '(?:(?:note|notes|noter|garde|garder|retiens|retenir|ajoute|ajouter|enregistre|enregistrer) (?:moi )?(?:une|cette|l|mon) idee(?: suivante)?|(?:note|notes|noter|ajoute|ajouter|mets|mettre|enregistre|enregistrer) (?:ca |ceci )?(?:a|dans) (?:mes idees|la boite a idees)|(?:une )?(?:nouvelle|autre|petite) idee|une idee|mon idee|boite a idees)';
/** Ce qu'on demande d'habitude à Jarvis : « idée de recette », « idée cadeau » en demandent une. */
const DEMANDE =
  '(?:cadeau|recette|repas|plat|menu|diner|dejeuner|gouter|souper|dessert|apero|cocktail|sortie|activite|balade|week end|vacances|voyage|destination|restaurant|resto|film|serie|livre|lecture|musique|chanson|playlist|deco|decoration|tenue|nom|prenom|surnom|surprise|animation|loisir)s?\\b';
/** Après « idée » en premier mot : une demande d'idées ou une expression, pas une idée à garder. */
const PAS_UNE_IDEE = new RegExp(`^(?:${DEMANDE}|recue|fixe|geniale|super|lumineuse|folle|noire|que |qui |ou )`);
/** « Idée de … », « idée d'… », « idée du … ». */
const APRES_DE = /^(?:de|d|du|des) /;
/** « Idée de faire une étagère » est une idée : un verbe suit, même « faire un cadeau ». */
const DE_FAIRE =
  /^de (?:(?:ne |n )?(?:pas |plus )?(?:me |te |se |le |la |les |l |y |en )?)(?!diner\b|dejeuner\b|gouter\b|souper\b|loisir\b|plaisir\b|souvenir\b|avenir\b|papier\b|metier\b|atelier\b)(?:[a-z]+(?:er|ir)|faire|mettre|prendre|vendre|rendre|construire|ecrire|peindre|suivre|lire|dire|voir|avoir|etre|boire|coudre|fondre)\b/;
/** « Idée de recette », « idée du prix… quoi ? », « idée de génie » : sans verbe, ces suites demandent ou s'exclament. */
const DE_DEMANDE = new RegExp(
  `^(?:de|d|du|des) (?:(?:un|une) )?(?:${DEMANDE}|(?:ce|ca|l|la|le|ton|tes|quoi|qui|comment|combien|ou|genie|ouf|fou|merde|dingue|siecle)\\b)`,
);
/** Une question posée aux autres : « une idée, quelqu'un ? », « idée, tu en as ? », « laquelle choisir ? ». */
const QUESTION_AUX_AUTRES =
  /^(?:quelqu un|quelqu une|personne|tu en as|t en as|en as tu|as tu|(?:tu as|t as) (?:une|des)|laquelle|lequel|lesquel|une idee|des idees|des propositions|qu est ce que tu|(?:tu|vous) (?:[a-z]+ ){0,2}(?:penses?|pensez|proposes?|proposez|trouves?|trouvez|dis|dites|aimes?|aimez|preferes?|preferez|connais|conseilles?|vois))\b/;
/** « Zéphyr, idée : … », « pour VX, idée : … » : le projet dit avant l'annonce. */
const PROJET_AVANT = /^\s*(?:pour\s+)?([^\s:,;.!?…]+(?:\s+[^\s:,;.!?…]+)?)\s*[,:]\s*idée\s*[:,]\s*/i;
/** Devant « idée », ces mots ne sont pas un projet. */
const PAS_UN_NOM = /^(?:oui|non|ok|okay|merci|pardon|bref|enfin|franchement|sinon|attends|ecoute|regarde|allez|super|genre|jarvis|(?:avant|autre|maintenant|dis|figure|en plus|ca y)(?: .*)?)$/;
/** Ce qui dit l'idée sans ponctuation, après « j'ai une idée ». */
const PROPOSE = '(?:c est|ce serait|ca serait|il faudrait|il faut|faudrait|faut|y aurait|j aimerais|je voudrais|on pourrait|on devrait|on peut|je pourrais|tu pourrais|et si|pourquoi pas)';
const SUITE = new RegExp(`^(?:${PROPOSE}|je vais|faire|mettre|ajouter|creer|fabriquer|construire|acheter)\\b`);
/** « … pour ranger les vis. On pourrait … » : une pause, puis la proposition. */
const PUIS_PROPOSE = new RegExp(`[.…] ${HESITE}${PROPOSE}\\b`);
/** « Pour toi », « pour ce soir » : ni un projet ni une idée. */
const PAS_UN_PROJET = /^(?:toi|moi|nous|vous|lui|elle|eux|ca|ce soir|demain|apres|plus tard|tout a l heure|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|noel|que|qu|quand)\b/;
/** Un verbe à l'infinitif et son objet : « couper les silences ». Sans l'objet, « clavier » ou « atelier » y passeraient. */
const FAIT_QUELQUE_CHOSE = '(?:[a-z]{2,}(?:er|ir)|faire|mettre|prendre|rendre|construire|ecrire|peindre|coudre) (?:un|une|des|le|la|les|l|plus|moins)';
/** Avant l'annonce : ces mots changent le sens de la phrase. */
const CHANGE_LE_SENS =
  /(?:^| )(?:j|ai|as|a|ont|avais|je|tu|t|il|elle|on|nous|vous|ils|elles|me|te|se|m|s|ne|n|pas|aucune?|jamais|sans|que|qu|qui|dont|si|quand|lorsque|quelle?|le|la|les|l|un|une|des|du|de|d|mon|ma|mes|ton|ta|tes|son|sa|ses|cette?|ces|comme|bonne|mauvaise|super|excellente|belle|meilleure|geniale|chouette|rappelle|rappel|reveille|reveil|minuteur|alarme|chrono|volume|note|ajoute|enleve|retire|envoie|appelle|imprime|dessine|genere|fais|va|donne|donnes|montre|cherche|trouve|propose|dis|lis|mets|met|joue|lance|stop|stoppe|chut|silence|pause|arrete|coupe|eteins|allume|suivant|precedent|annule|reprends|continue|monte|baisse|ouvre|ferme|efface|supprime|\d+)(?= |$)/;
/** Un deux-points après l'annonce, neuf mots plus loin au plus, dans la même phrase ; « 18:30 » n'en est pas un. */
const DEUX_POINTS = /^([^:.…!?;\n]{1,80}?)\s*:\s+(?=\S)/;
/** Même suivies d'un deux-points : une expression, une mesure, une liste, une idée déjà gardée. */
const PAS_QUALIFIEE = /^(?:recue|fixe|(?:du|de|d|des) (?:l |la |le |un |mon |ton )?(?:prix|budget|cout|temps|heure|poids|nombre|montant|taille|genie))\b|(?:^| )(?:liste|courses|poubelle)(?: |$)/;

/** La ponctuation qui sépare l'annonce de l'idée. */
const SEPARE = /^\s*(?::|[,;.!…–—]+(?=\s|$)|-(?=\s))/;

function sansAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ');
}

/** Retire la ponctuation qui sépare, une fois ; « -5 degrés » et « .NET » gardent leur premier signe. */
function apresSeparateur(reste: string): string {
  return reste.replace(SEPARE, '').trim();
}

/** La forme simple d'une suite de phrase, ponctuation gardée pour les points de pause. */
function motsDe(texte: string): string {
  return sansAccents(texte)
    .replace(/[^a-z0-9.…]+/g, ' ')
    .trimStart();
}

/** Il ne reste que des hésitations et de la ponctuation : l'idée n'est pas encore dite. */
function rienDit(reste: string): boolean {
  const mots = motsDe(reste).replace(/[.…]+/g, ' ').replace(/ +/g, ' ').trim();
  return !mots || new RegExp(`^${HESITE}$`).test(`${mots} `);
}

const POUR = String.raw`^\s*pour\s+(?:(?:le|la|les|mon|ma|mes)\s+|l['’])?(?:projet\s+(?:de\s+|d['’])?)?`;
/** Le projet suivi de sa ponctuation, ou de rien d'autre. Un point ne le sépare que s'il tient en deux mots. */
const POUR_SEPARE = new RegExp(`${POUR}([^\\s:,;.!?…][^:,;.!?…\\n]{0,40}?)\\s*(?:([:,;]|[.…]+(?=\\s|$))\\s*|$)`, 'i');
interface ProjetDit {
  projet: string;
  suite: string;
  /** Une ponctuation sépare le projet de l'idée. */
  separe: boolean;
}

function projetOuRien(nom: string, mots: number): string | null {
  const projet = nom.trim();
  const plain = sansAccents(projet);
  if (!projet || projet.split(/\s+/).length > mots || PAS_UN_PROJET.test(plain) || /(?:^| )(?:ca|ce)(?: |$)/.test(plain)) return null;
  return projet;
}

/** « pour VX : … », « pour le projet VX. … », « pour VX on pourrait … » en tête de `reste`. */
function projetDit(reste: string): ProjetDit | null {
  const pour = POUR_SEPARE.exec(reste);
  if (pour) {
    const point = pour[2]?.startsWith('.') || pour[2]?.startsWith('…');
    const projet = projetOuRien(pour[1]!, point ? 2 : 3);
    if (projet) return { projet, suite: reste.slice(pour[0].length).trim(), separe: pour[2] !== undefined };
  }
  // Sans ponctuation : un projet d'un à trois mots, reconnu à la proposition qui suit (« pour VX on pourrait », « pour VX couper les silences »).
  for (let mots = 1; mots <= 3; mots += 1) {
    const colle = new RegExp(`${POUR}((?:[^\\s:,;.!?…]+\\s+){${mots}})`, 'i').exec(reste);
    if (!colle) break;
    const suite = reste.slice(colle[0].length).trim();
    if (!new RegExp(`^${HESITE}(?:${PROPOSE}|${FAIT_QUELQUE_CHOSE})\\b`).test(motsDe(suite))) continue;
    const projet = projetOuRien(colle[1]!, 3);
    if (projet) return { projet, suite, separe: false };
  }
  return null;
}

/** « … de nom pour le rover : Taupe » : la suite entière est l'idée, qualificatif compris. */
function apresDeuxPoints(reste: string): string | null {
  const coupe = DEUX_POINTS.exec(reste);
  if (!coupe) return null;
  const qualif = sansAccents(coupe[1]!).replace(/[^a-z0-9]+/g, ' ').trim();
  return !qualif || qualif.split(' ').length > 9 || PAS_QUALIFIEE.test(qualif) ? null : reste.trim();
}

/** Ce qui est dit avant l'annonce ne change rien : ni ordre, ni négation, ni quelqu'un d'autre. */
function introLibre(intro: string): boolean {
  const mots = intro.trim();
  return !mots || (mots.split(' ').length <= 4 && !CHANGE_LE_SENS.test(mots) && readRequest(mots).groups.size === 0);
}

/** L'idée dictée dans cette phrase ; `null` : ce n'est pas une idée à garder. */
export function lireIdeeDictee(said: string): IdeeDictee | null {
  const phrase = toPhrase(said);
  const coupe = trimRequest(phrase);
  let hesite = new RegExp(`^${HESITE}`).exec(coupe.text)![0].length;
  let plain = coupe.text.slice(hesite);
  let debut = coupe.offset + hesite;
  /** Ce qui suit, dans la phrase d'origine, les `n` premières lettres de `plain`. */
  const apres = (n: number): string => phrase.original.slice(phrase.map[debut + n - 1]! + 1);
  /** Le texte à garder ; `null` : une question posée aux autres. */
  const garder = (texte: string, projet: string | null): IdeeDictee | null =>
    /\?\s*$/.test(texte) && QUESTION_AUX_AUTRES.test(motsDe(texte)) ? null : { texte, projet };

  /** « … pour le rover : tu proposes quoi ? » : la question est après le deux-points. */
  const questionApres = (texte: string): boolean => /\?\s*$/.test(texte) && QUESTION_AUX_AUTRES.test(motsDe(texte.slice(texte.indexOf(':') + 1)));

  // 0. « VX, idée : … »
  const depuis = phrase.original.slice(phrase.map[debut] ?? 0);
  const avant = PROJET_AVANT.exec(depuis);
  if (avant) {
    const reste = depuis.slice(avant[0].length).trim();
    const nom = sansAccents(avant[1]!).replace(/[^a-z0-9]+/g, ' ').trim();
    // « Rappelle-moi demain, idée : … » : un ordre n'est pas un nom de projet.
    if (reste && introLibre(nom.replace(/^(?:le|la|les|l|mon|ma|mes) /, '')) && !PAS_UN_PROJET.test(nom) && !/^(?:idee|une|aucune|pas|bonne|j|c)(?: |$)/.test(nom))
      return garder(reste, PAS_UN_NOM.test(nom) ? null : avant[1]!);
  }
  // Des mots inconnus avant l'annonce : « écoute idée », « ça y est j'ai une idée ».
  const libre = new RegExp(`^((?:[^ ]+ ){1,8}?)${HESITE}(?=(?:${J_AI}|${NOTE}|idee)(?: |$))`).exec(plain);
  const inconnus = libre !== null && !new RegExp(`^(?:${J_AI}|${NOTE}|idee)(?: |$)`).test(plain) && introLibre(libre[1]!.replace(new RegExp(`(?:^|(?<= ))${PETIT} `, 'g'), ''));
  if (inconnus) {
    hesite += libre[0].length;
    plain = coupe.text.slice(hesite);
    debut = coupe.offset + hesite;
  }
  const annonce = (source: string): number | null => new RegExp(`^${source}(?= |$)`).exec(plain)?.[0].length ?? null;

  // 1. « Idée » en premier mot.
  const nue = annonce('idee');
  if (nue !== null) {
    const reste = apres(nue);
    const suite = sansAccents(apresSeparateur(reste))
      .replace(/[^a-z0-9]+/g, ' ')
      .trimStart();
    // Derrière des mots inconnus, « idée » seul ne suffit pas : il faut une ponctuation.
    if (inconnus && !SEPARE.test(reste) && !DEUX_POINTS.test(reste)) return null;
    if (rienDit(reste)) return inconnus ? null : { texte: '', projet: null };
    const qualifiee = SEPARE.test(reste) || projetDit(reste)?.separe ? null : apresDeuxPoints(reste);
    if (qualifiee) return questionApres(qualifiee) ? null : garder(qualifiee, null);
    if (!SEPARE.test(reste)) {
      // « Idée pour le cadeau de Léa ? » : une question, il en demande une.
      if (/^pour /.test(suite) && suite.split(' ').length <= 10 && /\?\s*$/.test(reste)) return null;
      if (PAS_UNE_IDEE.test(suite)) return null;
      if (APRES_DE.test(suite) && !DE_FAIRE.test(suite) && (DE_DEMANDE.test(suite) || /\?\s*$/.test(reste))) return null;
    }
    const pour = SEPARE.test(reste) ? null : projetDit(reste);
    if (pour?.separe && pour.suite) return garder(pour.suite, pour.projet);
    return garder(apresSeparateur(reste), null);
  }

  // 2. « J'ai une idée… »
  const jAi = annonce(J_AI);
  if (jAi !== null) {
    const reste = apres(jAi);
    if (rienDit(reste) && !reste.includes('?')) return { texte: '', projet: null };
    if (SEPARE.test(reste)) return garder(apresSeparateur(reste), null);
    const pour = projetDit(reste);
    if (pour) return pour.suite ? garder(pour.suite, pour.projet) : { texte: '', projet: pour.projet };
    const qualifiee = apresDeuxPoints(reste);
    if (qualifiee) return questionApres(qualifiee) ? null : garder(qualifiee, null);
    const mots = motsDe(reste);
    if (new RegExp(`^${HESITE}`).test(mots) && SUITE.test(mots.replace(new RegExp(`^${HESITE}`), ''))) return garder(reste.trim(), null);
    return /^pour /.test(mots) && !PAS_UN_PROJET.test(mots.slice(5)) && PUIS_PROPOSE.test(mots) ? garder(reste.trim(), null) : null;
  }

  // 3. « Note une idée : … », « nouvelle idée, … ».
  const note = annonce(NOTE);
  if (note !== null) {
    const reste = apres(note);
    if (SEPARE.test(reste)) {
      const texte = apresSeparateur(reste);
      return texte ? garder(texte, null) : null;
    }
    const pour = projetDit(reste);
    if (pour?.separe && pour.suite) return garder(pour.suite, pour.projet);
    const qualifiee = apresDeuxPoints(reste);
    return qualifiee && !questionApres(qualifiee) ? garder(qualifiee, null) : null;
  }
  return null;
}
