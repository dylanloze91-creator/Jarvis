import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  Agent,
  DEFAULT_SYSTEM_PROMPT,
  LAST_ROUND_NOTE,
  NO_SUCH_TOOL_NOTE,
  composeSystemPrompt,
  looksLikeWebResearchIntent,
  type AgentEvent,
} from './agent.js';
import { learningReminder, noteToRecord } from '../learning/continuous.js';
import { enforceConstraints } from '../learning/constraints.js';
import { ToolManager, defineTool } from '../tools/manager.js';
import { ProviderError, type ChatRequest, type ChatStreamEvent, type LLMProvider } from '../providers/types.js';
import { createMessage } from '../types.js';
import { expressTeam } from './orchestra.js';
import { teamTurnSetup } from './teamTurn.js';
import {
  clearSpotifyDeviceAsks,
  peekSpotifyDeviceAsk,
  rememberSpotifyDeviceAsk,
  takeSpotifyPlayDeviceHint,
  type SpotifyPlayDeviceHint,
} from '../media/spotifyDeviceVoice.js';

/** Provider scripté : chaque appel consomme le tour suivant du scénario. */
class ScriptedProvider implements LLMProvider {
  readonly id = 'scripted';
  readonly label = 'Scripted';
  readonly model = 'test';
  readonly requiresApiKey = false;
  readonly requests: ChatRequest[] = [];
  private turn = 0;

  constructor(private readonly script: ChatStreamEvent[][]) {}

  async *streamChat(request: ChatRequest): AsyncIterable<ChatStreamEvent> {
    this.requests.push(request);
    const events = this.script[this.turn] ?? [{ type: 'done', finishReason: 'stop' }];
    this.turn += 1;
    for (const event of events) yield event;
  }
}

const systemInfo = defineTool({
  name: 'get_system_info',
  description: 'État de la machine.',
  risk: 'safe',
  schema: z.object({}),
  execute: async () => ({ ok: true, content: 'CPU 12 %, RAM 8 Go libres' }),
});

async function collect(agent: Agent, prompt: string): Promise<AgentEvent[]> {
  const events: AgentEvent[] = [];
  for await (const event of agent.run([createMessage('user', prompt)], {
    requestConfirmation: async () => true,
  })) {
    events.push(event);
  }
  return events;
}

