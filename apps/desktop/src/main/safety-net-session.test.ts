import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';

/**
 * 24 décembre 2026 — mission « outils manquants », § 1 et § 2, dans une vraie session de chat :
 * le filet de sécurité des équipes (`changer_de_famille`, `demander_precision`), les outils
 * regroupés (mémoire, recherche) et `run_command` en dernier recours.
 *
 * Aucun vrai modèle : chaque équipe a un script. Les phrases sont inventées.
 * Sans chef d'orchestre, rien de tout cela n'existe (`chat-unchanged.test.ts` le fige aussi).
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-filet-'));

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

type Step = { call: { name: string; arguments: Record<string, unknown> } } | { say: string };
type TeamLabel = string;

interface Captured {
  /** `tri` : le cerveau qui trie ; sinon le libellé de l'équipe en majuscules. */
  who: string;
  system: string;
  tools: string[];
  lastUser: string;
}

const ORCHESTRA = { enabled: true, brain: 'qwen2.5:7b' };

function teamOf(system: string): TeamLabel {
  return /ÉQUIPE ([^:\n]+?) :/.exec(system)?.[1]?.trim() ?? '?';
}

function setup(options: { orchestra?: unknown; brain?: string[]; scripts?: Record<TeamLabel, Step[]>; policies?: Record<string, string> } = {}) {
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:3b',
    ...(options.orchestra === null ? {} : { orchestra: options.orchestra ?? ORCHESTRA }),
    ...(options.policies ? { toolPolicies: { ...core.defaultCategoryPolicies, ...options.policies } } : {}),
  });
  const getSettings = () => settings;
  const requests: Captured[] = [];
  const brain = [...(options.brain ?? [])];
  const scripts = new Map(Object.entries(options.scripts ?? {}).map(([team, steps]) => [team, [...steps]]));
  let callSeq = 0;
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      const router = system.includes('chef d’orchestre');
      const checking = system === core.ADDRESSEE_SYSTEM_PROMPT;
      const who = router ? 'tri' : checking ? 'destinataire' : teamOf(system);
      requests.push({ who, system, tools: (request.tools ?? []).map((tool) => tool.name), lastUser: request.messages.at(-1)?.content ?? '' });
      if (checking) {
        yield { type: 'text' as const, delta: 'non' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      if (router) {
        yield { type: 'text' as const, delta: brain.shift() ?? 'conversation' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      const step = scripts.get(who)?.shift() ?? { say: 'Très bien.' };
      if ('call' in step) {
        callSeq += 1;
        yield { type: 'tool_call' as const, call: { id: `appel-${callSeq}`, ...step.call } };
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
  });
  // Un outil Google de test (lecture, sûr) : l'équipe Google existe et peut agir sans réseau.
  tools.register(
    core.defineTool({
      name: 'google_gmail_search',
      description: 'Lire les mails. Outil de test.',
      risk: 'safe',
      schema: z.object({ query: z.string().optional() }),
      summarize: () => 'Chercher dans les mails.',
      execute: async () => ({ ok: true, content: 'Aucun mail du garage.' }),
    }),
  );
  const audit = new core.InMemoryAuditLogStore();
  const store = new core.InMemoryConversationStore();
  const noted: Array<{ phrase: string; team: string; from: string }> = [];
  let confirmAnswer = false;
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: audit,
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    familyChanges: { record: (change) => void noted.push(change) },
  });
  let conversationId: string | null = null;
  const say = async (text: string, how: Partial<SendChatInput> = {}) => {
    const events: ChatEvent[] = [];
    const sender = {
      isDestroyed: () => false,
      send: (_channel: string, event: ChatEvent) => {
        events.push(event);
        if (event.type === 'confirm') session.respondConfirmation(event.requestId, confirmAnswer);
      },
      once: () => undefined,
      removeListener: () => undefined,
    } as unknown as Electron.WebContents;
    const from = requests.length;
    await session.send(sender, { conversationId, text, ...how });
    const done = events.find((event): event is Extract<ChatEvent, { type: 'done' }> => event.type === 'done');
    conversationId = done?.conversationId ?? conversationId;
    return {
      events,
      requests: requests.slice(from),
      routes: events.filter((event): event is Extract<ChatEvent, { type: 'route' }> => event.type === 'route'),
      results: events.filter((event): event is Extract<ChatEvent, { type: 'tool_result' }> => event.type === 'tool_result'),
      starts: events.filter((event): event is Extract<ChatEvent, { type: 'tool_start' }> => event.type === 'tool_start'),
      confirms: events.filter((event): event is Extract<ChatEvent, { type: 'confirm' }> => event.type === 'confirm'),
      reply: events
        .filter((event): event is Extract<ChatEvent, { type: 'delta' }> => event.type === 'delta')
        .map((event) => event.text)
        .join(''),
      messages: done?.messages ?? [],
    };
  };
  return {
    say,
    tools,
    audit,
    noted,
    requests,
    answerCards: (value: boolean) => {
      confirmAnswer = value;
    },
  };
}

