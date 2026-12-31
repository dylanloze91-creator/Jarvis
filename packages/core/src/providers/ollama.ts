import { MODELE_DISCUSSION, MODELE_DISCUSSION_CONSEILLE, MODELE_DISCUSSION_FORT, MODELE_DISCUSSION_LEGER } from '../modeles/fiches.js';
import { estimateTokens } from '../history/budget.js';
import type { ChatMessage, ToolCall } from '../types.js';
import { parseNDJSON } from './ndjson.js';
import { safeJsonParse } from './sse.js';
import { parseLooseJson, recoverToolCallsFromText } from './toolCallRecovery.js';
import type { ToolSchema } from './types.js';
import {
  ProviderError,
  ThinkingOverflowError,
  type ChatRequest,
  type ChatStreamEvent,
  type FinishReason,
  type ChatUsage,
  type LLMProvider,
  type OllamaCodeOptions,
  type OllamaSampling,
  type ProviderConfig,
  type ProviderDescriptor,
} from './types.js';

/** Modèle par défaut : voir `packages/core/src/modeles/ollamaModels.ts` pour la justification. */
export const OLLAMA_DEFAULT_MODEL = MODELE_DISCUSSION;
/** Recommandé dans la doc. Pas le défaut : l'appel d'outils sur 6 Go n'est pas vérifié. */
export const OLLAMA_RECOMMENDED_MODEL = MODELE_DISCUSSION_CONSEILLE;
export const OLLAMA_FALLBACK_MODEL = MODELE_DISCUSSION;

/**
 * Fenêtre de contexte demandée à chaque requête, indépendamment de la valeur
 * par défaut du serveur. Avec ses 17 outils, Jarvis envoie environ 2 900
 * tokens de catalogue à chaque tour (mesuré, voir `ollamaModels.ts`) ; le
 * défaut d'Ollama (4096 tokens sous 24 Go de VRAM) laisse trop peu de place
 * pour la conversation elle-même. Le coût mémoire du doublement est faible
 * pour les modèles recommandés (attention multi-requêtes groupées, peu de
 * têtes clé/valeur), donc on le demande systématiquement plutôt que de
 * compter sur un réglage serveur que l'utilisateur devrait penser à changer.
 */
export const OLLAMA_RECOMMENDED_NUM_CTX = 8192;

export const ollamaDescriptor: ProviderDescriptor = {
  id: 'ollama',
  label: 'Ollama (local, gratuit)',
  requiresApiKey: false,
  defaultModel: OLLAMA_DEFAULT_MODEL,
  suggestedModels: [MODELE_DISCUSSION, MODELE_DISCUSSION_CONSEILLE, MODELE_DISCUSSION_FORT, MODELE_DISCUSSION_LEGER],
  defaultBaseUrl: 'http://127.0.0.1:11434',
};

interface OllamaToolCallChunk {
  id?: string;
  function?: { index?: number; name?: string; arguments?: unknown };
}

