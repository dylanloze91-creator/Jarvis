/**
 * Une vraie `ChatSession`, sans vrai modèle ni vrai outil : les essais des suites, des demandes en
 * plusieurs étapes et de la discussion commune (outils manquants, lot 5a). Les outils sont ceux du banc
 * du cerveau (`tests/banc-cerveau/outils-simules.mjs`, mêmes noms, mêmes phrases) ; chaque équipe suit
 * un script. Le fichier d'essai simule `electron` et donne la classe `ChatSession`.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ChatMessage, Conversation, ConversationStore, ToolManager } from '@jarvis/core';
import type * as Core from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';
import type { ChatSession } from './session.js';

type SessionDeps = ConstructorParameters<typeof ChatSession>[0];

/** Ce que répond un modèle : un appel d'outil, ou du texte. */
export type Step = { call: { name: string; arguments: Record<string, unknown> } } | { say: string } | { wait: Promise<unknown>; say: string };

export interface ToolCallSeen {
  name: string;
  arguments: Record<string, unknown>;
  panne?: string;
}

export interface TalkOptions {
  /** `false` : le chat sans chef d'orchestre. */
  orchestra?: boolean;
  /** Les mots du cerveau qui trie, dans l'ordre. */
  brain?: string[];
  /** Le temps qu'il met à choisir. */
  brainMs?: number;
  /** Un script par équipe (libellé en capitales : `PC`, `FICHIERS`…). */
  scripts?: Record<string, Step[]>;
  /** Pannes des outils (`pannes.mjs`). */
  pannes?: string[];
  /** Outils qui demandent une carte, comme les vrais. */
  confirm?: string[];
  store?: ConversationStore;
  deps?: Partial<SessionDeps>;
  settings?: Record<string, unknown>;
}

const BENCH = join(__dirname, '../../../../tests/banc-cerveau/outils-simules.mjs');

export async function talk(core: typeof Core, Session: typeof ChatSession, options: TalkOptions = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.orchestra === false ? {} : { orchestra: { enabled: true, brain: 'qwen2.5:7b' } }),
    ...options.settings,
  });
  const requests: { who: string; system: string; messages: ChatMessage[]; tools: string[]; schemas: readonly unknown[] }[] = [];
  const brain = [...(options.brain ?? [])];
  const scripts = new Map(Object.entries(options.scripts ?? {}).map(([team, steps]) => [team, [...steps]]));
  let seq = 0;
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      const who = system.includes('chef d’orchestre')
        ? 'tri'
        : system.includes('découpes')
          ? 'plan'
          : system.includes('a gardé des recettes')
            ? 'RECETTE'
            : system.includes('résumé d’une discussion')
            ? 'résumé'
            : (/ÉQUIPE ([^:\n]+?) :/u.exec(system)?.[1]?.trim() ?? 'chat');
      requests.push({ who, system, messages: [...request.messages], tools: (request.tools ?? []).map((tool) => tool.name), schemas: request.tools ?? [] });
      const step: Step = who === 'tri' ? { say: brain.shift() ?? 'conversation' } : (scripts.get(who)?.shift() ?? { say: 'Très bien.' });
      if (who === 'tri' && options.brainMs) await new Promise((resolve) => setTimeout(resolve, options.brainMs));
      if ('call' in step) {
        yield { type: 'tool_call' as const, call: { id: `appel-${(seq += 1)}`, ...step.call } };
        yield { type: 'done' as const, finishReason: 'tool_calls' as const };
        return;
      }
      if ('wait' in step) await step.wait;
      if (request.signal?.aborted) return;
      yield { type: 'text' as const, delta: step.say };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const calls: ToolCallSeen[] = [];
  const bench = (await import(/* @vite-ignore */ pathToFileURL(BENCH).href)) as {
    simulatedTools(core: unknown, calls: ToolCallSeen[], how: { pannes?: string[] }): ToolManager;
  };
  const tools = bench.simulatedTools(core, calls, { pannes: options.pannes ?? [] });
  for (const name of options.confirm ?? []) Object.assign(tools.get(name)!, { risk: 'confirm', forceConfirm: true });
  const audit = new core.InMemoryAuditLogStore();
  const store = options.store ?? new core.InMemoryConversationStore();
  let approve = true;
  const session = new Session({
    registry,
    tools,
    store,
    auditLog: audit,
    getSettings: () => settings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    ...options.deps,
  });
  let conversationId: string | null = null;
  const say = async (text: string, how: Partial<SendChatInput> = {}) => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => {
        events.push(event);
        if (event.type === 'confirm') session.respondConfirmation(event.requestId, approve);
      },
      once: () => undefined,
      removeListener: () => undefined,
    } as unknown as Electron.WebContents;
    const fromRequest = requests.length;
    const fromCall = calls.length;
    await session.send(sender, { conversationId, text, ...how });
    const of = <T extends ChatEvent['type']>(type: T) => events.filter((event): event is Extract<ChatEvent, { type: T }> => event.type === type);
    conversationId = of('done').at(-1)?.conversationId || conversationId;
    return {
      events,
      of,
      requests: requests.slice(fromRequest),
      who: requests.slice(fromRequest).map((request) => request.who),
      calls: calls.slice(fromCall),
      cards: of('confirm'),
      routes: of('route').map((event) => [event.team, event.how]),
      errors: of('error').map((event) => event.message),
      reply: of('delta')
        .map((event) => event.text)
        .join(''),
    };
  };
  return {
    say,
    session,
    registry,
    store,
    audit,
    requests,
    calls,
    settings,
    refuse: (): void => void (approve = false),
    accept: (): void => void (approve = true),
    id: (): string | null => conversationId,
    use: (id: string | null): void => void (conversationId = id),
    saved: async (): Promise<Conversation> => (await store.get(conversationId!))!,
  };
}
