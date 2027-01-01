import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '../shared/ipc.js';

/**
 * Bugs trouvés par l'utilisateur sur son téléphone le 22 décembre 2026, rejoués dans une vraie
 * session de chat (modèles et outils simulés, aucun réseau) :
 * - « Réfléchis bien compare-moi deux alimentations de B ouates » lançait Spotify ;
 * - « Compare-moi deux alimentations de 1000 W » renvoyait vers des sites, sans chercher ;
 * - Qwen 4 ne donnait plus de nouvelles pendant son chargement.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-22-dec-'));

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

const PHRASE = 'Réfléchis bien compare-moi deux alimentations de B ouates';

interface Captured {
  model: string;
  system: string;
  tools: string[];
  lastUser: string;
  transport: unknown;
  /** Serveur de modèles visé par la demande. */
  baseUrl: string | undefined;
}

interface BuildOptions {
  orchestra?: unknown;
  /** Réponse du cerveau qui trie. */
  brain?: string;
  /** Réponse du cerveau à la seconde question (« demande » ou « charabia » ?). Absent : « charabia ». */
  understandable?: string | 'erreur';
  /** Qwen 4 installé ? */
  qwen4?: boolean;
  /** Attente avant le premier mot du modèle d'équipe (ms). */
  slowMs?: number;
  /** Le modèle d'équipe ne répond jamais (jusqu'à l'arrêt). */
  never?: boolean;
  /** Le modèle d'équipe écrit sa réponse en plusieurs morceaux, un tous les `everyMs`. */
  stream?: { chunks: number; everyMs: number };
  heavyFetch?: typeof fetch;
  isModelLoaded?: (model: string) => Promise<boolean | null>;
  heavyWaiting?: () => string | null;
  heavyTurn?: (signal: AbortSignal) => Promise<() => void>;
  /** Qwen 4 partagé avec VX. */
  vx?: boolean;
  waitingClock?: { everyMs?: number; quietMs?: number; deadlineMs?: number };
  /** Une carte graphique par modèle : adresse du serveur de chaque rôle (ou `null` : pas prêt). */
  ollamaUrlFor?: (role: 'parole' | 'tete') => string | null;
}

function build(options: BuildOptions = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.vx ? { vx: { enabled: true } } : {}),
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
    hasModel: async () => options.qwen4 === true,
    ...(options.heavyFetch ? { heavyFetch: options.heavyFetch } : {}),
    ...(options.isModelLoaded ? { isModelLoaded: options.isModelLoaded } : {}),
    ...(options.heavyTurn ? { heavyTurn: options.heavyTurn } : {}),
    ...(options.heavyWaiting ? { heavyWaiting: options.heavyWaiting } : {}),
    ...(options.waitingClock ? { waitingClock: options.waitingClock } : {}),
    ...(options.ollamaUrlFor ? { ollamaUrlFor: options.ollamaUrlFor } : {}),
  });
  let conversationId: string | null = null;
  const say = async (text: string, source?: 'voice') => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => events.push(event),
    } as unknown as Electron.WebContents;
    const before = requests.length;
    const toolsBefore = toolCalls.length;
    await session.send(sender, { conversationId, text, ...(source ? { source } : {}) });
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
  return { say, saved, requests, toolCalls };
}

