import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '../../shared/ipc.js';

/**
 * Essai en vrai (22 décembre 2026) : « Réfléchis bien, compare-moi deux alimentations de 1000 watts »
 * envoyé par un faux téléphone au vrai serveur du téléphone, à une vraie session de chat, au vrai
 * Ollama et au vrai Qwen 4 (déchargé d'abord : il doit se recharger). Seule la recherche sur Internet
 * est simulée (résultats fixes), pour que l'essai ne dépende pas du réseau.
 *
 * Ce que l'essai regarde : des nouvelles pendant l'attente (« Je charge Qwen 4… »), jamais plus de
 * 12 secondes sans une ligne vers le téléphone, une réponse à la fin ; puis la même demande avec un
 * téléphone qui coupe sa connexion au bout de quelques secondes et retrouve la réponse (`/api/turn`,
 * puis la discussion enregistrée).
 *
 * Ne tourne pas dans `npm test` (il charge Qwen 4 : la carte graphique doit être libre) :
 *   JARVIS_SIMULATION=1 [SIM_OLLAMA=http://127.0.0.1:11434] npx vitest run src/main/phone/qwen4-telephone.sim.test.ts
 * Une carte graphique par modèle : `SIM_OLLAMA` = le serveur du cerveau qui parle, `SIM_OLLAMA_TETE` =
 * celui de Qwen 4 ; la session y envoie chaque demande comme le fait Jarvis (`ollamaUrlFor`).
 */
