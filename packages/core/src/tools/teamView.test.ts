import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ToolManager, defineTool } from './manager.js';
import { TeamToolView, type ToolFacade } from './teamView.js';
import type { ConfirmationRequest } from './types.js';
import type { ToolCallOutcome } from '../types.js';

/**
 * Vue d'équipe : un outil regroupé traduit l'appel vers l'outil réel, qui s'exécute par le Tool
 * Manager de toujours (sa confirmation, sa politique, son nom au journal). Le gestionnaire
 * d'origine n'est jamais modifié.
 */

function manager(calls: Array<{ name: string; args: unknown }>, options: { withStats?: boolean } = {}): ToolManager {
  const tools = new ToolManager().registerAll([
    defineTool({
      name: 'search_memory',
      description: 'Cherche.',
      risk: 'safe',
      schema: z.object({ query: z.string().min(2), limit: z.number().int().default(6) }),
      summarize: ({ query }) => `Chercher « ${query} ».`,
      execute: async (args) => {
        calls.push({ name: 'search_memory', args });
        return { ok: true, content: `trouvé pour ${args.query}` };
      },
    }),
    defineTool({
      name: 'clear_memory',
      description: 'Efface tout.',
      risk: 'confirm',
      category: 'apps',
      forceConfirm: true,
      schema: z.object({}),
      summarize: () => 'Effacer toute la mémoire.',
      execute: async () => {
        calls.push({ name: 'clear_memory', args: {} });
        return { ok: true, content: 'effacé' };
      },
    }),
    defineTool({
      name: 'other_tool',
      description: 'Autre.',
      risk: 'safe',
      schema: z.object({}),
      execute: async () => ({ ok: true, content: 'autre' }),
    }),
  ]);
  if (options.withStats !== false) {
    tools.register(
      defineTool({
        name: 'memory_stats',
        description: 'État.',
        risk: 'safe',
        schema: z.object({}),
        execute: async () => {
          calls.push({ name: 'memory_stats', args: {} });
          return { ok: true, content: '3 souvenirs' };
        },
      }),
    );
  }
  return tools;
}

const facade: ToolFacade = {
  name: 'memoire',
  description: 'Mémoire regroupée.',
  parameters: { type: 'object', properties: { question: { type: 'string' }, effacer: { type: 'boolean' } } },
  targets: ['search_memory', 'memory_stats', 'clear_memory'],
  resolve(args, has) {
    if (args.effacer === true) return { name: 'clear_memory', arguments: {} };
    if (typeof args.question === 'string' && args.question) return { name: 'search_memory', arguments: { query: args.question } };
    return has('memory_stats') ? { name: 'memory_stats', arguments: {} } : { error: 'Il manque « question ».' };
  },
  reverse(name, args) {
    if (name === 'search_memory' && typeof args.query === 'string') return { question: args.query };
    if (name === 'clear_memory') return { effacer: true };
    return null;
  },
};

const context = (confirm: (request: ConfirmationRequest) => boolean = () => true) => ({
  requestConfirmation: async (request: ConfirmationRequest) => confirm(request),
});

