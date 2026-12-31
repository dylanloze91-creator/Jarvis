import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '../shared/ipc.js';

/**
 * Un très long texte et sa suite, dans une vraie session (modèles et outils simulés, aucun réseau) : la tête
 * le lit en entier, toujours avec la même taille de contexte, et la consigne ne bouge pas d'une phrase à l'autre.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-grand-contexte-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { createToolManager } = await import('./tools/index.js');
const { ChatSession } = await import('./session.js');
const { SpotifyBridge } = await import('./media/SpotifyBridge.js');
const { SiteBlockBridge } = await import('./siteblock/SiteBlockBridge.js');
const { PersonalizationStore } = await import('./personalization.js');
const { KnowledgeStore } = await import('./knowledge.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

const RAM = 63.9 * 1024 ** 3;
/** Un article plein de mots que les règles prendraient pour des ordres. */
const PARAGRAPH =
  'Mets du jazz, disait Rosalie, puis ouvre la porte et rappelle-moi demain. Quel est le cours de Nvidia aujourd’hui ? ' +
  'Imprime une boîte de 10 cm, génère une image de chat, compare-moi deux alimentations de 1000 ouates et éteins le PC. ' +
  'Compare les deux avant d’acheter : quel est le meilleur modèle en ce moment ? Et la météo de demain ? ' +
  'Il est quelle heure ? Ajoute du lait à la liste, envoie un mail à Quentin. https://www.youtube.com/watch?v=dQw4w9WgXcQ\n';
const ARTICLE = PARAGRAPH.repeat(150);

interface Captured {
  model: string;
  system: string;
  tools: string[];
  lastUser: string;
  transport: unknown;
  numCtx: number;
  messages: string[];
  /** Serveur de modèles visé par la demande. */
  baseUrl: string | undefined;
}

interface BuildOptions {
  orchestra?: unknown;
  /** Réponse du cerveau qui trie. */
  brain?: string;
  /** Réponse du cerveau à la seconde question (« demande » ou « charabia » ?). Absent : « charabia ». */
  understandable?: string | 'erreur';
  /** Mémoire du PC. */
  ramBytes?: number;
  /** Qwen 4 installé ? */
  qwen4?: boolean;
  /** Attente avant le premier mot du modèle d'équipe (ms). */
  slowMs?: number;
  /** Le modèle d'équipe ne répond jamais (jusqu'à l'arrêt). */
  never?: boolean;
  /** Qwen 4 recopie l'annonce s'il la lit dans la discussion (vu le 28 décembre), ou à chaque fois. */
  echo?: 'lue' | 'toujours';
  /** Le modèle d'équipe écrit sa réponse en plusieurs morceaux, un tous les `everyMs`. */
  stream?: { chunks: number; everyMs: number };
  heavyFetch?: typeof fetch;
  isModelLoaded?: (model: string) => Promise<boolean | null>;
  waitingClock?: { everyMs?: number; quietMs?: number; deadlineMs?: number };
  /** Une carte graphique par modèle : adresse du serveur de chaque rôle (ou `null` : pas prêt). */
  ollamaUrlFor?: (role: 'parole' | 'tete') => string | null;
  /** Un jeu tourne. `petite` : le modèle qui parle est sur la petite carte. */
  game?: { playing: boolean; petite: boolean };
}