const enabled = process.env.JARVIS_SIMULATION === '1';
const OLLAMA = (process.env.SIM_OLLAMA ?? 'http://127.0.0.1:11434').replace(/\/+$/, '');
/** Serveur de Qwen 4 : le même, sauf avec deux serveurs (un par carte). */
const OLLAMA_TETE = (process.env.SIM_OLLAMA_TETE ?? OLLAMA).replace(/\/+$/, '');
const PHRASE = 'Réfléchis bien, compare-moi deux alimentations de 1000 watts';
const userData = mkdtempSync(join(tmpdir(), 'jarvis-qwen4-telephone-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));

const SOURCES = [
  {
    title: 'Comparatif alimentations 1000 W 2026 : Corsair RM1000x contre be quiet! Straight Power 12',
    url: 'https://exemple.test/comparatif-alimentations-1000w',
    snippet:
      'Corsair RM1000x (2024) : 80 Plus Gold, Cybenetics Gold, ATX 3.1, connecteur 12V-2x6, ventilateur 140 mm, garantie 10 ans, environ 190 €. be quiet! Straight Power 12 1000 W : 80 Plus Platinum, ATX 3.0, très silencieuse (ventilateur Silent Wings 135 mm), garantie 10 ans, environ 230 €.',
  },
  {
    title: 'Test Seasonic Focus GX-1000 ATX 3.1',
    url: 'https://exemple.test/test-seasonic-focus-gx-1000',
    snippet: 'Seasonic Focus GX-1000 : 80 Plus Gold, ATX 3.1, compacte (140 mm), garantie 10 ans, environ 180 €. Un peu plus bruyante en charge que la RM1000x.',
  },
];

describe.skipIf(!enabled)('Qwen 4 sur le téléphone, en vrai (Ollama et Qwen 4 réels)', () => {
  it(
    'donne des nouvelles pendant l’attente, répond, et la réponse se retrouve après une coupure',
    async () => {
      const core = await import('@jarvis/core');
      const { createToolManager } = await import('../tools/index.js');
      const { ChatSession } = await import('../session.js');
      const { SpotifyBridge } = await import('../media/SpotifyBridge.js');
      const { SiteBlockBridge } = await import('../siteblock/SiteBlockBridge.js');
      const { PersonalizationStore } = await import('../personalization.js');
      const { KnowledgeStore } = await import('../knowledge.js');
      const { createInstalledModels } = await import('../ollamaInstalled.js');
      const { createLoadedModels } = await import('../ollamaLoaded.js');
      const { patientFetch } = await import('../developer/models/patientFetch.js');
      const { PhoneServer } = await import('./server.js');
      const { PhoneStore } = await import('./store.js');

      const settings = core.parseSettings({
        provider: 'ollama',
        model: 'qwen2.5:7b',
        baseUrl: OLLAMA,
        orchestra: { enabled: true, brain: 'qwen2.5:7b' },
      });
      const getSettings = () => settings;
      const qwen4 = core.qwen4ModelOf(settings.orchestra);
      const installed = createInstalledModels();
      const loaded = createLoadedModels();
      expect(await installed.has(OLLAMA, qwen4), `${qwen4} doit être installé dans Ollama`).toBe(true);

      const tools = createToolManager({
        getSettings,
        searchRegistry: core.createDefaultSearchRegistry(),
        marketDataRegistry: core.createDefaultMarketDataRegistry(),
        spotify: new SpotifyBridge(getSettings),
        siteBlock: new SiteBlockBridge(getSettings),
        personalization: new PersonalizationStore(),
        knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
      });
      // Internet simulé : des résultats fixes, les mêmes pour chaque outil de recherche.
      const toolCalls: string[] = [];
      const realExecute = tools.execute.bind(tools);
      tools.execute = async (call, context) => {
        toolCalls.push(call.name);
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
        const text = SOURCES.map((source, index) => `[${index + 1}] ${source.title}\n${source.url}\n${source.snippet}`).join('\n\n');
        if (call.name === 'web_search_current') {
          return fake(`Recherche web du 22 décembre 2026.\n\n${text}`, {
            searchedAt: '2026-12-22T18:49:00.000Z',
            question: PHRASE,
            query: 'comparatif alimentations 1000 watts 2026',
            newsQuery: 'comparatif alimentations 1000 watts 2026',
            attempts: [],
            providersUsed: ['duckduckgo'],
            sources: SOURCES.map((source, index) => ({
              index: index + 1,
              ...source,
              domain: 'exemple.test',
              providerId: 'duckduckgo',
              providerLabel: 'DuckDuckGo',
              kind: 'web',
            })),
          });
        }
        if (call.name === 'web_research' || call.name === 'web_search' || call.name === 'fetch_page') return fake(text);
        return realExecute(call, context);
      };

      const store = new core.InMemoryConversationStore();
      const session = new ChatSession({
        registry: core.createDefaultRegistry(),
        tools,
        store,
        auditLog: new core.InMemoryAuditLogStore(),
        getSettings,
        voice: { hasApiKey: () => false } as never,
        personalization: { get: async () => core.emptyPersonalization() } as never,
        knowledge: { indexConversation: async () => 0 } as never,
        localLearning: { recordTurn: async () => undefined } as never,
        hasModel: (model) => installed.has(OLLAMA, model),
        heavyFetch: patientFetch,
        isModelLoaded: (model) => loaded.isLoaded(OLLAMA_TETE, model),
        ...(OLLAMA_TETE !== OLLAMA ? { ollamaUrlFor: (role: 'parole' | 'tete') => (role === 'tete' ? OLLAMA_TETE : OLLAMA) } : {}),
      });
      const phoneStore = new PhoneStore(() => join(userData, 'phone.json'));
      const server = new PhoneServer({
        store: phoneStore,
        chat: {
          send: (sender, input) => session.send(sender as unknown as Electron.WebContents, input),
          respondConfirmation: (id, approved) => session.respondConfirmation(id, approved),
          cancel: () => session.cancel(),
        },
        validateTeam: async () => ({ ok: true }),
        conversation: (id) => store.get(id),
        icon: async () => null,
        version: () => '5.0.84',
        phoneVoice: async () => 'device',
      });
      await server.start(0);
      const port = server.port!;
      const { token } = await phoneStore.addDevice('iPhone');
      const headers = { Host: 'pc.tail.ts.net', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const getJson = async (path: string): Promise<unknown> =>
        (await fetch(`http://127.0.0.1:${port}${path}`, { headers: { Authorization: `Bearer ${token}` } })).json();

      /** Décharge Qwen 4 : le tour suivant doit le recharger, comme le 22 décembre. */
      const unload = async (): Promise<void> => {
        await fetch(`${OLLAMA_TETE}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: qwen4, keep_alive: 0, prompt: '', stream: false }),
        }).catch(() => undefined);
        for (let i = 0; i < 60 && (await loaded.isLoaded(OLLAMA_TETE, qwen4)) === true; i += 1) await new Promise((r) => setTimeout(r, 500));
      };

      interface Line {
        at: number;
        event: ChatEvent | { type: 'ping' };
      }
      /** Le faux téléphone : envoie la demande, note chaque ligne reçue ; `dropAfterMs` = il coupe. */
      const ask = (dropAfterMs?: number): Promise<{ lines: Line[]; started: number; dropped: boolean }> =>
        new Promise((resolve, reject) => {
          const lines: Line[] = [];
          const started = Date.now();
          let dropped = false;
          const req = request({ host: '127.0.0.1', port, path: '/api/chat', method: 'POST', headers }, (res) => {
            let buffer = '';
            res.setEncoding('utf8');
            res.on('data', (chunk: string) => {
              buffer += chunk;
              const parts = buffer.split('\n');
              buffer = parts.pop() ?? '';
              for (const part of parts.filter(Boolean)) lines.push({ at: Date.now() - started, event: JSON.parse(part) as Line['event'] });
            });
            res.on('end', () => resolve({ lines, started, dropped }));
            res.on('error', () => resolve({ lines, started, dropped }));
          });
          req.on('error', (error) => (dropped ? resolve({ lines, started, dropped }) : reject(error)));
          req.end(JSON.stringify({ text: PHRASE }));
          if (dropAfterMs) {
            setTimeout(() => {
              dropped = true;
              req.destroy();
              resolve({ lines, started, dropped });
            }, dropAfterMs);
          }
        });
      const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

      try {
        // ---------- 1. Le téléphone reste connecté ----------
        await unload();
        const first = await ask();
        const types = first.lines.map((line) => line.event.type);
        const news = first.lines.filter((line): line is Line & { event: Extract<ChatEvent, { type: 'waiting' }> } => line.event.type === 'waiting');
        const deltas = first.lines.filter((line): line is Line & { event: Extract<ChatEvent, { type: 'delta' }> } => line.event.type === 'delta');
        const errors = first.lines.filter((line) => line.event.type === 'error');
        const reply = deltas.map((line) => line.event.text).join('');
        const answerAt = deltas.find((line) => !line.event.text.startsWith('Je passe la main'))?.at ?? null;
        const total = first.lines.at(-1)?.at ?? 0;
        let worstGap = first.lines[0]?.at ?? 0;
        for (let i = 1; i < first.lines.length; i += 1) worstGap = Math.max(worstGap, first.lines[i]!.at - first.lines[i - 1]!.at);
        console.log(
          [
            `[essai 1] téléphone connecté : ${first.lines.length} lignes en ${seconds(total)}`,
            `  annonce : ${seconds(deltas[0]?.at ?? 0)} ; premier mot de la réponse : ${answerAt === null ? 'jamais' : seconds(answerAt)}`,
            `  nouvelles d’attente : ${news.length} ; lignes « ping » : ${types.filter((type) => type === 'ping').length} ; plus long silence : ${seconds(worstGap)}`,
            ...news.map((line) => `    ${seconds(line.at).padStart(8)}  ${line.event.message}`),
            `  outils : ${toolCalls.join(', ') || '(aucun)'}`,
            `  réponse (${reply.length} caractères) : ${reply.slice(0, 600).replace(/\s+/g, ' ')}…`,
            ...errors.map((line) => `  ERREUR : ${(line.event as { message: string }).message}`),
          ].join('\n'),
        );
        expect(errors).toHaveLength(0);
        expect(reply.startsWith('Je passe la main')).toBe(true);
        expect(news.length).toBeGreaterThanOrEqual(1);
        expect(news.some((line) => /Qwen 4/.test(line.event.message))).toBe(true);
        expect(worstGap).toBeLessThan(12_000);
        expect(types.at(-1)).toBe('done');
        expect(reply.replace(/^Je passe la main[^.]*\.\s*/, '').trim().length).toBeGreaterThan(80);
        expect(toolCalls).toContain('web_search_current');
        expect(toolCalls.some((name) => name.startsWith('spotify_'))).toBe(false);

        // ---------- 2. Le téléphone coupe au bout de 8 secondes, puis revient ----------
        await unload();
        const second = await ask(8_000);
        expect(second.dropped).toBe(true);
        const seen: string[] = [];
        interface TurnView {
          active: boolean;
          reply: string;
          news: string | null;
          error: string | null;
          conversationId: string | null;
          elapsedMs: number;
        }
        const readTurn = async (): Promise<TurnView | null> => ((await getJson('/api/turn')) as { turn: TurnView | null }).turn;
        let turn = await readTurn();
        const deadline = Date.now() + 22 * 60_000;
        while (Date.now() < deadline) {
          if (turn?.news && seen.at(-1) !== turn.news) seen.push(turn.news);
          if (!turn || !turn.active) break;
          await new Promise((r) => setTimeout(r, 3_000));
          turn = await readTurn();
        }
        console.log(
          [
            `[essai 2] téléphone coupé après 8 s, puis /api/turn toutes les 3 s : fini en ${seconds(turn?.elapsedMs ?? 0)}`,
            ...seen.map((message) => `    ${message}`),
            `  erreur : ${turn?.error ?? 'aucune'}`,
          ].join('\n'),
        );
        expect(turn).not.toBeNull();
        if (!turn) return;
        expect(turn.active).toBe(false);
        expect(turn.error).toBeNull();
        expect(seen.length).toBeGreaterThanOrEqual(1);
        const saved = (await getJson(`/api/conversation?id=${turn.conversationId}`)) as { messages: Array<{ role: string; content: string }> };
        expect(saved.messages[0]).toEqual({ role: 'user', content: PHRASE });
        const answer = saved.messages.at(-1);
        console.log(`  réponse retrouvée dans la discussion (${answer?.content.length} caractères) : ${answer?.content.slice(0, 300).replace(/\s+/g, ' ')}…`);
        expect(answer?.role).toBe('assistant');
        expect(answer!.content.replace(/^Je passe la main[^.]*\.\s*/, '').trim().length).toBeGreaterThan(80);
      } finally {
        await server.stop();
      }
    },
    45 * 60_000,
  );
});
