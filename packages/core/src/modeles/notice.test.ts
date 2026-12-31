import { afterEach, describe, expect, it, vi } from 'vitest';
import { orchestraProviderConfig } from '../agent/orchestra.js';
import { createCodeAIProvider } from '../developer/codeProvider.js';
import { limitFor, STEP_LIMITS } from '../developer/engine/limits.js';
import { fitLoopMessages } from '../developer/loopContext.js';
import { createMessage } from '../types.js';
import { codeNumCtx } from '../vitesse/contexteTete.js';
import { ficheDe } from './fiches.js';
import { modelManual, THINK_TOKENS } from './notice.js';
import { OllamaProvider } from '../providers/ollama.js';
import { createDefaultRegistry } from '../providers/registry.js';
import type { ThoughtTrace } from '../providers/types.js';

type Sent = { think?: unknown; options: Record<string, unknown>; messages: { role: string; content: string; thinking?: string }[] };
const CODE = 'qwen4-code:latest';

/** Un faux Ollama : une réponse par demande, dans l'ordre. Garde ce qui est parti. */
function ollama(...replies: object[][]): { sent: Sent[]; stopped: () => number; fetch: typeof fetch } {
  const sent: Sent[] = [];
  let stopped = 0;
  const send = (async (_url: unknown, init: RequestInit) => {
    const lines = replies[sent.length] ?? [{ message: { content: 'ok' }, done: true, done_reason: 'stop' }];
    sent.push(JSON.parse(String(init.body)) as Sent);
    init.signal?.addEventListener('abort', () => (stopped += 1));
    return new Response(lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  }) as typeof fetch;
  return { sent, stopped: () => stopped, fetch: send };
}
const coder = (server: ReturnType<typeof ollama>, onThought?: (trace: ThoughtTrace) => void) =>
  createCodeAIProvider(createDefaultRegistry(), { model: CODE, fetch: server.fetch, options: { numCtx: 131_072, ...modelManual(CODE, 'code', 131_072), ...(onThought ? { onThought } : {}) } });
const tools = {
  schemas: () => [{ name: 'lire', description: 'lire', parameters: {} }],
  execute: async (call: { id: string; name: string }) => ({ callId: call.id, name: call.name, status: 'ok' as const, content: 'contenu', arguments: {}, decision: 'auto' as const, durationMs: 0 }),
};
const lire = { function: { name: 'lire', arguments: { path: 'a.ts' } } };

afterEach(() => vi.unstubAllGlobals());

describe('chaque modèle avec sa notice (tâche 03v)', () => {
  it('reconnaît Qwen 4 sous toutes ses étiquettes, et rien d’autre', () => {
    for (const name of ['qwen4:35b-a3b', CODE, 'hf.co/unsloth/Qwen4-35B-A3B-GGUF:Q4_K_M', ' Qwen4']) expect([name, ficheDe(name)?.nom === 'Qwen 4']).toEqual([name, true]);
    for (const name of ['qwen2.5:7b', 'qwen3.5:4b', 'qwen3.6:35b-a3b-coding', 'qwen3:4b', 'qwen4.5:9b', 'qwen40', 'ornith:9b']) expect([name, ficheDe(name)?.nom === 'Qwen 4']).toEqual([name, false]);
  });

  it('coder : réflexion « high » et les chiffres de la notice partent vraiment', async () => {
    const server = ollama([{ message: { thinking: 'je pense', content: '' } }, { message: { content: '{"a":1}' }, done: true, done_reason: 'stop' }]);
    const traces: ThoughtTrace[] = [];
    const { text } = await coder(server, (trace) => traces.push(trace)).complete({ system: 's', prompt: 'p', maxTokens: 900 });
    expect(server.sent[0]!.think).toBe('high');
    expect(server.sent[0]!.options).toEqual({ temperature: 1, top_p: 0.95, top_k: 20, min_p: 0, presence_penalty: 0, num_ctx: 131_072, num_predict: 900 + THINK_TOKENS });
    // La réflexion ne sort jamais dans la réponse ; elle est dans la trace, avec ce qui est parti.
    expect(text).toBe('{"a":1}');
    expect(traces).toMatchObject([{ model: CODE, think: 'high', thinking: 'je pense', cut: false, options: { temperature: 1 } }]);
  });

  it('parler : réflexion coupée, les autres chiffres ; un tri d’un mot garde sa température', async () => {
    const server = ollama();
    const provider = new OllamaProvider({ ...orchestraProviderConfig({}, 'qwen4:35b-a3b', 'carte', true), fetch: server.fetch });
    for (const temperature of [0.4, 0]) for await (const _ of provider.streamChat({ messages: [createMessage('user', 'salut')], temperature })) void _;
    expect(server.sent.map((one) => one.think)).toEqual([false, false]);
    expect(server.sent[0]!.options).toMatchObject({ temperature: 0.7, top_p: 0.8, top_k: 20, min_p: 0, presence_penalty: 1.5 });
    expect(server.sent[1]!.options).toEqual({ temperature: 0, num_ctx: 8_192 });
  });

  it('un autre modèle garde exactement ses réglages d’avant', async () => {
    for (const model of ['ornith:9b', 'qwen3.6:35b-a3b-coding', 'qwen2.5-coder:7b']) {
      const server = ollama();
      await createCodeAIProvider(createDefaultRegistry(), { model, fetch: server.fetch, options: { numCtx: 16_384, ...modelManual(model, 'code', 16_384) } }).complete({ system: 's', prompt: 'p', maxTokens: 900 });
      expect([server.sent[0]!.think, server.sent[0]!.options]).toEqual([false, { temperature: 0, num_ctx: 16_384, num_predict: 900 }]);
    }
    expect(orchestraProviderConfig({}, 'qwen3.5:4b', 'carte', true).ollama).toEqual({ keepAlive: '30m', think: false, recoverToolCalls: true });
  });

  it('sa réflexion lui revient au tour suivant de la même boucle', async () => {
    const server = ollama([{ message: { thinking: 'il faut lire a.ts', content: '' } }, { message: { content: '', tool_calls: [lire] }, done: true }]);
    const loop = await coder(server).runTools({ tools, system: 's', prompt: 'p', maxTokens: 900 });
    expect(loop.finalText).toBe('ok');
    expect(server.sent[1]!.messages.find((message) => message.role === 'assistant')).toMatchObject({ thinking: 'il faut lire a.ts', content: '' });
  });

  it('une réflexion sans fin s’arrête, chez Ollama aussi, et la demande repart sans réflexion', async () => {
    const sansFin = [...Array.from({ length: 50 }, () => ({ message: { thinking: 'encore et encore '.repeat(200) } })), { message: { content: 'jamais lu' }, done: true }];
    const plafond = [{ message: { thinking: 'je pense' } }, { message: { content: '' }, done: true, done_reason: 'length' }];
    for (const [reply, arrets] of [[sansFin, 1], [plafond, 1]] as const) {
      const server = ollama([...reply]);
      const traces: ThoughtTrace[] = [];
      const loop = await coder(server, (trace) => traces.push(trace)).runTools({ tools, system: 's', prompt: 'p', maxTokens: 900 });
      expect([loop.finalText, loop.stoppedBy]).toEqual(['ok', 'answer']);
      expect(server.sent.map((one) => one.think)).toEqual(['high', false]);
      expect(server.sent[1]!.options).toMatchObject({ temperature: 0.7, presence_penalty: 0, num_predict: 900 });
      expect(server.stopped()).toBe(arrets);
      expect(traces.map((trace) => trace.cut)).toEqual([true, false]);
    }
  });

  it('une réponse coupée par la réflexion repart ; une réponse longue coupée à sa place reste', async () => {
    const coupee = (content: string) => ollama([{ message: { thinking: 'je pense' } }, { message: { content }, done: true, done_reason: 'length', eval_count: 17_000 }]);
    const mangee = coupee('{"plan":');
    const reponse = await coder(mangee).complete({ system: 's', prompt: 'p', maxTokens: 900 });
    expect([reponse.text, mangee.sent.length, reponse.usage?.outputTokens]).toEqual(['ok', 2, 17_000]);
    const longue = coupee('un mot '.repeat(600));
    await coder(longue).complete({ system: 's', prompt: 'p', maxTokens: 900 });
    expect(longue.sent).toHaveLength(1);
  });

  it('plus de temps pour qui réfléchit ; le grand contexte seulement si le PC le permet', () => {
    expect(limitFor(STEP_LIMITS.plan, { thinks: true })).toEqual({ maxTokens: 900, timeoutMs: STEP_LIMITS.plan.timeoutMs * 4 });
    expect(limitFor(STEP_LIMITS.plan, {})).toBe(STEP_LIMITS.plan);
    const go = 1024 ** 3;
    expect([codeNumCtx(CODE, 64 * go), codeNumCtx(CODE, 32 * go), codeNumCtx('ornith:9b', 64 * go)]).toEqual([131_072, 16_384, 16_384]);
    expect(modelManual(CODE, 'code', 16_384).thinkTokens).toBe(4_096);
  });

  it('à l’étroit, la réflexion des vieux tours part avant ce qu’il a lu', () => {
    const messages = [
      createMessage('user', 'demande'),
      createMessage('assistant', '', { thinking: 'vieille idée '.repeat(400), toolCalls: [{ id: '1', name: 'lire', arguments: {} }] }),
      createMessage('tool', 'contenu lu '.repeat(100)),
      createMessage('assistant', '', { thinking: 'dernière idée', toolCalls: [{ id: '2', name: 'lire', arguments: {} }] }),
      createMessage('tool', 'fin'),
    ];
    const { messages: kept, trimmed } = fitLoopMessages(messages, { system: 's', tools: [], limit: 2_000, reserve: 500 });
    expect(kept.map((message) => message.thinking ?? '')).toEqual(['', '', '', 'dernière idée', '']);
    expect(kept[2]!.content).toContain('contenu lu');
    expect(trimmed.size).toBe(0);
  });
});
