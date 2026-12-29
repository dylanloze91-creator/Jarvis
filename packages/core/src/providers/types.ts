import type { ChatMessage, ToolCall } from '../types.js';

/** Description d'un outil telle qu'elle est exposée au modèle. */
export interface ToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ChatRequest {
  messages: ChatMessage[];
  system?: string;
  tools?: ToolSchema[];
  temperature?: number;
  maxTokens?: number;
  /** `false` : cette demande se fait sans réflexion, même si le modèle réfléchit d'habitude (tâche 03v). */
  think?: false;
  signal?: AbortSignal;
}

export type FinishReason = 'stop' | 'tool_calls' | 'length' | 'error';

/** Mesures d'Ollama en fin de réponse (modèle de code seulement). Durées en millisecondes. */
export interface ChatUsage {
  promptTokens: number;
  promptMs: number;
  outputTokens: number;
  outputMs: number;
  loadMs: number;
  totalMs: number;
}

export type ChatStreamEvent =
  | { type: 'text'; delta: string }
  /** La réflexion entière d'une réponse, jamais mêlée au texte. Seulement si `keepThinking` (tâche 03v). */
  | { type: 'thinking'; text: string }
  | { type: 'tool_call'; call: ToolCall }
  | { type: 'done'; finishReason: FinishReason; usage?: ChatUsage }
  | { type: 'error'; message: string };

/**
 * Contrat que tout fournisseur de modèle doit respecter. Le reste de
 * l'application ne connaît que cette interface : ajouter un modèle revient à
 * écrire une implémentation et à l'enregistrer dans le registre.
 */
export interface LLMProvider {
  readonly id: string;
  readonly label: string;
  readonly model: string;
  /** Un provider sans clé (le mock) reste utilisable hors ligne. */
  readonly requiresApiKey: boolean;
  streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent>;
}

export interface ProviderConfig {
  provider: string;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  /** Réglages de requête du modèle de code (Jarvis Développeur). Absents : requête du chat inchangée. */
  ollama?: OllamaCodeOptions;
  /**
   * Transport du modèle de code (Jarvis Développeur, 5.0.1) : un `fetch` sans
   * délai d'en-têtes, car Ollama n'envoie rien tant qu'un long appel d'outil
   * n'est pas fini. Absent : le `fetch` global, comme pour le chat.
   */
  fetch?: typeof fetch;
}

/** Les réglages de tirage que demande la notice d'un modèle (tâche 03v). */
export interface OllamaSampling {
  temperature: number;
  topP: number;
  topK: number;
  minP: number;
  presencePenalty: number;
}

/** Ce qui est parti au modèle et ce qu'il a réfléchi, pour la trace d'une mission (tâche 03v). */
export interface ThoughtTrace {
  model: string;
  think: unknown;
  options: Record<string, unknown>;
  thinking: string;
  /** Arrêtée par Jarvis ou par le plafond, avant toute réponse. */
  cut: boolean;
  usage?: ChatUsage;
}

/** Options de requête Ollama, jamais des variables du serveur. */
export interface OllamaCodeOptions {
  numCtx?: number;
  /** Couches sur la carte graphique (`num_gpu`) : 0 = tout sur le processeur, 99 = tout ce qui peut aller sur la carte. */
  numGpu?: number;
  numThread?: number;
  /** Jetons lus par lot (`num_batch`) ; absent = valeur d'Ollama, rien n'est envoyé. */
  numBatch?: number;
  /** `false` coupe la « réflexion » des modèles qui la gèrent (Qwen3.5, Qwen3.6) ; absent = non envoyé. */
  think?: boolean | 'low' | 'medium' | 'high';
  /** Tirage demandé par la notice du modèle : passe devant la température de la demande, sauf une demande stricte (0,2 ou moins) sans réflexion. */
  sampling?: OllamaSampling;
  /** Le même, quand une demande se fait sans réflexion (`ChatRequest.think`). */
  plainSampling?: OllamaSampling;
  /** Jetons gardés pour réfléchir, en plus de `maxTokens` : la réflexion ne mange pas la place de la réponse. */
  thinkTokens?: number;
  /** Rend la réflexion (`thinking`), pour la renvoyer au tour suivant d'une même boucle d'outils. */
  keepThinking?: boolean;
  /** Une réponse vient de finir : pour la trace. Jamais envoyé à Ollama. */
  onThought?: (trace: ThoughtTrace) => void;
  keepAlive?: string | number;
  /**
   * 5.0.54 : relire un appel d'outil écrit en texte (`<tool_call>`, JSON nu ou en bloc,
   * XML de Qwen3-Coder) au lieu d'arrêter le tour, et ne plus prendre une réponse
   * JSON pour un appel quand aucun outil n'est proposé. Jamais envoyé à Ollama.
   * Absent : comportement d'avant (le chat ne le passe jamais).
   */
  recoverToolCalls?: boolean;
}

export interface ProviderDescriptor {
  id: string;
  label: string;
  requiresApiKey: boolean;
  defaultModel: string;
  suggestedModels: string[];
  /** Renseigné pour les backends compatibles OpenAI (Ollama, LM Studio, vLLM…). */
  defaultBaseUrl?: string;
}

export type ProviderFactory = (config: ProviderConfig) => LLMProvider;

export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** 5.0.59 : texte brut du modèle quand l'erreur vient de lui (appel d'outil illisible), pour le diagnostic. */
    readonly rawText?: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

/** Le modèle a réfléchi jusqu'au bout de sa place : rien d'écrit, ou une réponse coupée (tâche 03v). `usage` : ce qu'il a quand même écrit. */
export class ThinkingOverflowError extends ProviderError {
  constructor(
    model: string,
    readonly usage?: ChatUsage,
  ) {
    super(`« ${model} » a réfléchi trop longtemps sans finir sa réponse : je l’ai arrêté.`);
    this.name = 'ThinkingOverflowError';
  }
}