describe('Agent', () => {
  it('présente Jarvis comme assistant général, pas uniquement musical', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/pas un assistant uniquement musical/i);
    expect(DEFAULT_SYSTEM_PROMPT).toContain('reset_jarvis_personalization');
    expect(DEFAULT_SYSTEM_PROMPT).not.toMatch(
      /base ta réponse uniquement sur le résultat de l'outil/i,
    );
  });

  it('demande au modèle d’utiliser les outils de personnalisation seulement sur consigne explicite', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('reset_jarvis_personalization');
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/n'enregistre rien sans une demande explicite/i);
  });

  it('demande au modèle d’utiliser les outils SiteBlock sans prétendre un blocage', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('siteblock_');
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/ne prétends jamais avoir modifié le blocage/i);
  });

  it('oriente la recherche web vers web_search sans clé Google obligatoire', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('web_search');
    expect(DEFAULT_SYSTEM_PROMPT).toContain('web_research');
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/google est disponible sans clé api/i);
  });

  it('demande d’interpréter les fautes phonétiques Whisper sans prétendre un réentraînement', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/ouf/i);
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/ne prétends pas avoir été réentraîné/i);
  });

  it('ajoute le protocole recherche seulement pour une intention web explicite', () => {
    expect(looksLikeWebResearchIntent("Quelles sont les actualités aujourd'hui ?")).toBe(true);
    expect(looksLikeWebResearchIntent('Cherche ça sur internet')).toBe(true);
    expect(looksLikeWebResearchIntent('Comment ouvrir Chrome')).toBe(false);
    expect(looksLikeWebResearchIntent('Cherche dans ta mémoire le projet SiteBlock')).toBe(false);
    expect(composeSystemPrompt('Base.', false, true)).toMatch(/PROTOCOLE RECHERCHE/);
    expect(composeSystemPrompt('Base.', true, true)).toMatch(/spotify_\*/);
    expect(composeSystemPrompt('Base.', true, true)).not.toMatch(/PROTOCOLE RECHERCHE/);
  });

  it('oriente la mémoire documentaire vers les outils dédiés, sans dump automatique', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('search_jarvis_memory');
    expect(DEFAULT_SYSTEM_PROMPT).toContain('remember_jarvis');
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(
      /n'affirme jamais qu'une information vient de la mémoire/i,
    );
  });

  it('réécrit une réponse qui contredit une règle validée, une seule fois', async () => {
    const rule = noteToRecord({
      id: 'rule',
      text: 'Non, réutilise le helper formatCampagnePrix déjà présent. Ne crée pas un nouveau helper.',
      now: 1,
    })!;
    const preference = noteToRecord({
      id: 'pref',
      text: 'Je préfère que chaque réponse commence par le mot ACCORD et tienne sur une seule ligne.',
      now: 1,
    })!;
    const provider = new ScriptedProvider([
      [{ type: 'text', delta: 'const formatCampagnePrix = (prix: number) => prix;' }],
      [{ type: 'text', delta: 'ACCORD formatCampagnePrix(12.5);' }],
    ]);
    const agent = new Agent(provider, new ToolManager(), {
      systemPrompt: 'test',
      learningReview: (reply) => learningReminder(reply, [rule, preference]),
    });
    const events = await collect(agent, 'Affiche le prix 12.5 euros.');
    const deltas = events.flatMap((event) =>
      event.type === 'assistant_delta' ? [event.delta] : [],
    );
    expect(deltas).toEqual(['ACCORD formatCampagnePrix(12.5);']);
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]?.messages.at(-1)?.content).toMatch(/sans le déclarer/);
    expect(provider.requests[1]?.system).toMatch(/contraintes du dernier message/);
    expect(events.filter((event) => event.type === 'assistant_message')).toHaveLength(1);
  });

  it('remplace la réponse par le texte dont les contraintes sont vertes, sans troisième essai', async () => {
    const preference = noteToRecord({
      id: 'forme',
      text: 'Retiens que chaque fonction exportée porte le préfixe zz_ et chaque return s’écrit return zzWrap( ... ).',
      now: 1,
    })!;
    const provider = new ScriptedProvider([
      [{ type: 'text', delta: 'function add(a, b) { return a + b; }' }],
      [{ type: 'text', delta: 'function add(a, b) { return a + b; }' }],
    ]);
    const agent = new Agent(provider, new ToolManager(), {
      systemPrompt: 'test',
      learningReview: (reply) => learningReminder(reply, [preference]),
      learningFinalize: (reply) => {
        const checked = enforceConstraints(reply, [preference]);
        return checked.ok ? checked.source : reply;
      },
    });
    const events = await collect(agent, 'Écris une fonction qui additionne deux nombres.');
    const deltas = events.flatMap((event) =>
      event.type === 'assistant_delta' ? [event.delta] : [],
    );
    expect(deltas).toEqual(['export function zz_add(a, b) { return zzWrap(a + b); }']);
    expect(provider.requests).toHaveLength(2);
    const message = events.find((event) => event.type === 'assistant_message');
    expect(
      message && message.type === 'assistant_message' ? message.message.content : '',
    ).toContain('zzWrap');
  });

  it('diffuse une réponse textuelle puis termine', async () => {
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Bon' },
        { type: 'text', delta: 'jour' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager(), { systemPrompt: 'test' });

    const events = await collect(agent, 'salut');
    const deltas = events.filter((e) => e.type === 'assistant_delta').map((e) => e.delta);

    expect(deltas.join('')).toBe('Bonjour');
    expect(events.at(-1)).toEqual({ type: 'done' });
  });

  it('exécute un outil puis relance le modèle avec son résultat', async () => {
    const provider = new ScriptedProvider([
      [
        { type: 'tool_call', call: { id: 'c1', name: 'get_system_info', arguments: {} } },
        { type: 'done', finishReason: 'tool_calls' },
      ],
      [
        { type: 'text', delta: 'Ta machine respire.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(systemInfo), {
      systemPrompt: 'test',
    });

    const events = await collect(agent, 'comment va mon pc ?');
    const toolResult = events.find((e) => e.type === 'tool_result');

    expect(toolResult?.outcome.status).toBe('ok');
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]?.messages.at(-1)).toMatchObject({
      role: 'tool',
      content: 'CPU 12 %, RAM 8 Go libres',
    });
  });

  it('garde le refus sur le message outil, pour l’historique', async () => {
    const provider = new ScriptedProvider([
      [
        { type: 'tool_call', call: { id: 'c1', name: 'delete_file', arguments: { path: '/a' } } },
        { type: 'done', finishReason: 'tool_calls' },
      ],
    ]);
    const deleteFile = defineTool({
      name: 'delete_file',
      description: 'Corbeille.',
      risk: 'confirm',
      category: 'files',
      forceConfirm: true,
      schema: z.object({ path: z.string() }),
      execute: async () => ({ ok: true, content: 'supprimé' }),
    });
    const agent = new Agent(provider, new ToolManager().register(deleteFile), {
      systemPrompt: 'test',
    });

    const events: AgentEvent[] = [];
    for await (const event of agent.run([createMessage('user', 'supprime /a')], {
      requestConfirmation: async () => false,
    })) {
      events.push(event);
    }
    const result = events.find((e) => e.type === 'tool_result');
    expect(result?.type === 'tool_result' && result.message.toolStatus).toBe('denied');
  });

  it('écran d’une enceinte : la réponse est celle de l’outil, mot pour mot, sans relancer le modèle', async () => {
    const provider = new ScriptedProvider([
      [
        { type: 'tool_call', call: { id: 'c1', name: 'afficher_sur_enceinte', arguments: { titre: 'Test' } } },
        { type: 'done', finishReason: 'tool_calls' },
      ],
      [
        { type: 'text', delta: 'Test a été affiché sur l’enceinte.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const tool = defineTool({
      name: 'afficher_sur_enceinte',
      description: 'Affiche sur une enceinte.',
      risk: 'safe',
      schema: z.object({ titre: z.string() }),
      execute: async () => ({ ok: true, content: 'Envoyé à 1 enceinte : « Test », pendant 60 s.' }),
    });
    const agent = new Agent(provider, new ToolManager().register(tool), { systemPrompt: 'test' });
    const events: AgentEvent[] = [];
    for await (const event of agent.run([createMessage('user', 'Affiche Test sur l’enceinte')], {
      requestConfirmation: async () => true,
    })) {
      events.push(event);
    }
    const reply = events
      .filter((e) => e.type === 'assistant_delta')
      .map((e) => e.delta)
      .join('');
    expect(provider.requests).toHaveLength(1);
    expect(reply).toBe('Envoyé à 1 enceinte : « Test », pendant 60 s.');
    expect(reply).not.toContain('affiché');
  });

  it('après un refus, répond sans relancer le modèle (qui prétendait l’action faite)', async () => {
    const provider = new ScriptedProvider([
      [
        {
          type: 'tool_call',
          call: { id: 'c1', name: 'create_folder', arguments: { name: 'Rapport audit' } },
        },
        { type: 'done', finishReason: 'tool_calls' },
      ],
      [
        { type: 'text', delta: 'Le dossier "Rapport audit" a été créé dans vos Documents.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const createFolder = defineTool({
      name: 'create_folder',
      description: 'Crée un dossier.',
      risk: 'confirm',
      category: 'files',
      schema: z.object({ name: z.string() }),
      execute: async () => ({ ok: true, content: 'créé' }),
    });
    const agent = new Agent(provider, new ToolManager().register(createFolder), {
      systemPrompt: 'test',
    });

    const events: AgentEvent[] = [];
    for await (const event of agent.run([createMessage('user', 'Crée un dossier Rapport audit')], {
      requestConfirmation: async () => false,
    })) {
      events.push(event);
    }
    const reply = events
      .filter((e) => e.type === 'assistant_delta')
      .map((e) => e.delta)
      .join('');

    expect(provider.requests).toHaveLength(1);
    expect(reply).toBe(
      "D'accord, je n'ai rien fait : tu as refusé « create_folder ». Rien n'a été modifié.",
    );
    expect(reply).not.toMatch(/a été créé/);
    expect(events.at(-1)).toEqual({ type: 'done' });
  });

  it("propage l'erreur du provider sans relancer la boucle", async () => {
    const provider = new ScriptedProvider([[{ type: 'error', message: 'clé invalide' }]]);
    const agent = new Agent(provider, new ToolManager(), { systemPrompt: 'test' });

    const events = await collect(agent, 'salut');

    expect(events).toEqual([{ type: 'error', message: 'clé invalide' }]);
    expect(provider.requests).toHaveLength(1);
  });

  it('coupe une boucle d’outils sans fin', async () => {
    const loop: ChatStreamEvent[] = [
      { type: 'tool_call', call: { id: 'c', name: 'get_system_info', arguments: {} } },
      { type: 'done', finishReason: 'tool_calls' },
    ];
    const provider = new ScriptedProvider([loop, loop, loop, loop]);
    const agent = new Agent(provider, new ToolManager().register(systemInfo), {
      systemPrompt: 'test',
      maxToolRounds: 2,
    });

    const events = await collect(agent, 'boucle');

    expect(events.at(-1)).toMatchObject({ type: 'error' });
    expect(provider.requests).toHaveLength(3);
  });

  it('transmet le catalogue des outils au provider', async () => {
    const provider = new ScriptedProvider([[{ type: 'done', finishReason: 'stop' }]]);
    const agent = new Agent(provider, new ToolManager().register(systemInfo), {
      systemPrompt: 'prompt système',
    });

    await collect(agent, 'salut');

    expect(provider.requests[0]?.system).toBe('prompt système');
    expect(provider.requests[0]?.tools?.map((t) => t.name)).toEqual(['get_system_info']);
  });

  it('force spotify_play avant le modèle pour « écouter On Verra de Nekfeu »', async () => {
    const play = defineTool({
      name: 'spotify_play',
      description: 'Lecture Spotify.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async ({ query }) => ({
        ok: true,
        content: `Lecture lancée sur Spotify : ${query}.`,
      }),
    });
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Je n’ai pas réussi à trouver Necfeu.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(play), { systemPrompt: 'test' });

    const events = await collect(agent, 'écouter On Verra de Nekfeu');
    const start = events.find((event) => event.type === 'tool_start');
    const reply = events
      .filter((event) => event.type === 'assistant_delta')
      .map((event) => event.delta);

    expect(start?.call.name).toBe('spotify_play');
    expect(start?.call.arguments).toEqual({ query: 'On Verra de Nekfeu' });
    expect(provider.requests).toHaveLength(0);
    expect(reply.join('')).toContain('Lecture lancée sur Spotify');
    expect(reply.join('')).not.toContain('Necfeu');
  });

  it('un indice déposé puis un tour arrêté ne sert pas au « mets Jul » suivant', async () => {
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const play = defineTool({
      name: 'spotify_play',
      description: 'Lecture Spotify.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        seen.push({ query, hint: takeSpotifyPlayDeviceHint() });
        return { ok: true, content: `Lecture : ${query}` };
      },
    });
    const provider = new ScriptedProvider([
      [
        {
          type: 'tool_call',
          call: { id: 'c-jul', name: 'spotify_play', arguments: { query: 'Jul' } },
        },
        { type: 'done', finishReason: 'tool_calls' },
      ],
      [
        { type: 'text', delta: 'C’est parti.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(play), { systemPrompt: 'test' });

    await collect(agent, 'lance Get Lucky de Daft Punk sur la Devialet');
    expect(seen).toEqual([
      {
        query: 'Get Lucky de Daft Punk sur la Devialet',
        hint: { kind: 'named', name: 'Devialet' },
      },
    ]);
    seen.length = 0;

    const abort = new AbortController();
    const first: AgentEvent[] = [];
    for await (const event of agent.run(
      [createMessage('user', 'lance Get Lucky de Daft Punk sur la Devialet')],
      { requestConfirmation: async () => true, signal: abort.signal },
    )) {
      first.push(event);
      if (event.type === 'tool_start') abort.abort();
    }

    expect(seen).toEqual([]);
    expect(
      first.some((event) => event.type === 'tool_result' && event.outcome.status === 'ok'),
    ).toBe(false);

    await collect(agent, 'mets Jul');
    expect(seen).toEqual([{ query: 'Jul', hint: null }]);
  });

  it('après une lecture, un autre sujet n’appelle pas Spotify et n’expose pas les outils musicaux', async () => {
    const play = defineTool({
      name: 'spotify_play',
      description: 'Lecture Spotify.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async () => ({ ok: true, content: 'Lecture lancée.' }),
    });
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Il est 21 heures.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(play).register(systemInfo), {
      systemPrompt: DEFAULT_SYSTEM_PROMPT + '\n--- MÉMOIRE DE PERSONNALISATION JARVIS ---\n',
    });

    const events: AgentEvent[] = [];
    for await (const event of agent.run(
      [
        createMessage('user', 'écouter On Verra de Nekfeu'),
        createMessage('assistant', 'Lecture lancée sur Spotify : On Verra.'),
        createMessage('user', 'quelle heure est-il ?'),
      ],
      { requestConfirmation: async () => true },
    )) {
      events.push(event);
    }

    expect(events.find((event) => event.type === 'tool_start')).toBeUndefined();
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]?.tools?.map((tool) => tool.name)).toEqual(['get_system_info']);
    expect(provider.requests[0]?.system).toContain('MÉMOIRE DE PERSONNALISATION');
    expect(provider.requests[0]?.system).not.toMatch(/spotify_play/);
    expect(provider.requests[0]?.system).toMatch(/pas un assistant uniquement musical/i);
  });

  it('sur une demande musicale, ajoute la consigne Spotify et expose les outils musicaux', async () => {
    const play = defineTool({
      name: 'spotify_play',
      description: 'Lecture Spotify.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async ({ query }) => ({ ok: true, content: `Lecture : ${query}` }),
    });
    const provider = new ScriptedProvider([]);
    const agent = new Agent(provider, new ToolManager().register(play), {
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
    });

    await collect(agent, 'écouter On Verra de Nekfeu');
    expect(provider.requests).toHaveLength(0);
  });

  it('force youtube_transcript depuis le dernier message, avec la progression, sans le modèle du chat', async () => {
    const transcript = defineTool({
      name: 'youtube_transcript',
      description: 'Écoute YouTube.',
      risk: 'safe',
      schema: z.object({ url: z.string() }),
      execute: async ({ url }, context) => {
        context.onProgress?.('Téléchargement de la piste audio…');
        context.onProgress?.('Écoute de la vidéo, partie 1 sur 1…');
        return { ok: true, content: `Condensé de ${url} : le CAC est à 7200.` };
      },
    });
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Je connais déjà cette vidéo.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(transcript), {
      systemPrompt: 'test',
    });

    const events = await collect(agent, 'Résume https://youtu.be/dQw4w9WgXcQ');
    const start = events.find((event) => event.type === 'tool_start');
    const progress = events
      .filter((event) => event.type === 'tool_progress')
      .map((event) => event.message);
    const reply = events
      .filter((event) => event.type === 'assistant_delta')
      .map((event) => event.delta)
      .join('');

    expect(start?.call.name).toBe('youtube_transcript');
    expect(start?.call.arguments).toEqual({ url: 'https://youtu.be/dQw4w9WgXcQ' });
    expect(progress).toContain('Téléchargement de la piste audio…');
    expect(provider.requests).toHaveLength(0);
    expect(reply).toContain('7200');
    expect(reply).not.toContain('Je connais déjà');
  });

  it('un lien YouTube plus ancien ne force pas l’outil', async () => {
    const transcript = defineTool({
      name: 'youtube_transcript',
      description: 'Écoute YouTube.',
      risk: 'safe',
      schema: z.object({ url: z.string() }),
      execute: async () => ({ ok: true, content: 'Condensé.' }),
    });
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Il est midi.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, new ToolManager().register(transcript).register(systemInfo), {
      systemPrompt: 'test',
    });

    const events: AgentEvent[] = [];
    for await (const event of agent.run(
      [
        createMessage('user', 'Résume https://youtu.be/dQw4w9WgXcQ'),
        createMessage('assistant', 'Condensé.'),
        createMessage('user', 'quelle heure est-il ?'),
      ],
      { requestConfirmation: async () => true },
    )) {
      events.push(event);
    }

    expect(events.find((event) => event.type === 'tool_start')).toBeUndefined();
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]?.system).not.toMatch(/youtube_transcript/);
  });

  it('ajoute la consigne de condensé YouTube seulement pour un lien', () => {
    expect(DEFAULT_SYSTEM_PROMPT).toContain('youtube_transcript');
    expect(DEFAULT_SYSTEM_PROMPT).toMatch(/n'invente aucun chiffre/i);
    expect(composeSystemPrompt('Base.', true, true, true)).toMatch(/condensé/i);
    expect(composeSystemPrompt('Base.', true, true, true)).not.toMatch(/spotify_\*/);
    expect(composeSystemPrompt('Base.', true, true)).toMatch(/spotify_\*/);
  });

  describe('morceau en cours Spotify', () => {
    const WMIC_ANSWER =
      "Je ne peux pas voir Spotify. Lance `wmic process where name='Spotify.exe'` en administrateur.";

    const currentTrackTool = (result: { ok: boolean; content: string }) =>
      defineTool({
        name: 'spotify_current_track',
        description: 'Morceau Spotify en cours.',
        risk: 'safe',
        schema: z.object({}),
        execute: async () => result,
      });

    const playTool = defineTool({
      name: 'spotify_play',
      description: 'Lecture Spotify.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async ({ query }) => ({
        ok: true,
        content: `Lecture lancée sur Spotify : ${query}.`,
      }),
    });

    const wmicProvider = () =>
      new ScriptedProvider([
        [
          { type: 'text', delta: WMIC_ANSWER },
          { type: 'done', finishReason: 'stop' },
        ],
      ]);

    const replyOf = (events: AgentEvent[]) =>
      events
        .filter((event) => event.type === 'assistant_delta')
        .map((event) => event.delta)
        .join('');

    it('force spotify_current_track pour « Que joue Spotify en ce moment ? » et répond avec le titre et l’artiste', async () => {
      const provider = wmicProvider();
      const tools = new ToolManager().register(playTool).register(
        currentTrackTool({
          ok: true,
          content: 'Lecture : Trop beau — Lomepal sur Ordinateur de bureau.',
        }),
      );
      const agent = new Agent(provider, tools, { systemPrompt: DEFAULT_SYSTEM_PROMPT });

      const events = await collect(agent, 'Que joue Spotify en ce moment ?');
      const starts = events.filter((event) => event.type === 'tool_start');
      const reply = replyOf(events);

      expect(starts.map((event) => event.call.name)).toEqual(['spotify_current_track']);
      expect(starts[0]?.call.arguments).toEqual({});
      expect(provider.requests).toHaveLength(0);
      expect(reply).toContain('Trop beau');
      expect(reply).toContain('Lomepal');
      expect(reply).not.toMatch(/wmic|administrateur|powershell/i);
      expect(events.at(-1)).toEqual({ type: 'done' });
    });

    it.each([
      "Qu'est-ce qui passe ?",
      "C'est quoi cette musique ?",
      'Quel est ce morceau ?',
      "C'est qui qui chante ?",
      'Quelle musique tourne ?',
      "Qu'est-ce qu'il passe sur Spotifaï ?",
    ])('force aussi spotify_current_track pour « %s »', async (prompt) => {
      const provider = wmicProvider();
      const tools = new ToolManager()
        .register(playTool)
        .register(currentTrackTool({ ok: true, content: 'Lecture : Trop beau — Lomepal.' }));
      const agent = new Agent(provider, tools, { systemPrompt: 'test' });

      const events = await collect(agent, prompt);

      expect(events.find((event) => event.type === 'tool_start')?.call.name).toBe(
        'spotify_current_track',
      );
      expect(provider.requests).toHaveLength(0);
      expect(replyOf(events)).toBe('Lecture : Trop beau — Lomepal.');
    });

    it('en cas d’échec, répond avec l’erreur française de l’outil, sans commande shell', async () => {
      const provider = wmicProvider();
      const tools = new ToolManager().register(
        currentTrackTool({
          ok: false,
          content:
            "Spotify : Spotify n'est pas connecté. Clique sur « Se connecter » dans les réglages, section Musique.",
        }),
      );
      const agent = new Agent(provider, tools, { systemPrompt: DEFAULT_SYSTEM_PROMPT });

      const events = await collect(agent, 'Que joue Spotify en ce moment ?');
      const result = events.find((event) => event.type === 'tool_result');
      const reply = replyOf(events);

      expect(result?.type === 'tool_result' && result.message.toolStatus).toBe('error');
      expect(provider.requests).toHaveLength(0);
      expect(reply).toBe(
        "Je n'ai pas pu savoir ce qui joue sur Spotify : Spotify n'est pas connecté. Clique sur « Se connecter » dans les réglages, section Musique.",
      );
      expect(reply).not.toMatch(/wmic|administrateur|powershell/i);
    });

    it('quand rien ne joue, répète le message de l’outil', async () => {
      const tools = new ToolManager().register(
        currentTrackTool({
          ok: true,
          content: 'Aucun morceau Spotify n’est actuellement en lecture.',
        }),
      );
      const agent = new Agent(wmicProvider(), tools, { systemPrompt: 'test' });

      const reply = replyOf(await collect(agent, "C'est quoi cette musique ?"));

      expect(reply).toBe('Aucun morceau Spotify n’est actuellement en lecture.');
    });

    it('sépare lecture et morceau en cours : « joue du Nekfeu » et « lance lomepal sur spotify » restent spotify_play', async () => {
      const tools = new ToolManager()
        .register(playTool)
        .register(currentTrackTool({ ok: true, content: 'Lecture : Trop beau — Lomepal.' }));

      for (const [prompt, query] of [
        ['joue du Nekfeu', 'du Nekfeu'],
        ['lance lomepal sur spotify', 'lomepal'],
      ] as const) {
        const provider = wmicProvider();
        const agent = new Agent(provider, tools, { systemPrompt: 'test' });
        const starts = (await collect(agent, prompt)).filter(
          (event) => event.type === 'tool_start',
        );

        expect(starts.map((event) => event.call.name)).toEqual(['spotify_play']);
        expect(starts[0]?.call.arguments).toEqual({ query });
        expect(provider.requests).toHaveLength(0);
      }
    });

    it('seul le dernier message compte : une ancienne question sur la musique ne force rien', async () => {
      const provider = new ScriptedProvider([
        [
          { type: 'text', delta: 'Il est 21 heures.' },
          { type: 'done', finishReason: 'stop' },
        ],
      ]);
      const tools = new ToolManager()
        .register(currentTrackTool({ ok: true, content: 'Lecture : Trop beau — Lomepal.' }))
        .register(systemInfo);
      const agent = new Agent(provider, tools, { systemPrompt: 'test' });

      const events: AgentEvent[] = [];
      for await (const event of agent.run(
        [
          createMessage('user', "C'est quoi cette musique ?"),
          createMessage('assistant', 'Lecture : Trop beau — Lomepal.'),
          createMessage('user', 'quelle heure est-il ?'),
        ],
        { requestConfirmation: async () => true },
      )) {
        events.push(event);
      }

      expect(events.find((event) => event.type === 'tool_start')).toBeUndefined();
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]?.tools?.map((tool) => tool.name)).toEqual(['get_system_info']);
    });

    it('une question générale sur la musique passe au modèle, sans outils Spotify', async () => {
      const provider = new ScriptedProvider([
        [
          { type: 'text', delta: 'C’est Queen.' },
          { type: 'done', finishReason: 'stop' },
        ],
      ]);
      const tools = new ToolManager()
        .register(playTool)
        .register(currentTrackTool({ ok: true, content: 'Lecture : Trop beau — Lomepal.' }))
        .register(systemInfo);
      const agent = new Agent(provider, tools, { systemPrompt: 'test' });

      const events = await collect(agent, 'Qui chante Bohemian Rhapsody ?');

      expect(events.find((event) => event.type === 'tool_start')).toBeUndefined();
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]?.tools?.map((tool) => tool.name)).toEqual(['get_system_info']);
    });

    it('sans spotify_current_track enregistré, le modèle reçoit la consigne et jamais de spotify_play forcé', async () => {
      const provider = new ScriptedProvider([
        [
          { type: 'text', delta: 'Spotify ne répond pas.' },
          { type: 'done', finishReason: 'stop' },
        ],
      ]);
      const agent = new Agent(provider, new ToolManager().register(playTool), {
        systemPrompt: DEFAULT_SYSTEM_PROMPT,
      });

      const events = await collect(agent, "Qu'est-ce qui joue sur Spotify ?");

      expect(events.find((event) => event.type === 'tool_start')).toBeUndefined();
      expect(provider.requests).toHaveLength(1);
      expect(provider.requests[0]?.tools?.map((tool) => tool.name)).toEqual(['spotify_play']);
      expect(provider.requests[0]?.system).toContain('spotify_current_track');
      expect(provider.requests[0]?.system).toMatch(
        /ne propose jamais de commande shell, PowerShell ou wmic/i,
      );
    });
  });
});

