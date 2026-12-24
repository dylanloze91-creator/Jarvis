import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';
import type { TeamToolsPort } from './tools/equipes/index.js';

/**
 * Outils manquants, lot 3a (24 décembre 2026) : les outils réservés aux équipes, dans une vraie
 * session de chat. Aucun vrai modèle (chaque équipe a un script), aucun vrai téléphone, aucune
 * vraie fenêtre ; les fichiers sont dans un dossier temporaire. Phrases inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-outils-equipes-'));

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

afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

type Step = { call: { name: string; arguments: Record<string, unknown> } } | { say: string };

const documents = join(userData, 'Documents');
let sent: string[] = [];
let opened: string[] = [];

beforeEach(() => {
  rmSync(documents, { recursive: true, force: true });
  mkdirSync(documents, { recursive: true });
  sent = [];
  opened = [];
});

const port = (): TeamToolsPort => ({
  files: {
    folders: () => ({ documents, desktop: join(userData, 'Desktop'), downloads: join(userData, 'Downloads'), pictures: join(userData, 'Pictures') }),
    privateFolders: () => [join(userData, 'Jarvis')],
    openPath: async (path) => {
      opened.push(path);
      return '';
    },
    windowTitled: async () => true,
    phone: {
      devices: () => [{ id: 'tel-1', name: 'iPhone' }],
      send: (_device, path) => {
        sent.push(path);
        return { id: 'a'.repeat(32), nom: path.split(/[\\/]/).at(-1)!, genre: 'fichier', taille: 12, quand: 1 };
      },
      notify: async () => true,
    },
  },
});

function setup(options: { orchestra?: boolean; brain?: string[]; scripts?: Record<string, Step[]> } = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.orchestra === false ? {} : { orchestra: { enabled: true, brain: 'qwen2.5:7b' } }),
  });
  const getSettings = () => settings;
  const requests: { who: string; tools: string[]; lastUser: string }[] = [];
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
      const who = system.includes('chef d’orchestre') ? 'tri' : (/ÉQUIPE ([^:\n]+?) :/.exec(system)?.[1]?.trim() ?? 'chat');
      requests.push({ who, tools: (request.tools ?? []).map((tool) => tool.name), lastUser: request.messages.at(-1)?.content ?? '' });
      const step: Step = who === 'tri' ? { say: brain.shift() ?? 'conversation' } : (scripts.get(who)?.shift() ?? { say: 'Très bien.' });
      if ('call' in step) {
        yield { type: 'tool_call' as const, call: { id: `appel-${(seq += 1)}`, ...step.call } };
        yield { type: 'done' as const, finishReason: 'tool_calls' as const };
        return;
      }
      yield { type: 'text' as const, delta: step.say };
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
    teamTools: port(),
  });
  const audit = new core.InMemoryAuditLogStore();
  const store = new core.InMemoryConversationStore();
  const indexed: string[] = [];
  const learned: string[] = [];
  let answer = true;
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: audit,
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async (_id: string, text: string) => (indexed.push(text), 0) } as never,
    localLearning: { recordTurn: async (_id: string, messages: unknown) => void learned.push(JSON.stringify(messages)) } as never,
  });
  let conversationId: string | null = null;
  const say = async (text: string, how: Partial<SendChatInput> = {}) => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => {
        events.push(event);
        if (event.type === 'confirm') session.respondConfirmation(event.requestId, answer);
      },
      once: () => undefined,
      removeListener: () => undefined,
    } as unknown as Electron.WebContents;
    const from = requests.length;
    await session.send(sender, { conversationId, text, ...how });
    const of = <T extends ChatEvent['type']>(type: T) => events.filter((event): event is Extract<ChatEvent, { type: T }> => event.type === type);
    conversationId = of('done')[0]?.conversationId ?? conversationId;
    return {
      requests: requests.slice(from),
      cards: of('confirm'),
      results: of('tool_result'),
      reply: of('delta')
        .map((event) => event.text)
        .join(''),
    };
  };
  const saved = async () => JSON.stringify(await store.get(conversationId!));
  return { say, audit, saved, indexed, learned, answerCards: (value: boolean) => void (answer = value) };
}

const NEW_FILE_TOOLS = ['fichier_ecrire', 'fichier_renommer', 'fichier_ouvrir', 'zip_creer', 'telephone_envoyer'];

describe('équipe Fichiers : les nouveaux outils dans un vrai tour', () => {
  it('« écris un fichier… » : sans demander au cerveau, carte avec le texte, fichier sur le disque', async () => {
    const jarvis = setup({
      scripts: { FICHIERS: [{ call: { name: 'fichier_ecrire', arguments: { nom: 'crepes', contenu: 'farine\nlait' } } }, { say: 'C’est écrit dans tes documents.' }] },
    });
    const turn = await jarvis.say('Écris un fichier texte crêpes avec farine et lait');
    expect(turn.requests.map((request) => request.who)).toEqual(['FICHIERS', 'FICHIERS']);
    expect(turn.requests[0]!.tools).toEqual(expect.arrayContaining(NEW_FILE_TOOLS));
    expect(turn.cards).toHaveLength(1);
    expect(JSON.stringify(turn.cards[0])).toContain('farine');
    expect(readFileSync(join(documents, 'crepes.txt'), 'utf8')).toBe('farine\nlait');
    expect(turn.reply).toBe('C’est écrit dans tes documents.');
    const [entry] = await jarvis.audit.list();
    expect(entry).toMatchObject({ toolName: 'fichier_ecrire', status: 'ok' });
    expect(JSON.stringify(entry)).not.toContain('farine');
  });

  it('déjà là : la question, puis « oui » remplace pour de bon, avec une carte', async () => {
    writeFileSync(join(documents, 'crepes.txt'), 'ancien');
    const jarvis = setup({
      scripts: {
        FICHIERS: [
          { call: { name: 'fichier_ecrire', arguments: { nom: 'crepes', contenu: 'nouveau' } } },
          { call: { name: 'fichier_ecrire', arguments: { nom: 'crepes', contenu: 'nouveau', overwrite: true } } },
          { say: 'Remplacé.' },
        ],
      },
    });
    const first = await jarvis.say('Écris un fichier crepes.txt avec nouveau');
    expect(first.cards).toEqual([]);
    expect(first.reply).toContain('existe déjà dans Documents. Je le remplace ?');
    expect(readFileSync(join(documents, 'crepes.txt'), 'utf8')).toBe('ancien');
    const second = await jarvis.say('oui');
    expect(second.cards).toHaveLength(1);
    expect(readFileSync(join(documents, 'crepes.txt'), 'utf8')).toBe('nouveau');
  });

  it('renommer, de bout en bout', async () => {
    writeFileSync(join(documents, 'scan.pdf'), 'x');
    const jarvis = setup({
      scripts: { FICHIERS: [{ call: { name: 'fichier_renommer', arguments: { chemin: 'scan.pdf', nouveau_nom: 'facture mai' } } }, { say: 'Renommé.' }] },
    });
    await jarvis.say('renomme scan.pdf en facture mai');
    expect(existsSync(join(documents, 'facture mai.pdf'))).toBe(true);
  });

  it('envoyer au téléphone : une carte depuis la fenêtre, un refus depuis le téléphone', async () => {
    writeFileSync(join(documents, 'devis.pdf'), 'x');
    const call: Step = { call: { name: 'telephone_envoyer', arguments: { chemin: 'devis.pdf' } } };
    const jarvis = setup({ scripts: { FICHIERS: [call, { say: 'Envoyé, regarde ton téléphone.' }] } });
    const turn = await jarvis.say('envoie le devis sur mon téléphone');
    expect(turn.cards).toHaveLength(1);
    expect(sent).toEqual([join(documents, 'devis.pdf')]);

    const fromPhone = setup({ scripts: { FICHIERS: [call, { say: 'C’est envoyé.' }] } });
    const refused = await fromPhone.say('envoie le devis sur mon téléphone', { place: { kind: 'telephone' } });
    expect(refused.cards).toEqual([]);
    expect(refused.reply).toContain('depuis la fenêtre de Jarvis');
    expect(refused.reply).not.toContain('C’est envoyé');
    expect(sent).toHaveLength(1);
  });

  it('« c’est écrit » sans avoir appelé l’outil : jamais dit', async () => {
    const jarvis = setup({ scripts: { FICHIERS: [{ say: 'J’ai écrit le fichier crepes.txt sur ton bureau.' }, { say: 'J’ai écrit le fichier crepes.txt.' }] } });
    const turn = await jarvis.say('Écris un fichier crepes.txt avec farine');
    expect(turn.reply).toMatch(/^Ce n'est pas fait/);
  });

  it('sans chef d’orchestre : aucun de ces outils n’est proposé, ni exécuté s’il est deviné', async () => {
    const jarvis = setup({ orchestra: false, scripts: { chat: [{ call: { name: 'fichier_ecrire', arguments: { nom: 'a', contenu: 'b' } } }, { say: 'ok' }] } });
    const turn = await jarvis.say('Écris un fichier texte a avec b');
    expect(turn.requests[0]!.tools.filter((name) => NEW_FILE_TOOLS.includes(name))).toEqual([]);
    expect(turn.cards).toEqual([]);
    expect(existsSync(join(documents, 'a.txt'))).toBe(false);
  });
});
