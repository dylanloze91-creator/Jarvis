/**
 * Couper Jarvis pendant qu'il parle, sur le PC (carte 10a). Pur : ni micro, ni lecture.
 *
 * Le micro reste brut (0.4.16) : l'annulation d'écho n'est pas allumée. Jarvis apprend à quel niveau il
 * s'entend lui-même dans les haut-parleurs ; un son nettement plus fort, qui dure, le met **en pause**. Sa
 * voix tue, ce qui continue vient de quelqu'un. La transcription tranche ensuite : une demande, « stop »,
 * ou rien (son écho, une toux) et il reprend sa phrase.
 */
import { removeSpokenEcho } from '../speaker/bargeIn.js';
import { classifySpokenTurn } from './conversationSession.js';
import { wakeWordAddress, wakeWordHeard } from './addressee.js';
import { END_OF_SPEECH_RMS, type RoomNoise } from './endOfSpeech.js';
import { normalizeForWakeWordMatch, type WakeWordTextMatchConfig } from './wakeWordTextMatch.js';

/** Son plus fort que l'écho, cumulé, avant la pause : une touche de clavier claque 20 ms. */
export const INTERRUPT_AFTER_MS = 220;
/** Ce qui sort encore des haut-parleurs après la pause. */
export const ECHO_TAIL_MS = 250;
/** Sans voix aussi longtemps après la pause, la phrase est jugée tout de suite. */
export const QUIET_AFTER_PAUSE_MS = 900;

const WINDOW_S = 0.016;
/** Il faut dépasser son propre écho d'autant. */
const ABOVE_ECHO = 1.6;
const ECHO_HALF_LIFE_MS = 4_000;
/** La première fois, ce début de son sert à apprendre son niveau. */
const LEARN_MS = 600;
/** Sans aucun son aussi longtemps, c'est un casque : rien à apprendre. */
const SILENT_MS = 1_500;

/** Le niveau où Jarvis s'entend lui-même, gardé d'une réponse à l'autre. */
export class SelfEcho {
  private peak = 0;
  private known = false;
  private heardMs = 0;
  private quietMs = 0;
  private overMs = 0;
  private overPeak = 0;

  constructor(private readonly room: RoomNoise) {}

  /** Une nouvelle phrase commence : ce qui durait avant ne compte plus. */
  restart(): void {
    this.overMs = 0;
    this.overPeak = 0;
  }

  /** Sa voix s'entend dans le micro (haut-parleurs) : au casque, tout ce qui est capté vient de quelqu'un. */
  get audible(): boolean {
    return this.peak >= END_OF_SPEECH_RMS;
  }

  /**
   * Trame du micro pendant que Jarvis parle. Vrai : quelqu'un parle par-dessus. `sounding` faux : sa voix se
   * prépare encore, il n'y a rien à apprendre ni à oublier.
   */
  push(frame: Float32Array, sampleRate: number, sounding = true): boolean {
    const window = Math.max(1, Math.round(sampleRate * WINDOW_S));
    for (let start = 0; start < frame.length; start += window) {
      const end = Math.min(frame.length, start + window);
      let sum = 0;
      for (let index = start; index < end; index += 1) sum += frame[index]! * frame[index]!;
      if (this.account(Math.sqrt(sum / (end - start)), ((end - start) / sampleRate) * 1000, sounding)) return true;
    }
    return false;
  }

  /** La pause était pour rien : c'était lui, à ce niveau-là. */
  itWasMe(): void {
    this.peak = Math.max(this.peak, this.overPeak);
    this.known = true;
    this.restart();
  }

  private account(level: number, ms: number, sounding: boolean): boolean {
    this.room.push(level, ms);
    const floor = Math.max(END_OF_SPEECH_RMS, 2 * this.room.level);
    if (!sounding) {
      this.overMs = level >= floor ? this.overMs + ms : Math.max(0, this.overMs - ms / 2);
      return this.overMs >= INTERRUPT_AFTER_MS;
    }
    if (!this.known) {
      if (level >= floor) this.heardMs += ms;
      else this.quietMs += ms;
      this.peak = Math.max(this.peak, level);
      this.known = this.heardMs >= LEARN_MS || (this.heardMs === 0 && this.quietMs >= SILENT_MS);
      return false;
    }
    if (level >= Math.max(floor, ABOVE_ECHO * this.peak)) {
      this.overMs += ms;
      this.overPeak = Math.max(this.overPeak, level);
      return this.overMs >= INTERRUPT_AFTER_MS;
    }
    this.overMs = Math.max(0, this.overMs - ms / 2);
    if (this.overMs === 0) this.overPeak = 0;
    this.peak *= 0.5 ** (ms / ECHO_HALF_LIFE_MS);
    // Monte doucement : le début d'une voix ne doit pas passer pour lui.
    if (level > this.peak) this.peak += (level - this.peak) * 0.15;
    return false;
  }
}

/** Ce qu'il disait autour de l'instant de la pause, à treize lettres par seconde environ. */
export function saidAround(text: string, elapsedMs: number): string {
  const at = Math.min(text.length, Math.round(elapsedMs * 0.013));
  return text.slice(Math.max(0, at - 45), at + 25).replace(/^\S*\s/, (cut) => (at > 45 ? '' : cut));
}

/** Pauses pour rien dans une même réponse avant de ne plus écouter que « Jarvis ». */
export const MAX_FALSE_PAUSES = 2;

