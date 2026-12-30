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
 * Troisième renvoi du même genre (30/12) : ni une liste de petits mots, ni la forme de la phrase ne tranchent toujours.
 * L'annonce est donc claire, absente, ou **douteuse** (`doute`), et dans le doute Jarvis demande au lieu de deviner :
 * - avant l'annonce, une ouverture connue (« à propos », « tant qu'on y est ») ne compte pas ; un ordre l'emporte toujours ;
 *   **autre chose** (« je sors, j'ai une idée : … ») : Jarvis demande. Une liste incomplète coûte une question, plus une perte ;
 * - un **deux-points** après l'annonce, même qualifiée (« idée de rangement : des bacs »), sépare toujours ; mais
 *   « idée de cadeau : … » peut en demander une : doute, ou demande si la suite décrit la situation ou pose une question.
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
  /** Peut-être une idée : `texte` est la phrase entière, et rien n'est gardé sans un « oui ». */
  doute?: true;
}

/** Les petits mots d'une phrase dictée : hésitations et mots de liaison. Ils passent partout avant et dans l'annonce. */
const PETIT = '(?:euh|heu|hum|bon|ben|bah|beh|alors|donc|tiens|ah|oh|attends|au fait|sinon|aussi|et|en fait|du coup|comment dire|voila|voici|d accord|eh bien|avant d oublier|avant que j oublie)';
/** Zéro, un ou plusieurs petits mots, chacun suivi d'une espace. */
const HESITE = `(?:${PETIT} )*`;
/** « J'ai une idée » : au présent ou à l'instant, à la première personne. */
const J_AI =
  `(?:(?:j ai ${HESITE}(?:eu )?(?:comme )?|je viens ${HESITE}d avoir |il me vient |il m est venu )${HESITE}` +
  `(?:(?:encore|aussi|peut etre|justement|deja|toujours) )?${HESITE}une ${HESITE}(?:(?:encore|aussi|autre|nouvelle|petite|grosse|bonne|super|excellente|geniale) ${HESITE})*idee)`;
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
const PAS_UN_NOM = /^(?:oui|non|ok|okay|merci|pardon|bref|enfin|franchement|sinon|attends|ecoute|regarde|allez|super|genre|jarvis|hop|hep|allo|coucou|mince|vu .*|(?:avant|autre|maintenant|dis|figure|en plus|ca y)(?: .*)?)$/;
/** Ce qui dit l'idée sans ponctuation, après « j'ai une idée ». */
const PROPOSE = '(?:c est|ce serait|ca serait|il faudrait|il faut|faudrait|faut|y aurait|j aimerais|je voudrais|on pourrait|on devrait|on peut|je pourrais|tu pourrais|et si|pourquoi pas)';
const SUITE = new RegExp(`^(?:${PROPOSE}|je vais|faire|mettre|ajouter|creer|fabriquer|construire|acheter)\\b`);
/** « … pour ranger les vis. On pourrait … » : une pause, puis la proposition. */
const PUIS_PROPOSE = new RegExp(`[.…] ${HESITE}${PROPOSE}\\b`);
/** « Pour toi », « pour ce soir » : ni un projet ni une idée. */
const PAS_UN_PROJET = /^(?:toi|moi|nous|vous|lui|elle|eux|ca|ce soir|demain|apres|plus tard|tout a l heure|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|noel|que|qu|quand)\b/;
/** Un verbe à l'infinitif et son objet : « couper les silences ». Sans l'objet, « clavier » ou « atelier » y passeraient. */
const FAIT_QUELQUE_CHOSE = '(?:[a-z]{2,}(?:er|ir)|faire|mettre|prendre|rendre|construire|ecrire|peindre|coudre) (?:un|une|des|le|la|les|l|plus|moins)';
/** Avant l'annonce, un ordre : gardé avec l'idée, il serait perdu. La phrase entière suit son chemin. */
const ORDRE =
  /(?:^| )(?:rappelle|rappel|reveille|reveil|minuteur|alarme|chrono|volume|note|ajoute|enleve|retire|envoie|appelle|imprime|dessine|genere|fais|va|donnes?|montre|cherche|trouve|propose|dis|lis|mets|met|remets|joue|lance|relance|next|skip|stop|stoppe|chut|silence|pause|arrete|coupe|eteins|allume|rallume|suivant|precedent|annule|reprends|continue|monte|baisse|ouvre|ferme|efface|supprime|redemarre|demarre|verrouille|regle|change|active|desactive|ecris|traduis|calcule)(?= |$)/;
