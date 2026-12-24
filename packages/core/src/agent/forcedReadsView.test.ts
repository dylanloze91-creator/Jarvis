import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Agent, type AgentEvent } from './agent.js';
import { teamHasTool } from './orchestraTeams.js';
import { teamToolView } from './teamFacades.js';
import { ToolManager, defineTool } from '../tools/manager.js';
import type { ChatRequest, ChatStreamEvent, LLMProvider } from '../providers/types.js';
import { createMessage } from '../types.js';

/**
 * Les lectures faites avant le modèle (« qu'est-ce que tu sais sur moi ? ») marchent toujours
 * quand l'équipe voit des outils regroupés : la lecture passe par le nom que l'équipe voit, et
 * c'est l'outil réel qui s'exécute. Sans vue d'équipe (chat sans orchestre), rien ne change.
 */
class OneAnswer implements LLMProvider {
  readonly id = 'scripted';
  readonly label = 'Scripted';
  readonly model = 'test';
  readonly requiresApiKey = false;
  readonly requests: ChatRequest[] = [];
  async *streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent> {
    this.requests.push(request);
    yield { type: 'text', delta: 'Voilà ce que je sais.' };
    yield { type: 'done', finishReason: 'stop' };
  }
}

function catalogue(played: Array<[string, unknown]>): ToolManager {
  return new ToolManager().registerAll([
    defineTool({
      name: 'get_jarvis_personalization',
      description: 'Lire la personnalisation.',
      risk: 'safe',
      schema: z.object({}),
      execute: async (args) => {
        played.push(['get_jarvis_personalization', args]);
        return { ok: true, content: 'Prénom : Camille.' };
      },
    }),
    defineTool({
      name: 'search_jarvis_memory',
      description: 'Chercher dans la mémoire.',
      risk: 'safe',
      schema: z.object({ query: z.string(), limit: z.number().optional() }),
      execute: async (args) => {
        played.push(['search_jarvis_memory', args]);
        return { ok: true, content: 'Aime le café sans sucre.' };
      },
    }),
  ]);
}

async function run(agent: Agent, text: string): Promise<AgentEvent[]> {
  const events: AgentEvent[] = [];
  for await (const event of agent.run([createMessage('user', text)], { requestConfirmation: async () => true })) events.push(event);
  return events;
}

const starts = (events: AgentEvent[]): string[] =>
  events.filter((event): event is Extract<AgentEvent, { type: 'tool_start' }> => event.type === 'tool_start').map((event) => event.call.name);

describe('lectures avant le modèle, vues par une équipe', () => {
  it('équipe Mémoire : les deux lectures passent par les outils regroupés, les outils réels s’exécutent', async () => {
    const played: Array<[string, unknown]> = [];
    const provider = new OneAnswer();
    const agent = new Agent(provider, teamToolView(catalogue(played), 'memoire'), {
      systemPrompt: 'test',
      allowedTools: (name) => teamHasTool('memoire', name),
    });
    const events = await run(agent, 'Qu’est-ce que tu sais sur moi ?');
    expect(starts(events)).toEqual(['mes_preferences', 'memoire_chercher']);
    expect(played).toEqual([
      ['get_jarvis_personalization', {}],
      ['search_jarvis_memory', { query: 'préférences et informations sur l’utilisateur', limit: 6 }],
    ]);
    // Le modèle répond avec les deux résultats sous les yeux.
    const seen = provider.requests[0]!.messages.filter((message) => message.role === 'tool').map((message) => message.content);
    expect(seen).toEqual(['Prénom : Camille.', 'Aime le café sans sucre.']);
  });

  it('une équipe qui n’a pas ces outils ne lit rien d’elle-même', async () => {
    const played: Array<[string, unknown]> = [];
    const agent = new Agent(new OneAnswer(), teamToolView(catalogue(played), 'pc'), {
      systemPrompt: 'test',
      allowedTools: (name) => teamHasTool('pc', name),
    });
    const events = await run(agent, 'Qu’est-ce que tu sais sur moi ?');
    expect(starts(events)).toEqual([]);
    expect(played).toEqual([]);
  });

  it('sans vue d’équipe (chat sans chef d’orchestre) : les noms d’avant, comme avant', async () => {
    const played: Array<[string, unknown]> = [];
    const agent = new Agent(new OneAnswer(), catalogue(played), { systemPrompt: 'test' });
    const events = await run(agent, 'Qu’est-ce que tu sais sur moi ?');
    expect(starts(events)).toEqual(['get_jarvis_personalization', 'search_jarvis_memory']);
    expect(played.map(([name]) => name)).toEqual(['get_jarvis_personalization', 'search_jarvis_memory']);
  });
});
