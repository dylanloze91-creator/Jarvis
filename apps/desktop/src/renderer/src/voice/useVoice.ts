import {
  COMMAND_STARTED_SPEECH_MS,
  ConversationSession,
  END_OF_SPEECH_RMS,
  ECHO_TAIL_MS,
  EndOfSpeechDetector,
  LISTEN_MAX_MS,
  QUIET_AFTER_PAUSE_MS,
  RoomNoise,
  SelfEcho,
  asksToGoOn,
  MAX_FALSE_PAUSES,
  classifyInterruption,
  saidAround,
  captureFailureText,
  followUpWindowMs,
  splitWakeWordWindow,
  type Settings,
  type SpeechToTextProvider,
  type TextToSpeechController,
  type TextToSpeechProvider,
  type VoiceSettings,
  type WakeWordDetectorConfig,
  type WakeWordEngine,
  type WakeWordEngineController,
  wakeWordHeard,
  wrapWakeWordEngineWithVerifier,
} from '@jarvis/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeRms, listMicrophones, microphone } from './audioCapture';
import type { MicrophoneStatus } from './microphone';
import { rewindAndPlay } from './localPiperTts';
import { createSttRegistry, createTtsRegistry, createWakeWordEngine } from './registries';
import { wavBlobFromBytes } from './piperWavPlayback';
import { startWakeWhenWindowVisible } from './voiceStartup';
import { wakeLearningSession } from './wakeLearning/session';
import { describeWhisperProgress, getWhisperPipeline, subscribeWhisperProgress } from './whisper/pipelineLoader';

export type VoiceState = 'idle' | 'sleeping' | 'listening' | 'speaking' | 'error';

const SILENCE_RMS = END_OF_SPEECH_RMS;
/** Secours à l'horloge si le micro ne donne plus rien ; la vraie limite est `LISTEN_MAX_MS`, en durée d'audio. */
const MAX_UTTERANCE_MS = LISTEN_MAX_MS + 2_000;
const LEVEL_SMOOTHING = 0.35;
/** Vumètre hors captation (réglages) : 4 rafraîchissements par seconde suffisent. */
const IDLE_LEVEL_INTERVAL_MS = 250;
/** Une erreur de Whisper, de la synthèse ou du réveil s'efface d'elle-même. */
const VOICE_ERROR_TTL_MS = 20_000;

export interface UseVoiceOptions {
  settings: Settings | null;
  /** Vrai si une clé OpenAI est configurée côté main pour la voix (jamais la clé elle-même). */
  voiceKeyConfigured: boolean;
  /**
   * Envoie un texte dans la boucle de conversation, exactement comme un message tapé.
   * `followUp` (5.0.62) : dit sans « Jarvis » pendant la discussion, ou juste après un réveil alors
   * que « Jarvis » n'est pas dans le texte entendu — la session vérifie qu'il lui est adressé.
   */
  onTranscript: (text: string, meta?: { followUp?: boolean }) => void;
}

export interface UseVoiceResult {
  state: VoiceState;
  level: number;
  liveTranscript: string;
  /** État du micro : périphérique ouvert, durées, dernier échec exact. */
  mic: MicrophoneStatus;
  /** Échec du micro seulement (nom exact de l'erreur + prochaine étape), sinon `null`. */
  micError: string | null;
  /** Information sur le micro qui n'est pas une panne (repli sur le défaut, piste coupée). */
  micNotice: string | null;
  /** Erreur de Whisper, de la synthèse vocale ou du mot de réveil. Jamais affichée comme « micro ». */
  voiceError: string | null;
  /**
   * Statut de chargement d'un modèle Whisper local (téléchargement en
   * cours, prêt, erreur), affiché en priorité par `VoiceBar` : le premier
   * usage peut prendre du temps (quelques dizaines de Mo à récupérer une
   * seule fois), sans ce retour la commande vocale semblerait ne rien
   * faire pendant ce temps.
   */
  whisperStatus: string | null;
  speakingText: string | null;
  /** Coupe la réponse vocale en cours. */
  stopSpeaking: () => void;
  /** Lit un texte à voix haute avec le moteur configuré (branché sur la fin d'un tour de conversation). */
  speak: (text: string) => void;
  /**
   * Fin du tour de l'agent. En discussion (après un réveil), garde le micro
   * ouvert après la synthèse ou le texte seul si elle est coupée.
   */
  noteAssistantReply: (text: string) => void;
  /** Lot 5a — une phrase dite pendant que Jarvis travaille ; la réponse la suit, sans la couper. */
  sayWhileWorking: (text: string) => void;
  /** Vrai tant que l'utilisateur n'a pas fermé la session vocale (après « Jarvis »). */
  inVoiceConversation: boolean;
  /** Un rappel annulé avant d'être dit. */
  forgetLater: (text: string) => void;
  /** La phrase était pour quelqu'un d'autre : il finit ce qu'il disait, puis la discussion se ferme. */
  notForMe: () => void;
  /** Ferme la session d'écoute et revient en veille (mot de réveil à nouveau requis). */
  endConversation: () => void;
  listMicrophones: typeof listMicrophones;
  /** Nouvelle tentative d'ouverture du micro. */
  retryMicrophone: () => void;
}

function buildWakeWordDetectorConfig(
  voice: VoiceSettings | undefined,
): WakeWordDetectorConfig | null {
  const profiles = voice?.wakeWordProfiles ?? [];
  if (profiles.length === 0) return null;
  return {
    profiles: profiles.map((envelope) => ({ envelope })),
    matchStrategy: voice?.wakeWordMatchStrategy ?? 'best',
  };
}

/** Carte 10a — Jarvis s'est mis en pause parce qu'il a entendu quelque chose. */
interface Held {
  /** Il lisait une réponse hors discussion vocale (texte tapé, rappel). */
  apart: boolean;
  text: string;
  at: number;
  /** « Jarvis » l'a coupé : jamais pris pour un bruit. */
  called: boolean;
  /** Ce qui est capté dit pourquoi il s'est tu ; ensuite, il écoute comme d'habitude. */
  judging: boolean;
  /** La voix qui continue après lui. */
  after: EndOfSpeechDetector;
  /** La lecture s'est finie au moment de la pause. */
  done: (() => void) | null;
  /** Ce qu'il disait à ce moment-là. */
  near: string;
  /** La phrase envoyée n'était pas pour lui : il reprend si la suivante ne dit rien. */
  spare: boolean;
}

