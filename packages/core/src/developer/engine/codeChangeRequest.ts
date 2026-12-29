import { suggestMissionKind, type MissionKind } from './router.js';

/**
 * Tâche 03g : une demande de code écrite simplement, dans le projet « Jarvis ». Des règles, pas de
 * modèle : phrase par phrase, un ordre ou un souhait compte, une question jamais.
 */

const END = String.raw`(?![\p{L}\p{N}_])`;
const START = String.raw`(?<![\p{L}\p{N}_])`;
const LEAD = String.raw`^(?:(?:jarvis|salut|bonjour|coucou|hey|dis|bon|ok|alors|et|puis|ensuite|maintenant|aussi|stp|s['’]il te pla[iî]t|merci de|euh+|heu+|hum+|ben|bah|eh|bien|en fait|du coup|au fait|sinon|tiens|[eé]coute|voil[aà]|enfin|bref|franchement|donc|moi)[\s,.…]+)*`;

/** Impératif (« ajoute », « ajoute-moi ») ou infinitif (« ajouter »). */
const VERB = String.raw`(?:r?ajoute|change|modifie|corrige|r[eé]pare|cr[eé]e|d[eé]veloppe|programme|fabrique|impl[eé]mente|remplace|renomme|supprime|retire|enl[eè]ve|d[eé]place|am[eé]liore|simplifie|affiche|cache|documente|installe|int[eè]gre|augmente|diminue|pr[eé]pare|r[eé]organise|nettoie|optimise|trie|d[eé]coupe|centre|colore)(?:r)?|code(?:r)?(?=(?:[- ]moi)?\s+(?:une?|le|la|les|des|[cç]a|cet|cette|ce)(?![\p{L}]))|(?:agrandi|grossi|[eé]largi|r[eé]tr[eé]ci|arrondi)[sr]|[eé]cri(?:s|re)|construi(?:s|re)|refai(?:s|re)|r[eé][eé]cri(?:s|re)|met(?:s|tre)|r[eé]dui(?:s|re)|ren(?:ds|dre)|fai(?:s|re)`;

const ORDER = new RegExp(`${LEAD}(?:${VERB})${END}`, 'iu');
const ASKED_POLITELY = new RegExp(
  String.raw`${LEAD}(?:est-ce que\s+)?(?:(?:peux|pourrais)[- ]tu|tu (?:peux|pourrais|devrais|dois)|(?:il )?(?:faut|faudrait)|j['’ ]aimerais|je (?:veux|voudrais))\s+(?:(?:pas|bien|vraiment|juste|simplement|aussi)\s+)*(?:me |m['’]|nous |que tu (?:me )?)?(?:${VERB}|ajoutes|changes|modifies|corriges|[eé]crives|fasses|mettes)${END}`,
  'iu',
);
/** « Je veux une boîte à idées », « il manque un bouton ». */
const WISH = new RegExp(
  String.raw`${LEAD}(?:je (?:veux|voudrais|souhaite|souhaiterais)|j['’ ]aimerais|il (?:me |nous )?(?:faut|faudrait|manque)|(?:me |nous )?(?:faut|faudrait|manque)(?=\s+(?:que|qu['’]|une?|des)${END})|j['’]ai besoin|(?:ce|[cç]a) (?:serait (?:bien|cool|pratique|top|g[eé]nial|mieux|super)|m['’]arrangerait)(?=\s+(?:que|qu['’]|si|d['’]avoir|de pouvoir)))\s+(?:(?:avoir|bien|vraiment|juste|simplement|aussi)\s+)*(?:que${END}|si${END}|qu['’]|d['’]|de |une?${END}|des${END}|le${END}|la${END}|les${END}|l['’]|pouvoir${END})`,
  'iu',
);
const WE_COULD = new RegExp(String.raw`${LEAD}on (?:pourrait|peut) avoir (?:une?|des)${END}`, 'iu');
const LAUNCH = new RegExp(`${LEAD}(?:lance|d[eé]marre|commence)(?:[- ]moi)? (?:une|la) mission${END}`, 'iu');
const BROKEN = new RegExp(String.raw`${START}(?:ne (?:marche|fonctionne|r[eé]pond|s['’]ouvre|s['’]affiche)(?:nt)? (?:pas|plus)|(?<!(?:je|tu|on|il|nous) )ne (?:s['’])?(?!reste)\p{L}+ plus|plante|il y a un bug)${END}`, 'iu');

const QUESTION = new RegExp(
  String.raw`${LEAD}(?:qu['’]est|que${END}|qu['’]|quel|quoi${END}|o[uù]${END}|comment${END}|pourquoi${END}|combien${END}|qui${END}|quand${END}|est-ce${END}|c['’]est quoi|[aà] quoi|explique|d[eé]cris|montre|liste|r[eé]sume|dis[- ]moi|y a[- ]t[- ]il|est-il)`,
  'iu',
);
/**
 * Demander des mots, pas du code : « fais-moi un résumé », « j'ai besoin d'aide », « je veux que tu me parles
 * de… ». C'est l'objet du verbe qui compte : « ajoute la liste des rappels » reste une demande de code.
 */
