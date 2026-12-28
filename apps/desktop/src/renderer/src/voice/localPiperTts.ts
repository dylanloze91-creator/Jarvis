import {
  PIPER_TTS_ID,
  listPiperVoiceDescriptors,
  localPiperTtsDescriptor,
  playPiperPartsWithPrefetch,
  shouldStreamPiperSpeech,
  splitFrenchSentences,
  type TextToSpeechController,
  type TextToSpeechHandlers,
  type TextToSpeechProvider,
  type VoiceDescriptor,
} from '@jarvis/core';

import { playPiperWavBytes } from './piperWavPlayback';

export { localPiperTtsDescriptor };

/**
 * Synthèse Piper via le processus principal (binaire séparé, texte sur stdin).
 * Lecture gérée ici (`managesOwnPlayback`) pour enchaîner les phrases une par une.
 */
export class LocalPiperTtsProvider implements TextToSpeechProvider {
  readonly id = localPiperTtsDescriptor.id;
  readonly label = localPiperTtsDescriptor.label;
  readonly requiresApiKey = false;
  readonly managesOwnPlayback = true;

  private activeAudio: HTMLAudioElement | null = null;
  /** En pause : la partie suivante attend. */
  private held: { wait: Promise<void>; release: () => void } | null = null;

  async listVoices(): Promise<VoiceDescriptor[]> {
    return listPiperVoiceDescriptors();
  }

  speak(
    text: string,
    handlers: TextToSpeechHandlers,
    options: { voice?: string } = {},
  ): TextToSpeechController {
    let cancelled = false;
    this.held = null;
    let started = false;
    const start = (): void => {
      if (!started && !cancelled) handlers.onStart?.();
      started = true;
    };

    void this.render(text, options.voice, handlers, () => cancelled, start).catch((error: unknown) => {
      if (!cancelled) handlers.onError(error instanceof Error ? error.message : String(error));
    });

    return {
      stop: () => {
        cancelled = true;
        if (this.activeAudio) {
          this.activeAudio.pause();
          this.activeAudio.src = '';
          this.activeAudio = null;
        }
        this.held?.release();
        this.held = null;
      },
      pause: () => {
        if (cancelled || this.held) return;
        let release = (): void => undefined;
        const wait = new Promise<void>((resolve) => (release = resolve));
        this.held = { wait, release };
        this.activeAudio?.pause();
      },
      resume: () => {
        if (cancelled || !this.held) return;
        this.held.release();
        this.held = null;
        rewindAndPlay(this.activeAudio);
      },
    };
  }

  private async render(
    text: string,
    voice: string | undefined,
    handlers: TextToSpeechHandlers,
    cancelled: () => boolean,
    start: () => void,
  ): Promise<void> {
    const status = await window.jarvis.voice.piperStatus();
    if (cancelled()) return;
    if (!status.ready) {
      handlers.onError('Voix Piper indisponible : lance « Tester la voix » ou réinstalle les fichiers voix.');
      return;
    }
    const stream = shouldStreamPiperSpeech(text, status.benchmarkMs);
    const parts = stream ? splitFrenchSentences(text) : [text];
    await playPiperPartsWithPrefetch(
      parts,
      (part) => window.jarvis.voice.piperSpeak({ text: part, voice, sentence: true }),
      (data, mimeType) => this.play(data, mimeType, cancelled, start),
      cancelled,
    );
    if (!cancelled()) handlers.onEnd?.();
  }

  private async play(data: Uint8Array, mimeType: string, cancelled: () => boolean, start: () => void): Promise<void> {
    while (this.held && !cancelled()) await this.held.wait;
    start();
    return playPiperWavBytes(data, mimeType, undefined, cancelled, {
      onAudio: (audio) => {
        this.activeAudio = audio;
      },
      paused: () => this.held !== null,
    }).finally(() => {
      if (this.activeAudio) this.activeAudio = null;
    });
  }
}

/** Reprend une demi-seconde plus tôt : le mot coupé s'entend en entier. */
export function rewindAndPlay(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  audio.currentTime = Math.max(0, audio.currentTime - 0.6);
  void audio.play().catch(() => undefined);
}

export function isLocalPiperProvider(id: string): boolean {
  return id === PIPER_TTS_ID;
}
