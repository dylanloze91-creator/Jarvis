import { suggestMissionKind, type MissionKind } from './router.js';

/**
 * Tâche 03g : une demande de code écrite simplement, dans le projet « Jarvis ». Des règles, pas de
 * modèle : phrase par phrase, un ordre ou un souhait compte, une question jamais.
 */

const END = String.raw`(?![\p{L}\p{N}_])`;
const START = String.raw`(?<![\p{L}\p{N}_])`;
const LEAD = String.raw`^(?:(?:jarvis|salut|bonjour|coucou|hey|dis|bon|ok|alors|et|puis|ensuite|maintenant|aussi|stp|s['’]il te pla[iî]t|merci de|euh+|heu+|hum+|ben|bah|eh|bien|en fait|du coup|au fait|sinon|tiens|[eé]coute|voil[aà]|enfin|bref|franchement|donc|moi|oui|ouais|go|allez(?:[- ]y)?|vas[- ]y|on y va|d['’]accord|parfait|super|nickel|c['’]est (?:bon|parti))[\s,.!…]+)*`;

/** Impératif (« ajoute », « ajoute-moi ») ou infinitif (« ajouter »). */
const VERB = String.raw`(?:r?ajoute|change|modifie|corrige|r[eé]pare|cr[eé]e|d[eé]veloppe|programme|fabrique|impl[eé]mente|remplace|renomme|supprime|retire|enl[eè]ve|d[eé]place|am[eé]liore|simplifie|affiche|cache|documente|installe|int[eè]gre|augmente|diminue|pr[eé]pare|r[eé]organise|nettoie|optimise|trie|d[eé]coupe|centre|colore|vire(?=[- ](?:moi|le|la|les|ce|cet|cette|l['’])))(?:r)?|code(?:r)?(?=(?:[- ]moi)?\s+(?:une?|le|la|les|des|[cç]a|cet|cette|ce)(?![\p{L}]))|(?:agrandi|grossi|[eé]largi|r[eé]tr[eé]ci|arrondi)[sr]|[eé]cri(?:s|re)|construi(?:s|re)|refai(?:s|re)|r[eé][eé]cri(?:s|re)|met(?:s|tre)|r[eé]dui(?:s|re)|ren(?:ds|dre)|fai(?:s|re)`;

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
const LAUNCH = new RegExp(`${LEAD}(?:lance|d[eé]marre|commence)(?:[- ]moi)? (?:une|la|ta|cette) mission${END}`, 'iu');
const BROKEN = new RegExp(String.raw`${START}(?:ne (?:marche|fonctionne|r[eé]pond|s['’]ouvre|s['’]affiche)(?:nt)? (?:pas|plus)|(?<!(?:je|tu|on|il|nous) )ne (?:s['’])?(?!reste)\p{L}+ plus|plante|il y a un bug|rien ne (?:se passe|bouge|change|s['’]affiche)|(?:affich|sonn|arriv|appar|enregistr|ouvr|mont|envo|lanc)\p{L}* (?:en double|deux fois)|(?<!(?:je|tu|on|nous|vous) (?:ne )?)(?:marche|fonctionne|ignore|affiche|ouvre|ferme|trie|enregistre|garde|r[eé]pond|sonne|sauvegarde|charge|trouve)(?:nt)? (?:pas|plus))${END}`, 'iu');
/** « Quand je ferme la fenêtre, … » : une circonstance, pas une question. La suite dit ce qui est demandé. */
const WHEN = new RegExp(String.raw`${LEAD}(?:quand|lorsqu['’e]|d[eè]s qu['’e]|(?:[aà] )?chaque fois qu['’e]|si)\s*[^,]+,\s*(.+)$`, 'iu');
/** Après une circonstance, un ordre plus large suffit : « quand je tape entrée, envoie le message ». */
const THEN = new RegExp(String.raw`^(?:alors |il faut |jarvis doit )?(?:envoie|ouvre|ferme|garde|demande|efface|vide|passe|s[eé]lectionne|copie|enregistre|sauvegarde|arr[eê]te|lance|remets?|montre|joue|coupe|valide|rouvre|reviens|revenir|reste)r?${END}(?!-)`, 'iu');
/** « Pour le minuteur, je veux que… » : de quoi on parle, avant la demande. La suite décide seule. */
const TOPIC = new RegExp(String.raw`${LEAD}(?:pour|dans|sur|c[oô]t[eé]|au niveau d(?:e|u|es)|concernant|[aà] propos d(?:e|u|es))\s[^,:;.!?]{1,60},\s*(.+)$`, 'iu');
/** « Pour la mission d'avant, je voudrais la lancer » parle de la mission, pas d'un travail : rien n'est mis de côté. */
const TOPIC_IS_MISSION = new RegExp(String.raw`${LEAD}(?:pour|dans|sur|c[oô]t[eé]|au niveau de|concernant|[aà] propos de)\s+(?:la|cette|ta|notre|l['’]autre)\s+(?:(?:derni[eè]re|premi[eè]re|m[eê]me|autre)\s+)?(?:mission|proposition)${END}`, 'iu');
/** « … que tu la relances », « … le démarrer maintenant » : lancer ce dont on vient de parler n'est pas un travail à écrire. */
const LAUNCH_IT = /(?<![\p{L}])(?:l[ae]|les)\s+(?:re)?(?:lan[cç]|d[eé]marr|commenc|ex[eé]cut)\p{L}*(?:\s+(?:maintenant|tout de suite|enfin|donc|stp|s['’]il te pla[iî]t|merci|jarvis))*[\s.!…]*$/iu;
/** « Lance la mission », sans dire laquelle : ce n'est pas la demande (essai du 29 décembre). */
const BARE_LAUNCH = new RegExp(String.raw`${LEAD}(?:lance|d[eé]marre|commence)(?:[- ]moi)? (?:une|la|cette|ta) mission(?:[\s,]+(?:maintenant|tout de suite|stp|s['’]il te pla[iî]t|jarvis|merci|alors|du coup))*[\s.!…]*$`, 'iu');

const QUESTION = new RegExp(
  String.raw`${LEAD}(?:qu['’]est|que${END}|qu['’]|quel|quoi${END}|o[uù]${END}|comment${END}|pourquoi${END}|combien${END}|qui${END}|quand (?:est|sont|sera|seront|a|as|va|vas|vont|sort|arrive|aura|auras|dois|doit|faut|peut|peux)(?:[- ](?:ce|tu|il|elle|on|vous))?${END}|est-ce${END}|c['’]est quoi|[aà] quoi|explique|d[eé]cris|montre|liste|r[eé]sume|dis[- ]moi|y a[- ]t[- ]il|est-il)`,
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

const words = (list: string): Set<string> => new Set(list.split(' '));
const SAYS_LAUNCH = words('lance lances lancer lancez relance relancer demarre demarres demarrer commence commencer execute executer');
const SAYS_DROP = words('retire retires retirer retirez supprime supprimer enleve enleves enlever annule annules annuler vire virer jette jeter abandonne abandonner arrete arreter refuse refuser oublie oublier efface effacer ignore ignorer tomber stop');
const SAYS_YES = words('oui ouais ok accord vas go allez yes');
/** « Oui stp », « allez, on y va » : un oui franc. « Ok merci » n'en est pas un. */
const WITH_YES = words('d s il te plait stp y on va jarvis tout de suite maintenant');
const SAYS_NO = words('non nan nope');
const SAYS_NOT = words('pas jamais plus rien');
/** Avec un de ces mots, un ordre de lancer n'est plus un ordre clair. */
const NOT_NOW = words('demain tard quand plutot mais ou peux pourrais faut faudrait voudrais attends laisse');
const AROUND = words('d s il te plait stp merci bien beaucoup vraiment donc alors bon ben bah euh heu en fait finalement du coup la le les ca cela celle ci cette ta ma ton une mission missions proposition proposee tout de suite maintenant moi je tu veux que on l me jarvis ne n c est et desole pardon meme hop y pour instant moment');

/**
 * Tâche 03g : devant une mission proposée, une phrase faite seulement de mots de réponse (oui, non, lance, retire,
 * la, mission…) est une réponse, jamais un travail à faire. Un seul autre mot : `null`, elle suit son chemin.
 * Reconnaître tous les mots, plutôt que des tournures : l'ordre et la politesse n'ont plus d'importance, et ce qui
 * n'est pas clair (`unsure`) donne une question, jamais une mission.
 */
export function offerAnswer(text: string): 'launch' | 'drop' | 'unsure' | null {
  const said = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const has = (set: Set<string>): boolean => said.some((word) => set.has(word));
  const known = [SAYS_LAUNCH, SAYS_DROP, SAYS_YES, SAYS_NO, SAYS_NOT, NOT_NOW, AROUND];
  if (!said.length || !said.every((word) => known.some((set) => set.has(word)))) return null;
  const launch = has(SAYS_LAUNCH);
  const drop = has(SAYS_DROP);
  if (text.includes('?') || has(SAYS_NOT) || (launch && (drop || has(SAYS_NO)))) return 'unsure';
  if (drop || has(SAYS_NO)) return 'drop';
  if (!launch) return has(SAYS_YES) && said.every((word) => SAYS_YES.has(word) || WITH_YES.has(word)) ? 'launch' : 'unsure';
  return said.some((word) => /^(?:lance|demarre|commence)$/.test(word)) && !has(NOT_NOW) ? 'launch' : 'unsure';
}

/** « Lance la mission », « refais cette mission » : l'ordre porte sur la mission, il ne dit pas quel travail faire. */
const MISSION_ORDER = String.raw`(?:(?:je (?:veux|voudrais)|j['’ ]aimerais|il (?:faut|faudrait)) (?:bien )?(?:que tu )?)?(?:re)?(?:lance|d[eé]marre|commence|ex[eé]cute|continue|fais|faire|fasses|prends?|prendre)[rs]?(?:[- ]moi)?(?: (?:pas|plus|jamais|donc|vite|bien))* (?:une|la|cette|ta) mission${END}`;
const ON_MISSION = new RegExp(`${START}${MISSION_ORDER}`, 'giu');
const ORDERS_MISSION = new RegExp(
  String.raw`${LEAD}(?:(?:est-ce que\s+)?(?:tu (?:peux|pourrais)|(?:peux|pourrais)[- ]tu)\s+)?${MISSION_ORDER}`,
  'iu',
);
/** Ce qui suit « une mission » et en dit le travail : « pour trier le journal », « : ajoute un bouton ». */
const ITS_WORK = new RegExp(
  String.raw`^\s*(?::\s*\p{L}|(?:pour|afin de|de)\s+(?:me |m['’]|se |s['’]|le |la |les |l['’])?\p{L}+(?:er|ir|re)${END}|(?:pour que|qui)\s|et que (?:les?|la|une?|des) |et que l['’])`,
  'iu',
);
const NEGATED = new RegExp(`${START}(?:pas|rien|jamais|plus)${END}`, 'iu');
const MISSION = new RegExp(`${START}missions?${END}`, 'iu');

/** La phrase dit-elle un travail, une fois « lance la mission » mis à part ? */
function describesWork(text: string): boolean {
  return sentences(text).some((sentence) => {
    const parts = sentence.split(ON_MISSION);
    return parts.slice(1).some((after) => ITS_WORK.test(after)) || changesSomething(parts.join(' ').trim());
  });
}

/**
 * Tâche 03g : une phrase courte qui parle de la mission sans dire de travail (« lance la mission de tout à
 * l'heure », « ne lance pas la mission »). Ce n'est jamais la demande elle-même. Une liste de tournures en
 * laissait toujours passer une ; ici, c'est l'absence de travail qui décide.
 * `order` : un ordre de lancer ; `no` : ne pas le faire ; `ask` : une vraie question ; `talk` : le reste.
 */
export function speaksOfMission(text: string): 'order' | 'no' | 'ask' | 'talk' | null {
  const said = text.trim();
  if (!MISSION.test(said) || said.split(/\s+/u).length > 14 || describesWork(said)) return null;
  if (NEGATED.test(said)) return 'no';
  if (ORDERS_MISSION.test(said)) return 'order';
  return QUESTION.test(said) ? 'ask' : 'talk';
}

/** Devant une proposition, « lance la mission que tu as proposée » est clair : pas de question. */
export function launchesTheOffer(text: string): boolean {
  if (isBareLaunch(text)) return true;
  return speaksOfMission(text) === 'order' && /mission (?:que tu (?:viens de |m['’]as |as )?propos|propos[eé]e)\p{L}*[\s.!…]*$/iu.test(text.trim());
}

function asksForChange(sentence: string): boolean {
  return LAUNCH.test(sentence) || changesSomething(sentence);
}

function changesSomething(sentence: string): boolean {
  if (offerAnswer(sentence) === 'drop') return false;
  if (sentence.endsWith('?') && WHEN.test(sentence) && !ASKED_POLITELY.test(WHEN.exec(sentence)![1]!)) return false;
  const afterTopic = TOPIC.exec(sentence)?.[1];
  if (afterTopic && (TOPIC_IS_MISSION.test(sentence) || LAUNCH_IT.test(afterTopic))) return false;
  if (afterTopic) return changesSomething(afterTopic);
  const then = WHEN.exec(sentence)?.[1];
  if (then && (THEN.test(then) || ASKED_POLITELY.test(then) || WISH.test(then))) return !TO_TALK.test(then);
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

/** « Lance la mission » seul : il faut savoir laquelle. */
export function isBareLaunch(text: string): boolean {
  return BARE_LAUNCH.test(text.trim());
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