const TO_TALK = new RegExp(
  String.raw`${START}(?:(?:fai|[eé]cri)(?:s|re)|pr[eé]parer?|on (?:pourrait|peut)(?=\s+avoir)|je (?:veux|voudrais|souhaite|souhaiterais)|j['’ ]aimerais|j['’]ai besoin|(?:il )?(?:me |nous )?(?:faut|faudrait|manque)|(?:ce|[cç]a) (?:serait|m['’]arrangerait)(?: (?:bien|cool|pratique|top|g[eé]nial|mieux|super))?)(?:[- ]moi)?\s+(?:(?:bien|vraiment|juste|aussi)\s+)*(?:avoir\s+)?` +
    String.raw`(?:(?:(?:que|si) tu (?:me |m['’])(?:(?:parl|di[st]|expliqu|racont|montr|r[eé]sum|aid)\p{L}*|(?:donn|fass|fais|fer)\p{L}* (?:une?|le|la|les|des|ton|l['’])\s*(?:petite?\s+)?(?:avis|r[eé]sum[eé]|explications?|conseils?|d[eé]tails?|infos?|topo|bilan|liste|point|id[eé]es?|exemples?))|que je (?:comprenne|sache|voie)|(?:de |d['’])?(?:savoir|comprendre|apprendre)|ce (?:que?${END}|qu['’]|qui${END}))|` +
    String.raw`(?:(?:une?|le|la|les|des|du|de|ton|quelques|petite?|bref|courte?)\s+|d['’]|l['’])*(?:aide|r[eé]sum[eé]|liste|explications?|pr[eé]cisions?|d[eé]tails?|infos?|informations?|renseignements?|conseils?|avis|topo|bilan|point(?= sur|\s*[.!]?$)|compte[- ]rendu|r[eé]ponses?|comparaison|analyse)${END})`,
  'iu',
);

const ON_SCREEN = new RegExp(String.raw`(?:[aà] l['’][eé]cran|(?:dans|sur) (?:les r[eé]glages|l['’](?:accueil|onglet|interface)|la (?:page|fen[eê]tre|barre)))${END}`, 'iu');

function sentences(text: string): string[] {
  return (text.match(/[^.!?\n]+(?:\.(?=\S)[^.!?\n]*)*[.!?]?/gu) ?? []).map((part) => part.trim()).filter(Boolean);
}

function asksForChange(sentence: string): boolean {
  if (LAUNCH.test(sentence)) return true;
  const politely = ASKED_POLITELY.test(sentence);
  const clauses = sentence.split(/[,:;]|\s(?:et|puis)\s/iu).map((clause) => clause.trim());
  // « Une liste des rappels à l'écran » se code ; « une liste des rappels » se dit.
  if (/(?<![\p{L}])(?:quoi|comment)\s*[?.!]*$/iu.test(sentence)) return false;
  if (TO_TALK.test(sentence) && !ON_SCREEN.test(sentence)) return clauses.some((clause) => ORDER.test(clause) && !TO_TALK.test(clause));
  if (politely || WE_COULD.test(sentence)) return true;
  if (QUESTION.test(sentence) || sentence.endsWith('?')) return false;
  if (WISH.test(sentence) || BROKEN.test(sentence)) return true;
  return clauses.some((clause) => ORDER.test(clause));
}

/** Vrai si le texte demande de changer le code. Au moins une phrase le demande ; une question seule, jamais. */
export function isCodeChangeRequest(text: string): boolean {
  return text.trim().length >= 10 && sentences(text).some(asksForChange);
}

const NEW_PRODUCT =
  /^(?:je (?:veux|voudrais|souhaiterais)|j['’ ]aimerais|il me faut)\s+(?:une?)\s+(?:petite?\s+|nouve(?:au|lle)\s+)?(?:jeu|appli|application|site|programme)(?![\p{L}\p{N}_])/iu;

/** Un jeu ou une appli à part : jamais dans la copie de Jarvis, mais dans un projet neuf. */
export function isSeparateProduct(text: string): boolean {
  const first = sentences(text)[0] ?? '';
  if (/(?<![\p{L}])jarvis(?![\p{L}])|\b(?:packages|apps)\//iu.test(text)) return false;
  return suggestMissionKind(first) === 'new-project' || NEW_PRODUCT.test(first);
}

/** « Avec une erreur claire si le nom manque » n'est pas une panne ; « j'ai une erreur » en est une. */
function isRepair(sentence: string): boolean {
  if (BROKEN.test(sentence) || /(?<![\p{L}])(?:corrige|r[eé]pare)r?(?![\p{L}])/iu.test(sentence)) return true;
  return /(?<![\p{L}])(?:bugs?|erreurs?)(?![\p{L}])/iu.test(sentence) && !asksForChange(sentence);
}

/** Vrai si la demande est une réparation : la phrase qui demande décide, pas un mot du détail (tâche 03i). */
export function asksForRepair(text: string): boolean {
  return isRepair(sentences(text).find(asksForChange) ?? text);
}

/** Sorte de mission d'une demande dans un projet qui existe : la première phrase décide, pas un mot du détail. */
export function changeMissionKind(text: string): Extract<MissionKind, 'modify' | 'fix' | 'document'> {
  const asked = sentences(text).find(asksForChange) ?? text;
  if (isRepair(asked)) return 'fix';
  return /(?<![\p{L}])(?:documente(?:r|s)?|documentation|readme)(?![\p{L}])/iu.test(asked) ? 'document' : 'modify';
}
