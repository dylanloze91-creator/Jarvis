import type { ChatMessage } from '../types.js';
import { CLAUDE_MODELS, claudeModel } from '../developer/renfort/renfort.js';
import { parseSSE, safeJsonParse } from './sse.js';
import {
  ProviderError,
  type ChatRequest,
  type ChatStreamEvent,
  type FinishReason,
  type LLMProvider,
  type ProviderConfig,
  type ProviderDescriptor,
} from './types.js';

export const anthropicDescriptor: ProviderDescriptor = {
  id: 'anthropic',
  label: 'Anthropic Claude',
  requiresApiKey: true,
  // Table du renfort (`developer/renfort/renfort.ts`, relevée chez Anthropic le 27 novembre 2026) :
  // une seule liste des modèles de Claude dans Jarvis. Sonnet reste le défaut du chat, comme avant.
  defaultModel: 'claude-sonnet-5-5',
  suggestedModels: CLAUDE_MODELS.map((m) => m.id),
  defaultBaseUrl: 'https://api.anthropic.com/v1',
};

/**
 * Les modèles de 2026 réfléchissent toujours (réflexion adaptative, impossible à couper) : la
 * réflexion compte dans `max_tokens`. Un tour du chat qui demande 4 ou 12 jetons (vérification du
 * destinataire, tri) serait coupé avant le premier mot : on garde au moins ce plancher.
 */
export const ANTHROPIC_MIN_MAX_TOKENS = 1024;
/** Défaut quand le tour ne fixe rien (flux : pas de délai HTTP à craindre). */
export const ANTHROPIC_DEFAULT_MAX_TOKENS = 16_000;
/** En dessous, la demande est un tri d'un mot : effort `low` (modèles de la table seulement). */
const SMALL_REQUEST_TOKENS = 64;

interface AnthropicEvent {
  type: string;
  index?: number;
  content_block?: { type: string; id?: string; name?: string; text?: string; thinking?: string; signature?: string; data?: string };
  delta?: {
    type?: string;
    text?: string;
    partial_json?: string;
    thinking?: string;
    signature?: string;
    stop_reason?: string;
  };
  error?: { message?: string };
}

/** Un bloc de la réponse, gardé tel quel pour le renvoyer pendant un échange d'outils. */
type AssistantBlock =
  | { type: 'thinking'; thinking: string; signature: string }
  | { type: 'redacted_thinking'; data: string }
  | { type: 'text'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: Record<string, unknown> };

/**
 * Pendant un échange d'outils, Anthropic veut retrouver les blocs de réflexion de la réponse
 * **inchangés** devant les `tool_use` (sinon le tour est refusé ou perd son raisonnement). Le
 * message `assistant` de Jarvis ne garde que le texte et les appels : on garde donc ici, en mémoire
 * seulement, le contenu exact de chaque réponse qui a appelé un outil, retrouvé par l'identifiant
 * de l'appel. Rien n'est écrit sur le disque ; borné.
 */
const TOOL_ROUND_CACHE_MAX = 200;
const toolRoundCache = new Map<string, AssistantBlock[]>();

function rememberToolRound(blocks: AssistantBlock[]): void {
  if (!blocks.some((b) => b.type === 'thinking' || b.type === 'redacted_thinking')) return;
  for (const b of blocks) {
    if (b.type !== 'tool_use' || !b.id) continue;
    toolRoundCache.delete(b.id);
    toolRoundCache.set(b.id, blocks);
  }
  while (toolRoundCache.size > TOOL_ROUND_CACHE_MAX) {
    const oldest = toolRoundCache.keys().next().value;
    if (oldest === undefined) break;
    toolRoundCache.delete(oldest);
  }
}

