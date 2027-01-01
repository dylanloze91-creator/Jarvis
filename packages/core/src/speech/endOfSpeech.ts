/**
 * Fin de la commande après un réveil, mesurée en durée d'audio (jamais à
 * l'horloge : après une inférence, les trames retenues arrivent d'un coup).
 *
 * - 1,5 s sans voix, avant la commande (« Jarvis… [pause] quelle heure
 *   est-il ? ») comme après : choix de l'utilisateur, une phrase où l'on
 *   cherche ses mots n'est plus coupée (650 ms de la 0.4.17 au lot 5b).
 * - Pas d'attente en plus : dès 650 ms de silence, ce qui est dit part déjà
 *   à la transcription (`PREPARE_AFTER_SILENCE_MS`), jeté si la voix reprend.
 * - Un son n'est une voix que s'il dure (une touche de clavier claque 20 ms)
 *   et s'il dépasse le bruit de la pièce et le reste de la phrase : un
 *   ventilateur ou une musique en fond ne prolonge pas l'écoute.
 * - La commande déjà dite dans la fenêtre du réveil (Vosk réveille à la fin
 *   de l'énoncé) compte : son silence de fin aussi.
 */

export const END_OF_SPEECH_RMS = 0.012;
export const SILENCE_AFTER_COMMAND_MS = 1_500;
export const SILENCE_BEFORE_COMMAND_MS = 1500;
/** Parole minimale (après le mot de réveil) pour considérer que la commande a commencé. */
export const COMMAND_STARTED_SPEECH_MS = 150;
/** Silence au bout duquel la transcription commence sans attendre la fin. */
export const PREPARE_AFTER_SILENCE_MS = 650;

/** Un son plus court n'est pas une voix : un clic, une touche, un objet posé. */
const VOICE_RUN_MS = 80;
/** Trou permis dans un son qui dure (les syllabes d'une voix basse). */
const VOICE_GAP_MS = 48;
/** Il faut dépasser le bruit continu de la pièce de deux fois… */
const NOISE_FACTOR = 2;
/** … et tenir au moins cette part du niveau habituel de la phrase. Bas exprès : dans le doute, c'est une voix. */
const VOICE_SHARE = 0.3;
/** Avant, la phrase est trop courte pour savoir comment la personne parle. */
const VOICE_KNOWN_MS = 500;

const ANALYSIS_WINDOW_S = 0.016;
const WAKE_WORD_TAIL_S = 0.15;

function rms(pcm: Float32Array, start: number, end: number): number {
  let sum = 0;
  for (let index = start; index < end; index += 1) sum += pcm[index]! * pcm[index]!;
  return end > start ? Math.sqrt(sum / (end - start)) : 0;
}

/**
 * Le bruit continu de la pièce (ventilateur, climatisation) : le niveau le plus bas des deux dernières
 * secondes. Une voix a des trous, un ventilateur non. Écouté aussi en veille : connu dès le réveil.
 */
export class RoomNoise {
  private readonly blocks: number[] = [];
  private energy = 0;
  private ms = 0;

  push(level: number, durationMs: number): void {
    this.energy += level * level * durationMs;
    this.ms += durationMs;
    if (this.ms < NOISE_BLOCK_MS) return;
    this.blocks.push(Math.sqrt(this.energy / this.ms));
    if (this.blocks.length > NOISE_BLOCKS) this.blocks.shift();
    this.energy = 0;
    this.ms = 0;
  }

  /** 0 tant qu'une seconde n'a pas été entendue. */
  get level(): number {
    return this.blocks.length < NOISE_BLOCKS / 2 ? 0 : Math.min(...this.blocks);
  }
}

const NOISE_BLOCK_MS = 60;
const NOISE_BLOCKS = 32;

export class EndOfSpeechDetector {
  private speechMs = 0;
  /** Somme des logarithmes : un choc bien plus fort que la voix ne relève presque pas son niveau. */
  private speechLevel = 0;
  private silenceMs = 0;
  /** Le son en cours : pas encore une voix tant qu'il n'a pas duré. */
  private soundMs = 0;
  private soundLevel = 0;
  private gapMs = 0;
  private isVoice = false;
  private begun = false;

  constructor(private readonly room = new RoomNoise()) {}

  get commandStarted(): boolean {
    return this.begun || this.speechMs >= COMMAND_STARTED_SPEECH_MS;
  }

  /** Un mot court a été reconnu autrement (« Stop », pendant un appel) : la phrase commence là, son silence de fin aussi. */
  begin(): void {
    this.begun = true;
    this.silenceMs = 0;
  }

