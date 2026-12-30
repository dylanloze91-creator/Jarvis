import { ThinkingOverflowError, type ChatRequest, type ChatStreamEvent, type ChatUsage, type LLMProvider } from '../providers/types.js';
import { fitLoopMessages } from './loopContext.js';
import type { ToolManager } from '../tools/manager.js';
import type { ConfirmationRequest } from '../tools/types.js';
import { createMessage, type ChatMessage, type ToolCall, type ToolCallOutcome } from '../types.js';

/**
 * Boucle modèle → outils de Jarvis Développeur. Pas l'Agent du chat : ses
 * intentions forcées (YouTube, Spotify, actualité) n'ont rien à faire ici,
 * et le chat reste intact. Même plafond de tours que le chat par défaut.
 */
export interface ToolLoopInput {
  provider: LLMProvider;
  /** Un gestionnaire d'outils, ou une vue filtrée (seuls les outils montrés au modèle). */
  tools: Pick<ToolManager, 'schemas' | 'execute'>;
  system: string;
  prompt: string;
  /** Images base64 (PNG/JPEG) pour le premier message utilisateur (aperçu projet). */
  userImages?: string[];
  maxRounds?: number;
  temperature?: number;
  /** Jetons au plus par réponse du modèle (5.0.1) ; absent : pas de plafond. */
  maxTokens?: number;
  signal?: AbortSignal;
  requestConfirmation?: (request: ConfirmationRequest) => Promise<boolean>;
  /** Appelé avant chaque tour du modèle (le chat peut y reprendre la main). */
  beforeRound?: (round: number) => Promise<void>;
  /**
   * Réponse sans appel d'outil (5.0.1) : un message pour relancer le modèle
   * (par exemple « écris maintenant ce fichier »), ou null pour s'arrêter.
   */
  nudge?: (answer: string, calls: readonly ToolLoopCall[]) => string | null | Promise<string | null>;
  /**
   * Réponse sans outil qui contient déjà un fichier (bloc de code).
   * `true` : le fichier est écrit, la boucle continue.
   */
  adoptPlainAnswer?: (answer: string) => Promise<boolean>;
  /**
   * Taille du contexte du modèle (`num_ctx`). Donnée : les vieux résultats d'outils sont allégés avant
   * qu'Ollama ne coupe le début (la consigne) sans le dire. Absente : rien n'est retiré.
   */
  contextTokens?: number;
  /** Place gardée pour réfléchir, en plus de `maxTokens` (tâche 03v). */
  thinkTokens?: number;
  /**
   * Étapes de lecture seule : le dernier tour se fait sans outil, pour que le modèle conclue avec ce qu'il
   * a lu au lieu de tout perdre. Même chose s'il redemande sans cesse la même lecture.
   */
  conclude?: boolean;
  /**
   * Étapes d'écriture : les outils qui écrivent. Une même demande répétée sans rien écrire entre-temps ferme
   * les autres outils jusqu'à la prochaine écriture, puis arrête la boucle si le modèle s'entête.
   */
  writeTools?: ReadonlySet<string>;
}

export interface ToolLoopCall {
  name: string;
  arguments: Record<string, unknown>;
  status: 'ok' | 'error' | 'denied';
  content: string;
}

export interface ToolLoopResult {
  finalText: string;
  calls: ToolLoopCall[];
  rounds: number;
  stoppedBy: 'answer' | 'max-rounds' | 'error';
  error: string | null;
  usage: ChatUsage;
}

/** La même lecture, au même résultat, redemandée tant de fois : le modèle tourne en rond. */
export const MAX_REPEATED_READS = 3;

export const CONCLUDE_NOW =
  'Tu n’as plus d’outil. Donne maintenant ta réponse finale, au format demandé, avec ce que tu as déjà lu. Si une information manque, dis laquelle au lieu de l’inventer.';

const REPEATED_READ =
  'Même appel, même résultat que plus haut : rien n’a changé. Sers-toi de ce que tu as déjà, cherche autre chose, ou réponds.';

export const WRITE_NOW =
  'Tu as déjà fait cette demande plusieurs fois, et tu n’as rien écrit depuis. Les outils de lecture sont fermés jusqu’à ta prochaine écriture. Écris maintenant avec un outil d’écriture, à partir de ce que tu as lu.';