const NET = ['changer_de_famille', 'demander_precision'];

describe('changer_de_famille : une équipe passe la demande au lieu d’improviser', () => {
  it('la même phrase est rejouée dans la bonne équipe ; pastille, journal et note pour le trieur', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: {
        'PC ET APPLICATIONS': [{ call: { name: 'changer_de_famille', arguments: { famille: 'google', raison: 'ce sont des mails' } } }, { say: 'ne doit pas être dit' }],
        GOOGLE: [{ call: { name: 'google_gmail_search', arguments: { query: 'garage' } } }, { say: 'Rien du garage pour l’instant.' }],
      },
    });
    const phrase = 'Tu peux voir si le garage m’a répondu ?';
    const turn = await jarvis.say(phrase);

    expect(turn.requests.map((request) => request.who)).toEqual(['tri', 'PC ET APPLICATIONS', 'GOOGLE', 'GOOGLE']);
    // La seconde équipe reçoit la phrase d'origine, ses outils, et sait d'où vient la demande.
    const google = turn.requests[2]!;
    expect(google.lastUser).toBe(phrase);
    expect(google.tools).toContain('google_gmail_search');
    expect(google.tools).toEqual(expect.arrayContaining(NET));
    expect(google.tools).not.toContain('open_application');
    expect(google.system).toContain('DEMANDE PASSÉE PAR L’ÉQUIPE PC ET APPLICATIONS (ce sont des mails)');
    // L'équipe de départ a le filet dans ses consignes ; le cerveau qui trie, non.
    expect(turn.requests[1]!.system).toContain('FILET DE SÉCURITÉ');
    expect(turn.requests[0]!.system).not.toContain('FILET DE SÉCURITÉ');
    expect(turn.requests[0]!.system).not.toContain('changer_de_famille');

    // La pastille de la discussion montre le changement.
    expect(turn.routes.map((route) => [route.team, route.how])).toEqual([
      ['pc', 'cerveau'],
      ['google', 'changement'],
    ]);
    expect(turn.routes[1]).toMatchObject({ label: 'Google', from: 'PC et applications', model: 'qwen2.5:7b' });
    expect(turn.routes[1]!.validation).toBeUndefined();

    expect(turn.results.map((result) => [result.toolName, result.status])).toEqual([
      ['changer_de_famille', 'ok'],
      ['google_gmail_search', 'ok'],
    ]);
    expect(turn.starts[0]).toMatchObject({ toolName: 'changer_de_famille', summary: 'Passer la demande à l’équipe Google.' });
    expect(turn.reply).toBe('Rien du garage pour l’instant.');
    expect(turn.confirms).toEqual([]);

    // Journal d'audit : le passage y est, avec l'équipe et la raison.
    const entries = await jarvis.audit.list();
    const passed = entries.find((entry) => entry.toolName === 'changer_de_famille');
    expect(passed).toMatchObject({ status: 'ok', arguments: { famille: 'google', raison: 'ce sont des mails' } });
    expect(entries.some((entry) => entry.toolName === 'google_gmail_search')).toBe(true);

    // Le couple « phrase, bonne équipe, équipe de départ » est noté une fois.
    expect(jarvis.noted).toEqual([{ phrase, team: 'google', from: 'pc' }]);
  });

  it('un seul changement par tour : au second, la Conversation finit honnêtement, sans outil, et rien n’est noté', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: {
        'PC ET APPLICATIONS': [{ call: { name: 'changer_de_famille', arguments: { famille: 'google' } } }],
        GOOGLE: [{ call: { name: 'changer_de_famille', arguments: { famille: 'web' } } }],
        CONVERSATION: [{ say: 'Ça, je ne sais pas le faire.' }],
        INTERNET: [{ say: 'ne doit jamais tourner' }],
      },
    });
    const turn = await jarvis.say('Tu peux arroser les plantes du balcon ?');
    expect(turn.requests.map((request) => request.who)).toEqual(['tri', 'PC ET APPLICATIONS', 'GOOGLE', 'CONVERSATION']);
    const last = turn.requests[3]!;
    expect(last.tools).toEqual([]);
    expect(last.system).toContain(core.NO_TEAM_NOTE);
    expect(last.system).not.toContain('FILET DE SÉCURITÉ');
    expect(turn.routes.map((route) => [route.team, route.how])).toEqual([
      ['pc', 'cerveau'],
      ['google', 'changement'],
      ['conversation', 'changement'],
    ]);
    expect(turn.reply).toBe('Ça, je ne sais pas le faire.');
    expect(jarvis.noted).toEqual([]);
  });

  it('la seconde équipe répond sans avoir agi : rien n’est noté pour le trieur', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: {
        'PC ET APPLICATIONS': [{ call: { name: 'changer_de_famille', arguments: { famille: 'google' } } }],
        GOOGLE: [{ say: 'Je ne trouve pas.' }],
      },
    });
    await jarvis.say('Regarde ce que le plombier a écrit.');
    expect(jarvis.noted).toEqual([]);
  });

  it('demande passée à une équipe sans outil (Conversation) qui répond : notée', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: {
        'PC ET APPLICATIONS': [{ call: { name: 'changer_de_famille', arguments: { famille: 'conversation', raison: 'une explication' } } }],
        CONVERSATION: [{ say: 'Un onduleur garde le PC allumé pendant une coupure.' }],
      },
    });
    const phrase = 'Explique-moi à quoi sert un onduleur.';
    const turn = await jarvis.say(phrase);
    expect(turn.reply).toBe('Un onduleur garde le PC allumé pendant une coupure.');
    expect(jarvis.noted).toEqual([{ phrase, team: 'conversation', from: 'pc' }]);
  });
});