const NEGATION = /(?:^| )(?:ne|n|pas|aucune?|jamais|sans)(?= |$)/;
/** Quelqu'un d'autre a l'idée : « elle a une idée », « tu as une idée ». */
const AUTRUI = /(?:^| )(?:tu|t|il|elle|ils|elles|vous|as|a|ont|avez|veux|voudrais|aimerais|faut|faudrait|besoin|cherche)(?= |$)/;
/** Ce qui ouvre une phrase sans rien demander. Tout le reste est à confirmer. */
const OUVRE = new RegExp(
  `^(?:(?:${[
    'ecoutez?(?: moi)?', 'oui', 'ouais', 'non', 'ok', 'okay', 'allez', 'mais', 'bref', 'enfin', 'la', 'maintenant', 'petite', 'autre', 'nouvelle', 'encore', 'x',
    'hop', 'hep', 'oups', 'oh', 'ouh', 'ah', 'oula', 'puree', 'mince', 'merde', 'super', 'genial', 'parfait', 'bien', 'jarvis', 'pardon', 'merci', 'salut', 'bonjour', 'coucou', 'attends voir', 'voir', 'quoi', 'figure toi',
    'en plus', 'en passant', 'en parlant de (?:[a-z0-9]+ ?){1,4}', 'au passage', 'tout a coup', 'soudain', 'j y pense', 'j oubliais', 'j allais oublier', 'je me disais', 'je me dis',
    'ca y est', 'c est bon', 'propos(?: (?:du|de la|de l|des|de|d) (?:[a-z0-9]+ ?){1,3})?', 'ce (?:sujet|propos)', 'pour (?:info|changer de sujet|changer|une fois)', 'vu l heure',
    '(?:tant|puisqu|pendant|maintenant) ?(?:qu )?on (?:y est|en parle|est la)', '(?:pendant|tant|maintenant|quand) que? ?(?:j y (?:re)?pense|je te tiens|tu es la|t es la)', 'quand j y repense',
    'tu sais quoi', 't sais quoi', 'tu vas rire', 'devine(?: quoi)?', '[a-z]+ment',
  ].join('|')}) ?)+$`,
);
/** Collé devant « idée » : un compliment, un article (« sacrée idée », « comme idée », « l'idée »). */
const COLLE_A_IDEE = /(?:^| )(?:[a-z]*e|un|des|d|du|les|l|mon|ma|mes|ton|ta|tes|son|sa|ses|ces|super|merci)$/;
/** Avant « idée », jamais un nom de projet : « au passage », « franchement ». */
const PAS_UN_LIEU = /^(?:au|en|a|par|sur|dans|pendant|apres|avant|depuis|tant|tu|je|j|on) |ment$/;
/** Un deux-points après l'annonce, neuf mots plus loin au plus, dans la même phrase ; « 18:30 » n'en est pas un. */
const DEUX_POINTS = /^([^:.…!?;\n]{1,80}?)\s*:\s+(?=\S)/;
/** Même suivies d'un deux-points : une expression, une mesure, une liste, une idée déjà gardée. */
const PAS_QUALIFIEE = /^(?:recue|fixe|(?:du|de|d|des) (?:l |la |le |un |mon |ton )?(?:prix|budget|cout|temps|heure|poids|nombre|montant|taille))\b|(?:^| )(?:liste|courses|poubelle)(?: |$)/;

/** « … du coupable », « … assez précise de la panne », « … de ce qu'il veut » : une chose précise. */
const IDEE_DE_CELA = /^(?:(?:assez |tres |plutot |bien )?[a-z]+ )?(?:du|des|d ou|(?:de|d) (?:la|le|les|l|ce|cet|cette|ces|ca|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|votre|leurs?|quoi|qui|comment|pourquoi|combien|quand))(?= |$)/;
/** Une question, dite sans point d'interrogation à la voix : « une idée : on mange quoi », « une idée, qu'est-ce que je cuisine ». */
const QUESTION = /^(?:et )?(?:qu est ce|est ce|quoi|quels?|quelles?|comment|combien|ou est|qui est|a quoi|tu|vous) ?|^(?:on|je|il|elle|ca|nous) .*\b(?:quoi|comment|quand|combien|ou)[ .]*$/;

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

/** Une question posée à Jarvis : « tu proposes quoi ? », « une canne, t'en penses quoi ? ». */
function questionPosee(texte: string): boolean {
  const bouts = texte.split(/[,.;:!…]+\s+/).map((bout) => motsDe(bout).replace(/[^a-z0-9]+/g, ' ').trim());
  const fin = bouts.at(-1) ?? '';
  if (/^(?:et )?(?:tu|t|vous) .*\b(?:quoi|comment|laquelle|lequel|combien)$/.test(fin)) return true;
  return /\?\s*$/.test(texte) && (/^(?:et )?(?:tu|t|vous|ca te|qu en|qu est ce que tu)\b/.test(fin) || QUESTION_AUX_AUTRES.test(bouts[0] ?? ''));
}

