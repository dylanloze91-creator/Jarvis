import type { AutomaticSpeechRecognitionPipeline, ProgressInfo } from '@huggingface/transformers';
import {
  WHISPER_DICTATION_LANGUAGE,
  WHISPER_LOCAL_MODEL_ROOT,
  WHISPER_MODEL_REPO,
  attenuateClipping,
  normalizeDictationLevel,
  preprocessDictationPcm,
  refineFrenchDictation,
} from '@jarvis/core';

/**
 * Chargement complet (runtime + lecture des fichiers + sessions ONNX)
 * au-delà duquel on abandonne avec une erreur qui nomme l'étape bloquée.
 * whisper-small q8 prend un peu plus de temps qu’avec base ; 120 s couvre
 * un PC lent sans jamais laisser « Chargement… » affiché indéfiniment.
 */
export const WHISPER_LOAD_TIMEOUT_MS = 120_000;
/**
 * Après un échec, les appels suivants reçoivent la même erreur pendant ce
 * délai au lieu de relancer 20 s de chargement à chaque mot de réveil.
 * « Préparer maintenant » et « Tester la voix » passent outre (`force`).
 */
export const WHISPER_RETRY_AFTER_MS = 30_000;
/** Une dictée dure au plus 30 s (`LISTEN_MAX_MS`) : une inférence plus longue est anormale. */
export const WHISPER_TRANSCRIBE_TIMEOUT_MS = 60_000;

export type WhisperLoadStage = 'runtime' | 'files' | 'session' | 'verify';

export const WHISPER_STAGE_LABEL: Record<WhisperLoadStage, string> = {
  runtime: 'démarrage du moteur ONNX (WebAssembly)',
  files: 'lecture des fichiers du modèle',
  session: 'création des sessions ONNX du modèle',
  verify: 'vérification du tokenizer et du processeur audio',
};

export interface WhisperLoadProgress {
  status: 'loading' | 'ready' | 'error';
  stage?: WhisperLoadStage;
  /** 0 à 100, uniquement pendant `files`. */
  progress?: number;
  message?: string;
  elapsedMs?: number;
}

export class WhisperLoadTimeoutError extends Error {
  constructor(
    readonly stage: WhisperLoadStage,
    readonly timeoutMs: number,
  ) {
    super(`whisper-load-timeout:${stage}:${timeoutMs}`);
    this.name = 'WhisperLoadTimeoutError';
  }
}

/** transformers.js a rendu un pipeline sans tokenizer ou sans processeur audio. */
export class WhisperIncompleteError extends Error {
  constructor(readonly missing: string[]) {
    super(`whisper-incomplete:${missing.join(',')}`);
    this.name = 'WhisperIncompleteError';
  }
}

export class WhisperTranscribeTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`whisper-transcribe-timeout:${timeoutMs}`);
    this.name = 'WhisperTranscribeTimeoutError';
  }
}

// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- type du module chargé à la demande ; chemin voix à ne pas toucher.
type Transformers = typeof import('@huggingface/transformers');
type LoadedPipeline = AutomaticSpeechRecognitionPipeline & {
  tokenizer?: unknown;
  processor?: { feature_extractor?: unknown } | null;
  dispose?: () => Promise<void>;
};

export interface WhisperLoaderDeps {
  importTransformers: () => Promise<Transformers>;
  configureRuntime: () => Promise<unknown>;
  /** Threads du runtime ONNX embarqué par transformers.js (worker : plusieurs ; page : absent = 1). */
  numThreads?: number;
  /** Sérialise les appels au runtime ONNX partagé avec openWakeWord. */
  runExclusive: <T>(task: () => Promise<T>) => Promise<T>;
  now: () => number;
  loadTimeoutMs: number;
  retryAfterMs: number;
  transcribeTimeoutMs: number;
}

export interface TranscribeOptions {
  /** Nom complet de la langue attendu par Whisper (ex. "french"), pas un code ISO. */
  language?: string;
  /**
   * Plafond de jetons générés. Sur du bruit, Whisper boucle sur une phrase
   * jusqu'à 448 jetons (20 s sur ce type de CPU) : on borne selon l'usage.
   */
  maxNewTokens?: number;
}

