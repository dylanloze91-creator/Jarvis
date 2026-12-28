/**
 * Le grand contexte de la tête (28 décembre 2026).
 *
 * Qwen 4 reçoit 131 072 jetons au lieu de 8 192, sur un PC dont la mémoire le permet. Mesuré sur ce
 * genre de PC (64 Go) : tout est retrouvé dans un texte de 99 600 jetons, et il reste 25 Go libres, contre
 * 33 Go avec 8 192.
 *
 * La taille ne dépend que du modèle, de sa place et du PC, jamais de la demande : Ollama recharge un
 * modèle (65 s) dès qu'on le demande avec une autre taille. VX suit la même règle (`BRAIN_NUM_CTX`).
 */
import type { ModelPlace } from '../agent/orchestraTeams.js';
import { estimateTokens, exchangesOf } from '../history/budget.js';
import { OLLAMA_RECOMMENDED_NUM_CTX } from '../providers/ollama.js';
import type { ChatMessage } from '../types.js';

export const HEAD_NUM_CTX = 131_072;
/** Un PC vendu « 64 Go » en montre un peu moins à Windows. */
export const HEAD_MIN_RAM_BYTES = 60 * 1024 ** 3;

/** Contexte demandé pour un modèle du chef d'orchestre. `ramBytes` : mémoire du PC, 0 si inconnue. */
export function modelNumCtx(model: string, place: ModelPlace, ramBytes = 0): number {
  const head = place === 'carte' && /^qwen4:35b/i.test(model.trim());
  return head && ramBytes >= HEAD_MIN_RAM_BYTES ? HEAD_NUM_CTX : OLLAMA_RECOMMENDED_NUM_CTX;
}

/** Au-delà, le texte ne tient plus, avec les outils et la consigne, chez le petit modèle qui parle. */
const LONG_TEXT_TOKENS = 4_000;
const LONG_TEXT_CHARS = 10_000;
/** Un long texte reste entier sous les yeux de la tête pendant ce nombre d'échanges. */
const LONG_TEXT_EXCHANGES = 10;
/** Où se trouve la demande quand un long texte est collé : au début ou à la fin. */
const REQUEST_CHARS = 200;

export function isLongText(text: string): boolean {
  return text.length >= LONG_TEXT_CHARS && estimateTokens(text) >= LONG_TEXT_TOKENS;
}

