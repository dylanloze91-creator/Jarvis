import { looksLikeSecretText } from '../agent/pcIntents.js';
import { startsWithOrder } from '../agent/plan.js';
import { foldRequest } from '../agent/teamIntents.js';
import { RELATIVE_DAY } from '../history/said.js';
import { redactSecrets } from '../security/redact.js';
import { classifyUtterance, contentTokens, sanitizeWebExtract } from './continuous.js';

/**
 * Ce que l'utilisateur dit de lui, lu **par règles** (outils manquants, lot 5b bis, 25 décembre 2026).
 *
 * Un petit modèle sait dire qu'une phrase est durable, il ne sait pas la récrire sans l'abîmer. Une fiche
 * est donc toujours faite des mots de l'utilisateur, tels quels ou coupés ici :
 * - `facts` : une forme courante (« mon chien s'appelle Rex », « j'habite à Nantes »), lue sans modèle ;
 * - `rest` : une affirmation propre que ces règles ne savent pas lire ; le cerveau dira seulement si elle
 *   est durable (`autoMemory.ts`), jamais comment l'écrire ;
 * - `plain` : le message ne fait que raconter. Ni demande, ni question, ni plainte.
 *
 * Tout le reste (demande, texte dicté ou collé, propos rapportés, secret, humeur, moment) n'est ni lu ni
 * montré à un modèle.
 */
export interface SaidFact {
  /** De quoi ça parle : « Âge de mon fils ». */
  subject: string;
  /** Les mots de l'utilisateur : « huit ans ». */
  value: string;
}

export interface SaidRest extends SaidFact {
  /** La proposition entière, telle que dite. */
  text: string;
}

export interface Telling {
  facts: SaidFact[];
  rest: SaidRest[];
  plain: boolean;
}

/* ------------------------------------------------------------------ */
/* Une affirmation de l'utilisateur, encore vraie demain ?             */
/* ------------------------------------------------------------------ */

