/**
 * « Camille passe quel jour déjà ? » : une question sur ce qui a été dit dans la discussion (mission
 * « outils manquants », lot 5b). Pur, sans modèle.
 *
 * Mesure du 25 décembre 2026 : le modèle cherchait dans la mémoire, n'y trouvait rien, et inventait. La
 * réponse est dans la discussion elle-même : les échanges qui en parlent sont relus tels quels et donnés à
 * l'équipe Conversation. Si rien n'en parle, la règle ne dit rien et la question suit son chemin.
 */
import type { ChatMessage } from '../types.js';
import { foldRequest } from './teamIntents.js';

const WHICH = '(?:qui|quoi|que|qu|quel(?:le)?s?|laquelle|lequel|lesquel(?:le)?s|combien|quand|ou|comment|a quelle|de quelle)';
const WHICH_ALREADY = new RegExp(`(?:^|[ ,'])${WHICH}(?![a-z]).*(?:^|[ ,])deja(?![a-z])|(?:^|[ ,])deja[ ,]+${WHICH}(?![a-z])`, 'u');
const SAID = '(?:dit|choisi|decide|parle|pris|retenu|convenu|propose|conseille|prevu|note|garde|opte)';
const WE_SAID = new RegExp(`(?:^|[ ,'])(?:on|nous|tu(?: m')?|tu me l'|je(?: t')?|j'|je te l')[ ]?(?:avait|avais|avions|a|as|ai|avons)[ ]?${SAID}(?![a-z])`, 'u');
const HAS_WHICH = new RegExp(`(?:^|[ ,'])${WHICH}(?![a-z])`, 'u');
const IT_WAS = new RegExp(`^c'etait (?:${WHICH})(?![a-z])`, 'u');
/** Ailleurs que dans la discussion, ou une question à laquelle un outil répond mieux. */
const ELSEWHERE = /\b(?:mails?|gmail|agenda|rendez-vous|calendrier|internet|web|google|fichiers?|dossiers?|documents?|memoire|spotify|chanson|morceau|musique|meteo|il est|on est)\b/u;

/** La phrase demande de retrouver ce qui a été dit, choisi ou prévu un peu plus tôt. */
export function asksAboutEarlier(text: string): boolean {
  const plain = foldRequest(text).replace(/[ .!?…]+$/u, '');
  if (!plain || plain.length > 160 || ELSEWHERE.test(plain)) return false;
  return WHICH_ALREADY.test(plain) || IT_WAS.test(plain) || (WE_SAID.test(plain) && HAS_WHICH.test(plain));
}

/** Les mots qui posent la question ne disent pas de quoi elle parle. */
const EMPTY = new Set(
  ('deja quel quelle quels quelles laquelle lequel lesquels lesquelles combien quand comment etait avait avais avions etais choisi decide parle parler convenu ' +
    'propose conseille prevu retenu devais devait dois pour dans avec sans sont suis elle elles nous vous leur leurs cette cela tout tous toute toutes plus moins ' +
    'jour jours heure heures fois chose truc couleur passe rappelle rappeler donc alors encore aussi comme meme tres bien faire fait etre avoir')
    .split(' '),
);

/** Le début d'un mot : « perceuse » et « perceuses », « portail » et « portails ». */
const stem = (word: string): string => word.slice(0, 5);
/** De quoi parle la phrase, en débuts de mots (cinq lettres). */
export const talkSubjects = (text: string): string[] => [
  ...new Set(
    foldRequest(text)
      .split(/[^a-z0-9]+/u)
      .filter((word) => word.length >= 4 && !EMPTY.has(word))
      .map(stem),
  ),
];

interface Exchange {
  said: string;
  replied: string;
}

function exchanges(messages: readonly ChatMessage[]): Exchange[] {
  const found: Exchange[] = [];
  for (const message of messages) {
    if (message.role === 'user') found.push({ said: message.private ? '' : message.content, replied: '' });
    else if (message.role === 'assistant' && !message.private && message.content.trim() && found.length) found.at(-1)!.replied = message.content;
  }
  return found;
}

const EXCERPT = 240;
const cut = (text: string): string => {
  const line = text.replace(/\s+/gu, ' ').trim();
  return line.length > EXCERPT ? `${line.slice(0, EXCERPT).trimEnd()}…` : line;
};

/** Combien d'échanges sont rendus à l'équipe. */
const KEPT = 4;

/**
 * Les échanges de la discussion qui parlent de la même chose, tels qu'ils ont été dits, avec celui qui suit
 * (« bon, on prend la première »). `history` : sans la question.
 */
export function earlierExchanges(question: string, history: readonly ChatMessage[], inReplies = false): Exchange[] {
  const about = talkSubjects(question);
  if (!about.length) return [];
  const all = exchanges(history);
  const scored = all
    .map((exchange, index) => {
      const words = new Set(talkSubjects(inReplies ? exchange.replied : exchange.said));
      return { index, score: about.filter((word) => words.has(word)).length };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.index - a.index);
  const keep = new Set<number>();
  for (const { index } of scored) {
    for (const wanted of [index, index + 1]) if (keep.size < KEPT && wanted < all.length) keep.add(wanted);
  }
  return [...keep].sort((a, b) => a - b).map((index) => all[index]!).filter((exchange) => exchange.said.trim());
}

/** La consigne de l'équipe Conversation, avec ce qui a été dit ; `null` : la question suit son chemin. */
export function earlierTalkNote(question: string, history: readonly ChatMessage[]): string | null {
  if (!asksAboutEarlier(question)) return null;
  const own = earlierExchanges(question, history);
  // « Le dentiste c'est à quelle heure déjà ? » : c'est Jarvis qui l'avait dit, en lisant l'agenda (tâche 04d).
  const found = own.length ? own : earlierExchanges(question, history, true);
  if (!found.length) return null;
  return [
    'DÉJÀ DIT DANS CETTE DISCUSSION (relu par Jarvis, mot pour mot) :',
    ...found.map(({ said, replied }) => `- L’utilisateur : « ${cut(said)} »${replied ? ` Jarvis : « ${cut(replied)} »` : ''}`),
    'La question porte là-dessus : réponds en une phrase avec ces lignes, sans outil. Si la réponse n’y est pas, dis que tu ne la retrouves pas dans cette discussion.',
  ].join('\n');
}
