import { describe, expect, it } from 'vitest';
import { WHISPER_MODEL_REPO } from '@jarvis/core';
import { createNativeWhisper, transcribeNativeFirst, type TransformersLike } from './nativeWhisper.js';

function fakeTransformers(text = ' Quelle heure est-il ? ', fail = false) {
  const calls: { model?: string; options?: Record<string, unknown>; asr: Array<Record<string, unknown>>; loads: number } = {
    asr: [],
    loads: 0,
  };
  const env = { allowLocalModels: false, allowRemoteModels: true, localModelPath: '' };
  const module: TransformersLike = {
    env,
    pipeline: async (_task, model, options) => {
      calls.loads += 1;
      calls.model = model;
      calls.options = options;
      if (fail) throw new Error('onnxruntime-node introuvable');
      return async (_pcm: Float32Array, asrOptions: Record<string, unknown>) => {
        calls.asr.push(asrOptions);
        return { text };
      };
    },
  };
  return { module, calls, env };
}

const voice = (seconds: number) => {
  const pcm = new Float32Array(16_000 * seconds);
  for (let index = 0; index < pcm.length; index += 1) pcm[index] = 0.2 * Math.sin(index / 7);
  return pcm;
};

describe('Whisper natif des enceintes (21 décembre 2026)', () => {
  it('mêmes fichiers et mêmes réglages que la fenêtre : whisper-small q8, français, 96 jetons', async () => {
    const fake = fakeTransformers();
    const whisper = createNativeWhisper({ modelRoot: 'C:\\Jarvis\\resources\\whisper', loadTransformers: async () => fake.module, threads: 4 });
    expect(await whisper.transcribe(voice(2))).toBe('Quelle heure est-il ?');
    expect(fake.env).toMatchObject({ allowLocalModels: true, allowRemoteModels: false, localModelPath: 'C:/Jarvis/resources/whisper/' });
    expect(fake.calls.model).toBe(WHISPER_MODEL_REPO);
    expect(fake.calls.options).toMatchObject({ dtype: 'q8', device: 'cpu', session_options: { intraOpNumThreads: 4 } });
    expect(fake.calls.asr[0]).toMatchObject({ language: 'french', task: 'transcribe', chunk_length_s: 0, max_new_tokens: 96, temperature: 0 });
    expect(whisper.ready()).toBe(true);
  });

  it('chargé une seule fois ; une longue phrase est découpée en morceaux de 30 s ; le silence ne coûte rien', async () => {
    const fake = fakeTransformers();
    const whisper = createNativeWhisper({ modelRoot: '/w', loadTransformers: async () => fake.module });
    await whisper.warm();
    await whisper.transcribe(voice(20));
    expect(await whisper.transcribe(new Float32Array(16_000))).toBe('');
    expect(fake.calls.loads).toBe(1);
    expect(fake.calls.asr).toHaveLength(1);
    expect(fake.calls.asr[0]?.chunk_length_s).toBe(30);
  });

  it('moteur natif absent : la fenêtre transcrit (le chemin d’avant), sans réessayer à chaque phrase', async () => {
    const fake = fakeTransformers('x', true);
    const whisper = createNativeWhisper({ modelRoot: '/w', loadTransformers: async () => fake.module });
    const lines: string[] = [];
    let clock = 0;
    let fallbacks = 0;
    const transcribe = transcribeNativeFirst({
      native: () => whisper,
      fallback: async () => {
        fallbacks += 1;
        return 'par la fenêtre';
      },
      log: (line) => lines.push(line),
      now: () => clock,
    });
    expect(await transcribe(voice(1))).toBe('par la fenêtre');
    expect(await transcribe(voice(1))).toBe('par la fenêtre');
    expect(fake.calls.loads).toBe(1);
    expect(fallbacks).toBe(2);
    expect(lines[0]).toContain('retour à la fenêtre');
    clock = 11 * 60_000;
    await transcribe(voice(1));
    expect(fake.calls.loads).toBe(2);
  });

  it('réglage coupé : la fenêtre, comme avant', async () => {
    let native = 0;
    const transcribe = transcribeNativeFirst({
      native: () => {
        native += 1;
        return null;
      },
      fallback: async () => 'fenêtre',
    });
    expect(await transcribe(voice(1))).toBe('fenêtre');
    expect(native).toBe(1);
  });
});
