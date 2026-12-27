import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { overwriteQuestion } from '../agent/overwriteGuard.js';
import { ToolManager, defineTool } from './manager.js';
import { ALREADY_READ, mayRepeat, TeamToolView, type ToolFacade } from './teamView.js';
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

describe('garde-fous du lot 2 bis', () => {
  function files(taken = true) {
    const calls: Record<string, unknown>[] = [];
    const base = new ToolManager().register(
      defineTool({
        name: 'move_file',
        description: 'Déplace.',
        risk: 'confirm',
        category: 'files',
        schema: z.object({ source: z.string(), destination: z.string(), overwrite: z.boolean().default(false) }),
        execute: async (input) => {
          calls.push(input);
          return taken && !input.overwrite
            ? { ok: false, content: 'existe déjà', ask: overwriteQuestion(input.destination) }
            : { ok: true, content: 'Déplacé.' };
        },
      }),
    );
    return { base, calls };
  }
  const move = (overwrite?: boolean) => ({
    id: 'm',
    name: 'move_file',
    arguments: { source: 'D:/notes.txt', destination: 'D:/Archives/notes.txt', ...(overwrite === undefined ? {} : { overwrite }) },
  });
  const never = { ...context(), categoryPolicies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' } as const };

  it('`overwrite: true` écrit par le modèle seul est ignoré, même quand la politique est « jamais »', async () => {
    const { base, calls } = files();
    const outcome = await new TeamToolView(base, [], { request: 'déplace notes.txt dans Archives' }).execute(move(true), never);
    expect(calls).toEqual([expect.objectContaining({ overwrite: false })]);
    expect(outcome).toMatchObject({ status: 'error', ask: { question: 'Un fichier notes.txt existe déjà dans Archives. Je le remplace ?' } });
  });

  it('demandé dans la phrase, ou accepté : il est suivi', async () => {
    for (const request of ['déplace notes.txt dans Archives et écrase l’ancien', 'déplace notes.txt dans Archives (précision : oui, remplace « notes.txt »)']) {
      const { base, calls } = files();
      expect(await new TeamToolView(base, [], { request }).execute(move(true), never), request).toMatchObject({ status: 'ok' });
      expect(calls).toHaveLength(1);
    }
    // La phrase le permet déjà : l'outil l'explique au modèle, aucune question n'est posée.
    const { base } = files();
    const first = await new TeamToolView(base, [], { request: 'déplace notes.txt dans Archives et écrase l’ancien' }).execute(move(), never);
    expect(first.status).toBe('error');
    expect(first.ask).toBeUndefined();
  });

  it('le même appel raté deux fois n’est plus exécuté ; un autre appel, ou une réussite entre-temps, repart de zéro', async () => {
    let count = 0;
    const base = new ToolManager().register(
      defineTool({
        name: 'open_application',
        description: 'Ouvre.',
        risk: 'safe',
        schema: z.object({ name: z.string(), extra: z.number().optional() }),
        execute: async ({ name }) => ((count += 1), name === 'word' ? { ok: true, content: 'ok' } : { ok: false, content: `Échec : ${name} introuvable.` }),
      }),
    );
    const view = new TeamToolView(base, []);
    const open = (args: Record<string, unknown>, tools = view) => tools.execute({ id: 'o', name: 'open_application', arguments: args }, context());
    await open({ name: 'zorglub', extra: 1 });
    await open({ extra: 1, name: 'zorglub' });
    expect(count).toBe(2);
    // Même appel, quel que soit l'ordre des paramètres, et même après `compose` (outils du tour).
    expect(await open({ name: 'zorglub', extra: 1 }, view.compose())).toMatchObject({ status: 'error', gaveUp: true, content: 'Échec : zorglub introuvable.' });
    expect(count).toBe(2);
    expect((await open({ name: 'autre' })).gaveUp).toBeUndefined();
    expect((await open({ name: 'word' })).status).toBe('ok');
    // Un autre tour (une autre vue) peut réessayer.
    expect((await open({ name: 'zorglub', extra: 1 }, new TeamToolView(base, []))).gaveUp).toBeUndefined();
  });
});

describe('une seule nouvelle tentative après un raté passager (§ 8)', () => {
  type Try = { ok: boolean; content: string; outcome?: ToolCallOutcome['outcome'] };
  function flaky(name: string, tries: Try[], risk: 'safe' | 'confirm' = 'safe') {
    let count = 0;
    const base = new ToolManager().register(
      defineTool({
        name,
        description: 'Capricieux.',
        risk,
        schema: z.object({}),
        execute: async () => tries[Math.min(count++, tries.length - 1)]!,
      }),
    );
    return { base, view: new TeamToolView(base, [], { repeatWaitMs: 0 }), count: () => count };
  }
  const missed: Try = { ok: false, content: 'Échec : SiteBlock ne répond pas.', outcome: 'recoverable' };

  it('le second essai réussit : une seule bulle, un résultat « ok », les deux essais au journal', async () => {
    const { view, count } = flaky('siteblock_start_focus', [missed, { ok: true, content: 'Concentration lancée.' }]);
    const finished: ToolCallOutcome[] = [];
    const progress: string[] = [];
    const outcome = await view.execute(
      { id: 'r1', name: 'siteblock_start_focus', arguments: {} },
      { ...context(), onProgress: (text) => progress.push(text) },
      { onFinish: (result) => finished.push(result) },
    );
    expect(count()).toBe(2);
    expect(outcome).toMatchObject({ status: 'ok', content: 'Concentration lancée.' });
    expect(outcome.technicalDetail).toContain('1er essai raté');
    expect(progress).toEqual(["Ça n'a pas marché, je réessaie une fois…"]);
  });

  it('deux ratés : on s’arrête là, et on le dit', async () => {
    const { view, count } = flaky('siteblock_start_focus', [missed]);
    const outcome = await view.execute({ id: 'r2', name: 'siteblock_start_focus', arguments: {} }, context());
    expect(count()).toBe(2);
    expect(outcome).toMatchObject({ status: 'error', content: "Échec : SiteBlock ne répond pas. J'ai essayé deux fois." });
  });

  it('jamais après une carte acceptée, jamais pour « suivant », jamais pour un raté définitif', async () => {
    const card = flaky('move_file', [missed], 'confirm');
    let asked = 0;
    await card.view.execute({ id: 'r3', name: 'move_file', arguments: {} }, context(() => ((asked += 1), true)));
    expect([asked, card.count()]).toEqual([1, 1]);
    const next = flaky('spotify_next', [missed]);
    await next.view.execute({ id: 'r4', name: 'spotify_next', arguments: {} }, context());
    expect(next.count()).toBe(1);
    const lost = flaky('open_application', [{ ok: false, content: 'Échec : introuvable.', outcome: 'definitive' }]);
    await lost.view.execute({ id: 'r5', name: 'open_application', arguments: {} }, context());
    expect(lost.count()).toBe(1);
  });

  it('un tour arrêté ne réessaie pas ; le chat sans chef d’orchestre non plus', async () => {
    const stopped = flaky('siteblock_start_focus', [missed]);
    const controller = new AbortController();
    controller.abort();
    await stopped.view.execute({ id: 'r6', name: 'siteblock_start_focus', arguments: {} }, { ...context(), signal: controller.signal });
    expect(stopped.count()).toBeLessThanOrEqual(1);
    const plain = flaky('siteblock_start_focus', [missed]);
    await plain.base.execute({ id: 'r7', name: 'siteblock_start_focus', arguments: {} }, context());
    expect(plain.count()).toBe(1);
  });

  it('mayRepeat : seulement un raté passager, sans carte', () => {
    const outcome = (over: Partial<ToolCallOutcome>): ToolCallOutcome => ({
      callId: 'x', name: 'take_screenshot', status: 'error', content: '', arguments: {}, decision: 'auto', durationMs: 1, outcome: 'recoverable', ...over,
    });
    expect(mayRepeat(outcome({}))).toBe(true);
    for (const over of [{ decision: 'approved' }, { status: 'ok' }, { outcome: 'definitive' }, { outcome: 'timeout' }, { outcome: 'cancelled' }, { name: 'generer_image' }, { name: 'rappels_ajouter' }] as const) {
      expect(mayRepeat(outcome(over as Partial<ToolCallOutcome>)), JSON.stringify(over)).toBe(false);
    }
  });
});

describe('un geste ou un nombre que l’utilisateur n’a pas demandé (lot 3c)', () => {
  function desk(copied = '') {
    const done: { name: string; args: Record<string, unknown> }[] = [];
    const tool = (name: string, shape: z.ZodRawShape, content: string, more: { risk?: 'confirm'; private?: boolean } = {}) =>
      defineTool({
        name,
        description: name,
        ...(more.risk ? { risk: 'confirm' as const, category: 'files' as const } : { risk: 'safe' as const }),
        schema: z.object(shape),
        execute: async (args) => {
          done.push({ name, args });
          return { ok: true, content, ...(more.private ? { private: true } : {}) };
        },
      });
    const base = new ToolManager().registerAll([
      tool('fichier_ecrire', { nom: z.string(), contenu: z.string() }, 'Fichier écrit.', { risk: 'confirm' }),
      tool('fichier_ouvrir', { chemin: z.string() }, 'Ouvert.'),
      tool('telephone_envoyer', { chemin: z.string() }, 'Envoyé.', { risk: 'confirm' }),
      tool('presse_papiers_lire', {}, copied, { private: true }),
    ]);
    return { base, done };
  }
  const call = (name: string, args: Record<string, unknown>) => ({ id: name, name, arguments: args });
  const never = { ...context(), categoryPolicies: { apps: 'never', files: 'never', capture: 'never', shell: 'always' } as const };

  it('« balance le pédéhef du devi sur mon tel » : rien d’écrit ni d’ouvert, aucune carte, l’envoi reste possible', async () => {
    const { base, done } = desk();
    const cards: ConfirmationRequest[] = [];
    const logged: ToolCallOutcome[] = [];
    const asks = { ...context(), requestConfirmation: async (request: ConfirmationRequest) => (cards.push(request), true) };
    const view = new TeamToolView(base, [], { request: 'balance le pédéhef du devi sur mon tel' });
    const events = { onFinish: (outcome: ToolCallOutcome) => void logged.push(outcome) };
    const written = await view.execute(call('fichier_ecrire', { nom: 'devi_balance.jpg', contenu: 'Solde total : 17 900,48 €' }), asks, events);
    expect(written).toMatchObject({ status: 'error', outcome: 'definitive', technicalDetail: 'pas demandé dans la phrase' });
    expect(written.content).toMatch(/^Échec : je n’ai pas écrit de fichier, la demande n’en parle pas\./);
    expect(await view.execute(call('fichier_ouvrir', { chemin: 'Documents/devi.pdf' }), asks, events)).toMatchObject({ status: 'error' });
    expect(cards).toEqual([]);
    expect(done).toEqual([]);
    expect(await view.execute(call('telephone_envoyer', { chemin: 'Documents/devis.pdf' }), asks, events)).toMatchObject({ status: 'ok' });
    expect(cards).toHaveLength(1);
    // Chaque appel arrêté est au journal, comme les autres.
    expect(logged.map((outcome) => [outcome.name, outcome.status])).toEqual([
      ['fichier_ecrire', 'error'],
      ['fichier_ouvrir', 'error'],
      ['telephone_envoyer', 'ok'],
    ]);
  });

  it('vaut aussi avec la politique « jamais de carte »', async () => {
    const { base, done } = desk();
    await new TeamToolView(base, [], { request: 'envoie la photo sur mon iPhone' }).execute(call('fichier_ecrire', { nom: 'a.txt', contenu: 'x' }), never);
    expect(done).toEqual([]);
  });

  it('un nombre inventé : refusé, le modèle peut recommencer avec les bons', async () => {
    const { base, done } = desk();
    const view = new TeamToolView(base, [], { request: 'écri moi un fichié texte avec les cote de la caisse, trente par vingt' });
    const wrong = await view.execute(call('fichier_ecrire', { nom: 'cotes.txt', contenu: 'X: 30\nY: 25' }), never);
    expect(wrong).toMatchObject({ status: 'error', technicalDetail: 'nombre absent de la demande' });
    expect(done).toEqual([]);
    expect(await view.execute(call('fichier_ecrire', { nom: 'cotes.txt', contenu: 'Caisse : 30 x 20' }), never)).toMatchObject({ status: 'ok' });
  });

  it('un nombre lu pendant le tour compte, même dans un texte privé, qui ne sort pas pour autant', async () => {
    const { base, done } = desk('Hauteur 45 mm');
    const view = new TeamToolView(base, [], { request: 'écris la cote de 30 et celle que j’ai copiée dans un fichier' });
    const write = call('fichier_ecrire', { nom: 'cotes.txt', contenu: '30 et 45' });
    expect(await view.execute(write, never)).toMatchObject({ status: 'error' });
    await view.execute(call('presse_papiers_lire', {}), never);
    expect(await view.execute(write, never)).toMatchObject({ status: 'ok' });
    expect(done.map(({ name }) => name)).toEqual(['presse_papiers_lire', 'fichier_ecrire']);
  });

  it('sans la phrase de l’utilisateur, rien ne change', async () => {
    const { base, done } = desk();
    await new TeamToolView(base, []).execute(call('fichier_ecrire', { nom: 'a.txt', contenu: '42' }), never);
    expect(done).toHaveLength(1);
  });

  it('une recherche déjà réussie n’est pas relancée ; une action qui change quelque chose permet de relire', async () => {
    const ran: string[] = [];
    const tool = (name: string) =>
      defineTool({ name, description: name, risk: 'safe', schema: z.object({ q: z.string().default('') }), execute: async ({ q }) => (ran.push(name), { ok: true, content: `${name} ${q} n° ${ran.length}` }) });
    const base = new ToolManager().registerAll(['web_search', 'read_file', 'create_folder', 'meteo_lire'].map(tool));
    const view = new TeamToolView(base, []);
    const run = (name: string, q = 'vis', tools = view) => tools.execute({ id: `${ran.length}`, name, arguments: { q } }, context());

    expect((await run('web_search')).content).toBe('web_search vis n° 1');
    const second = await run('web_search', 'vis', view.compose());
    expect(second.status).toBe('ok');
    // Redonné une fois (il a pu sortir du contexte), puis la remarque seule.
    expect(second.content).toBe(`${ALREADY_READ}\n\nweb_search vis n° 1`);
    expect((await run('web_search')).content).toBe(ALREADY_READ);
    expect(ran).toEqual(['web_search']);
    expect((await run('web_search', 'écrous')).content).toContain('écrous');

    await run('read_file');
    await run('create_folder');
    expect((await run('read_file')).content).not.toContain(ALREADY_READ);
    // Un relevé peut bouger : jamais retenu.
    await run('meteo_lire');
    expect((await run('meteo_lire')).content).not.toContain(ALREADY_READ);
    // Un autre tour relit.
    expect((await run('web_search', 'vis', new TeamToolView(base, []))).content).not.toContain(ALREADY_READ);
  });
});
