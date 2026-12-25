/**
 * Une question écrite en texte vaut `demander_precision` (24 décembre 2026, mesures du lot 1). Pur,
 * par règles, sans modèle.
 *
 * `qwen3.5:4b` pose la bonne question (« Quel site souhaitez-vous bloquer ? »), mais l'écrit au lieu
 * d'appeler l'outil du filet : la réponse de l'utilisateur (« reddit ») n'était alors rattachée à
 * rien. Une réponse courte qui demande **ce qui manque**, à un tour où aucun outil n'a agi, met donc
 * la demande en attente, comme l'outil.
 *
 * Lot 2 bis (même jour, 45 demandes rejouées) : le même modèle dit aussi ce qui manque sans vraie
 * question (« vous n'avez pas précisé quel fichier », « j'ai besoin de connaître son nom »), ou par
 * une petite liste (« Pourriez-vous m'indiquer : 1. Le nom du fichier 2. La destination »).
 *
 * Lot 4 (25 décembre 2026) : la liste est parfois suivie d'une phrase (« Une fois ces informations fournies,
 * je pourrai procéder »), ou annoncée par « il manque des détails : 1. Quel est le nom ? 2. Quelle est la destination ? ».
 *
 * Prudence : une politesse (« Autre chose ? »), une offre (« Tu veux que je cherche ? ») ou une
 * question de conversation (« Et toi, quel film préfères-tu ? ») n'est pas une demande de précision.
 */
import { POLITE_QUESTION, readRequest } from './claimGuard.js';
import type { OrchestraTeam } from './orchestraTeams.js';

export interface TextQuestion {
  question: string;
  /** Les choix proposés dans le texte (trois au plus), pour comprendre « le deuxième ». */
  choices: string[];
}

/** Au-delà, la réponse n'est plus « une question » : elle a dit autre chose. */
const REPLY_MAX = 400;
/** Une petite liste de ce qui manque (« Pourriez-vous m'indiquer : 1. … 2. … ») prend plus de place. */
const LIST_REPLY_MAX = 700;
const SENTENCES_MAX = 4;
const CHOICES_MAX = 3;

/**
 * Équipes où une question fait partie de la discussion : il faut un ordre (« ouvre l'appli ») pour
 * que la question porte sur lui.
 */
const TALKING_TEAMS: ReadonlySet<OrchestraTeam> = new Set<OrchestraTeam>(['conversation', 'code', 'tete']);

