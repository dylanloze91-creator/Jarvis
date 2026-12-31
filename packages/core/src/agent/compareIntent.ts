import { NOM_DIT_TETE } from '../modeles/fiches.js';
import { looksLikeGoogleIntent } from '../google/intent.js';
import { looksLikeImageIntent } from '../images/intent.js';
import { extractKnowledgeIntent } from '../knowledge/intent.js';
import { isCurrentTrackQuestion } from '../media/currentTrackIntent.js';
import { isMusicIntent } from '../media/playIntent.js';
import { extractPersonalizationIntent } from '../personalization/intent.js';
import { extractSiteBlockIntent } from '../siteblock/intent.js';
import { extractYoutubeUrl } from '../youtube/url.js';
import type { CurrentInfoPlan } from './currentInfo.js';

/**
 * 22 décembre 2026 (téléphone) : « Compare-moi deux alimentations de 1000 W » a reçu, en 1,8 s et
 * sans aucune recherche, « je vous suggère de consulter des sites spécialisés comme NotebookCheck
 * ou PassMark » (qui ne testent pas les alimentations). Aucune règle ne voyait la demande : le
 * cerveau l'envoyait à une équipe qui répondait de mémoire.
 *
 * Décision de l'utilisateur : « compare », « quel est le meilleur », « avant d'acheter » font
 * chercher et comparer pour de vrai, et passent à Qwen 4 (la tête) si c'est un achat. Jamais
 * « va voir tel site ».
 *
 * Règles seules, sans modèle. Dans le doute (mes fichiers, du code, « la meilleure façon de… »),
 * la règle ne dit rien et le chemin d'avant décide.
 */
export interface ComparisonIntent {
  /** `achat` : un produit ou un service à choisir (la tête si elle est là). `comparaison` : le reste. */
  kind: 'achat' | 'comparaison';
  /** Ce qu'on compare, sans la formule de demande (« alimentations de 1000 W »). */
  subject: string;
}

/** `\b` de JavaScript ne connaît que l'ASCII (« é » couperait un mot) : frontières Unicode. */
const WORD_BOUNDARY = String.raw`(?:(?<=[\p{L}\p{N}])(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(?=[\p{L}\p{N}]))`;

function rx(source: string, flags = 'iu'): RegExp {
  return new RegExp(source.replace(/\\b/g, WORD_BOUNDARY), flags);
}

function normalize(prompt: string): string {
  return prompt
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:ok(?:ay)?|dis|hey|bon|alors|euh)[,\s]+/iu, '')
    .replace(/^(?:salut|bonjour|bonsoir|coucou|hello)[,!.\s]+(?=\S)/iu, '')
    .replace(/^jarvis[,:!.\s]*/iu, '')
    .trim();
}

/** « Réfléchis bien, », « prends ton temps et » : à qui la demande s'adresse, pas ce qu'on compare. */
const ADDRESS = String.raw`(?:r[ée]fl[ée]chis(?:[- ]y)? bien|prends (?:bien )?(?:ton|le) temps|avec ta t[êe]te|demande [àa] ta t[êe]te|(?:avec|demande [àa]) ${NOM_DIT_TETE}|s'il te pla[îi]t|stp)`;
const LEAD_IN = rx(String.raw`^(?:${ADDRESS}(?:\s+et\b)?[,:.!\s]*)+`);
const ADDRESS_ANYWHERE = rx(String.raw`[,;]?\s*\b${ADDRESS}\b`, 'giu');