interface OllamaChatChunk {
  message?: { role?: string; content?: string; thinking?: string; tool_calls?: OllamaToolCallChunk[] };
  done?: boolean;
  done_reason?: string;
  error?: string;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

const NS_PER_MS = 1_000_000;

function usageOf(chunk: OllamaChatChunk): ChatUsage {
  return {
    promptTokens: chunk.prompt_eval_count ?? 0,
    promptMs: (chunk.prompt_eval_duration ?? 0) / NS_PER_MS,
    outputTokens: chunk.eval_count ?? 0,
    outputMs: (chunk.eval_duration ?? 0) / NS_PER_MS,
    loadMs: (chunk.load_duration ?? 0) / NS_PER_MS,
    totalMs: (chunk.total_duration ?? 0) / NS_PER_MS,
  };
}

/** Nombre de caractères observés avant de trancher si un texte commence par une syntaxe d'appel d'outil échappée. */
const SNIFF_WINDOW = 24;

let route: ((inner: typeof fetch) => typeof fetch) | null = null;

/**
 * Le seul endroit qui décide où part une demande faite à un modèle d'Ollama (tâche 05d : Qwen 4 par Strata). Posé une
 * fois par le bureau ; `null` : tout part à Ollama, comme avant. Le transport d'origine reste celui du relais.
 */
export function setOllamaRoute(next: ((inner: typeof fetch) => typeof fetch) | null): void {
  route = next;
}

/**
 * Fournisseur pour un serveur Ollama local — parle l'API native `/api/chat`
 * plutôt que le point de compatibilité OpenAI, pour deux raisons : elle
 * distingue clairement « modèle sans outils » (erreur explicite) de
 * « appel d'outil réussi », et `/api/tags` y renvoie déjà la capacité
 * `tools` par modèle sans requête supplémentaire.
 *
 * Contrairement à OpenAI et Anthropic, un modèle local peut échouer à
 * produire un appel d'outil correctement formé sans jamais renvoyer
 * d'erreur HTTP — il répond juste en texte, ou laisse fuiter sa syntaxe
 * interne (`<tool_call>…</tool_call>`) dans le contenu. Ce provider détecte
 * ces deux cas et les transforme en repli explicite plutôt que de les
 * transmettre tels quels : voir `detectLeakedToolCallAttempt` et
 * `normalizeToolArguments`.
 */
export class OllamaProvider implements LLMProvider {
  readonly id = ollamaDescriptor.id;
  readonly label = ollamaDescriptor.label;
  readonly requiresApiKey = false;
  readonly model: string;
  private readonly baseUrl: string;
  private readonly codeOptions: OllamaCodeOptions | undefined;
  private readonly transport: typeof fetch | undefined;

  constructor(config: ProviderConfig) {
    this.model = config.model || ollamaDescriptor.defaultModel;
    this.baseUrl = (config.baseUrl || ollamaDescriptor.defaultBaseUrl!).replace(/\/+$/, '');
    this.codeOptions = config.ollama;
    this.transport = config.fetch;
  }