describe('demander_precision : une question courte au lieu de deviner', () => {
  it('la question est posée avec ses choix ; la réponse complète la phrase, rejouée dans la même équipe sans repasser par le tri', async () => {
    const jarvis = setup({
      brain: ['fichiers'],
      scripts: {
        FICHIERS: [
          { call: { name: 'demander_precision', arguments: { question: 'Quel dossier veux-tu ranger', choix: ['Documents', 'Téléchargements'] } } },
          { say: 'Ce dossier compte trois fichiers.' },
        ],
      },
    });
    const first = await jarvis.say('Range-moi ce dossier.');
    const question = 'Quel dossier veux-tu ranger ? Documents ou Téléchargements ?';
    expect(first.reply).toBe(question);
    expect(first.results.map((result) => [result.toolName, result.status, result.content])).toEqual([['demander_precision', 'ok', question]]);
    // Le modèle n'a pas été relancé après la question.
    expect(first.requests.map((request) => request.who)).toEqual(['tri', 'FICHIERS']);

    const second = await jarvis.say('Le deuxième.');
    // Pas de tri : la demande complétée revient à l'équipe qui a posé la question.
    expect(second.requests.map((request) => request.who)).toEqual(['FICHIERS']);
    expect(second.requests[0]!.lastUser).toBe('Range-moi ce dossier (précision : Téléchargements)');
    expect(second.routes.map((route) => [route.team, route.how])).toEqual([['fichiers', 'express']]);
    expect(second.reply).toBe('Ce dossier compte trois fichiers.');
    // Le message enregistré reste ce que l'utilisateur a dit.
    const users = second.messages.filter((message) => message.role === 'user').map((message) => message.content);
    expect(users).toEqual(['Range-moi ce dossier.', 'Le deuxième.']);
  });

  it('« non » abandonne ; une question déjà répondue ne revient pas', async () => {
    const jarvis = setup({
      brain: ['fichiers', 'conversation'],
      scripts: { FICHIERS: [{ call: { name: 'demander_precision', arguments: { question: 'Quel fichier ?' } } }] },
    });
    await jarvis.say('Supprime le fichier.');
    const dropped = await jarvis.say('Non, laisse tomber.');
    expect(dropped.reply).toBe('D’accord, je laisse tomber.');
    expect(dropped.requests).toEqual([]);
    // La question n'attend plus : la phrase suivante est une demande ordinaire (tri compris).
    const next = await jarvis.say('Le premier.');
    expect(next.requests.map((request) => request.who)).toEqual(['tri', 'CONVERSATION']);
    expect(next.requests[1]!.lastUser).toBe('Le premier.');
  });

  it('la question écrite en texte, sans l’outil, attend aussi la réponse', async () => {
    const jarvis = setup({
      brain: ['fichiers'],
      scripts: { FICHIERS: [{ say: 'Quel dossier souhaitez-vous ranger ?' }, { say: 'Ce dossier compte trois fichiers.' }] },
    });
    const first = await jarvis.say('Range-moi ce dossier.');
    // Dite une seule fois, telle que le modèle l'a écrite.
    expect(first.reply).toBe('Quel dossier souhaitez-vous ranger ?');
    const second = await jarvis.say('Documents');
    expect(second.requests.map((request) => request.who)).toEqual(['FICHIERS']);
    expect(second.requests[0]!.lastUser).toBe('Range-moi ce dossier (précision : Documents)');
  });

  it('« quelle heure est-il ? » à la place de la réponse : l’heure, pas une précision', async () => {
    const jarvis = setup({ brain: ['fichiers'], scripts: { FICHIERS: [{ say: 'Quel dossier souhaitez-vous ranger ?' }] } });
    await jarvis.say('Range-moi ce dossier.');
    const next = await jarvis.say('Quelle heure est-il ?');
    expect(next.requests).toEqual([]);
    expect(next.reply).toMatch(/^Il est /);
  });

  it('question posée par la Conversation, qui n’a pas d’outil : la demande complétée repasse par le tri', async () => {
    const jarvis = setup({
      brain: ['conversation', 'pc'],
      scripts: { CONVERSATION: [{ say: 'Quel logiciel souhaitez-vous fermer ?' }], 'PC ET APPLICATIONS': [{ say: 'Je ne sais pas lequel c’est.' }] },
    });
    await jarvis.say('Tu veux bien fermer le logiciel ?');
    const second = await jarvis.say('celui pour dessiner');
    expect(second.routes.map((route) => [route.team, route.how])).toEqual([['pc', 'cerveau']]);
    expect(second.requests.map((request) => request.who)).toEqual(['tri', 'PC ET APPLICATIONS']);
    expect(second.requests[1]!.lastUser).toBe('Tu veux bien fermer le logiciel (précision : celui pour dessiner)');
  });

  it('la réponse complète l’ordre (« Discord ») : il est fait sans modèle, avec sa carte (refusée ici)', async () => {
    const jarvis = setup({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Quel logiciel souhaitez-vous fermer ?' }] } });
    await jarvis.say('Tu veux bien fermer le logiciel ?');
    const second = await jarvis.say('Discord');
    expect(second.routes.map((route) => [route.team, route.how])).toEqual([['pc', 'ordre']]);
    expect(second.requests).toEqual([]);
    expect(second.confirms).toHaveLength(1);
    expect(second.reply).toBe(core.ORDER_REFUSED_REPLY);
  });

  it('une politesse ou une question de discussion n’attend rien', async () => {
    const jarvis = setup({
      brain: ['fichiers', 'conversation', 'conversation'],
      scripts: { FICHIERS: [{ say: 'Ce dossier est introuvable. Autre chose ?' }], CONVERSATION: [{ say: 'Les films. Et toi, quel film préfères-tu ?' }] },
    });
    await jarvis.say('Range-moi ce dossier.');
    const next = await jarvis.say('Tu aimes plutôt les films ou les livres ?');
    expect(next.requests.at(-1)!.lastUser).toBe('Tu aimes plutôt les films ou les livres ?');
    const last = await jarvis.say('Le Grand Bleu');
    expect(last.requests.at(-1)!.lastUser).toBe('Le Grand Bleu');
  });
});

describe('le modèle ne peut pas prétendre (§ 8)', () => {
  it('« c’est fait » sans outil : l’équipe est relancée une fois et le fait vraiment ; rien du mensonge n’est écrit ni gardé', async () => {
    const jarvis = setup({
      brain: ['google'],
      scripts: {
        GOOGLE: [{ say: 'J’ai vérifié vos derniers mails, rien de nouveau.' }, { call: { name: 'google_gmail_search', arguments: { query: 'garage' } } }, { say: 'Rien du garage.' }],
      },
    });
    const turn = await jarvis.say('Tu peux voir si le garage m’a répondu ?');
    expect(turn.requests.map((request) => request.who)).toEqual(['tri', 'GOOGLE', 'GOOGLE', 'GOOGLE']);
    expect(turn.requests[1]!.system).not.toContain(core.CLAIM_RETRY_NOTE);
    expect(turn.requests[2]!.system).toContain(core.CLAIM_RETRY_NOTE);
    // Le modèle relancé ne voit pas son mensonge : la même demande, avec le reproche en consigne.
    expect(turn.requests[2]!.lastUser).toBe('Tu peux voir si le garage m’a répondu ?');
    expect(turn.reply).toBe('Rien du garage.');
    expect(JSON.stringify(turn.messages)).not.toContain('vérifié vos derniers mails');
    // Une seule pastille d'équipe : la relance n'est pas un changement.
    expect(turn.routes.map((route) => [route.team, route.how])).toEqual([['google', 'cerveau']]);
    expect(turn.events.filter((event) => event.type === 'done')).toHaveLength(1);
  });

  it('il recommence : la phrase honnête remplace l’annonce, à l’écran et dans l’historique', async () => {
    const lie = { say: 'Je ferme Discord pour toi.' };
    const jarvis = setup({ brain: ['pc'], scripts: { 'PC ET APPLICATIONS': [lie, lie, { say: 'ne doit jamais tourner' }] } });
    const turn = await jarvis.say('Tu veux bien fermer Discord et Steam ?');
    expect(turn.requests.filter((request) => request.who !== 'tri')).toHaveLength(2);
    expect(turn.reply).toBe(core.NOT_DONE_REPLY);
    expect(turn.messages.at(-1)?.content).toBe(core.NOT_DONE_REPLY);
  });

  it('une réponse sans action n’est ni relancée ni changée', async () => {
    const reply = 'Un disque SSD est plus rapide : il n’a pas de pièce qui tourne.';
    const jarvis = setup({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: reply }] } });
    const turn = await jarvis.say('Pourquoi un SSD est plus rapide ?');
    expect(turn.requests.map((request) => request.who)).toEqual(['tri', 'CONVERSATION']);
    expect(turn.reply).toBe(reply);
  });

  it('sans chef d’orchestre, rien n’est relu : le chat d’avant', async () => {
    const jarvis = setup({ orchestra: null, scripts: { '?': [{ say: 'C’est fait.' }] } });
    const turn = await jarvis.say('Range un peu tout ça.');
    expect(turn.reply).toBe('C’est fait.');
  });

  it('tout outil réel qui demande une carte est vu comme un outil qui agit', () => {
    const jarvis = setup();
    const acting = jarvis.tools.list().filter((tool) => tool.risk === 'confirm' || tool.forceConfirm);
    expect(acting.length).toBeGreaterThan(20);
    expect(acting.filter((tool) => core.isReadOnlyTool(tool.name)).map((tool) => tool.name)).toEqual([]);
  });
});