/** Une dictée de 12 s : ~40 mots. */
export const DICTATION_MAX_NEW_TOKENS = 96;
/** Une phrase plus longue (30 s au plus) a droit à plus de mots, sinon sa fin serait perdue. */
export function dictationMaxTokens(seconds: number): number {
  return Math.min(224, Math.max(DICTATION_MAX_NEW_TOKENS, Math.ceil(seconds * 8)));
}
const DICTATION_SAMPLE_RATE = 16_000;
/** Au-delà, on garde des fenêtres de 30 s avec recouvrement. */
const SINGLE_CHUNK_MAX_SECONDS = 15;

type WhisperInferenceDevice = 'wasm' | 'webgpu';
let resolvedWhisperDevice: WhisperInferenceDevice | null = null;

async function resolveWhisperInferenceDevice(): Promise<{ device: WhisperInferenceDevice; dtype: 'q8' | 'fp16' }> {
  if (resolvedWhisperDevice === 'wasm') return { device: 'wasm', dtype: 'q8' };
  if (resolvedWhisperDevice === 'webgpu') return { device: 'webgpu', dtype: 'fp16' };
  const webGpu =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { gpu?: { requestAdapter: (opts?: { powerPreference?: string }) => Promise<unknown> } }).gpu
      : undefined;
  if (webGpu) {
    try {
      const adapter = await webGpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        resolvedWhisperDevice = 'webgpu';
        return { device: 'webgpu', dtype: 'fp16' };
      }
    } catch {
      // WebGPU indisponible : repli WASM.
    }
  }
  resolvedWhisperDevice = 'wasm';
  return { device: 'wasm', dtype: 'q8' };
}
/** « Jarvis » et un ou deux mots. */
export const WAKE_WORD_MAX_NEW_TOKENS = 12;
/** Une tranche YouTube de 30 s. */
export const YOUTUBE_MAX_NEW_TOKENS = 224;

/**
 * Configuration documentée de transformers.js pour un modèle embarqué :
 * modèles « locaux » lus sous `localModelPath`, Hub distant interdit, pas de
 * Cache Storage. Avec l'ancienne configuration (`remoteHost` = jarvis-oww,
 * `allowLocalModels = false`), transformers.js 4.x testait l'existence de
 * chaque fichier par une requête `Range` réservée à http(s) : tokenizer et
 * `preprocessor_config.json` passaient pour absents, d'où les erreurs
 * `feature_extractor` (0.4.9) puis `tokenizer_class` (0.4.10).
 */
export function configureTransformersEnv(env: Transformers['env'], options: { numThreads?: number } = {}): void {
  env.allowLocalModels = true;
  env.localModelPath = WHISPER_LOCAL_MODEL_ROOT;
  env.allowRemoteModels = false;
  env.useBrowserCache = false;
  env.useWasmCache = false;
  env.useFS = false;
  // transformers.js (`transformers.web.js`) embarque sa propre copie d'onnxruntime-web : l'alias Vite et
  // `configureOnnxRuntime` (4 threads, .wasm en `wasmBinary`) ne la touchent pas. Sans réglage ici, cette
  // copie prend son défaut : page non isolée (`crossOriginIsolated` faux) → 1 thread. Mesuré le 2026-11-11
  // sur le PC de l'utilisateur : whisper-small 13 à 14 s par phrase sur 1 thread, 4,5 s sur 4.
  if (options.numThreads !== undefined) {
    const onnx = (env as { backends?: { onnx?: { wasm?: { numThreads?: number; proxy?: boolean } } } }).backends?.onnx;
    if (onnx?.wasm) {
      onnx.wasm.numThreads = options.numThreads;
      onnx.wasm.proxy = false;
    }
  }
}