  /** Une phrase est dite et le silence dure : autant commencer à la transcrire. */
  get readyToPrepare(): boolean {
    return this.commandStarted && this.silenceMs >= PREPARE_AFTER_SILENCE_MS;
  }

  /** Audio de la commande déjà capté avec le mot de réveil (après `commandOffset`). */
  primeWithCommandAudio(pcm: Float32Array, sampleRate: number): void {
    const window = Math.max(1, Math.round(sampleRate * ANALYSIS_WINDOW_S));
    // La fin du mot de réveil déborde souvent de `commandOffset` : elle n'est pas la commande.
    const skip = Math.round(sampleRate * WAKE_WORD_TAIL_S);
    for (let start = Math.min(skip, pcm.length); start < pcm.length; start += window) {
      const end = Math.min(pcm.length, start + window);
      this.account(rms(pcm, start, end), ((end - start) / sampleRate) * 1000);
    }
  }

  /** Trame du micro analysée par fenêtres de 16 ms (les trames font jusqu'à 256 ms). Vrai quand la commande est finie. */
  pushPcm(frame: Float32Array, sampleRate: number): boolean {
    const window = Math.max(1, Math.round(sampleRate * ANALYSIS_WINDOW_S));
    for (let start = 0; start < frame.length; start += window) {
      const end = Math.min(frame.length, start + window);
      if (this.push(rms(frame, start, end), ((end - start) / sampleRate) * 1000)) return true;
    }
    return false;
  }

  /** Vrai quand la commande est finie. */
  push(frameRms: number, durationMs: number): boolean {
    this.room.push(frameRms, durationMs);
    this.account(frameRms, durationMs);
    // Un son qui commence : on attend de savoir si c'est une voix.
    if (this.soundMs > 0 && !this.isVoice) return false;
    return this.silenceMs >= (this.commandStarted ? SILENCE_AFTER_COMMAND_MS : SILENCE_BEFORE_COMMAND_MS);
  }

  private account(level: number, durationMs: number): void {
    const voice = this.speechMs >= VOICE_KNOWN_MS ? Math.exp(this.speechLevel / this.speechMs) : 0;
    this.silenceMs += durationMs;
    if (level < Math.max(END_OF_SPEECH_RMS, NOISE_FACTOR * this.room.level, VOICE_SHARE * voice)) {
      this.gapMs += durationMs;
      if (this.gapMs > VOICE_GAP_MS) {
        this.isVoice = false;
        this.soundMs = 0;
        this.soundLevel = 0;
      }
      return;
    }
    this.gapMs = 0;
    this.soundMs += durationMs;
    this.soundLevel += Math.log(level) * durationMs;
    if (!this.isVoice && this.soundMs < VOICE_RUN_MS) return;
    this.isVoice = true;
    this.speechMs += this.soundMs;
    this.speechLevel += this.soundLevel;
    this.silenceMs = 0;
    this.soundMs = 0;
    this.soundLevel = 0;
  }
}

/** Silence de fin que Whisper voyait en 0.4.16 (coupure à ~1 s) : il transcrit mieux avec. */
export const WHISPER_TRAILING_SILENCE_MS = 1_000;

/**
 * Prolonge le silence de fin jusqu'à `targetMs` en répétant le silence déjà
 * capté (le bruit de la pièce, pas des zéros) : la fin de parole est
 * détectée plus tôt sans changer ce que Whisper entend.
 */
export function extendTrailingSilence(
  pcm: Float32Array,
  sampleRate: number,
  targetMs = WHISPER_TRAILING_SILENCE_MS,
  threshold = END_OF_SPEECH_RMS,
): Float32Array {
  const window = Math.max(1, Math.round(sampleRate * ANALYSIS_WINDOW_S));
  let silentStart = pcm.length;
  while (silentStart - window >= 0 && rms(pcm, silentStart - window, silentStart) < threshold) silentStart -= window;
  const silent = pcm.length - silentStart;
  const target = Math.round((targetMs / 1000) * sampleRate);
  if (silent === 0 || silent >= target || silentStart < window) return pcm;
  const extended = new Float32Array(pcm.length + (target - silent));
  extended.set(pcm);
  for (let offset = pcm.length; offset < extended.length; offset += silent) {
    extended.set(pcm.subarray(silentStart, silentStart + Math.min(silent, extended.length - offset)), offset);
  }
  return extended;
}
