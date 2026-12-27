import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { teamToolView } from '../agent/teamFacades.js';
import { teamTurnSetup, turnFacts } from '../agent/teamTurn.js';
import { buildAuditEntry } from '../audit/log.js';
import { createMessage } from '../types.js';
import { defineTool, teamOnlyTools, ToolManager } from './manager.js';
import { toolFailure, toolSuccess } from './outcome.js';
import type { ToolContext, ToolTurn } from './types.js';

/**
 * Outils réservés aux équipes du chef d'orchestre (outils manquants, lot 3a). Le chat sans chef
 * d'orchestre compare son catalogue à des fichiers figés : ces outils n'y entrent jamais, et un
 * modèle qui devinerait leur nom n'obtiendrait rien.
 */
const seen: Array<ToolTurn | undefined> = [];
const plain = (name: string) =>
  defineTool({
    name,
    description: name,
    risk: 'safe',
    schema: z.object({ texte: z.string().default('') }),
    execute: async (_input, context) => {
      seen.push(context.turn);
      return toolSuccess(`${name} : https://exemple.fr/${name}`);
    },
  });
const secret = defineTool({
  name: 'essai_prive',
  description: 'essai',
  risk: 'safe',
  schema: z.object({ texte: z.string() }),
  auditArguments: ({ texte }) => ({ texte: `(${texte.length} caractères)` }),
  execute: async ({ texte }) => ({ ...toolSuccess(texte), private: true }),
});

function base(): ToolManager {
  return new ToolManager().registerAll([plain('read_file'), plain('get_system_info'), ...teamOnlyTools([plain('essai_equipe'), secret])]);
}
const context: ToolContext = { requestConfirmation: async () => true };
const call = (name: string, args: Record<string, unknown> = {}) => ({ id: name, name, arguments: args });

describe('outils réservés aux équipes', () => {
  it('jamais dans le catalogue du chat, présents dans celui des équipes', () => {
    const manager = base();
    expect(manager.schemas().map((tool) => tool.name)).toEqual(['read_file', 'get_system_info']);
    expect(manager.teamSchemas().map((tool) => tool.name)).toEqual(['read_file', 'get_system_info', 'essai_equipe', 'essai_prive']);
    expect(teamToolView(manager).schemas().map((tool) => tool.name)).toContain('essai_equipe');
  });

  it('appelé hors d’une équipe : inconnu, rien n’est exécuté', async () => {
    seen.length = 0;
    const outcome = await base().execute(call('essai_equipe'), context);
    expect(outcome).toMatchObject({ status: 'error' });
    expect(outcome.content).toContain('essai_equipe');
    expect(seen).toEqual([]);
  });

  it('la vue d’équipe donne le tour : la phrase, le lieu, la dernière réponse, ce qui a été lu', async () => {
    seen.length = 0;
    const view = teamToolView(base(), 'fichiers', { request: 'ouvre le site', turn: { place: 'telephone', lastReply: 'Voilà.', read: ['avant'] } });
    await view.execute(call('read_file'), context);
    await view.execute(call('essai_equipe'), context);
    expect(seen[1]).toEqual({
      request: 'ouvre le site',
      place: 'telephone',
      lastReply: 'Voilà.',
      read: ['avant', 'read_file : https://exemple.fr/read_file', 'essai_equipe : https://exemple.fr/essai_equipe'],
    });
    // Sans précision : la fenêtre, et rien d'inventé.
    seen.length = 0;
    await teamToolView(base()).execute(call('essai_equipe'), context);
    expect(seen[0]).toMatchObject({ request: '', place: 'fenetre', lastReply: '' });
  });

  it('ce qui a été lu suit la demande quand elle passe d’une équipe à l’autre par `compose`', async () => {
    seen.length = 0;
    const view = teamToolView(base(), 'web', { request: 'x' });
    await view.compose().execute(call('read_file'), context);
    await view.compose().execute(call('essai_equipe'), context);
    expect(seen[1]!.read[0]).toContain('read_file');
  });

  it('contenu privé : le modèle le reçoit, le journal non, et il n’est pas gardé comme « lu »', async () => {
    seen.length = 0;
    const view = teamToolView(base(), 'pc', { request: 'x' });
    const outcome = await view.execute(call('essai_prive', { texte: 'mot de passe Zorglub' }), context);
    expect(outcome).toMatchObject({ status: 'ok', content: 'mot de passe Zorglub', private: true });
    expect(JSON.stringify(buildAuditEntry(outcome))).not.toContain('Zorglub');
    expect(outcome.arguments).toEqual({ texte: '(20 caractères)' });
    await view.execute(call('essai_equipe'), context);
    expect(JSON.stringify(seen)).not.toContain('Zorglub');
  });

  it('un journal de paramètres qui échoue ne laisse rien passer', async () => {
    const broken = defineTool({
      name: 'essai_casse',
      description: 'essai',
      risk: 'safe',
      schema: z.object({ texte: z.string() }),
      auditArguments: () => {
        throw new Error('raté');
      },
      execute: async () => toolFailure('definitive', 'Échec.', 'x'),
    });
    const outcome = await new ToolManager().registerAll([broken]).execute(call('essai_casse', { texte: 'secret' }), context);
    expect(outcome.arguments).toEqual({});
  });

  it('teamTurnSetup : l’outil n’est là que pour une équipe qui l’a dans sa liste', () => {
    const manager = new ToolManager().registerAll([plain('read_file'), ...teamOnlyTools([plain('fichier_ecrire')])]);
    const setup = teamTurnSetup(manager, { team: 'fichiers', index: 0, last: false }, [], [], { request: 'écris' });
    expect(setup.allowed('fichier_ecrire')).toBe(true);
    const other = teamTurnSetup(manager, { team: 'musique', index: 0, last: false }, [], [], { request: 'écris' });
    expect(other.allowed('fichier_ecrire')).toBe(false);
  });
});

describe('turnFacts : ce que les échanges d’avant ont donné', () => {
  const tool = (content: string, extra = {}) => createMessage('tool', content, { toolName: 'web_search', toolStatus: 'ok', ...extra });
  it('la dernière réponse, et les résultats des trois derniers échanges', () => {
    const history = [
      createMessage('user', 'trop vieux'),
      tool('https://vieux.fr'),
      createMessage('user', 'un'),
      tool('https://un.fr'),
      createMessage('assistant', 'Un.'),
      createMessage('user', 'deux'),
      tool('raté', { toolStatus: 'error' }),
      createMessage('user', 'trois'),
      tool('presse-papiers', { private: true }),
      createMessage('assistant', 'Trois.'),
      createMessage('assistant', '', { toolCalls: [] }),
    ];
    // `before` : les trois dernières demandes (« Et à Lille ? » après une question de météo).
    expect(turnFacts(history)).toEqual({ lastReply: 'Trois.', read: ['https://un.fr'], before: ['un', 'deux', 'trois'], history });
    expect(turnFacts([])).toEqual({ lastReply: '', read: [], before: [], history: [] });
  });
});
