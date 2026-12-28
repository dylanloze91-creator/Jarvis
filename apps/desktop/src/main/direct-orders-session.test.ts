import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ToolResult } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';

/**
 * Les ordres évidents dans une vraie `ChatSession` (outils manquants, lot 3c). Les outils sont
 * **faux** : même nom et même risque que les vrais, mais rien n'est ouvert, fermé ni lancé sur le PC.
 * Leurs phrases viennent des vrais outils, pour que la réponse suive si elles changent.
 */

const userData = mkdtempSync(join(tmpdir(), 'jarvis-ordres-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData },
  shell: { openExternal: async () => undefined, openPath: async () => '' },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { describeCloseResult } = await import('./tools/applications.js');
const { describeLaunch } = await import('./tools/platform/appWatch.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

type Fake = (input: Record<string, unknown>) => ToolResult;

function setup(options: { orchestra?: boolean; qwen4?: boolean; policies?: Record<string, string>; tools?: Record<string, Fake>; says?: string } = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.orchestra === false ? {} : { orchestra: { enabled: true, brain: 'qwen2.5:7b', ...(options.qwen4 ? { cerveau: 'qwen4' } : {}) } }),
    ...(options.policies ? { toolPolicies: { ...core.defaultCategoryPolicies, ...options.policies } } : {}),
  });
  const requests: { system: string; tools: string[]; lastUser: string; last: string }[] = [];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      requests.push({
        system: request.system ?? '',
        tools: (request.tools ?? []).map((tool) => tool.name),
        lastUser: request.messages.filter((message) => message.role === 'user').at(-1)?.content ?? '',
        last: request.messages.at(-1)?.role ?? '',
      });
      yield { type: 'text' as const, delta: options.says ?? 'Très bien.' };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const ran: string[] = [];
  const answers: Record<string, Fake> = {
    open_application: ({ name }) => describeLaunch(String(name), 'essai.exe', 'window'),
    close_application: ({ name }) => describeCloseResult(String(name), `GONE=${String(name)}\nSTILL=\nDENIED=`),
    take_screenshot: () => ({ ok: true, content: 'Capture enregistrée : C:\\Essais\\Pictures\\Jarvis\\capture-1.png' }),
    run_command: () => ({ ok: true, content: 'Code de retour : 0\n--- sortie standard ---\nEssai 1.2.3' }),
    ...options.tools,
  };
  const tools = new core.ToolManager();
  const register = (name: string, category: 'apps' | 'capture' | 'shell', schema: z.ZodTypeAny, force = false) =>
    tools.register(
      core.defineTool({
        name,
        description: `Outil de test : ${name}.`,
        risk: 'confirm',
        category,
        ...(force ? { forceConfirm: true } : {}),
        isDestructive: false,
        schema,
        summarize: () => `Essai : ${name}.`,
        execute: async (input) => {
          ran.push(`${name} ${JSON.stringify(input)}`);
          return answers[name]!(input as Record<string, unknown>);
        },
      }),
    );
  register('open_application', 'apps', z.object({ name: z.string() }));
  register('close_application', 'apps', z.object({ name: z.string() }));
  register('take_screenshot', 'capture', z.object({}));
  register('run_command', 'shell', z.object({ command: z.string(), args: z.array(z.string()).optional() }), true);
  if (options.qwen4) register('web_search', 'apps', z.object({ query: z.string() }));
  const audit = new core.InMemoryAuditLogStore();
  const store = new core.InMemoryConversationStore();
  let accept = true;
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: audit,
    getSettings: () => settings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    saveAttachment: async ({ name, mime }) => ({ id: 'photo', kind: 'image', name, mime, path: `C:\\Essais\\${name}` }) as never,
  });
  let conversationId: string | null = null;
  const say = async (text: string, how: Partial<SendChatInput> = {}) => {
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
    const from = requests.length;
    await session.send(sender, { conversationId, text, ...how });
    const of = <T extends ChatEvent['type']>(type: T) => events.filter((event): event is Extract<ChatEvent, { type: T }> => event.type === type);
    conversationId = of('done')[0]?.conversationId ?? conversationId;
    return {
      requests: requests.slice(from),
      cards: of('confirm').length,
      routes: of('route').map((event) => ({ team: event.team, how: event.how, model: event.model })),
      reply: of('delta')
        .map((event) => event.text)
        .join(''),
    };
  };
  const saved = async () => (await store.get(conversationId!))!.messages;
  return { say, ran, audit, saved, refuse: () => void (accept = false) };
}

