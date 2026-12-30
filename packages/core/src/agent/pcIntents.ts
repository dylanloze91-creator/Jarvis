/**
 * Demandes évidentes sur le PC lui-même (outils manquants, lot 3a, 24 décembre 2026) : volume de
 * Windows, veille, arrêt, redémarrage, presse-papiers. Pur, par règles, sans modèle. Sert deux fois :
 * pour envoyer la phrase à l'équipe PC (`orchestra.ts`), et dans les outils eux-mêmes
 * (`tools/equipes/pc.ts`), pour qu'un petit modèle ne fasse pas autre chose que ce qui a été demandé.
 */
import { MUSIC_LIBRARY_TOOLS } from '../media/library.js';
import { redactSecrets } from '../security/redact.js';
import type { ChatMessage } from '../types.js';
import { foldRequest, HOW_TO, order } from './teamIntents.js';

/** « le pécé », « le p c » : ce que la dictée écrit aussi. */
const PC = "(?:pc|p\\.? ?c\\.?|pece|pesse|ordi|ordis|lordi|ordinateurs?|windows)(?![a-z])";
/** « le PC », « mon ordi », « l'ordinateur ». */
const THE_PC = `(?:(?:le|mon|ce|cet|la) |l')?${PC}`;

/** « Coupe le son (précision : le PC) » se lit « coupe le son le pc ». */
function said(text: string): string {
  return foldRequest(text).replace(/ ?\(precision : (.*?)\)[ .!?]*$/u, ' $1');
}

/* ------------------------------------------------------------------ */
/* Volume                                                              */
/* ------------------------------------------------------------------ */

const NAMES_PC = new RegExp(`\\b${PC}|\\bbarre des taches\\b`, 'u');
/** Une autre source de son que le PC : la musique, une enceinte, la voix de Jarvis, une alarme, un appareil. */
const OTHER_SOUND =
  /\b(?:musiques?|spotify|morceaux?|chansons?|playlists?|titres?|albums?|radio|devialet|phantom|enceintes?|salon|chambre|cuisine|tele|television|voix|jarvis|alarme|reveil|sonnerie|minuteur|rappels?|notifications?|micro|telephone|iphone|casque)\b/u;
const SOUND_ORDER = new RegExp(
  `${order('monte|monter|augmente|augmenter|hausse|remonte|remonter|baisse|baisser|diminue|diminuer|rebaisse|reduis|coupe[sz]?|coup|couper|mets|mettre|met|regle|regler|remets|remettre|remet|retablis|rallume')}(?:[- ]moi)?(?: (?:un (?:petit )?peu|legerement|encore|beaucoup|plus))* (?:(?:le |du )?volumm?e|(?:le |du )son)(?![a-z])`,
  'u',
);
/** « Le son de Chrome », « le volume de la vidéo » : une application, que Windows règle à part. */
const SOUND_OF_SOMETHING = new RegExp(`\\b(?:son|volumm?e) (?:de |du |des |d'|sur |dans )(?!${THE_PC})`, 'u');
const MUTE = new RegExp(`${order('mets|mettre|met|passe|passer')} (?:${THE_PC} )?en (?:mode )?(?:muet|sourdine|silencieux)(?![a-z])|^mute(?: ${THE_PC})?[ .!?]*$`, 'u');
const PC_SOUND_QUESTION = new RegExp(`\\b(?:son|volumm?e) (?:de |du )(?:mon |l'|ce )?${PC}`, 'u');

/**
 * Un ordre sur le son : celui du **PC** (nommé), celui de la **musique** ou d'un appareil (nommé),
 * ou **flou** (« monte le son »). `null` : pas un ordre sur le son.
 */
export function soundOrder(text: string): 'pc' | 'autre' | 'flou' | null {
  const folded = said(text);
  if (HOW_TO.test(folded)) return null;
  const order = SOUND_ORDER.test(folded) || MUTE.test(folded);
  if (!order && !PC_SOUND_QUESTION.test(folded)) return null;
  if (OTHER_SOUND.test(folded)) return 'autre';
  if (NAMES_PC.test(folded)) return 'pc';
  return SOUND_OF_SOMETHING.test(folded) ? 'autre' : 'flou';
}

/** « Baisse le son de la musique » : la musique est nommée, et c'est un ordre sur le son. */
export function musicSoundOrder(text: string): boolean {
  return soundOrder(text) === 'autre' && /\b(?:musiques?|spotify|morceaux?|chansons?|playlists?)\b/u.test(said(text));
}