  async *streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent> {
    const code = this.codeOptions;
    const think = request.think === false && code?.think !== undefined ? false : code?.think;
    const thinks = think !== undefined && think !== false;
    // Une demande stricte (tri, réponse d'un mot, preuve à recopier) garde sa température basse.
    const strict = !thinks && request.think !== false && (request.temperature ?? 0.25) <= 0.2;
    const sampling = strict ? undefined : request.think === false ? (code?.plainSampling ?? code?.sampling) : code?.sampling;
    const thinkTokens = thinks ? (code?.thinkTokens ?? 0) : 0;
    const options: Record<string, unknown> = {
      temperature: request.temperature ?? 0.25,
      ...(sampling ? samplingOptions(sampling) : {}),
      num_ctx: code?.numCtx ?? OLLAMA_RECOMMENDED_NUM_CTX,
      ...(request.maxTokens ? { num_predict: request.maxTokens + thinkTokens } : {}),
      ...(code?.numGpu !== undefined ? { num_gpu: code.numGpu } : {}),
      ...(code?.numThread !== undefined ? { num_thread: code.numThread } : {}),
      ...(code?.numBatch !== undefined ? { num_batch: code.numBatch } : {}),
    };
    const body: Record<string, unknown> = {
      model: this.model,
      stream: true,
      messages: toOllamaMessages(request),
      options,
    };
    if (request.tools?.length) {
      body.tools = request.tools.map(toOllamaTool);
    }
    if (think !== undefined) body.think = think;
    if (code?.keepAlive !== undefined) body.keep_alive = code.keepAlive;

    // Une réflexion arrêtée doit s'arrêter aussi chez Ollama : lâcher la lecture ne suffirait pas.
    const stop = thinkTokens ? new AbortController() : null;
    const signal = stop ? (request.signal ? AbortSignal.any([request.signal, stop.signal]) : stop.signal) : request.signal;
    let response: Response;
    try {
      const send = this.transport ?? fetch;
      response = await (route ? route(send) : send)(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      // Dit par le transport lui-même (« VX se sert encore de Qwen 4 ») : déjà en clair.
      if (error instanceof ProviderError) throw error;
      // Une annulation volontaire (Agent.run vérifie `signal.aborted`) prime sur
      // le message ci-dessous : celui-ci ne sera affiché que si ce n'en était pas une.
      throw new ProviderError(describeConnectionError(error, this.baseUrl));
    }

    if (!response.ok || !response.body) {
      const raw = await response.text().catch(() => '');
      throw new ProviderError(
        interpretOllamaHttpError(response.status, raw, this.model),
        response.status,
      );
    }

    const thought = { text: '', max: thinkTokens, answer: request.maxTokens ?? 0, cut: false };
    let usage: ChatUsage | undefined;
    try {
      for await (const event of this.consume(response.body, code !== undefined, request.tools ?? [], thought)) {
        if (event.type === 'done') {
          usage = event.usage;
          if (thought.text && code?.keepThinking) yield { type: 'thinking', text: thought.text };
        }
        yield event;
      }
    } catch (error) {
      if (error instanceof ThinkingOverflowError) usage = error.usage;
      throw error;
    } finally {
      if (thought.cut) stop?.abort();
      if (code?.onThought) code.onThought({ model: this.model, think, options, thinking: thought.text, cut: thought.cut, ...(usage ? { usage } : {}) });
    }
  }

  private async *consume(
    body: ReadableStream<Uint8Array>,
    reportUsage: boolean,
    offeredTools: readonly ToolSchema[],
    /** Ce que le modèle réfléchit, à part du texte. `max` : jetons au plus, 0 sans limite. */
    thought: { text: string; max: number; answer: number; cut: boolean },
  ): AsyncGenerator<ChatStreamEvent> {
    const pending = new Map<number, ToolCall>();
    let sawStructuredToolCall = false;
    let malformedDetail: string | null = null;
    let doneReason: string | undefined;
    let usage: ChatUsage | undefined;
    const recover = this.codeOptions?.recoverToolCalls === true;
    // Sans outil proposé, un texte qui commence par `{"name":` est une réponse JSON, pas un appel.
    const plainTextOnly = recover && offeredTools.length === 0;

    let fullText = '';
    let sniffed = plainTextOnly;
    let leakedMode = false;
    let recoverHold = false;
    let holdBuffer = '';
    /** Mode « appels relus » : nombre de caractères de `fullText` déjà rendus comme texte. */
    let emitted = 0;

    /**
     * 5.0.64 (mode « appels relus ») : rend le texte jusqu'à un éventuel `<tool_call` écrit en
     * texte, puis retient le reste pour la relecture au lieu d'afficher la balise et son JSON.
     * Revue 5.0.64, point 3 : une balise coupée entre deux morceaux (« <tool_ » puis « call> »)
     * est retenue aussi — le bout qui pourrait la commencer attend le morceau suivant.
     */
    const releaseRecoverable = (): ChatStreamEvent | null => {
      if (recoverHold) return null;
      const pending = fullText.slice(emitted);
      const tag = pending.indexOf(TOOL_CALL_TAG);
      let visible: string;
      if (tag >= 0) {
        recoverHold = true;
        visible = pending.slice(0, tag);
      } else {
        visible = pending.slice(0, pending.length - partialTagLength(pending));
      }
      emitted += visible.length;
      return visible ? { type: 'text', delta: visible } : null;
    };

    const emitSniffed = (): ChatStreamEvent | null => {
      if (leakedTagStart(holdBuffer)) {
        leakedMode = true;
        return null;
      }
      const delta = holdBuffer;
      holdBuffer = '';
      if (recover) return releaseRecoverable();
      return delta ? { type: 'text', delta } : null;
    };

    for await (const chunk of parseNDJSON<OllamaChatChunk>(body)) {
      if (chunk.error) {
        throw new ProviderError(`Erreur Ollama : ${chunk.error}`);
      }

      const content = chunk.message?.content;
      if (chunk.message?.thinking) {
        thought.text += chunk.message.thinking;
        // Un jeton fait 3 à 4 lettres : au-delà, il a dépassé sa place sans que le plafond d'Ollama l'arrête.
        if (thought.max && !fullText && !sawStructuredToolCall && thought.text.length > thought.max * 5) thought.cut = true;
      }
      if (thought.cut) {
        const outputTokens = estimateTokens(thought.text);
        throw new ThinkingOverflowError(this.model, { promptTokens: 0, promptMs: 0, outputTokens, outputMs: 0, loadMs: 0, totalMs: 0 });
      }
      if (content) {
        fullText += content;
        if (!sniffed) {
          holdBuffer += content;
          if (holdBuffer.length >= SNIFF_WINDOW) {
            sniffed = true;
            const event = emitSniffed();
            if (event) yield event;
          }
        } else if (!leakedMode) {
          if (recover) {
            const event = releaseRecoverable();
            if (event) yield event;
          } else {
            yield { type: 'text', delta: content };
          }
        }
      }

      for (const call of chunk.message?.tool_calls ?? []) {
        const index = call.function?.index ?? pending.size;
        const name = call.function?.name;
        if (!name) {
          malformedDetail = "un appel d'outil sans nom de fonction";
          continue;
        }
        const args = normalizeToolArguments(call.function?.arguments, recover);
        if (args === undefined) {
          malformedDetail = `des arguments illisibles (JSON invalide) pour l'outil « ${name} »`;
          continue;
        }
        pending.set(index, { id: call.id || `call-${name}-${index}`, name, arguments: args });
        sawStructuredToolCall = true;
      }

      if (chunk.done) {
        doneReason = chunk.done_reason;
        if (reportUsage) usage = usageOf(chunk);
        break;
      }
    }

    // Le plafond d'Ollama compte tout ensemble : une réponse coupée bien avant sa part, c'est la réflexion qui l'a mangée.
    if (thought.max && thought.text && doneReason === 'length' && !sawStructuredToolCall && estimateTokens(fullText) < thought.answer * 0.6) {
      thought.cut = true;
      throw new ThinkingOverflowError(this.model, usage);
    }

    if (malformedDetail) {
      throw new ProviderError(buildMalformedToolCallMessage(malformedDetail));
    }

    if (sawStructuredToolCall) {
      for (const call of pending.values()) yield { type: 'tool_call', call };
      yield usage
        ? { type: 'done', finishReason: 'tool_calls', usage }
        : { type: 'done', finishReason: 'tool_calls' };
      return;
    }

    if (!sniffed) {
      const event = emitSniffed();
      if (event) yield event;
    }

    if (recover && offeredTools.length > 0) {
      const recovered = recoverToolCallsFromText(fullText, offeredTools);
      if (recovered.length > 0) {
        for (const [index, call] of recovered.entries()) {
          yield {
            type: 'tool_call',
            call: { id: `${RECOVERED_CALL_PREFIX}${call.name}-${index}`, name: call.name, arguments: call.arguments },
          };
        }
        yield usage
          ? { type: 'done', finishReason: 'tool_calls', usage }
          : { type: 'done', finishReason: 'tool_calls' };
        return;
      }
    }
    if (plainTextOnly) {
      // Revue 5.0.64, point 3 : sans outil proposé, un `<tool_call` dans le texte n'est qu'un texte
      // (« Voici comment écrire une balise <tool_call>… ») : ce qui a été retenu est rendu.
      const held = fullText.slice(emitted);
      if (held) yield { type: 'text', delta: held };
      const finishReason: FinishReason = doneReason === 'length' ? 'length' : 'stop';
      yield usage ? { type: 'done', finishReason, usage } : { type: 'done', finishReason };
      return;
    }

    const leaked = detectLeakedToolCallAttempt(fullText);
    if (leaked) {
      throw new ProviderError(buildLeakedToolCallMessage(leaked), undefined, leaked.raw);
    }
    // 5.0.64 : une réponse qui commence comme un appel d'outil (`{"name": …`) sans en être un
    // (réponse JSON demandée par l'utilisateur) était retenue puis jamais affichée : bulle vide.
    // En mode relu, le texte retenu après un `<tool_call` sans appel lisible est rendu aussi.
    const held = leakedMode ? fullText : recover ? fullText.slice(emitted) : '';
    if (held.trim()) {
      yield { type: 'text', delta: held };
    }

    const finishReason: FinishReason = doneReason === 'length' ? 'length' : 'stop';
    yield usage ? { type: 'done', finishReason, usage } : { type: 'done', finishReason };
  }
}

function samplingOptions(sampling: OllamaSampling): Record<string, number> {
  return {
    temperature: sampling.temperature,
    top_p: sampling.topP,
    top_k: sampling.topK,
    min_p: sampling.minP,
    presence_penalty: sampling.presencePenalty,
  };
}

function toOllamaTool(tool: ToolSchema): Record<string, unknown> {
  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  };
}

function toOllamaMessages(request: ChatRequest): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (request.system) out.push({ role: 'system', content: request.system });