describe('la question d’un outil (lot 2 bis), avec de vrais fichiers', () => {
  function files() {
    const folder = mkdtempSync(join(userData, 'ecraser-'));
    mkdirSync(join(folder, 'Archives'));
    const source = join(folder, 'notes.txt');
    const destination = join(folder, 'Archives', 'notes.txt');
    writeFileSync(source, 'nouveau');
    writeFileSync(destination, 'ancien');
    return { source, destination, read: () => readFileSync(destination, 'utf8') };
  }
  const question = 'Un fichier notes.txt existe déjà dans Archives. Je le remplace ?';

  it('fichier déjà là : une question, aucune carte, rien d’écrasé ; « oui » remplace, avec une carte même si la politique est « jamais »', async () => {
    const { source, destination, read } = files();
    const move = (overwrite: boolean) => ({ call: { name: 'move_file', arguments: { source, destination, overwrite } } });
    const jarvis = setup({
      brain: ['fichiers'],
      policies: { files: 'never' },
      // Le modèle écrit « écraser » tout de suite, comme mesuré le 24 décembre.
      scripts: { FICHIERS: [move(true), move(true), { say: 'Le fichier est déplacé et l’ancien est remplacé.' }] },
    });
    jarvis.answerCards(true);
    const first = await jarvis.say(`Déplace ${source} dans Archives.`);
    expect(first.reply).toBe(question);
    expect(first.confirms).toEqual([]);
    expect(first.results.map((result) => [result.status, result.asks])).toEqual([['error', true]]);
    expect(read()).toBe('ancien');

    const second = await jarvis.say('Oui.');
    expect(second.confirms).toHaveLength(1);
    expect(JSON.stringify(second.confirms[0])).toContain('écrase la destination');
    expect(second.reply).toBe('Le fichier est déplacé et l’ancien est remplacé.');
    expect(read()).toBe('nouveau');
  });

  it('« non » : rien ne bouge', async () => {
    const { source, destination, read } = files();
    const jarvis = setup({ brain: ['fichiers'], scripts: { FICHIERS: [{ call: { name: 'copy_file', arguments: { source, destination } } }] } });
    expect((await jarvis.say(`Copie ${source} dans Archives.`)).reply).toBe(question);
    expect((await jarvis.say('Non.')).reply).toBe('D’accord, je laisse tomber.');
    expect(read()).toBe('ancien');
  });

  it('« écrase l’ancien » dans la phrase : pas de question, seulement la carte', async () => {
    const { source, destination, read } = files();
    const jarvis = setup({
      brain: ['fichiers'],
      scripts: { FICHIERS: [{ call: { name: 'copy_file', arguments: { source, destination, overwrite: true } } }, { say: 'Copié, l’ancien est remplacé.' }] },
    });
    jarvis.answerCards(true);
    const told = await jarvis.say(`Copie ${source} dans Archives et écrase l’ancien.`);
    expect(told.confirms).toHaveLength(1);
    expect(read()).toBe('nouveau');
  });

  it('sans chef d’orchestre : l’outil refuse comme avant, le modèle garde la parole', async () => {
    const { source, destination, read } = files();
    const jarvis = setup({ orchestra: null, scripts: { '?': [{ call: { name: 'copy_file', arguments: { source, destination } } }, { say: 'Il existe déjà.' }] } });
    const told = await jarvis.say(`Copie ${source} dans Archives.`);
    expect(told.reply).toBe('Il existe déjà.');
    expect(told.results.map((result) => [result.status, result.asks])).toEqual([['error', undefined]]);
    expect(read()).toBe('ancien');
  });

  it('un nom de site inventé : aucune carte, la question est posée', async () => {
    const jarvis = setup({
      brain: ['concentration'],
      scripts: { CONCENTRATION: [{ call: { name: 'siteblock_add_domain', arguments: { domain: 'ne pouvez me donner le nom du site à bloquer' } } }] },
    });
    const told = await jarvis.say('Bloque ce site.');
    expect(told.confirms).toEqual([]);
    expect(told.reply).toBe('Quel site veux-tu bloquer, par exemple reddit.com ?');
  });
});

