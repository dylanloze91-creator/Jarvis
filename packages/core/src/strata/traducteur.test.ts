import { describe, expect, it } from 'vitest';
import { createCodeAIProvider } from '../developer/codeProvider.js';
import { modelManual } from '../providers/modelManual.js';
import { createDefaultRegistry } from '../providers/registry.js';
import { ProviderError } from '../providers/types.js';
import { strataFetch, strataLocalUrl, tooLongReply, toOpenAIRequest } from './traducteur.js';

const STRATA = 'http://127.0.0.1:8099';
const CODE = 'qwen4-code:latest';
const sse = (...events: object[]): Response => new Response(`${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')}data: [DONE]\n\n`);
const delta = (value: object, finish: string | null = null) => ({ choices: [{ delta: value, finish_reason: finish }] });

/** Un faux Strata, un faux Ollama et un faux gardien : ce que chacun a reçu. `free` : Strata rend-il la carte ? */
function world(strata: (url: string, body: Record<string, unknown>) => Response | Promise<Response>, base: string | null = STRATA, free = true) {
  const seen = { strata: [] as Array<{ url: string; body: Record<string, unknown> }>, ollama: [] as string[], relays: [] as string[] };
  let home: string | null = base;
  const inner = (async (url: unknown) => {
    seen.ollama.push(String(url));
    return new Response(`${JSON.stringify({ message: { content: 'par Ollama' }, done: true, done_reason: 'stop' })}\n`);
  }) as typeof fetch;
  const send = (async (url: unknown, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    seen.strata.push({ url: String(url), body });
    return strata(String(url), body);
  }) as typeof fetch;
  const fetchImpl = strataFetch(inner, {
    enter: async () => {
      return base === null ? null : { base: home };
    },
    failed: async (why) => {
      seen.relays.push(why);
      if (free) home = null;
      return free;
    },
    send,
    sleep: async () => undefined,
  });
  return { seen, fetch: fetchImpl };
}
const coder = (fetchImpl: typeof fetch, model = CODE) =>
  createCodeAIProvider(createDefaultRegistry(), { model, fetch: fetchImpl, options: { numCtx: 65_536, ...modelManual(model, 'code', 65_536) } });
const tools = {
  schemas: () => [{ name: 'lire', description: 'lire', parameters: {} }],
  execute: async (call: { id: string; name: string }) => ({ callId: call.id, name: call.name, status: 'ok' as const, content: 'contenu', arguments: {}, decision: 'auto' as const, durationMs: 0 }),
};