export function createWhisperLoader(deps: WhisperLoaderDeps) {
  const listeners = new Set<(info: WhisperLoadProgress) => void>();
  let current: Promise<LoadedPipeline> | null = null;
  let lastFailure: { error: unknown; at: number } | null = null;
  let lastProgress: WhisperLoadProgress | null = null;

  const emit = (info: WhisperLoadProgress): void => {
    lastProgress = info;
    for (const listener of listeners) listener(info);
  };

  const load = (): Promise<LoadedPipeline> => {
    const startedAt = deps.now();
    let stage: WhisperLoadStage = 'runtime';
    let timedOut = false;
    const setStage = (next: WhisperLoadStage, progress?: number): void => {
      stage = next;
      emit({ status: 'loading', stage, progress, elapsedMs: deps.now() - startedAt });
    };

    const run = async (): Promise<LoadedPipeline> => {
      setStage('runtime');
      await deps.configureRuntime();
      const transformers = await deps.importTransformers();
      configureTransformersEnv(transformers.env, { numThreads: deps.numThreads });
      setStage('files', 0);
      const progress_callback = (info: ProgressInfo) => {
        if (timedOut || info.status !== 'progress_total') return;
        const percent = Math.max(0, Math.min(100, info.progress ?? 0));
        if (percent >= 100) setStage('session');
        else if (stage === 'files') setStage('files', percent);
      };
      const createPipeline = async (device: WhisperInferenceDevice, dtype: 'q8' | 'fp16') =>
        (await deps.runExclusive(() =>
          transformers.pipeline('automatic-speech-recognition', WHISPER_MODEL_REPO, {
            device,
            dtype,
            progress_callback,
          }),
        )) as LoadedPipeline;
      let inference = await resolveWhisperInferenceDevice();
      let pipe: LoadedPipeline;
      try {
        pipe = await createPipeline(inference.device, inference.dtype);
      } catch (firstError: unknown) {
        if (inference.device !== 'webgpu') throw firstError;
        resolvedWhisperDevice = 'wasm';
        inference = { device: 'wasm', dtype: 'q8' };
        pipe = await createPipeline('wasm', 'q8');
      }
      if (timedOut) {
        void pipe.dispose?.();
        throw new WhisperLoadTimeoutError(stage, deps.loadTimeoutMs);
      }
      setStage('verify');
      const missing: string[] = [];
      if (!pipe.tokenizer) missing.push('tokenizer.json', 'tokenizer_config.json');
      if (!pipe.processor?.feature_extractor) missing.push('preprocessor_config.json');
      if (missing.length > 0) {
        await pipe.dispose?.().catch(() => undefined);
        throw new WhisperIncompleteError(missing);
      }
      return pipe;
    };

    return new Promise<LoadedPipeline>((resolve, reject) => {
      const timer = setTimeout(() => {
        timedOut = true;
        reject(new WhisperLoadTimeoutError(stage, deps.loadTimeoutMs));
      }, deps.loadTimeoutMs);
      run().then(
        (pipe) => {
          clearTimeout(timer);
          resolve(pipe);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  };

  const getPipeline = (options: { force?: boolean } = {}): Promise<LoadedPipeline> => {
    if (current) return current;
    if (lastFailure && !options.force && deps.now() - lastFailure.at < deps.retryAfterMs) {
      return Promise.reject(lastFailure.error);
    }
    lastFailure = null;
    const startedAt = deps.now();
    const attempt = load().then(
      (pipe) => {
        emit({ status: 'ready', elapsedMs: deps.now() - startedAt });
        return pipe;
      },
      (error: unknown) => {
        current = null;
        lastFailure = { error, at: deps.now() };
        emit({ status: 'error', message: describeWhisperLoadError(error), elapsedMs: deps.now() - startedAt });
        throw error;
      },
    );
    current = attempt;
    return attempt;
  };

  const transcribe = async (pcm: Float32Array, options: TranscribeOptions = {}): Promise<string> => {
    const pipe = await getPipeline();
    const language = options.language ?? WHISPER_DICTATION_LANGUAGE;
    const prepared =
      language === WHISPER_DICTATION_LANGUAGE
        ? preprocessDictationPcm(normalizeDictationLevel(pcm))
        : pcm;
    const leveled = attenuateClipping(prepared).pcm;
    const seconds = leveled.length / DICTATION_SAMPLE_RATE;
    const chunk_length_s = seconds <= SINGLE_CHUNK_MAX_SECONDS ? 0 : 30;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new WhisperTranscribeTimeoutError(deps.transcribeTimeoutMs)),
        deps.transcribeTimeoutMs,
      );
    });
    try {
      const output = await Promise.race([
        deps.runExclusive(() =>
          pipe(leveled, {
            language,
            task: 'transcribe',
            chunk_length_s,
            max_new_tokens: options.maxNewTokens ?? dictationMaxTokens(seconds),
            temperature: 0,
          }),
        ),
        timeout,
      ]);
      const first = Array.isArray(output) ? output[0] : output;
      let text = (first as { text?: string } | undefined)?.text?.trim() ?? '';
      if (language === WHISPER_DICTATION_LANGUAGE) text = refineFrenchDictation(text);
      return text;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    getPipeline,
    transcribe,
    subscribe(listener: (info: WhisperLoadProgress) => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    lastProgress: (): WhisperLoadProgress | null => lastProgress,
    isReady: (): boolean => lastProgress?.status === 'ready',
  };
}

/** Texte de statut en français. Jamais « 100 % » tout seul : passé la lecture, on dit ce qui se passe. */
export function describeWhisperProgress(info: WhisperLoadProgress): string {
  if (info.status === 'error') return info.message ?? describeWhisperLoadError('erreur inconnue');
  if (info.status === 'ready') return 'Whisper prêt (local, hors ligne).';
  if (info.stage === 'files') {
    return `Lecture du modèle Whisper… ${Math.round(info.progress ?? 0)} %`;
  }
  if (info.stage === 'session' || info.stage === 'verify') {
    return 'Initialisation de Whisper (moteur ONNX)…';
  }
  return 'Démarrage de Whisper…';
}

/**
 * Messages d'erreur Whisper lisibles, en français. 0.4.8 affichait
 * « Transcription locale indisponible : 99, 50, 24, 8 » — un tuple numérique
 * d'onnxruntime / transformers.js, pas un id de modèle.
 */
export function flattenUnknownError(error: unknown): string {
  if (typeof error === 'number') return String(error);
  if (typeof error === 'string') return error;
  if (Array.isArray(error)) return error.map((item) => flattenUnknownError(item)).join(', ');
  if (error instanceof Error) {
    const cause = error.cause !== undefined ? ` (${flattenUnknownError(error.cause)})` : '';
    return `${error.message}${cause}`;
  }
  if (error && typeof error === 'object') {
    const record = error as { message?: unknown; code?: unknown };
    if (typeof record.message === 'string' && record.message.trim()) return record.message;
    if (typeof record.code === 'number' || typeof record.code === 'string') return String(record.code);
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

const NUMBER_LIST = /^\s*\d+(?:\s*,\s*\d+)+\s*$/;

export function describeWhisperLoadError(error: unknown): string {
  if (error instanceof WhisperLoadTimeoutError) {
    return (
      `Whisper ne s'est pas chargé en ${Math.round(error.timeoutMs / 1000)} s ` +
      `(bloqué à l'étape : ${WHISPER_STAGE_LABEL[error.stage]}). Lance « Tester la voix » dans les réglages.`
    );
  }
  if (error instanceof WhisperIncompleteError) {
    return (
      `Whisper s'est chargé sans ${error.missing.join(', ')} : transformers.js ne voit pas ces fichiers ` +
      'via jarvis-oww. Lance « Tester la voix » dans les réglages.'
    );
  }
  if (error instanceof WhisperTranscribeTimeoutError) {
    return `La transcription n'a pas abouti en ${Math.round(error.timeoutMs / 1000)} s.`;
  }

  const raw = flattenUnknownError(error).replace(/\s+/g, ' ').trim();
  if (!raw) return 'Transcription locale indisponible (erreur inconnue).';

  if (NUMBER_LIST.test(raw)) {
    return (
      `Le moteur Whisper n'a pas pu démarrer (codes ${raw}). ` +
      "Ce n'est pas un identifiant de modèle : le runtime WebAssembly ou un fichier ONNX embarqué est illisible."
    );
  }

  const ort = raw.match(/ERROR_CODE:\s*(\d+)/i)?.[1];
  if (ort) {
    return `Le modèle Whisper embarqué n'a pas pu être chargé (code ONNX ${ort}). Réinstalle Jarvis.`;
  }

  if (/initializing failed due to timeout/i.test(raw)) {
    return "Le moteur ONNX (WebAssembly) n'a pas démarré à temps. Lance « Tester la voix » dans les réglages.";
  }

  const http = raw.match(/\b(400|401|403|404|429|500|502|503|504)\b/)?.[1];
  if (/failed to fetch/i.test(raw) || http) {
    return `Fichier Whisper introuvable dans l'application${http ? ` (HTTP ${http})` : ''}. Réinstalle Jarvis.`;
  }

  if (/feature_extractor|tokenizer_class/.test(raw)) {
    return (
      'Fichiers du modèle Whisper non détectés (tokenizer ou preprocessor_config.json). ' +
      'Lance « Tester la voix » dans les réglages.'
    );
  }

  if (/not found|introuvable|enoent/i.test(raw)) {
    return "Les fichiers du modèle Whisper n'ont pas été trouvés dans l'installateur. Réinstalle Jarvis.";
  }

  const compact = raw.length > 140 ? `${raw.slice(0, 137)}…` : raw;
  return `Transcription locale indisponible : ${compact}`;
}
