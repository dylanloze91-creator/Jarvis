import { suggestMissionKind, type MissionKind } from './router.js';

/**
 * Tâche 03g : une demande de code écrite simplement, dans le projet « Jarvis ». Des règles, pas de
 * modèle : phrase par phrase, un ordre ou un souhait compte, une question jamais.
 */

const END = String.raw`(?![\p{L}\p{N}_])`;
const START = String.raw`(?<![\p{L}\p{N}_])`;
const LEAD = String.raw`^(?:(?:jarvis|bon|ok|alors|et|puis|ensuite|maintenant|aussi|stp|s['’]il te pla[iî]t|merci de)[\s,]+)*`;

/** Impératif (« ajoute », « ajoute-moi ») ou infinitif (« ajouter »). */
const VERB = String.raw`(?:ajoute|change|modifie|corrige|r[eé]pare|cr[eé]e|code|d[eé]veloppe|programme|fabrique|impl[eé]mente|remplace|renomme|supprime|retire|enl[eè]ve|d[eé]place|am[eé]liore|simplifie|affiche|cache|documente|installe|int[eè]gre|augmente|diminue|pr[eé]pare)(?:r)?|[eé]cri(?:s|re)|construi(?:s|re)|refai(?:s|re)|r[eé][eé]cri(?:s|re)|met(?:s|tre)|r[eé]dui(?:s|re)|ren(?:ds|dre)|fai(?:s|re)`;

const ORDER = new RegExp(`${LEAD}(?:${VERB})${END}`, 'iu');
const ASKED_POLITELY = new RegExp(
  String.raw`${LEAD}(?:est-ce que\s+)?(?:(?:peux|pourrais)[- ]tu|tu (?:peux|pourrais|devrais|dois)|il (?:faut|faudrait)|j['’ ]aimerais|je (?:veux|voudrais))\s+(?:me |m['’]|nous |que tu (?:me )?)?(?:${VERB}|ajoutes|changes|modifies|corriges|[eé]crives|fasses|mettes)${END}`,
  'iu',
);
/** « Je veux une boîte à idées », « il manque un bouton ». */
const WISH = new RegExp(
  String.raw`${LEAD}(?:je (?:veux|voudrais|souhaite|souhaiterais)|j['’ ]aimerais|il (?:me |nous )?(?:faut|faudrait|manque)|j['’]ai besoin)\s+(?:avoir\s+|bien\s+)?(?:que${END}|qu['’]|d['’]|de |une?${END}|des${END}|le${END}|la${END}|les${END}|l['’]|pouvoir${END})`,
  'iu',
);
const LAUNCH = new RegExp(`${LEAD}(?:lance|d[eé]marre|commence)(?:[- ]moi)? (?:une|la) mission${END}`, 'iu');
const BROKEN = new RegExp(String.raw`${START}(?:ne (?:marche|fonctionne|r[eé]pond|s['’]ouvre|s['’]affiche) (?:pas|plus)|plante|il y a un bug)${END}`, 'iu');

const QUESTION = new RegExp(
  String.raw`${LEAD}(?:qu['’]est|que${END}|qu['’]|quel|quoi${END}|o[uù]${END}|comment${END}|pourquoi${END}|combien${END}|qui${END}|quand${END}|est-ce${END}|c['’]est quoi|[aà] quoi|explique|d[eé]cris|montre|liste|r[eé]sume|dis[- ]moi|y a[- ]t[- ]il|est-il)`,
  'iu',
);
/** Demander à comprendre, pas à changer. */
const TO_UNDERSTAND = new RegExp(
  String.raw`${START}(?:savoir|comprendre|expli\p{L}*|un r[eé]sum[eé]|(?:une? |la )?liste des|ton avis|conseil\p{L}*)${END}`,
  'iu',
);

function sentences(text: string): string[] {
  return (text.match(/[^.!?\n]+(?:\.(?=\S)[^.!?\n]*)*[.!?]?/gu) ?? []).map((part) => part.trim()).filter(Boolean);
}

function asksForChange(sentence: string): boolean {
  if (LAUNCH.test(sentence)) return true;
  const politely = ASKED_POLITELY.test(sentence);
  if (TO_UNDERSTAND.test(sentence.slice(0, 80))) return false;
  if (politely) return true;
  if (QUESTION.test(sentence) || sentence.endsWith('?')) return false;
  if (WISH.test(sentence) || BROKEN.test(sentence)) return true;
  return sentence.split(/[,:;]|\s(?:et|puis)\s/iu).some((clause) => ORDER.test(clause.trim()));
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

/** Sorte de mission d'une demande dans un projet qui existe : la première phrase décide, pas un mot du détail. */
export function changeMissionKind(text: string): Extract<MissionKind, 'modify' | 'fix' | 'document'> {
  const asked = sentences(text).find(asksForChange) ?? text;
  // Pas `suggestMissionKind` : « avec une erreur claire » n'est pas une panne.
  if (BROKEN.test(asked) || /(?<![\p{L}])(?:corrige|r[eé]pare)r?(?![\p{L}])/iu.test(asked)) return 'fix';
  return /(?<![\p{L}])(?:documente(?:r|s)?|documentation|readme)(?![\p{L}])/iu.test(asked) ? 'document' : 'modify';
}