const EMPTY_USAGE: ChatUsage = {
  promptTokens: 0,
  promptMs: 0,
  outputTokens: 0,
  outputMs: 0,
  loadMs: 0,
  totalMs: 0,
};

export function addUsage(a: ChatUsage, b: ChatUsage | undefined): ChatUsage {
  if (!b) return a;
  return {
    promptTokens: a.promptTokens + b.promptTokens,
    promptMs: a.promptMs + b.promptMs,
    outputTokens: a.outputTokens + b.outputTokens,
    outputMs: a.outputMs + b.outputMs,
    loadMs: a.loadMs + b.loadMs,
    totalMs: a.totalMs + b.totalMs,
  };
}

/** Vue d'un gestionnaire limitée à quelques outils : les autres restent invisibles et refusés. */
export function toolView(
  manager: Pick<ToolManager, 'schemas' | 'execute'>,
  names: readonly string[],
): Pick<ToolManager, 'schemas' | 'execute'> {
  const allowed = new Set(names);
  return {
    schemas: () => manager.schemas().filter((schema) => allowed.has(schema.name)),
    execute: async (call, context, events) => {
      if (allowed.has(call.name)) return manager.execute(call, context, events);
      const outcome: ToolCallOutcome = {
        callId: call.id,
        name: call.name,
        status: 'error',
        content: `Outil indisponible à cette étape : « ${call.name} ». Aucune action n'a été effectuée.`,
        arguments: {},
        decision: 'blocked',
        durationMs: 0,
        outcome: 'definitive',
      };
      events?.onFinish?.(outcome);
      return outcome;
    },
  };
}

/**
 * Une réflexion sans fin est arrêtée, et la même demande repart une fois sans réflexion : une réponse simple vaut mieux
 * que rien (panne de novembre 2026 : plafond mangé, rien d'écrit).
 */
export async function* answerAnyway(provider: LLMProvider, request: ChatRequest, reset: () => void): AsyncGenerator<ChatStreamEvent> {
  try {
    yield* provider.streamChat(request);
  } catch (error) {
    if (!(error instanceof ThinkingOverflowError) || request.signal?.aborted) throw error;
    reset();
    for await (const event of provider.streamChat({ ...request, think: false }))
      // Ce qu'il a réfléchi pour rien compte aussi dans le total.
      yield event.type === 'done' && error.usage ? { ...event, usage: addUsage(error.usage, event.usage) } : event;
  }
}

