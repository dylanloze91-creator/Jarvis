import { describe, expect, it } from 'vitest';
import { createLoadedModels } from './ollamaLoaded.js';

describe('modèle chargé dans Ollama (pour les nouvelles d’attente)', () => {
  it('lit /api/ps : chargé, pas chargé, ou on ne sait pas', async () => {
    const urls: string[] = [];
    const up = createLoadedModels((async (input: URL | string) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ models: [{ name: 'qwen2.5:7b' }] }), { status: 200 });
    }) as unknown as typeof fetch);
    expect(await up.isLoaded(undefined, 'qwen2.5:7b')).toBe(true);
    expect(await up.isLoaded('http://127.0.0.1:11435/', 'qwen4:35b-a3b')).toBe(false);
    expect(urls).toEqual(['http://127.0.0.1:11434/api/ps', 'http://127.0.0.1:11435/api/ps']);

    const down = createLoadedModels((async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch);
    expect(await down.isLoaded(undefined, 'qwen4:35b-a3b')).toBeNull();
    const broken = createLoadedModels((async () => new Response('non', { status: 500 })) as unknown as typeof fetch);
    expect(await broken.isLoaded(undefined, 'qwen4:35b-a3b')).toBeNull();
  });
});