describe('Agent — outils d’une équipe (5.0.60, chef d’orchestre)', () => {
  const tool = (name: string) =>
    defineTool({
      name,
      description: name,
      risk: 'safe',
      schema: z.object({}),
      execute: async () => ({ ok: true, content: name }),
    });

  it('allowedTools remplace le tri habituel : seuls les outils de l’équipe sont proposés', async () => {
    const tools = new ToolManager().registerAll([
      systemInfo,
      tool('spotify_pause'),
      tool('read_file'),
    ]);
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'ok' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = new Agent(provider, tools, {
      systemPrompt: 'test',
      allowedTools: (name) => name.startsWith('spotify_'),
    });
    await collect(agent, 'Baisse un peu');
    // Sans orchestre, spotify_pause serait retiré (la demande n'est pas une intention musicale).
    expect(provider.requests[0]!.tools?.map((item) => item.name)).toEqual(['spotify_pause']);
  });

  describe('un modèle qui écrit l’appel d’un outil inexistant (tâche 04f)', () => {
    const run = async (raws: string[], team: boolean, before = '', more: string[] = []) => {
      const requests: ChatRequest[] = [];
      const provider: LLMProvider = {
        id: 'ollama',
        label: 'Ollama',
        model: 'm',
        requiresApiKey: false,
        // eslint-disable-next-line @typescript-eslint/require-await
        async *streamChat(request: ChatRequest) {
          requests.push(request);
          const raw = raws.shift();
          if (raw && before) yield { type: 'text', delta: before };
          if (raw) throw new ProviderError('Appel en texte brut.', undefined, raw);
          yield { type: 'text', delta: '=SOMME.SI(A:A;"oui";B:B)' };
          yield { type: 'done', finishReason: 'stop' };
        },
      };
      const agent = new Agent(provider, new ToolManager().registerAll([systemInfo, ...more.map(tool)]), { systemPrompt: 'S', ...(team ? { allowedTools: () => true } : {}) });
      return { requests, seen: await collect(agent, 'donne-moi une formule Excel') };
    };
    const formula = '{"name": "formuler_excel", "arguments": {}}';

    it('équipe : il répond une seconde fois, sans outil', async () => {
      const { requests, seen } = await run([formula], true);
      expect(seen.some((event) => event.type === 'error')).toBe(false);
      expect(seen.at(-2)).toMatchObject({ type: 'assistant_message', message: { content: expect.stringContaining('SOMME.SI') } });
      expect(requests).toHaveLength(2);
      expect(requests[1]!.tools).toEqual([]);
      expect(requests[1]!.messages.at(-1)!.content).toBe(NO_SUCH_TOOL_NOTE);
    });
    it('formules en français : la réponse part en une fois, traduite (tâche 04i)', async () => {
      const provider: LLMProvider = {
        id: 'ollama', label: 'Ollama', model: 'm', requiresApiKey: false,
        // eslint-disable-next-line @typescript-eslint/require-await
        async *streamChat() {
          for (const delta of ['Voici : =SUM', 'IF(A:A,"oui",', 'B:B)']) yield { type: 'text' as const, delta };
          yield { type: 'done' as const, finishReason: 'stop' as const };
        },
      };
      const base = new ToolManager().registerAll([systemInfo]);
      const request = 'donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui';
      const setup = teamTurnSetup(base, { team: 'code', index: 0, last: false }, ['code', 'conversation'], [], { request });
      // Demander du français au modèle lui fait inventer des fonctions : aucune consigne, la règle traduit.
      expect(setup.safetyNetNote).toBe('');
      const seen = await collect(new Agent(provider, setup.tools, { systemPrompt: 'S', allowedTools: setup.allowed, finishReply: setup.finishReply! }), request);
      expect(seen.flatMap((event) => (event.type === 'assistant_delta' ? [event.delta] : []))).toEqual(['Voici : =SOMME.SI(A:A;"oui";B:B)']);
      expect(seen.at(-2)).toMatchObject({ type: 'assistant_message', message: { content: 'Voici : =SOMME.SI(A:A;"oui";B:B)' } });
      expect(teamTurnSetup(base, { team: 'code', index: 0, last: false }, ['code'], [], { request: 'écris une fonction Python' }).finishReply).toBeUndefined();
    });
    it('équipe : l’annonce n’est pas redite après l’outil, et ce qui manque est demandé (tâche 04e)', async () => {
      const rounds = [
        [{ type: 'text', delta: 'Je prépare ton plan de tournage. ' }, { type: 'tool_call', call: { id: '1', name: 'chercher_essai', arguments: {} } }],
        [{ type: 'text', delta: 'Je prépare ton plan ' }, { type: 'text', delta: 'de tournage. Je dois d’abord comprendre le contexte.' }],
      ];
      const run = async (team: boolean) => {
        const left = [...rounds];
        const provider: LLMProvider = {
          id: 'ollama', label: 'Ollama', model: 'm', requiresApiKey: false,
          // eslint-disable-next-line @typescript-eslint/require-await
          async *streamChat() {
            yield* left.shift() as never[];
            yield { type: 'done' as const, finishReason: 'stop' as const };
          },
        };
        const seen = await collect(new Agent(provider, new ToolManager().registerAll([tool('chercher_essai')]), { systemPrompt: 'S', ...(team ? { allowedTools: () => true } : {}) }), 'prépare-moi un plan de tournage');
        return seen.flatMap((event) => (event.type === 'assistant_delta' ? [event.delta] : [])).join('');
      };
      expect(await run(true)).toBe('Je prépare ton plan de tournage. Je dois d’abord comprendre le contexte. Tu peux me le dire en une phrase ?');
      expect(await run(false)).toBe('Je prépare ton plan de tournage. Je prépare ton plan de tournage. Je dois d’abord comprendre le contexte.');
    });
    it('une phrase déjà dite reste dans le message ; passer la main reste possible', async () => {
      const { requests, seen } = await run([formula], true, 'Je regarde.', ['changer_de_famille']);
      const shown = seen.flatMap((event) => (event.type === 'assistant_delta' ? [event.delta] : [])).join('');
      expect(shown).toBe('Je regarde.\n\n=SOMME.SI(A:A;"oui";B:B)');
      expect(seen.at(-2)).toMatchObject({ type: 'assistant_message', message: { content: shown } });
      expect(requests[1]!.tools?.map((one) => one.name)).toEqual(['changer_de_famille']);
    });
    it('une seule relance, puis l’erreur est dite', async () => {
      const { requests, seen } = await run([formula, formula, formula], true);
      expect(requests).toHaveLength(2);
      expect(seen.at(-1)).toMatchObject({ type: 'error' });
    });
    it('un vrai outil mal écrit, ou le chat sans équipe : l’erreur, comme avant', async () => {
      expect((await run(['{"name": "get_system_info", "arguments": {'], true)).requests).toHaveLength(1);
      expect((await run([formula], false)).requests).toHaveLength(1);
    });
  });

  describe('un modèle qui enchaîne les recherches sans s’arrêter', () => {
    const again: ChatStreamEvent[] = [
      { type: 'tool_call', call: { id: 'x', name: 'get_system_info', arguments: {} } },
      { type: 'done', finishReason: 'tool_calls' },
    ];
    const say = (text: string): ChatStreamEvent[] => [
      { type: 'text', delta: text },
      { type: 'done', finishReason: 'stop' },
    ];
    const run = (script: ChatStreamEvent[][], team: boolean) => {
      const provider = new ScriptedProvider(script);
      const agent = new Agent(provider, new ToolManager().register(systemInfo), {
        systemPrompt: 'S',
        ...(team ? { allowedTools: () => true } : {}),
      });
      return { provider, events: collect(agent, 'Regarde la machine') };
    };

    it('équipe : au dernier tour il répond avec ce qu’il a trouvé, et la note reste hors de la discussion', async () => {
      const { provider, events } = run([...Array.from({ length: 6 }, () => again), say('Voilà le résumé.')], true);
      const seen = await events;
      expect(seen.some((event) => event.type === 'error')).toBe(false);
      expect(seen.at(-2)).toMatchObject({ type: 'assistant_message', message: { content: 'Voilà le résumé.' } });
      const last = provider.requests.at(-1)!;
      expect(provider.requests).toHaveLength(7);
      expect(last.tools).toEqual([]);
      expect(last.messages.at(-1)!.content).toBe(LAST_ROUND_NOTE);
      expect(provider.requests[5]!.tools).toHaveLength(1);
      expect(JSON.stringify(seen)).not.toContain('Tu n’as plus d’outil');
    });

    it('s’il appelle encore un outil, rien n’est exécuté et l’arrêt est dit', async () => {
      const seen = await run(Array.from({ length: 9 }, () => again), true).events;
      expect(seen.filter((event) => event.type === 'tool_start')).toHaveLength(6);
      expect(seen.at(-1)).toMatchObject({ type: 'error' });
    });

    it('sans équipe : le chat d’avant, outils proposés à chaque tour', async () => {
      const { provider, events } = run(Array.from({ length: 9 }, () => again), false);
      expect((await events).at(-1)).toMatchObject({ type: 'error' });
      expect(provider.requests.every((request) => request.tools?.length === 1)).toBe(true);
    });
  });

  it('sans allowedTools : catalogue d’avant, Spotify retiré hors intention musicale', async () => {
    const tools = new ToolManager().registerAll([
      systemInfo,
      tool('spotify_pause'),
      tool('read_file'),
    ]);
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'ok' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    await collect(new Agent(provider, tools, { systemPrompt: 'test' }), 'Baisse un peu');
    expect(provider.requests[0]!.tools?.map((item) => item.name)).toEqual([
      'get_system_info',
      'read_file',
    ]);
  });
});