const COMPARE_VERB = rx(
  String.raw`\b(?:compare(?:s|z|r)?(?:[- ](?:moi|nous|les|le|la))?|comparatif|comparaison|vs\.?|versus)\b`,
);
const BEST_QUESTION = rx(
  String.raw`\b(?:quel(?:le)?s? (?:est|sont|serait|seraient) (?:le|la|les) (?:meilleure?s?|mieux)|c'est quoi (?:le|la|les) (?:meilleure?s?|mieux)|(?:le|la|les) meilleure?s? rapport qualit[ée][- ]prix|meilleur rapport qualit[ée][- ]prix)\b`,
);
const WHICH_TO_PICK = rx(
  String.raw`\b(?:lequel|laquelle|lesquels|lesquelles)\b[^.?!]{0,60}\b(?:choisir|prendre|acheter|conseilles?|recommandes?|est (?:le|la) (?:mieux|meilleure?)|vaut le (?:plus|coup))\b|\bquel(?:le)?s?\s+[^.?!]{1,50}?\b(?:choisir|acheter|prendre pour)\b|\bque choisir\b|\bj'h[ée]site entre\b|\b(?:tu me |me )?conseille(?:s|rais)?[- ](?:moi|tu)?\s*(?:un|une|des|quel|quelle|lequel|laquelle)\b`,
);
const BEFORE_BUYING = rx(
  String.raw`\b(?:avant d'acheter|avant que j'ach[èe]te|avant (?:mon|un|l') ?achat|je (?:veux|voudrais|vais|compte|pense|dois|aimerais|souhaite|cherche [àa]) (?:m')?acheter|j'aimerais (?:m')?acheter|pour acheter)\b`,
);

/** « la meilleure façon de… » : un conseil, pas une comparaison de produits. */
const ADVICE_NOT_PRODUCT = rx(
  String.raw`\bmeilleure?s?\s+(?:moyens?|fa[çc]ons?|mani[èe]res?|m[ée]thodes?|moments?|solutions?|choses?|id[ée]es?|options?|r[ée]ponses?|amie?s?|potes?|souvenirs?|strat[ée]gies?|approches?|pratiques?)\b`,
);

/** Mes fichiers, mes mails, du code : les outils du PC ou l'équipe Code, pas une recherche. */
const LOCAL_OBJECT = rx(
  String.raw`\b(?:fichiers?|fichi[ée]s?|dossiers?|documents?|docs?|photos?|captures?|textes?|versions? (?:du|de mon|de ma|de ce)|fonctions?|scripts?|bouts? de code|codes?|classes?|branches?|commits?|mails?|e-?mails?|pdf|tableurs?|feuilles?|onglets?|conversations?|r[ée]ponses? (?:d'avant|pr[ée]c[ée]dentes?))\b`,
);
const ABOUT_JARVIS = rx(String.raw`\b(?:ton|ta|tes)\s+\p{L}+|\btoi[- ]m[êe]me\b`);
const STOCK = rx(String.raw`\b(?:en bourse|la bourse|cours de (?:l'|la |les )?actions?|cac ?40|nasdaq)\b`);
/** La météo garde Open-Meteo ; une explication (« explique-moi la différence… ») n'est pas un achat. */
const WEATHER = rx(String.raw`\b(?:m[ée]t[ée]o|quel temps|temps qu'il fait|temp[ée]ratures?)\b`);
const EXPLAIN_HEAD = rx(String.raw`^(?:(?:peux[- ]tu|tu peux|pourrais[- ]tu)\s+)?(?:m')?expliqu`);

