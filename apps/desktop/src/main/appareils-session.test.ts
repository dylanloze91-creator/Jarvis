import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LightState } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';
import { FakeMoonraker } from '../../../../packages/core/src/quotidien/fakeMoonraker.testkit.js';
import { createPrinterPort } from './imprimante/port.js';

/**
 * Outils manquants, lot 4 (25 décembre 2026) : l'imprimante 3D et les lumières du bureau dans une vraie
 * session de chat. Aucun vrai modèle, aucun vrai appareil : fausse imprimante et fausses lampes en
 * mémoire. Phrases et noms inventés.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-appareils-'));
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

let printer: FakeMoonraker;
let lamps: Record<string, LightState>;
let orders: string[];

beforeEach(() => {
  printer = new FakeMoonraker();
  lamps = { 'Lampe Essai 0A1B': { on: true, brightness: 60, temperature: 222 }, 'Lampe Essai 2C3D': { on: true, brightness: 60, temperature: 222 } };
  orders = [];
});
const printing = (): void => {
  printer.status = { ...printer.status, state: 'printing', filename: 'crochet-atelier.gcode', progress: 0.5, printDuration: 3600 };
};
const lit = (): boolean[] => Object.values(lamps).map((lamp) => lamp.on);

type Step = { call: { name: string; arguments: Record<string, unknown> } } | { say: string };

function setup(options: { brain?: string[]; steps?: Step[]; printerOff?: boolean; piece?: boolean } = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    orchestra: { enabled: true, brain: 'qwen2.5:7b' },
    ...(options.printerOff ? { printer: { enabled: false } } : {}),
  });
  const getSettings = () => settings;
  const asked: string[] = [];
  const brain = [...(options.brain ?? [])];
  const steps = [...(options.steps ?? [])];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      const who = system.includes('chef d’orchestre') ? 'tri' : (/ÉQUIPE ([^:\n]+?) :/.exec(system)?.[1]?.trim() ?? 'chat');
      asked.push(who);
      const step: Step = who === 'tri' ? { say: brain.shift() ?? 'conversation' } : (steps.shift() ?? { say: 'Très bien.' });
      if ('call' in step) yield { type: 'tool_call' as const, call: { id: `a${asked.length}`, ...step.call } };
      else yield { type: 'text' as const, delta: step.say };
      yield { type: 'done' as const, finishReason: 'call' in step ? ('tool_calls' as const) : ('stop' as const) };
    },
  }));
  const phone = { devices: () => null, send: () => null, notify: async () => false };
  const tools = createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
    teamTools: {
      printer: { ...createPrinterPort({ getSettings, photoFolder: () => userData, openPath: async () => '', phone, fetchImpl: printer.fetch }), lookMs: 1 },
      lights: {
        look: async () => Object.entries(lamps).map(([id, state]) => ({ id, state })),
        read: async (id) => lamps[id]!,
        change: async (id, change) => {
          orders.push(`${id} ${JSON.stringify(change)}`);
          const { color, ...rest } = change;
          const { on, brightness } = lamps[id]!;
          lamps[id] = { on, brightness, ...(color ?? { temperature: 222 }), ...rest };
        },
        lookMs: 1,
      },
    },
  });
  const session = new ChatSession({
    registry,
    tools,
    store: new core.InMemoryConversationStore(),
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    // Une pièce à l'écran : l'atelier prend « lance l'impression », et seulement ça.
    ...(options.piece ? { atelier: async ({ text }: { text: string }) => (/^lance l’impression$/iu.test(text) ? { texte: 'L’atelier prépare la pièce.' } : null) } : {}),
  } as ConstructorParameters<typeof ChatSession>[0]);
  let conversationId: string | null = null;
  const say = async (text: string, how: Partial<SendChatInput> = {}, accept = true) => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => {
        events.push(event);
        if (event.type === 'confirm') session.respondConfirmation(event.requestId, accept);
      },
      once: () => undefined,
      removeListener: () => undefined,
    } as unknown as Electron.WebContents;
    const from = asked.length;
    await session.send(sender, { conversationId, text, ...how });
    const of = <T extends ChatEvent['type']>(type: T) => events.filter((event): event is Extract<ChatEvent, { type: T }> => event.type === type);
    conversationId = of('done')[0]?.conversationId ?? conversationId;
    return {
      asked: asked.slice(from),
      cards: of('confirm').length,
      team: of('route')[0]?.team,
      reply: of('delta')
        .map((event) => event.text)
        .join(''),
    };
  };
  return { say };
}

const SPEAKER: Partial<SendChatInput> = { source: 'voice', place: { kind: 'enceinte', name: 'Chambre' } };
const SIRI: Partial<SendChatInput> = { source: 'voice', place: { kind: 'telephone', siri: true } };

describe('les lumières du bureau, dans une vraie session', () => {
  it('sans modèle ni carte, les deux ensemble, d’où qu’on le dise', async () => {
    const jarvis = setup();
    const off = await jarvis.say('Éteins la lumière du bureau');
    expect(off).toMatchObject({ asked: [], cards: 0, team: 'maison', reply: 'Les lumières du bureau sont éteintes.' });
    expect(lit()).toEqual([false, false]);
    expect((await jarvis.say('allume les leds', SPEAKER)).reply).toBe('Les lumières du bureau sont allumées.');
    expect((await jarvis.say('mets les leds en bleu à 40', SIRI)).reply).toBe('Les lumières du bureau sont en bleu, à 40 %.');
    expect(lit()).toEqual([true, true]);
  });

  it('une autre pièce, un autre appareil : dit franchement, rien n’est touché', async () => {
    const jarvis = setup();
    const room = await jarvis.say('Allume le salon', SPEAKER);
    expect(room).toMatchObject({ asked: [], team: 'maison' });
    expect(room.reply).toMatch(/lumière du salon n’est pas reliée à Jarvis : je n’ai rien fait/u);
    expect((await jarvis.say('Lance l’aspirateur')).reply).toBe('L’aspirateur n’est pas relié à Jarvis : je n’ai rien fait.');
    expect(orders).toEqual([]);
  });

  it('même si le modèle essaie les lumières du bureau à la place', async () => {
    const jarvis = setup({ brain: ['maison'], steps: [{ call: { name: 'lumieres_regler', arguments: { action: 'allumer' } } }, { say: 'C’est allumé dans le salon.' }] });
    const turn = await jarvis.say('Il fait sombre dans le salon, tu me mets un peu de lumière là-bas ?');
    expect(orders).toEqual([]);
    expect(turn.reply).not.toMatch(/allumé dans le salon/u);
    expect(turn.reply).toMatch(/pas reliée à Jarvis/u);
  });

  it('« Éteins. » : toujours une question, et « la lumière » est une bonne réponse', async () => {
    const jarvis = setup();
    expect((await jarvis.say('Éteins')).reply).toMatch(/^Qu’est-ce que j’éteins/u);
    expect(lit()).toEqual([true, true]);
    expect((await jarvis.say('la lumière')).reply).toBe('Les lumières du bureau sont éteintes.');
  });

  it('annoncé sans avoir rien fait : jamais dit', async () => {
    const jarvis = setup({ steps: [{ say: 'Voilà, les lumières sont tamisées.' }, { say: 'C’est fait, la lumière est allumée.' }] });
    const turn = await jarvis.say('tu pourrais allumer cette lampe, je n’y vois rien');
    expect(turn.asked).toEqual(['MAISON', 'MAISON']);
    expect(orders).toEqual([]);
    expect(turn.reply).toBe(core.NOT_DONE_REPLY);
  });
});

describe('la suite, juste après', () => {
  it('« un peu moins », « en bleu plutôt », « éteins-les » : les mêmes lumières, sans modèle', async () => {
    const jarvis = setup();
    await jarvis.say('allume la lumière');
    expect(await jarvis.say('un peu moins')).toMatchObject({ asked: [], cards: 0, reply: 'Les lumières du bureau sont à 50 %.' });
    expect((await jarvis.say('en bleu plutôt', SPEAKER)).reply).toMatch(/^Les lumières du bureau sont en bleu/u);
    expect((await jarvis.say('éteins-les')).reply).toBe('Les lumières du bureau sont éteintes.');
    expect((await jarvis.say('non, dans le salon')).reply).toMatch(/salon n’est pas reliée à Jarvis/u);
    expect(lit()).toEqual([false, false]);
  });

  it('« mets-la en pause », « reprends-la », « arrête-la » : la même impression, avec les mêmes cartes', async () => {
    printing();
    const jarvis = setup();
    await jarvis.say('Où en est l’impression ?');
    expect(await jarvis.say('mets-la en pause')).toMatchObject({ asked: [], cards: 0, reply: 'Impression de « crochet-atelier » en pause, à 50 %.' });
    expect(await jarvis.say('reprends-la')).toMatchObject({ asked: [], cards: 1 });
    expect(printer.status.state).toBe('printing');
    expect(await jarvis.say('arrête-la', SPEAKER)).toMatchObject({ asked: [], cards: 0 });
    expect(printer.status.state).toBe('printing');
  });

  it('« éteins la lumière et mets l’impression en pause » : deux étapes, sans modèle', async () => {
    printing();
    const jarvis = setup();
    const turn = await jarvis.say('Éteins la lumière et mets l’impression en pause');
    expect(turn.asked).toEqual([]);
    expect([lit(), printer.status.state]).toEqual([[false, false], 'paused']);
  });

  it('« lance l’impression » avec une pièce à l’écran : l’atelier ; « pause » tout seul : jamais l’imprimante', async () => {
    printing();
    const jarvis = setup({ piece: true });
    await jarvis.say('Où en est l’impression ?');
    expect((await jarvis.say('Lance l’impression')).reply).toBe('L’atelier prépare la pièce.');
    await jarvis.say('pause');
    expect(printer.status.state).toBe('printing');
  });
});

describe('l’imprimante 3D, dans une vraie session', () => {
  it('l’avancement est lu, la pause se fait sans carte, annuler en montre une', async () => {
    printing();
    const jarvis = setup();
    expect((await jarvis.say('Où en est l’impression ?')).reply).toMatch(/« crochet-atelier », à 50 %/u);
    expect(await jarvis.say('Mets l’impression en pause', SPEAKER)).toMatchObject({ asked: [], cards: 0, reply: 'Impression de « crochet-atelier » en pause, à 50 %.' });
    expect(await jarvis.say('Annule l’impression', {}, false)).toMatchObject({ cards: 1, reply: core.ORDER_REFUSED_REPLY });
    expect(printer.status.state).toBe('paused');
    expect((await jarvis.say('Annule l’impression')).reply).toBe('Impression de « crochet-atelier » annulée.');
  });

  it.each([
    ['une enceinte', SPEAKER],
    ['Siri', SIRI],
  ])('annuler depuis %s : refusé, et la pause est proposée', async (_name, how) => {
    printing();
    const jarvis = setup();
    const turn = await jarvis.say('Annule l’impression', how);
    expect(turn.cards).toBe(0);
    expect(turn.reply).toMatch(/dis « mets l’impression en pause »/u);
    expect(printer.status.state).toBe('printing');
  });

  it('chauffer, éteindre l’imprimante : pas fait, et c’est dit', async () => {
    const jarvis = setup();
    expect(await jarvis.say('Chauffe le plateau à 60')).toMatchObject({ asked: [], reply: core.PRINTER_CANNOT_HEAT });
    expect((await jarvis.say('Éteins l’imprimante')).reply).toBe(core.PRINTER_CANNOT_POWER);
  });

  it('« Envoyer les pièces à mon imprimante » décoché : l’équipe n’existe pas', async () => {
    const jarvis = setup({ printerOff: true });
    expect((await jarvis.say('Où en est l’impression ?')).team).not.toBe('imprimante');
  });
});