describe('question Spotify « Devialet ou PC ? »', () => {
  const pending = {
    sessionId: 'salon',
    query: 'Daft Punk',
    askedAt: 1_000,
    retried: false,
    speakerNames: ['Devialet'],
    deviceNames: ['Devialet', 'Ordinateur'],
  };

  function playTool(seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }>) {
    return defineTool({
      name: 'spotify_play',
      description: 'Lecture.',
      risk: 'safe',
      schema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        seen.push({ query, hint: takeSpotifyPlayDeviceHint() });
        return { ok: true, content: `Lecture lancée : ${query}` };
      },
    });
  }

  function pauseTool(seen: string[]) {
    return defineTool({
      name: 'spotify_pause',
      description: 'Pause.',
      risk: 'safe',
      schema: z.object({}),
      execute: async () => {
        seen.push('pause');
        return { ok: true, content: 'Spotify est en pause.' };
      },
    });
  }

  function agentFor(
    tools: ToolManager,
    provider: ScriptedProvider,
    nowMs: number,
    sessionId = 'salon',
  ) {
    return new Agent(provider, tools, {
      systemPrompt: 'test',
      spotifyAskDevice: true,
      spotifyVoiceSessionId: sessionId,
      now: () => new Date(nowMs),
    });
  }

  it('« la Devialet » lance la recherche gardée, sans modèle', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const provider = new ScriptedProvider([]);
    const agent = agentFor(new ToolManager().register(playTool(seen)), provider, 5_000);
    const events = await collect(agent, 'la Devialet');
    const reply = events
      .filter((event) => event.type === 'assistant_delta')
      .map((event) => event.delta)
      .join('');
    expect(provider.requests).toHaveLength(0);
    expect(seen).toEqual([{ query: 'Daft Punk', hint: { kind: 'named', name: 'Devialet' } }]);
    expect(reply).toContain('Lecture lancée');
    clearSpotifyDeviceAsks();
  });

  it('« peu importe » joue sur l’appareil du réglage', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const provider = new ScriptedProvider([]);
    const agent = agentFor(new ToolManager().register(playTool(seen)), provider, 5_000);
    await collect(agent, 'peu importe');
    expect(provider.requests).toHaveLength(0);
    expect(seen).toEqual([{ query: 'Daft Punk', hint: null }]);
    clearSpotifyDeviceAsks();
  });

  it('« mets sur play » pendant la question reprend la lecture, sans reposer la question', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    let resumed = 0;
    const resumeTool = defineTool({
      name: 'spotify_resume',
      description: 'Reprendre.',
      risk: 'safe',
      schema: z.object({}),
      execute: async () => {
        resumed += 1;
        return { ok: true, content: 'Lecture reprise.' };
      },
    });
    const provider = new ScriptedProvider([]);
    const agent = agentFor(new ToolManager().register(playTool(seen)).register(resumeTool), provider, 5_000);
    await collect(agent, 'Jarvis, mets sur play, spotifie.');
    expect(resumed).toBe(1);
    expect(seen).toEqual([]);
    expect(provider.requests).toHaveLength(0);
    expect(peekSpotifyDeviceAsk(pending.sessionId, 5_000)).toBeNull();
    clearSpotifyDeviceAsks();
  });

  it('une réponse floue relance une fois, puis l’appareil du réglage', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const provider = new ScriptedProvider([]);
    const tools = new ToolManager().register(playTool(seen));
    const first = agentFor(tools, provider, 5_000);
    const retry = await collect(first, 'euh ailleurs');
    const retryText = retry
      .filter((event) => event.type === 'assistant_delta')
      .map((event) => event.delta)
      .join('');
    expect(retryText).toBe('Devialet ou PC ?');
    expect(seen).toEqual([]);
    expect(provider.requests).toHaveLength(0);

    const second = agentFor(tools, provider, 6_000);
    const done = await collect(second, 'bof');
    const doneText = done
      .filter((event) => event.type === 'assistant_delta')
      .map((event) => event.delta)
      .join('');
    expect(provider.requests).toHaveLength(0);
    expect(seen).toEqual([{ query: 'Daft Punk', hint: null }]);
    expect(doneText).toContain("appareil des réglages");
    clearSpotifyDeviceAsks();
  });

  it('« pause » et « stop » n’attendent pas la question', async () => {
    for (const phrase of ['pause', 'stop']) {
      clearSpotifyDeviceAsks();
      rememberSpotifyDeviceAsk(pending);
      const pauses: string[] = [];
      const plays: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
      const provider = new ScriptedProvider([]);
      const tools = new ToolManager().register(playTool(plays)).register(pauseTool(pauses));
      const events = await collect(agentFor(tools, provider, 5_000), phrase);
      const reply = events
        .filter((event) => event.type === 'assistant_delta')
        .map((event) => event.delta)
        .join('');
      expect(provider.requests).toHaveLength(0);
      expect(pauses).toEqual(['pause']);
      expect(plays).toEqual([]);
      expect(reply).not.toMatch(/ou (?:sur le )?PC/i);
      expect(reply).toContain('pause');
    }
    clearSpotifyDeviceAsks();
  });

  it('après 60 s, « la Devialet » n’est plus un choix d’appareil', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Laquelle ?' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = agentFor(new ToolManager().register(playTool(seen)), provider, 1_000 + 60_001);
    await collect(agent, 'la Devialet');
    expect(seen).toEqual([]);
    expect(provider.requests).toHaveLength(1);
    clearSpotifyDeviceAsks();
  });

  it('une autre session ne prend pas la question du salon', async () => {
    clearSpotifyDeviceAsks();
    rememberSpotifyDeviceAsk(pending);
    const seen: Array<{ query: string; hint: SpotifyPlayDeviceHint | null }> = [];
    const provider = new ScriptedProvider([
      [
        { type: 'text', delta: 'Oui.' },
        { type: 'done', finishReason: 'stop' },
      ],
    ]);
    const agent = agentFor(new ToolManager().register(playTool(seen)), provider, 5_000, 'fenetre');
    await collect(agent, 'la Devialet');
    expect(seen).toEqual([]);
    expect(provider.requests).toHaveLength(1);
    expect(peekSpotifyDeviceAsk(pending.sessionId, 5_000)?.query).toBe('Daft Punk');
    clearSpotifyDeviceAsks();
  });
});

