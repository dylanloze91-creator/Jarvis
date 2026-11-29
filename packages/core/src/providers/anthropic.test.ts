import { afterEach, describe, expect, it } from 'vitest';
import { CLAUDE_MODELS } from '../developer/renfort/renfort.js';
import type { ChatMessage } from '../types.js';
import {
  ANTHROPIC_MIN_MAX_TOKENS,
  AnthropicProvider,
  anthropicDescriptor,
  clearAnthropicToolRoundCache,
} from './anthropic.js';
import type { ChatStreamEvent } from './types.js';

/** Un flux SSE d'Anthropic, écrit à la main. */
function sse(events: Record<string, unknown>[]): string {
  return events.map((e) => `event: ${String(e.type)}\ndata: ${JSON.stringify(e)}\n\n`).join('');
}

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

function fakeFetch(replies: string[], sent: Sent[], status = 200): typeof fetch {
  let i = 0;
  return (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({
      url: String(url),
      headers: init?.headers as Record<string, string>,
      body: JSON.parse(String(init?.body)) as Record<string, unknown>,
    });
    const text = replies[Math.min(i++, replies.length - 1)]!;
    return new Response(text, { status, headers: { 'content-type': status === 200 ? 'text/event-stream' : 'application/json' } });
  }) as typeof fetch;
}

async function collect(stream: AsyncIterable<ChatStreamEvent>): Promise<ChatStreamEvent[]> {
  const out: ChatStreamEvent[] = [];
  for await (const e of stream) out.push(e);
  return out;
}

const user = (content: string, id = 'u1'): ChatMessage => ({ id, role: 'user', content });

const TEXT_REPLY = sse([
  { type: 'message_start', message: { id: 'm1', model: 'claude-sonnet-5-5' } },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig-0' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Bonjour.' } },
  { type: 'content_block_stop', index: 1 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
  { type: 'message_stop' },
]);

const TOOL_REPLY = sse([
  { type: 'message_start', message: { id: 'm2' } },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Je regarde l’heure.' } },
  { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'sig-1' } },
  { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Je vérifie.' } },
  { type: 'content_block_stop', index: 1 },
  { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'toolu_1', name: 'get_current_time' } },
  { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '{"fuseau":' } },
  { type: 'content_block_delta', index: 2, delta: { type: 'input_json_delta', partial_json: '"Europe/Paris"}' } },
  { type: 'content_block_stop', index: 2 },
  { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
  { type: 'message_stop' },
]);

afterEach(() => clearAnthropicToolRoundCache());

