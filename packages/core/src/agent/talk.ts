/**
 * Parler d'autre chose, puis y revenir (tâches 04a, 04b et 04d de l'équipe, 28 décembre 2026). Pur, sans modèle.
 *
 * Mesures avec le vrai modèle : après une image, « c'est profond comment un lac ? » refaisait l'image, et
 * « il est dans quel pays ? » cherchait un pays dans le dessin. Deux causes : l'équipe Conversation relisait
 * les détails des images, et une petite phrase qui prolonge une réponse partait chez l'équipe d'avant.
 */
import { NOM_DIT_TETE, NOM_LISIBLE_DIT } from '../modeles/fiches.js';
import { lastAction, readChange } from './suites.js';
import { startsWithOrder } from './plan.js';
import { foldRequest } from './teamIntents.js';
import { exchangesOf } from '../history/budget.js';
import { isImageToolName } from '../images/intent.js';
import { detectStockRequest } from '../market/stockIntent.js';
import type { ChatMessage } from '../types.js';

const LEAD = /^(?:(?:ok|okay|bon|ben|bah|euh+|ah|oh|alors|du coup|dis|jarvis|super|merci|d'accord|mais|voila)[ ,.!]+)+/u;
const flat = (text: string): string => foldRequest(text).replace(/\s*[.!…]+$/u, '').replace(LEAD, '').trim();
const words = (text: string): number => text.split(/[ '-]+/u).filter(Boolean).length;

/* ------------------------------------------------------------------ */
/* Ce que la Conversation relit                                         */
/* ------------------------------------------------------------------ */

const IMAGE_WORD = /\b(?:im+ages?|imajes?|dessins?|dessine\w*|illustrations?|stickers?|logos?|visuels?|miniatures?|graine|imager|couleurs?)\b/u;
const QUESTION = /\?\s*$|^(?:c'est|qu'est|quel|quoi|qui|pourquoi|comment|combien|quand|ou|est-ce|il y a|y a)(?![a-z])/u;
/** « Un lac en général » : la chose en général, pas celle du dessin. « Il y a une erreur ? » parle du dessin. */
const IN_GENERAL = /\b(?:en general|en moyenne|d'habitude|dans la vraie vie)\b|^c'est quoi (?:une?|des) /u;

/** « C'est profond comment un lac ? », « quelle est la capitale du Pérou ? » : une question de culture, pas sur le dessin. */
const SOMETHING_ELSE = /(?:comment|combien) (?:une?|des) [a-z]{3,}|^quel(?:le)?s? (?:est|sont) (?:la |le |les |l')/u;

const madeImage = (exchange: readonly ChatMessage[]): boolean =>
  exchange.some((message) => (message.role === 'tool' && isImageToolName(message.toolName ?? '')) || message.toolCalls?.some((call) => isImageToolName(call.name)));

/** La phrase parle-t-elle encore de l'image d'avant ? */
function aboutImage(text: string, before: readonly (readonly ChatMessage[])[]): boolean {
  const plain = flat(text);
  if (IMAGE_WORD.test(plain)) return true;
  if (QUESTION.test(plain) && IN_GENERAL.test(plain)) return false;
  // « La maison, elle a combien de fenêtres ? » : un mot du dessin, avec « la ».
  const drawn = new Set(
    before
      .filter(madeImage)
      .flatMap((exchange) => flat(exchange.find((message) => message.role === 'user')?.content ?? '').split(/[^a-z]+/u))
      .filter((word) => word.length >= 4),
  );
  if ([...plain.matchAll(/(?:^|[ ,])(?:la |le |les |l'|ma |mon |cette |ce )([a-z]{4,})/gu)].some((found) => drawn.has(found[1]!))) return true;
  return before.length > 0 && madeImage(before.at(-1)!) && !SOMETHING_ELSE.test(plain);
}

/** L'historique de l'équipe Conversation : sans les échanges d'images quand la phrase parle d'autre chose. */
export function talkHistory(messages: readonly ChatMessage[], text: string): ChatMessage[] {
  const exchanges = exchangesOf([...messages]);
  const said = exchanges.at(-1);
  const before = exchanges.slice(0, -1);
  if (!said || !before.some(madeImage) || aboutImage(text, before)) return [...messages];
  return [...before.filter((exchange) => !madeImage(exchange)), said].flat();
}

/* ------------------------------------------------------------------ */
/* Une petite phrase qui prolonge la réponse                            */
/* ------------------------------------------------------------------ */

const STARTS_AND = /^et (?:du coup |sinon )?(?:le|la|les|l'|un|une|pour|si|avec|sans|en|dans|pourquoi|comment|celui|celle)(?![a-z])/u;
const ABOUT_IT = /^(?!il y a |ils? (?:a|ont) dit |ils disent |ca (?:donne|dit) )(?:il|elle|ils|elles|ca|c'est) .*(?:\?$|(?<![a-z])(?:quoi|qui|quel(?:le)?s?|combien|comment|ou|pourquoi|quand)(?![a-z]))/u;
const WHICH_ONE = /(?<![a-z])(?:laquelle|lequel|lesquel(?:le)?s)(?![a-z])|^(?:le|la|les) (?:plus|moins|premiere?|deuxieme|seconde?|troisieme|derniere?|meilleure?) .*(?:\?$|quoi|quel)/u;
const PICKS = /^(?:je|on) (?:pars|part|prends|prend|choisis|choisit|vais|va|reste|garde) (?:plutot |donc )?(?:(?:sur|avec|pour) )?(?:celle|celui|ceux|celles|la|le|les) ?-?(?:la|ci|premiere?|deuxieme|seconde?|troisieme|derniere?|meme)(?![a-z])/u;
/** « Et si on allumait… », « pourquoi pas le noter ? » : peut-être une action, le tri décide. */
const SUGGESTS = /^(?:et |du coup )*(?:si (?:on|tu|vous|je|j')(?![a-z])|pourquoi pas (?:(?:le|la|les|en|y|me|te|lui) |l')?(?!noyer|fer(?![a-z])|cuir(?![a-z])|hiver)(?:[a-z]*[^i]er|[a-z]+ir|mettre|ecrire|lire|eteindre|faire|refaire)(?![a-z]))/u;
const WHY = /^(?:pourquoi (?:pas )?|explique (?:plus|mieux|autrement|encore))/u;
/** Un outil sait mieux, ou c'est une affaire à lui : ces phrases suivent le tri habituel. */
const NOT_TALK =
  /\b(?:mon|ma|mes|agenda|calendrier|rendez-vous|mails?|gmail|message|rappels?|minuteur|reveil|alarme|listes?|notes?|carnet|memoire|musique|chansons?|morceaux?|spotify|playlist|volume|son|meteo|temps|pluie|pleut|degres|fichiers?|dossiers?|documents?|imprimante|impression|lumieres?|lampes?|telephone|pc|ordi|ordinateur|site|internet|google|actu\w*|cours|bourse|coute\w*|prix|tarif|infos?|informations?|nouvelles|match\w*|score|resultats?|chauffage|clim\w*|radiateurs?|tele|television|volets?|prises?|enceintes?|ecran|bureau|cherch\w+|enregistr\w+|allum\w+|etein\w+|aujourd'hui|demain|hier|maintenant|ce soir|cette semaine|im+ages?|dessins?|heure)\b/u;

/**
 * « Et le plus profond du monde ? », « il est dans quel pays ? », « bon je pars sur celle-là, en deux mètres »,
 * juste après une réponse donnée sans outil : la Conversation continue. La consigne à lui donner ; `null` :
 * la phrase suit son chemin. `history` : sans la phrase du tour. À lire après toutes les règles.
 */
export function talkFollowUp(text: string, history: readonly ChatMessage[], now: number = Date.now()): string | null {
  const plain = flat(text);
  if (!plain || words(plain) > 14 || text.trim().startsWith('/') || NOT_TALK.test(plain) || SUGGESTS.test(plain) || startsWithOrder(text)) return null;
  // « Et la télé, éteins-la », « il a dit quoi Paul ? » : un ordre plus loin, ou quelqu'un d'autre.
  if (text.split(/[,;:]/u).slice(1).some((part) => startsWithOrder(part))) return null;
  if (ABOUT_IT.test(plain) && /(?:quoi|comment|où|quand|combien|sur|dans) \p{Lu}/u.test(text)) return null;
  const past = lastAction(history, now);
  if (!past || past.tool !== null || detectStockRequest(past.request) || startsWithOrder(past.request)) return null;
  const reply = history.at(-1);
  if (reply?.role !== 'assistant' || !reply.content.trim() || reply.private) return null;
  const change = readChange(text);
  if (change && (startsWithOrder(change.said) || NOT_TALK.test(change.plain))) return null;
  const corrects = change?.how === 'non' && !change.question && words(change.plain) <= 8;
  if (!corrects && ![STARTS_AND, ABOUT_IT, WHICH_ONE, PICKS, WHY].some((pattern) => pattern.test(plain))) return null;
  const said = [...past.earlier.slice(-1), past.request].map((request) => `« ${request.replace(/\s+/gu, ' ').slice(0, 160)} »`).join(', puis ');
  return [
    'SUITE DE LA DISCUSSION.',
    `Il vient de dire ${said}, et tu lui as répondu juste au-dessus.`,
    'Sa petite phrase continue ce sujet-là : « il », « elle », « celle-là », « la plus… » parlent de ta dernière réponse.',
    'Réponds directement avec ce que tu sais, en nommant la chose dont vous parlez. S’il choisit ou corrige, redis son choix complet en une phrase. Aucune action n’a été faite, n’en annonce aucune.',
    'Si c’est en fait une autre demande (une action, une information du jour), ne réponds pas de mémoire : passe-la à l’équipe qu’il faut.',
  ].join(' ');
}

/* ------------------------------------------------------------------ */
/* « Ajoute-la à ma liste » : quoi ?                                    */
/* ------------------------------------------------------------------ */

const ADD_IT = /^(?:(?:tu peux |peux-tu )?(?:me )?)(?:r?ajoute[rz]?|mets?|note|inscris)[- ](?:moi[- ])?(?:le|la|les|l'|ca|cela)(?: aussi| donc)? (?:a|sur|dans) (?:la |ma |mes )(?:listes?|courses|taches)(?![a-z])/u;

/** « Ajoute-la à ma liste de courses » : la chose vient de la discussion. */
export const addsWhatWasSaid = (text: string): boolean => ADD_IT.test(flat(text));

export const WHAT_IS_IT_PROMPT =
  'On te donne la fin d’une discussion, puis un ordre avec « le », « la », « les » ou « ça ». Dis de quelle chose parle cet ordre : son nom court avec ses détails choisis (matière, taille, quantité), 8 mots au plus, seulement avec des mots de la discussion. Tiens compte du dernier choix de l’utilisateur. Écris seulement ce nom, sans phrase. Si tu n’es pas sûr, écris : ?';

/** Les derniers échanges, pour la question au modèle. */
export function lastTalk(history: readonly ChatMessage[], turns = 10): string {
  return exchangesOf(history.filter((message) => !message.private && !message.direct))
    .slice(-turns)
    .flat()
    .filter((message) => message.role !== 'tool' && message.content.trim())
    .map((message) => `${message.role === 'user' ? 'Lui' : 'Jarvis'} : ${message.content.replace(/\s+/gu, ' ').slice(0, 240)}`)
    .join('\n');
}

/** « Je ne sais pas », « pas sûr » : le modèle hésite, ce n'est pas un nom. */
const NOT_A_NAME = /^(?:je|j'|tu|il|elle|on|nous|vous|pas|aucune?|rien|non|oui|ok|ca|cela|c'est|peut-etre|desolee?|inconnue?|impossible|quelque chose)(?![a-z])/u;
/** « Je prends le chêne » : le dernier choix doit être dans le nom. */
const CHOICE = /(?<![a-z])(?:je|on) (?:prends|prend|choisis|choisit|garde|pars sur|part sur|vais prendre|va prendre) (?:le |la |les |l'|du |une? )(?!premier|deuxieme|second|troisieme|dernier|meme)([a-z]{4,})/gu;
const LINKS = new Set(['une', 'des', 'les', 'aux', 'sur', 'dans', 'avec', 'pour', 'par', 'metre', 'metres']);
const NUMBERS: Readonly<Record<string, string>> = { deux: '2', trois: '3', quatre: '4', cinq: '5', six: '6', dix: '10', cent: '100' };

/** Le nom écrit par le modèle, si chaque mot a bien été dit dans la discussion ; `null` : on demande. */
export function namedThing(reply: string, talk: string): string | null {
  const name = reply.trim().split('\n')[0]!.replace(/^[\s«"“'-]+|[\s»"”'.]+$/gu, '').replace(/^(?:la|le|les|l['’])\s*/iu, '').trim();
  if (!name || name.includes('?') || name.length > 80 || words(foldRequest(name)) > 12) return null;
  if (NOT_A_NAME.test(foldRequest(name))) return null;
  const heard = foldRequest(talk);
  const chosen = [...heard.matchAll(CHOICE)].at(-1)?.[1];
  if (chosen && !foldRequest(name).includes(chosen.replace(/(?:s|x)$/u, ''))) return null;
  const parts = foldRequest(name).split(/[^a-z0-9]+/u).filter((word) => (word.length >= 3 && !LINKS.has(word)) || /\d/u.test(word));
  if (!parts.some((word) => /[a-z]{3}/u.test(word))) return null;
  const known = parts.every((word) => {
    if (heard.includes(word.replace(/(?:s|x)$/u, ''))) return true;
    // « 1,80 m » écrit pour « un mètre quatre-vingts » : le nombre est vérifié sur ce qui a été dit.
    if (word === '80' || word === '180') return /quatre[- ]vingts?/u.test(heard);
    return /^\d+$/u.test(word) && (word === '1' ? /\bun metre\b/u.test(heard) : Object.entries(NUMBERS).some(([said, digit]) => digit === word && new RegExp(`\\b${said}\\b`, 'u').test(heard)));
  });
  return known ? name : null;
}

const HEAD = String.raw`(?:${NOM_DIT_TETE}|(?:ta|la) t[êe]te)`;
const TO_THE_HEAD = new RegExp(
  String.raw`^(?:(?:jarvis|euh+|ok|bon|alors|dis|et)[ ,]+)*(?:(?:tu peux |peux-tu |est-ce que tu peux )?(?:demande[rsz]?|dis|dire)(?:[- ]moi)? [àa] ${HEAD}|(?:passe|laisse) la main [àa] ${HEAD} pour)[ ,:]*(.+)$`,
  'iu',
);

/**
 * « Demande à Qwen 4 de me préparer un plan » → « Peux-tu me préparer un plan ? » (tâche 04e). Tant que la
 * phrase disait « demande à Qwen 4 », il répondait qu'il n'avait personne à qui la transmettre. `null` : la
 * phrase ne passe pas par quelqu'un, ou se lit mal : elle reste telle quelle.
 */
export function headRequest(text: string): string | null {
  const said = text.normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
  const rest = said.length > 600 ? undefined : TO_THE_HEAD.exec(said)?.[1]?.trim();
  if (!rest) return null;
  const bare = rest.replace(/[\s.!?]+$/u, '');
  const todo = /^(?:de |d')(?!(?:quatre|autres?|notre|votre)(?!\p{L}))((?:ne pas |me |m'|nous |lui |te |t'|le |la |les |l'|y |en )*[\p{L}-]+(?:er|ir|re|oir)(?!\p{L}).*)$/iu.exec(bare)?.[1];
  if (todo) return `Peux-tu ${todo.replace(/^t(?:e |')/iu, (it) => (it.endsWith(' ') ? 'me ' : "m'"))} ?`;
  // « Dis à Qwen 4 la réunion est à 15 h » annonce quelque chose, ne demande rien.
  if (/demande/iu.test(said.slice(0, said.length - rest.length)) && /^(?:une?|des|du|deux|trois|quelques|la|le|les|l')(?: |(?<='))/iu.test(bare)) return `Donne-moi ${bare}`;
  if (/^(?:ce qu|quel|pourquoi|comment|combien|o[ùu] )/iu.test(bare)) return `Dis-moi ${bare}`;
  return null;
}

/** « Réfléchis bien » (tâche 04e) : c'est déjà lui qui répond. */
export const HEAD_CALLED_NOTE =
  `TU ES LA TÊTE DE JARVIS, celle que l’utilisateur appelle aussi ${NOM_LISIBLE_DIT}. Il a demandé que ce soit toi : sa demande t’a déjà été transmise, tu n’as personne d’autre à joindre. « Demande à ta tête de… », « demande à ${NOM_LISIBLE_DIT} de… », « réfléchis bien » : fais toi-même ce qui suit. Ne dis jamais que tu ne peux pas joindre quelqu’un, et parle de toi comme de Jarvis.`;
