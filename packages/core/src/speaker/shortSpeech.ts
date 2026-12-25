import { foldRequest } from '../agent/teamIntents.js';
import { speechTextForSpeaker } from './speaker.js';

/**
 * Réponses courtes à l'oral (lot 5b, 25 décembre 2026) : une enceinte et Siri disent une ou deux phrases ;
 * le reste s'écrit dans la discussion, en entier. « Dis-m'en plus » lit la suite de ce qui est déjà
 * écrit : ni recherche ni modèle. Pur.
 */

/** Phrases dites d'une réponse, à une enceinte et par Siri. */
export const SPOKEN_SENTENCES = 2;
/** Une première phrase plus longue que ça vaut les deux. */
export const SPOKEN_CHARS = 300;
/** « Dis-m'en plus » : ce qui se dit d'une traite. */
const MORE_SENTENCES = 5;
const MORE_CHARS = 700;

export const SIRI_DETAIL = 'Le détail est dans Jarvis.';
const MORE_LEFT = 'Il en reste : dis « la suite ».';

/** Ajouté aux consignes d'une équipe quand la réponse sera dite par une enceinte ou par Siri. */
export const SHORT_SPEECH_PROMPT =
  'Ta réponse sera dite à voix haute par un appareil sans écran, qui n’en dit que les deux premières phrases. Commence donc par la réponse elle-même, en une ou deux phrases courtes qui se suffisent : le résultat, le chiffre ou le nom, sans introduction ni liste. S’il y a plus à savoir, écris le détail ensuite, il se lira à l’écran. Une demande simple tient en une phrase. Si tu as une question à poser, pose-la dès la première phrase.';

/** Une réponse découpée comme elle se dit : une phrase, ou une ligne de liste, à la fois. */
export function speechSentences(text: string): string[] {
  return speechTextForSpeaker(text, Number.MAX_SAFE_INTEGER)
    .split(/\n+|(?<=[.!?…])\s+/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

/**
 * Compte ce qui se dit. Ne comptent pas pour une phrase : un morceau qui finit par une virgule ou
 * deux-points (« Voici les deux : », ou une phrase commencée avant sa fin), un titre ou un mot de liste.
 * Juste après, une question se dit aussi : sans elle, Jarvis attendrait une réponse à ce qu'il n'a pas
 * demandé.
 */
export class SpokenHead {
  private sentences = 0;
  private chars = 0;
  private asked = false;

  constructor(private readonly limit = SPOKEN_SENTENCES) {}

  /** Vrai : cette phrase se dit. Faux : elle reste à lire, et rien ne se dit après elle. */
  take(sentence: string): boolean {
    if (this.sentences >= this.limit || this.chars >= (this.limit * SPOKEN_CHARS) / SPOKEN_SENTENCES) {
      if (this.asked || !sentence.endsWith('?')) return false;
      this.asked = true;
      return true;
    }
    this.chars += sentence.length;
    const label = !/[.!?…]$/.test(sentence) && sentence.split(' ').length < 4;
    if (!label && !/[,;:]$/.test(sentence)) this.sentences += 1;
    return true;
  }
}

function headLength(sentences: readonly string[]): number {
  const head = new SpokenHead();
  const cut = sentences.findIndex((sentence) => !head.take(sentence));
  return cut === -1 ? sentences.length : cut;
}

/** Ce que Siri dit d'une réponse déjà entière : la tête, où lire le reste, et la question de la fin. */
export function shortSpeech(reply: string, detail: string): string {
  const sentences = speechSentences(reply);
  const said = headLength(sentences);
  if (said === sentences.length) return reply;
  const last = sentences.at(-1)!;
  return [...sentences.slice(0, said), detail, ...(last.endsWith('?') ? [last] : [])].join('\n').replace(/([.!?…])\n/g, '$1 ');
}

const REST = '(?:la suite|le reste|la fin|(?:le|les|plus de|tous les|un peu plus de) details?)';
const MORE = new RegExp(
  '^(?:(?:oui|ok|vas y|et|bon|alors|ah|euh|jarvis|non|bah|ben|tu peux|peux tu|tu pourrais|s il te plait) )*' +
    `(?:(?:dis|dit|di|dix) (?:m|moi|man|mon) (?:z )?(?:en )?(?:un peu )?plus|m en dire (?:un peu )?plus|(?:me |m )?(?:donner?|raconter?|lire|lis|dire|dis)(?: moi)? ${REST}|${REST}|continuer?(?: a lire| de lire)?|developper?|en details?|plus de details?)` +
    '(?: (?:s il te plait|stp|jarvis|merci|la dessus|sur ca|alors))*$',
);

/** « Dis-m'en plus », « la suite », « donne-moi le détail ». */
export function asksForMore(text: string): boolean {
  return MORE.test(foldRequest(text).replace(/[^a-z0-9]+/g, ' ').trim());
}

/** Où en est la lecture d'une réponse : son texte, et la première phrase pas encore dite. */
export interface ReadingPlace {
  reply: string;
  next: number;
}

/** La réponse vient d'être dite : ce qui reste commence là. `null` : tout est dit. */
export function readingAfter(reply: string): ReadingPlace | null {
  const sentences = speechSentences(reply);
  const next = headLength(sentences);
  return next < sentences.length ? { reply, next } : null;
}

/** La suite à dire, et où elle s'arrête. */
export function readMore(place: ReadingPlace): { text: string; place: ReadingPlace | null } {
  const sentences = speechSentences(place.reply);
  const said: string[] = [];
  let index = place.next;
  while (index < sentences.length && said.length < MORE_SENTENCES) {
    const sentence = sentences[index]!;
    if (said.length > 0 && said.join(' ').length + sentence.length > MORE_CHARS) break;
    said.push(sentence);
    index += 1;
  }
  const left = index < sentences.length;
  return { text: [...said, ...(left ? [MORE_LEFT] : [])].join('\n'), place: left ? { ...place, next: index } : null };
}
