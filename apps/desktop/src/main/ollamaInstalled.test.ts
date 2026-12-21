import { describe, expect, it } from 'vitest';
import { createInstalledModels, sameModel } from './ollamaInstalled.js';

function fakeFetch(names: string[] | 'down') {
  let calls = 0;
  const impl = (async () => {
    calls += 1;
    if (names === 'down') throw new Error('ECONNREFUSED');
    return new Response(JSON.stringify({ models: names.map((name) => ({ name })) }), { status: 200 });
  }) as unknown as typeof fetch;
  return { impl, calls: () => calls };
}

describe('modèles installés dans Ollama (pour la tête)', () => {
  it('reconnaît un modèle installé, à « :latest » près', () => {
    expect(sameModel('qwen4:35b-a3b', 'qwen4:35b-a3b')).toBe(true);
    expect(sameModel('jarvis-trieur:latest', 'jarvis-trieur')).toBe(true);
    expect(sameModel('qwen4:35b-a3b', 'qwen4:nvfp4')).toBe(false);
  });

  it('demande la liste une fois par minute ; Ollama arrêté = rien d’installé', async () => {
    let clock = 0;
    const up = fakeFetch(['qwen2.5:7b', 'qwen4:35b-a3b']);
    const models = createInstalledModels(up.impl, () => clock);
    expect(await models.has(undefined, 'qwen4:35b-a3b')).toBe(true);
    expect(await models.has(undefined, 'qwen2.5:14b')).toBe(false);
    expect(up.calls()).toBe(1);
    clock = 61_000;
    await models.has(undefined, 'qwen4:35b-a3b');
    expect(up.calls()).toBe(2);
    const down = createInstalledModels(fakeFetch('down').impl, () => 0);
    expect(await down.has('http://127.0.0.1:11434', 'qwen4:35b-a3b')).toBe(false);
  });
});