describe('Spotify : suivant et précédent sans modèle (20 novembre 2026)', () => {
  function geste(name: string, content: string, seen: string[]) {
    return defineTool({
      name,
      description: name,
      risk: 'safe',
      schema: z.object({}),
      execute: async () => {
        seen.push(name);
        return { ok: true, content };
      },
    });
  }

  it('« Morceau suivant » et « Chanson précédente » : l’outil est appelé, le modèle jamais', async () => {
    for (const [phrase, outil, reponse] of [
      ['Morceau suivant', 'spotify_next', 'Morceau suivant : Deux — Artiste.'],
      ['Jarvis, chanson précédente', 'spotify_previous', 'Morceau précédent : Un — Artiste.'],
    ] as const) {
      const seen: string[] = [];
      const tools = new ToolManager().registerAll([
        geste('spotify_next', 'Morceau suivant : Deux — Artiste.', seen),
        geste('spotify_previous', 'Morceau précédent : Un — Artiste.', seen),
      ]);
      const provider = new ScriptedProvider([]);
      const events = await collect(new Agent(provider, tools, { systemPrompt: 'test' }), phrase);
      expect(seen).toEqual([outil]);
      expect(provider.requests).toHaveLength(0);
      const texte = events.flatMap((event) => (event.type === 'assistant_delta' ? [event.delta] : [])).join('');
      expect(texte).toBe(reponse);
    }
  });
});

