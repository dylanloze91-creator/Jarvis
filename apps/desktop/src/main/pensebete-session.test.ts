import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';

/**
 * Bases du quotidien dans la vraie session de chat (listes, rappels, notes) :
 * - une demande claire est faite par règles, sans aucun modèle, avec la pastille de route, la bulle
 *   d'outil, le journal d'audit et la trace de l'outil dans la discussion ;
 * - Jarvis pose une question quand il manque quelque chose, et la réponse suivante la complète ;
 * - une phrase floue va à l'équipe Quotidien (chef d'orchestre) ou, sans orchestre, au modèle avec
 *   les outils du quotidien proposés pour ce tour seulement ;
 * - sans le service (essais figés), la session est celle d'avant.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-pensebete-session-'));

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

afterAll(() => rmSync(userData, { recursive: true, force: true }));

/** Mercredi 23 décembre 2026, 14 h. */
const START = new Date(2026, 11, 23, 14, 0, 0).getTime();
let folders = 0;

interface Captured {
  model: string;
  system: string;
  tools: string[];
  lastUser: string;
}

function setup(options: { wired?: boolean; orchestra?: unknown; brainReply?: string } = {}) {
  const wired = options.wired !== false;
  const settings = core.parseSettings({ provider: 'ollama', model: 'qwen2.5:7b', ...(options.orchestra ? { orchestra: options.orchestra } : {}) });
  const getSettings = () => settings;
  const requests: Captured[] = [];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      requests.push({ model: config.model, system, tools: (request.tools ?? []).map((tool) => tool.name), lastUser: request.messages.at(-1)?.content ?? '' });
      const router = system.includes('chef d’orchestre');
      yield { type: 'text' as const, delta: router ? (options.brainReply ?? 'conversation') : 'Réponse du modèle.' };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const folder = join(userData, `essai-${(folders += 1)}`);
  const clock = { now: START };
  let ids = 0;
  const service = new PenseBeteService({
    dir: join(folder, 'etat'),
    notesDir: () => join(folder, 'Notes de Jarvis'),
    now: () => clock.now,
    makeId: () => `id${(ids += 1)}`,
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
    ...(wired ? { pensebete: service } : {}),
  });
  const events: ChatEvent[] = [];
  const sender = {
    isDestroyed: () => false,
    send: (_channel: string, event: ChatEvent) => events.push(event),
  } as unknown as Electron.WebContents;
  const store = new core.InMemoryConversationStore();
  const auditLog = new core.InMemoryAuditLogStore();
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog,
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    ...(wired ? { pensebete: service } : {}),
  });
  let conversationId: string | null = null;
  const say = async (text: string, extra: Partial<SendChatInput> = {}) => {
    events.length = 0;
    await session.send(sender, { conversationId, text, ...extra });
    const saved = await store.list();
    conversationId = saved[0]!.id;
    const messages = (await store.get(conversationId))!.messages;
    return { messages, reply: messages.at(-1)!.content, route: events.find((event) => event.type === 'route') };
  };
  return { say, events, requests, service, auditLog, folder, clock };
}