/** De la musique vient d'être pilotée dans cette discussion (deux derniers échanges). */
export function musicJustPlayed(history: readonly ChatMessage[]): boolean {
  let users = 0;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index]!;
    if (message.role === 'tool' && (message.toolName?.startsWith('spotify_') || MUSIC_LIBRARY_TOOLS.includes(message.toolName ?? ''))) return true;
    if (message.role === 'user' && (users += 1) > 2) return false;
  }
  return false;
}

/**
 * Carte 04n — le dernier geste sur la musique l'a mise en pause : elle ne « joue » plus. « La musique est coupée »,
 * dit au tour d'après, est alors vrai.
 */
export function musicJustPaused(history: readonly ChatMessage[]): boolean {
  return lastDone(history, /^spotify_(?!current_track$|volume$)/u) === 'spotify_pause';
}

/**
 * Carte 04n — le dernier geste sur les minuteurs en a annulé un : « le minuteur est arrêté », au tour d'après, est
 * vrai même si un autre tourne encore.
 */
export function timerJustStopped(history: readonly ChatMessage[]): boolean {
  return lastDone(history, /^rappels_/u) === 'rappels_annuler';
}

/** Le dernier outil de cette famille qui a vraiment agi, dans les deux derniers échanges : un refus ou un échec ne compte pas. */
function lastDone(history: readonly ChatMessage[], family: RegExp): string | null {
  let users = 0;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const message = history[index]!;
    if (message.role === 'tool' && message.toolName && family.test(message.toolName) && (message.toolStatus === undefined || message.toolStatus === 'ok')) return message.toolName;
    if (message.role === 'user' && (users += 1) > 2) return null;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Veille, arrêt, redémarrage                                          */
/* ------------------------------------------------------------------ */

export type PowerAction = 'veille' | 'eteindre' | 'redemarrer';

const OFF = new RegExp(`${order('eteins|eteindre|eteint|eteind|etteins|arrete|arreter|coupe|ferme')}(?:[- ]moi)?(?: tout)? ${THE_PC}(?! (?:update|defender|explorer|du ))`, 'u');
const REBOOT = new RegExp(`${order("redemarre|redemarrer|redemare|re-demarre|relance|relancer|reboote|rebooter|reboot|fais redemarrer|fais un redemarrage (?:du|de)")}(?:[- ]moi)? ${THE_PC}(?! (?:update|defender|explorer))`, 'u');
const SLEEP_WORD = "(?:veilles?|veil|vieilles?|veyes?|veille[rz])(?![a-z])";
const SLEEP = new RegExp(`${order('mets|mettre|met|mes?|passe|passer')} (?:${THE_PC} en (?:mode )?${SLEEP_WORD}|en (?:mode )?${SLEEP_WORD}(?: ${THE_PC})?[ .!?]*$)`, 'u');

/** « Éteins le PC », « redémarre l'ordi », « mets le PC en veille » ; `null` : autre chose. */
export function powerAction(text: string): PowerAction | null {
  const folded = said(text);
  if (HOW_TO.test(folded)) return null;
  if (SLEEP.test(folded)) return 'veille';
  if (REBOOT.test(folded)) return 'redemarrer';
  return OFF.test(folded) ? 'eteindre' : null;
}

const NUMBER = '(?:\\d+|une?|deux|trois|quatre|cinq|dix|quinze|vingt|trente|quarante|cinquante|soixante|quelques)';
const LATER = new RegExp(
  `\\b(?:dans|d'ici) (?:${NUMBER}|un quart d'|une demi)[- ]?(?:cinq )?(?:s|sec|secondes?|mn|min|minutes?|h|heures?)(?![a-z])|\\ba (?:\\d{1,2} ?(?:h|heures?|:)|${NUMBER} heures?|minuit|midi)|\\b(?:plus tard|ce soir|cette nuit|demain|tout a l'heure|quand|des que|une fois que|lorsque|apres)\\b`,
  'u',
);

/** « Éteins le PC dans dix minutes », « à 23 h », « quand tu auras fini » : pas maintenant. */
export function asksForLater(text: string): boolean {
  // « Éteins le PC, à demain » : un au revoir, pas une heure.
  return LATER.test(said(text).replace(/\ba (?:demain|ce soir|plus tard|tout a l'heure)\b/gu, ' '));
}

/** L'outil qui annule un arrêt annoncé ; la session l'appelle elle-même, sans modèle. */
export const CANCEL_POWER_TOOL = 'arret_annuler';

const STOPS_IT =
  /\b(?:annule[rz]?|stop|stoppe|attends?|arrete|laisse(?:-le)? allume|pas maintenant|finalement non|non finalement|(?:eteins|eteint|redemarre)(?:-le)? pas|n'eteins (?:pas|rien)|ne (?:l'eteins|redemarre|le mets) pas)\b|^(?:non|nan)[ ,.!]*$/u;
const STOPS_SOMETHING_ELSE =
  /\b(?:musiques?|spotify|minuteurs?|rappels?|reveil|alarme|robot|missions?|impression|imprimante|lumieres?|lampes?|leds?|lecture|morceau|chanson|son|volume|applis?|applications?|programmes?|rendez-vous|listes?|taches?|notes?)\b/u;

/** Seulement quand un arrêt est annoncé : « annule », « stop », « non, finalement », « n'éteins pas ». */
export function stopsPowerAction(text: string): boolean {
  const folded = said(text);
  if (folded.split(' ').length > 12 || powerAction(text) || STOPS_SOMETHING_ELSE.test(folded)) return false;
  return STOPS_IT.test(folded);
}

const CANCELS_POWER = new RegExp(`${order('annule|annuler|arrete|stoppe')} (?:l'arret|l'extinction|le redemarrage|la (?:mise en )?veille)(?: ${THE_PC}| (?:du|de l'|de mon) ?${PC})?[ .!?]*$`, 'u');

const VAGUE_OFF = new RegExp(`${order('eteins|eteindre|eteint|eteind|etteins')}(?: tout)?(?: (?:s'il te plait|stp|maintenant|merci))*[ .!?]*$`, 'u');
export const VAGUE_OFF_QUESTION = 'Qu’est-ce que j’éteins : la musique ou le PC ?';
export const VAGUE_OFF_CHOICES: readonly string[] = ['la musique', 'le PC'];

/** « Éteins. », « Éteins tout. » : la musique ou le PC ? Jarvis demande, il ne devine pas. */
export function vagueOff(text: string): boolean {
  return VAGUE_OFF.test(said(text));
}

/* ------------------------------------------------------------------ */
/* Mémoire vive                                                        */
/* ------------------------------------------------------------------ */

const LOAD_WORD = '(?:memoire(?: vive)?|ram)';
/** Où elle en est : combien, il reste, occupée, « niveau mémoire ». */
const HOW_FULL = /\b(?:combien|(?:il )?(?:me )?reste|libre|occupee?|utilisee?|pleine?|dispo(?:nible)?|on en est ou|ou (?:on )?en est|niveau|etat|etats|charge|a combien)\b/u;
/** Ce que Jarvis retient, un disque, une carte, un achat : pas la mémoire vive du moment. */
const OTHER_MEMORY = /\b(?:ta memoire|jarvis|souvenirs?|retien\w*|souvien\w*|documents?|passages?|disque|disques|ssd|cle|cles|carte|cartes|gpu|vram|graphique|acheter|achete\w*|achat|prix|barrettes?|rajoute\w*|ajoute\w*|telephone|iphone|internet|installe\w*|libere\w*|vide|vider|nettoie|ferme\w*)\b/u;

/**
 * « On en est où niveau mémoire sur le PC ? », « il me reste combien de RAM ? ». « Mémoire » seul est
 * aussi ce que Jarvis retient : il faut le PC, ou le mot RAM ou « mémoire vive ».
 */
export function asksMemoryLoad(text: string): boolean {
  const folded = said(text);
  if (folded.length > 120 || !new RegExp(`\\b${LOAD_WORD}(?![a-z])`, 'u').test(folded) || OTHER_MEMORY.test(folded)) return false;
  if (/^(?:pourquoi|comment|explique|c'est quoi (?:la|de la) (?:memoire|ram)[ ?]*$)/u.test(folded) || / (?:et|puis) (?!(?:sur|de|la|le)\b)/u.test(folded)) return false;
  return HOW_FULL.test(folded) && (NAMES_PC.test(folded) || /\b(?:ram|memoire vive)\b/u.test(folded));
}

/* ------------------------------------------------------------------ */
/* Presse-papiers                                                      */
/* ------------------------------------------------------------------ */

const CLIP = '(?:presses?[- ]?papiers?|presse[- ]?papie|press papiers?|clipboard)(?![a-z])';
const COPIED = "(?:ce (?:que|qu')(?: j'ai|j'ai| je viens de| j'avais) copie[rz]?|(?:texte|message|lien|passage|paragraphe|mail|truc|code)(?: que j'ai)? copie)(?![a-z])";
const READ_CLIP = new RegExp(`\\b${CLIP}|\\b${COPIED}`, 'u');
/** Y mettre quelque chose, le vider, son historique : ce n'est pas le lire. */
const NOT_READ_CLIP = new RegExp(`\\b(?:mets|mettre|met|copie|copier|copies|copi|colle|place|ajoute|garde)\\b.{0,60}\\b(?:dans|sur) (?:le |mon )?${CLIP}|\\b(?:vide|vider|efface|effacer|historique)\\b`, 'u');

/** « Lis ce que j'ai copié », « qu'est-ce qu'il y a dans mon presse-papiers ? », « résume le texte copié ». */
export function asksClipboardRead(text: string): boolean {
  const folded = said(text);
  if (/^(?:comment|pourquoi|a quoi|c'est quoi|explique)\b/u.test(folded) && !/\bcopie\b/u.test(folded)) return false;
  return READ_CLIP.test(folded) && !NOT_READ_CLIP.test(folded);
}

const THAT = "(?:ca|cela|tout ca|tout|le tout|ta (?:derniere )?reponse|la reponse|ce texte|ce que tu (?:viens de|as) (?:dire|dit|ecrit|ecrire|mettre|mis))";
const COPY_THAT = new RegExp(`${order('copie|copies|copier|copi')}(?:[- ]moi)?(?:[- ]l[ea](?![a-z])| ${THAT}(?![a-z]))(?: (?:dans|sur) (?:le |mon )?${CLIP})?(?: (?:s'il te plait|stp|maintenant))*[ .!?]*$`, 'u');
const PUT_THAT = new RegExp(`${order('mets|mettre|met|garde|place|colle')}(?:[- ]moi)?(?:[- ]l[ea](?![a-z])| ${THAT}) (?:dans|sur) (?:le |mon )?${CLIP}`, 'u');
const COPY_INTO = new RegExp(`${order('copie|copies|copier|copi|mets|mettre|met|place|colle')}(?:[- ]moi)? .{1,120}\\b(?:dans|sur) (?:le |mon )?${CLIP}`, 'u');

/** « Copie ça », « copie ta réponse » : la dernière réponse de Jarvis, mot pour mot. */
export function copiesLastReply(text: string): boolean {
  const folded = said(text);
  return COPY_THAT.test(folded) || PUT_THAT.test(folded);
}

/** « Copie ça », « mets l'adresse dans le presse-papiers ». */
export function asksClipboardCopy(text: string): boolean {
  return copiesLastReply(text) || COPY_INTO.test(said(text));
}

/** « Jean-Pierre », « Saint-Étienne », « Driver's » : des mots reliés, sans chiffre. */
const LINKED_WORDS = /^(?:\p{Lu}?\p{Ll}+|\p{Lu}+)(?:['’-](?:\p{Lu}?\p{Ll}+|\p{Lu}+))+$/u;

/**
 * Ce qui est copié ressemble à un mot de passe ou à une clé : un seul mot, sans espace, qui mélange
 * lettres et chiffres (ou signes). Une adresse, un mail, un chemin, un nom de fichier ou un nom propre
 * composé n'en est pas.
 */
export function looksLikeSecretText(text: string): boolean {
  const word = text.trim();
  if (redactSecrets(word) !== word && !/\s/u.test(word)) return true;
  if (/\s/u.test(word) || word.length < 8 || word.length > 200) return false;
  if (/^(?:https?:\/\/|www\.|[a-z]:[\\/]|\\\\|\/)|^[^@\s]+@[^@\s]+\.[a-z]{2,}$|\.[a-z][a-z0-9]{1,4}$/iu.test(word) || LINKED_WORDS.test(word)) return false;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u].filter((kind) => kind.test(word)).length;
  return kinds >= 3 || (word.length >= 20 && /\p{L}/u.test(word) && /\p{N}/u.test(word));
}

/* ------------------------------------------------------------------ */

/**
 * La phrase va à l'équipe PC sans demander au cerveau. Un « monte le son » flou se décide dans
 * `expressTeam`, qui connaît les échanges d'avant.
 */
export function looksLikePcGesture(text: string): boolean {
  return soundOrder(text) === 'pc' || powerAction(text) !== null || CANCELS_POWER.test(said(text)) || asksClipboardRead(text) || asksClipboardCopy(text);
}
