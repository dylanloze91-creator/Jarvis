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
const PETIT = '(?:euh|heu|hum|bon|ben|bah|beh|alors|donc|tiens|ah|oh|attends|au fait|sinon|aussi|et|en fait|du coup|comment dire|voila|voici)';
/** Zéro, un ou plusieurs petits mots, chacun suivi d'une espace. */
const HESITE = `(?:${PETIT} )*`;
/** « J'ai une idée » : au présent ou à l'instant, à la première personne. */
const J_AI =
  `(?:(?:j ai ${HESITE}(?:eu )?|je viens ${HESITE}d avoir |il me vient |il m est venu )${HESITE}` +
  `(?:(?:encore|aussi) )?${HESITE}une ${HESITE}(?:(?:encore|aussi|autre|nouvelle|petite|grosse|bonne|super|excellente|geniale) ${HESITE})*idee)`;
/** « Note une idée », « nouvelle idée », « ajoute à mes idées » : une ponctuation doit suivre. */
const NOTE =
  '(?:(?:note|notes|noter|garde|garder|retiens|retenir|ajoute|ajouter|enregistre|enregistrer) (?:moi )?(?:une|cette|l|mon) idee(?: suivante)?|(?:note|notes|noter|ajoute|ajouter|mets|mettre|enregistre|enregistrer) (?:ca |ceci )?(?:a|dans) (?:mes idees|la boite a idees)|(?:une )?(?:nouvelle|autre) idee|une idee|mon idee|boite a idees)';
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
  /^(?:quelqu un|quelqu une|personne|tu en as|t en as|en as tu|as tu|(?:tu as|t as) (?:une|des)|laquelle|lequel|lesquel|une idee|des idees|des propositions|qu est ce que tu|tu (?:en )?(?:penses|proposes))\b/;
/** « Zéphyr, idée : … », « pour VX, idée : … » : le projet dit avant l'annonce. */
const PROJET_AVANT = /^\s*(?:pour\s+)?([^\s:,;.!?…]+(?:\s+[^\s:,;.!?…]+)?)\s*[,:]\s*idée\s*[:,]\s*/i;
/** Devant « idée », ces mots ne sont pas un projet. */
const PAS_UN_NOM = /^(?:oui|non|ok|okay|merci|pardon|bref|enfin|franchement|sinon|attends|ecoute|regarde|allez|super|genre|jarvis)$/;
/** Ce qui dit l'idée sans ponctuation, après « j'ai une idée ». */
const PROPOSE = '(?:c est|ce serait|ca serait|il faudrait|il faut|on pourrait|on devrait|on peut|je pourrais|tu pourrais|et si|pourquoi pas)';
const SUITE = new RegExp(`^(?:${PROPOSE}|je vais|faire|mettre|ajouter|creer|fabriquer|construire|acheter)\\b`);
/** « … pour ranger les vis. On pourrait … » : une pause, puis la proposition. */
const PUIS_PROPOSE = new RegExp(`[.…] ${HESITE}${PROPOSE}\\b`);
/** « Pour toi », « pour ce soir » : ni un projet ni une idée. */
const PAS_UN_PROJET = /^(?:toi|moi|nous|vous|lui|elle|eux|ca|ce soir|demain|apres|plus tard|tout a l heure|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|noel|que|qu|quand)\b/;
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
  // Sans ponctuation : un projet d'un ou deux mots, reconnu à la proposition qui suit (« pour VX on pourrait »).
  for (let mots = 1; mots <= 2; mots += 1) {
    const colle = new RegExp(`${POUR}((?:[^\\s:,;.!?…]+\\s+){${mots}})`, 'i').exec(reste);
    if (!colle) break;
    const suite = reste.slice(colle[0].length).trim();
    if (!new RegExp(`^${HESITE}${PROPOSE}\\b`).test(motsDe(suite))) continue;
    const projet = projetOuRien(colle[1]!, 2);
    if (projet) return { projet, suite, separe: false };
  }
  return null;
}

/** L'idée dictée dans cette phrase ; `null` : ce n'est pas une idée à garder. */
export function lireIdeeDictee(said: string): IdeeDictee | null {
  const phrase = toPhrase(said);
  const coupe = trimRequest(phrase);
  const hesite = new RegExp(`^${HESITE}`).exec(coupe.text)![0].length;
  const plain = coupe.text.slice(hesite);
  const debut = coupe.offset + hesite;
  /** Ce qui suit, dans la phrase d'origine, les `n` premières lettres de `plain`. */
  const apres = (n: number): string => phrase.original.slice(phrase.map[debut + n - 1]! + 1);
  /** Le texte à garder ; `null` : une question posée aux autres. */
  const garder = (texte: string, projet: string | null): IdeeDictee | null =>
    /\?\s*$/.test(texte) && QUESTION_AUX_AUTRES.test(motsDe(texte)) ? null : { texte, projet };

  // 0. « VX, idée : … »
  const depuis = phrase.original.slice(phrase.map[debut] ?? 0);
  const avant = PROJET_AVANT.exec(depuis);
  if (avant) {
    const reste = depuis.slice(avant[0].length).trim();
    const nom = sansAccents(avant[1]!);
    if (reste && !PAS_UN_PROJET.test(nom) && !/^(?:idee|une|aucune|pas|bonne|j|c)(?: |$)/.test(nom))
      return garder(reste, PAS_UN_NOM.test(nom) ? null : avant[1]!);
  }
  const annonce = (source: string): number | null => new RegExp(`^${source}(?= |$)`).exec(plain)?.[0].length ?? null;

  // 1. « Idée » en premier mot.
  const nue = annonce('idee');
  if (nue !== null) {
    const reste = apres(nue);
    const suite = sansAccents(apresSeparateur(reste))
      .replace(/[^a-z0-9]+/g, ' ')
      .trimStart();
    if (rienDit(reste)) return { texte: '', projet: null };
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
    return pour?.separe && pour.suite ? garder(pour.suite, pour.projet) : null;
  }
  return null;
}