export async function runToolLoop(input: ToolLoopInput): Promise<ToolLoopResult> {
  const maxRounds = input.maxRounds ?? 6;
  const messages: ChatMessage[] = [
    createMessage('user', input.prompt, input.userImages?.length ? { images: input.userImages } : {}),
  ];
  const calls: ToolLoopCall[] = [];
  let usage = EMPTY_USAGE;
  let finalText = '';
  /** Lectures déjà faites : où est leur résultat, et ce qu'il disait. */
  const seen = new Map<string, { messageId: string; content: string }>();
  let repeats = 0;
  let concluding = false;
  /** Étapes d'écriture : demandes faites depuis la dernière écriture réussie. */
  const askedSinceWrite = new Map<string, number>();
  let mustWrite = false;
  /** Tours où une demande a été refusée depuis la dernière écriture : on les compte, pas les appels. */
  let refusedTurns = 0;
  for (let round = 1; round <= maxRounds; round += 1) {
    let text = '';
    let thinking = '';
    let pending: ToolCall[] = [];
    try {
      await input.beforeRound?.(round);
      if (
        input.conclude &&
        !concluding &&
        calls.length > 0 &&
        (round === maxRounds || repeats >= MAX_REPEATED_READS)
      ) {
        concluding = true;
        messages.push(createMessage('user', CONCLUDE_NOW));
      }
      const schemas = concluding
        ? []
        : input.tools.schemas().filter((schema) => !mustWrite || input.writeTools?.has(schema.name));
      const sent = input.contextTokens
        ? fitLoopMessages(messages, {
            system: input.system,
            tools: schemas,
            limit: input.contextTokens,
            reserve: input.thinkTokens ? (input.maxTokens ?? 1_000) + input.thinkTokens : input.maxTokens,
          })
        : null;
      // Un résultat allégé n'est plus sous les yeux du modèle : le relire redevient utile.
      for (const [key, read] of seen) if (sent?.trimmed.has(read.messageId)) seen.delete(key);
      const request: ChatRequest = {
        system: input.system,
        messages: sent?.messages ?? messages,
        tools: schemas,
        temperature: input.temperature ?? 0,
        ...(input.maxTokens ? { maxTokens: input.maxTokens } : {}),
        signal: input.signal,
      };
      const reset = (): void => {
        text = '';
        thinking = '';
        pending = [];
      };
      for await (const event of answerAnyway(input.provider, request, reset)) {
        if (event.type === 'text') text += event.delta;
        else if (event.type === 'thinking') thinking = event.text;
        else if (event.type === 'tool_call') pending.push(event.call);
        else if (event.type === 'done') usage = addUsage(usage, event.usage);
        else if (event.type === 'error') throw new Error(event.message);
      }
    } catch (error) {
      return {
        finalText: text,
        calls,
        rounds: round,
        stoppedBy: 'error',
        error: error instanceof Error ? error.message : String(error),
        usage,
      };
    }
    // Sans outil proposé, un appel n'est pas exécuté : la réponse est ce que le modèle a écrit.
    if (concluding) {
      return {
        finalText: text,
        calls,
        rounds: round,
        stoppedBy: text.trim() ? 'answer' : 'max-rounds',
        error: null,
        usage,
      };
    }
    if (pending.length === 0) {
      if (input.adoptPlainAnswer && round < maxRounds) {
        const adopted = await input.adoptPlainAnswer(text);
        if (adopted) {
          messages.push(createMessage('assistant', text, thinking ? { thinking } : {}));
          messages.push(createMessage('user', 'Fichier enregistré.'));
          continue;
        }
      }
      const more = round < maxRounds ? await input.nudge?.(text, calls) : null;
      if (more) {
        messages.push(createMessage('assistant', text, thinking ? { thinking } : {}));
        messages.push(createMessage('user', more));
        continue;
      }
      finalText = text;
      return { finalText, calls, rounds: round, stoppedBy: 'answer', error: null, usage };
    }
    messages.push(createMessage('assistant', text, { toolCalls: pending, ...(thinking ? { thinking } : {}) }));
    // Une fermeture décidée pendant ce tour ne vaut qu'au suivant : le modèle ne l'a pas encore lue.
    let closed = mustWrite;
    let refused = false;
    for (const call of pending) {
      const key = `${call.name} ${JSON.stringify(call.arguments)}`;
      const writes = input.writeTools?.has(call.name) ?? false;
      if (input.writeTools && !writes) {
        const times = (askedSinceWrite.get(key) ?? 0) + 1;
        askedSinceWrite.set(key, times);
        if (closed || times > MAX_REPEATED_READS) {
          mustWrite = true;
          refused = true;
          calls.push({ name: call.name, arguments: call.arguments, status: 'error', content: WRITE_NOW });
          messages.push(createMessage('tool', WRITE_NOW, { toolCallId: call.id, toolName: call.name, toolStatus: 'error' }));
          continue;
        }
      }
      const outcome = await input.tools.execute(call, {
        requestConfirmation: input.requestConfirmation ?? (async () => false),
        signal: input.signal,
      });
      calls.push({
        name: call.name,
        arguments: call.arguments,
        status: outcome.status,
        content: outcome.content,
      });
      if (writes && outcome.status === 'ok') {
        askedSinceWrite.clear();
        mustWrite = false;
        closed = false;
        refused = false;
        refusedTurns = 0;
      }
      const before = outcome.status === 'ok' ? seen.get(key) : undefined;
      const same = before !== undefined && before.content === outcome.content;
      if (same) repeats += 1;
      const message = createMessage('tool', same ? REPEATED_READ : outcome.content, {
        toolCallId: call.id,
        toolName: call.name,
        toolStatus: outcome.status,
      });
      messages.push(message);
      if (outcome.status === 'ok' && !same)
        seen.set(key, { messageId: message.id, content: outcome.content });
    }
    if (refused) refusedTurns += 1;
    if (refusedTurns > MAX_REPEATED_READS)
      return { finalText, calls, rounds: round, stoppedBy: 'max-rounds', error: null, usage };
  }
  return { finalText, calls, rounds: maxRounds, stoppedBy: 'max-rounds', error: null, usage };
}
