import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * Le raccourci de l'iPhone (« Dis Siri, Jarvis ») branché sur une vraie session de chat :
 * - une demande du quotidien (liste de choses à faire) est faite par règles, sans modèle ;
 * - une action à confirmer est refusée d'office (pas d'écran pour lire la carte) : l'outil ne
 *   tourne pas, le modèle n'est pas relancé, et Siri dit la phrase d'accord ;
 * - la discussion est enregistrée dans l'historique du PC, sous « Siri · … ».
 * Le raccourci est joué par de simples requêtes : jamais essayé sur un vrai iPhone.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-phone-siri-session-'));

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
const { PenseBeteService } = await import('./pensebete/service.js');
const { SpotifyBridge } = await import('./media/SpotifyBridge.js');
const { SiteBlockBridge } = await import('./siteblock/SiteBlockBridge.js');
const { PersonalizationStore } = await import('./personalization.js');
const { KnowledgeStore } = await import('./knowledge.js');
const { PhoneServer } = await import('./phone/server.js');
const { PhoneStore } = await import('./phone/store.js');

afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

function post(port: number, path: string, token: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port,
        path,
        method: 'POST',
        headers: { Host: 'pc-essai.tail1a2b.ts.net', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, json: JSON.parse(text) as Record<string, unknown> }));
      },
    );
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

describe('raccourci de l’iPhone + vraie session', () => {
  it('liste de choses à faire sans modèle, puis action à confirmer refusée d’office', async () => {
    const settings = core.parseSettings({ provider: 'ollama', model: 'qwen2.5:7b' });
    const getSettings = () => settings;
    let calls = 0;
    // Le modèle, quand il est appelé, veut créer un dossier : une action qui demande une carte.
    const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
      id: 'ollama',
      label: 'Ollama',
      model: config.model,
      requiresApiKey: false,
      async *streamChat() {
        calls += 1;
        yield {
          type: 'tool_call' as const,
          call: { id: 'c1', name: 'create_folder', arguments: { name: 'Essai raccourci', location: 'documents' } },
        };
        yield { type: 'done' as const, finishReason: 'tool_calls' as const };
      },
    }));
    const pensebete = new PenseBeteService({
      dir: join(userData, 'etat'),
      notesDir: () => join(userData, 'Notes de Jarvis'),
      timers: { set: () => null, clear: () => undefined },
    });
    const tools = createToolManager({
      getSettings,
      searchRegistry: core.createDefaultSearchRegistry(),
      marketDataRegistry: core.createDefaultMarketDataRegistry(),
      spotify: new SpotifyBridge(getSettings),
      siteBlock: new SiteBlockBridge(getSettings),
      personalization: new PersonalizationStore(),
      knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
      pensebete,
    });
    const store = new core.InMemoryConversationStore();
    const auditLog = new core.InMemoryAuditLogStore();
    const newSession = () =>
      new ChatSession({
        registry,
        tools,
        store,
        auditLog,
        getSettings,
        voice: { hasApiKey: () => false } as never,
        personalization: { get: async () => core.emptyPersonalization() } as never,
        knowledge: { indexConversation: async () => 0 } as never,
        localLearning: { recordTurn: async () => undefined } as never,
        pensebete,
      });
    const pageSession = newSession();
    let siriSessions = 0;
    const phoneStore = new PhoneStore(() => join(userData, 'phone.json'));
    const server = new PhoneServer({
      store: phoneStore,
      chat: {
        send: (sender, input) => pageSession.send(sender as unknown as Electron.WebContents, input),
        respondConfirmation: (id, approved) => pageSession.respondConfirmation(id, approved),
        cancel: () => pageSession.cancel(),
      },
      validateTeam: async () => ({ ok: true }),
      conversation: (id) => store.get(id),
      icon: async () => null,
      version: () => '5.0.84',
      phoneVoice: async () => 'device',
      siri: {
        conversations: store,
        chatFor: () => {
          siriSessions += 1;
          const session = newSession();
          return {
            send: (sender, input) => session.send(sender as unknown as Electron.WebContents, input),
            respondConfirmation: (id, approved) => session.respondConfirmation(id, approved),
            cancel: () => session.cancel(),
          };
        },
      },
    });
    await server.start(0);
    try {
      const port = server.port!;
      const { device } = await phoneStore.addDevice('iPhone');
      const key = (await phoneStore.createShortcut(device.id))!.token;

      // 1. Une demande du quotidien : faite par règles, aucun modèle appelé.
      const added = await post(port, '/api/siri', key, { texte: 'Ajoute acheter du lait à ma liste' });
      expect(added.status).toBe(200);
      // La phrase est celle de l'oral : la demande arrive comme une phrase dite.
      expect(added.json).toEqual({ dire: "C'est noté sur ta liste : acheter du lait.", continuer: 'non' });
      expect(calls).toBe(0);
      const lists = (await pensebete.snapshot()).lists;
      expect(lists.flatMap((list) => list.open.map((item) => item.text))).toEqual(['acheter du lait']);

      // 2. Une action à confirmer : la carte est refusée d'office, l'outil ne tourne pas.
      const refused = await post(port, '/api/siri', key, { texte: 'Crée un dossier Essai raccourci' });
      expect(refused.status).toBe(200);
      expect(refused.json).toEqual({ dire: core.SIRI_CONFIRMATION_REFUSAL, continuer: 'non' });
      // Tous les appels refusés : texte fixe, le modèle n'est pas relancé (règle 0.4.10).
      expect(calls).toBe(1);
      expect(existsSync(join(userData, 'Essai raccourci'))).toBe(false);
      const audit = await auditLog.list();
      expect(audit.filter((entry) => entry.toolName === 'create_folder').map((entry) => entry.status)).toEqual(['denied']);

      // 3. Une seule session pour la clé, une seule discussion, enregistrée sous « Siri · ».
      expect(siriSessions).toBe(1);
      const saved = await store.list();
      expect(saved).toHaveLength(1);
      expect(saved[0]!.title.startsWith(core.SIRI_TITLE_PREFIX)).toBe(true);
      const conversation = (await store.get(saved[0]!.id))!;
      expect(conversation.messages.filter((message) => message.role === 'user').map((message) => message.content)).toEqual([
        'Ajoute acheter du lait à ma liste',
        'Crée un dossier Essai raccourci',
      ]);
      const denied = conversation.messages.find((message) => message.role === 'tool' && message.toolName === 'create_folder');
      expect(denied?.toolStatus).toBe('denied');
    } finally {
      await server.stop();
    }
  });
});