describe('une phrase mal transcrite ne lance jamais la musique', () => {
  it('la phrase du 22 décembre : Jarvis demande la valeur, puis Qwen 4 compare pour de vrai', async () => {
    const { say, saved } = build({ qwen4: true });
    const first = await say(PHRASE);
    expect(first.reply).toBe('Tu veux dire combien de watts ?');
    expect(first.tools).toEqual([]);
    expect(first.requests).toEqual([]);

    const second = await say('1000');
    expect(second.route).toMatchObject({ team: 'tete', how: 'express', model: 'qwen4:35b-a3b' });
    expect(second.tools).toEqual(['web_search_current', 'web_research']);
    expect(second.tools).not.toContain('spotify_play');
    const request = second.requests.at(-1)!;
    expect(request.model).toBe('qwen4:35b-a3b');
    expect(request.lastUser).toContain('Réfléchis bien compare-moi deux alimentations de 1000 watts');
    expect(request.system).toContain('PROTOCOLE COMPARAISON');
    expect(request.system).toContain('ne le renvoie jamais vers un site');
    expect(second.reply.startsWith(core.TETE_HANDOFF_NOTICE)).toBe(true);
    expect(second.reply).toContain('Voici ma réponse.');
    // Ce qui est enregistré reste ce que l'utilisateur a dit.
    const users = (await saved()).filter((message) => message.role === 'user').map((message) => message.content);
    expect(users).toEqual([PHRASE, '1000']);
  });

  it('avec la valeur dite juste avant : « Tu veux dire 1000 watts ? », puis « oui »', async () => {
    const { say } = build({ qwen4: true });
    await say('Compare-moi deux alimentations de 1000 W');
    const asked = await say(PHRASE);
    expect(asked.reply).toBe('Tu veux dire 1000 watts ?');
    expect(asked.tools).toEqual([]);
    const yes = await say('Oui');
    expect(yes.route).toMatchObject({ team: 'tete' });
    expect(yes.requests.at(-1)?.lastUser).toContain('alimentations de 1000 watts');
    expect(yes.tools).not.toContain('spotify_play');
  });

  it('« non » abandonne la demande, sans rien lancer', async () => {
    const { say } = build({ qwen4: true });
    await say(PHRASE);
    const no = await say('Non');
    expect(no.reply).toBe('D’accord. Redis-moi ta demande avec la bonne valeur.');
    expect(no.tools).toEqual([]);
    expect(no.requests).toEqual([]);
  });

  it('un titre dit sans verbe de musique : Jarvis demande, « oui » lance la lecture', async () => {
    const { say } = build();
    const asked = await say('On Verra de Nekfeu');
    expect(asked.reply).toBe('Tu veux que je mette de la musique ?');
    expect(asked.tools).toEqual([]);
    expect(asked.requests).toEqual([]);
    const yes = await say('oui');
    expect(yes.route).toMatchObject({ team: 'musique' });
    expect(yes.toolCalls).toEqual([{ name: 'spotify_play', arguments: { query: 'On Verra de Nekfeu' } }]);
  });

  it('« non » : pas de musique ; une autre phrase est une nouvelle demande', async () => {
    const { say } = build();
    await say('On Verra de Nekfeu');
    const no = await say('non merci');
    expect(no.reply).toBe('D’accord, pas de musique. Redis-moi ce que tu voulais.');
    expect(no.tools).toEqual([]);
    await say('On Verra de Nekfeu');
    const other = await say('Bonjour, comment vas-tu ?');
    expect(other.reply).toBe('Voici ma réponse.');
    expect(other.tools).toEqual([]);
    // La question n'attend plus : « oui » plus tard ne lance rien.
    const late = await say('oui');
    expect(late.tools).toEqual([]);
  });

  it('la musique demandée clairement part toujours tout de suite', async () => {
    const { say } = build();
    const clear = await say('Mets On Verra de Nekfeu');
    expect(clear.route).toMatchObject({ team: 'musique', how: 'express' });
    expect(clear.toolCalls).toEqual([{ name: 'spotify_play', arguments: { query: 'On Verra de Nekfeu' } }]);
  });

  it('le cerveau choisit la musique pour une phrase qui n’en parle pas : Jarvis demande d’abord', async () => {
    const { say } = build({ brain: 'musique' });
    const asked = await say('explique-moi le truc de machin chose bidule');
    expect(asked.reply).toBe('Tu veux que je mette de la musique ?');
    expect(asked.tools).toEqual([]);
    // Seul le cerveau a été appelé, pas le modèle de l'équipe.
    expect(asked.requests.map((request) => request.system.includes('chef d’orchestre'))).toEqual([true]);
    const yes = await say('oui');
    expect(yes.route).toMatchObject({ team: 'musique' });
    expect(yes.requests.at(-1)?.lastUser).toContain('explique-moi le truc de machin chose bidule');
  });

  it('une phrase que le cerveau ne comprend pas : « Je n’ai pas compris, tu peux répéter ? »', async () => {
    const { say } = build({ brain: 'incompris' });
    const lost = await say('bidule machin de la tralala pouet');
    expect(lost.reply).toBe('Je n’ai pas compris, tu peux répéter ?');
    expect(lost.tools).toEqual([]);
    // Le tri, puis la seconde question (« demande » ou « charabia » ? → charabia) : aucune équipe n'est appelée.
    expect(lost.requests).toHaveLength(2);
    expect(lost.requests[0]?.system).toContain('réponds : incompris');
    expect(lost.requests[1]?.system).toContain('des mots sans suite qui ne veulent rien dire');
    expect(lost.requests[1]?.lastUser).toBe('Phrase : « bidule machin de la tralala pouet »');
    expect(lost.route).toMatchObject({ team: 'incompris', label: 'Pas compris' });
  });

  it('une demande claire que personne ne sait faire n’est pas « incomprise » : l’équipe Conversation répond (mesuré le 23 décembre)', async () => {
    // Le 7B et le 4B répondaient « incompris » au tri pour « ferme les volets » ou « commande-moi une pizza ».
    const { say } = build({ brain: 'incompris', understandable: 'Demande.' });
    const clear = await say('ferme les volets du salon');
    expect(clear.reply).not.toContain('Je n’ai pas compris');
    expect(clear.reply).toContain('Voici ma réponse.');
    expect(clear.route).toMatchObject({ team: 'conversation' });
    expect(clear.requests).toHaveLength(3);
    expect(clear.tools).toEqual([]);
    // L'équipe sait qu'aucun outil ne fait ça : elle le dit, sans prétendre agir.
    expect(clear.requests[2]?.system).toContain('AUCUN OUTIL POUR CETTE DEMANDE');
    // Une demande ordinaire ne reçoit pas cette consigne.
    const usual = await build({ brain: 'conversation' }).say('Bonjour, comment vas-tu ?');
    expect(usual.requests.at(-1)?.system).not.toContain('AUCUN OUTIL POUR CETTE DEMANDE');
  });

  it('la seconde question échoue ou répond autre chose que « charabia » : jamais « je n’ai pas compris » sur un doute', async () => {
    const broken = await build({ brain: 'incompris', understandable: 'erreur' }).say('ferme les volets du salon');
    expect(broken.route).toMatchObject({ team: 'conversation' });
    expect(broken.reply).toContain('Voici ma réponse.');
    const vague = await build({ brain: 'incompris', understandable: 'peut-être' }).say('ferme les volets du salon');
    expect(vague.route).toMatchObject({ team: 'conversation' });
  });

  it('une hésitation seule : même phrase, sans aucun modèle', async () => {
    const { say } = build();
    const lost = await say('Euh…');
    expect(lost.reply).toBe('Je n’ai pas compris, tu peux répéter ?');
    expect(lost.requests).toEqual([]);
  });

  it('sans chef d’orchestre : un titre dit seul ne lance plus Spotify non plus', async () => {
    const { say } = build({ orchestra: null });
    const asked = await say('On Verra de Nekfeu');
    expect(asked.reply).toBe('Tu veux que je mette de la musique ?');
    expect(asked.tools).toEqual([]);
    const yes = await say('oui');
    expect(yes.toolCalls).toEqual([{ name: 'spotify_play', arguments: { query: 'On Verra de Nekfeu' } }]);
  });
});