  for (const message of request.messages) {
    out.push(convert(message));
  }
  return out;
}

function convert(message: ChatMessage): Record<string, unknown> {
  if (message.role === 'tool') {
    return { role: 'tool', content: message.content };
  }
  if (message.role === 'assistant' && message.toolCalls?.length) {
    return {
      role: 'assistant',
      content: message.content || '',
      ...(message.thinking ? { thinking: message.thinking } : {}),
      tool_calls: message.toolCalls.map((call) => ({
        function: { name: call.name, arguments: call.arguments },
      })),
    };
  }
  if (message.images?.length) {
    return { role: message.role, content: message.content, images: message.images };
  }
  return { role: message.role, content: message.content, ...(message.thinking ? { thinking: message.thinking } : {}) };
}

/**
 * Les arguments arrivent normalement déjà comme un objet JSON (l'API native
 * d'Ollama ne les encode pas en chaîne comme le fait l'API OpenAI). Certains
 * modèles renvoient malgré tout une chaîne, voire une valeur incohérente :
 * on l'accepte si elle se laisse encore interpréter, on refuse sinon plutôt
 * que de transmettre `{}` en silence à l'outil.
 */
function normalizeToolArguments(raw: unknown, loose = false): Record<string, unknown> | undefined {
  if (raw === undefined || raw === null) return {};
  if (typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    if (raw.trim().length === 0) return {};
    const parsed = loose ? parseLooseJson(raw) : safeJsonParse<Record<string, unknown>>(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    return undefined;
  }
  return undefined;
}

/** Préfixe des identifiants d'appels relus dans le texte (`recoverToolCalls`), visible dans les journaux et le banc. */
export const RECOVERED_CALL_PREFIX = 'recovered-';

/** Début d'un appel d'outil écrit en texte, retenu en mode « appels relus ». */
const TOOL_CALL_TAG = '<tool_call';

/**
 * Longueur du bout de `text` (en fin) qui pourrait être le début d'un `<tool_call` coupé entre deux
 * morceaux du flux (« <tool_ »), 0 si la fin ne ressemble à rien de tel.
 */
function partialTagLength(text: string): number {
  const max = Math.min(TOOL_CALL_TAG.length - 1, text.length);
  for (let length = max; length > 0; length -= 1) {
    if (text.endsWith(TOOL_CALL_TAG.slice(0, length))) return length;
  }
  return 0;
}

/** Amorce d'une syntaxe d'appel d'outil échappée dans le texte, avant qu'on l'ait laissée fuiter à l'écran. */
function leakedTagStart(text: string): boolean {
  const trimmed = text.trimStart();
  if (trimmed.length === 0) return false;
  if (/^<\s*tool_call\b/i.test(trimmed)) return true;
  if (/^\{\s*"name"\s*:/.test(trimmed)) return true;
  return false;
}

export interface LeakedToolCallAttempt {
  raw: string;
}

/**
 * Détecte, sur le texte complet une fois le tour terminé, une tentative
 * d'appel d'outil qui a fui en clair au lieu de passer par le canal
 * structuré (`tool_calls`). Cas connu avec certains modèles Hermes/Qwen
 * quand le gabarit de chat n'est pas appliqué correctement.
 */
export function detectLeakedToolCallAttempt(text: string): LeakedToolCallAttempt | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) return null;
  if (/<tool_call>/i.test(trimmed)) return { raw: trimmed };
  if (/^\{\s*"name"\s*:\s*"[^"]+"\s*,\s*"arguments"\s*:/.test(trimmed)) return { raw: trimmed };
  return null;
}

function describeConnectionError(error: unknown, baseUrl: string): string {
  const cause = (error as { cause?: { code?: string } } | undefined)?.cause;
  if (cause?.code === 'ECONNREFUSED') {
    return (
      `Aucun serveur Ollama ne répond à l'adresse ${baseUrl}. ` +
      "Vérifie qu'il est démarré (« ollama serve ») et réessaie."
    );
  }
  return (
    `Impossible de contacter le serveur Ollama à l'adresse ${baseUrl}. ` +
    "Vérifie l'URL de base dans les réglages, puis relance le test de connexion."
  );
}

function interpretOllamaHttpError(status: number, raw: string, model: string): string {
  const parsed = safeJsonParse<{ error?: string }>(raw);
  const errorMessage = parsed?.error ?? raw.slice(0, 300) ?? `HTTP ${status}`;

  if (/does not support tools/i.test(errorMessage)) {
    return (
      `Le modèle « ${model} » ne gère pas l'appel d'outils sur ce serveur Ollama. ` +
      `Choisis un modèle listé avec la capacité « tools » (ex. ${OLLAMA_DEFAULT_MODEL}) dans les réglages.`
    );
  }
  if (status === 404 || /not found/i.test(errorMessage)) {
    return (
      `Le modèle « ${model} » n'est pas installé sur ce serveur Ollama. ` +
      `Lance « ollama pull ${model} » puis réessaie, ou choisis un modèle déjà installé dans les réglages.`
    );
  }
  return `Erreur Ollama (HTTP ${status}) : ${errorMessage}`;
}

function buildMalformedToolCallMessage(detail: string): string {
  return (
    `Le modèle local a produit ${detail} : ce n'est pas un appel d'outil valide. ` +
    "Je m'arrête plutôt que d'improviser avec des arguments incorrects — c'est le signe que ce modèle " +
    'ne gère pas correctement l’appel d’outils. Utilise le test de connexion des réglages pour le vérifier, ' +
    `ou choisis un modèle plus fiable (ex. ${OLLAMA_DEFAULT_MODEL}).`
  );
}

function buildLeakedToolCallMessage(leaked: LeakedToolCallAttempt): string {
  const excerpt = leaked.raw.length > 160 ? `${leaked.raw.slice(0, 160)}…` : leaked.raw;
  return (
    "Le modèle local a tenté d'appeler un outil en texte brut au lieu d'un appel structuré " +
    `(« ${excerpt} »), et Ollama n'a pas su l'interpréter. Je m'arrête plutôt que d'afficher une réponse ` +
    "incohérente. Ce modèle n'est probablement pas fiable pour l'appel d'outils ici — vérifie-le avec le " +
    `test de connexion des réglages, ou choisis-en un autre (ex. ${OLLAMA_DEFAULT_MODEL}).`
  );
}