describe('demandes claires : faites par règles, sans modèle', () => {
  it('liste de choses à faire : ajouter, lire, cocher, avec pastille, bulle d’outil, journal et trace dans la discussion', async () => {
    const { say, events, requests, service, auditLog } = setup();
    const added = await say('Ajoute acheter des inserts M3 à ma liste');
    expect(added.reply).toBe("C'est ajouté à ta liste : acheter des inserts M3.");
    expect(added.route).toMatchObject({ type: 'route', team: 'quotidien', label: 'Quotidien', how: 'direct' });
    expect(events.find((event) => event.type === 'tool_start')).toMatchObject({ toolName: 'taches_ajouter', summary: expect.stringContaining('inserts M3') });
    expect(events.find((event) => event.type === 'tool_result')).toMatchObject({ toolName: 'taches_ajouter', status: 'ok' });
    expect(events.at(-1)).toMatchObject({ type: 'done' });
    // La discussion garde l'appel et son résultat, comme si le modèle avait appelé l'outil.
    expect(added.messages.map((message) => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect(added.messages[1]!.toolCalls?.[0]).toMatchObject({ name: 'taches_ajouter', arguments: { taches: ['acheter des inserts M3'] } });
    expect(added.messages[2]).toMatchObject({ toolName: 'taches_ajouter', toolStatus: 'ok' });

    await say('rajoute appeler le garage sur ma liste');
    const read = await say("Qu'est-ce que j'ai à faire ?");
    expect(read.reply).toBe('2 choses à faire sur ta liste :\n- acheter des inserts M3\n- appeler le garage');
    const checked = await say('Coche les inserts');
    expect(checked.reply).toContain("C'est coché : acheter des inserts M3.");
    expect((await service.snapshot()).lists[0]!.open.map((item) => item.text)).toEqual(['appeler le garage']);

    expect(requests).toEqual([]);
    const audit = await auditLog.list();
    expect(audit.map((entry) => entry.toolName).sort()).toEqual(['taches_ajouter', 'taches_ajouter', 'taches_cocher', 'taches_lire']);
    expect(audit.every((entry) => entry.decision === 'auto' && entry.status === 'ok')).toBe(true);
  });

  it('à la voix et sur une enceinte, la réponse est la forme courte à dire', async () => {
    const { say } = setup();
    for (const item of ['un', 'deux', 'trois', 'quatre']) await say(`ajoute ${item} à ma liste`);
    const typed = await say('lis ma liste');
    expect(typed.reply.split('\n')).toHaveLength(5);
    const spoken = await say('lis ma liste', { source: 'voice' });
    expect(spoken.reply).toBe('Tu as 4 choses à faire sur ta liste : un, deux, trois et quatre.');
    const speaker = await say('lis ma liste', { place: { kind: 'enceinte', name: 'Salon' } });
    expect(speaker.reply).toBe(spoken.reply);
  });

  it('« note-moi un truc » : Jarvis demande quoi, la phrase suivante est notée (plus jamais « je ne peux pas »)', async () => {
    const { say, requests, folder } = setup();
    const asked = await say('Note-moi un truc', { place: { kind: 'telephone' } });
    expect(asked.reply).toBe("Je t'écoute : qu'est-ce que je note ?");
    expect(core.isPenseBeteQuestion(asked.reply)).toBe(true);
    const noted = await say('La buse de 0,4 est usée, il faut la changer', { place: { kind: 'telephone' } });
    expect(noted.reply).toBe("C'est noté dans tes notes : La buse de 0,4 est usée, il faut la changer");
    expect(readFileSync(join(folder, 'Notes de Jarvis', 'Notes rapides.txt'), 'utf8')).toBe('23/12/2026 14:00 — La buse de 0,4 est usée, il faut la changer\n');
    const read = await say('Relis-moi mes notes');
    expect(read.reply).toContain('La buse de 0,4 est usée');
    expect(requests).toEqual([]);
  });

  it('rappel, minuteur, réveil : créés, listés, décalés, annulés', async () => {
    const { say, requests, service } = setup();
    expect((await say("Rappelle-moi dans une heure d'appeler le garage")).reply).toBe("D'accord, je te le rappelle dans 1 heure, à 15 h : appeler le garage.");
    expect((await say('minuterie de dix minute')).reply).toBe('Minuteur de 10 minutes lancé. Il sonnera à 14 h 10.');
    expect((await say('Réveille-moi à 7 h')).reply).toBe('Réveil réglé demain à 7 h.');
    expect((await say('Fais-moi penser à sortir les poubelles')).reply).toContain('Quand veux-tu que je te le rappelle ?');
    expect((await say('demain à 8 h')).reply).toBe("D'accord, je te le rappelle demain à 8 h : sortir les poubelles.");
    expect((await say('Quels sont mes rappels ?')).reply).toContain('Tu as 2 rappels');
    expect((await say('Il reste combien de temps au minuteur ?')).reply).toContain('minuteur de 10 minutes, encore 10 minutes');
    expect((await say('Annule le minuteur')).reply).toContain("C'est annulé");
    expect((await say('Décale le rappel du garage de 30 minutes')).reply).toContain('15 h 30');
    const live = (await service.snapshot()).reminders.filter((reminder) => reminder.state === 'attente');
    expect(live.map((reminder) => reminder.kind).sort()).toEqual(['rappel', 'rappel', 'reveil']);
    expect(requests).toEqual([]);
  });

  it('supprimer une liste : Jarvis demande oui ou non à la voix, pas de carte ; « non » ne supprime rien', async () => {
    const { say, events, service } = setup();
    await say('Ajoute des roues à ma liste rover');
    const asked = await say('Supprime la liste rover');
    expect(asked.reply).toBe('Tu veux vraiment supprimer la liste « rover » ? Il y reste une chose à faire. Oui ou non ?');
    expect(events.some((event) => event.type === 'confirm')).toBe(false);
    expect((await say('Non')).reply).toBe("D'accord, je ne touche à rien.");
    expect((await service.snapshot()).lists.map((list) => list.name)).toEqual(['Perso', 'rover']);
    await say('Supprime la liste rover');
    expect((await say('Oui')).reply).toContain('supprimé la liste « rover »');
    expect((await service.snapshot()).lists.map((list) => list.name)).toEqual(['Perso']);
    expect((await say('Reprends la liste rover')).reply).toBe("J'ai repris la liste « rover ».");
  });

  it('une sonnerie en cours : « stop » la range, et parler à Jarvis arrête les répétitions', async () => {
    const { say, service, clock } = setup();
    await say('Minuteur 5 minutes');
    clock.now += 5 * 60_000 + 1_000;
    await service.tick();
    expect(await service.isRinging()).toBe(true);
    const stopped = await say("C'est bon, merci");
    expect(stopped.route).toMatchObject({ team: 'quotidien' });
    expect(await service.isRinging()).toBe(false);
    expect((await service.snapshot()).reminders[0]).toMatchObject({ state: 'fini' });
  });
});

describe('ce qui n’est pas pour les bases du quotidien', () => {
  it('une autre phrase va au modèle ; « j’ai acheté le pain » sans tâche de ce nom aussi', async () => {
    const { say, requests } = setup();
    for (const phrase of ['Raconte-moi une blague', "J'ai acheté le pain", 'Retiens que je préfère le thé', 'Quelle heure est-il ?']) {
      const turn = await say(phrase);
      expect(turn.route, phrase).toBeUndefined();
    }
    expect(requests.length).toBeGreaterThanOrEqual(3);
  });

  it('sans le service, la session est celle d’avant : la phrase va au modèle, sans outil du quotidien', async () => {
    const { say, requests } = setup({ wired: false });
    const turn = await say('Ajoute acheter des inserts M3 à ma liste');
    expect(turn.reply).toBe('Réponse du modèle.');
    expect(turn.route).toBeUndefined();
    expect(requests).toHaveLength(1);
    expect(requests[0]!.tools.some((name) => core.isPenseBeteToolName(name))).toBe(false);
    expect(requests[0]!.system).not.toContain('taches_ajouter');
  });
});

describe('phrases floues : le filet', () => {
  it('sans chef d’orchestre : les outils du quotidien sont proposés pour ce tour seulement', async () => {
    const { say, requests } = setup();
    await say("J'ai un tas de trucs à faire aujourd'hui, tu peux m'aider à m'organiser ?");
    expect(requests).toHaveLength(1);
    expect(requests[0]!.tools).toEqual(expect.arrayContaining(['taches_ajouter', 'rappels_creer', 'carnet_ecrire']));
    expect(requests[0]!.system).toContain('ne dis jamais que tu ne peux pas');
    await say('Raconte-moi une blague');
    await say('Et une autre');
    await say('Encore une');
    expect(requests.at(-1)!.tools.some((name) => core.isPenseBeteToolName(name))).toBe(false);
    expect(requests.at(-1)!.system).not.toContain('taches_ajouter');
  });

  it('avec le chef d’orchestre : règle express vers l’équipe Quotidien, qui n’a que ses outils', async () => {
    const { say, requests } = setup({ orchestra: { enabled: true, brain: 'qwen2.5:7b' } });
    const turn = await say("J'ai un tas de trucs à faire aujourd'hui, tu peux m'aider à m'organiser ?");
    expect(turn.route).toMatchObject({ team: 'quotidien', how: 'express' });
    // Le cerveau n'a pas été appelé pour trier, l'équipe a répondu avec ses seuls outils.
    expect(requests).toHaveLength(1);
    // Ses outils, et le filet de sécurité de toutes les équipes (changer_de_famille, demander_precision).
    const own = requests[0]!.tools.filter((name) => !core.isSafetyNetTool(name));
    expect(own.length).toBe(core.PENSEBETE_TOOL_NAMES.length);
    expect(own.every((name) => core.isPenseBeteToolName(name))).toBe(true);
    expect(requests[0]!.tools.filter((name) => core.isSafetyNetTool(name))).toEqual([core.CHANGE_TEAM_TOOL, core.ASK_PRECISION_TOOL]);
    expect(requests[0]!.system).toContain('ne dis jamais que tu ne peux pas');
  });

  it('avec le chef d’orchestre, une demande claire reste faite sans modèle', async () => {
    const { say, requests } = setup({ orchestra: { enabled: true, brain: 'qwen2.5:7b' } });
    const turn = await say('ajoute sur ma liste racheter du vinyle noir');
    expect(turn.reply).toBe("C'est ajouté à ta liste : racheter du vinyle noir.");
    expect(turn.route).toMatchObject({ team: 'quotidien', how: 'direct' });
    expect(requests).toEqual([]);
  });

  it('le modèle appelle l’outil : la note est vraiment écrite', async () => {
    const { service, folder } = setup();
    const tools = createToolManager({
      getSettings: () => core.parseSettings({}),
      searchRegistry: core.createDefaultSearchRegistry(),
      marketDataRegistry: core.createDefaultMarketDataRegistry(),
      spotify: new SpotifyBridge(() => core.parseSettings({})),
      siteBlock: new SiteBlockBridge(() => core.parseSettings({})),
      personalization: new PersonalizationStore(),
      knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
      pensebete: service,
    });
    const outcome = await tools.execute(
      { id: 'c1', name: 'carnet_ecrire', arguments: { texte: 'le plateau est à 60 degrés pour le PETG', note: 'imprimante' } },
      { signal: new AbortController().signal, requestConfirmation: async () => false },
    );
    expect(outcome.status).toBe('ok');
    expect(readFileSync(join(folder, 'Notes de Jarvis', 'imprimante.txt'), 'utf8')).toContain('le plateau est à 60 degrés pour le PETG');
    const reminder = await tools.execute(
      { id: 'c2', name: 'rappels_creer', arguments: { type: 'rappel', quand: 'demain matin', texte: 'arroser les plantes' } },
      { signal: new AbortController().signal, requestConfirmation: async () => false },
    );
    expect(reminder.content).toBe("D'accord, je te le rappelle demain à 8 h (tu n'as pas dit d'heure, j'ai pris celle-là) : arroser les plantes.");
    const bad = await tools.execute(
      { id: 'c3', name: 'rappels_creer', arguments: { type: 'rappel', quand: 'un de ces quatre', texte: 'x' } },
      { signal: new AbortController().signal, requestConfirmation: async () => false },
    );
    expect(bad.status).toBe('error');
  });
});