describe('ordre évident : fait par les règles, dans la vraie session', () => {
  it('« ouvre la calculatrice » : une carte, l’outil, sa phrase ; aucun modèle ; puis « ferme-la »', async () => {
    const jarvis = setup();
    const opened = await jarvis.say('Ouvre la calculatrice');
    expect(opened).toEqual({ requests: [], cards: 1, routes: [{ team: 'pc', how: 'ordre', model: 'sans modèle' }], reply: 'La calculatrice est ouverte.' });
    // Mal dictée : « blo de note ».
    expect((await jarvis.say('ouf le blo de note')).reply).toBe('Le bloc-notes est ouvert.');
    const closed = await jarvis.say('Ferme-le');
    expect(closed).toMatchObject({ requests: [], cards: 1, reply: 'Le bloc-notes est fermé.' });
    expect(jarvis.ran).toEqual(['open_application {"name":"Calculatrice"}', 'open_application {"name":"Bloc-notes"}', 'close_application {"name":"Bloc-notes"}']);
    // Le tour est gardé comme les autres : l'appel, son résultat, la réponse ; et le journal d'audit.
    expect((await jarvis.saved()).slice(0, 4).map((message) => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant']);
    expect((await jarvis.audit.list()).map((entry) => [entry.toolName, entry.status])).toEqual(expect.arrayContaining([['open_application', 'ok'], ['close_application', 'ok']]));
  });

  it('carte refusée : rien ne part, une phrase, pas de modèle', async () => {
    const jarvis = setup();
    jarvis.refuse();
    expect(await jarvis.say('Ouvre la calculatrice')).toMatchObject({ requests: [], cards: 1, reply: core.ORDER_REFUSED_REPLY });
    expect(jarvis.ran).toEqual([]);
    expect((await jarvis.audit.list())[0]).toMatchObject({ toolName: 'open_application', status: 'denied' });
  });

  it('la politique de l’utilisateur est suivie : « jamais » pour les applications, toujours une carte pour une commande', async () => {
    const jarvis = setup({ policies: { apps: 'never' } });
    expect((await jarvis.say('Lance Spotify')).cards).toBe(0);
    const command = await jarvis.say('exécute git --version');
    expect(command).toMatchObject({ requests: [], cards: 1, reply: 'Voici ce que renvoie « git --version » :\n\n```\nEssai 1.2.3\n```' });
  });

  it('un échec est dit avec sa raison, sans relance ni modèle', async () => {
    const jarvis = setup({ tools: { open_application: ({ name }) => ({ ok: false, content: `Application « ${String(name)} » introuvable sur cette machine. Vérifie le nom ou indique le chemin exact via run_command.` }) } });
    const turn = await jarvis.say('Ouvre le logiciel Zorglub');
    expect(turn).toMatchObject({ requests: [], reply: 'Je n’ai pas trouvé Zorglub sur ce PC. Le nom est peut-être différent.' });
    expect(jarvis.ran).toHaveLength(1);
  });

  it('« … pour voir mon adresse » : la commande part par la règle, le modèle répond avec son résultat', async () => {
    const jarvis = setup({ says: 'C’est Essai 1.2.3.' });
    const turn = await jarvis.say('Fais un ipconfig pour voir mon adresse');
    expect(jarvis.ran).toEqual(['run_command {"command":"ipconfig"}']);
    expect(turn.requests).toHaveLength(1);
    expect(turn.requests[0]!.last).toBe('tool');
    expect(turn.reply).toBe('C’est Essai 1.2.3.');
    expect(turn.routes).toEqual([{ team: 'pc', how: 'ordre', model: 'qwen2.5:7b' }]);
  });

  it.each(['Ouvre Chrome pour chercher une recette', 'N’ouvre pas la calculatrice', 'Comment on ouvre la calculatrice ?'])('« %s » : le modèle garde la main', async (text) => {
    const jarvis = setup();
    const turn = await jarvis.say(text);
    expect(turn.requests.length).toBeGreaterThan(0);
    expect(turn.routes.map((route) => route.how)).not.toContain('ordre');
    expect(jarvis.ran).toEqual([]);
  });

  it('« Ouvre Chrome et cherche une recette » : deux demandes, la première faite par les règles', async () => {
    const jarvis = setup();
    const turn = await jarvis.say('Ouvre Chrome et cherche une recette');
    expect(jarvis.ran).toEqual(['open_application {"name":"Chrome"}']);
    expect(turn.requests.at(-1)!.lastUser).toContain('cherche une recette');
  });

  it('sans chef d’orchestre : la phrase va au modèle, comme avant', async () => {
    const jarvis = setup({ orchestra: false });
    const turn = await jarvis.say('Ouvre la calculatrice');
    expect(turn.requests).toHaveLength(1);
    expect(turn.routes).toEqual([]);
    expect(turn.cards).toBe(0);
    expect(jarvis.ran).toEqual([]);
  });

  it('« demande à Qwen 4 de… » avec une photo : la demande récrite garde la note de la photo (tâche 04e)', async () => {
    const jarvis = setup({ qwen4: true });
    const turn = await jarvis.say('demande à Qwen 4 de me décrire cette photo', { attachments: [{ name: 'a.png', mime: 'image/png', dataBase64: 'AA==' }] });
    expect(turn.routes[0]?.team).toBe('tete');
    expect(turn.requests.at(-1)?.lastUser).toMatch(/^Peux-tu me décrire cette photo \?\n\n.*photo/isu);
    expect((await jarvis.saved()).find((message) => message.role === 'user')?.content).toBe('demande à Qwen 4 de me décrire cette photo');
  });

  it('avec une photo jointe, ce n’est plus un ordre à part', async () => {
    const jarvis = setup();
    const turn = await jarvis.say('Ouvre la calculatrice', { attachments: [{ name: 'a.png', mime: 'image/png', dataBase64: 'AA==' }] });
    expect(turn.requests.length).toBeGreaterThan(0);
    expect(turn.routes.map((route) => route.how)).not.toContain('ordre');
    expect(jarvis.ran).toEqual([]);
  });
});

describe('les phrases des vrais outils, dites par Jarvis', () => {
  const order = (text: string) => core.directOrder(text)!;
  const said = (text: string, result: ToolResult) =>
    core.directOrderReply(order(text), { callId: 'c', name: order(text).tool, status: result.ok ? 'ok' : 'error', content: result.content, arguments: {}, decision: 'approved', durationMs: 1 } as never);

  it('lancement : fenêtre vue, programme vu, déjà ouvert, rien vu, impossible à vérifier', () => {
    const launch = (sighting: Parameters<typeof describeLaunch>[2]) => said('Ouvre la calculatrice', describeLaunch('Calculatrice', 'calc.exe', sighting));
    expect(launch('window')).toBe('La calculatrice est ouverte.');
    expect(launch('running')).toBe('La calculatrice démarre, sa fenêtre n’est pas encore à l’écran.');
    expect(launch('already')).toMatch(/^La calculatrice tournait déjà .*pas pu vérifier/);
    expect(launch('none')).toMatch(/^La calculatrice ne s’est pas ouverte : rien n’est apparu/);
    expect(launch('unknown')).toMatch(/pas pu vérifier qu’elle est ouverte\.$/);
  });

  it('fermeture : disparue, toujours là, accès refusé, rien dit par Windows', () => {
    const close = (stdout: string) => said('Ferme Photoshop', describeCloseResult('Photoshop', stdout));
    expect(close('GONE=Photoshop\nSTILL=\nDENIED=')).toBe('Photoshop est fermé.');
    expect(close('GONE=\nSTILL=Photoshop\nDENIED=')).toMatch(/toujours ouvert/);
    expect(close('GONE=\nSTILL=\nDENIED=Photoshop')).toMatch(/Accès refusé/);
    expect(close('')).toMatch(/pas pu vérifier que c’est fait\.$/);
  });
});
