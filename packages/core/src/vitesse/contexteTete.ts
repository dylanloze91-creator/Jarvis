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
import { estimateTokens, exchangesOf, messagesTokens } from '../history/budget.js';
import { ficheDe } from '../modeles/fiches.js';
import { grandContexteDe } from '../modeles/savoirFaire.js';
import { OLLAMA_RECOMMENDED_NUM_CTX } from '../providers/ollama.js';
import type { ChatMessage } from '../types.js';

export const HEAD_NUM_CTX = 131_072;
/** Ce que reçoit un modèle de code sans autre mesure. */
export const CODE_NUM_CTX = 16_384;
/** Un PC vendu « 64 Go » en montre un peu moins à Windows. */
export const HEAD_MIN_RAM_BYTES = 60 * 1024 ** 3;

/**
 * Contexte demandé pour un modèle du chef d'orchestre. `ramBytes` : mémoire du PC, 0 si inconnue. `head` : le modèle
 * choisi comme tête, quel qu'il soit ; il lit ce qu'il sait lire (`grandContexteDe`), au plus `HEAD_NUM_CTX`.
 */
export function modelNumCtx(model: string, place: ModelPlace, ramBytes = 0, head = ''): number {
  const name = model.trim();
  const isHead = name === head.trim() || ficheDe(name)?.contexteSelonEtiquette?.test(name) === true;
  if (place !== 'carte' || !isHead || ramBytes < HEAD_MIN_RAM_BYTES) return OLLAMA_RECOMMENDED_NUM_CTX;
  return Math.max(OLLAMA_RECOMMENDED_NUM_CTX, Math.min(HEAD_NUM_CTX, grandContexteDe(name) ?? OLLAMA_RECOMMENDED_NUM_CTX));
}

/**
 * Contexte d'un modèle de code absent du catalogue. Qwen 4 garde sa réflexion d'un tour à l'autre et lit des fichiers : il
 * a la même taille que la tête quand le PC le permet, sinon celle d'avant.
 * Tâche 03r : avec 16 384 jetons, ce qu'il lisait était retiré avant qu'il écrive, et il relisait sans fin. La 03r
 * avait mesuré 65 536 ; la 03v, validée ensuite avec le vrai modèle, lui donne la taille de la tête : c'est elle qui reste.
 */
export function codeNumCtx(model: string, ramBytes = 0, head = ''): number {
  // Le même modèle parle et code : la même taille des deux côtés, sinon Ollama le recharge à chaque passage.
  if (head && model.trim() === head) return Math.max(CODE_NUM_CTX, modelNumCtx(model, 'carte', ramBytes, head));
  return ficheDe(model)?.contexteMesure && ramBytes >= HEAD_MIN_RAM_BYTES ? HEAD_NUM_CTX : CODE_NUM_CTX;
}

/** Au-delà, le texte ne tient plus, avec les outils et la consigne, chez le petit modèle qui parle. */
const LONG_TEXT_TOKENS = 4_000;
const LONG_TEXT_CHARS = 10_000;
/** Une pause plus longue que ça : la tête a lâché le texte, il faut le désigner pour qu'elle le relise. */
const LONG_TEXT_PAUSE_MS = 30 * 60_000;
/** Le texte et ce qui le suit, au plus : le reste du contexte est pour la consigne, les outils et la réponse. */
const TEXT_ROOM_TOKENS = HEAD_NUM_CTX - 16_000;
/** La même place pour une tête qui lit moins : la moitié au moins de ce qu'elle lit va au texte. */
export const textRoom = (numCtx: number): number => Math.max(numCtx / 2, numCtx - 16_000);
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

/** Les mots du texte, et ses noms propres : ceux qui n'y sont jamais écrits sans majuscule. */
const wordsOf = new WeakMap<ChatMessage, { all: Set<string>; names: Set<string> }>();
function wordsIn(source: ChatMessage): { all: Set<string>; names: Set<string> } {
  const known = wordsOf.get(source);
  if (known) return known;
  const written = new Set(source.content.match(/[\p{L}\d]+/gu) ?? []);
  const all = new Set([...written].map((word) => word.toLowerCase()));
  // « Les », « Dans » : en tête de phrase seulement, et ailleurs en minuscules.
  const middle = new Set([...source.content.matchAll(/(?<=[\p{Ll}\d,] )\p{Lu}[\p{L}\d]{2,}/gu)].map(([word]) => word.toLowerCase()));
  const found = { all, names: new Set([...middle].filter((word) => !written.has(word))) };
  wordsOf.set(source, found);
  return found;
}