describe('« compare », « quel est le meilleur », « avant d’acheter » : une vraie recherche', () => {
  it('sans Qwen 4 : l’équipe Internet cherche avant de répondre, jamais de mémoire', async () => {
    const { say } = build();
    const turn = await say('Compare-moi deux alimentations de 1000 W');
    expect(turn.route).toMatchObject({ team: 'web', how: 'express' });
    expect(turn.tools).toEqual(['web_search_current', 'web_research']);
    const search = turn.toolCalls[0]?.arguments as { query: string };
    expect(search.query).toBe(`comparatif alimentations de 1000 W ${new Date().getFullYear()}`);
    const request = turn.requests.at(-1)!;
    expect(request.system).toContain('PROTOCOLE COMPARAISON');
    expect(request.tools.every((name) => name.startsWith('web_') || name === 'fetch_page')).toBe(true);
  });

  it('avec Qwen 4 : un achat passe à la tête, avec la même recherche', async () => {
    const { say } = build({ qwen4: true });
    const turn = await say('Quel est le meilleur écran 27 pouces pour jouer ?');
    expect(turn.route).toMatchObject({ team: 'tete', model: 'qwen4:35b-a3b' });
    expect(turn.tools[0]).toBe('web_search_current');
  });
});

describe('un autre modèle comme tête, par ce seul réglage (carte 14)', () => {
  it('« demande à Qwen 4 » reste compris et part au nouveau modèle ; son nom ne se lit que dans le détail', async () => {
    const { say, requests } = build({ qwen4: true, orchestra: { enabled: true, brain: 'petit:7b', qwen4Model: 'nouveau:32b' } });
    for (const phrase of ['Demande à Qwen 4 de me faire un plan pour ranger l’atelier', 'Demande à ta tête de me faire un plan pour ranger l’atelier', 'Réfléchis bien, compare-moi deux alimentations de 1000 watts']) {
      const turn = await say(phrase);
      expect([phrase, turn.route?.team, turn.route?.model]).toEqual([phrase, 'tete', 'nouveau:32b']);
      expect(turn.requests.at(-1)?.model).toBe('nouveau:32b');
      expect(turn.reply).toContain('Voici ma réponse.');
      const dit = [turn.reply, ...turn.waiting.map((event) => event.message)].join(' ');
      expect(dit).not.toMatch(/qwen|nouveau:32b/i);
    }
    // La discussion ordinaire garde son petit modèle, et l'ancien nom n'est plus demandé à personne.
    expect((await say('Bonjour, comment vas-tu ?')).requests.at(-1)?.model).toBe('petit:7b');
    expect(new Set(requests.map((request) => request.model))).toEqual(new Set(['petit:7b', 'nouveau:32b']));
  });
});