const QUEL = "(?:quels?|quelles?|lequel|laquelle|lesquels|lesquelles)";
const LEADS = "(?:(?:et|mais|alors|donc|d'accord|ok|oui|bien sûr|très bien|parfait|désolée?|pardon|excuse-moi|excusez-moi)(?!\\p{L})[\\s,:!–—-]*)*";
/** « Quel site… ? », « Dans quel dossier ? », « Où… ? », « Que veux-tu écouter ? » */
const STARTS = new RegExp(
  `^${LEADS}(?:(?:dans|sur|pour|à|de|vers|depuis|avec|en|par|chez|sous|jusqu'à) |d')?(?:${QUEL}|qui|quoi|où|combien|quand|c'est quoi|que (?:veux|voul|souhait|dois|faut)\\p{L}*|qu'est-ce que (?:tu|vous)|comment (?:veux|voul|souhait|dois|faut|s'appel)\\p{L}*)(?!\\p{L})`,
  'u',
);
/** « Tu veux fermer quel logiciel ? », « Je l'envoie à qui ? » */
const INSIDE = new RegExp(`(?<!\\p{L})(?:${QUEL}|(?:à|pour|avec|chez) qui|(?:à|de|sur|avec) quoi|c'est quoi)(?!\\p{L})`, 'u');
const ENDS = /(?<!\p{L})(?:où|quand|qui|quoi|combien)\s*\?$/u;
/** « Peux-tu me préciser le nom du site ? » */
const SPECIFY =
  /(?<!\p{L})(?<!(?:je|j'|nous) )(?:(?:peux|pourrais|pouvez|pourriez)[ -](?:tu|vous)|(?:tu|vous) (?:peux|pourrais|pouvez|pourriez)) (?:me |m'|nous )?(?:le |la |l'|les )?(?:préciser|indiquer|donner|dire|rappeler)(?!\p{L})/u;
/** « Précise-moi le nom du site. » : une question sans point d'interrogation. */
const TELL_ME = new RegExp(`^${LEADS}(?:dis|dites|précise|précisez|indique|indiquez|donne|donnez)-moi (?:d'abord |juste |simplement )?(?:${QUEL}|le |la |l'|où|à qui)`, 'u');
/** « Veuillez me préciser le nom du fichier. », « Merci de me donner l'adresse. » */
const PLEASE_TELL =
  /(?<!\p{L})(?:veuillez|merci de|il faudrait) (?:me |m'|nous )(?:le |la |les )?(?:préciser|indiquer|donner|dire|fournir|communiquer)(?!\p{L})/u;
const DETAIL = "(?:nom|adresse|emplacement|chemin|destinataire|titre|sujet|date|heure|durée|ville|site|fichier|dossier|destination|numéro)s?";
/** « Vous n'avez pas précisé quel fichier », « j'ai besoin de connaître son nom », « il me manque l'adresse ». */
const MISSING = [
  new RegExp(`(?<!\\p{L})(?:pas|sans) (?:indiqu|précis|di[ts]|mentionn|spécifi|donn|nomm)\\p{L}* (?:[^.?!]{0,30}?)(?:${QUEL}|où|à qui|(?:le |la |l'|son |sa |leur )${DETAIL})(?!\\p{L})`, 'u'),
  new RegExp(`(?<!\\p{L})(?:j'(?:ai|aurais) besoin (?:de (?:connaître|savoir)|(?=d))|je dois (?:connaître|savoir)|il (?:me|nous) (?:manque|faut|faudrait))[^.?!]{0,40}?(?:${QUEL}|où|à qui|(?<!\\p{L})${DETAIL})(?!\\p{L})`, 'u'),
];
/** « Il manque des détails importants : » : la liste de questions qui suit est ce qui manque. */
const MISSES = /(?<!\p{L})(?:(?:il|me|nous) (?:me |nous |en )?manque(?:nt)?|j'ai (?:encore )?besoin d|pas (?:assez|suffisamment) (?:de |d')|(?:trop|un peu) vague)/u;
/** « Voulez-vous que je vous demande le nom du site ? » : une question posée de travers, pas une offre. */
const ASKS_TO_ASK = new RegExp(`(?:veux|voulez|souhaites|souhaitez)(?:[ -](?:tu|vous))? que je (?:te|vous) demande (?:${QUEL}|(?:le |la |l'|son |sa )${DETAIL})(?!\\p{L})`, 'u');
/** « Le Bureau ou Documents ? » */
const EITHER = /^[^?]{1,60} ou (?!pas(?!\p{L})|non(?!\p{L}))[^?]{1,40}\?$/u;

/** « Quelle autre… », « et ensuite ? », « ce que je peux faire pour toi » : la suite de la discussion, pas ce qui manque. */
const GOES_ON = new RegExp(
  `(?<!\\p{L})(?:${QUEL} autres?|d'autres?|ensuite|puis-je|(?:que|ce que) je (?:fasse|peux|puisse|pourrais|devrais)|(?:tu|vous) (?:veux|voulez|souhait\\p{L}*|aimer\\p{L}*) faire|(?:veux|voulez|souhaites|souhaitez)-(?:tu|vous) faire|pour (?:t'|vous )aider|autorisation|confirmer)(?!\\p{L})`,
  'u',
);

/** « Tu veux que je cherche ? » : une offre. « Dans quel dossier veux-tu que je cherche ? » demande bien ce qui manque. */
const OFFER =
  /(?<!\p{L})(?:veux|voulez|voudrais|voudriez|souhaites|souhaitez|préfères|préférez|aimerais|aimeriez)(?:[ -](?:tu|vous))? qu(?:e |'|and )/u;
/** Avant l'offre seulement : « tu veux que je regarde quels programmes tournent ? » reste une offre. */
const ASKS_WHICH = new RegExp(`(?<!\\p{L})(?:${QUEL}|combien|où|(?:à|pour|avec|chez) qui)(?!\\p{L})`, 'u');

function plain(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/[’‘]/g, "'").replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
}

function asks(sentence: string): boolean {
  const text = plain(sentence).replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^?.]*$/u, '');
  if (GOES_ON.test(text)) return false;
  if (ASKS_TO_ASK.test(text) || PLEASE_TELL.test(text)) return true;
  const offer = text.search(OFFER);
  if ((offer >= 0 || POLITE_QUESTION.test(text)) && !ASKS_WHICH.test(offer >= 0 ? text.slice(0, offer) : text)) return false;
  if (!text.endsWith('?')) return TELL_ME.test(text);
  return STARTS.test(text) || INSIDE.test(text) || ENDS.test(text) || SPECIFY.test(text) || TELL_ME.test(text) || (EITHER.test(text) && !NOT_A_CHOICE.test(text));
}