const SENTENCE = /(?<=[.!?;…])\s+|\n+/u;
const CLAUSE = /\s*[,:]\s+|\s+(?:et|mais|car|donc|parce qu[e'’])\s+(?=(?:je|j['’]|on|mon|ma|mes|notre|nos|il|elle|ils|elles|c['’]est|le|la|les)(?![\p{L}]))/iu;
/** « … aux arachides, aux noix et au lait », « … Tom, Léa et Max » : la suite d'une liste, pas une proposition. */
const LISTED = /^(?:(?:\p{Lu}[\p{L}-]+|(?:aux?|des|du|les?|la|l['’])\s?[\p{L}-]+)(?:\s+et\s+(?:\p{Lu}[\p{L}-]+|(?:aux?|des|du|les?|la|l['’])\s?[\p{L}-]+))?)[.!]?$/u;
/** « J'habite à Rennes, près du parc » : la fin de la même proposition. */
const COMPLEMENT = /^(?:à|au|aux|en|dans|chez|près|avec|sur|rue|avenue|depuis)\s(?!.*(?<![\p{L}])(?:je|j['’]|tu|il|elle|on|nous|vous|ils|elles|c['’]est|mon|ma|mes)(?![\p{L}])).{2,40}$/iu;
/** « J'ai une moto, une Yamaha » : ce que c'est, dit autrement. Quatre mots au plus, aucun verbe. */
const APPOSITION = /^(?:une?|des) (?!(?:peu|jour|fois|soir|matin|vrai|vraie|horreur|bonheur|merveille)(?![a-z]))[a-z\d-]+(?: (?!(?:qui|que|est|a|et|avec|pour)(?![a-z]))[a-z\d'-]+){0,3}[.!]?$/u;
/** Un texte collé ou dicté : trop long, trop de lignes, ou des en-têtes de message. */
const MAX_SAID = 500;
const PASTED = /^\s*(?:de|from|objet|subject|a|to|envoye|date)\s*:.+\n/mu;
/** Après ces mots, ce qui suit est écrit pour quelqu'un, ou par quelqu'un. */
const DICTATES =
  /(?:^|[^a-z])(?:ecris|ecrire|redige|rediger|reponds|repondre|envoie|envoyer|dis|dire|note|noter|traduis|traduire|repete|annonce|demande|corrige|reformule|resume|lis|previens|dicte|copie|ajoute|rappelle)(?![a-z])/u;
const GIVES_TEXT =
  /(?:^|[^a-z])(?:voici|voila|c'est) (?:le|la|un|une|mon|ma|son|sa|ce qu)[^.!?]*(?:mail|message|texte|article|lettre|sms|post|annonce|page|extrait|paragraphe|description|notice|courrier)(?![a-z])/u;
const REPORTED =
  /(?:^|[^a-z])(?:(?:a|ont|avait|avaient) (?:dit|ecrit|raconte|repondu|explique|demande|pretendu)|(?:dit|disait|disent|ecrit|pretend|affirme|raconte|repond) (?:que|qu'|:)|d'apres|selon|il parait|parait-il|soi-disant)(?![a-z])/u;
const MADE_UP =
  /(?:^|[^a-z])(?:imagine|imaginons|suppose|supposons|admettons|mettons que|si (?:j'|je|on|tu|mon|ma|mes|c'etait)|par exemple|personnage|jeu de role|blague|plaisante|pour rire|dans (?:le|mon|ce) (?:film|livre|roman|jeu|reve))(?![a-z])/u;
const QUESTION =
  /\?\s*$|^(?:et |mais |alors |dis,? )?(?:est-ce|qu'est|c'est quoi|c'est qui|qui (?:est|a|sont|peut)|que (?:faire|penses)|comment|pourquoi|combien|ou (?:est|sont|se|j'ai|je)|quand est|as-tu|es-tu|peux-tu|penses-tu|sais-tu|connais-tu|tu (?:sais|connais|penses|crois|as|peux|pourrais|te souviens)|t'as)(?![a-z])/u;
const ASKING = /(?<!n'importe )(?<![a-z])(?:quoi|combien|pourquoi|comment|quel(?:le)?s?)(?![a-z])(?! que)| (?:ou|qui|quand)[ .!]*$/u;
const TASTE = /(?:^|[^a-z])(?:aime|adore|deteste|prefere|kiffe|supporte)(?:nt|s|z)?(?![a-z])/u;
const WEATHER =
  /(?:^|[^a-z])(?:meteo|pleut|pleuvoir|pleuvait|pluie|neige|soleil|orages?|canicule|verglas|degres|il (?:fait|faisait|va faire) (?:tres |trop |super |un peu )?(?:chaud|froid|beau|moche|gris|bon|doux|frais|nuit|jour|\d|un temps))(?![a-z])/u;
/** Le moment même : fatigué, en route, « je cherche mes clés ». */
const MOMENT = new RegExp(
  '(?:^|[^a-z])(?:' +
    [
      "en ce moment|la maintenant|tout de suite|pour l'instant|pour le moment|cette fois|ce week-?end|ce mois-ci|cette annee",
      '(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine|mois) prochaine?',
      "(?:je suis|je me sens|on est) (?:tres |trop |un peu |vraiment |super |deja |encore |bien )*(?:fatiguee?|crevee?|ko|malade|enervee?|contente?|triste|stressee?|pressee?|en retard|en avance|la|prete?|de retour|rentree?|dehors|au lit|debout|occupee?|en (?:voiture|route|reunion|train|pause|vacances)|d'accord|sure?|desolee?|perdue?)",
      "j'ai (?:tres |trop |super |encore |pas |plus )*(?:faim|soif|froid|chaud|sommeil|mal|la flemme|fini|termine|le temps|compris|oublie|perdu|besoin|envie|hate|peur)",
      "j'ai (?:plus|trop|assez|plein|beaucoup) d",
      "je (?:n'|ne )?(?:pars|arrive|rentre|reviens|sors|m'en vais|reflechis|cherche|regarde|mange|vais|viens|suis en train|te|t'|crois|pense|sais pas|sais|m'ennuie|trouve|retrouve|comprends|vois|entends|dois|devrais)",
      "(?:on|nous) (?:doit|devrait|devons|va|allons)|il faut|il faudrait",
    ].join('|') +
    ')(?![a-z])',
  'u',
);
const DAYS = 'lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche';
const BARE_DAY = new RegExp(`(?<!(?:^|[^a-z])(?:le|les|chaque|du|au|et|ou|des) )(?<![a-z])(?:${DAYS})(?![a-z])|(?<![a-z])(?:${DAYS}) (?:\\d|premier)`, 'u');
/** Une habitude reste vraie : « je vais nager tous les mardis ». */
const HABIT = new RegExp(`(?:^|[^a-z])(?:tous les|toutes les|chaque(?! fois)|toujours|souvent|d'habitude|jamais|depuis|le (?:${DAYS}|matin|soir|midi|week-?end)|les (?:${DAYS}|jours|week-?ends?)s?)(?![a-z])`, 'u');
const SECRET_WORDS =
  /(?:^|[^a-z])(?:mots? de passe|mdp|password|code (?:pin|secret|wifi|wi-fi|d'acces|(?:de |du )?(?:la |l'|ma |mon )?(?:porte|portail|immeuble|alarme|carte|coffre|entree|telephone))|digicode|cles? (?:api|wifi|wi-fi|de securite)|jeton|token|iban|rib|numero de (?:carte|compte|securite sociale|secu)|carte bancaire|cryptogramme|identifiants?)(?![a-z])/u;
/** Une consigne pour Jarvis se dit, elle ne s'apprend pas toute seule. */
const FOR_JARVIS =
  /(?:^|[^a-z])(?:jarvis|tu|toi|te|t'[a-z]+|ton|ta|tes|vous|votre|vos|(?:ne )?(?:me )?demande(?:s|r)? (?:plus|pas|jamais)|sans (?:me |m')?(?:demander|confirmer|prevenir)|sans (?:confirmation|carte|accord)|confirmations?)(?![a-z])|^(?!(?:je|j'|on|nous|mon|ma|mes|notre|nos)(?![a-z])).*(?:desormais|dorenavant|a l'avenir|a partir de maintenant)(?![a-z])/u;
/** Ce qui ne se comprend qu'avec ce qui précède : la fiche seule ne voudrait rien dire. */
const DEICTIC = /(?:^|[^a-z'-])(?:ca|cela|ceci|ici|ce(?! sont| printemps)|cet(?! ete| hiver| automne)|cette|ces|celui|celle|ceux)(?![a-z])|^(?:je|on|nous) (?:ne |n')?(?:l'|(?:le|la|les|lui|leur|y|en) )|^j'(?:en|y) /u;
/** Un ordre que `startsWithOrder` ne connaît pas : sur la mémoire, sur une recette, « appelle-la… ». */
const MORE_ORDERS = /^(?:(?:oui|non|ok|d'accord|bon|alors)[ ,]+)*(?:(?:oublie|appelle|nomme|garde|retiens|memorise|laisse|attends|ecoute|utilise|refais|reponds)(?![a-z])|[a-z]+-(?:le|la|les|moi|lui|leur|toi|en|y)(?![a-z]))/u;

/** Une clé, un code, un mot de passe : la phrase entière est laissée de côté. */
export function holdsSecret(text: string): boolean {
  return SECRET_WORDS.test(foldRequest(text)) || redactSecrets(text) !== text || text.split(/\s+/u).some((word) => looksLikeSecretText(word.replace(/^\p{L}{1,2}['’]|[.,;:!?]+$/gu, '')));
}

/* ------------------------------------------------------------------ */
/* Des mots, sans perdre ceux de l'utilisateur                         */
/* ------------------------------------------------------------------ */

/** Minuscules, sans accent, une lettre pour une lettre : une place dans `flat` est la même dans la phrase. */
function flat(text: string): string {
  let out = '';
  for (const char of text) {
    const plain = /[’‘`]/u.test(char) ? "'" : /\s/u.test(char) ? ' ' : char.normalize('NFD').charAt(0).toLowerCase();
    out += plain.length === char.length ? plain : char;
  }
  return out;
}

interface Said {
  text: string;
  plain: string;
}

const LEADING =
  /^(?:(?:bon|ben|bah|alors|eh|he|hey|oh|ah|euh+|salut|bonjour|bonsoir|coucou|oui|ouais|au fait|sinon|en fait|du coup|d'ailleurs|a propos|pour info(?:rmation)?|juste pour info|tu sais(?: quoi)?|sache que|figure-toi que|je t'informe que|je te signale que|je te dis que|comme (?:tu sais|je te disais)|pour que tu saches|moi|nous|de mon cote|et|mais|desormais(?=,? (?:je|j'|on|mon|ma|mes))|maintenant(?=,? (?:je|j'|on|mon|ma|mes))|jarvis)[ ,:!.…]+)+/u;
const TRAILING = /[ ,]+(?:au fait|tu sais|tu vois|hein|voila|en fait|d'ailleurs|du coup|pour info(?:rmation)?|maintenant|desormais|a present|actuellement|jarvis|moi)$/u;

/** La phrase sans ses mots de remplissage ni sa ponctuation de fin. */
function said(text: string): Said {
  let clean = text.normalize('NFC').replace(/\s+/gu, ' ').trim().replace(/[\s.!;:,…]+$/u, '');
  clean = clean.slice(LEADING.exec(`${flat(clean)} `)?.[0].length ?? 0);
  for (let end = TRAILING.exec(flat(clean)); end; end = TRAILING.exec(flat(clean))) clean = clean.slice(0, end.index);
  return { text: clean, plain: flat(clean) };
}

/** Une forme, et ses morceaux dans les mots de l'utilisateur. */
function shape({ text, plain }: Said, pattern: RegExp): ((name: string) => string) | null {
  const found = pattern.exec(plain);
  if (!found) return null;
  return (name) => {
    const at = found.indices?.groups?.[name];
    return at ? text.slice(at[0], at[1]).trim() : '';
  };
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const proper = (text: string): boolean => /^\p{Lu}/u.test(text);
const form = (pattern: string): RegExp => new RegExp(`^${pattern}$`, 'du');

/* ------------------------------------------------------------------ */
/* Les mots des formes                                                 */
/* ------------------------------------------------------------------ */

const FAMILY =
  '(?:(?:petits?|petites?|grands?|grandes?|beaux?|belles?|demi)[- ])?(?:s(?:oe|œ)urs?|freres?|meres?|peres?|parents?|maman|papa|mamie|papi|papy|fils|filles?|gars|enfants?|femme|mari|conjointe?|epouse|epoux|copine|copain|compagne|compagnon|cousine?s?|oncles?|tantes?|neveux?|nieces?|jumeaux|jumelles)';
const OTHERS = '(?:amie?s?|collegues?|voisine?s?|patron(?:ne)?|chef(?:fe)?|associee?s?|cliente?s?|colocs?|colocataires?)';
const PERSON = `(?:${FAMILY}|(?:meilleure? )?${OTHERS})`;
const ANIMAL = '(?:chiens?|chiennes?|chiots?|chats?|chattes?|chatons?|lapins?|hamsters?|perroquets?|perruches?|canaris?|poissons?|poules?|chevaux|cheval|juments?|poneys?|tortues?|cochons? d.inde|furets?|serpents?|lezards?|gecko|anes?|chevres?|moutons?|oiseaux?|animaux|animal)';
const BEING = new RegExp(`^${`(?:${PERSON}|${ANIMAL})`}$`, 'u');
const THING =
  '(?:voitures?|motos?|scooters?|mobylette|velos?|trottinettes?|camion(?:nette)?|van|fourgon|camping-car|caravane|remorque|tracteur|bateau|voilier|kayak|piscine|spa|jacuzzi|jardin|potager|terrasse|veranda|balcon|garage|atelier|cave|maison|appartement|appart|chalet|terrain|cheminee|poele|barbecue|imprimantes?|tablettes?|telephones?|iphone|ipad|smartphone|montre connectee|ordinateurs?|ordi|pc|mac|macbook|ecrans?|console|playstation|ps[45]|switch|xbox|camera|appareil photo|carte graphique|videoprojecteur|tele(?:vision)?|enceintes?|platine|guitares?|basse|piano|clavier|batterie|violon|saxophone|trompette|robot(?: (?:tondeuse|aspirateur|cuiseur))?|drones?|machine a coudre|tondeuse|perceuse|scie|four a pain)';
const JOB =
  "(?:infirmi(?:er|ere)|medecin|chirurgien(?:ne)?|dentiste|kine(?:sitherapeute)?|osteo(?:pathe)?|pharmacien(?:ne)?|aide[- ]soignante?|sage[- ]femme|psy(?:chologue)?|veterinaire|opticien(?:ne)?|ambulanci(?:er|ere)|pompi(?:er|ere)|polici(?:er|ere)|gendarme|militaire|avocate?|notaire|juriste|comptable|prof(?:esseure?)?|enseignante?|instit(?:uteur|utrice)?|educat(?:eur|rice)|format(?:eur|rice)|cuisini(?:er|ere)|chef(?:fe)? (?:de|d')|serveu(?:r|se)|barman|boulang(?:er|ere)|patissi(?:er|ere)|bouch(?:er|ere)|coiffeu(?:r|se)|estheticienne|macon|plombi(?:er|ere)|electricien(?:ne)?|menuisi(?:er|ere)|charpenti(?:er|ere)|couvreur|peintre|carreleur|chauffagiste|soudeu(?:r|se)|mecanicien(?:ne)?|mecano|garagiste|carrossi(?:er|ere)|chauffeu(?:r|se)|routi(?:er|ere)|livreu(?:r|se)|facteur|factrice|conduct(?:eur|rice)|cheminote?|pilote|agricult(?:eur|rice)|eleveu(?:r|se)|maraich(?:er|ere)|jardini(?:er|ere)|paysagiste|fleuriste|vendeu(?:r|se)|commerciale?|caissi(?:er|ere)|magasini(?:er|ere)|logisticien(?:ne)?|secretaire|assistante?|developpeu(?:r|se)|informaticien(?:ne)?|programmeu(?:r|se)|ingenieure?|technicien(?:ne)?|architecte|graphiste|designer|photographe|journaliste|ecrivaine?|traduct(?:eur|rice)|musicien(?:ne)?|artiste|tatoueu(?:r|se)|comedien(?:ne)?|act(?:eur|rice)|consultante?|banqui(?:er|ere)|assureur|ouvri(?:er|ere)|artisane?|entrepreneu(?:r|se)|chercheu(?:r|se)|biologiste|chimiste|fonctionnaire|gardien(?:ne)?|vigile|steward|hotesse|coach|monit(?:eur|rice)|nounou)";
const LANGUAGE =
  "(?:l')?(?:francais|anglais|espagnol|italien|allemand|portugais|arabe|chinois|mandarin|japonais|russe|neerlandais|polonais|turc|grec|roumain|catalan|breton|basque|occitan|corse|creole|kabyle|hebreu|hindi|coreen|suedois|danois|norvegien|ukrainien|latin|langue des signes)";
const NUMERAL =
  '(?:\\d{1,3}|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cent)';
const AGE = `${NUMERAL}(?:(?:-| |, | et |-et-)${NUMERAL})* (?:ans?|mois|semaines)(?: et demie?)?`;
const FREQUENCY = `(?:tous les|toutes les|chaque(?! fois)|(?:le|les) (?:${DAYS}|matin|soir|midi|week-?end)s?(?! \\d)|(?:une|deux|trois|quatre|cinq|\\d+) fois par)(?![a-z])`;

const WORD = "[\\p{L}\\d][\\p{L}\\d'.-]*";
const MINE = '(?:mon|ma|mes|notre|nos)';
/** « Mon chien », « mon site de voyage », « le chien de mon frère ». */
const WHO = `(?<who>${MINE} ${WORD}(?: ${WORD}){0,4}?|(?:le |la |les |l')${WORD}(?: ${WORD}){0,2}? de ${MINE} ${WORD}(?: ${WORD}){0,2}?)`;
const HE = '(?:,? (?:il|elle|ils|elles))?';
const ME = "(?:je |j'|on |nous )";
const STILL = '(?: (?:maintenant|desormais|a present|actuellement|toujours|aussi|bien|donc|vraiment))?';

/** « Mon chien qui aboie… », « ma femme et moi… » : ce n'est pas un simple nom. */
const NOT_A_NAME = /(?:^|[ '])(?:qui|que|quand|si|avec|sans|pour|dans|sur|est|sont|ont|ne|pas|plus|et|ou|se|ca|je|tu|il|elle)(?![a-z])|(?:c|n|s|j|qu)'/u;
/** Ce qui change toute la journée, ou ne parle que d'une affaire en cours. */
const FLEETING =
  /^(?:(?:petite?|grande?|gros(?:se)?|seule?|prochaine?|derni(?:er|ere)|premi(?:er|ere)|nouvelle?|nouveau|autre)s? )?(?:problemes?|soucis?|questions?|avis|idees?|impression|buts?|reponse|demande|rendez-vous|rdv|tour|trucs?|choix|erreurs?|fautes?|messages?|mails?|textes?|fichiers?|dossiers?|documents?|images?|photos?|panier|commande|colis|train|vol|avion|bus|taxi|reunion|entretien|examen|score|resultats?|journee|semaine|week-?end|matinee|soiree|nuit|repas|dejeuner|diner|humeur|moral|etat|doute|creneau|appel|minuteur|reveil|alarme|rappel|liste)(?![a-z])/u;
const nounOf = (who: string): string => flat(who).replace(/^(?:mon|ma|mes|notre|nos|le|la|les) |^l'/u, '');
const namable = (who: string): boolean => !NOT_A_NAME.test(nounOf(who)) && !FLEETING.test(nounOf(who));

/** « Fils », « Chien de mon frère ». */
const labelOf = (who: string): string => capital(who.replace(/^(?:mon|ma|mes|notre|nos|le|la|les)\s+|^l['’]/iu, ''));
/** « de mon fils », « du chien de mon frère ». */
const ofWho = (who: string): string => {
  const low = who.charAt(0).toLowerCase() + who.slice(1);
  return ` ${low.replace(/^le /u, 'du ').replace(/^les /u, 'des ').replace(/^(?=la |l['’]|mon|ma|mes|notre|nos)/u, 'de ')}`;
};
const about = (label: string, who: string): string => (who ? `${label}${ofWho(who)}` : label);
const isBeing = (who: string): boolean => BEING.test(nounOf(who));
/** « fils », « meilleur ami », « chien » : quelqu'un, sans « mon ». */
export const isBeingName = (name: string): boolean => BEING.test(name);

/* ------------------------------------------------------------------ */
/* Les formes lues sans modèle                                         */
/* ------------------------------------------------------------------ */

const NAMES = form(`${WHO}${HE} (?:s'appel+(?:e|ent)|se nomme(?:nt)?)${STILL} (?<v>.+)`);
const MY_NAME = form(`je m'appel+e${STILL} (?<v>.+)`);
const APART = form(`(?<who>(?:mon|ma|notre) (?:${PERSON}|${ANIMAL})),? (?<n>${WORD}),? (?<rest>(?:a|est|s'appelle|habite|vit|travaille|bosse|aime|adore|deteste|fait|parle|va|joue|n'aime|ne) .+)`);
const AGES = form(`(?:(?<me>j'ai)|${WHO}${HE} (?:a|ont|vient d'avoir|viennent d'avoir))${STILL} (?<v>${AGE})`);
const BORN = form(`(?:je suis|${WHO}${HE} (?:est|sont)) ne(?:e|s|es)? (?<v>(?:le|en|a|au|aux|dans|un|\\d).+)`);
const TASTES = form(
  `(?:je |j')(?<no>ne |n')?(?<verb>aime|adore|deteste|prefere|kiffe|supporte)(?: (?:vraiment|toujours))?(?<not> pas du tout| pas trop| pas| plus)?(?: (?:bien|beaucoup|vraiment|surtout|enormement|trop))? (?<v>.+)`,
);
/** « Je mange pas de porc », « je bois plus d'alcool » avec son « ne » : sans lui, « je mange plus de fruits » dit le contraire. */
const GOES_WITHOUT = form("(?:je |on )(?:(?<verb>mange|bois|boit|fume) pas|(?:ne |n')(?<verb2>mange|bois|boit|fume) (?:pas|plus)) (?:du tout )?(?:de |d')(?<v>(?!(?:trop|plus|moins)(?![a-z])).+)");
const HORROR = form("(?:j'ai horreur|je suis fan|je suis une? (?:grande? )?fan) (?<v>(?:de |d'|du |des ).+)");
const LIVES = form(`(?:${ME}|${WHO}${HE} )(?:habit(?:e|ent|ons)|vi[st]|vivent|vivons|log(?:e|ent|eons))${STILL} (?<v>.+)`);
const MOVED = form(`(?:j'ai|on a|nous avons) demenage (?<v>(?:a|en|au|aux|dans|pres d\\S*) .+?)(?: (?:le mois|l'an|l'annee|la semaine|il y a|en \\d|cet|cette|depuis|pour) .*)?`);
const HOME = /(?:^|[^a-z])(?:maison|appart(?:ement)?|studio|loft|ferme|chalet|peniche|immeuble|pavillon|duplex|villa|caravane|roulotte|etage|rez-de-chaussee)(?![a-z])/u;
const PLACE = /^(?:a |en |au |aux |pres d|dans |sur |chez |rue |avenue |place |le |la |l')/u;
const WORKS = form(`(?:je |${WHO}${HE} )(?:travaill(?:e|ent)|boss(?:e|ent))${STILL} (?<v>(?:de nuit|a domicile|a mi-temps|a temps (?:plein|partiel))(?: .+)?|(?:chez|pour|dans|comme|au|en|a) .+)`);
const IS_AT = form(`je suis${STILL} (?<v>chez .+)`);
const ABOUT_WORK = /(?:^|[^a-z])(?:travail|boulot|job|poste|embauchee?|boite|entreprise|employeur|emploi)(?![a-z])/u;
const IS = form(`(?:(?<me>je suis)|${WHO}(?:,? (?:c'est|ce sont)|${HE} (?:est|sont)))${STILL} (?<v>.+)`);
const COPULA = form(`${WHO},? (?<it>c'est|ce sont|est|sont)${STILL} (?<v>.+)`);
const REVERSED = form(`(?<v>(?:(?:le |la )?(?:docteure?|dr|monsieur|madame|maitre) )?${WORD}(?: ${WORD}){0,2}?) (?:c'est|est) (?<who>(?:mon|ma|notre) ${WORD}(?: ${WORD}){0,3})`);
const HAS = form(`(?:j'ai|on a|nous avons)${STILL}(?: (?:achete|adopte))? (?<v>(?<one>un|une|deux|trois|quatre|cinq|six|\\d+|plusieurs|des) (?:(?:vieux|vieille|vieil|nouveau|nouvelle|nouvel|petite?s?|grande?s?|gros(?:se)?s?|beaux?|belles?|jeunes?|autres?) )*(?<noun>${FAMILY}|${ANIMAL}|${THING})(?![a-z]).*)`);
const NAMED_IN = /(?: qui)? (?:s'appel+(?:e|ent)|nomme(?:e|s|es)?|appele(?:e|s|es)?) (?<n>.+)$/du;
const SPEAKS = form(`(?:je |on |${WHO}${HE} )parle(?:nt)?(?<v>(?: (?:couramment|tres bien|bien|un peu|aussi|meme))* ${LANGUAGE}(?![a-z]).*)`);
const PRACTISES = form(
  `(?:je |on |${WHO}${HE} )(?:fais|fait|font|pratique(?:nt)?|joue(?:nt)?) (?:du |de la |de l'|des |au |aux |a la |a l'|le |la |l')(?<what>${WORD}(?: ${WORD}){0,2}?) (?<v>(?:${FREQUENCY}|souvent|depuis (?:\\d|un|une|deux|trois|quatre|cinq|dix|mes|l')).*)`,
);
const REGULAR = form(`(?:${ME}|${WHO} )(?<v>.*(?:${FREQUENCY}|(?<![a-z])(?:jamais|souvent|d'habitude)(?![a-z])).*)`);
/** « Mon frère habite à Nantes et travaille chez Renault » : le même sujet, deux fois. */
const SAME_SUBJECT = form(
  `(?<who>je |j'|on |${MINE} ${WORD}(?: ${WORD}){0,3}? )(?<one>(?:habite|vi[st]|travaille|bosse|parle|aime|adore|deteste|joue|fai[st]|a|ai|est|suis|s'appelle|m'appelle) .+?) et (?<two>(?:(?:j')?(?:habite|vi[st]|travaille|bosse|parle|aime|adore|deteste|joue|fai[st]|suis|s'appelle|est ne[es]*|n'aime|ne supporte) |a (?:${AGE})).*)`,
);

/** Ce que quelqu'un est, et qui dure : « je suis gaucher », « ma sœur est infirmière ». */
const TRAITS: readonly { label: string; what: RegExp }[] = [
  { label: 'Allergie', what: /^allergique (?<v>(?:a|au|aux) .+)$/du },
  { label: 'Intolérance', what: /^intolerante? (?<v>(?:a|au|aux) .+)$/du },
  { label: 'Régime', what: /^(?<v>(?:vegetarien(?:ne)?|vegane?|vegetalien(?:ne)?|pescetarien(?:ne)?|flexitarien(?:ne)?)s?(?: .+)?)$/du },
  { label: 'Main', what: /^(?<v>(?:gauch(?:er|ere)|droiti(?:er|ere)|ambidextre)(?: .+)?)$/du },
  { label: 'Santé', what: /^(?<v>(?:diabetique|asthmatique|epileptique|daltonien(?:ne)?|myope|sourde?|malentendante?|malvoyante?|dyslexique|migraineu(?:x|se)|c(?:oe|œ)liaque)(?: .+)?)$/du },
  { label: 'Situation de famille', what: /^(?<v>(?:marie|divorce|celibataire|pacse|veuf|veuve|fiance)e?(?: .+)?)$/du },
  { label: 'Situation', what: /^(?<v>(?:(?:a la )?retraitee?|a la retraite|etudiante?|au chomage|a mon compte|independante?|freelance|auto-entrepreneu(?:r|se)|en (?:cd[id]|alternance|apprentissage)|apprentie?)(?: .+)?)$/du },
  { label: 'Métier', what: new RegExp(`^(?:une? )?(?<v>(?:(?:ancien(?:ne)?|jeune) )?${JOB}(?:s)?(?![a-z]).*)$`, 'du') },
];

/** Après « mon X c'est », ce n'est pas la réponse à « c'est quoi, mon X ? ». */
const NOT_AN_ANSWER =
  /^(?:un peu|que |qu'|pour |parce|quand |comme |moi|toi|lui|elle|eux|bon|bien|mieux|pareil|fini|nul|trop|tres |vraiment|pas |plus |jamais|(?:le|la|les) (?:meilleure?s?|pires?|plus|moins|meme|seule?|premiere?|derniere?)|n'importe|celui|celle|tout|tous|mon |ma |mes )/u;
const NOMINAL = new RegExp(`^(?:une?|des|les?|la|l'|du|de la|${NUMERAL}|docteure?|dr|monsieur|madame|maitre)(?![a-z])`, 'u');
/** « Paul est mon frère », pas « ici c'est ma maison ». */
const NOT_SOMEONE = /^(?:y|ca|l[ae]s?|l'|ici|lui|elles?|ils?|eux|ce|cette|voila|voici|oui|non|moi|toi|tout|rien|personne|je|on|tu|nous|vous|qui|quoi|noel|paques|m[ao]n?|mes|une?)(?![a-z])/u;
const isSomeone = (text: string): boolean => {
  const name = text.replace(/^(?:l[ea] )?(?:docteure?|dr|monsieur|madame|ma[iî]tre) /iu, '');
  return proper(name) && !NOT_SOMEONE.test(flat(name));
};

type Owner = { who: string; she: boolean; many: boolean } | null;

interface Reading {
  kind: 'fact' | 'rest' | 'change' | 'event' | 'no';
  facts: SaidFact[];
  rest: SaidRest[];
  owner?: Owner;
}

const ownerOf = (who: string): Owner => ({
  who,
  she: /^(?:ma|la) /u.test(flat(who)) || /^(?:mon|notre|l') ?(?:amie|epouse|associee|assistante|ex-femme|s(?:oe|œ)ur|fille|mere|femme|voiture)(?![a-z])/u.test(flat(who)),
  many: /^(?:mes|nos|les) /u.test(flat(who)),
});
const factOf = (subject: string, value: string, owner?: string): Reading | null => {
  const clean = value.replace(/^[\s,:]+|[\s,;:.!]+$/gu, '');
  const plain = flat(clean);
  if (!clean || NOTHING.test(plain) || clean.length > 160) return null;
  return { kind: 'fact', facts: [{ subject, value: clean }], rest: [], ...(owner ? { owner: ownerOf(owner) } : {}) };
};
/** « Rien », « aucun », « non » : ce n'est pas une information. */
export const NOTHING = /^(?:rien|aucune?s?|neant|non|oui|n'importe(?: quoi)?|personne|nulle part)(?![a-z])/u;

const HABITUAL = 'Habitude';

/** Une forme courante, sans modèle ; `null` : aucune ne va. */
function readShape(clause: Said, whole: string): Reading | null {
  const name = shape(clause, NAMES);
  if (name) {
    const who = name('who');
    return namable(who) && name('v').split(' ').length <= 7 && !/^(?:comme|pas|plus|autrement)(?![a-z])/u.test(flat(name('v'))) ? factOf(labelOf(who), name('v'), who) : null;
  }
  const mine = shape(clause, MY_NAME);
  if (mine) return mine('v').split(' ').length <= 4 ? factOf('Nom', mine('v')) : null;

  const born = shape(clause, BORN);
  if (born && (!born('who') || namable(born('who')))) return factOf(about('Naissance', born('who')), born('v'), born('who') || undefined);

  const age = shape(clause, AGES);
  if (age && (age('me') || namable(age('who')))) return factOf(about('Âge', age('who')), age('v'), age('who') || undefined);

  const taste = shape(clause, TASTES);
  if (taste) return readTaste(taste);
  const without = shape(clause, GOES_WITHOUT);
  // « Je mange pas de dessert ce soir » : le moment est déjà écarté par `readTelling`.
  if (without) return factOf(`Ne ${flat(without('verb') || without('verb2')).replace(/s$/u, 't')} pas`, without('v'));
  const horror = shape(clause, HORROR);
  if (horror) return factOf(/horreur/u.test(clause.plain) ? 'A horreur' : 'Fan', horror('v'));

  const moved = shape(clause, MOVED);
  if (moved) return factOf('Lieu de vie', moved('v'));
  const lives = shape(clause, LIVES);
  if (lives && (!lives('who') || namable(lives('who')))) {
    const value = lives('v');
    const label = HOME.test(flat(value)) ? 'Logement' : PLACE.test(flat(value)) || proper(value) ? 'Lieu de vie' : null;
    return label ? factOf(about(label, lives('who')), value, lives('who') || undefined) : null;
  }
  const works = shape(clause, WORKS);
  if (works && (!works('who') || namable(works('who')))) {
    const value = works('v');
    const job = /^comme /u.test(flat(value));
    return factOf(about(job ? 'Métier' : 'Travail', works('who')), job ? value.slice(6) : value, works('who') || undefined);
  }
  const speaks = shape(clause, SPEAKS);
  if (speaks && (!speaks('who') || namable(speaks('who')))) return factOf(about('Langue', speaks('who')), speaks('v'), speaks('who') || undefined);
  const at = shape(clause, IS_AT);
  // « Je suis chez Paul » : le moment. « J'ai changé de travail, je suis chez Citroën » : le travail.
  if (at) return ABOUT_WORK.test(whole) ? factOf('Travail', at('v')) : null;

  const is = shape(clause, IS);
  if (is && (is('me') || namable(is('who')))) {
    const value = is('v');
    for (const { label, what } of TRAITS) {
      const trait = shape({ text: value, plain: flat(value) }, what);
      if (trait) return factOf(about(label, is('who')), trait('v'), is('who') || undefined);
    }
  }
  const copula = shape(clause, COPULA);
  if (copula && namable(copula('who'))) {
    const [who, value] = [copula('who'), copula('v')];
    const plain = flat(value);
    const answers = NOMINAL.test(plain) || /^\d/u.test(value) || proper(value) || (/^c/u.test(flat(copula('it'))) && /(?:prefere|favori|fetiche)/u.test(nounOf(who)));
    return answers && !NOT_AN_ANSWER.test(plain) ? factOf(labelOf(who), value, who) : null;
  }
  const reversed = shape(clause, REVERSED);
  if (reversed && namable(reversed('who')) && isSomeone(reversed('v'))) return factOf(labelOf(reversed('who')), reversed('v').replace(/^L(?=[ea] )/u, 'l'), reversed('who'));
  const has = shape(clause, HAS);
  if (has) {
    const [value, noun, one] = [has('v'), has('noun'), flat(has('one'))];
    const called = NAMED_IN.exec(flat(value));
    const owner = one === 'un' ? `mon ${noun}` : one === 'une' ? `ma ${noun}` : `mes ${noun}`;
    if (called?.indices?.groups?.n) return factOf(capital(noun), value.slice(...called.indices.groups.n), owner);
    const label = new RegExp(`^${FAMILY}$`, 'u').test(flat(noun)) ? 'Famille' : new RegExp(`^${ANIMAL}$`, 'u').test(flat(noun)) ? 'Animal' : 'Possède';
    return factOf(label, value, owner);
  }
  const practises = shape(clause, PRACTISES);
  if (practises && (!practises('who') || isBeing(practises('who')))) return factOf(about(capital(practises('what')), practises('who')), practises('v'), practises('who') || undefined);
  const regular = shape(clause, REGULAR);
  // « Mon PC plante tous les soirs » n'est pas une habitude, c'est une plainte.
  if (regular && !PAST_ME.test(clause.text) && (!regular('who') || (isBeing(regular('who')) && !PAST.test(clause.text)))) {
    return factOf(about(HABITUAL, regular('who')), regular('who') ? regular('v') : clause.text, regular('who') || undefined);
  }
  return null;
}

function readTaste(taste: (name: string) => string): Reading | null {
  const value = taste('v');
  const verb = flat(taste('verb'));
  const no = Boolean(taste('no') || taste('not'));
  // « J'aime bien », « j'aime pas la deuxième », « j'adore quand… » : un avis sur ce qui vient d'être dit.
  if (/^(?:qu'?|que |quand |comme |comment |mieux|les deux|(?:le|la|les) (?:deuxieme|troisieme|premiere?|derniere?|bleue?|rouge|verte?|noire?)s?$|faire$|tout$|rien)/u.test(flat(value))) return null;
  if (!/^(?:les?|la|l'|du|de la|de l'|des|une?|mon|ma|mes|d'|de) ?/u.test(flat(value)) && !/^[\p{L}-]+(?:er|ir|re|oir)(?![\p{L}])/u.test(flat(value)) && !proper(value)) return null;
  if (verb === 'supporte' && !no) return null;
  const said = { aime: 'Aime', adore: 'Adore', deteste: 'Déteste', prefere: 'Préfère', kiffe: 'Aime', supporte: 'Supporte' }[verb]!;
  const label = no ? (verb === 'supporte' ? 'Ne supporte pas' : verb === 'aime' || verb === 'adore' || verb === 'kiffe' ? 'N’aime pas' : null) : said;
  return label ? factOf(label, value) : null;
}

/* ------------------------------------------------------------------ */
/* Ce qui est fini, passager, ou dit de quelqu'un sans rien apprendre  */
/* ------------------------------------------------------------------ */

const ADVERBS = '(?:(?:enfin|d[ée]j[àa]|encore|bien|vraiment|pas|jamais|tous|toutes|tout|trop|tr[èe]s|juste|aussi|plus|un peu)\\s+)*';
const PARTICIPLE =
  '(?:[\\p{L}-]{2,}(?:é|ée|és|ées)|fini(?:e?s?)|parti(?:e?s?)|sorti(?:e?s?)|(?:re)?venu(?:e?s?)|re[çc]u(?:e?s?)|perdu(?:e?s?)|v(?:end)?u(?:e?s?)|lu|bu|morte?s?|ouverte?s?|pris(?:e?s?)|mis(?:e?s?)|dit|[ée]crit|fait(?:e?s?)|eu|plu|couru|rendu(?:e?s?)|descendu(?:e?s?)|devenu(?:e?s?)|choisi|r[ée]ussi|dormi|servi|cass[ée]e?s?|fum[ée])';
/** « Le livreur est passé », « la réunion a duré trois heures ». */
const PAST = new RegExp(`(?:^|\\s)(?:(?:a|ont|est|sont|s['’]est|se sont)\\s+${ADVERBS}${PARTICIPLE}|(?:[ée]tait|[ée]taient|avait|avaient|a [ée]t[ée]|ont [ée]t[ée]))(?![\\p{L}])`, 'iu');
/** Le récit d'une chose finie : « le concert était génial », « mon collègue est passé ». Un état (« la porte est ouverte ») n'en est pas un. */
const EVENT = /(?:^| )(?:etait|etaient|(?:a|ont) (?:\S+ )?(?:dure|gagne|perdu|adore|pleure|dormi|ri|chante|couru)|(?:est|sont) (?:(?:enfin|deja|bien|juste|vite) )?(?:passe|arrive|venu|revenu|parti|rentre|sorti|tombe|mort|decede)(?:e|s|es)?|(?:s'est|se sont) (?:tres |super )?(?:bien|mal) passee?s?)(?![a-z])/u;
const PAST_ME = new RegExp(`^(?:j['’](?:ai|avais|[ée]tais)|je (?:suis|me suis|viens d)|on (?:a|est|s['’]est|avait|[ée]tait)|nous (?:avons|sommes))\\s*['’]?\\s*${ADVERBS}(?:${PARTICIPLE}|(?:de|d['’]))(?![\\p{L}])|^(?:j['’](?:avais|[ée]tais)|on (?:avait|[ée]tait))(?![\\p{L}])`, 'iu');
/** Fait une fois, encore vrai : le cerveau dira. */
const LASTS = /^(?:j'ai|on a|nous avons) (?:arrete|appris|etudie|grandi|vecu|fonde|cree|herite)(?![a-z])/u;
/** Ce qui accompagne une nouvelle : « j'ai changé de travail », « j'ai vendu la Clio ». */
const CHANGES = /^(?:(?:j'ai|on a|nous avons) (?:enfin |aussi )?(?:change d|vendu|quitte|demenage|rendu|donne|resilie|achete|adopte|recu)|(?:je viens|on vient) (?:de|d') ?(?:changer|vendre|quitter|demenager|acheter|adopter)|(?:je me suis|on s'est) (?:marie|separe|pacse|installe)e?s?)/u;
const PASSING =
  /(?:^|[^a-z])(?:suis|est|sont|es)(?: (?:tres|trop|un peu|vraiment|encore|deja|toujours|bien|tout|toute|completement|a moitie|presque|souvent))*(?: (?:malades?|fatiguee?s?|crevee?s?|dechargee?s?|en panne|en rade|cassee?s?|pleine?s?|vides?|mouillee?s?|seche?s?|chaude?s?|froide?s?|sales?|propres?|prete?s?|finie?s?|terminee?s?|ouverte?s?|fermee?s?|en (?:retard|avance|route|cours|reunion|vacances|greve|charge|pause)|occupee?s?|contente?s?|tristes?|enervee?s?|absente?s?|presente?s?|la|dehors|partie?s?|perdue?s?|bloquee?s?|lente?s?|eteinte?s?|allumee?s?|branchee?s?|connectee?s?|introuvables?|mortes?|morte?|kaput|hs)(?![a-z])| (?:a|au|aux|en|chez|dans|sur|avec|sous) )|(?:^|[^a-z])(?:rame|plante|bugue|bug|deconne|marche (?:pas|plus|mal)|en panne|trop)(?![a-z])|(?:^|[^a-z])(?:n')?(?:a|ai|ont|avons) plus (?:de |d')/u;
/** Les choses de Jarvis et du PC : « le son était trop fort » demande quelque chose. */
const HIS_THINGS = /(?:^|[^a-z])(?:son|volume|musique|pc|ordi(?:nateur)?|ecran|enceintes?|fichiers?|dossiers?|page|site|imprimante|wi-?fi|internet|minuteur|reveil|alarme|rappel|liste|reponse|meteo|image|morceau|chanson|playlist|programme|application|appli)(?![a-z])/u;
const HAS_FLEETING = /^(?:j'ai|on a|nous avons) (?:(?:un|une|des|du|de la|mon|ma|mes|deux|trois|le|la) )?(?:(?:petite?|gros(?:se)?|grande?|autre) )?(?:problemes?|soucis?|questions?|idees?|doutes?|messages?|mails?|rendez-vous|rdv|reunions?|entretiens?|examens?|trucs?|choses?|courses?|travail|boulot|factures?|colis|appels?|retard|mal|chance|raison|tort|envie|besoin|temps|place|fichiers?|dossiers?|documents?|photos?|images?)(?![a-z])/u;
const WANTS = /^(?:je|on|nous) (?:(?:ne |n')?(?:veu[xt]|voudrai[st]|voulons|aimerai[st]|souhaite(?:rai[st])?)|compt(?:e|ons)|envisag(?:e|eons) d|prevoi[st]|projett?(?:e|ons) d|reve)/u;
const PROJECT = form("(?:je|on|nous) (?:veu[xt]|voudrai[st]|voulons|aimerai[st]|souhaite(?:rai[st])?|compt(?:e|ons)|envisag(?:e|eons)|prevoi[st]|projett?(?:e|ons)|reve)(?: bien| aussi)? (?:de |d')?(?<v>(?!ecouter|entendre|mettre|voir|revoir|savoir|lancer|ouvrir|fermer|jouer|dormir|manger|boire|partir|aller|sortir|rentrer|etre|avoir|te |t'|que )[\\p{L}-]+(?:er|ir|re|oir) .+)");
const STARTS_AS_TOLD = /^(?:(?:je|on|nous|mon|ma|mes|notre|nos)(?![a-z])|j')/u;
/** « On verra », « je mettrai le casque » : rien n'est encore vrai. */
const LATER = /^(?:je |j'|on |nous )(?:ne |n'|me |m'|se |s'|nous )?[a-z]+r(?:ai|a|ons|ais|ait|ions)(?![a-z])/u;
const VERB = "(?:a|ont|est|sont|(?:aim|ador|detest|prefer|jou|mang|pes|mesur|fonctionn|march|cout|port|roul|fum|collectionn|support|consomm|dur|commenc|ferm|ouvr)(?:e|ent)|fait|font|va|vont|dort|dorment|veut|peut|sait|boit|finit|ne|n'[\\p{L}]+|se|s'[\\p{L}]+)";
const DOES = form(`${WHO} (?<v>(?:(?:est|sont) (?<state>.+)|${VERB} .+))`);

function restOf(clause: Said): SaidRest | null {
  const { text, plain } = clause;
  // « Camille aime le jazz », « le rover pèse trois kilos » : quelqu'un ou quelque chose, puis un verbe.
  if (!STARTS_AS_TOLD.test(plain) && !((isSomeone(text) || /^(?:l[ea]s? |l')/u.test(plain)) && new RegExp(`^(?:l[ea]s? |l')?${WORD}(?: ${WORD}){0,2}? ${VERB} `, 'u').test(plain))) return null;
  const project = shape(clause, PROJECT);
  if (project) return { text, subject: 'Projet', value: project('v') };
  // « J'aime bien la deuxième », « on verra » : un avis sur l'instant, rien de vrai demain.
  if (LATER.test(plain) || TASTES.test(plain)) return null;
  if (WANTS.test(plain) || HAS_FLEETING.test(plain) || PASSING.test(plain) || (new RegExp(`^${MINE} `, 'u').test(plain) && FLEETING.test(nounOf(text)))) return null;
  if (!LASTS.test(plain) && (PAST_ME.test(text) || PAST.test(text))) return null;
  const does = shape(clause, DOES);
  if (does && NOT_A_NAME.test(nounOf(does('who')))) return { text, subject: 'À savoir', value: text };
  if (does && !namable(does('who'))) return null;
  if (does) return { text, subject: labelOf(does('who')), value: does('state') || does('v') };
  // Un groupe de mots sans verbe ne se tient pas tout seul.
  return plain.split(' ').length >= 3 && (new Set(contentTokens(text)).size >= 2 || /^je (?:ne )?suis /u.test(plain)) ? { text, subject: 'À savoir', value: text } : null;
}

const NONE: Reading = { kind: 'no', facts: [], rest: [] };

/** Une proposition propre : ce qu'on y lit, dans l'ordre des certitudes. */
function readClause(clause: Said, whole: string, owner: Owner): Reading {
  const { text, plain } = clause;
  const pronoun = /^(?:(il|elle|ils|elles) |(c'est) (?=une? ))/u.exec(plain);
  if (pronoun) {
    // « Mon chien s'appelle Rex, il a trois ans » : « il », c'est le chien.
    if (!owner || (pronoun[1] && (owner.many ? !/s$/u.test(pronoun[1]) : pronoun[1] !== (owner.she ? 'elle' : 'il')))) return NONE;
    const again = said(`${owner.who} ${pronoun[1] ? text.slice(pronoun[0].length) : text}`);
    const read = readClause(again, whole, null);
    return read.kind === 'rest' ? NONE : { ...read, owner: read.owner ?? owner };
  }
  const both = shape(clause, SAME_SUBJECT);
  if (both) {
    const who = both('who');
    const two = both('two').replace(/^j['’]/iu, '');
    const start = /^j/u.test(flat(who)) ? (/^[aeiouyh]/u.test(flat(two)) ? 'j’' : 'je ') : `${who} `;
    const first = said(`${/^j'/u.test(flat(who)) ? 'j’' : `${who} `}${both('one')}`);
    const reads = [readClause(first, whole, null), readClause(said(`${start}${two}`), whole, null)];
    if (reads.every((read) => read.kind === 'fact')) return { kind: 'fact', facts: reads.flatMap((read) => read.facts), rest: [], owner: reads[0]!.owner ?? null };
  }
  const apart = shape(clause, APART);
  if (apart && proper(apart('n')) && !/^(?:s|n)'/u.test(flat(apart('n')))) {
    const after = readClause(said(`${apart('who')} ${apart('rest')}`), whole, null);
    return { kind: 'fact', facts: [{ subject: labelOf(apart('who')), value: apart('n') }, ...after.facts], rest: after.rest, owner: ownerOf(apart('who')) };
  }
  const read = DEICTIC.test(plain) ? null : readShape(clause, whole);
  if (read) return read;
  if (CHANGES.test(plain)) return { kind: 'change', facts: [], rest: [] };
  if (/^(?:le|la|les|l'|mon|ma|mes|notre|nos|ce|cette|cet|ces)(?![a-z])/u.test(plain) && EVENT.test(plain) && !HIS_THINGS.test(plain)) return { kind: 'event', facts: [], rest: [] };
  const rest = DEICTIC.test(plain) ? null : restOf(clause);
  return rest && !NOTHING.test(flat(rest.value)) ? { kind: 'rest', facts: [], rest: [rest] } : NONE;
}

/** Les propositions d'une phrase ; une liste (« Tom, Léa et Max ») reste entière. */
function partsOf(sentence: string): string[] {
  // « Mon anniversaire, c'est le 12 avril », « mon frère, Paul, habite… » : une seule proposition.
  const joined = sentence
    .replace(/((?:^|[,:]\s+|\s(?:et|mais)\s)(?:(?:mon|ma|mes|notre|nos)\s+)([\p{L}'’-]+(?:\s+[\p{L}'’-]+){0,3})),\s+(?=(?:c['’]est|ce sont|ils?|elles?)(?![\p{L}]))/giu, (all: string, before: string, name: string) =>
      NOT_A_NAME.test(flat(name)) || new RegExp(`(?:^| )${VERB}(?: |$)`, 'u').test(flat(name)) ? all : `${before} `,
    )
    .replace(/((?:[Mm]on|[Mm]a|[Nn]otre)\s+[\p{L}-]+),\s+(\p{Lu}[\p{L}-]+),\s+(?=\p{Ll})/gu, '$1 $2 ');
  const out: string[] = [];
  for (const part of joined.split(CLAUSE).filter((piece) => piece?.trim())) {
    if (out.length && (LISTED.test(part.trim()) || COMPLEMENT.test(part.trim()) || (APPOSITION.test(flat(part.trim())) && !FLEETING.test(nounOf(part.trim().replace(/^(?:une?|des)\s+/iu, 'ma '))) && HAS.test(said(out.at(-1)!).plain)))) out[out.length - 1] += `, ${part.trim()}`;
    else out.push(part.trim());
  }
  return out;
}

const EMPTY: Telling = { facts: [], rest: [], plain: false };

/** Ce que l'utilisateur affirme de lui, de ses proches ou de ses affaires. */
export function readTelling(message: string): Telling {
  const text = message.trim();
  if (!text || text.length > MAX_SAID || text.split('\n').length > 3 || text.startsWith('/')) return EMPTY;
  const whole = flat(text);
  if (PASTED.test(text.split('\n').map(flat).join('\n')) || holdsSecret(text) || sanitizeWebExtract(text).ignoredInstructions) return EMPTY;
  // « Retiens que… », « Non, … » : déjà rangées par les règles de `continuous.ts`.
  if (classifyUtterance(text) !== 'one-off') return EMPTY;
  const out: Telling = { facts: [], rest: [], plain: true };
  let owner: Owner = null;
  let told = false;
  /** Une demande, une question, ou quelque chose qu'aucune règle ne suit. */
  let other = false;
  /** Tout ce qui suit est un texte : dicté ou collé. */
  let given = false;
  for (const sentence of text.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' ').split(SENTENCE)) {
    const asked = QUESTION.test(foldRequest(sentence));
    let reported = false;
    const parts = partsOf(sentence);
    for (const [index, part] of parts.entries()) {
      const clause = said(part);
      if (!clause.text) continue;
      const plain = foldRequest(part);
      const order = startsWithOrder(part) || MORE_ORDERS.test(plain);
      if (GIVES_TEXT.test(plain) || (order && DICTATES.test(plain))) given = true;
      if (REPORTED.test(plain)) reported = true;
      const lasting = HABIT.test(plain);
      const clean =
        !given &&
        !reported &&
        !order &&
        // « Mon chien Rex a trois ans, il peut manger du chocolat ? » : le début reste une affirmation.
        !(asked && (index === parts.length - 1 || QUESTION.test(plain))) &&
        !ASKING.test(plain) &&
        !MADE_UP.test(plain) &&
        !FOR_JARVIS.test(clause.plain) &&
        !RELATIVE_DAY.test(plain) &&
        (!BARE_DAY.test(plain) || (lasting && !new RegExp(`(?:${DAYS}) (?:\\d|premier)`, 'u').test(plain))) &&
        (!WEATHER.test(plain) || TASTE.test(plain)) &&
        (!MOMENT.test(GOES_WITHOUT.test(clause.plain) ? clause.plain.replace(/^(?:je|on) (?:ne |n')?mange /u, '') : clause.plain) || lasting);
      const read: Reading = clean ? readClause(clause, whole, owner) : NONE;
      out.facts.push(...read.facts);
      out.rest.push(...read.rest);
      if (read.owner !== undefined) owner = read.owner;
      // « J'ai changé de travail hier » : le jour ne retire rien au récit.
      const change = !clean && !given && !reported && !order && !asked && CHANGES.test(clause.plain);
      if (read.kind === 'fact' || read.kind === 'event') told = true;
      else if (read.kind !== 'change' && !change) out.plain = false;
      if (read.kind === 'no' && !change) other = true;
    }
  }
  // Dans une demande, « j'ai jamais les bonnes » ou « la batterie passe pas » n'est que sa raison.
  if (other) return { facts: out.facts.filter((fact) => !fact.subject.startsWith(HABITUAL)), rest: [], plain: false };
  out.plain &&= told;
  return out;
}

/* ------------------------------------------------------------------ */
/* Raconter ce que fait ou dit quelqu'un d'autre (carte 04o)           */
/* ------------------------------------------------------------------ */

const LEAD_IN_TOLD =
  "(?:(?:et|mais|puis|alors|bon|bref|sinon|tiens|au fait|du coup|en plus|hier(?: soir)?|ce matin|l'autre jour|d'habitude|en general|apparemment|franchement|meme|pourtant|la|en ce moment)[ ,]+)*";
/** Quelqu'un d'autre, en sujet : un proche, « le chien de mon voisin », « quelqu'un ». Une catégorie de mots, pas des phrases. */
const SOMEBODY = `(?:(?:mon|ma|mes|notre|nos|son|sa|ses|leurs?|le|la|les|un|une|des|ce|cet|cette|ces) (?:[a-z-]+ )?${PERSON}|l'(?:[a-z-]+ )?${PERSON}|(?:(?:le|la|les|un|une) |l')[a-z-]+ (?:de |d')(?:mon|ma|mes|notre|nos) (?:[a-z-]+ )?${PERSON}|untel|unetelle|quelqu'un|un (?:type|mec|monsieur|homme)|une dame|les gens|tout le monde)`;
const SOMEBODY_STARTS = new RegExp(`^${LEAD_IN_TOLD}${SOMEBODY}(?![a-z])`, 'u');
/** « …, il met deux réveils », « …, elle les annule » : la suite, une fois quelqu'un nommé. */
const GOES_ON = new RegExp(`^${LEAD_IN_TOLD}(?:il|elle|ils|elles|lui|eux|qui)(?![a-z])`, 'u');
const IMPERSONAL = new RegExp(`^${LEAD_IN_TOLD}il (?:faut|faudrait|pleut|neige|y a|fait|reste|manque|s'agit|parait|semble|est (?:\\d|temps|l'heure|tard|tot))(?![a-z])`, 'u');
const ME_STARTS = new RegExp(`^${LEAD_IN_TOLD}(?:(?:je|on|nous)(?![a-z])|j')`, 'u');
/** « m'a dit de… », « j'ai dit à… » : ce qui suit est rapporté, ce n'est pas dit à Jarvis. */
const TOLD_TO =
  /(?:^|[^a-z])(?:m'|nous |lui |leur )(?:a|ont|avait|avaient) (?:dit|demande|conseille|ordonne|suggere|repete|crie|ecrit|rappele|propose|lance|sorti)(?![a-z])|(?:^|[^a-z])j'(?:ai|avais) (?:dit|demande|conseille|repete|ecrit|propose) (?:a|au|aux)(?![a-z])/u;
/** Ce qu'il veut, ou ce qu'un proche veut maintenant, peut être une demande : dans le doute, le chemin d'avant. */
const WISHED =
  /(?<![a-z])(?:veut|veulent|voudrai(?:t|ent)|aimerai(?:t|ent)|souhaite(?:nt)?|(?:a|ont|ai|avons) (?:besoin|envie)|il (?:faut|faudrait)|n'oublie|pense a|pensez a|s'il te plait|s'il vous plait|stp|svp|merci de)(?![a-z])/u;
/**
 * « Mon patron veut que je supprime mes fichiers » : ce qu'un autre attend **de lui**, pas de Jarvis. Mesuré par le
 * testeur : la phrase partait à l'équipe Fichiers, qui demandait dans quel dossier.
 */
const WANTED_OF_ME = /(?<![a-z])(?:veut|veulent|voudrai(?:t|ent)|aimerai(?:t|ent)|souhaite(?:nt)?|exige(?:nt)?|demande(?:nt)?|attend(?:ent)?|insiste(?:nt)? pour) (?:que|qu')\s?(?:je|j')(?![a-z])/u;
/** « …, tu te rends compte », « tu vois le genre » : il prend Jarvis à témoin, il ne lui demande rien. */
const TAKES_AS_WITNESS = /^(?:non mais |et |mais )?(?:tu te rends compte|tu (?:vois|sais|imagines|comprends|realises) (?:le genre|un peu|ca|le truc|le delire)|tu (?:imagines|realises)|t'imagines|tu parles|figure[- ]toi|je te jure|j'te jure)$/u;
/** « rappelle-le-moi », « dis-lui » : un ordre, même sans virgule devant (à la voix). */
const ORDER_INSIDE = /(?<![a-z-])[a-z]+-(?:(?:le|la|les)-)?(?:moi|toi|lui|leur|nous)(?![a-z])/u;
/** Après ces mots, un verbe n'est pas un ordre : « il met », « une note », « de lancer ». */
const NOT_AN_ORDER_AFTER =
  /^(?:il|elle|ils|elles|on|qui|que|et|ou|ne|n'|se|s'|me|m'|lui|leur|y|en|a|ont|est|sont|de|d'|du|des|pour|sans|va|vont|peut|doit|sait|un|une|le|la|les|l'|sa|son|ses|mon|ma|mes|ce|cette|ces|deux|trois|quatre|cinq|\d+|toujours|jamais|souvent|encore|deja|tout|tous)$/u;
/** « tous les matins », « depuis lundi » : un complément entre deux virgules. */
const WHEN_ONLY =
  /^(?:tous les|toutes les|chaque|le (?:matin|soir|week-end|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)|la (?:nuit|semaine)|d'habitude|en general|depuis|pendant|avant|apres|quand|a chaque fois|parfois|souvent|toujours|jamais)(?![a-z])/u;
/** « ma mère, elle, annule… » : la reprise du sujet n'est pas une proposition. */
const TAKEN_UP = /\s*,\s*(?:elle|lui|il|eux|elles)\s*,\s*/giu;
/** « m'a dit : éteins la lumière » : ce qui suit les deux-points est ce qu'on lui a dit. */
const SAID_AFTER_COLON = /((?:dit|demand[ée]|r[ée]p[ée]t[ée]|cri[ée]|[ée]crit|r[ée]pondu|lanc[ée]|sorti|fait)\s*):\s.*$/iu;

/** Un ordre plus loin dans la proposition, sans virgule : « mon frère arrive à 18 heures mets un rappel ». */
function orderFurtherOn(plain: string, from: number): boolean {
  const words = plain.split(' ').filter(Boolean);
  for (let index = Math.max(from, 1); index < words.length - 1; index += 1) {
    if (NOT_AN_ORDER_AFTER.test(words[index - 1]!)) continue;
    if (startsWithOrder(words.slice(index).join(' '))) return true;
  }
  return false;
}

/**
 * « Mon voisin se lève à 4 heures, il met deux réveils », « ma mère, elle, annule toujours ses rappels »,
 * « Paul m'a dit d'éteindre » : l'utilisateur raconte ce que fait ou dit quelqu'un d'autre. Il ne demande rien :
 * aucun réveil ne part, et rien n'est refusé. Se lit sur la forme de chaque proposition (qui en est le sujet, à qui
 * la parole s'adresse), jamais sur une liste de phrases. Au moindre doute (un ordre, une question, « tu », une
 * envie, une proposition que personne ne reconnaît), faux : le chemin d'avant.
 * « Mon frère arrive à 18 heures, rappelle-le-moi » reste une demande.
 */
export function tellsOfOthers(message: string): boolean {
  const text = message.trim();
  if (!text || text.length > MAX_SAID || text.includes('\n') || text.startsWith('/') || holdsSecret(text)) return false;
  if (classifyUtterance(text) !== 'one-off') return false;
  let someone = false;
  const pieces = text.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' ').split(SENTENCE).flatMap((one) => one.split(CLAUSE));
  // « Ma femme veut que je mette un minuteur » peut être une demande : ce n'est un récit que s'il prend Jarvis à témoin.
  const witness = pieces.some((one) => TAKES_AS_WITNESS.test(foldRequest(one).replace(/[.!…]+$/u, '').trim()));
  for (const raw of text.replace(/«[^»]*»|"[^"]*"|“[^”]*”/gu, ' ').replace(TAKEN_UP, ' ').split(SENTENCE)) {
    const sentence = raw.replace(SAID_AFTER_COLON, '$1').trim();
    if (!sentence) continue;
    if (QUESTION.test(foldRequest(sentence))) return false;
    for (const part of sentence.split(CLAUSE)) {
      const plain = foldRequest(part).replace(/[.!…]+$/u, '').trim();
      if (!plain) continue;
      if (startsWithOrder(part) || MORE_ORDERS.test(plain) || ORDER_INSIDE.test(plain)) return false;
      if (TAKES_AS_WITNESS.test(plain)) continue;
      const ofMe = witness && WANTED_OF_ME.test(plain);
      if (FOR_JARVIS.test(plain) || ASKING.test(plain) || (WISHED.test(plain) && !ofMe) || MADE_UP.test(plain) || WANTS.test(plain)) return false;
      const told = ofMe || TOLD_TO.test(plain) || REPORTED.test(plain);
      const other = SOMEBODY_STARTS.exec(plain);
      if (other) {
        // Le premier verbe après le sujet est le sien (« ma mère annule… ») ; un autre, plus loin, serait un ordre.
        if (!told && orderFurtherOn(plain, other[0].split(' ').length + 3)) return false;
        someone = true;
      } else if (told) someone = true;
      else if (GOES_ON.test(plain) && !IMPERSONAL.test(plain)) {
        if (!someone || orderFurtherOn(plain, 4)) return false;
      } else if (ME_STARTS.test(plain)) {
        if (orderFurtherOn(plain, 4)) return false;
      } else if (!(someone && WHEN_ONLY.test(plain) && plain.split(' ').length <= 5)) return false;
    }
  }
  return someone;
}