export function microphoneNotice(status: MicrophoneStatus): string | null {
  if (status.phase !== 'open') return null;
  if (status.muted) return `« ${status.label || 'Le micro'} » est coupé par le système (mute).`;
  if (status.usingFallback) {
    return `Le micro choisi n’est pas branché : écoute sur l’entrée par défaut de Windows${status.label ? ` (« ${status.label} »)` : ''}. Il sera repris dès qu’il revient.`;
  }
  return null;
}

export function microphoneErrorText(status: MicrophoneStatus): string | null {
  if (status.phase === 'off' || !status.failure) return null;
  const text = captureFailureText(status.failure);
  if (status.phase === 'open') return `${text} L’écoute continue sur « ${status.label || 'le micro précédent'} ».`;
  return text;
}

export function useVoice({
  settings,
  voiceKeyConfigured,
  onTranscript,
}: UseVoiceOptions): UseVoiceResult {
  const [state, setState] = useState<VoiceState>('idle');
  const [level, setLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceError, setVoiceErrorState] = useState<string | null>(null);
  const [whisperStatus, setWhisperStatus] = useState<string | null>(null);
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [inVoiceConversation, setInVoiceConversation] = useState(false);
  const [mic, setMic] = useState<MicrophoneStatus>(() => microphone.getStatus());

  const sttRegistry = useMemo(() => createSttRegistry(), []);
  const ttsRegistry = useMemo(() => createTtsRegistry(), []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const voiceKeyConfiguredRef = useRef(voiceKeyConfigured);
  voiceKeyConfiguredRef.current = voiceKeyConfigured;
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const stateRef = useRef<VoiceState>('idle');
  const wakeWordControllerRef = useRef<WakeWordEngineController | null>(null);
  const wakeWordOwnsCaptureRef = useRef(false);
  const sttControllerRef = useRef<ReturnType<SpeechToTextProvider['start']> | null>(null);
  const sttOwnsCaptureRef = useRef(false);
  /**
   * Renseigné quand l'audio du mot de réveil a été transmis en préfixe à la
   * dictée (voir `beginListening`) : indique à `finalizeTranscript` qu'il
   * faut retirer le mot de réveil du texte transcrit avant de le traiter
   * comme une commande.
   */
  const pendingWakeWordStripRef = useRef<{ word: string; variants: string[] } | null>(null);
  const endOfSpeechRef = useRef<EndOfSpeechDetector | null>(null);
  /** Le bruit de la pièce, écouté aussi en veille. */
  const roomRef = useRef(new RoomNoise());
  /** La phrase est en train d'être transcrite d'avance. */
  const preparedRef = useRef(false);
  const maxDurationTimerRef = useRef<number | null>(null);
  const ttsControllerRef = useRef<TextToSpeechController | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const voiceErrorTimerRef = useRef<number | null>(null);
  /** Audio reçu depuis l'ouverture, en secondes : horloge des mesures de latence. */
  const audioClockRef = useRef(0);
  const frameRateRef = useRef(16_000);
  const lastVoiceClockRef = useRef(0);
  const timingRef = useRef<{ wakeAt: number; endAt: number | null } | null>(null);
  const levelRef = useRef(0);
  const levelShownAtRef = useRef(0);
  const conversationRef = useRef(new ConversationSession({ followUpMs: followUpWindowMs(settings?.voice) }));
  const syncVoiceConversation = useCallback(() => {
    setInVoiceConversation(conversationRef.current.showListening);
  }, []);
  /** La dictée en cours ; abandonnée, elle ne rend plus rien, même si sa transcription a commencé. */
  const captureRef = useRef(0);
  /** Transcription en cours : les trames suivantes ne relancent pas la fin de parole. */
  const closingRef = useRef(false);
  const hotTailRef = useRef(new FrameTail());
  const ttsGenerationRef = useRef(0);
  /** Ce que Jarvis dit en ce moment à voix haute. */
  const playingRef = useRef<{ generation: number; text: string; apart: boolean; sounding: boolean; soundedMs: number; falsePauses: number } | null>(null);
  /** Un rappel arrivé pendant qu'on lui parle : dit dès que la phrase est finie. */
  const laterRef = useRef<string | null>(null);
  /** Il s'est réveillé lui-même en disant « Jarvis » : plus pendant cette réponse. */
  const deafRef = useRef(-1);
  const heldRef = useRef<Held | null>(null);
  const echoRef = useRef<SelfEcho | null>(null);
  echoRef.current ??= new SelfEcho(roomRef.current);
  /** Réponse arrivée pendant qu'on lui parlait : dite si ce n'était rien. */
  const missedReplyRef = useRef<string | null>(null);
  const speakRef = useRef<(text: string) => void>(() => undefined);
  const sayThenReplyRef = useRef<(text: string, reply: string | null) => void>(() => undefined);
  const speakInConversationRef = useRef<(text: string) => void>(() => undefined);
  /** Fermer la discussion à la fin de la phrase en cours. */
  const closeAfterRef = useRef(false);
  /** Une phrase d'attente se dit (« Je cherche. ») ; la réponse arrivée entre-temps la suit. */
  const newsRef = useRef<{ generation: number; reply: string | null; reminder?: boolean } | null>(null);

  useEffect(() => microphone.subscribe(setMic), []);

  // 5.0.62 : délai pour enchaîner sans « Jarvis », appliqué sans couper la discussion en cours.
  useEffect(() => {
    conversationRef.current.followUpMs = followUpWindowMs(settings?.voice);
  }, [settings?.voice.followUpSeconds]);

  const setVoiceError = useCallback((message: string | null) => {
    if (voiceErrorTimerRef.current !== null) window.clearTimeout(voiceErrorTimerRef.current);
    voiceErrorTimerRef.current = null;
    setVoiceErrorState(message);
    if (message) {
      voiceErrorTimerRef.current = window.setTimeout(() => setVoiceErrorState(null), VOICE_ERROR_TTL_MS);
    }
  }, []);

  const setVoiceState = useCallback((next: VoiceState) => {
    const wasListening = stateRef.current === 'listening';
    stateRef.current = next;
    setState(next);
    if (wasListening !== (next === 'listening')) window.jarvis.voice.setListening(next === 'listening');
  }, []);

  const resolveStt = useCallback((): SpeechToTextProvider => {
    const current = settingsRef.current;
    const requestedId = current?.voice.sttProvider ?? 'local-whisper';
    const descriptor = sttRegistry.describe(requestedId);
    const eligible = descriptor && (!descriptor.requiresApiKey || voiceKeyConfiguredRef.current);
    return sttRegistry.create({
      provider: eligible ? requestedId : 'local-whisper',
      apiKey: voiceKeyConfiguredRef.current ? 'configured' : '',
    });
  }, [sttRegistry]);

  const resolveTts = useCallback((): TextToSpeechProvider => {
    const current = settingsRef.current;
    const requestedId = current?.voice.ttsProvider ?? 'browser-local';
    const descriptor = ttsRegistry.describe(requestedId);
    const eligible = descriptor && (!descriptor.requiresApiKey || voiceKeyConfiguredRef.current);
    return ttsRegistry.create({
      provider: eligible ? requestedId : 'browser-local',
      apiKey: voiceKeyConfiguredRef.current ? 'configured' : '',
    });
  }, [ttsRegistry]);

  const resolveWakeWordEngine = useCallback((): WakeWordEngine => {
    const voice = settingsRef.current?.voice;
    const engine = createWakeWordEngine({
      keyword: voice?.wakeWord ?? 'jarvis',
      detectorConfig: buildWakeWordDetectorConfig(voice),
      sensitivity: voice?.wakeWordSensitivity ?? 0.7,
      variants: voice?.wakeWordVariants ?? [],
    });
    // Sans apprentissage : le détecteur tel quel (0.4.16).
    if (!voice?.wakeLearning) return engine;
    return wrapWakeWordEngineWithVerifier(engine, {
      getModel: () => wakeLearningSession.model,
      features: wakeLearningSession.computeFeatures,
      onCandidate: wakeLearningSession.onCandidate,
      log: (line) => microphoneLog(`[apprentissage] ${line}`),
    });
  }, []);

  const backToSleepOrIdle = useCallback(() => {
    setVoiceState(settingsRef.current?.voice.enabled ? 'sleeping' : 'idle');
  }, [setVoiceState]);

  const clearMaxDurationTimer = useCallback(() => {
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  }, []);

  const audioMs = useCallback(() => audioClockRef.current * 1000, []);

  const wakeMatch = useCallback(() => {
    const voice = settingsRef.current?.voice;
    return { word: voice?.wakeWord ?? 'jarvis', variants: voice?.wakeWordVariants ?? [] };
  }, []);

  const stopPlayback = useCallback(() => {
    playingRef.current = null;
    heldRef.current = null;
    closeAfterRef.current = false;
    ttsControllerRef.current?.stop();
    ttsControllerRef.current = null;
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.src = '';
      audioElementRef.current = null;
    }
    setSpeakingText(null);
  }, []);

  /** Se tait, sans rien perdre. */
  const holdPlayback = useCallback(
    (called: boolean) => {
      const playing = playingRef.current;
      if (!playing) return;
      heldRef.current = { apart: playing.apart, text: playing.text, at: audioMs(), called, judging: true, after: new EndOfSpeechDetector(roomRef.current), done: null, near: saidAround(playing.text, playing.soundedMs), spare: false };
      ttsControllerRef.current?.pause?.();
      audioElementRef.current?.pause();
      microphoneLog(called ? '« Jarvis » pendant la réponse : pause' : 'une voix pendant la réponse : pause');
    },
    [audioMs],
  );

  const resumePlayback = useCallback(() => {
    const held = heldRef.current;
    if (!held) return;
    heldRef.current = null;
    closingRef.current = false;
    conversationRef.current.replyResumed(held.apart);
    syncVoiceConversation();
    hotTailRef.current.clear();
    echoRef.current?.restart();
    setVoiceState(held.apart ? 'speaking' : 'listening');
    microphoneLog('la réponse reprend');
    if (held.done) return held.done();
    ttsControllerRef.current?.resume?.();
    rewindAndPlay(audioElementRef.current);
  }, [setVoiceState, syncVoiceConversation]);

  const returnToStandby = useCallback(() => {
    // Une réponse restée en pause n'attend plus personne.
    if (heldRef.current) {
      ttsGenerationRef.current += 1;
      stopPlayback();
    }
    missedReplyRef.current = null;
    closingRef.current = false;
    clearMaxDurationTimer();
    captureRef.current += 1;
    sttControllerRef.current?.abort();
    sttControllerRef.current = null;
    endOfSpeechRef.current = null;
    hotTailRef.current.clear();
    pendingWakeWordStripRef.current = null;
    conversationRef.current.standby();
    syncVoiceConversation();
    setLiveTranscript('');
    backToSleepOrIdle();
  }, [backToSleepOrIdle, clearMaxDurationTimer, stopPlayback, syncVoiceConversation]);

  const armHot = useCallback(() => {
    closingRef.current = false;
    clearMaxDurationTimer();
    sttControllerRef.current = null;
    endOfSpeechRef.current = new EndOfSpeechDetector(roomRef.current);
    preparedRef.current = false;
    hotTailRef.current.clear();
    setVoiceState('listening');
  }, [clearMaxDurationTimer, setVoiceState]);

  const finalizeTranscript = useCallback(
    (text: string, failed = false) => {
      clearMaxDurationTimer();
      sttControllerRef.current = null;
      setLiveTranscript('');
      const wakeWas = pendingWakeWordStripRef.current;
      pendingWakeWordStripRef.current = null;
      closingRef.current = false;
      const held = heldRef.current;
      let said = text;
      if (held?.judging) {
        held.judging = false;
        const heard = failed && !held.called ? ({ kind: 'resume', echo: false } as const) : classifyInterruption(text, held.text, wakeMatch(), held.after.commandStarted, echoRef.current?.audible ?? true, held.near);
        microphoneLog(`coupure : ${heard.kind === 'resume' ? (heard.echo ? 'sa propre voix' : 'rien pour lui') : heard.kind === 'wait' ? 'il attend' : heard.kind === 'stop' ? 'arrêt' : 'une phrase'}`);
        // « Jarvis » appelé, puis rien de lisible : il écoute.
        if (heard.kind === 'resume' && (!held.called || heard.echo || asksToGoOn(text, wakeMatch()))) {
          if (heard.echo && held.called) deafRef.current = ttsGenerationRef.current;
          const playing = playingRef.current;
          if (playing && !held.called && !asksToGoOn(text, wakeMatch())) playing.falsePauses += 1;
          // Une pause pour rien peut être une toux ; deux de suite, c'est sa voix.
          if (!held.called && (heard.echo || (playing?.falsePauses ?? 0) >= MAX_FALSE_PAUSES)) echoRef.current?.itWasMe();
          resumePlayback();
          return;
        }
        if (heard.kind === 'wait' || heard.kind === 'resume') {
          conversationRef.current.listenOn(audioMs());
          armHot();
          syncVoiceConversation();
          return;
        }
        said = heard.kind === 'stop' ? 'stop' : heard.text;
      } else if (held && asksToGoOn(text, wakeMatch())) {
        resumePlayback();
        return;
      }
      const followUp = conversationRef.current.phase === 'follow-up';
      // Le son du réveil a été transcrit et « Jarvis » n'y est pas : peut-être un faux réveil.
      const unsure = followUp || (wakeWas !== null && !wakeWordHeard(text, wakeWas));
      const decision = conversationRef.current.deliver(said, wakeMatch());
      const sent = decision.kind === 'send' ? decision.text : '';
      const timing = timingRef.current;
      timingRef.current = null;
      if (timing) {
        const now = performance.now();
        microphoneLog(
          `[latence] texte prêt · audio ${audioClockRef.current.toFixed(2)} s · ${Math.round(now - timing.wakeAt)} ms après le réveil` +
            (timing.endAt !== null ? ` · ${Math.round(now - timing.endAt)} ms après la fin de parole` : ''),
        );
      }
      microphoneLog(
        `dictée terminée : ${decision.kind === 'send' ? `${followUp ? 'suite' : 'commande'} de ${sent.length} caractères envoyée` : decision.kind === 'stop' ? 'arrêt, retour en veille' : decision.reason === 'mention' ? 'Jarvis mentionné, pas appelé : rien envoyé' : 'rien à envoyer'}`,
      );
      if (settingsRef.current?.voice.wakeLearning) {
        wakeLearningSession.outcome(decision.kind === 'stop' ? 'stop' : sent, failed);
      }
      if (decision.kind === 'send') {
        missedReplyRef.current = null;
        onTranscriptRef.current(sent, unsure && !held?.called ? { followUp: true } : undefined);
        armHot();
        syncVoiceConversation();
        return;
      }
      if (decision.kind === 'stop') {
        ttsGenerationRef.current += 1;
        stopPlayback();
        returnToStandby();
        return;
      }
      if (held?.spare && heldRef.current === held) {
        closeAfterRef.current = !held.apart;
        resumePlayback();
        return;
      }
      if (conversationRef.current.phase === 'standby') {
        returnToStandby();
        return;
      }
      armHot();
      syncVoiceConversation();
      // Une toux pendant que la réponse arrivait : elle se dit maintenant, sinon le micro l'attendrait sans fin.
      const missed = missedReplyRef.current;
      missedReplyRef.current = null;
      if (missed !== null) speakInConversationRef.current(missed);
    },
    [armHot, audioMs, resumePlayback, clearMaxDurationTimer, returnToStandby, stopPlayback, wakeMatch, syncVoiceConversation],
  );

  const finishListening = useCallback(() => {
    if (closingRef.current) return;
    const session = conversationRef.current;
    if (session.phase === 'command' && audioMs() < session.graceDeadline) return;
    closingRef.current = true;
    clearMaxDurationTimer();
    if (timingRef.current && timingRef.current.endAt === null) {
      timingRef.current.endAt = performance.now();
      microphoneLog(
        `[latence] fin de parole · audio ${audioClockRef.current.toFixed(2)} s · dernière parole ${Math.round((audioClockRef.current - lastVoiceClockRef.current) * 1000)} ms avant · ${Math.round(timingRef.current.endAt - timingRef.current.wakeAt)} ms après le réveil`,
      );
    }
    sttControllerRef.current?.stop();
  }, [audioMs, clearMaxDurationTimer]);

  const beginListening = useCallback(() => {
    if (conversationRef.current.acceptWake(audioMs()) !== 'started') return;
    syncVoiceConversation();
    closingRef.current = false;
    microphoneLog(
      `[latence] réveil · audio ${audioClockRef.current.toFixed(2)} s · dernière parole ${Math.round((audioClockRef.current - lastVoiceClockRef.current) * 1000)} ms avant`,
    );
    timingRef.current = { wakeAt: performance.now(), endAt: null };
    setVoiceState('listening');
    setLiveTranscript('');
    const endOfSpeech = new EndOfSpeechDetector(roomRef.current);
    endOfSpeechRef.current = endOfSpeech;
    preparedRef.current = false;

    const provider = resolveStt();
    sttOwnsCaptureRef.current = provider.managesOwnCapture;
    // Le premier réveil charge Whisper pendant que l'utilisateur parle ; ensuite il reste prêt.
    if (provider.id === 'local-whisper') void getWhisperPipeline().catch(() => undefined);

    const capture = (captureRef.current += 1);
    const controller = provider.start(
      {
        onPartial: (text) => {
          if (capture === captureRef.current) setLiveTranscript(text);
        },
        onFinal: (text) => {
          if (capture === captureRef.current) finalizeTranscript(text);
        },
        onError: (message) => {
          if (capture !== captureRef.current) return;
          setVoiceError(message);
          finalizeTranscript('', true);
        },
      },
      { language: 'fr-FR' },
    );
    sttControllerRef.current = controller;

    // Préfixe la dictée avec l'audio qui a déclenché le mot de réveil, quand
    // le moteur le conserve : Whisper transcrit
    // ainsi l'énoncé complet — mot de réveil compris — plutôt que l'audio
    // coupé pile à l'instant de la détection, ce qui lui donne plus de
    // contexte (meilleure reconnaissance du mot de réveil lui-même) et évite
    // de risquer d'amputer l'attaque du mot suivant. Le mot de réveil est
    // retiré ensuite du texte obtenu, jamais de l'audio — voir
    // `finalizeTranscript` et `stripLeadingWakeWord`.
    const lastWindow = wakeWordControllerRef.current?.getLastAnalyzedWindow?.();
    if (lastWindow && !provider.managesOwnCapture) {
      const { prefix, command } = splitWakeWordWindow(lastWindow);
      endOfSpeech.primeWithCommandAudio(command, lastWindow.sampleRate);
      controller.pushAudio?.(prefix, lastWindow.sampleRate);
      controller.markPrefixEnd?.();
      if (command.length > 0) controller.pushAudio?.(command, lastWindow.sampleRate);
      const voice = settingsRef.current?.voice;
      pendingWakeWordStripRef.current = {
        word: voice?.wakeWord ?? 'jarvis',
        variants: voice?.wakeWordVariants ?? [],
      };
    } else {
      pendingWakeWordStripRef.current = null;
    }

    maxDurationTimerRef.current = window.setTimeout(() => finishListening(), MAX_UTTERANCE_MS);
  }, [audioMs, finalizeTranscript, finishListening, resolveStt, setVoiceError, setVoiceState, syncVoiceConversation]);

  const beginFollowUp = useCallback(
    (frames: Float32Array[], sampleRate: number) => {
      closingRef.current = false;
      setVoiceState('listening');
      setLiveTranscript('');
      const provider = resolveStt();
      sttOwnsCaptureRef.current = provider.managesOwnCapture;
      if (provider.id === 'local-whisper') void getWhisperPipeline().catch(() => undefined);
      const capture = (captureRef.current += 1);
      const controller = provider.start(
        {
          onPartial: (text) => {
            if (capture === captureRef.current) setLiveTranscript(text);
          },
          onFinal: (text) => {
            if (capture === captureRef.current) finalizeTranscript(text);
          },
          onError: (message) => {
            if (capture !== captureRef.current) return;
            setVoiceError(message);
            finalizeTranscript('', true);
          },
        },
        { language: 'fr-FR' },
      );
      sttControllerRef.current = controller;
      pendingWakeWordStripRef.current = null;
      if (!provider.managesOwnCapture) {
        for (const frame of frames) controller.pushAudio?.(frame, sampleRate);
      }
      maxDurationTimerRef.current = window.setTimeout(() => finishListening(), MAX_UTTERANCE_MS);
    },
    [finalizeTranscript, finishListening, resolveStt, setVoiceError, setVoiceState],
  );

  /** Quelqu'un parle pendant que Jarvis parle : il se tait et écoute. */
  const interrupt = useCallback(
    (called: boolean, sampleRate = 16_000) => {
      holdPlayback(called);
      conversationRef.current.interrupt(audioMs());
      syncVoiceConversation();
      endOfSpeechRef.current = null;
      preparedRef.current = false;
      clearMaxDurationTimer();
      beginFollowUp(hotTailRef.current.drain(1), sampleRate);
    },
    [audioMs, beginFollowUp, clearMaxDurationTimer, holdPlayback, syncVoiceConversation],
  );

  const startWakeWordEngine = useCallback(() => {
    wakeWordControllerRef.current?.stop();
    const engine = resolveWakeWordEngine();
    wakeWordOwnsCaptureRef.current = engine.managesOwnCapture;
    microphoneLog('moteur du mot de réveil démarré');
    wakeWordControllerRef.current = engine.start({
      onDetected: () => {
        if (wakeLearningSession.enrolling) return;
        const playing = playingRef.current;
        const news = newsRef.current?.generation === ttsGenerationRef.current;
        if (playing && !heldRef.current && !news) {
          // Son propre nom, dans les haut-parleurs : ce n'est pas un appel.
          const himself = (echoRef.current?.audible ?? true) && wakeWordHeard(playing.text, wakeMatch());
          if (!himself && deafRef.current !== ttsGenerationRef.current) interrupt(true, frameRateRef.current);
        } else beginListening();
      },
      onScore: () => microphone.markWakeScore(),
      onError: (message) => setVoiceError(message),
    });
  }, [beginListening, interrupt, resolveWakeWordEngine, setVoiceError, wakeMatch]);

  const handleFrame = useCallback(
    (frame: Float32Array, sampleRate: number) => {
      const rms = computeRms(frame);
      audioClockRef.current += frame.length / sampleRate;
      frameRateRef.current = sampleRate;
      if (rms >= SILENCE_RMS) lastVoiceClockRef.current = audioClockRef.current;
      const smoothed = levelRef.current + (rms - levelRef.current) * LEVEL_SMOOTHING;
      levelRef.current = smoothed;
      const listening = stateRef.current === 'listening';
      // Hors captation, le niveau ne sert qu'au vumètre des réglages : pas besoin de 16 rendus par seconde.
      const now = performance.now();
      if (listening || now - levelShownAtRef.current >= IDLE_LEVEL_INTERVAL_MS) {
        levelShownAtRef.current = now;
        setLevel(smoothed);
      }
      if (listening) window.jarvis.voice.sendLevel(smoothed);

      // Avant la veille : une dictée abandonnée ne perd pas le rappel.
      const { phase } = conversationRef.current;
      if (laterRef.current !== null && phase !== 'command' && phase !== 'follow-up') {
        const later = laterRef.current;
        laterRef.current = null;
        speakRef.current(later);
      }

      if (stateRef.current === 'sleeping') {
        roomRef.current.push(rms, (frame.length / sampleRate) * 1000);
        if (!wakeWordOwnsCaptureRef.current)
          wakeWordControllerRef.current?.pushAudio?.(frame, sampleRate);
        if (settingsRef.current?.voice.wakeLearning && !wakeLearningSession.enrolling) {
          wakeLearningSession.pushIdleAudio(frame, sampleRate);
        }
        return;
      }

      // Jarvis parle : « Jarvis », ou une voix plus forte que la sienne, le met en pause.
      const news = newsRef.current && newsRef.current.generation === ttsGenerationRef.current;
      if (playingRef.current && !heldRef.current && !news && (stateRef.current === 'speaking' || conversationRef.current.phase === 'hot')) {
        hotTailRef.current.push(frame, sampleRate);
        if (playingRef.current.sounding) playingRef.current.soundedMs += (frame.length / sampleRate) * 1000;
        const over = echoRef.current?.push(frame, sampleRate, playingRef.current.sounding) ?? false;
        const voice = settingsRef.current?.voice;
        if (over && playingRef.current.falsePauses < MAX_FALSE_PAUSES && voice?.interrupt !== false && followUpWindowMs(voice) > 0) {
          interrupt(false, sampleRate);
          return;
        }
        if (!wakeWordOwnsCaptureRef.current) wakeWordControllerRef.current?.pushAudio?.(frame, sampleRate);
        return;
      }

      if (stateRef.current === 'listening') {
        const session = conversationRef.current;
        const at = audioMs();

        if (session.phase === 'hot') {
          // Pendant « Je cherche. », le micro n'écoute pas : Jarvis s'entendrait et arrêterait son propre travail.
          if (newsRef.current && newsRef.current.generation === ttsGenerationRef.current) {
            endOfSpeechRef.current = null;
            hotTailRef.current.clear();
            return;
          }
          hotTailRef.current.push(frame, sampleRate);
          const detector = endOfSpeechRef.current ?? new EndOfSpeechDetector(roomRef.current);
          endOfSpeechRef.current = detector;
          const started = detector.commandStarted;
          detector.pushPcm(frame, sampleRate);
          if (!started && detector.commandStarted) {
            const decision = session.noteHotSpeech(at, COMMAND_STARTED_SPEECH_MS);
            if (decision === 'capture') {
              if (!heldRef.current) {
                ttsGenerationRef.current += 1;
                stopPlayback();
              }
              beginFollowUp(hotTailRef.current.drain(), sampleRate);
              return;
            }
          }
          // 5.0.62 : plus personne ne lui parle depuis la fin de la réponse → veille.
          if (!detector.commandStarted && session.pollHot(at) === 'standby') {
            microphoneLog(`fin de la discussion : ${Math.round(session.followUpMs / 1000)} s sans parole après la réponse`);
            returnToStandby();
          }
          return;
        }

        if (closingRef.current) return;
        if (session.phase !== 'command' && session.phase !== 'follow-up') return;
        if (!sttOwnsCaptureRef.current) sttControllerRef.current?.pushAudio?.(frame, sampleRate);
        const held = heldRef.current?.judging ? heldRef.current : null;
        // Juste après la pause, les haut-parleurs finissent leur mot.
        if (held && at - held.at < ECHO_TAIL_MS) return;
        const detector = held ? held.after : endOfSpeechRef.current;
        const ended = detector?.pushPcm(frame, sampleRate) ?? false;
        if (held && !held.called && !held.after.commandStarted && at - held.at >= QUIET_AFTER_PAUSE_MS) {
          finishListening();
          return;
        }
        // Le silence dure : la phrase part déjà à la transcription ; la voix reprend : ce brouillon est jeté.
        const quiet = detector?.readyToPrepare ?? false;
        if (quiet !== preparedRef.current) {
          preparedRef.current = quiet;
          sttControllerRef.current?.prepare?.(quiet);
        }
        if (session.pollCommand(at, ended) === 'close') finishListening();
      }
    },
    [audioMs, beginFollowUp, finishListening, interrupt, returnToStandby, stopPlayback],
  );
  const handleFrameRef = useRef(handleFrame);
  handleFrameRef.current = handleFrame;
  useEffect(() => microphone.onFrame((frame, rate) => handleFrameRef.current(frame, rate)), []);

  const stopEngines = useCallback(() => {
    clearMaxDurationTimer();
    captureRef.current += 1;
    sttControllerRef.current?.abort();
    sttControllerRef.current = null;
    wakeWordControllerRef.current?.stop();
    wakeWordControllerRef.current = null;
    endOfSpeechRef.current = null;
    hotTailRef.current.clear();
    closingRef.current = false;
    if (heldRef.current) {
      ttsGenerationRef.current += 1;
      stopPlayback();
    }
    conversationRef.current.standby();
    syncVoiceConversation();
    levelRef.current = 0;
    setLevel(0);
    setLiveTranscript('');
  }, [clearMaxDurationTimer, stopPlayback, syncVoiceConversation]);

  const endConversation = useCallback(() => {
    ttsGenerationRef.current += 1;
    stopPlayback();
    returnToStandby();
  }, [returnToStandby, stopPlayback]);

  const forgetLater = useCallback((text: string) => {
    laterRef.current = laterRef.current?.split('\n').filter((line) => line !== text).join('\n') || null;
  }, []);

  const notForMe = useCallback(() => {
    const held = heldRef.current;
    // Verdict d'une phrase d'avant : ce qui se dit maintenant se juge à part.
    if (held?.judging) return;
    const { phase } = conversationRef.current;
    if (phase === 'follow-up' || phase === 'command') {
      conversationRef.current.noReplyComing(audioMs());
      if (held) held.spare = true;
      return;
    }
    if (!held) {
      if (!playingRef.current || playingRef.current.apart) return endConversation();
      // Un rappel se dit : il va au bout, puis la discussion se ferme.
      closeAfterRef.current = true;
      return;
    }
    closeAfterRef.current = !held.apart;
    resumePlayback();
  }, [audioMs, endConversation, resumePlayback]);

  // Le choix du micro est appliqué tout de suite, sans rouvrir le reste.
  useEffect(() => {
    if (!settings) return;
    void microphone.setPreferredDevice(settings.voice.microphoneId);
  }, [settings?.voice.microphoneId]);

  // Écoute permanente : un bail sur le micro partagé, et le moteur du mot de
  // réveil démarré une fois la fenêtre affichée. Une reprise du micro
  // (débranché, changé, pilote relancé) ne redémarre pas le moteur.
  useEffect(() => {
    if (!settings) return;
    if (!settings.voice.enabled) {
      stopEngines();
      setVoiceState('idle');
      // Plus de micro : le rappel qui attendait la fin d'une phrase se dit maintenant.
      const later = laterRef.current;
      laterRef.current = null;
      if (later !== null) speakRef.current(later);
      return;
    }
    void microphone.setPreferredDevice(settings.voice.microphoneId);
    const release = microphone.acquire('écoute permanente');
    setVoiceState('sleeping');
    const abort = new AbortController();
    void startWakeWhenWindowVisible(
      window.jarvis.window,
      () => {
        if (!abort.signal.aborted) startWakeWordEngine();
      },
      abort.signal,
    ).catch(() => undefined);
    return () => {
      abort.abort();
      stopEngines();
      release();
    };
    // Volontairement limité à l'activation : le micro et la configuration
    // du mot de réveil sont appliqués par les autres effets.
  }, [settings?.voice.enabled]);

  useEffect(() => {
    if (!settings?.voice.enabled || !settings.voice.wakeLearning) return;
    wakeLearningSession.start();
    return () => wakeLearningSession.stop();
  }, [settings?.voice.enabled, settings?.voice.wakeLearning]);

  // Reconfigure le mot de réveil (gabarits, sensibilité, stratégie,
  // variantes) sans redémarrer la capture audio.
  const wakeWordConfigKey = JSON.stringify({
    word: settings?.voice.wakeWord,
    profiles: settings?.voice.wakeWordProfiles,
    strategy: settings?.voice.wakeWordMatchStrategy,
    sensitivity: settings?.voice.wakeWordSensitivity,
    variants: settings?.voice.wakeWordVariants,
    learning: settings?.voice.wakeLearning,
  });
  useEffect(() => {
    if (stateRef.current === 'sleeping' && wakeWordControllerRef.current) startWakeWordEngine();
    // Dépendance volontairement limitée à la clé sérialisée ci-dessus.
  }, [wakeWordConfigKey]);

  /** Laisse tomber ce qui est en train d'être capté. */
  const dropCapture = useCallback(() => {
    clearMaxDurationTimer();
    captureRef.current += 1;
    sttControllerRef.current?.abort();
    sttControllerRef.current = null;
    closingRef.current = false;
    pendingWakeWordStripRef.current = null;
    hotTailRef.current.clear();
    setLiveTranscript('');
  }, [clearMaxDurationTimer]);

  const stopSpeaking = useCallback(() => {
    const held = heldRef.current;
    // Un rappel coupé ne fait pas taire la réponse qui attendait derrière lui.
    const news = newsRef.current?.generation === ttsGenerationRef.current && newsRef.current.reminder ? newsRef.current : null;
    ttsGenerationRef.current += 1;
    stopPlayback();
    if (news) {
      newsRef.current = null;
      if (news.reply) speakInConversationRef.current(news.reply);
      return;
    }
    const session = conversationRef.current;
    // « Couper » pendant qu'il juge ce qu'il a entendu : ce bout de son ne part nulle part.
    if (held?.judging) {
      dropCapture();
      if (held.apart) return returnToStandby();
      session.listenOn(audioMs());
      armHot();
      syncVoiceConversation();
      return;
    }
    if (session.showListening) {
      if (session.phase === 'hot') {
        session.replyFinished(audioMs());
      }
      if (stateRef.current !== 'listening') setVoiceState('listening');
      return;
    }
    if (stateRef.current === 'speaking') backToSleepOrIdle();
  }, [armHot, audioMs, backToSleepOrIdle, dropCapture, returnToStandby, setVoiceState, stopPlayback, syncVoiceConversation]);

  const playClip = useCallback((data: Uint8Array, mimeType: string, onEnd: () => void) => {
    const blob = wavBlobFromBytes(data, mimeType);
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audioElementRef.current = audio;
    audio.addEventListener('ended', () => {
      URL.revokeObjectURL(url);
      onEnd();
    });
    // Coupé avant même le premier son : il commencera s'il reprend.
    if (playingRef.current) playingRef.current.sounding = true;
    if (heldRef.current) return;
    void audio.play().catch(() => {
      if (heldRef.current) return;
      URL.revokeObjectURL(url);
      onEnd();
    });
  }, []);

  const speak = useCallback(
    (text: string) => {
      const current = settingsRef.current;
      if (!current?.voice.ttsEnabled || !text.trim()) return;
      // Un rappel pendant une discussion : jamais par-dessus une phrase, et la discussion continue après.
      const session = conversationRef.current;
      if (session.phase === 'command' || session.phase === 'follow-up') {
        if (!laterRef.current?.split('\n').includes(text)) laterRef.current = laterRef.current ? `${laterRef.current}\n${text}` : text;
        return;
      }
      if (session.phase === 'hot') {
        const news = newsRef.current?.generation === ttsGenerationRef.current ? newsRef.current : null;
        if (session.awaitingReply && (news || !playingRef.current)) {
          sayThenReplyRef.current(text, news?.reply ?? null);
          if (newsRef.current) newsRef.current.reminder = true;
        }
        else speakInConversationRef.current(text);
        return;
      }
      stopSpeaking();

      const provider = resolveTts();
      setVoiceState('speaking');
      setSpeakingText(text);
      const generation = (ttsGenerationRef.current += 1);
      playingRef.current = { generation, text, apart: true, sounding: false, soundedMs: 0, falsePauses: 0 };
      echoRef.current?.restart();
      const finished = (): void => {
        if (generation !== ttsGenerationRef.current) return;
        if (heldRef.current) {
          heldRef.current.done = finished;
          return;
        }
        playingRef.current = null;
        setSpeakingText(null);
        backToSleepOrIdle();
      };

      const controller = provider.speak(
        text,
        {
          onStart: () => {
            // OpenAI l'annonce avant d'avoir le son : là, c'est `playClip` qui le dit.
            if (provider.managesOwnPlayback && generation === ttsGenerationRef.current && playingRef.current) playingRef.current.sounding = true;
          },
          onAudio: (clip) => playClip(clip.data, clip.mimeType, finished),
          onEnd: () => {
            if (provider.managesOwnPlayback) finished();
          },
          onError: (message) => {
            setVoiceError(message);
            finished();
          },
        },
        { voice: current.voice.ttsVoice || undefined },
      );
      ttsControllerRef.current = controller;
    },
    [backToSleepOrIdle, playClip, resolveTts, setVoiceError, setVoiceState, stopSpeaking],
  );
  speakRef.current = speak;

  const speakInConversation = useCallback(
    /** `then` : après cette phrase, au lieu de finir la réponse (« Je cherche. », la réponse arrive). */
    (text: string, then?: () => void) => {
      const current = settingsRef.current;
      if (!current) return;
      stopPlayback();
      const generation = (ttsGenerationRef.current += 1);
      newsRef.current = then ? { generation, reply: null } : null;
      const provider = resolveTts();
      playingRef.current = { generation, text, apart: false, sounding: false, soundedMs: 0, falsePauses: 0 };
      echoRef.current?.restart();
      setSpeakingText(text);
      if (stateRef.current !== 'listening') setVoiceState('listening');

      const finished = (): void => {
        if (generation !== ttsGenerationRef.current) return;
        if (heldRef.current) {
          heldRef.current.done = finished;
          return;
        }
        playingRef.current = null;
        setSpeakingText(null);
        const session = conversationRef.current;
        if (closeAfterRef.current) {
          closeAfterRef.current = false;
          newsRef.current = null;
          return returnToStandby();
        }
        if (then) return then();
        if (session.phase !== 'hot') return;
        session.replyFinished(audioMs());
      };

      const controller = provider.speak(
        text,
        {
          onStart: () => {
            // OpenAI l'annonce avant d'avoir le son : là, c'est `playClip` qui le dit.
            if (provider.managesOwnPlayback && generation === ttsGenerationRef.current && playingRef.current) playingRef.current.sounding = true;
          },
          onAudio: (clip) => playClip(clip.data, clip.mimeType, finished),
          onEnd: () => {
            if (provider.managesOwnPlayback) finished();
          },
          onError: (message) => {
            setVoiceError(message);
            finished();
          },
        },
        { voice: current.voice.ttsVoice || undefined },
      );
      ttsControllerRef.current = controller;
    },
    [audioMs, playClip, resolveTts, returnToStandby, setVoiceError, setVoiceState, stopPlayback],
  );
  speakInConversationRef.current = speakInConversation;

  const noteAssistantReply = useCallback(
    (text: string) => {
      const session = conversationRef.current;
      if (!session.showListening || session.phase === 'command' || session.phase === 'follow-up') {
        if (!session.showListening) speak(text);
        // Quelqu'un parle : dite après, si ce n'était rien.
        else if (settingsRef.current?.voice.ttsEnabled && text.trim()) missedReplyRef.current = text;
        return;
      }
      const current = settingsRef.current;
      if (!current?.voice.ttsEnabled || !text.trim()) {
        session.replyFinished(audioMs());
        return;
      }
      // « Je cherche. » n'est pas coupé en plein mot : la réponse le suit.
      const news = newsRef.current;
      if (news && news.generation === ttsGenerationRef.current) {
        news.reply = text;
        return;
      }
      speakInConversation(text);
    },
    [audioMs, speak, speakInConversation],
  );

  /** Une phrase pendant qu'une réponse se prépare ; la réponse, arrivée ou non, la suit. */
  sayThenReplyRef.current = (text, waiting) => {
    speakInConversation(text, () => {
      const reply = newsRef.current?.reply ?? null;
      newsRef.current = null;
      if (reply) speakInConversation(reply);
    });
    if (newsRef.current) newsRef.current.reply = waiting;
  };

  /** Lot 5a — une phrase courte pendant que la réponse se prépare, dans une discussion vocale seulement. */
  const sayWhileWorking = useCallback(
    (text: string) => {
      const session = conversationRef.current;
      if (!settingsRef.current?.voice.ttsEnabled || session.phase !== 'hot' || !session.awaitingReply) return;
      sayThenReplyRef.current(text, null);
    },
    [],
  );

  useEffect(
    () => () => {
      stopEngines();
      if (voiceErrorTimerRef.current !== null) window.clearTimeout(voiceErrorTimerRef.current);
    },
    [stopEngines],
  );

  // Abonnement global au chargement des modèles Whisper (dictée et mot de
  // réveil partagent le même mécanisme) : le badge « prêt » disparaît après
  // un court délai, l'erreur reste affichée jusqu'au prochain événement.
  useEffect(() => {
    let clearTimer: number | null = null;
    return subscribeWhisperProgress((info) => {
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      setWhisperStatus(describeWhisperProgress(info));
      if (info.status === 'ready') {
        clearTimer = window.setTimeout(() => setWhisperStatus(null), 4000);
      }
    });
  }, []);

  const retryMicrophone = useCallback(() => {
    void microphone.retry();
  }, []);

  const enabled = settings?.voice.enabled ?? false;
  const effectiveState: VoiceState = enabled && mic.phase === 'error' ? 'error' : state;

  return {
    state: effectiveState,
    level: mic.phase === 'open' ? level : 0,
    liveTranscript,
    mic,
    micError: enabled ? microphoneErrorText(mic) : null,
    micNotice: enabled ? microphoneNotice(mic) : null,
    voiceError,
    whisperStatus,
    speakingText,
    stopSpeaking,
    speak,
    noteAssistantReply,
    sayWhileWorking,
    inVoiceConversation,
    forgetLater,
    notForMe,
    endConversation,
    listMicrophones,
    retryMicrophone,
  };
}

/** Dernières secondes du micro chaud, pour ne pas couper l'attaque d'un suivi. */
class FrameTail {
  private chunks: Float32Array[] = [];
  private samples = 0;
  private rate = 16_000;

  push(frame: Float32Array, sampleRate: number): void {
    this.rate = sampleRate;
    this.chunks.push(frame);
    this.samples += frame.length;
    const max = Math.round(sampleRate * 2);
    while (this.chunks.length > 1 && this.samples - this.chunks[0]!.length >= max) {
      this.samples -= this.chunks.shift()!.length;
    }
  }

  /** `seconds` : seulement la fin (pendant la réponse, le début est la voix de Jarvis). */
  drain(seconds = 2): Float32Array[] {
    const chunks = this.chunks;
    while (chunks.length > 1 && this.samples - chunks[0]!.length >= seconds * this.rate) this.samples -= chunks.shift()!.length;
    this.chunks = [];
    this.samples = 0;
    return chunks;
  }

  clear(): void {
    this.chunks = [];
    this.samples = 0;
  }
}

function microphoneLog(line: string): void {
  try {
    window.jarvis?.voice?.log?.(`[voix] ${line}`);
  } catch {
    // Journal seulement.
  }
}