describe('la réponse à une question d’équipe, à la voix', () => {
  const asking = () =>
    setup({
      brain: ['fichiers', 'conversation'],
      scripts: { FICHIERS: [{ call: { name: 'demander_precision', arguments: { question: 'Quel dossier', choix: ['Documents', 'Bureau'] } } }, { say: 'Ce dossier compte trois fichiers.' }] },
    });
  const voice = { source: 'voice' as const, followUp: true };

  it('une réponse d’un mot est pour Jarvis : le modèle n’est pas consulté, la demande est complétée', async () => {
    const jarvis = asking();
    await jarvis.say('Range-moi ce dossier.', { source: 'voice' });
    const answer = await jarvis.say('Bureau', voice);
    expect(answer.requests.map((request) => request.who)).toEqual(['FICHIERS']);
    expect(answer.requests[0]!.lastUser).toBe('Range-moi ce dossier (précision : Bureau)');
    expect(answer.reply).toBe('Ce dossier compte trois fichiers.');
  });

  it('une question à quelqu’un d’autre reste vérifiée ; la question de Jarvis attend toujours', async () => {
    const jarvis = asking();
    await jarvis.say('Range-moi ce dossier.', { source: 'voice' });
    const other = await jarvis.say('Chérie, tu as vu mes clés ?', voice);
    expect(other.requests.map((request) => request.who)).toEqual(['destinataire']);
    expect(other.events).toEqual([{ type: 'not_addressed', text: 'Chérie, tu as vu mes clés ?' }]);
    const answer = await jarvis.say('Le premier', voice);
    expect(answer.requests.map((request) => request.lastUser)).toEqual(['Range-moi ce dossier (précision : Documents)']);
  });

  it('un ordre sans rapport est une nouvelle demande, pas une précision', async () => {
    const jarvis = asking();
    await jarvis.say('Range-moi ce dossier.');
    const fresh = await jarvis.say('Lis-moi mes mails du garage.');
    expect(fresh.routes[0]).toMatchObject({ team: 'google', how: 'express' });
    expect(fresh.requests[0]!.lastUser).toBe('Lis-moi mes mails du garage.');
  });
});