function build(options: BuildOptions = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.orchestra === null ? {} : { orchestra: options.orchestra ?? { enabled: true, brain: 'qwen2.5:7b' } }),
  });
  const getSettings = () => settings;
  const requests: Captured[] = [];
  const toolCalls: Array<{ name: string; arguments: unknown }> = [];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      requests.push({
        model: config.model,
        system,
        tools: (request.tools ?? []).map((tool) => tool.name),
        lastUser: [...request.messages].reverse().find((message) => message.role === 'user')?.content ?? '',
        transport: config.fetch,
        numCtx: config.ollama?.numCtx ?? 8192,
        messages: request.messages.map((message) => message.content),
        baseUrl: config.baseUrl,
      });
      if (system.includes('chef d’orchestre')) {
        yield { type: 'text' as const, delta: options.brain ?? 'conversation' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      if (system.includes('des mots sans suite qui ne veulent rien dire')) {
        if (options.understandable === 'erreur') throw new Error('Ollama ne répond plus');
        yield { type: 'text' as const, delta: options.understandable ?? 'charabia' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      if (options.never) {
        await new Promise<void>((resolve) => {
          if (request.signal?.aborted) resolve();
          request.signal?.addEventListener('abort', () => resolve(), { once: true });
        });
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      if (options.slowMs) await new Promise((resolve) => setTimeout(resolve, options.slowMs));
      if (options.stream) {
        for (let index = 0; index < options.stream.chunks; index += 1) {
          yield { type: 'text' as const, delta: `morceau ${index + 1}. ` };
          await new Promise((resolve) => setTimeout(resolve, options.stream?.everyMs));
        }
      }
      if (options.echo && config.model.startsWith('qwen4') && (options.echo === 'toujours' || request.messages.some((message) => message.content.includes(core.TETE_HANDOFF_NOTICE)))) {
        yield { type: 'text' as const, delta: core.TETE_HANDOFF_NOTICE };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      yield { type: 'text' as const, delta: 'Voici ma réponse.' };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const tools = createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
  });
  // Aucun réseau ni Spotify dans les essais : les outils appelés avant le modèle sont simulés ici.
  const realExecute = tools.execute.bind(tools);
  tools.execute = async (call, context) => {
    toolCalls.push({ name: call.name, arguments: call.arguments });
    const fake = (content: string, data?: unknown) =>
      ({
        callId: call.id,
        name: call.name,
        status: 'ok',
        content,
        arguments: call.arguments,
        decision: 'auto',
        durationMs: 1,
        ...(data ? { data } : {}),
      }) as Awaited<ReturnType<typeof realExecute>>;
    if (call.name === 'web_search_current') {
      return fake('Résultats de la recherche (simulés).', {
        searchedAt: '2026-12-22T18:49:00.000Z',
        question: 'q',
        query: 'q',
        newsQuery: 'q',
        attempts: [],
        providersUsed: ['duckduckgo'],
        sources: [
          {
            index: 1,
            title: 'Comparatif des alimentations 1000 W',
            url: 'https://exemple.test/comparatif',
            snippet: 'Corsair RM1000x contre be quiet! Straight Power 12.',
            domain: 'exemple.test',
            providerId: 'duckduckgo',
            providerLabel: 'DuckDuckGo',
            kind: 'web',
          },
        ],
      });
    }
    if (call.name === 'web_research') return fake('Pages lues et comparées (simulé).');
    if (call.name === 'spotify_play') return fake('Lecture lancée (simulée).');
    return realExecute(call, context);
  };
  const store = new core.InMemoryConversationStore();
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    ramBytes: () => options.ramBytes ?? RAM,
    hasModel: async () => options.qwen4 === true,
    ...(options.heavyFetch ? { heavyFetch: options.heavyFetch } : {}),
    ...(options.isModelLoaded ? { isModelLoaded: options.isModelLoaded } : {}),
    ...(options.waitingClock ? { waitingClock: options.waitingClock } : {}),
    ...(options.ollamaUrlFor ? { ollamaUrlFor: options.ollamaUrlFor } : {}),
    ...(options.game
      ? {
          game: {
            on: () => options.game!.playing,
            holds: (role: 'parole' | 'tete' | null) => options.game!.playing && (role === null || core.gameHolds(role, options.game!.petite)),
            answerAnyway: () => (options.game!.playing = false),
          },
        }
      : {}),
  });
  let conversationId: string | null = null;
  const say = async (text: string) => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => events.push(event),
    } as unknown as Electron.WebContents;
    const before = requests.length;
    const toolsBefore = toolCalls.length;
    await session.send(sender, { conversationId, text });
    const started = events.find((event): event is Extract<ChatEvent, { type: 'started' }> => event.type === 'started');
    conversationId = started?.conversationId ?? conversationId;
    return {
      events,
      reply: events
        .filter((event): event is Extract<ChatEvent, { type: 'delta' }> => event.type === 'delta')
        .map((event) => event.text)
        .join(''),
      route: events.find((event): event is Extract<ChatEvent, { type: 'route' }> => event.type === 'route'),
      requests: requests.slice(before),
      tools: toolCalls.slice(toolsBefore).map((call) => call.name),
      toolCalls: toolCalls.slice(toolsBefore),
      waiting: events.filter((event): event is Extract<ChatEvent, { type: 'waiting' }> => event.type === 'waiting'),
      errors: events.filter((event): event is Extract<ChatEvent, { type: 'error' }> => event.type === 'error'),
    };
  };
  const saved = async () => (conversationId ? ((await store.get(conversationId))?.messages ?? []) : []);
  return { say, saved, requests, toolCalls, session };
}