export type Interruption =
  /** Rien pour lui (son écho, une toux, « continue ») : il reprend sa phrase. */
  | { kind: 'resume'; echo: boolean }
  /** « Attends », « Jarvis » seul : il se tait et écoute. */
  | { kind: 'wait' }
  | { kind: 'stop' }
  | { kind: 'speech'; text: string };

const STOP = /^(?:stop|(?:non )?(?:arrete(?: toi| de parler)?|stop)(?: stop)?|chut|silence|ca suffit|tais toi|c est bon|(?:ok |oui )?(?:merci )?c est bon(?: merci)?|(?:ok )?merci)$/;
const WAIT = /^(?:non |euh |oh )?(?:attends?|une? (?:seconde|minute|instant)|deux secondes|pause)(?: (?:attends?|une? (?:seconde|minute|instant|peu)|deux secondes|stp|s il te plait))?$/;
/** Une réponse courante : la sienne sauf s'il disait ce mot à cet instant. */
const ANSWER = /^(?:oui|non|ok|d accord|si|voila|exactement)(?: |$)/;
const GO_ON = /^(?:(?:oui |ok |non )?(?:vas y |allez )?(?:continue|reprends)|vas y)(?: (?:vas y|stp|s il te plait))?$/;

/** Part des mots entendus que Jarvis venait de dire. */
function ownShare(heard: string, spoken: string): number {
  const said = new Set(normalizeForWakeWordMatch(spoken).split(' ').filter(Boolean));
  const words = heard.split(' ').filter(Boolean);
  return words.length ? words.filter((word) => said.has(word)).length / words.length : 0;
}

/** « Continue » dit pendant qu'il se tait. */
export function asksToGoOn(text: string, wake: WakeWordTextMatchConfig): boolean {
  const decision = classifySpokenTurn(text, 'follow-up', wake);
  return decision.kind === 'send' && GO_ON.test(normalizeForWakeWordMatch(decision.text));
}

/**
 * Ce qui a été entendu après une pause. `voiceAfter` : la voix a continué une fois Jarvis tu, donc ce
 * n'était pas lui, même si les mots se ressemblent (« demain à 8 heures ? »). `audible` : `SelfEcho.audible` ; `near` : `saidAround`.
 */
export function classifyInterruption(
  transcript: string,
  spoken: string,
  wake: WakeWordTextMatchConfig,
  voiceAfter: boolean,
  audible = true,
  near = spoken,
): Interruption {
  const cleaned = removeSpokenEcho(transcript, [spoken], wake);
  const long = normalizeForWakeWordMatch(transcript).split(' ').length >= 3;
  // « La mémoire morte, c'est quoi ? » commence par ses mots à lui : rien n'est coupé au milieu d'une phrase.
  const count = (value: string): number => normalizeForWakeWordMatch(value).split(' ').filter(Boolean).length;
  const cut = count(transcript) - count(cleaned);
  const ownStart = audible && cleaned !== '' && ((cut >= 3 && /^\P{L}*\p{Lu}/u.test(cleaned)) || wakeWordAddress(cleaned, wake) === 'address');
  const text = (voiceAfter ? ownStart : audible || (cleaned === '' && long)) ? cleaned : transcript.trim();
  const plain = normalizeForWakeWordMatch(text);
  // Sans un mot de lisible, un « Jarvis » qu'il ne venait pas de dire n'est pas de lui.
  const saysHisName = wakeWordHeard(spoken, wake);
  if (!plain) return { kind: 'resume', echo: !voiceAfter && (saysHisName || !wakeWordHeard(transcript, wake)) && transcript.trim() !== '' };

  const decision = classifySpokenTurn(text, 'follow-up', wake);
  if (decision.kind === 'stop') return { kind: 'stop' };
  if (decision.kind === 'ignore') {
    const alone = decision.reason === undefined && classifySpokenTurn(`${text} oui`, 'command', wake);
    return alone && alone.kind === 'send' && normalizeForWakeWordMatch(alone.text) === 'oui' && (voiceAfter || !saysHisName) ? { kind: 'wait' } : { kind: 'resume', echo: !voiceAfter };
  }
  const said = normalizeForWakeWordMatch(decision.text);
  const his = !voiceAfter && audible && ownShare(said, spoken) === 1;
  if (STOP.test(said) && (!his || /stop|arrete|chut|tais/.test(said))) return { kind: 'stop' };
  if (WAIT.test(said) && !his) return { kind: 'wait' };
  if (GO_ON.test(said)) return { kind: 'resume', echo: false };
  // « … de la mémoire stop » : un ou deux mots de Jarvis, puis l'ordre.
  const last = /^((?:\S+ ){1,3})(stop|arrete|attends|chut)$/.exec(said);
  if (last && ownShare(last[1]!.trim(), spoken) === 1) return { kind: last[2] === 'attends' ? 'wait' : 'stop' };
  // Un ou deux mots : les siens s'il était en train de les dire. Dans le doute, il ne se répond jamais à lui-même.
  if (!voiceAfter && (long ? ownShare(said, spoken) >= 0.6 : ownShare(said, near) === 1 || (!ANSWER.test(said) && ownShare(said, spoken) === 1))) return { kind: 'resume', echo: true };
  return { kind: 'speech', text: decision.text };
}