/** Après « idée de recette : », ce qui décrit la situation : il en demande une. */
const SITUATION = /^(?:j ai|je suis|je n|on a|on est|nous|il|elle|ils|elles|avec|sans|pour|budget|moins|entre)\b/;

/** « … de rangement : des bacs » : la suite entière est l'idée, qualificatif compris. */
function apresDeuxPoints(reste: string): { texte: string; doute: boolean } | null {
  const coupe = DEUX_POINTS.exec(reste);
  if (!coupe) return null;
  const qualif = sansAccents(coupe[1]!).replace(/[^a-z0-9]+/g, ' ').trim();
  const suite = reste.slice(coupe[0].length);
  if (!qualif || qualif.split(' ').length > 9 || PAS_QUALIFIEE.test(qualif) || questionPosee(suite)) return null;
  const demande = new RegExp(`^(?:(?:de|d|du|des) )?(?:(?:un|une) )?${DEMANDE}`).test(qualif);
  // « Une idée de la panne : la buse », « du coupable : le chat » : il sait de quoi il s'agit, il n'annonce pas une idée.
  if (IDEE_DE_CELA.test(qualif) && !/^pour /.test(qualif)) return { texte: reste.trim(), doute: true };
  return demande && SITUATION.test(motsDe(suite)) ? null : { texte: reste.trim(), doute: demande };
}

/**
 * Ce qui est dit avant l'annonce : sans effet (`deux-points` : s'il y en a un après), à confirmer, ou contraire. `virgule` : une ponctuation le sépare de
 * l'annonce ; `jAi` : l'annonce est « j'ai une idée ».
 */
function avantAnnonce(mots: string, virgule: boolean, jAi: boolean): 'libre' | 'deux-points' | 'doute' | 'non' {
  if (!mots) return 'libre';
  // « Super idée, merci » est un compliment ; « super, idée : … » ouvre la phrase.
  if (!virgule && !jAi && /(?:^| )(?:super|genial|parfait|bien|merci)$/.test(mots)) return 'non';
  if (OUVRE.test(mots)) return 'libre';
  if (ORDRE.test(mots) || readRequest(mots).groups.size) return 'non';
  if (virgule) return 'doute';
  if (/(?:^| )(?:quand|lorsque|si|dont|comme)$/.test(mots)) return 'non';
  // « Je crois que j'ai une idée : … » ; « Paul dit que j'ai une idée : … » se demande.
  if (jAi && /(?:^| )(?:que|qu)$/.test(mots)) return /^je (?:crois|pense|sens|me dis)(?: bien)? que?$/.test(mots) ? 'deux-points' : 'doute';
  if (jAi) return 'doute';
  return NEGATION.test(mots) || AUTRUI.test(mots) || COLLE_A_IDEE.test(mots) ? 'non' : 'doute';
}

