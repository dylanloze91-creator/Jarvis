/**
 * Whisper dans le processus principal (21 décembre 2026, décision de l'utilisateur : « Whisper
 * rapide : oui »).
 *
 * Avant, chaque phrase d'une enceinte faisait l'aller-retour vers la fenêtre, où Whisper tourne en
 * WebAssembly (4 fils) : environ 4,7 s par phrase sur le PC de l'utilisateur. Ici, les mêmes fichiers
 * (`whisper-small` q8, `voice-assets/whisper`) tournent avec le moteur ONNX natif
 * (`onnxruntime-node`, livré avec l'installateur depuis ce jour) : environ 2,1 s pour la même phrase.
 *
 * Même modèle, même langue, même préparation du son et mêmes corrections phonétiques que la fenêtre
 * (`voice/whisper/loaderCore.ts`) : une phrase dite au salon est comprise comme au micro du PC.
 * Si le moteur natif ne se charge pas (fichier manquant, ancienne installation), l'appelant revient
 * à la fenêtre (`transcribeViaRenderer`), comme avant.
 */
import {
  WHISPER_DICTATION_LANGUAGE,
  WHISPER_MODEL_REPO,
  attenuateClipping,
  normalizeDictationLevel,
  peakEnergy,
  preprocessDictationPcm,
  refineFrenchDictation,
} from '@jarvis/core';

/** Même valeur que la dictée de la fenêtre (`DICTATION_MAX_NEW_TOKENS`). */
export const NATIVE_WHISPER_MAX_NEW_TOKENS = 96;
/** Au-delà, découpage en morceaux de 30 s (comme la fenêtre). */
const SINGLE_CHUNK_MAX_SECONDS = 15;
const SAMPLE_RATE = 16_000;

type AsrOutput = { text?: string } | Array<{ text?: string }>;
export type AsrPipeline = ((pcm: Float32Array, options: Record<string, unknown>) => Promise<AsrOutput>) & {
  dispose?: () => Promise<void>;
};

/** La partie de transformers.js utilisée ici (le module réel, ou un faux dans les essais). */
export interface TransformersLike {
  env: { allowLocalModels: boolean; allowRemoteModels: boolean; localModelPath: string; useFSCache?: boolean; cacheDir?: string | null };
  pipeline: (task: 'automatic-speech-recognition', model: string, options: Record<string, unknown>) => Promise<AsrPipeline>;
}

export interface NativeWhisperDeps {
  /** Dossier `whisper/` (extraResources de l'installateur, `voice-assets/whisper` en dev). */
  modelRoot: string;
  /** Charge transformers.js (build Node, moteur `onnxruntime-node`). */
  loadTransformers: () => Promise<TransformersLike>;
  /** Fils de calcul pour ONNX (défaut : la moitié des cœurs, 4 au plus, comme la fenêtre). */
  threads?: number;
  log?: (line: string) => void;
}

export interface NativeWhisper {
  transcribe(pcm: Float32Array): Promise<string>;
  /** Charge le modèle sans rien transcrire (la première phrase ne paie pas le chargement). */
  warm(): Promise<void>;
  /** Vrai une fois le modèle chargé. */
  ready(): boolean;
}

/** Texte de sortie de Whisper (un objet, ou une liste d'objets). */
function textOf(output: AsrOutput): string {
  const first = Array.isArray(output) ? output[0] : output;
  return String(first?.text ?? '').trim();
}

export function createNativeWhisper(deps: NativeWhisperDeps): NativeWhisper {
  let loading: Promise<AsrPipeline> | null = null;
  let loaded = false;
  let queue: Promise<unknown> = Promise.resolve();

  const load = (): Promise<AsrPipeline> => {
    if (loading) return loading;
    const started = Date.now();
    loading = (async () => {
      const transformers = await deps.loadTransformers();
      transformers.env.allowLocalModels = true;
      transformers.env.allowRemoteModels = false;
      transformers.env.localModelPath = `${deps.modelRoot.replace(/\\/g, '/').replace(/\/+$/, '')}/`;
      const pipe = await transformers.pipeline('automatic-speech-recognition', WHISPER_MODEL_REPO, {
        dtype: 'q8',
        device: 'cpu',
        session_options: { intraOpNumThreads: Math.max(1, deps.threads ?? 4) },
      });
      loaded = true;
      deps.log?.(`[enceinte] Whisper natif chargé en ${Date.now() - started} ms`);
      return pipe;
    })();
    // Un échec n'est pas gardé : la prochaine phrase réessaie (et l'appelant passe par la fenêtre).
    loading.catch(() => {
      loading = null;
    });
    return loading;
  };

  /** Une seule transcription à la fois : deux enceintes ne se disputent pas les fils de calcul. */
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  return {
    ready: () => loaded,
    warm: async () => {
      await load();
    },
    transcribe: async (pcm) => {
      if (pcm.length === 0 || peakEnergy(pcm) < 0.005) return '';
      const pipe = await load();
      const prepared = attenuateClipping(preprocessDictationPcm(normalizeDictationLevel(pcm))).pcm;
      const chunk_length_s = prepared.length / SAMPLE_RATE <= SINGLE_CHUNK_MAX_SECONDS ? 0 : 30;
      const output = await exclusive(() =>
        pipe(prepared, {
          language: WHISPER_DICTATION_LANGUAGE,
          task: 'transcribe',
          chunk_length_s,
          max_new_tokens: NATIVE_WHISPER_MAX_NEW_TOKENS,
          temperature: 0,
        }),
      );
      return refineFrenchDictation(textOf(output));
    },
  };
}

/**
 * Transcription des enceintes : Whisper natif d'abord ; s'il ne se charge pas ou échoue, la
 * fenêtre (le chemin d'avant), et le natif n'est plus retenté pendant 10 minutes.
 */
export function transcribeNativeFirst(input: {
  native: () => NativeWhisper | null;
  fallback: (pcm: Float32Array) => Promise<string>;
  log?: (line: string) => void;
  now?: () => number;
}): (pcm: Float32Array) => Promise<string> {
  const now = input.now ?? Date.now;
  let brokenUntil = 0;
  return async (pcm) => {
    const native = now() >= brokenUntil ? input.native() : null;
    if (!native) return input.fallback(pcm);
    try {
      return await native.transcribe(pcm);
    } catch (error) {
      brokenUntil = now() + 10 * 60_000;
      input.log?.(
        `[enceinte] Whisper natif indisponible, retour à la fenêtre : ${error instanceof Error ? error.message : String(error)}`,
      );
      return input.fallback(pcm);
    }
  };
}