/** Contenu d'origine d'un message `assistant` à appels d'outils, s'il correspond exactement. */
function recalledToolRound(message: ChatMessage): AssistantBlock[] | undefined {
  const calls = message.toolCalls ?? [];
  if (!calls.length) return undefined;
  const blocks = toolRoundCache.get(calls[0]!.id);
  if (!blocks) return undefined;
  const ids = blocks.filter((b) => b.type === 'tool_use').map((b) => (b as { id: string }).id);
  if (ids.length !== calls.length || calls.some((c, i) => c.id !== ids[i])) return undefined;
  return blocks;
}

/** Pour les essais seulement. */
export function clearAnthropicToolRoundCache(): void {
  toolRoundCache.clear();
}

export class AnthropicProvider implements LLMProvider {
  readonly id = anthropicDescriptor.id;
  readonly label = anthropicDescriptor.label;
  readonly requiresApiKey = true;
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(config: ProviderConfig) {
    this.model = config.model || anthropicDescriptor.defaultModel;
    this.apiKey = config.apiKey ?? '';
    this.baseUrl = (config.baseUrl || anthropicDescriptor.defaultBaseUrl!).replace(/\/+$/, '');
    this.fetchImpl = config.fetch ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  }

  async *streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent> {
    if (!this.apiKey) {
      yield { type: 'error', message: 'Clé API manquante pour le provider Anthropic.' };
      return;
    }

    // Ni `temperature`, ni `top_p`, ni `top_k`, ni `thinking`, ni réponse amorcée : les modèles de
    // 2026 les refusent (400), et la version `2026-10-21` de l'API les refuse sur tous les modèles.
    // `request.temperature` est donc ignorée ici (elle sert encore à Ollama et à OpenAI).
    const asked = request.maxTokens ?? ANTHROPIC_DEFAULT_MAX_TOKENS;
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: Math.max(asked, ANTHROPIC_MIN_MAX_TOKENS),
      stream: true,
      messages: toAnthropicMessages(request.messages),
    };
    if (asked <= SMALL_REQUEST_TOKENS && claudeModel(this.model)?.id === this.model) {
      body.output_config = { effort: 'low' };
    }
    if (request.system) body.system = request.system;
    if (request.tools?.length) {
      body.tools = request.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        input_schema: tool.parameters,
      }));
    }

    const response = await this.fetchImpl(`${this.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: request.signal,
    });

    if (!response.ok || !response.body) {
      throw new ProviderError(await readError(response), response.status);
    }

    const blocks = new Map<number, { id: string; name: string; json: string }>();
    /** Tous les blocs de la réponse, dans l'ordre, pour l'échange d'outils suivant. */
    const content = new Map<number, AssistantBlock>();
    let finishReason: FinishReason = 'stop';
    let refused = false;

    for await (const { data } of parseSSE(response.body)) {
      const event = safeJsonParse<AnthropicEvent>(data);
      if (!event) continue;

      switch (event.type) {
        case 'content_block_start': {
          const cb = event.content_block;
          if (!cb || event.index === undefined) break;
          if (cb.type === 'tool_use') {
            blocks.set(event.index, { id: cb.id ?? '', name: cb.name ?? '', json: '' });
          } else if (cb.type === 'thinking') {
            content.set(event.index, { type: 'thinking', thinking: cb.thinking ?? '', signature: cb.signature ?? '' });
          } else if (cb.type === 'redacted_thinking') {
            content.set(event.index, { type: 'redacted_thinking', data: cb.data ?? '' });
          } else if (cb.type === 'text') {
            content.set(event.index, { type: 'text', text: cb.text ?? '' });
          }
          break;
        }
        case 'content_block_delta': {
          const slotContent = event.index !== undefined ? content.get(event.index) : undefined;
          if (event.delta?.type === 'text_delta' && event.delta.text) {
            if (slotContent?.type === 'text') slotContent.text += event.delta.text;
            yield { type: 'text', delta: event.delta.text };
          } else if (event.delta?.type === 'input_json_delta' && event.index !== undefined) {
            const slot = blocks.get(event.index);
            if (slot) slot.json += event.delta.partial_json ?? '';
          } else if (event.delta?.type === 'thinking_delta' && slotContent?.type === 'thinking') {
            slotContent.thinking += event.delta.thinking ?? '';
          } else if (event.delta?.type === 'signature_delta' && slotContent?.type === 'thinking') {
            slotContent.signature += event.delta.signature ?? '';
          }
          break;
        }
        case 'message_delta': {
          if (event.delta?.stop_reason === 'tool_use') finishReason = 'tool_calls';
          else if (event.delta?.stop_reason === 'max_tokens') finishReason = 'length';
          else if (event.delta?.stop_reason === 'refusal') refused = true;
          break;
        }
        case 'error': {
          yield { type: 'error', message: event.error?.message ?? 'Erreur Anthropic inconnue.' };
          return;
        }
      }
    }

    if (refused) {
      // Un refus des filtres de sécurité arrive en HTTP 200 : jamais d'appel d'outil après lui.
      yield { type: 'error', message: 'Claude a refusé de répondre à cette demande.' };
      return;
    }

    const calls: { index: number; id: string; name: string; input: Record<string, unknown> }[] = [];
    for (const [index, slot] of blocks) {
      if (!slot.name) continue;
      calls.push({
        index,
        id: slot.id || `call-${slot.name}`,
        name: slot.name,
        input: safeJsonParse<Record<string, unknown>>(slot.json || '{}') ?? {},
      });
    }
    if (calls.length) {
      for (const c of calls) content.set(c.index, { type: 'tool_use', id: c.id, name: c.name, input: c.input });
      rememberToolRound([...content.entries()].sort((a, b) => a[0] - b[0]).map(([, b]) => b));
    }
    for (const c of calls) {
      finishReason = 'tool_calls';
      yield { type: 'tool_call', call: { id: c.id, name: c.name, arguments: c.input } };
    }

    yield { type: 'done', finishReason };
  }
}

/**
 * Anthropic attend des blocs typés plutôt que des messages `tool` séparés :
 * les résultats d'outils consécutifs sont regroupés dans un message `user`.
 */
function toAnthropicMessages(messages: ChatMessage[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];

  for (const message of messages) {
    if (message.role === 'system') continue;

    if (message.role === 'tool') {
      const block = {
        type: 'tool_result',
        tool_use_id: message.toolCallId,
        content: message.content,
      };
      const last = out.at(-1);
      if (last && last.role === 'user' && Array.isArray(last.content)) {
        (last.content as unknown[]).push(block);
      } else {
        out.push({ role: 'user', content: [block] });
      }
      continue;
    }

    if (message.role === 'assistant' && message.toolCalls?.length) {
      const recalled = recalledToolRound(message);
      if (recalled) {
        out.push({ role: 'assistant', content: recalled });
        continue;
      }
      const content: unknown[] = [];
      if (message.content) content.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls) {
        content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments });
      }
      out.push({ role: 'assistant', content });
      continue;
    }

    if (message.content.trim().length === 0) continue;
    out.push({ role: message.role, content: [{ type: 'text', text: message.content }] });
  }

  // Une conversation qui finirait par un message `assistant` serait une « réponse amorcée » : refusée
  // (400) par les modèles de 2026. Le texte déjà dit ne sert à rien au tour suivant.
  while (out.length && out.at(-1)!.role === 'assistant' && !hasToolUse(out.at(-1)!)) out.pop();

  return out;
}

function hasToolUse(message: Record<string, unknown>): boolean {
  return Array.isArray(message.content) && (message.content as { type?: string }[]).some((b) => b.type === 'tool_use');
}

async function readError(response: Response): Promise<string> {
  const raw = await response.text().catch(() => '');
  const parsed = safeJsonParse<{ error?: { message?: string } }>(raw);
  return parsed?.error?.message ?? raw.slice(0, 300) ?? `HTTP ${response.status}`;
}