describe('des nouvelles pendant que Qwen 4 travaille', () => {
  it('« Je charge Qwen 4… » puis « Qwen 4 réfléchit… », et plus rien dès que la réponse arrive', async () => {
    let asked = 0;
    const patient = (async () => new Response('')) as typeof fetch;
    const { say } = build({
      qwen4: true,
      slowMs: 400,
      heavyFetch: patient,
      isModelLoaded: async () => (asked++ < 2 ? false : true),
      waitingClock: { everyMs: 60 },
    });
    const turn = await say('Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    expect(turn.route).toMatchObject({ team: 'tete' });
    const news = turn.waiting.map((event) => event.message);
    expect(news.length).toBeGreaterThanOrEqual(3);
    expect(news[0]).toMatch(/^Je charge mon grand modèle… \(\d+ s\)$/);
    expect(news.some((message) => message.startsWith('Je réfléchis…'))).toBe(true);
    expect(turn.waiting.every((event) => event.overdue === undefined)).toBe(true);
    // La première nouvelle part tout de suite, avant même la réponse du modèle.
    const types = turn.events.map((event) => event.type);
    expect(types.indexOf('waiting')).toBeLessThan(types.lastIndexOf('delta'));
    expect(types.lastIndexOf('waiting')).toBeLessThan(types.lastIndexOf('delta'));
    expect(turn.reply).toContain('Voici ma réponse.');
    // Le transport sans délai va à la tête seulement, jamais au cerveau qui trie.
    const tete = turn.requests.find((request) => request.model === 'qwen4:35b-a3b');
    expect(tete?.transport).toBe(patient);
  });

  it('VX se sert de Qwen 4 : dit tout de suite, puis Jarvis répond', async () => {
    let regards = 0;
    const { say } = build({
      qwen4: true,
      slowMs: 400,
      isModelLoaded: async () => true,
      heavyWaiting: () => ((regards += 1) > 1 && regards < 5 ? 'VX se sert de Qwen 4 : j’attends mon tour' : null),
      waitingClock: { everyMs: 200 },
    });
    const turn = await say('Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    const news = turn.waiting.map((event) => event.message);
    expect(news[0]).toMatch(/^Je réfléchis…/);
    expect(news[1]).toMatch(/^VX se sert de Qwen 4 : j’attends mon tour… \(\d+ s\)$/);
    expect(turn.reply).toContain('Voici ma réponse.');
  });

  describe('Qwen 4 trie aussi les demandes, et VX s’en sert', () => {
    const PHRASE = 'VX se sert de Qwen 4 : j’attends mon tour';
    const orchestra = { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' as const };
    const demande = 'Que penses-tu des chats qui dorment toute la journée';

    it('le tri attend son tour, une seule fois, et le dit une seule fois à voix haute', async () => {
      const order: string[] = [];
      let waits = false;
      let looks = 0;
      const { say, requests } = build({
        qwen4: true,
        vx: true,
        orchestra,
        slowMs: 300,
        waitingClock: { everyMs: 80 },
        // Attente pendant le tri, puis de nouveau au début de la réponse.
        heavyWaiting: () => (waits || (requests.length > 1 && (looks += 1) < 3) ? PHRASE : null),
        heavyTurn: async () => {
          order.push(`pris après ${requests.length} appel`);
          waits = true;
          await new Promise((resolve) => setTimeout(resolve, 500));
          waits = false;
          return () => void order.push(`rendu après ${requests.length} appel`);
        },
      });
      const turn = await say(demande, 'voice');
      expect(order).toEqual(['pris après 0 appel', 'rendu après 1 appel']);
      expect(turn.waiting.filter((event) => event.message.startsWith(PHRASE)).length).toBeGreaterThanOrEqual(2);
      expect(turn.waiting.filter((event) => event.say === `${PHRASE}.`)).toHaveLength(1);
      expect(turn.reply).toContain('Voici ma réponse.');
    });

    it('dix minutes derrière VX : c’est dit, et aucun modèle n’est appelé', async () => {
      const { say } = build({ qwen4: true, vx: true, orchestra, heavyTurn: async () => Promise.reject(new Error('VX se sert encore de Qwen 4 : j’arrête.')) });
      const turn = await say(demande);
      expect(turn.reply).toContain('VX se sert encore de Qwen 4 : j’arrête.');
      expect(turn.requests).toHaveLength(0);
    });

    it('partage coupé, ou demande lue par règle : jamais d’attente', async () => {
      let taken = 0;
      const heavyTurn = async () => ((taken += 1), () => undefined);
      await build({ qwen4: true, orchestra, heavyTurn }).say(demande);
      await build({ qwen4: true, vx: true, orchestra, heavyTurn }).say('quelle heure est-il ?');
      expect(taken).toBe(0);
    });
  });

  it('attendre VX ne compte pas dans le temps laissé à Qwen 4, et sa phrase ne reste pas', async () => {
    const until = Date.now() + 500;
    const { say } = build({
      qwen4: true,
      slowMs: 700,
      isModelLoaded: async () => true,
      heavyWaiting: () => (Date.now() < until ? 'VX se sert de Qwen 4 : j’attends mon tour' : null),
      waitingClock: { everyMs: 400, deadlineMs: 600 },
    });
    const turn = await say('Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    expect(turn.reply).toContain('Voici ma réponse.');
    const news = turn.waiting.map((event) => event.message);
    expect(news[0]).toMatch(/^VX se sert de Qwen 4/);
    expect(news.at(-1)).toMatch(/^Je réfléchis…/);
  });

  it('pendant que la réponse de Qwen 4 s’écrit, plus de « Qwen 4 réfléchit… » (essai réel du 23 décembre : il continuait)', async () => {
    const { say } = build({
      qwen4: true,
      slowMs: 700,
      // La réponse s'écrit pendant 1,5 s, un morceau toutes les 30 ms, avec des nouvelles prévues toutes
      // les 500 ms : il y en aurait deux au moins si l'écriture ne les arrêtait pas. Avec 60 ms, un PC
      // chargé qui livrait deux morceaux à plus de 60 ms d'écart faisait un vrai silence, et un faux échec.
      stream: { chunks: 50, everyMs: 30 },
      isModelLoaded: async () => true,
      waitingClock: { everyMs: 500 },
    });
    const turn = await say('Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    expect(turn.waiting.length).toBeGreaterThanOrEqual(1);
    const firstPiece = turn.events.findIndex((event) => event.type === 'delta' && event.text.startsWith('morceau 1.'));
    const lastNews = turn.events.map((event) => event.type).lastIndexOf('waiting');
    expect(firstPiece).toBeGreaterThan(-1);
    expect(lastNews).toBeLessThan(firstPiece);
    expect(turn.reply).toContain('morceau 50.');
  });

  it('un tour ordinaire ne dit rien, et garde le transport habituel', async () => {
    const patient = (async () => new Response('')) as typeof fetch;
    const { say } = build({ qwen4: true, slowMs: 150, heavyFetch: patient, waitingClock: { everyMs: 40 } });
    const turn = await say('Bonjour, comment vas-tu ?');
    expect(turn.waiting).toEqual([]);
    expect(turn.requests.every((request) => request.transport === undefined)).toBe(true);
  });

  it('un tour ordinaire qui traîne finit par donner des nouvelles', async () => {
    const { say } = build({ slowMs: 400, waitingClock: { everyMs: 50, quietMs: 100 } });
    const turn = await say('Bonjour, comment vas-tu ?');
    expect(turn.waiting.length).toBeGreaterThanOrEqual(1);
    expect(turn.waiting[0]?.message).toMatch(/^Je travaille toujours dessus… \(\d+ s\)$/);
  });

  it('au-delà du plafond, Jarvis arrête et le dit', async () => {
    const { say } = build({ qwen4: true, never: true, waitingClock: { everyMs: 50, deadlineMs: 300 } });
    const turn = await say('Réfléchis bien, compare-moi deux alimentations de 1000 watts');
    expect(turn.errors).toHaveLength(1);
    expect(turn.errors[0]?.message).toContain('Je n’ai pas fini');
    expect(turn.events.at(-1)?.type).toBe('done');
  });
});

describe('une carte graphique par modèle : chaque demande va au serveur de son rôle', () => {
  const PAROLE = 'http://127.0.0.1:11435';
  const TETE = 'http://127.0.0.1:11436';
  const split = (role: 'parole' | 'tete'): string => (role === 'tete' ? TETE : PAROLE);

  it('le cerveau qui trie et l’équipe qui parle vont sur une carte, Qwen 4 sur l’autre', async () => {
    const { say } = build({ qwen4: true, brain: 'conversation', ollamaUrlFor: split });
    const light = await say('Raconte-moi une blague sur les pingouins');
    expect(light.requests.map((request) => [request.model, request.baseUrl])).toEqual([
      ['qwen2.5:7b', PAROLE],
      ['qwen2.5:7b', PAROLE],
    ]);

    const heavy = await say('Réfléchis bien, fais-moi un plan détaillé pour ranger mon garage');
    expect(heavy.route).toMatchObject({ team: 'tete', model: 'qwen4:35b-a3b' });
    expect(heavy.requests.at(-1)).toMatchObject({ model: 'qwen4:35b-a3b', baseUrl: TETE });
    expect(heavy.requests.filter((request) => request.model === 'qwen4:35b-a3b').every((request) => request.baseUrl === TETE)).toBe(true);
  });

  it('serveurs pas prêts (ou réglage absent) : le serveur habituel, exactement comme avant', async () => {
    const before = build({ qwen4: true, brain: 'conversation' });
    const notReady = build({ qwen4: true, brain: 'conversation', ollamaUrlFor: () => null });
    for (const text of ['Raconte-moi une blague sur les pingouins', 'Réfléchis bien, fais-moi un plan détaillé pour ranger mon garage']) {
      const a = await before.say(text);
      const b = await notReady.say(text);
      expect(b.requests.map((request) => [request.model, request.baseUrl])).toEqual(a.requests.map((request) => [request.model, request.baseUrl]));
      expect(b.requests.some((request) => request.baseUrl === PAROLE || request.baseUrl === TETE)).toBe(false);
    }
  });

  it('Qwen 4 choisi comme cerveau de tout : tout va sur sa carte', async () => {
    const { say } = build({
      qwen4: true,
      brain: 'conversation',
      orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' },
      ollamaUrlFor: split,
    });
    const turn = await say('Raconte-moi une blague sur les pingouins');
    expect(turn.requests.length).toBeGreaterThan(0);
    expect(turn.requests.every((request) => request.model === 'qwen4:35b-a3b' && request.baseUrl === TETE)).toBe(true);
  });

  it('sans chef d’orchestre, le chat ne passe jamais par les serveurs de Jarvis', async () => {
    const { say } = build({ orchestra: null, ollamaUrlFor: split });
    const turn = await say('Raconte-moi une blague sur les pingouins');
    expect(turn.requests.length).toBeGreaterThan(0);
    expect(turn.requests.some((request) => request.baseUrl === PAROLE || request.baseUrl === TETE)).toBe(false);
  });
});
