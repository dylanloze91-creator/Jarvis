/**
 * 22 décembre 2026 — une carte graphique par modèle : avant une image, les modèles des deux
 * serveurs de Jarvis (et du serveur habituel) sont déchargés ; le modèle de langage est rechargé
 * sur son serveur. Ollama simulé : aucun vrai modèle.
 */
import { describe, expect, it } from 'vitest';
import { OllamaControl } from './OllamaControl.js';

const PAROLE = 'http://127.0.0.1:11435';
const TETE = 'http://127.0.0.1:11436';
const MAIN = 'http://127.0.0.1:11434';

function fakeServers(loaded: Record<string, string[]>, down: string[] = []) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const origin = url.origin;
    if (down.includes(origin)) throw new Error('ECONNREFUSED');
    const models = (loaded[origin] ??= []);
    if (url.pathname === '/api/ps') return new Response(JSON.stringify({ models: models.map((name) => ({ name })) }));
    const body = JSON.parse(String(init?.body)) as { model: string; keep_alive: number | string };
    calls.push(`${url.port} ${body.model} ${String(body.keep_alive)}`);
    if (body.keep_alive === 0) loaded[origin] = models.filter((name) => name !== body.model);
    else if (!models.includes(body.model)) models.push(body.model);
    return new Response('{}');
  }) as typeof fetch;
  return { fetchImpl, calls };
}

describe('OllamaControl avec plusieurs serveurs de modèles', () => {
  it('un seul serveur (cas habituel) : exactement comme avant', async () => {
    const loaded = { [MAIN]: ['qwen2.5:7b'] };
    const { fetchImpl, calls } = fakeServers(loaded);
    const control = new OllamaControl(MAIN, fetchImpl);
    expect((await control.loaded()).map((model) => model.name)).toEqual(['qwen2.5:7b']);
    expect(await control.unloadAll()).toEqual(['qwen2.5:7b']);
    expect(await control.preload('qwen2.5:7b', '30m')).toBe(true);
    expect(calls).toEqual(['11434 qwen2.5:7b 0', '11434 qwen2.5:7b 30m']);
  });

  it('deux serveurs de Jarvis : chaque modèle est déchargé sur son serveur, le rechargement va sur celui du cerveau qui parle', async () => {
    const loaded = { [PAROLE]: ['qwen2.5:7b'], [TETE]: ['qwen4:35b-a3b'], [MAIN]: ['nomic-embed-text'] };
    const { fetchImpl, calls } = fakeServers(loaded);
    const control = new OllamaControl(PAROLE, fetchImpl, undefined, [TETE, MAIN]);
    expect((await control.loaded()).map((model) => model.name)).toEqual(['qwen2.5:7b', 'qwen4:35b-a3b', 'nomic-embed-text']);
    expect(await control.unloadAll()).toEqual(['qwen2.5:7b', 'qwen4:35b-a3b', 'nomic-embed-text']);
    expect(calls).toEqual(['11435 qwen2.5:7b 0', '11436 qwen4:35b-a3b 0', '11434 nomic-embed-text 0']);
    expect(loaded[PAROLE]).toEqual([]);
    expect(loaded[TETE]).toEqual([]);
    await control.preload('qwen2.5:7b', '30m');
    expect(calls.at(-1)).toBe('11435 qwen2.5:7b 30m');
    expect(loaded[TETE]).toEqual([]);
  });

  it('un serveur arrêté n’empêche pas de vider les autres', async () => {
    const loaded = { [PAROLE]: ['qwen2.5:7b'], [MAIN]: ['qwen2.5:3b'] };
    const { fetchImpl } = fakeServers(loaded, [TETE]);
    const control = new OllamaControl(PAROLE, fetchImpl, undefined, [TETE, MAIN]);
    expect(await control.unloadAll()).toEqual(['qwen2.5:7b', 'qwen2.5:3b']);
  });
});