const PURCHASE_WORDS = rx(
  String.raw`\b(?:ach[èe]te\p{L}*|achet\p{L}*|achats?|commander|prix|tarifs?|budget|euros?|moins cher|pas cher|rapport qualit[ée][- ]prix|promos?|promotions?|bons? plans?|vaut le coup|garantie)\b|€`,
);
const PRODUCT_WORDS = rx(
  String.raw`\b(?:alimentations?|alims?|cartes? graphiques?|gpu|processeurs?|cpu|cartes? m[èe]res?|barrettes?|ram|ssd|nvme|disques? durs?|bo[îi]tiers?|ventirads?|watercooling|ventilateurs?|[ée]crans?|moniteurs?|claviers?|souris|casques?|micros?|webcams?|enceintes?|barres? de son|t[ée]l[ée]s?|t[ée]l[ée]viseurs?|tv|t[ée]l[ée]phones?|smartphones?|iphones?|tablettes?|ordinateurs?|ordis?|pc|portables?|laptops?|imprimantes?|filaments?|routeurs?|box|nas|onduleurs?|chargeurs?|batteries?|c[âa]bles?|[ée]couteurs?|montres?|appareils? photo|objectifs?|drones?|consoles?|manettes?|aspirateurs?|robots?|machines? [àa] (?:laver|caf[ée])|lave-(?:linge|vaisselle)|frigos?|r[ée]frig[ée]rateurs?|fours?|micro-ondes|voitures?|pneus?|v[ée]los?|trottinettes?|matelas|chaises?|fauteuils?|bureaux?|perceuses?|visseuses?|outils?|tondeuses?|forfaits?|abonnements?|assurances?|banques?|vpn|h[ée]bergeurs?|mod[èe]les?|marques?|produits?)\b`,
);
const SPEC = rx(String.raw`\d\s*(?:w|watts?|kw|go|gb|to|tb|pouces|hz|mah|mm|cm|kg|litres?|l)\b|\d\s*"`);

const TRAILING = rx(String.raw`(?:\s+(?:avant d'acheter|avant que j'ach[èe]te|avant (?:mon|un|l') ?achat|s'il te pla[îi]t|stp|merci))+\s*$`);
const SUBJECT_HEAD = rx(
  String.raw`^(?:(?:est-ce que )?(?:tu peux|peux[- ]tu|pourrais[- ]tu|tu pourrais)\s+(?:me\s+)?|j(?:e\s+|')(?:voudrais|veux|aimerais)\s+(?:que tu\s+(?:me\s+)?)?|fais[- ](?:moi\s+)?(?:un|une)\s+)?(?:compare(?:s|z|r)?(?:[- ](?:moi|nous))?|comparatif|comparaison|quel(?:le)?s? (?:est|sont|serait|seraient) (?:le|la|les) (?:meilleure?s?|mieux)|c'est quoi (?:le|la|les) (?:meilleure?s?|mieux))\s*(?:(?:de|des|du|d'|entre|sur)\s+)?`,
);
const COUNT_HEAD = rx(String.raw`^(?:deux|trois|quatre|2|3|4|quelques|plusieurs|les|des|ces)\s+(?=\S)`);

/** Ce qu'on compare, sans « réfléchis bien », « compare-moi », « deux » ni « avant d'acheter ». */
function subjectOf(text: string): string {
  let subject = text
    .replace(/[?!.]+$/u, '')
    .replace(TRAILING, '')
    .trim();
  subject = subject.replace(SUBJECT_HEAD, '').replace(COUNT_HEAD, '').trim();
  return (subject || text.replace(/[?!.]+$/u, '').trim()).slice(0, 160);
}