describe('TeamToolView', () => {
  it('catalogue de l’équipe : les outils couverts sortent, l’outil regroupé les remplace', () => {
    const base = manager([]);
    const view = new TeamToolView(base, [facade]);
    expect(view.schemas().map((schema) => schema.name)).toEqual(['other_tool', 'memoire']);
    expect(view.schemas().find((schema) => schema.name === 'memoire')?.description).toBe('Mémoire regroupée.');
    // Le gestionnaire d'origine (le chat sans chef d'orchestre) n'a pas bougé.
    expect(base.schemas().map((schema) => schema.name)).toEqual(['search_memory', 'clear_memory', 'other_tool', 'memory_stats']);
    expect(base.get('memoire')).toBeUndefined();
  });

  it('un outil regroupé sans aucun outil réel présent n’existe pas', () => {
    const view = new TeamToolView(new ToolManager(), [facade]);
    expect(view.schemas()).toEqual([]);
    expect(view.facade('memoire')).toBeUndefined();
  });

  it('l’appel est traduit et l’outil réel s’exécute : son nom au journal, ses valeurs par défaut', async () => {
    const calls: Array<{ name: string; args: unknown }> = [];
    const view = new TeamToolView(manager(calls), [facade]);
    const outcome = await view.execute({ id: 'c1', name: 'memoire', arguments: { question: 'mon garage' } }, context());
    expect(outcome).toMatchObject({ callId: 'c1', name: 'search_memory', status: 'ok', content: 'trouvé pour mon garage' });
    expect(calls).toEqual([{ name: 'search_memory', args: { query: 'mon garage', limit: 6 } }]);
  });

  it('la confirmation de l’outil réel reste : carte montrée, refus respecté', async () => {
    const calls: Array<{ name: string; args: unknown }> = [];
    const view = new TeamToolView(manager(calls), [facade]);
    const asked: ConfirmationRequest[] = [];
    const refused = await view.execute(
      { id: 'c2', name: 'memoire', arguments: { effacer: true } },
      context((request) => {
        asked.push(request);
        return false;
      }),
    );
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ toolName: 'clear_memory', callId: 'c2' });
    expect(refused.status).toBe('denied');
    expect(calls).toEqual([]);
    // Même avec la politique la plus souple : `forceConfirm` l'emporte.
    const again = await view.execute(
      { id: 'c3', name: 'memoire', arguments: { effacer: true } },
      { requestConfirmation: async () => true, policies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' } },
    );
    expect(again.status).toBe('ok');
    expect(calls).toEqual([{ name: 'clear_memory', args: {} }]);
  });

  it('paramètres insuffisants : une phrase d’erreur, rien n’est exécuté ni demandé', async () => {
    const calls: Array<{ name: string; args: unknown }> = [];
    const view = new TeamToolView(manager(calls, { withStats: false }), [facade]);
    const finished: ToolCallOutcome[] = [];
    const outcome = await view.execute(
      { id: 'c4', name: 'memoire', arguments: {} },
      context(() => {
        throw new Error('aucune carte attendue');
      }),
      { onFinish: (result) => finished.push(result) },
    );
    expect(outcome).toMatchObject({ name: 'memoire', status: 'error', decision: 'blocked', content: 'Il manque « question ».' });
    expect(finished).toEqual([outcome]);
    expect(calls).toEqual([]);
  });

  it('un outil non regroupé s’exécute comme avant', async () => {
    const view = new TeamToolView(manager([]), [facade]);
    const outcome = await view.execute({ id: 'c5', name: 'other_tool', arguments: {} }, context());
    expect(outcome).toMatchObject({ name: 'other_tool', status: 'ok', content: 'autre' });
  });

  it('resolveCall et viewCall : dans les deux sens ; le gestionnaire de base ne traduit rien', () => {
    const base = manager([]);
    const view = new TeamToolView(base, [facade]);
    expect(view.resolveCall({ id: 'x', name: 'memoire', arguments: { question: 'vélo' } })).toEqual({
      id: 'x',
      name: 'search_memory',
      arguments: { query: 'vélo' },
    });
    expect(view.viewCall('search_memory', { query: 'vélo' })).toEqual({ name: 'memoire', arguments: { question: 'vélo' } });
    expect(view.viewCall('other_tool', {})).toBeNull();
    const call = { id: 'y', name: 'search_memory', arguments: { query: 'vélo' } };
    expect(base.resolveCall(call)).toBe(call);
    expect(base.viewCall('search_memory', { query: 'vélo' })).toBeNull();
  });

  it('compose garde la vue : un outil ajouté pour le tour s’exécute, les outils regroupés restent', async () => {
    const view = new TeamToolView(manager([]), [facade]);
    const extra = defineTool({
      name: 'outil_du_tour',
      description: 'Pour ce tour.',
      risk: 'safe',
      schema: z.object({}),
      execute: async () => ({ ok: true, content: 'du tour' }),
    });
    const turn = view.compose(extra);
    expect(turn).toBeInstanceOf(TeamToolView);
    expect(turn.schemas().map((schema) => schema.name)).toEqual(['other_tool', 'outil_du_tour', 'memoire']);
    expect((await turn.execute({ id: 'c6', name: 'outil_du_tour', arguments: {} }, context())).content).toBe('du tour');
    expect(view.schemas().map((schema) => schema.name)).toEqual(['other_tool', 'memoire']);
  });

  it('les outils réels s’exécutent par le gestionnaire d’origine, même après `compose` ; pas ceux du tour', async () => {
    const base = manager([]);
    const passed: string[] = [];
    const real = base.execute.bind(base);
    base.execute = async (call, ctx, events) => {
      passed.push(call.name);
      return real(call, ctx, events);
    };
    const extra = defineTool({ name: 'outil_du_tour', description: 'Pour ce tour.', risk: 'safe', schema: z.object({}), execute: async () => ({ ok: true, content: 'du tour' }) });
    const turn = new TeamToolView(base, [facade]).compose(extra).compose();
    await turn.execute({ id: 'd1', name: 'memoire', arguments: { question: 'robot' } }, context());
    await turn.execute({ id: 'd2', name: 'other_tool', arguments: {} }, context());
    expect((await turn.execute({ id: 'd3', name: 'outil_du_tour', arguments: {} }, context())).content).toBe('du tour');
    expect(passed).toEqual(['search_memory', 'other_tool']);
  });

  it('même nom que l’outil réel : sa description d’équipe, son schéma d’origine', () => {
    const sameName: ToolFacade = {
      name: 'other_tool',
      description: 'DERNIER RECOURS.',
      targets: ['other_tool'],
      resolve: (args) => ({ name: 'other_tool', arguments: args }),
    };
    const base = manager([]);
    const view = new TeamToolView(base, [sameName]);
    const shown = view.schemas().filter((schema) => schema.name === 'other_tool');
    expect(shown).toHaveLength(1);
    expect(shown[0]!.description).toBe('DERNIER RECOURS.');
    expect(shown[0]!.parameters).toEqual(base.schemas().find((schema) => schema.name === 'other_tool')!.parameters);
  });
});