/** Un choix est un nom (« le Bureau »), pas un morceau de phrase (« tu préfères un brouillon »). */
const NOT_A_CHOICE = /(?<!\p{L})(?:tu|vous|je|j'|et|par exemple|qu\p{L}*|voul\p{L}*|veux|préf\p{L}*|souhait\p{L}*)(?!\p{L})|\p{L}-(?:il|elle|ils|elles|on|tu|vous|je)(?!\p{L})/iu;

/** « Bureau, Documents ou Images ? » : des choix courts, sans verbe à interpréter. */
function listedChoices(sentence: string): string[] {
  if (!/\?\s*$/u.test(sentence)) return [];
  const text = sentence.replace(/[*_`]/g, '').replace(/\s*\?\s*$/u, '').trim();
  if (!/ ou /u.test(text) || NOT_A_CHOICE.test(text)) return [];
  const parts = text.split(/\s*,\s*|\s+ou\s+/u).map((part) => part.trim()).filter(Boolean);
  return parts.length <= CHOICES_MAX && parts.every((part) => part.split(/\s+/u).length <= 5) ? parts : [];
}

const BULLET = /^\s*(?:[-*•–]|\d+[.)])\s+(.+)$/u;

/**
 * La réponse demande-t-elle ce qui manque pour faire la demande ? Rend la question et ses choix, ou
 * `null`. `team` absente (l'enceinte ne connaît pas l'équipe) : lue comme une équipe de discussion.
 */
export function missingInfoQuestion(reply: string, about: { request: string; team?: OrchestraTeam }): TextQuestion | null {
  const said = reply.trim().replace(/\*\*|__/gu, '');
  if (!said || said.length > LIST_REPLY_MAX) return null;
  const request = readRequest(about.request);
  if (request.drafting || request.smallTalk) return null;
  const talking = about.team === undefined || TALKING_TEAMS.has(about.team);
  if (talking && (request.question || request.groups.size === 0)) return null;

  const lines = said.split(/\n+/u);
  const bullets = lines.map((line) => BULLET.exec(line)?.[1]?.replace(/[*_`]/g, '').replace(/[.?!;]+\s*$/u, '').trim()).filter((item): item is string => Boolean(item));
  // Une ligne qui annonce la liste (« … préciser : ») finit une phrase, même sans point.
  const prose = lines.filter((line) => !BULLET.test(line)).map((line) => line.trim());
  const sentences = prose
    .join('\n')
    .split(/(?<=[.!?…])\s+|(?<=:)\n+/u)
    .map((part) => part.replace(/\s+/gu, ' ').trim())
    .filter((part) => /\p{L}/u.test(part));
  if (sentences.length === 0 || sentences.length > SENTENCES_MAX) return null;

  // « Pourriez-vous m'indiquer : 1. Le nom du fichier. 2. La destination ? » : la liste est la question.
  const lead = sentences.find((sentence) => /:$/u.test(sentence) && !GOES_ON.test(plain(sentence)) && (SPECIFY.test(plain(sentence)) || PLEASE_TELL.test(plain(sentence))));
  if (lead && bullets.length > 0) {
    // « … me dire lequel : a, b » propose des choix ; « … m'indiquer : le nom, la destination » énumère ce qui manque.
    const offered = new RegExp(`(?<!\\p{L})${QUEL}(?!\\p{L})`, 'u').test(plain(lead));
    return { question: offered ? lead : bullets[0]!, choices: offered && bullets.length <= CHOICES_MAX ? bullets : [] };
  }
  const announced = sentences.some((sentence) => /:$/u.test(sentence) && !GOES_ON.test(plain(sentence)) && MISSES.test(plain(sentence)));
  if (announced && bullets.length > 0 && lines.filter((line) => BULLET.test(line)).every((line) => asks(line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/u, '')))) {
    return { question: `${bullets[0]!.trimEnd()} ?`, choices: [] };
  }
  if (said.length > REPLY_MAX) return null;

  // La question est la dernière phrase, ou l'avant-dernière (« … ? Donne-moi son nom exact. »).
  for (let index = sentences.length - 1; index >= Math.max(0, sentences.length - 2); index -= 1) {
    const sentence = sentences[index]!;
    if (!asks(sentence)) continue;
    const own = listedChoices(sentence);
    const before = sentences[index - 1];
    // « Quel dossier ? Bureau ou Documents ? » : la question est la phrase d'avant, les choix sont là.
    const question = own.length > 0 && before && asks(before) ? before : sentence;
    const after = sentences[index + 1];
    const choices = bullets.length > 0 && bullets.length <= CHOICES_MAX ? bullets : own.length > 0 ? own : after ? listedChoices(after) : [];
    return { question, choices };
  }
  const missing = sentences.find((sentence) => !GOES_ON.test(plain(sentence)) && MISSING.some((pattern) => pattern.test(plain(sentence))));
  return missing ? { question: missing, choices: [] } : null;
}