/** Une ligne qui demande quelque chose : une question, un verbe d'ordre au début, ou ce qu'on veut (« un résumé »). */
const ASKS_SOMETHING =
  /\?\s*$|^\W*(?:jarvis\W+)?(?:(?:peux[- ]tu|tu peux|pourrais[- ]tu|merci de|il faut(?: que tu)?|je veux(?: que tu)?|j['’]aimerais(?: que tu)?|s['’]il te pla[iî]t|maintenant|et|puis|ensuite|me|m['’]en|en)\W+)*(?:(?:résume|explique|traduis|corrige|analyse|compare|cherche|recherche|trouve|vérifie|montre|affiche|raconte|réponds|réfléchis|reformule|simplifie|envoie|ajoute|enregistre|imprime|ouvre|liste|relève|rédige|classe|indique|continue|complète|améliore|raccourcis|commente|critique|cite|compte(?! rendu)|mémorise|retiens|garde|extrais)[rsz]?|(?:résum|expliqu|corrig|analys|compar|cherch|trouv|vérifi|montr|affich|racont|reformul|simplifi|envoy|ajout|enregistr|imprim|ouvr|list|relev|rédig|class|indiqu|continu|complét|amélior|comment|critiqu|cit|compt|mémoris|gard|donn|not|mett|sort|tir)(?:er|ez)|(?:traduis|lis|relis|réfléchiss|raccourciss)ez|(?:traduire|répondez|écrivez|retenez|faites|dites)|dis|dire|donne|donner|fais|faire|lis|relis|écris|réécris|retenir|souviens|sors|tire|note|mets|quel(?:le)?s?|qui|que|qu|où|quand|comment|pourquoi|combien|est[- ]ce|(?:un|une|ton|votre|le|la) (?:résumé|synthèse|avis|titre|plan)|(?:résumé|synthèse) (?:en|de))(?![\p{L}])/iu;

/**
 * La première phrase, et la dernière ligne si elle est courte et demande quelque chose : les règles ne lisent
 * pas le reste comme un ordre. La dernière ligne d'un journal (« Rien d'autre à signaler. ») est du texte.
 */
export function requestOfLongText(text: string): string {
  const whole = text.trim();
  const first = whole.slice(0, REQUEST_CHARS).split(/\n|(?<=[.:?!…])\s/u, 1)[0]!;
  const last = whole.slice(whole.lastIndexOf('\n') + 1).trim();
  return last.length <= REQUEST_CHARS && (ASKS_SOMETHING.test(last) || asksToKeep(last)) ? `${first}\n${last}` : first;
}

const ONLINE = /\b(?:internet|le web|le net|google|en ligne|actualit[ée]s?|m[ée]t[ée]o)(?![\p{L}])/iu;
/** « le troisième chapitre », « la meilleure partie », « il dit quoi de… », « dont il parle ». */
const NAMES_TEXT =
  /(?<![\p{L}])(?:(?:le|la|du|au|ce|cet|cette|un|une|son|sa) (?:[\p{L}]+ )?|l['’])(?:texte|article|document|histoire|récit|chapitre|partie|passage|paragraphe|page|phrase|début|fin|suite|résumé|auteur|auteure|autrice|personnage)(?![\p{L}])|(?<![\p{L}])(?:ils?|elles?) (?:en )?(?:dit|disent|parle(?:nt)?|raconte(?:nt)?|explique(?:nt)?|propose|conclut|pense)(?![\p{L}])/iu;
const LOOKS_FOR = /\b(?:cherche|trouve)[\p{L}-]*(?: moi)? (?:une?|des) /iu;
/** Un jour ou un moment : la question porte sur le monde. */
const WHEN = /(?<![\p{L}])(?:demain|hier|aujourd['’]hui|maintenant|en ce moment|ce soir|ce matin|cet après-midi|ce week-end|cette semaine|dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)(?![\p{L}])/iu;
const EMPTY_WORDS = new Set('quel quelle quels quelles sont dans avec pour cette comment combien pourquoi est-ce moi dont mais plus moins bien cherche trouve donne explique compare meilleur meilleure meilleurs meilleures fait faire dire peux veux quoi passe ensuite après elle elles'.split(' '));

/**
 * La phrase parle-t-elle du long texte (`source`), ou du monde ? Elle le nomme (« le troisième chapitre »), ou ses
 * mots y sont (« qui est Quentin ? »). Un nom propre absent du texte (« iPhone ») ou un moment : c'est le monde.
 */
export function refersToText(text: string, source: string): boolean {
  if (ONLINE.test(text) || LOOKS_FOR.test(text)) return false;
  const known = source.toLowerCase();
  const words = text.match(/[\p{L}\d]+/gu) ?? [];
  const has = (word: string): boolean => known.includes(word.toLowerCase().replace(/s$/u, ''));
  if (words.some((word, index) => index > 0 && /\p{Lu}/u.test(word) && word.length > 2 && !has(word))) return false;
  if (NAMES_TEXT.test(text)) return true;
  if (WHEN.test(text)) return false;
  const full = words.filter((word) => word.length >= 4 && !EMPTY_WORDS.has(word.toLowerCase()));
  return full.filter(has).length * 2 >= full.length;
}

/** Des tournures à la première personne qui ne parlent pas de l'utilisateur : « je veux savoir… », « dis-moi… », « mon texte ». */
const ONLY_ASKING =
  /(?<![\p{L}])(?:(?:est-ce que )?je (?:ne |n['’])?(?:veux|voudrais|voulais|cherche|comprends?|me demande|peux)|j['’]aimerais|j['’]ai (?:pas|rien|mal) (?:bien )?compris|je n['’]ai (?:pas|rien) (?:bien )?compris|(?:j['’]ai|je n['’]ai) (?:pas|rien|mal|plus) (?:bien |trop |tout |vraiment )?(?:compris|suivi|saisi|retenu|vu)|j['’]ai oublié|je (?:ne )?sais (?:pas|plus)|je me trompe|je dois (?:retenir|savoir|comprendre)|(?:dois|puis)[- ]je|j['’]en (?:tire|retiens|conclus)|(?:dis|redis|donne|explique|cite|résume|raconte|liste|trouve|montre|rappelle|parle)[- ]moi|(?:pour|selon|d['’]après) moi|à mon avis|m(?:on|a|es) (?:long )?(?:texte|journal|document|article|rapport|récit|histoire|lettre|roman)s?)(?![\p{L}])/giu;
/** L'utilisateur, sa vie. */
const ABOUT_USER = /(?<![\p{L}])(?:(?:moi|mon|ma|mes|notre|nos|nous|je)(?![\p{L}])|j['’]|m['’](?:appelle|as)(?![\p{L}]))/iu;
/** Ce que Jarvis a gardé, ou un ordre à sa mémoire. */
const ABOUT_MEMORY =
  /(?<![\p{L}])(?:tu te (?:souviens|rappelles)|te (?:souviens|rappelles)[- ]tu|vous (?:vous )?(?:souvenez|rappelez)|(?:souviens|rappelle)[- ]toi|(?:tu (?:m['’])?(?:as|avais)|t['’](?:as|avais)|(?:as|avais)[- ]tu) (?:bien |déjà )?(?:dit|retenu|appris|noté|enregistré)|que tu retiens|(?:ta|en|la) m[ée]moire(?! de)|tes souvenirs|on (?:a|avait) (?:dit|choisi|décidé|parlé|prévu|noté)|tu (?:sais|connais)\s*(?:quoi\s*)?\?*$)(?![\p{L}])|^\W*(?:jarvis\W+)?(?:(?:tu peux|peux[- ]tu|tu pourrais|pourrais[- ]tu|il faut|merci de)\s+)?(?:oublie|efface|supprime|corrige|note|enregistre|sache)[rsz]?(?![\p{L}]|-t-)/iu;
/** La phrase désigne le texte : ce que Jarvis y a « noté » n'est pas un souvenir. */
const IN_TEXT = /(?<![\p{L}])(?:dans|de|du|sur) (?:le|la|l['’]|ce|cet|cette)? ?(?:texte|journal|document|article|récit|rapport|histoire)(?![\p{L}])|(?<![\p{L}])en (?:le|la) lisant(?![\p{L}])/iu;
/** Des choses de la vie de l'utilisateur, dites sans « mon » : « le code du wifi », « où habite julien ». */
const PERSONAL_FACT = /(?<![\p{L}])(?:anniversaire|num[ée]ro|t[ée]l[ée]phone|adresse|mot de passe|wi-?fi|code|habite|dentiste|m[ée]decin|docteur|plombier|assurance)(?![\p{L}])/giu;
const QUESTION_WORD = /(?<![\p{L}])(?:quoi|qui|combien|pourquoi|comment|où|quand|(?:les?|la)?quel(?:le)?s?|ce qu[ei'’]|explique|résume|raconte|rappelle|précise)(?![\p{L}])/iu;

/**
 * Le tri a choisi la Mémoire sans voir le long texte (`source`) : la question est-elle pour le texte ? Oui, sauf si elle
 * parle de l'utilisateur, de ce que Jarvis a retenu, ou d'un nom propre absent du texte. Compter les mots communs ne
 * suffit pas : « Quelle erreur Tibère a-t-il faite ? » n'en a qu'un, et la Mémoire inventait la réponse.
 */
export function memoryChoiceIsForText(text: string, source: string): boolean {
  const known = source.toLowerCase();
  if (asksToKeep(text) || ABOUT_USER.test(text.replace(ONLY_ASKING, ' '))) return false;
  if (ABOUT_MEMORY.test(text) && !(IN_TEXT.test(text) && QUESTION_WORD.test(text))) return false;
  if ((text.match(PERSONAL_FACT) ?? []).some((fact) => !known.includes(fact.toLowerCase()))) return false;
  if (refersToText(text, source)) return true;
  if (ONLINE.test(text)) return false;
  // Une majuscule en début de phrase n'est pas un nom.
  const names = [...text.matchAll(/[\p{L}\d]+/gu)]
    .filter((match) => !/(?:^|[.?!…:])\W*$/u.test(text.slice(0, match.index)))
    .map(([word]) => word)
    .filter((word) => /\p{Lu}/u.test(word) && word.length > 2 && !/^jarvis$/i.test(word));
  if (names.some((name) => !known.includes(name.toLowerCase()))) return false;
  return ASKS_SOMETHING.test(text) || QUESTION_WORD.test(text);
}

/** « Retiens ceci : … », « garde ça en mémoire : … » : la mémoire, pas la tête. « Que faut-il en retenir ? » est une question. */
export function asksToKeep(text: string): boolean {
  return /^\W*(?:jarvis,?\s+)?(?:s['’]il te pla[iî]t,?\s+)?(?:(?:peux[- ]tu|tu peux|il faut que tu|je veux que tu|merci de)\s+)?(?:(?:me|te|bien|le|la|les)\s+)*(?:retiens|retenir|retiennes|souviens[- ]toi|m[ée]morise[rs]?|garde[rs]?\s.{0,20}en m[ée]moire)(?![\p{L}])|(?<![\p{L}])(?:retiens|m[ée]morise)[- ](?:le|la|les|ceci|[çc]a|tout)(?![\p{L}])/iu.test(text);
}

/** Le premier long texte donné dans les derniers échanges ; `null` : aucun. */
export function longTextFrom(messages: readonly ChatMessage[]): ChatMessage | null {
  const recent = exchangesOf(messages).slice(-LONG_TEXT_EXCHANGES).flat();
  return recent.find((message) => message.role === 'user' && isLongText(message.content)) ?? null;
}

/** Ce que le résumé remplace, sans le long texte ni ce qui le suit : la tête les garde mot pour mot. */
export function coveredBefore(messages: readonly ChatMessage[], covered: ReadonlySet<string>, from: string): ReadonlySet<string> {
  const at = messages.findIndex((message) => message.id === from);
  return new Set(messages.slice(0, Math.max(0, at)).filter((message) => covered.has(message.id)).map((message) => message.id));
}

/** Vitesse de lecture mesurée de Qwen 4 sur une RTX 3080 (99 618 jetons en 226 s). */
const READ_TOKENS_PER_SECOND = 440;

/** Minutes de lecture d'un long texte, au plus ; 0 : pas la peine d'en parler. */
export function readingMinutes(text: string): number {
  return isLongText(text) ? Math.ceil(estimateTokens(text) / READ_TOKENS_PER_SECOND / 60) : 0;
}

/** Ollama n'a pas la mémoire qu'il faut pour cette taille. */
export function isOutOfMemory(message: string): boolean {
  return /requires more system memory|out of memory|failed to allocate|unable to allocate|not enough memory/i.test(message);
}