export function detectComparisonIntent(prompt: string): ComparisonIntent | null {
  const whole = normalize(prompt);
  // « Réfléchis bien », « prends ton temps » ne font pas partie de ce qu'on compare.
  const text = whole.replace(LEAD_IN, '').replace(ADDRESS_ANYWHERE, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  // Jamais déroutés : les mêmes garde-fous que la recherche d'actualité.
  if (extractYoutubeUrl(text)) return null;
  if (isMusicIntent(text) || isCurrentTrackQuestion(text) || /\bspotify\b/iu.test(text)) return null;
  if (looksLikeImageIntent(text)) return null;
  if (extractKnowledgeIntent(text) || extractPersonalizationIntent(text) || extractSiteBlockIntent(text)) return null;
  if (looksLikeGoogleIntent(text)) return null;
  if (STOCK.test(text) || ABOUT_JARVIS.test(text) || WEATHER.test(text) || EXPLAIN_HEAD.test(text)) return null;

  const compares = COMPARE_VERB.test(text);
  const best = BEST_QUESTION.test(text);
  const which = WHICH_TO_PICK.test(text);
  const buying = BEFORE_BUYING.test(text);
  if (!compares && !best && !which && !buying) return null;
  if (ADVICE_NOT_PRODUCT.test(text)) return null;

  // « avant d'acheter » ne dit pas quoi : le produit se cherche dans le reste de la phrase.
  const rest = text.replace(new RegExp(BEFORE_BUYING.source, 'giu'), ' ');
  const product = PURCHASE_WORDS.test(rest) || PRODUCT_WORDS.test(rest) || SPEC.test(rest);
  // « Compare ces deux fichiers », « compare mes deux mails », « compare ces fonctions » : pas le web.
  if (LOCAL_OBJECT.test(text) && !PURCHASE_WORDS.test(text)) return null;
  // « avant d'acheter » seul, sans rien à comparer ni à choisir : la règle du travail lourd décide.
  if (buying && !compares && !best && !which && !product) return null;

  return { kind: buying || product ? 'achat' : 'comparaison', subject: subjectOf(text) };
}

/**
 * La recherche faite avant le modèle pour une comparaison : le web d'abord (comparatifs, tests),
 * puis `web_research` sur trois angles (comparatif, tests et avis, prix). Même outil interne que
 * la recherche d'actualité (`web_search_current`), mêmes citations.
 */
export function comparisonSearchPlan(prompt: string, now: Date = new Date()): CurrentInfoPlan | null {
  const intent = detectComparisonIntent(prompt);
  if (!intent) return null;
  const year = now.getFullYear();
  const subject = intent.subject;
  const dated = /(?<!\d)20\d\d(?!\d)/.test(subject) ? subject : `${subject} ${year}`;
  const query = `comparatif ${dated}`.slice(0, 220);
  const researchQueries =
    intent.kind === 'achat'
      ? [query, `meilleur ${dated} test avis`, `${subject} prix`]
      : [query, `${subject} différences avantages inconvénients`, `${subject} avis`];
  return {
    kind: 'compare',
    query,
    newsQuery: subject.slice(0, 220),
    freshness: 'month',
    preferNews: false,
    complex: true,
    researchQueries: [...new Set(researchQueries.map((item) => item.trim().slice(0, 220)).filter(Boolean))],
  };
}

/**
 * Consigne du tour de comparaison (à la place du « PROTOCOLE ACTUALITÉ »). L'utilisateur a reçu
 * « va voir NotebookCheck » : c'est Jarvis qui cherche et qui compare, jamais l'utilisateur.
 */
export const COMPARE_TURN_PROMPT =
  'PROTOCOLE COMPARAISON : Jarvis vient de chercher sur Internet pour cette demande (outils web_search_current et web_research) ; les résultats sont dans les messages des outils. ' +
  "C'est toi qui compares, pas l'utilisateur : ne le renvoie jamais vers un site (« va voir », « consulte », « je te suggère de regarder », « des sites spécialisés comme… »). Un site n'est cité que comme source d'un fait que tu donnes. " +
  'Nomme des modèles précis trouvés dans les résultats (marque et référence), autant que demandé (« deux » = deux), et dis ce qui les distingue : prix constaté, caractéristiques, points forts, points faibles. Termine par celui que tu prendrais et pourquoi, en une phrase. ' +
  "Si un extrait ne suffit pas, lis la page avec fetch_page ou relance web_search avec une requête plus précise avant de répondre. Un prix ou un chiffre absent des résultats : dis que tu ne l'as pas trouvé, ne l'invente pas, et ne réponds pas de mémoire. " +
  "S'il te manque une information pour bien choisir (budget, usage), compare quand même, puis pose une seule question à la fin. Si la recherche n'a rien donné d'utilisable, dis-le en une phrase et propose de chercher autrement (une marque, un budget, un usage) : même dans ce cas, ne conseille aucun site, aucun magasin, aucun « site spécialisé ». N'écris pas de liens.";