describe('fournisseur Anthropic du chat', () => {
  it('propose les modèles de la table du renfort, Sonnet 5.5 par défaut', () => {
    expect(anthropicDescriptor.suggestedModels).toEqual(CLAUDE_MODELS.map((m) => m.id));
    expect(anthropicDescriptor.defaultModel).toBe('claude-sonnet-5-5');
    expect(anthropicDescriptor.suggestedModels.some((m) => /-4-/.test(m))).toBe(false);
    expect(new AnthropicProvider({ provider: 'anthropic', model: '', apiKey: 'k' }).model).toBe('claude-sonnet-5-5');
  });

  it("n'envoie ni température, ni top_p, ni thinking, et garde la clé dans l'en-tête", async () => {
    const sent: Sent[] = [];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-opus-5-5', apiKey: 'cle-test', fetch: fakeFetch([TEXT_REPLY], sent) });
    const events = await collect(p.streamChat({ messages: [user('Salut')], system: 'Tu es Jarvis.', temperature: 0.7 }));
    expect(events).toEqual([{ type: 'text', delta: 'Bonjour.' }, { type: 'done', finishReason: 'stop' }]);
    const { url, headers, body } = sent[0]!;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(headers['x-api-key']).toBe('cle-test');
    expect(JSON.stringify(body)).not.toContain('cle-test');
    for (const key of ['temperature', 'top_p', 'top_k', 'thinking', 'tool_choice']) expect(body).not.toHaveProperty(key);
    expect(body).toMatchObject({ model: 'claude-opus-5-5', system: 'Tu es Jarvis.', stream: true, max_tokens: 16_000 });
    expect(body).not.toHaveProperty('output_config');
  });

  it('garde un plancher de jetons et un effort bas pour un tri d’un mot', async () => {
    const sent: Sent[] = [];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'k', fetch: fakeFetch([TEXT_REPLY], sent) });
    await collect(p.streamChat({ messages: [user('oui ou non ?')], maxTokens: 4 }));
    expect(sent[0]!.body.max_tokens).toBe(ANTHROPIC_MIN_MAX_TOKENS);
    expect(sent[0]!.body.output_config).toEqual({ effort: 'low' });

    // Un modèle hors de la table (choisi à la main) ne reçoit pas `effort` : certains le refusent.
    const sent2: Sent[] = [];
    const old = new AnthropicProvider({ provider: 'anthropic', model: 'claude-haiku-4-5', apiKey: 'k', fetch: fakeFetch([TEXT_REPLY], sent2) });
    await collect(old.streamChat({ messages: [user('oui ou non ?')], maxTokens: 12 }));
    expect(sent2[0]!.body).not.toHaveProperty('output_config');
    expect(sent2[0]!.body).not.toHaveProperty('temperature');
  });

  it("renvoie la réflexion telle quelle pendant l'échange d'outils", async () => {
    const sent: Sent[] = [];
    const fetchImpl = fakeFetch([TOOL_REPLY, TEXT_REPLY], sent);
    const tools = [{ name: 'get_current_time', description: 'Heure', parameters: { type: 'object', properties: {} } }];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', fetch: fetchImpl });
    const first = await collect(p.streamChat({ messages: [user('Quelle heure ?')], tools }));
    expect(first).toEqual([
      { type: 'text', delta: 'Je vérifie.' },
      { type: 'tool_call', call: { id: 'toolu_1', name: 'get_current_time', arguments: { fuseau: 'Europe/Paris' } } },
      { type: 'done', finishReason: 'tool_calls' },
    ]);
    expect(sent[0]!.body.tools).toEqual([{ name: 'get_current_time', description: 'Heure', input_schema: { type: 'object', properties: {} } }]);

    // Le tour suivant : un autre objet fournisseur (comme quand la session le recrée).
    const again = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', fetch: fetchImpl });
    const history: ChatMessage[] = [
      user('Quelle heure ?'),
      { id: 'a1', role: 'assistant', content: 'Je vérifie.', toolCalls: [{ id: 'toolu_1', name: 'get_current_time', arguments: { fuseau: 'Europe/Paris' } }] },
      { id: 't1', role: 'tool', content: '14 h 02', toolCallId: 'toolu_1', toolName: 'get_current_time' },
    ];
    await collect(again.streamChat({ messages: history, tools }));
    expect(sent[1]!.body.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Quelle heure ?' }] },
      {
        role: 'assistant',
        content: [
          { type: 'thinking', thinking: 'Je regarde l’heure.', signature: 'sig-1' },
          { type: 'text', text: 'Je vérifie.' },
          { type: 'tool_use', id: 'toolu_1', name: 'get_current_time', input: { fuseau: 'Europe/Paris' } },
        ],
      },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '14 h 02' }] },
    ]);
  });

  it("sans réflexion gardée (après un redémarrage), l'appel est reconstruit comme avant", async () => {
    const sent: Sent[] = [];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', fetch: fakeFetch([TEXT_REPLY], sent) });
    await collect(
      p.streamChat({
        messages: [
          user('Quelle heure ?'),
          { id: 'a1', role: 'assistant', content: '', toolCalls: [{ id: 'toolu_9', name: 'get_current_time', arguments: {} }] },
          { id: 't1', role: 'tool', content: '14 h', toolCallId: 'toolu_9' },
        ],
      }),
    );
    expect((sent[0]!.body.messages as unknown[])[1]).toEqual({
      role: 'assistant',
      content: [{ type: 'tool_use', id: 'toolu_9', name: 'get_current_time', input: {} }],
    });
  });

  it('ne finit jamais par un message assistant (pas de réponse amorcée)', async () => {
    const sent: Sent[] = [];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', fetch: fakeFetch([TEXT_REPLY], sent) });
    await collect(
      p.streamChat({
        messages: [user('Salut'), { id: 'a1', role: 'assistant', content: 'Bonjour' }, { id: 's', role: 'system', content: 'x' }],
      }),
    );
    expect(sent[0]!.body.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'Salut' }] }]);
  });

  it('dit un refus de Claude, sans exécuter d’outil', async () => {
    const refusal = sse([
      { type: 'message_start', message: { id: 'm3' } },
      { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_2', name: 'run_command' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'message_delta', delta: { stop_reason: 'refusal' } },
      { type: 'message_stop' },
    ]);
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', fetch: fakeFetch([refusal], []) });
    const events = await collect(p.streamChat({ messages: [user('…')] }));
    expect(events).toEqual([{ type: 'error', message: 'Claude a refusé de répondre à cette demande.' }]);
  });

  it("rend le message d'erreur d'Anthropic sur un 400", async () => {
    const p = new AnthropicProvider({
      provider: 'anthropic',
      model: 'claude-sonnet-5-5',
      apiKey: 'k',
      fetch: fakeFetch([JSON.stringify({ error: { message: 'temperature: not supported' } })], [], 400),
    });
    await expect(collect(p.streamChat({ messages: [user('x')] }))).rejects.toMatchObject({ message: 'temperature: not supported', status: 400 });
  });

  it('sans clé : erreur, aucun appel', async () => {
    const sent: Sent[] = [];
    const p = new AnthropicProvider({ provider: 'anthropic', model: 'claude-sonnet-5-5', fetch: fakeFetch([TEXT_REPLY], sent) });
    const events = await collect(p.streamChat({ messages: [user('x')] }));
    expect(events[0]?.type).toBe('error');
    expect(sent).toHaveLength(0);
  });
});