describe('un très long texte', () => {
  it('va entier à la tête, sans qu’aucune phrase du texte ne soit prise pour un ordre', async () => {
    const { say } = build({ qwen4: true });
    const text = `Résume ce texte en trois lignes :\n${ARTICLE}\nVoilà, c’est tout le texte.`;
    const started = Date.now();
    const turn = await say(text);
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(turn.errors).toEqual([]);
    expect(turn.route).toMatchObject({ team: 'tete', model: 'qwen4:35b-a3b' });
    expect(turn.tools).toEqual([]);
    expect(turn.requests.map((request) => request.model)).toEqual(['qwen4:35b-a3b']);
    expect(turn.requests[0]!.numCtx).toBe(131_072);
    expect(turn.requests[0]!.lastUser.startsWith(text)).toBe(true);
  });

  it('les questions d’après restent chez elle : même taille, même consigne, texte toujours là', async () => {
    const { say, saved } = build({ qwen4: true });
    const first = await say(`Résume ce texte :\n${ARTICLE}`);
    const systems = [first.requests[0]!.system];
    const tools = [first.requests[0]!.tools];
    for (const question of ['Et Rosalie, elle fait quoi ?', 'Explique-moi la fin du texte', 'Qui est Quentin ?', 'Donne-moi un titre', 'Quelle est la meilleure partie ?', 'Quel est le prix dont il parle ?', 'Il dit quoi sur la situation actuelle ?', 'Et un autre ?']) {
      const next = await say(question);
      expect(next.route, question).toMatchObject({ team: 'tete' });
      const request = next.requests.at(-1)!;
      expect(request.numCtx).toBe(131_072);
      expect(request.messages[0]).toBe(`Résume ce texte :\n${ARTICLE}`);
      expect(request.lastUser.startsWith(question)).toBe(true);
      expect(request.lastUser).toContain('Date et heure du PC');
      systems.push(request.system);
      tools.push(request.tools);
    }
    expect(new Set(systems).size).toBe(1);
    expect(new Set(tools.map((names) => names.join())).size).toBe(1);
    const users = (await saved()).filter((message) => message.role === 'user').map((message) => message.content);
    expect(users.at(-1)).toBe('Et un autre ?');
  });

  it('un tour sans rapport au milieu ne lui fait pas perdre le texte', async () => {
    const { say } = build({ qwen4: true });
    await say(`Résume ce texte :\n${ARTICLE}`);
    expect((await say('Il est quelle heure ?')).route?.team).toBe('horloge');
    const next = await say('Et la suite, elle raconte quoi ?');
    expect(next.route?.team).toBe('tete');
    expect(next.requests.at(-1)!.messages[0]).toContain(ARTICLE.trim());
  });

  it('à la vingt-cinquième question, même sans un mot de lui, la tête a toujours le texte', async () => {
    const { say } = build({ qwen4: true });
    await say(`Résume ce texte :\n${ARTICLE}`);
    for (let index = 2; index <= 25; index += 1) {
      const turn = await say(index % 2 ? 'et sa sœur elle en pense quoi' : 'Pourquoi ?');
      expect(turn.route?.team, `question ${index}`).toBe('tete');
      expect(turn.requests.at(-1)!.messages[0]).toContain(ARTICLE.trim());
    }
  });

  it('après une longue pause : le désigner le fait relire ; une phrase vague dit qu’il n’est plus là, sans modèle', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
    try {
      const { say } = build({ qwen4: true });
      await say(`Résume ce texte :\n${ARTICLE}`);
      vi.setSystemTime(Date.now() + 45 * 60_000);
      for (const phrase of ['et ensuite', 'et les autres ?', 'c’était quand ?', 'elle a fait quoi, elle ?', 'et à la fin ?', 'Pourquoi ?', 'Et comment ça s’est terminé ?', 'qui l’a trouvé ?', 'il est devenu quoi ?', 'et lui, il en a dit quoi ?']) {
        const vague = await say(phrase);
        expect([vague.reply, vague.requests], phrase).toEqual([core.LOST_TEXT_ASK, []]);
      }
      const other = await say('Quel est le plus haut sommet du monde ?');
      expect(other.reply).not.toBe(core.LOST_TEXT_ASK);
      expect((await say('et ensuite')).reply, 'on a parlé d’autre chose').not.toBe(core.LOST_TEXT_ASK);
      const back = await say('relis le texte et dis-moi la fin');
      expect(back.route?.team).toBe('tete');
      expect(back.requests.at(-1)!.messages[0]).toContain(ARTICLE.trim());
      expect(back.requests.at(-1)!.lastUser).toContain('« Relis le texte » parle de lui');
      expect(back.requests.at(-1)!.tools.filter((name) => core.isSafetyNetTool(name))).toEqual([]);
      expect((await say('et ensuite')).route?.team).toBe('tete');
    } finally {
      vi.useRealTimers();
    }
  });

  it('« oublie ce texte » n’est pas une question sur lui ; un PC sans grand contexte prévient aussi', async () => {
    const { say } = build({ qwen4: true });
    await say(`Résume ce texte :\n${ARTICLE}`);
    const drop = await say('Oublie ce texte');
    expect([drop.reply, drop.requests, drop.tools]).toEqual([core.DROPPED_TEXT_REPLY, [], []]);
    expect((await say('Raconte une blague courte')).requests.at(-1)!.messages.join()).not.toContain('Rosalie');
    const small = build({ qwen4: true, ramBytes: 16 * 1024 ** 3 });
    await small.say(`Résume ce texte :\n${ARTICLE}`);
    expect((await small.say('et ensuite')).reply).toBe(core.LOST_TEXT_REPLY);
    expect((await small.say('Quel est le plus haut sommet du monde ?')).requests.at(-1)!.system).toContain(core.LOST_TEXT_NOTE);
  });

  it('un texte trop long pour être gardé : c’est dit, aucun modèle n’invente', async () => {
    const { say } = build({ qwen4: true });
    await say(`Résume ce texte :\n${ARTICLE.repeat(Math.ceil(700_000 / ARTICLE.length))}`);
    const turn = await say('Qui est Quentin ?');
    expect([turn.reply, turn.requests]).toEqual([core.LOST_TEXT_REPLY, []]);
    expect((await say('et ensuite ?')).reply).toBe(core.LOST_TEXT_REPLY);
    expect((await say('merci')).reply).toBe('Avec plaisir.');
  });

  it('une petite note collée : l’oublier n’efface rien', async () => {
    for (const phrase of ['Oublie ce texte', 'laisse tomber ce texte', 'Oublie cette note', 'oublie cette note que je t’ai collée stp']) {
      const { say } = build({ brain: 'memoire' });
      await say('Résume cette note :\nLe portail grince.\nIl faut de la graisse.');
      const turn = await say(phrase);
      expect([turn.reply, turn.tools], phrase).toEqual([core.DROPPED_TEXT_REPLY, []]);
      // Aucun modèle ne la relit ensuite.
      expect((await say('Raconte-moi quelque chose sur les phares')).requests.at(-1)!.messages.join(), phrase).not.toContain('portail');
    }
  });

  it('« cherche sur Internet » et « retiens ceci » gardent leur chemin', async () => {
    const { say } = build({ qwen4: true, brain: 'memoire' });
    const kept = await say(`Retiens ceci : ${'Le journal de l’atelier raconte la journée. Compare les deux avant d’acheter. '.repeat(400)}`);
    expect(kept.route?.team).toBe('memoire');
    // Aucun bout du texte ne part sur Internet.
    expect(kept.tools).toEqual([]);
    expect((await say('Cherche sur Internet le prix d’un vélo')).route?.team).toBe('web');
  });

  it('une demande sans rapport garde son chemin : question de doute, tri, recherche faite avant de répondre', async () => {
    const start = async (brain: string) => {
      const session = build({ qwen4: true, brain });
      await session.say(`Résume ce texte :\n${ARTICLE}`);
      return session;
    };
    expect((await (await start('conversation')).say('Éteins.')).requests).toEqual([]);
    expect((await (await start('conversation')).say('On Verra de Nekfeu')).route).toMatchObject({ team: 'musique', model: 'sans modèle' });
    expect((await (await start('pc')).say('Baisse la luminosité')).route?.team).toBe('pc');
    // Le tri se trompe sur une question qui parle du texte : elle revient à la tête.
    expect((await (await start('memoire')).say('Qui est Quentin ?')).route?.team).toBe('tete');
    expect((await (await start('web')).say('Est-ce qu’il pleut demain ?')).route?.team).not.toBe('tete');
    expect((await (await start('conversation')).say('Raconte-moi une blague')).route?.team).toBe('conversation');
    expect((await (await start('conversation')).say('Raconte-moi ce que fait Rosalie')).route?.team).toBe('tete');
    const compared = await (await start('conversation')).say('Réfléchis bien, compare-moi deux aspirateurs robots avant l’hiver');
    expect(compared.route?.team).toBe('tete');
    expect(compared.tools).toContain('web_search_current');
    expect(JSON.stringify(compared.toolCalls)).not.toContain('Rosalie');
    expect(compared.requests.at(-1)!.messages.join()).not.toContain('Rosalie');
  });

  it('le tri choisit la Mémoire à tort : vingt fois sur vingt, la question sur le texte va à la tête', async () => {
    const { say } = build({ qwen4: true, brain: 'memoire' });
    for (let round = 0; round < 4; round += 1) {
      await say(`Résume ce texte :\n${ARTICLE}`);
      for (const question of ['Quelle erreur Rosalie a-t-elle faite ?', 'Combien de personnes sont mortes dans le journal ?', 'Qui sont les blessés ?', 'Dis-moi pourquoi Quentin est fâché', 'Oui mais qui est responsable ?']) {
        const turn = await say(question);
        expect(turn.route, question).toMatchObject({ team: 'tete' });
        expect(turn.requests.at(-1)!.messages.join(), question).toContain(ARTICLE.trim());
      }
    }
  });

  it('ce qui est vraiment pour la Mémoire y reste, même avec un texte sous les yeux', async () => {
    const { say } = build({ qwen4: true, brain: 'memoire' });
    await say(`Résume ce texte :\n${ARTICLE}`);
    for (const phrase of ['Qu’est-ce que tu sais sur moi ?', 'Retiens que mon dentiste est le docteur Morel', 'Quelle est ma couleur préférée ?', 'Quel jour est née Camille ?', 'Qu’est-ce que tu as retenu sur mon imprimante ?'])
      expect((await say(phrase)).route?.team, phrase).toBe('memoire');
  });

  it('une demande claire en tête du texte garde son équipe', async () => {
    const { say } = build({ qwen4: true });
    const turn = await say(`Cherche sur Internet qui a écrit ce texte :\n${'Le journal de l’atelier raconte la journée. '.repeat(600)}`);
    expect(turn.route?.team).toBe('web');
  });

  it('sur un PC sans assez de mémoire, rien ne change', async () => {
    const { say } = build({ qwen4: true, ramBytes: 32 * 1024 ** 3 });
    const turn = await say('Réfléchis bien et fais-moi un plan de rangement du garage');
    expect(turn.route).toMatchObject({ team: 'tete' });
    expect(turn.requests.at(-1)!.numCtx).toBe(8192);
  });

  it('le petit modèle garde sa taille à côté de la tête', async () => {
    const { say, requests } = build({ qwen4: true });
    await say('Raconte-moi quelque chose sur les phares');
    await say('Réfléchis bien et fais-moi un plan de rangement du garage');
    await say('Merci, parle-moi maintenant des marées');
    for (const request of requests) expect(request.numCtx).toBe(request.model.startsWith('qwen4') ? 131_072 : 8192);
    expect(new Set(requests.map((request) => request.model))).toEqual(new Set(['qwen2.5:7b', 'qwen4:35b-a3b']));
  });

  it('dit qu’elle lit un long texte, et qu’on peut l’arrêter', async () => {
    const { say } = build({ qwen4: true, slowMs: 150, isModelLoaded: async () => true, waitingClock: { everyMs: 30 } });
    const turn = await say(`Résume ce texte :\n${ARTICLE}`);
    expect(turn.waiting[0]?.message).toMatch(/^Je lis ton texte\. Il est long : jusqu’à \d+ min la première fois, et tu peux l’arrêter/);
  });

  it('la tête ne relit jamais l’annonce de Jarvis : elle répond à chaque fois', async () => {
    const { say, saved, requests } = build({ qwen4: true, echo: 'lue' });
    await say(`Résume ce texte :\n${ARTICLE}`);
    for (const question of ['Qui est Quentin ?', 'Et Rosalie, elle fait quoi ?', 'Réfléchis bien : et la fin du texte ?']) {
      const turn = await say(question);
      expect(turn.reply).toBe(`${core.TETE_HANDOFF_NOTICE}\n\nVoici ma réponse.`);
      expect(turn.requests.filter((request) => request.model.startsWith('qwen4'))).toHaveLength(1);
    }
    expect(requests.some((request) => request.messages.some((content) => content.includes(core.TETE_HANDOFF_NOTICE)))).toBe(false);
    // Rien n'est retiré de la discussion enregistrée.
    expect((await saved()).filter((message) => message.content === core.TETE_HANDOFF_NOTICE)).toHaveLength(4);
  });

  it('une réponse vide est retentée une fois, puis dite', async () => {
    const { say, saved } = build({ qwen4: true, echo: 'toujours' });
    const turn = await say('Réfléchis bien : dans quel ordre repeindre une pièce ?');
    expect(turn.requests.filter((request) => request.model.startsWith('qwen4'))).toHaveLength(2);
    expect(turn.errors.map((error) => error.message)).toEqual(['Je n’ai pas pu répondre. Réessaie dans un instant.']);
    expect((await saved()).filter((message) => message.content === core.TETE_HANDOFF_NOTICE)).toHaveLength(1);
  });

  it('la dernière ligne d’un journal n’est pas un ordre : le résumé va à la tête', async () => {
    const { say } = build({ qwen4: true });
    const turn = await say(`Résume ce texte :\n${ARTICLE}\nÀ 8 h 34, Oriane a rangé les caisses dans l'atelier nord. Rien d'autre à signaler.`);
    expect(turn.route).toMatchObject({ team: 'tete' });
    expect(turn.tools).toEqual([]);
  });

  it('arrêtée pendant la lecture : la phrase d’après garde le texte, et Jarvis dit qu’il le lit', async () => {
    const options: BuildOptions = { qwen4: true, never: true, isModelLoaded: async () => true, waitingClock: { everyMs: 30 } };
    const { say, session } = build(options);
    const reading = say(`Résume ce texte :\n${ARTICLE}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
    session.cancel();
    await reading;
    options.never = false;
    options.slowMs = 150;
    const said = (turn: Awaited<ReturnType<typeof say>>) => turn.waiting.map((event) => event.message).join();
    const back = await say('Traduis en anglais.');
    expect(back.route?.team).toBe('tete');
    expect(back.requests.at(-1)!.messages.join()).toContain('Rosalie');
    expect(said(back)).toContain('Je lis ton texte');
    // Lu, cette fois : plus d'annonce.
    expect(said(await say('Qui est Quentin ?'))).not.toContain('Je lis ton texte');
  });
});

describe('un jeu tourne', () => {
  it('un seul serveur : aucun modèle appelé, Jarvis dit pourquoi, et ce qui se fait sans modèle marche', async () => {
    const { say, requests } = build({ game: { playing: true, petite: false } });
    for (const text of ['Raconte-moi quelque chose sur les phares', 'Réfléchis bien et fais-moi un plan de rangement', 'Que penses-tu de la couleur bleue ?']) expect((await say(text)).reply, text).toBe(core.GAME_HOLD_REPLY);
    expect((await say('Il est quelle heure ?')).route?.team).toBe('horloge');
    expect((await say('Combien font 12 fois 12 ?')).reply).toContain('144');
    expect((await say('Mets du jazz')).tools).toContain('spotify_play');
    expect((await say('Pause')).tools).toContain('spotify_pause');
    expect((await say('Il fait quel temps demain ?')).reply).toContain('Pour quel endroit');
    expect(requests).toEqual([]);
  });

  it('le petit modèle seul sur la petite carte répond ; la tête attend', async () => {
    const { say, requests } = build({ qwen4: true, game: { playing: true, petite: true } });
    expect((await say('Raconte-moi quelque chose sur les phares')).reply).toBe('Voici ma réponse.');
    expect((await say('Réfléchis bien et fais-moi un plan de rangement du garage')).reply).toBe(core.GAME_HOLD_REPLY);
    expect((await say(`Résume ce texte :\n${ARTICLE}`)).reply).toBe(core.GAME_HOLD_REPLY);
    expect(requests.some((request) => request.model.startsWith('qwen4'))).toBe(false);
  });

  it('« réponds quand même » reprend la demande laissée de côté', async () => {
    const { say } = build({ qwen4: true, game: { playing: true, petite: true } });
    const asked = 'Réfléchis bien et fais-moi un plan de rangement du garage';
    expect((await say(asked)).reply).toBe(core.GAME_HOLD_REPLY);
    const turn = await say('Réponds quand même');
    expect(turn.route).toMatchObject({ team: 'tete' });
    expect(turn.requests.at(-1)!.lastUser).toContain('plan de rangement du garage');
  });

  it('sans chef d’orchestre non plus, aucun modèle n’est appelé', async () => {
    const { say, requests } = build({ orchestra: null, game: { playing: true, petite: false } });
    expect((await say('Raconte-moi quelque chose sur les phares')).reply).toBe(core.GAME_HOLD_REPLY);
    expect(requests).toEqual([]);
  });
});
