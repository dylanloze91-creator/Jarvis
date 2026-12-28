import { describe, expect, it } from 'vitest';
import { HeadContext } from './headContext.js';

const GIB = 1024 ** 3;
const body = (content: string) => JSON.stringify({ model: 'qwen4:35b-a3b', messages: [{ role: 'system', content: 'consigne '.repeat(4_000) }, { role: 'user', content }], options: { temperature: 0, num_ctx: 131_072 } });

function server(error: string) {
  const sizes: number[] = [];
  const send = (async (_url: unknown, init?: RequestInit) => {
    const size = (JSON.parse(String(init?.body)) as { options: { num_ctx: number } }).options.num_ctx;
    sizes.push(size);
    return size > 8192 ? new Response(JSON.stringify({ error }), { status: 500 }) : new Response('ok');
  }) as typeof fetch;
  return { sizes, send };
}

describe('la mémoire manque au chargement de la tête', () => {
  it('reprend la taille d’avant, et la garde', async () => {
    const { sizes, send } = server('model requires more system memory (30 GiB) than is available (20 GiB)');
    const head = new HeadContext(send, () => 64 * GIB, () => undefined);
    expect(head.ramBytes()).toBe(64 * GIB);
    const response = await head.fetch('http://127.0.0.1:1/api/chat', { method: 'POST', body: body('bonjour') });
    expect(await response.text()).toBe('ok');
    expect(sizes).toEqual([131_072, 8192]);
    expect(head.ramBytes()).toBe(0);
  });

  it('un très long texte n’est pas renvoyé coupé : l’erreur est rendue', async () => {
    const { sizes, send } = server('model requires more system memory');
    const head = new HeadContext(send, () => 64 * GIB, () => undefined);
    const response = await head.fetch('http://127.0.0.1:1/api/chat', { method: 'POST', body: body('mot '.repeat(10_000)) });
    expect(response.status).toBe(500);
    expect(await response.text()).toContain('memory');
    expect(sizes).toEqual([131_072]);
    expect(head.ramBytes()).toBe(0);
  });

  it('une autre erreur ne change pas la taille', async () => {
    const { sizes, send } = server('model not found');
    const head = new HeadContext(send, () => 64 * GIB, () => undefined);
    expect((await head.fetch('http://127.0.0.1:1/api/chat', { method: 'POST', body: body('bonjour') })).status).toBe(500);
    expect(sizes).toEqual([131_072]);
    expect(head.ramBytes()).toBe(64 * GIB);
  });
});