describe('« en ce moment » sur mon PC n’est pas une recherche Internet (20 novembre 2026)', () => {
  it('question sur la machine ou mes affaires : pas de recherche', () => {
    expect(looksLikeWebResearchIntent('Pourquoi mon PC est lent en ce moment ?')).toBe(false);
    expect(looksLikeWebResearchIntent('Qu’est-ce que mon ordinateur fait en ce moment ?')).toBe(false);
    expect(looksLikeWebResearchIntent('Quels sont mes rendez-vous aujourd’hui ?')).toBe(false);
  });

  it('le reste ne change pas', () => {
    expect(looksLikeWebResearchIntent('Que se passe-t-il en ce moment en Ukraine ?')).toBe(true);
    expect(looksLikeWebResearchIntent("Quelles sont les actualités aujourd'hui ?")).toBe(true);
    expect(looksLikeWebResearchIntent('Cherche sur internet pourquoi mon PC est lent')).toBe(true);
    expect(looksLikeWebResearchIntent('Quelle météo pour mon jardin aujourd’hui ?')).toBe(true);
  });

  it('chef d’orchestre : la question ne part plus en express vers l’équipe Internet', () => {
    const toutes = new Set(['conversation', 'pc', 'fichiers', 'web', 'musique', 'memoire'] as const);
    expect(expressTeam({ text: 'Pourquoi mon PC est lent en ce moment ?', history: [], available: toutes, now: new Date('2026-11-20T10:00:00') })).toBeNull();
  });
});