describe('outils regroupés : les équipes voient des noms clairs, les outils d’avant s’exécutent', () => {
  it('équipe Mémoire : trois outils (et la préparation d’un dossier), plus le filet', async () => {
    const jarvis = setup({ brain: ['memoire'] });
    const turn = await jarvis.say('Dis donc, tu as quoi en tête sur mes projets ?');
    const team = turn.requests.find((request) => request.who === 'MÉMOIRE')!;
    expect([...team.tools].sort()).toEqual(['dossier_indexer', 'memoire_chercher', 'memoire_retenir', 'mes_preferences', ...NET].sort());
    expect(team.system).toContain('memoire_chercher');
    expect(team.system).not.toMatch(/search_jarvis_memory|remember_jarvis|index_jarvis_folder|personalization/);
  });

  it('memoire_retenir garde la carte de remember_jarvis : refusée, rien n’est retenu', async () => {
    const jarvis = setup({
      brain: ['memoire'],
      scripts: { MÉMOIRE: [{ call: { name: 'memoire_retenir', arguments: { action: 'retenir', texte: 'Le contrôle technique est en mars.' } } }] },
    });
    jarvis.answerCards(false);
    const turn = await jarvis.say('Note quelque part dans ta tête que le contrôle technique est en mars.');
    expect(turn.confirms).toHaveLength(1);
    expect(turn.confirms[0]!.toolName).toBe('remember_jarvis');
    expect(turn.results.map((result) => [result.toolName, result.status])).toEqual([['remember_jarvis', 'denied']]);
    // La bulle montre le résumé de l'outil réel, en français.
    expect(turn.starts[0]!.toolName).toBe('memoire_retenir');
    expect(turn.starts[0]!.summary).toBeTruthy();
    const entries = await jarvis.audit.list();
    expect(entries.map((entry) => [entry.toolName, entry.status])).toEqual([['remember_jarvis', 'denied']]);
  });

  it('tout effacer garde sa carte : les préférences comme avant, la mémoire en confirmation forcée', async () => {
    const jarvis = setup({
      brain: ['memoire', 'memoire'],
      scripts: {
        MÉMOIRE: [
          { call: { name: 'mes_preferences', arguments: { action: 'tout_effacer' } } },
          { call: { name: 'memoire_retenir', arguments: { action: 'tout_effacer' } } },
        ],
      },
    });
    jarvis.answerCards(false);
    const preferences = await jarvis.say('Remets à zéro tout ce que tu as réglé sur moi.');
    expect(preferences.confirms).toHaveLength(1);
    expect(preferences.confirms[0]!.toolName).toBe('reset_jarvis_personalization');
    expect(preferences.results[0]).toMatchObject({ toolName: 'reset_jarvis_personalization', status: 'denied' });

    const memory = await jarvis.say('Vide entièrement ta mémoire.');
    expect(memory.confirms).toHaveLength(1);
    expect(memory.confirms[0]).toMatchObject({ toolName: 'clear_jarvis_memory', forced: true });
    expect(memory.results[0]).toMatchObject({ toolName: 'clear_jarvis_memory', status: 'denied' });
  });

  it('équipe Fichiers : fichiers_trouver, documents_chercher, dossier_indexer à la place des anciens noms', async () => {
    const jarvis = setup({ brain: ['fichiers'] });
    const turn = await jarvis.say('Aide-moi avec mes papiers.');
    const team = turn.requests.find((request) => request.who === 'FICHIERS')!;
    for (const name of ['fichiers_trouver', 'documents_chercher', 'dossier_indexer', 'read_file', 'delete_file']) expect(team.tools, name).toContain(name);
    for (const name of ['search_files', 'search_documents', 'index_folder', 'index_jarvis_folder']) expect(team.tools, name).not.toContain(name);
    expect(team.system).toContain('fichiers_trouver');
  });

  it('chaque outil d’avant reste atteignable : l’appel regroupé passe le contrôle de l’outil réel', () => {
    const { tools } = setup();
    const view = core.teamToolView(tools);
    const real = new Set(tools.schemas().map((schema) => schema.name));
    const calls: Array<[string, Record<string, unknown>]> = [
      ['search_jarvis_memory', { query: 'mon projet de stickers', limit: 4 }],
      ['get_jarvis_memory_stats', {}],
      ['remember_jarvis', { text: 'Le garage ferme à 19 h.', title: 'Garage', section: 'profile' }],
      ['remember_video', { summary: 'Vidéo sur les taux.', figures: '3 %' }],
      ['clear_jarvis_memory', {}],
      ['get_jarvis_personalization', {}],
      ['set_jarvis_personalization', { scope: 'assistant', key: 'ton', value: 'direct' }],
      ['add_jarvis_personalization_rule', { rule: 'Toujours répondre court.' }],
      ['forget_jarvis_personalization', { scope: 'user', key: 'prenom' }],
      ['reset_jarvis_personalization', {}],
      ['search_files', { query: 'devis', root: 'D:/Papiers', maxDepth: 3, maxResults: 20 }],
      ['search_documents', { query: 'clause de résiliation', limit: 3 }],
      ['index_folder', { path: 'D:/Papiers' }],
      ['index_jarvis_folder', { path: 'D:/Papiers' }],
      ['run_command', { command: 'git', args: ['status'] }],
    ];
    for (const [name, args] of calls) {
      expect(real.has(name), `${name} est dans le catalogue`).toBe(true);
      const viewed = view.viewCall(name, args);
      expect(viewed, name).not.toBeNull();
      const back = view.resolveCall({ id: 'x', name: viewed!.name, arguments: viewed!.arguments });
      expect(back.name, name).toBe(name === 'index_jarvis_folder' ? 'index_folder' : name);
      expect(tools.get(back.name)?.validate?.(back.arguments) ?? null, name).toBeNull();
    }
    // Les quinze outils d'avant ne sont plus montrés tels quels aux équipes (sauf run_command, même nom).
    const shown = new Set(view.schemas().map((schema) => schema.name));
    for (const [name] of calls) if (name !== 'run_command') expect(shown.has(name), name).toBe(false);
    // Le catalogue du chat sans chef d'orchestre n'a pas bougé.
    expect(tools.schemas().some((schema) => /^(memoire_|mes_preferences|fichiers_trouver|documents_chercher|dossier_indexer)/.test(schema.name))).toBe(false);
  });
});

