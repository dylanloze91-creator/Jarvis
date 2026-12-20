/**
 * Couper la parole à Jarvis sur une enceinte (branche `qwen4-cerveau`). Pur : pas de réseau, pas de disque.
 *
 * Quand la carte entend « Jarvis » (ou « stop ») pendant qu'elle parle, elle arrête le son, prévient le PC
 * (`POST /api/speaker/interrupt`) puis envoie la nouvelle phrase avec l'en-tête `X-Jarvis-Barge-In: 1`.
 * Le début de cet enregistrement contient souvent la fin de ce que Jarvis disait (le micro l'a entendu
 * dans la pièce, même avec l'annulation d'écho de la carte) : Whisper l'écrit avec la commande
 * (« la mémoire vive sert à stocker Jarvis quelle heure est-il »). Ici, le PC retire ce qui reprend ses
 * propres phrases, puis la phrase suit les règles habituelles (`classifySpokenTurn`).
 */
import {
  classifySpokenTurn,
  isConversationStop,
  type SpokenTurnDecision,
} from '../speech/conversationSession.js';
import {
  levenshteinDistance,
  normalizeForWakeWordMatch,
  type WakeWordTextMatchConfig,
} from '../speech/wakeWordTextMatch.js';

/** En-tête de la phrase envoyée après une coupure : « 1 ». */
export const SPEAKER_HEADER_BARGE_IN = 'x-jarvis-barge-in';
/** Ce que Jarvis a dit reste comparable pendant ce délai après la dernière phrase envoyée. */
export const BARGE_IN_ECHO_MEMORY_MS = 30_000;

function wordsOf(text: string): string[] {
  return normalizeForWakeWordMatch(text).split(' ').filter(Boolean);
}

/** Deux mots se ressemblent : identiques, ou une faute de transcription près (mots de 4 lettres et plus). */
export function similarWord(a: string, b: string): boolean {
  if (a === b) return true;
  const shortest = Math.min(a.length, b.length);
  if (shortest < 4) return false;
  return levenshteinDistance(a, b) <= (shortest >= 7 ? 2 : 1);
}

function isWakeToken(word: string, wake: WakeWordTextMatchConfig): boolean {
  const targets = [wake.word, ...(wake.variants ?? [])].map(normalizeForWakeWordMatch).filter(Boolean);
  return targets.some((target) => word === target || (target.length >= 5 && levenshteinDistance(word, target) <= 1));
}

/** Part des mots de `segment` qu'on retrouve, dans l'ordre, dans `spoken` (0 à 1). */
function echoShare(segment: readonly string[], spoken: readonly string[]): number {
  if (segment.length === 0) return 0;
  let cursor = 0;
  let found = 0;
  for (const word of segment) {
    for (let index = cursor; index < spoken.length; index += 1) {
      if (similarWord(word, spoken[index]!)) {
        found += 1;
        cursor = index + 1;
        break;
      }
    }
  }
  return found / segment.length;
}

/**
 * Longueur du début de `heard` qui reprend `spoken` mot à mot (une faute ou un mot manqué tolérés).
 * S'arrête au premier mot du mot de réveil.
 */
function echoPrefixLength(heard: readonly string[], spoken: readonly string[], wake: WakeWordTextMatchConfig): number {
  let cursor = -1;
  let length = 0;
  let misses = 0;
  for (let index = 0; index < heard.length; index += 1) {
    const word = heard[index]!;
    if (isWakeToken(word, wake)) break;
    const from = cursor < 0 ? 0 : cursor + 1;
    const to = cursor < 0 ? spoken.length : Math.min(spoken.length, cursor + 4);
    let match = -1;
    for (let at = from; at < to; at += 1) {
      if (similarWord(word, spoken[at]!)) {
        match = at;
        break;
      }
    }
    if (match >= 0) {
      cursor = match;
      length = index + 1;
      misses = 0;
    } else {
      misses += 1;
      if (misses > 1 || cursor < 0) break;
    }
  }
  return length >= 2 ? length : 0;
}

/**
 * Retire l'écho de Jarvis du début d'une transcription faite après une coupure.
 * - Le mot de réveil est dans la phrase et ce qui le précède reprend surtout ce que Jarvis disait :
 *   on garde à partir du mot de réveil.
 * - Sinon, on retire le début qui suit mot à mot une phrase de Jarvis (au moins deux mots).
 * Le texte gardé est rendu tel que Whisper l'a écrit (majuscules, accents, ponctuation).
 */
export function removeSpokenEcho(transcript: string, spoken: readonly string[], wake: WakeWordTextMatchConfig): string {
  const tokens = transcript.trim().split(/\s+/u).filter(Boolean);
  if (tokens.length === 0 || spoken.length === 0) return transcript.trim();
  const normalized = tokens.map((token) => normalizeForWakeWordMatch(token).replace(/\s+/g, ''));
  const spokenWords = wordsOf(spoken.join(' '));
  if (spokenWords.length === 0) return transcript.trim();

  const wakeAt = normalized.findIndex((word, index) => index > 0 && Boolean(word) && isWakeToken(word, wake));
  if (wakeAt > 0) {
    const before = normalized.slice(0, wakeAt).filter(Boolean);
    if (echoShare(before, spokenWords) >= 0.5) return tokens.slice(wakeAt).join(' ');
  }
  const heard = normalized.filter(Boolean);
  const cut = echoPrefixLength(heard, spokenWords, wake);
  if (cut === 0) return transcript.trim();
  // `cut` compte des mots normalisés non vides : on avance d'autant dans les mots d'origine.
  let seen = 0;
  let index = 0;
  while (index < tokens.length && seen < cut) {
    if (normalized[index]) seen += 1;
    index += 1;
  }
  return tokens
    .slice(index)
    .join(' ')
    .replace(/^[\s,.;:!?…-]+/u, '');
}

/**
 * Phrase arrivée après une coupure : l'écho retiré, la carte ayant déjà entendu le mot de réveil, c'est
 * une commande. Rien d'autre que l'écho, ou « Jarvis » seul : `ignore` (Jarvis s'est tu, l'enceinte se
 * rendort). « stop », « tais-toi » : `stop`.
 */
export function classifyBargeIn(
  transcript: string,
  spoken: readonly string[],
  wake: WakeWordTextMatchConfig,
): SpokenTurnDecision {
  const cleaned = removeSpokenEcho(transcript, spoken, wake);
  if (isConversationStop(cleaned)) return { kind: 'stop' };
  return classifySpokenTurn(cleaned, 'command', wake);
}
