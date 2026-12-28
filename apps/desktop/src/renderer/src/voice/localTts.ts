import type {
  TextToSpeechController,
  TextToSpeechDescriptor,
  TextToSpeechHandlers,
  TextToSpeechProvider,
  VoiceDescriptor,
} from '@jarvis/core';

export const localTtsDescriptor: TextToSpeechDescriptor = {
  id: 'browser-local',
  label: 'Synthèse locale du système (gratuite, sans clé)',
  requiresApiKey: false,
};

/**
 * Adaptateur de `speechSynthesis` (voix du système, via Chromium) vers
 * `TextToSpeechProvider`. Ce moteur lit lui-même l'audio
 * (`managesOwnPlayback = true`) : l'appelant n'a rien d'autre à faire que
 * `stop()` pour couper la parole.
 */
export class LocalBrowserTtsProvider implements TextToSpeechProvider {
  readonly id = localTtsDescriptor.id;
  readonly label = localTtsDescriptor.label;
  readonly requiresApiKey = false;
  readonly managesOwnPlayback = true;

  async listVoices(): Promise<VoiceDescriptor[]> {
    const voices = await loadVoices();
    return voices.map((voice) => ({ id: voice.voiceURI, label: `${voice.name} (${voice.lang})` }));
  }

  speak(
    text: string,
    handlers: TextToSpeechHandlers,
    options: { voice?: string } = {},
  ): TextToSpeechController {
    if (!('speechSynthesis' in window)) {
      handlers.onError("La synthèse vocale n'est pas disponible ici.");
      return { stop: () => {} };
    }

    const voices = window.speechSynthesis.getVoices();
    const match = options.voice
      ? voices.find((voice) => voice.voiceURI === options.voice)
      : undefined;
    // `cancel()` (bouton « Couper », ou nouvelle réponse qui remplace
    // l'ancienne) fait lever `interrupted` / `canceled` : ce n'est pas une
    // panne, et l'ancienne phrase ne doit plus toucher à l'état de la voix.
    let stopped = false;
    let paused = false;
    /** Où il en est dans `text`. */
    let from = 0;
    let at = 0;
    let bounded = false;
    let startedAt = 0;
    let current: SpeechSynthesisUtterance | null = null;
    const say = (): void => {
      const utterance = new SpeechSynthesisUtterance(text.slice(from));
      current = utterance;
      const active = (): boolean => !stopped && !paused && current === utterance;
      utterance.lang = 'fr-FR';
      if (match) utterance.voice = match;
      bounded = false;
      startedAt = 0;
      at = from;
      utterance.onstart = () => {
        startedAt = Date.now();
        if (active() && from === 0) handlers.onStart?.();
      };
      utterance.onboundary = (event) => {
        if (current !== utterance) return;
        bounded = true;
        at = from + event.charIndex;
      };
      utterance.onend = () => {
        if (active()) handlers.onEnd?.();
      };
      utterance.onerror = (event) => {
        if (!active() || event.error === 'interrupted' || event.error === 'canceled') return;
        handlers.onError(`Erreur de synthèse vocale : ${event.error}`);
      };
      window.speechSynthesis.speak(utterance);
    };
    say();

    return {
      stop: () => {
        stopped = true;
        window.speechSynthesis.cancel();
      },
      // `speechSynthesis.pause()` dépend de la voix : il se tait pour de bon, puis redit la phrase coupée.
      pause: () => {
        if (stopped || paused) return;
        paused = true;
        // Voix qui ne dit pas où elle en est : environ 13 lettres par seconde.
        if (!bounded && startedAt) at = Math.min(text.length, from + Math.round((Date.now() - startedAt) * 0.013));
        window.speechSynthesis.cancel();
      },
      resume: () => {
        if (stopped || !paused) return;
        paused = false;
        from = sentenceStart(text, at);
        say();
      },
    };
  }
}

/** Le début de la phrase où l'on est. */
export function sentenceStart(text: string, at: number): number {
  let start = 0;
  for (const end of text.slice(0, at).matchAll(/[.!?…:;]\s+|\n+/g)) start = end.index + end[0].length;
  return start;
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    const onVoicesChanged = (): void => {
      window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged);
    setTimeout(() => {
      window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged);
      resolve(window.speechSynthesis.getVoices());
    }, 800);
  });
}