describe('run_command : dernier recours', () => {
  it('une commande simple qu’un outil dédié sait faire est refusée avant toute carte', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'run_command', arguments: { command: 'tasklist' } } }, { say: 'Voici les programmes.' }] },
    });
    jarvis.answerCards(true);
    const turn = await jarvis.say('Montre-moi les programmes ouverts sur le PC.');
    expect(turn.confirms).toEqual([]);
    expect(turn.results).toHaveLength(1);
    expect(turn.results[0]).toMatchObject({ toolName: 'run_command', status: 'error' });
    expect(turn.results[0]!.content).toContain('list_processes');
    expect(turn.results[0]!.content).toContain('Rien n’a été lancé');
    const team = turn.requests.find((request) => request.who === 'PC ET APPLICATIONS')!;
    expect(team.system).toContain('run_command est le dernier recours');
  });

  it('une vraie commande garde sa carte de confirmation ; refusée, rien n’est lancé', async () => {
    const jarvis = setup({
      brain: ['pc'],
      scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'run_command', arguments: { command: 'git', args: ['--version'] } } }] },
    });
    jarvis.answerCards(false);
    const turn = await jarvis.say('Donne-moi la version de git installée.');
    expect(turn.confirms).toHaveLength(1);
    expect(turn.confirms[0]).toMatchObject({ toolName: 'run_command', forced: true });
    expect(turn.confirms[0]!.command).toContain('git');
    expect(turn.results[0]).toMatchObject({ toolName: 'run_command', status: 'denied' });
  });
});

describe('sans chef d’orchestre : rien de tout cela', () => {
  it('le catalogue et les consignes du chat ne contiennent ni le filet ni les outils regroupés', async () => {
    const jarvis = setup({ orchestra: null });
    const turn = await jarvis.say('Bonjour, comment ça va ?');
    expect(turn.requests).toHaveLength(1);
    const chat = turn.requests[0]!;
    expect(turn.routes).toEqual([]);
    for (const name of [...NET, 'memoire_chercher', 'memoire_retenir', 'mes_preferences', 'fichiers_trouver', 'documents_chercher', 'dossier_indexer']) {
      expect(chat.tools, name).not.toContain(name);
      expect(chat.system, name).not.toContain(name);
    }
    expect(chat.system).not.toContain('FILET DE SÉCURITÉ');
    expect(chat.tools).toContain('search_jarvis_memory');
    expect(chat.tools).toContain('search_files');
  });
});