/** « Je garde ça dans tes idées ? » : la réponse, si la phrase n'est que ça. `rien` : ni gardée, ni traitée. */
export function reponseAuDoute(said: string): 'oui' | 'non' | 'rien' | null {
  const mots = motsDe(said).replace(/[.…]+/g, ' ').replace(/^(?:euh |ah |ben |bah |jarvis )+/, '').replace(/ +/g, ' ').trim();
  // « Merci » seul ne dit ni oui ni non.
  if (mots !== 'merci' && /^(?:(?:oui|ouais|ok|okay|d accord|vas y|exact|exactement|bien sur|s il te plait|merci|c est ca|(?:garde|note)(?: la| le| ca)?|c est une idee) ?)+$/.test(mots)) return 'oui';
  if (/^(?:non merci|(?:non )?(?:laisse tomber|laisse|oublie|annule|rien))$/.test(mots)) return 'rien';
  return /^(?:non|nan)(?: (?:non|c est pas une idee|ce n est pas une idee|reponds|reponds moi|c est une (?:vraie )?(?:demande|question)))*$/.test(mots) ? 'non' : null;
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
    // « Une idée, vite ! » en demande une.
    /^(?:vite|s il (?:te|vous) plait|stp|svp|allez)[ .]*$/.test(motsDe(texte)) || (/\?\s*$/.test(texte) && QUESTION_AUX_AUTRES.test(motsDe(texte))) || (!/[,.;:!…]\s/.test(texte) && questionPosee(texte)) ? null : { texte, projet };

  /** La phrase entière, à confirmer. */
  const doute = (): IdeeDictee => ({ texte: phrase.original.slice(phrase.map[coupe.offset] ?? 0).trim(), projet: null, doute: true });
  const qualifiee = (reste: string): IdeeDictee | null => {
    const lue = apresDeuxPoints(reste);
    return lue && (lue.doute ? doute() : garder(lue.texte, null));
  };
  /** Un « là » ou un « à » n'est ni un article ni « elle a » : il faut les accents pour le savoir. */
  const simple = (mots: string): string =>
    sansAccents(mots.replace(/(?<![\p{L}])(?:là|à)(?![\p{L}])/giu, ' ')).replace(/[^a-z0-9]+/g, ' ').trim();

  // 0. « VX, idée : … »
  const depuis = phrase.original.slice(phrase.map[debut] ?? 0);
  const avant = PROJET_AVANT.exec(depuis);
  if (avant) {
    const reste = depuis.slice(avant[0].length).trim();
    const nom = sansAccents(avant[1]!).replace(/[^a-z0-9]+/g, ' ').trim();
    if (reste && !PAS_UN_PROJET.test(nom) && !/^(?:idee|une|aucune|pas|bonne|j|c)(?: |$)/.test(nom)) {
      const dit = PAS_UN_NOM.test(nom) ? 'libre' : avantAnnonce(simple(avant[1]!.replace(/^(?:le|la|les|mon|ma|mes)\s+|^l['’]/i, 'x ')), true, false);
      if (dit === 'non') return null;
      // Un seul mot est un nom de projet, sauf s'il ressemble à un ordre (« barbote ») : là, Jarvis demande.
      if (dit === 'doute' && (nom.includes(' ') || nom.endsWith('e')) && !/^\s*pour\s/i.test(avant[0])) return doute();
      return garder(reste, PAS_UN_NOM.test(nom) || PAS_UN_LIEU.test(nom) ? null : avant[1]!);
    }
  }
  // Des mots inconnus avant l'annonce : « à propos, j'ai une idée », « tant qu'on y est, idée ».
  const libre = new RegExp(`^((?:[^ ]+ ){1,10}?)${HESITE}(?=(${J_AI})|(?:${NOTE}|idee)(?: |$))`).exec(plain);
  const inconnus = libre !== null && !new RegExp(`^(?:${J_AI}|${NOTE}|idee)(?: |$)`).test(plain);
  if (inconnus) {
    const dits = phrase.original.slice(phrase.map[debut]!, phrase.map[debut + libre[0].length]!);
    const brut = simple(dits);
    const mots = OUVRE.test(brut) ? brut : `${brut} `.replace(new RegExp(`(?:^|(?<= ))${PETIT} `, 'g'), '').trim();
    const virgule = /[,;.!?…:]\s*(?:(?:euh|bon|ben|alors|donc|du coup|et|voilà)[\s,…]+)*$/i.test(dits);
    const dit = avantAnnonce(mots, virgule, libre[2] !== undefined);
    if (dit === 'non') return null;
    hesite += libre[0].length;
    plain = coupe.text.slice(hesite);
    debut = coupe.offset + hesite;
    const suite = apres(plain.indexOf('idee') + 4);
    const deuxPoints = DEUX_POINTS.test(suite) || /^\s*:/.test(suite);
    if (dit === 'deux-points' && !deuxPoints) return null;
    if (dit === 'doute') {
      // « Il pleut, une idée : on fait quoi » en demande une ; sans deux-points, seul « …, j'ai une idée, … » mérite la question.
      const clair = deuxPoints || (libre[2] !== undefined && virgule && SEPARE.test(suite));
      return !clair || (virgule && plain.startsWith('une idee')) || rienDit(suite.replace(SEPARE, '')) || questionPosee(suite) ? null : doute();
    }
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
    if (!SEPARE.test(reste) && !projetDit(reste)?.separe && DEUX_POINTS.test(reste)) return qualifiee(reste);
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
    if (DEUX_POINTS.test(reste)) return qualifiee(reste);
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
      if (/^(?:une|mon) idee$/.test(plain.slice(0, note)) && QUESTION.test(motsDe(texte))) return /\?\s*$/.test(texte) || /\b(?:quoi|comment|quand|combien|ou)[ .]*$/.test(motsDe(texte)) ? null : doute();
      return texte ? garder(texte, null) : null;
    }
    const pour = projetDit(reste);
    if (pour?.separe && pour.suite) return garder(pour.suite, pour.projet);
    return qualifiee(reste);
  }
  return null;
}