describe('Qwen 4 par Strata (tâche 05d)', () => {
  it('une mission passe par Strata avec les réglages de la 03v, et sa réflexion lui revient au tour suivant', async () => {
    let turn = 0;
    const { seen, fetch } = world(() => {
      turn += 1;
      return turn === 1
        ? sse(delta({ reasoning_content: 'il faut lire a.ts' }), delta({ tool_calls: [{ index: 0, function: { name: 'lire', arguments: '{"path":' } }] }), delta({ tool_calls: [{ index: 0, function: { arguments: '"a.ts"}' } }] }, 'tool_calls'), { usage: { prompt_tokens: 40, completion_tokens: 9 }, choices: [] })
        : sse(delta({ reasoning_content: 'bien' }), delta({ content: 'c’est ' }), delta({ content: 'fait' }, 'stop'));
    });
    const loop = await coder(fetch).runTools({ tools, system: 's', prompt: 'p', maxTokens: 900 });
    expect([loop.finalText, loop.calls.map((call) => call.name), loop.usage.outputTokens]).toEqual(['c’est fait', ['lire'], 9]);
    expect(seen.ollama).toEqual([]);
    const [first, second] = seen.strata.map((one) => one.body);
    expect(seen.strata[0]!.url).toBe(`${STRATA}/v1/chat/completions`);
    expect(first).toMatchObject({ temperature: 1, top_p: 0.95, top_k: 20, min_p: 0, presence_penalty: 0, reasoning_effort: 'high', chat_template_kwargs: { enable_thinking: true, preserve_thinking: true }, stream: true });
    // La réflexion ne sort jamais dans la réponse ; elle revient à Strata sous son nom, avec l'appel et son résultat reliés.
    const messages = second!.messages as Array<Record<string, unknown>>;
    expect(messages.find((message) => message.role === 'assistant')).toMatchObject({ reasoning_content: 'il faut lire a.ts', tool_calls: [{ id: 'appel_1', function: { name: 'lire', arguments: '{"path":"a.ts"}' } }] });
    expect(messages.find((message) => message.role === 'tool')).toMatchObject({ tool_call_id: 'appel_1' });
  });

  it('parler : réflexion coupée ; `think` absent : Strata garde son réglage ; rien d’inventé', () => {
    expect(toOpenAIRequest({ model: 'qwen4:35b-a3b', think: false, options: { temperature: 0.7, top_p: 0.8, presence_penalty: 1.5, num_ctx: 131_072 } })).toEqual({
      model: 'qwen4:35b-a3b',
      messages: [],
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.7,
      top_p: 0.8,
      presence_penalty: 1.5,
      chat_template_kwargs: { enable_thinking: false },
    });
    const bare = toOpenAIRequest({ model: 'q', format: 'json', options: { num_predict: 800 } });
    expect(bare).toMatchObject({ max_tokens: 800, response_format: { type: 'json_object' } });
    expect(bare).not.toHaveProperty('temperature');
    expect(bare).not.toHaveProperty('chat_template_kwargs');
  });

  it('un autre modèle, ou Strata pas en service : le chemin d’avant, à l’identique', async () => {
    const off = world(() => sse(), null);
    expect((await coder(off.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).text).toBe('par Ollama');
    const other = world(() => sse());
    expect((await coder(other.fetch, 'ornith:9b').complete({ system: 's', prompt: 'p', maxTokens: 50 })).text).toBe('par Ollama');
    expect([off.seen.strata, other.seen.strata, off.seen.relays, other.seen.relays]).toEqual([[], [], [], []]);
  });

  it('Strata en panne : Ollama prend le relais seulement une fois la carte rendue, et c’est dit', async () => {
    const dead = world(() => {
      throw new TypeError('fetch failed');
    });
    expect((await coder(dead.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).text).toBe('par Ollama');
    expect(dead.seen.relays).toEqual(['Strata ne répond pas']);
    const broken = world(() => new Response('boum', { status: 500 }));
    expect((await coder(broken.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).text).toBe('par Ollama');
    expect(broken.seen.relays).toEqual(['Strata a répondu par une erreur (500)']);
  });

  it('Strata en erreur qui garde la carte : rien n’est chargé dans Ollama, la demande échoue en le disant', async () => {
    const stuck = world(() => new Response('boum', { status: 500 }), STRATA, false);
    const call = stuck.fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE, messages: [] }) });
    await expect(call).rejects.toThrow('je ne charge pas Qwen 4 une seconde fois');
    expect(stuck.seen.ollama).toEqual([]);
  });

  it('une demande que Strata refuse (4xx) se dit : elle ne part pas à Ollama, qui la couperait en silence', async () => {
    for (const refusal of ['the request exceeds the available context size', 'bad request']) {
      const { seen, fetch } = world(() => new Response(JSON.stringify({ error: { message: refusal } }), { status: 400 }));
      await expect(fetch('http://x/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE }) })).rejects.toBeInstanceOf(ProviderError);
      expect([seen.ollama, seen.relays]).toEqual([[], []]);
    }
    expect(tooLongReply('the request exceeds the available context size')).toContain('trop long');
  });

  it('une réponse coupée en route, ou une erreur dans le flux, ne passe jamais pour une réponse entière', async () => {
    const cut = world(() => new Response(`data: ${JSON.stringify(delta({ content: 'début' }))}\n\n`));
    await expect(coder(cut.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).rejects.toThrow('arrêté avant la fin de sa réponse');
    const whole = await cut.fetch('http://x/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE, stream: false }) });
    expect(whole.status).toBe(502);
    const error = world(() => sse({ error: { message: 'request exceeds the context window: prompt (9 tokens) in the context (8)' } }));
    await expect(coder(error.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).rejects.toThrow('trop long');
  });

  it('Strata charge le modèle : on attend, Ollama ne charge pas Qwen 4 en double', async () => {
    let asked = 0;
    const { seen, fetch } = world(() => ((asked += 1) < 3 ? new Response('starting', { status: 503 }) : sse(delta({ content: 'prêt' }, 'stop'))));
    expect((await coder(fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 })).text).toBe('prêt');
    expect([seen.ollama, seen.relays]).toEqual([[], []]);
  });

  it('un texte trop long se dit : jamais coupé, jamais renvoyé à Ollama en silence', async () => {
    const refusal = 'request exceeds the context window: prompt (70123 tokens) leaves no room to answer in the context (65536); requests are never truncated';
    const { seen, fetch } = world(() => new Response(JSON.stringify({ error: { message: refusal } }), { status: 400 }));
    const call = fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE, messages: [] }) });
    await expect(call).rejects.toBeInstanceOf(ProviderError);
    await expect(call).rejects.toThrow('Ce texte est trop long pour Qwen 4 (70123 jetons, il en lit 65536 au plus) : je n’ai rien coupé');
    expect([seen.ollama, seen.relays]).toEqual([[], []]);
    expect(tooLongReply('boum')).toBeNull();
  });

  it('une annulation arrête Strata et ne passe pas par Ollama', async () => {
    const stop = new AbortController();
    const { seen, fetch } = world(() => {
      stop.abort();
      throw new DOMException('aborted', 'AbortError');
    });
    await expect(fetch('http://x/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE }), signal: stop.signal })).rejects.toThrow();
    expect(seen.ollama).toEqual([]);
  });

  it('charger d’avance passe par Strata ; rendre la carte d’Ollama reste une demande à Ollama ; une réponse entière pour `stream: false`', async () => {
    const { seen, fetch } = world((url) => (url.endsWith('completions') ? sse(delta({ reasoning_content: 'hm' }), delta({ content: '{"a":' }), delta({ content: '1}' }, 'stop')) : new Response('{}')));
    const post = (path: string, body: object) => fetch(`http://127.0.0.1:11434/api/${path}`, { method: 'POST', body: JSON.stringify(body) });
    await post('generate', { model: CODE, keep_alive: 0 });
    expect([seen.strata.length, seen.ollama.length]).toEqual([0, 1]);
    await post('generate', { model: CODE, keep_alive: '30m' });
    expect(seen.strata.map((one) => one.url)).toEqual([`${STRATA}/load`]);
    const reply = (await (await post('chat', { model: CODE, stream: false, format: 'json', messages: [] })).json()) as { message: object; done: boolean };
    expect(reply).toMatchObject({ message: { content: '{"a":1}', thinking: 'hm' }, done: true });
    expect(seen.ollama.length).toBe(1);
    expect(toOpenAIRequest({ model: 'q', format: { type: 'object' } })).toMatchObject({ response_format: { type: 'json_schema', json_schema: { schema: { type: 'object' } } } });
  });

  it('Strata tué pendant une réponse : une phrase en français, jamais « aborted » ; `/load` porte l’en-tête qu’il exige', async () => {
    const dying = (): Response => {
      let sent = false;
      return new Response(
        new ReadableStream<Uint8Array>({
          pull(controller) {
            if (sent) return controller.error(new Error('aborted'));
            sent = true;
            controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(delta({ content: 'début' }))}\n\n`));
          },
        }),
      );
    };
    const killed = world(dying);
    const failure = await coder(killed.fetch).complete({ system: 's', prompt: 'p', maxTokens: 50 }).then(() => null, (error: Error) => error.message);
    expect(failure).toContain('Strata s’est arrêté avant la fin de sa réponse');
    expect(failure).not.toContain('aborted');
    const headers: Array<string | null> = [];
    const loading = strataFetch(fetch, { enter: async () => ({ base: STRATA }), failed: async () => true, send: (async (_url: unknown, init?: RequestInit) => (headers.push(new Headers(init?.headers).get('content-type')), new Response('{}'))) as typeof fetch });
    await loading('http://x/api/generate', { method: 'POST', body: JSON.stringify({ model: CODE, keep_alive: '30m' }) });
    expect(headers).toEqual(['application/json']);
  });

  it('Strata seulement sur ce PC', async () => {
    expect([strataLocalUrl('http://127.0.0.1:8099/'), strataLocalUrl('http://192.168.1.20:8099'), strataLocalUrl('https://exemple.test'), strataLocalUrl('pas une adresse')]).toEqual([STRATA, null, null, null]);
    const { fetch } = world(() => sse(), 'http://192.168.1.20:8099');
    await expect(fetch('http://x/api/chat', { method: 'POST', body: JSON.stringify({ model: CODE }) })).rejects.toThrow('Adresse de Strata refusée');
  });
});