/** « Relis le texte », « la fin de l'article », « relis-le », « ce que je t'ai collé ». */
const THE_TEXT =
  /(?<![\p{L}])(?:(?:le|ce|mon|du|au) (?:long )?(?:texte|journal|récit)|(?:l['’]|cet |mon )article)(?![\p{L}])(?! (?:télévisé|de \d+ ?h))|(?<![\p{L}])relis(?:[- ]l[ea]|[- ]moi [cç]a|[- ][cç]a)?\W*$|(?<![\p{L}])(?:ce|que) (?:que )?je t['’]ai (?:collé|envoyé|donné)(?![\p{L}])/iu;
/** Mots trop courants pour désigner un texte, sauf s'il a été donné sous ce nom (« Résume ce rapport : … »). */
const NAMED_AS = /(?<![\p{L}])(?:rapport|document|histoire)(?![\p{L}])/iu;

/** La phrase désigne ce texte sans doute possible : elle le nomme, ou porte un de ses noms propres (dicté sans majuscule), ou plusieurs de ses mots. */
function pointsAtText(text: string, source: ChatMessage): boolean {
  if (ONLINE.test(text) || LOOKS_FOR.test(text)) return false;
  if (THE_TEXT.test(text)) return true;
  const name = NAMED_AS.exec(text)?.[0].toLowerCase();
  if (name && !ABOUT_USER.test(text.replace(ONLY_ASKING, ' ')) && requestOfLongText(source.content).toLowerCase().includes(name)) return true;
  if (WHEN.test(text)) return false;
  const { all, names } = wordsIn(source);
  const words = (text.match(/[\p{L}\d]+/gu) ?? []).map((word) => word.toLowerCase());
  if (words.some((word) => names.has(word))) return true;
  const full = words.filter((word) => word.length >= 4 && !EMPTY_WORDS.has(word));
  // Presque toute phrase courante a ses mots dans un très gros document.
  return full.length >= (source.content.length > 150_000 ? 4 : 2) && full.every((word) => all.has(word));
}

/** « Oublie ce texte », « on passe à autre chose ». */
const LETS_GO = /^\W*(?:jarvis\W+)?(?:tu peux )?(?:oublie[rsz]?|laisse[rsz]? tomber) (?:le|la|l['’]|ce|cet|cette) ?(?:long )?(?:texte|journal|document|article|récit|rapport|histoire)|(?<![\p{L}])(?:on passe|passons|on change|changeons) (?:à autre chose|de sujet)(?![\p{L}])/iu;

/** Une phrase dictée arrive souvent sans accent ni apostrophe : « ca va », « s il te plait ». Tout est comparé sous cette forme. */
export const plainWords = (text: string): string =>
  text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/œ/gu, 'oe').replace(/['’‘`-]/gu, ' ').replace(/[«»"“”…]/gu, ' ').replace(/\s+/gu, ' ').trim();

const POLITE = '(?:jarvis|s il te plait|stp|merci|maintenant|du coup|en fait|bon|ok|allez|c est bon|d accord)';
const AROUND = [`^\\W*(?:${POLITE}\\W+)*(?:(?:tu peux|peux tu|il faut|je veux que tu) )?`, `(?:\\W+${POLITE})*\\W*$`] as const;
const I_GAVE = 'que je (?:t ai|viens de (?:te|t)) (?:collee?|envoyee?|donnee?|coller|envoyer|donner)';
const WHICH = `(?: (?:${I_GAVE}|la|de tout a l heure))?`;
/** Toute la phrase, rien d'autre : « oublie le rapport de mardi » peut parler d'un vrai fichier. */
const FORGETS = new RegExp(
  `${AROUND[0]}(?:oublie[rsz]?|laisse[rsz]? tomber|laisse[rsz]? de cote|ne tiens plus compte de) (?:ce (?<colle>${I_GAVE})|(?:le|ce|cet|cette|la|l|mon|ma) (?<quoi>(?:long |petit )?(?:texte|journal|document|article|recit|rapport|histoire|mail|message|lettre|extrait)|(?:petite )?note)${WHICH})${AROUND[1]}`,
  'u',
);
/** « Supprime ce mail », « enlève ce paragraphe » : de vraies demandes. Seul « ce texte », collé juste avant, est à lâcher. */
const ERASES = new RegExp(`${AROUND[0]}(?:efface[rsz]?|supprime[rsz]?|enleve[rsz]?|retire[rsz]?) (?:ce |cet )(?<quoi>(?:long |petit )?(?:texte|article|recit))${WHICH}${AROUND[1]}`, 'u');

/** Quelque chose de collé : plusieurs lignes, ou trop long pour avoir été tapé ou dicté. */
const isPasted = (message: ChatMessage): boolean => message.role === 'user' && (message.content.length > 600 || message.content.trim().includes('\n'));
const named = (message: ChatMessage, word: string): boolean => plainWords(requestOfLongText(message.content)).split(/[^a-z]+/u).includes(word);

/** Ce que la phrase laisse tomber parmi les messages d'avant ; `null` : elle ne demande pas ça. */
function droppedBy(text: string, earlier: readonly ChatMessage[]): ChatMessage[] | null {
  const said = plainWords(text);
  const forgets = FORGETS.exec(said)?.groups;
  const found = forgets ?? ERASES.exec(said)?.groups;
  if (!found) return null;
  const given = earlier.filter(isPasted);
  const word = found.quoi?.split(' ').at(-1);
  // Celui qu'il nomme, sinon le dernier collé.
  const same = word && word !== 'texte' ? given.filter((message) => named(message, word)) : [];
  const target = same.length ? [same.at(-1)!] : given.slice(-1);
  // Rien de collé sous ce nom : la note est peut-être celle du carnet, le texte à effacer celui que Jarvis vient d'écrire.
  if (word === 'note' && !same.length) return null;
  if (!target.length && (!forgets || found.colle)) return null;
  return target;
}

/**
 * « Oublie ce texte », « laisse tomber cette note » : ce qui a été collé dans la discussion, jamais la mémoire de Jarvis.
 * Le petit modèle proposait d'effacer toute la mémoire (28 décembre 2026). `earlier` : les messages d'avant.
 */
export const dropsGivenText = (text: string, earlier: readonly ChatMessage[]): boolean => droppedBy(text, earlier) !== null;

/** Tout ce qu'il a demandé de laisser tomber dans cette discussion : aucun modèle ne doit plus le lire. */
export function droppedTexts(messages: readonly ChatMessage[]): ReadonlySet<string> {
  const dropped = new Set<string>();
  messages.forEach((message, index) => {
    // Une phrase courte seulement : un long texte n'est jamais un ordre.
    if (message.role === 'user' && message.content.length <= 200) for (const one of droppedBy(message.content, messages.slice(0, index)) ?? []) dropped.add(one.id);
  });
  return dropped;
}

export const DROPPED_TEXT_REPLY = 'D’accord, je laisse ça de côté. Je n’ai rien effacé d’autre : ma mémoire et tes fichiers n’ont pas bougé.';

/** « Raconte une blague », « bonjour » : aucun rapport avec un texte, même sous les yeux. */
const CHAT = /^\W*(?:(?:jarvis|et|bon|sinon|allez|tiens)\W+)*(?:(?:(?:tu peux|peux tu|tu pourrais|pourrais tu) )?(?:me |m en )?(?:raconte[rsz]?|dis|dire|fais|faire|donne[rsz]?|sors|trouve|connais|tu connais|tu as)(?: moi| nous)? (?:encore )?(?:une?|des|ta|la)?(?: autres?)? ?(?:meilleure |petite |bonne |courte )?(?:blagues?|devinettes?|charades?|histoires? droles?)(?: (?:courte|drole|nulle|sur .{2,40}|pour .{2,40}|s il te plait|stp))*|bonjour|bonsoir|salut|coucou|bonne (?:nuit|soiree|journee)|au revoir|a (?:demain|plus|bientot)|(?:comment )?(?:ca|tu) vas?(?: bien)?)(?:\W+(?:jarvis|merci|stp))*\W*$/u;
export const isPlainChat = (text: string): boolean => CHAT.test(plainWords(text));
/** « Non merci » répond à une offre : ce n'est pas un remerciement. */
const THANKS = /^\W*(?:(?:ok|super|parfait|genial|tres bien|c est bon|d accord)\W+)*(?:merci|je te remercie)(?: (?:bien|beaucoup|a toi|jarvis|c est (?:bon|parfait|gentil|tout)|pour (?:tout|ca|ta reponse|ton aide)))*(?:\W+jarvis)?\W*$/u;
export const isThanks = (text: string): boolean => THANKS.test(plainWords(text));

/** Les longs textes donnés dans la discussion : le petit modèle n'en verrait qu'un morceau, il vaut mieux qu'il n'en voie rien. */
export const givenTextIds = (messages: readonly ChatMessage[]): string[] => messages.filter(isGiven).map((message) => message.id);

/** Des mots qui ne disent pas de quoi on parle : seuls, la question ne tient que par ce qui précède. */
const BARE = new Set(
  'et mais alors donc bon ben oui non ok la le les l un une des du de d a au aux en y il elle ils elles lui leur eux on ce c ca cela ceci celui celle ceux celles qui que qu quoi quand ou comment pourquoi combien quel quelle quels quelles est etait etaient sont ont avait font fait faisait ensuite apres avant puis autre autres fin debut suite dernier derniere premier premiere personne personnes gens chose choses meme deja encore vraiment exactement finalement se s son sa ses n ne pas plus rien tout tous toute toutes si sinon aussi dit dis dire disait parle parlait raconte passe passait passer finit finir fini finissait termine terminer arrive arrivait arriver devient devenu devenir trouve perdu parti part revenu revient mort morte sait savait veut voulait va allait pris prend donne explique precise continue developpe appelle appelait jarvis moi me m t dans par pour avec sans sur chez'.split(' '),
);
/** Quelque chose qui renvoie à ce qui précède, ou une question toute nue. */
const POINTS_BACK = /(?<![a-z])(?:ils?|elles?|lui|leur|eux|ca|cela|celui|celles?|ceux|c (?:est|etait)|autres?|ensuite|apres|avant|fin|debut|suite|derniere?|premiere?|l (?:a|ont|avait))(?![a-z])|^\W*(?:continue|developpe|explique|precise)(?: moi)?(?: ca)?\W*$/u;
const STARTS_ASKING = /^\W*(?:(?:et|mais)(?: (?:alors|puis|donc|apres))?|qui|que|quoi|ou|quand|comment|combien|pourquoi)(?![a-z])/u;
const ABOUT_JARVIS = /(?<![a-z])(?:tu|toi|te|je|j|mon|ma|mes|ca va|quelle heure|quel jour|pourquoi pas|c est (?:bon|tout|parfait|note|gentil|cool))(?![a-z])/u;
/** « Et sa sœur ? », « et le chien ? », « et Camille ? » : la suite, si le texte en parle. « Et la musique ? » : le PC. */
const AND_THAT = /^\W*(?:et|mais) (?:(son|sa|ses|leurs?) |(?:le|la|les|l|ce|cet|cette|ces) )?([a-z]{3,})\W*$/u;
const OF_THE_PC = /^(?:musique|heure|date|lumieres?|son|bourse|imprimante|spotify|volume|temps|meteo|minuteurs?|reveils?|rappels?|listes?|courses|agenda|mails?|images?|ordinateur|ecran|telephone)$/u;

function leansOnBefore(text: string, sources: readonly ChatMessage[]): boolean {
  const said = plainWords(text);
  const and = AND_THAT.exec(said);
  if (and && OF_THE_PC.test(and[2]!)) return false;
  if (and && !BARE.has(and[2]!)) {
    if (WHEN.test(text) || ONLINE.test(text)) return false;
    return and[1] !== undefined || sources.some((source) => plainWordsIn(source).has(and[2]!));
  }
  const words = said.match(/[a-z]+|\d+/gu) ?? [];
  return said.length <= 90 && words.length > 0 && (POINTS_BACK.test(said) || STARTS_ASKING.test(said)) && !ABOUT_JARVIS.test(said) && words.every((word) => BARE.has(word) || BARE.has(word.replace(/(?:es|e|s)$/u, '')));
}
const plainOf = new WeakMap<ChatMessage, Set<string>>();
function plainWordsIn(source: ChatMessage): Set<string> {
  const words = plainOf.get(source) ?? new Set(plainWords(source.content).match(/[a-z]+/gu) ?? []);
  plainOf.set(source, words);
  return words;
}

/** Compter les jetons d'un long texte prend plusieurs millisecondes, et chaque phrase le demande : une fois par message suffit. */
const tokensOf = new WeakMap<ChatMessage, number>();
function sizeOf(message: ChatMessage): number {
  const known = tokensOf.get(message);
  if (known !== undefined) return known;
  const tokens = messagesTokens([message]);
  tokensOf.set(message, tokens);
  return tokens;
}
const sizesOf = (messages: readonly ChatMessage[]): number => messages.reduce((total, message) => total + sizeOf(message), 0);

const isGiven = (message: ChatMessage): boolean => message.role === 'user' && message.content.length >= LONG_TEXT_CHARS && sizeOf(message) >= LONG_TEXT_TOKENS;

/** La tête a-t-elle encore ce texte sous les yeux à la dernière phrase ? Oui tant que la discussion continue sans longue pause ; ensuite, il faut le désigner. */
function stateOf(message: ChatMessage, messages: readonly ChatMessage[]): 'en vue' | 'rappelé' | 'oublié' {
  if (droppedTexts(messages).has(message.id)) return 'oublié';
  let state: 'en vue' | 'rappelé' | 'oublié' = 'en vue';
  let at = message.createdAt;
  for (const one of messages.slice(messages.indexOf(message) + 1)) {
    if (one.role === 'user') {
      const gone: boolean = state === 'oublié' || one.createdAt - at > LONG_TEXT_PAUSE_MS;
      const said = isGiven(one) ? requestOfLongText(one.content) : one.content;
      state = LETS_GO.test(said) ? 'oublié' : !gone ? 'en vue' : pointsAtText(said, message) ? 'rappelé' : 'oublié';
    }
    at = Math.max(at, one.createdAt);
  }
  return state;
}

/** Le premier long texte encore sous les yeux de la tête, s'il tient avec ceux qui le suivent ; `null` : aucun. */
export function longTextFrom(messages: readonly ChatMessage[], room: number = TEXT_ROOM_TOKENS): ChatMessage | null {
  const last = messages.at(-1);
  // Le texte qu'on vient de coller part toujours, coupé s'il le faut.
  const seen = messages.filter((message) => isGiven(message) && stateOf(message, messages) !== 'oublié');
  return seen.find((message, index) => message === last || sizesOf(seen.slice(index)) <= room) ?? null;
}

/** Tout ce que la tête a sous les yeux : ce texte et les longs textes donnés après lui. */
export function textsInView(messages: readonly ChatMessage[], from: string): string {
  return messages.slice(messages.findIndex((message) => message.id === from)).filter(isGiven).map((message) => message.content).join('\n');
}

/** Après une longue pause, la dernière phrase désigne ce texte : la tête doit le relire. */
export function comesBackToText(messages: readonly ChatMessage[], id: string): boolean {
  const message = messages.find((one) => one.id === id);
  return message !== undefined && stateOf(message, messages) === 'rappelé';
}

/** La dernière chose dite avant : une question sur un de ces textes, ou une autre phrase vague restée sans réponse. */
function lastTalkWasText(before: readonly ChatMessage[], lost: readonly ChatMessage[]): boolean {
  const at = before.findLastIndex((message) => message.role === 'user' && !leansOnBefore(message.content, lost) && !isThanks(message.content));
  const said = before[at];
  if (!said) return false;
  return lost.includes(said) || lost.some((text) => before.indexOf(text) < at && refersToText(said.content, text.content) && memoryChoiceIsForText(said.content, text.content));
}

/** Un long texte de la discussion que la tête n'a plus : `désigné` si la dernière phrase parle de lui, `vague` si elle peut n'être que sa suite, `ailleurs` sinon ; `null` : rien de perdu. */
export function lostText(messages: readonly ChatMessage[], from: string | null): 'désigné' | 'vague' | 'ailleurs' | null {
  const last = messages.at(-1);
  if (!last || last.role !== 'user' || LETS_GO.test(last.content)) return null;
  const start = from === null ? messages.length - 1 : messages.findIndex((message) => message.id === from);
  const dropped = droppedTexts(messages);
  const lost = messages.slice(0, start).filter((message) => message !== last && isGiven(message) && !dropped.has(message.id));
  if (!lost.length) return null;
  const held = messages.slice(start).filter((message) => message !== last && isGiven(message));
  const asks = QUESTION_WORD.test(last.content) || ASKS_SOMETHING.test(last.content);
  const pointed = asks && lost.some((message) => pointsAtText(last.content, message) && memoryChoiceIsForText(last.content, message.content)) && !held.some((message) => pointsAtText(last.content, message));
  if (pointed) return 'désigné';
  // « Et ensuite ? » après une pause : la suite de ce dont on parlait, donc du texte s'il n'y a eu que lui.
  return !held.length && leansOnBefore(last.content, lost) && lastTalkWasText(messages.slice(0, -1), lost) ? 'vague' : 'ailleurs';
}

/** Pour le petit modèle, qui n'a pas le long texte donné plus haut. */
export const LOST_TEXT_NOTE =
  'L’utilisateur a donné plus haut un long texte que tu n’as plus sous les yeux. Si sa phrase peut porter sur ce texte (un personnage, un fait, la suite), n’invente rien et ne te fie pas aux réponses d’avant : réponds seulement « Je n’ai plus ton long texte sous les yeux. Dis-moi “relis le texte”, avec ta question. ». Si elle parle d’autre chose, réponds normalement, sans parler du texte.';

/** La même chose, dite sans modèle, quand la tête peut encore le relire. */
export const LOST_TEXT_ASK = 'Je n’ai plus ton long texte sous les yeux, et je préfère ne pas inventer. Dis « relis le texte », avec ta question, et je le relis.';

/** Pour la tête, qui a le texte : elle passait la main à l'équipe Fichiers, qui inventait la suite. */
const TEXT_HERE_NOTE =
  'Le long texte donné plus haut par l’utilisateur est dans cette discussion. « Relis le texte » parle de lui, jamais d’un fichier : réponds toi-même, à partir de lui. __SUITE__ Si la demande n’a aucun rapport avec lui, réponds normalement, sans en parler.';

/** Un texte trop long arrive coupé au milieu : rien ne permet alors de dire qu'une chose n'y est pas. */
export const textHereNote = (text: ChatMessage, room: number = TEXT_ROOM_TOKENS): string =>
  TEXT_HERE_NOTE.replace(
    '__SUITE__',
    sizeOf(text) <= room ? 'Ce qu’il ne dit pas, dis qu’il ne le dit pas.' : 'Il était trop long : il te manque un passage au milieu, dis-le si la réponse n’est pas dans ce que tu as.',
  );

export const LOST_TEXT_REPLY =
  'Je n’ai plus ce long texte en entier sous les yeux, et je préfère ne pas te répondre de mémoire. Colle-moi seulement la partie qui t’intéresse, avec ta question.';

/**
 * Ce qui ne part pas quand la discussion autour d'un long texte devient trop grande : les échanges qui le suivent,
 * les plus anciens d'abord, jamais le texte. Par paquets de dix, pour qu'Ollama n'ait pas à relire la suite à chaque phrase.
 */
export function droppedAfterText(messages: readonly ChatMessage[], from: string, room: number = TEXT_ROOM_TOKENS): ReadonlySet<string> {
  const at = messages.findIndex((message) => message.id === from);
  const [first = [], ...rest] = exchangesOf(messages.slice(Math.max(0, at)));
  // Les derniers échanges restent, et tout échange qui porte un autre long texte.
  const past = rest.slice(0, -3).filter((exchange) => !exchange.some(isGiven));
  let left = sizesOf([...first, ...rest.flat()]);
  let count = 0;
  while (left > room && count < past.length) {
    const pack = past.slice(count, count + 10);
    left -= sizesOf(pack.flat());
    count += pack.length;
  }
  return new Set(past.slice(0, count).flat().map((message) => message.id));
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
