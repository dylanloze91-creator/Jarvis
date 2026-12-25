import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MadeImage, MediaTrack, PowerAction } from '@jarvis/core';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';
import type { LinkedSpeaker } from './tools/equipes/enceintes.js';
import type { TeamToolsPort } from './tools/equipes/index.js';
import { FAKE_CLIENT_ID, FAKE_CLIENT_SECRET, FakeGoogle, fakeCipher } from './google/fakeGoogle.testkit.js';
import { createGoogleRuntime, type GoogleRuntime } from './google/runtime.js';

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
// « Envoie le devis… » cherche dans le dossier personnel : ici, un dossier vide.
vi.stubEnv('USERPROFILE', userData);
vi.stubEnv('HOME', userData);
let sent: string[] = [];
let opened: string[] = [];
let volumes: string[] = [];
let power: PowerAction | null = null;
let elsewhere: string | null = null;
let clip = '';
let pages: string[] = [];
let weatherFails = false;
let speakers: LinkedSpeaker[] = [];
let announced: string[] = [];
let pictures: MadeImage[] = [];
let remade: string[] = [];
let music: string[] | null = null;
let google: GoogleRuntime | null = null;

beforeEach(() => {
  rmSync(documents, { recursive: true, force: true });
  mkdirSync(documents, { recursive: true });
  sent = [];
  opened = [];
  volumes = [];
  power = null;
  elsewhere = null;
  clip = '';
  pages = [];
  weatherFails = false;
  speakers = [];
  announced = [];
  pictures = [];
  remade = [];
  music = null;
  google = null;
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
  pc: {
    volume: async (action, value) => {
      volumes.push(`${action} ${value}`);
      return { ok: true, state: { avant: 50, coupeAvant: false, niveau: action === 'monter' ? 50 + value : 50, coupe: action === 'couper' } };
    },
    musicElsewhere: async () => elsewhere,
    power: {
      pending: () => (power ? { action: power, at: 1 } : null),
      schedule: (action) => ((power = action), { action, at: Date.now() + 60_000 }),
      cancel: () => {
        const was = power;
        power = null;
        return was;
      },
      delayMs: () => 60_000,
    },
    clipboard: {
      read: async () => ({ text: clip, other: false, secret: false }),
      write: async (text) => void (clip = text),
    },
  },
  internet: {
    checkPage: async () => ({ ok: true }),
    openPage: async (url) => void pages.push(url),
    windowTitled: async () => true,
    home: () => ({ label: 'Chez moi', latitude: 1, longitude: 2 }),
    places: async (city) => [{ name: city, latitude: 3, longitude: 4 }],
    weather: async () => {
      if (weatherFails) throw new Error('HTTP 503');
      const start = new Date();
      const days = Array.from({ length: 14 }, (_, day) => {
        const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + day);
        return { date: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`, min: 1, max: 9, code: 61, rain: 80 };
      });
      return { now: { temperature: 6, code: 61 }, days, hours: [] };
    },
    news: async () => ({
      providerId: 'google-news',
      label: 'Google Actualités',
      attempts: [],
      results: [
        { title: 'Une fusée décolle', url: 'https://journal.example/fusee', snippet: 'Réussi.', source: 'journal.example' },
        { title: 'Autre titre', url: 'https://autre.example/b', snippet: '', source: 'autre.example' },
      ],
    }),
  },
  speakers: {
    linked: () => speakers,
    setVolume: async (changes) => void (speakers = speakers.map((speaker) => ({ ...speaker, ...changes.get(speaker.id) }))),
    setReminders: async (id) => void (speakers = speakers.map((speaker) => ({ ...speaker, reminders: speaker.id === id }))),
    say: (ids, text) => (announced.push(`${ids.join('+')} ${text}`), ids.map((id) => ({ id, seconds: 30 }))),
  },
  images: {
    enabled: () => pictures.length > 0,
    recent: async () => pictures,
    remake: async (image, change) => (remade.push(`${image.request} + ${change}`), { text: 'Image générée : C:/Essais/neuve.png', path: 'C:/Essais/neuve.png' }),
    failure: () => ({ ok: false, content: 'Forge ne répond pas.' }),
    openPath: async (path) => (opened.push(path), ''),
    opensAfter: () => true,
    windowTitled: async () => true,
    phone: { devices: () => [{ id: 'tel-1', name: 'iPhone' }], send: (_device, path) => (sent.push(path), { id: 'b'.repeat(32), nom: 'x.png', genre: 'image', taille: 12, quand: 1 }), notify: async () => true },
  },
  ...(google ? { google: { google, paths: { folders: () => ({ documents, desktop: join(userData, 'Desktop'), downloads: documents, pictures: documents }), privateFolders: () => [] } } } : {}),
  // Faux Spotify : deux morceaux inventés, le premier passe. `null` : Spotify pas réglé.
  music: {
    configured: () => music !== null,
    library: () => {
      const song = (title: string): MediaTrack => ({ provider: 'spotify', uri: title, title, artists: ['Les Exemples'] }) as MediaTrack;
      return {
        searchTracks: async (query, max) => [song('Nuit claire'), song('Route du nord')].filter((track) => query === 'Les Exemples' || query.toLowerCase().includes(track.title.toLowerCase())).slice(0, max),
        getPlaybackState: async () => ({ track: song('Nuit claire'), isPlaying: true }) as never,
        queueTrack: async (uri) => (music!.push(`file ${uri}`), true),
        isLiked: async (uri) => music!.includes(`aimé ${uri}`),
        likeTrack: async (uri) => void music!.push(`aimé ${uri}`),
        editablePlaylists: async () => [{ id: 'r', name: 'Route', total: 0 }, { id: 's', name: 'Sport', total: 0 }],
        addToPlaylist: async (playlist, uri) => (music!.push(`${playlist.name} ${uri}`), 'ajoute'),
      };
    },
  },
});

function setup(options: { orchestra?: boolean; brain?: string[]; scripts?: Record<string, Step[]>; atelier?: boolean } = {}) {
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
    powerPending: () => power !== null,
    ...(options.atelier
      ? {
          atelier: async ({ text, messages }: { text: string; messages: Parameters<typeof core.dernierAtelier>[0] }) => {
            const decision = core.deciderAtelier(text, core.dernierAtelier(messages));
            return decision.kind === 'dire' ? { texte: decision.texte } : null;
          },
        }
      : {}),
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
      routes: of('route').map((event) => [event.team, event.how]),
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
    // Un seul fichier de ce nom : sans demander au modèle (lot 4).
    expect(turn.requests).toEqual([]);
    expect(turn.reply).toContain('devis.pdf');

    const fromPhone = setup({ scripts: { FICHIERS: [call, { say: 'C’est envoyé.' }] } });
    const refused = await fromPhone.say('envoie le devis sur mon téléphone', { place: { kind: 'telephone' } });
    expect(refused.cards).toEqual([]);
    expect(refused.reply).toContain('depuis la fenêtre de Jarvis');
    expect(refused.reply).not.toContain('C’est envoyé');
    expect(sent).toHaveLength(1);
  });

  it('plusieurs fichiers de ce nom : le modèle demande lequel ; carte refusée : rien ne part', async () => {
    writeFileSync(join(documents, 'devis.pdf'), 'x');
    const refused = setup();
    refused.answerCards(false);
    const turn = await refused.say('balance le pédéhef du devi sur mon tel');
    expect([turn.cards.length, turn.requests.length, turn.reply]).toEqual([1, 0, core.ORDER_REFUSED_REPLY]);
    writeFileSync(join(documents, 'devis garage.pdf'), 'x');
    const jarvis = setup({ scripts: { FICHIERS: [{ say: 'Lequel : devis.pdf ou devis garage.pdf ?' }] } });
    const asks = await jarvis.say('balance le pédéhef du devi sur mon tel');
    expect([asks.cards.length, asks.reply]).toEqual([0, 'Lequel : devis.pdf ou devis garage.pdf ?']);
    expect(sent).toEqual([]);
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

const PC_TOOLS = ['pc_volume', 'pc_alimentation', 'arret_annuler', 'presse_papiers_lire', 'presse_papiers_copier'];

/** Le nom de l'équipe dans sa consigne. */
const PC = 'PC ET APPLICATIONS';

describe('équipe PC : volume, arrêt, presse-papiers dans un vrai tour', () => {
  it('« coupe le son du PC » : un ordre complet, fait sans aucun modèle', async () => {
    const jarvis = setup();
    const turn = await jarvis.say('Coupe le son du PC');
    expect(turn.requests).toEqual([]);
    expect(turn.routes).toEqual([['pc', 'ordre']]);
    expect(volumes).toEqual(['couper 10']);
    expect(turn.reply).toBe('Son du PC coupé (volume à 50 %).');
  });

  it('« coupe le son du PC, on n’entend rien » : l’équipe PC sans demander au cerveau, jamais une pause de Spotify', async () => {
    const jarvis = setup({ scripts: { [PC]: [{ call: { name: 'pc_volume', arguments: { action: 'couper' } } }, { say: 'Le son du PC est coupé.' }] } });
    const turn = await jarvis.say('Coupe le son du PC, on n’entend rien');
    expect(turn.requests.map((request) => request.who)).toEqual([PC, PC]);
    expect(turn.requests[0]!.tools).toEqual(expect.arrayContaining(PC_TOOLS));
    expect(turn.requests[0]!.tools.filter((name) => name.startsWith('spotify_'))).toEqual([]);
    expect(volumes).toEqual(['couper 10']);
    expect(turn.reply).toBe('Le son du PC est coupé.');
  });

  it('« monte le son » pendant que la musique joue au salon : une question ; « la musique » va à la Musique', async () => {
    elsewhere = 'Enceinte du salon';
    const jarvis = setup({
      scripts: { MUSIQUE: [{ say: 'Je m’en occupe ?' }] },
    });
    const first = await jarvis.say('Monte le son');
    expect(first.requests).toEqual([]);
    expect(first.reply).toContain('Le son de la musique ou celui du PC ?');
    const second = await jarvis.say('la musique');
    expect(second.requests[0]!.who).toBe('MUSIQUE');
    expect(volumes).toEqual([]);

    const other = setup();
    await other.say('Monte le son');
    const answer = await other.say('le PC');
    // La demande complétée (« monte le son (précision : le PC) ») est un ordre complet.
    expect(answer.requests).toEqual([]);
    expect(volumes).toEqual(['monter 10']);
  });

  it('« éteins » : une question sans modèle ; « le PC » demande encore l’accord ; « annule » arrête tout de suite', async () => {
    const jarvis = setup({ scripts: { [PC]: [{ call: { name: 'pc_alimentation', arguments: { action: 'eteindre' } } }, { say: 'Le PC s’éteint dans une minute.' }] } });
    const first = await jarvis.say('Éteins');
    expect(first.requests).toEqual([]);
    expect(first.reply).toBe('Qu’est-ce que j’éteins : la musique ou le PC ?');
    const second = await jarvis.say('le PC');
    expect(second.cards).toHaveLength(1);
    expect(power).toBe('eteindre');
    const third = await jarvis.say('annule');
    expect(third.requests).toEqual([]);
    expect(third.reply).toBe('Annulé : le PC ne sera pas éteint.');
    expect(power).toBeNull();
    expect((await jarvis.audit.list()).map((entry) => entry.toolName)).toEqual(expect.arrayContaining(['pc_alimentation', 'arret_annuler']));
  });

  it('accord refusé : rien n’est prévu, et Jarvis ne dit pas le contraire', async () => {
    const jarvis = setup({ scripts: { [PC]: [{ call: { name: 'pc_alimentation', arguments: { action: 'redemarrer' } } }, { say: 'Je redémarre le PC.' }] } });
    jarvis.answerCards(false);
    const turn = await jarvis.say('Redémarre le PC');
    expect(power).toBeNull();
    expect(turn.reply).not.toContain('Je redémarre');
  });

  it('un arrêt annoncé : une phrase sans rapport suit son chemin', async () => {
    power = 'eteindre';
    const jarvis = setup({ brain: ['conversation'] });
    await jarvis.say('raconte-moi une blague');
    expect(power).toBe('eteindre');
  });

  it('presse-papiers : lu avant le modèle, puis gardé nulle part', async () => {
    clip = 'Rendez-vous chez Zorglub mardi';
    const jarvis = setup({ scripts: { [PC]: [{ say: 'Tu as un rendez-vous chez Zorglub.' }] } });
    const turn = await jarvis.say('Résume le texte copié');
    expect(turn.requests).toHaveLength(1);
    expect(turn.requests[0]!.lastUser).toContain('Zorglub');
    expect(turn.reply).toContain('Zorglub');
    expect(JSON.stringify(await jarvis.audit.list())).not.toContain('Zorglub');
    expect(jarvis.indexed.join()).not.toContain('Zorglub');
    expect(jarvis.learned.join()).not.toContain('Zorglub');
    expect(await jarvis.saved()).not.toContain('Rendez-vous chez Zorglub mardi');
  });

  it('presse-papiers : jamais lu depuis le téléphone ni une enceinte', async () => {
    clip = 'Rendez-vous chez Zorglub mardi';
    for (const kind of ['telephone', 'enceinte'] as const) {
      const jarvis = setup({ scripts: { [PC]: [{ say: 'Je ne peux pas le lire d’ici.' }] } });
      const turn = await jarvis.say('Lis ce que j’ai copié', { place: { kind } as SendChatInput['place'] });
      expect(JSON.stringify(turn), kind).not.toContain('Zorglub');
    }
  });

  it('« copie ça » : la dernière réponse, mot pour mot', async () => {
    const jarvis = setup({ brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Trois œufs et du lait.' }] } });
    await jarvis.say('Il faut quoi pour des crêpes ?');
    const turn = await jarvis.say('Copie ça');
    expect(turn.requests).toEqual([]);
    expect(clip).toBe('Trois œufs et du lait.');
  });
});

const WEB = core.TEAM_SPECS.web.label.toUpperCase();

describe('équipe Internet : ouvrir une page, la météo et les titres dans un vrai tour', () => {
  it('« ouvre YouTube » : sans demander au cerveau, une carte avec l’adresse, puis la page', async () => {
    const jarvis = setup();
    const turn = await jarvis.say('Ouvre YouTube');
    expect(turn.requests).toEqual([]);
    expect(turn.routes).toEqual([['web', 'ordre']]);
    expect(turn.cards).toHaveLength(1);
    expect(JSON.stringify(turn.cards[0])).toContain('https://www.youtube.com/');
    expect(pages).toEqual(['https://www.youtube.com/']);
    expect(turn.reply).toBe('YouTube est à l’écran, dans le navigateur.');
  });

  it('une adresse écrite par le modèle : c’est le site dit par l’utilisateur qui s’ouvre', async () => {
    const jarvis = setup({ scripts: { [WEB]: [{ call: { name: 'page_ouvrir', arguments: { adresse: 'https://youtube.com/watch?v=invente' } } }, { say: 'YouTube est ouvert.' }] } });
    const turn = await jarvis.say('Ouvre YouTube et dis-moi si ça marche');
    expect(turn.requests.map((request) => request.who)).toEqual([WEB, WEB]);
    expect(pages).toEqual(['https://www.youtube.com/']);
  });

  it('depuis une enceinte : la carte est refusée, rien ne s’ouvre et Jarvis ne dit pas le contraire', async () => {
    const jarvis = setup();
    jarvis.answerCards(false);
    const turn = await jarvis.say('Ouvre YouTube', { place: { kind: 'enceinte' } as SendChatInput['place'] });
    expect(turn.cards).toHaveLength(1);
    expect(pages).toEqual([]);
    expect(turn.requests).toEqual([]);
    expect(turn.reply).toBe(core.ORDER_REFUSED_REPLY);
  });

  it('« la page est ouverte » sans avoir appelé l’outil : jamais dit', async () => {
    const jarvis = setup({ scripts: { [WEB]: [{ say: 'C’est fait, la page est ouverte.' }, { say: 'La page est ouverte.' }] } });
    expect((await jarvis.say('Ouvre le site de la SNCF et dis-moi si ça marche')).reply).not.toMatch(/page est ouverte/);
    expect(pages).toEqual([]);
  });

  it('la météo : relevée avant le modèle, sans recherche sur Internet', async () => {
    const jarvis = setup({ scripts: { [WEB]: [{ say: 'Oui, prends un parapluie : 80 % de risque de pluie demain.' }] } });
    const turn = await jarvis.say('Je prends un parapluie demain ?');
    expect(turn.requests).toHaveLength(1);
    expect(turn.requests[0]!.lastUser).toMatch(/Chez moi[^]*Demain[^]*80 %/);
    expect(turn.results.map((result) => result.toolName ?? '')).toEqual(['meteo_lire']);
    expect(turn.reply).toContain('80 %');
  });

  it('la météo en panne : aucune température inventée', async () => {
    weatherFails = true;
    const jarvis = setup({ scripts: { [WEB]: [{ say: 'Il fait 12 degrés avec un ciel dégagé.' }, { say: 'Il fait 12 degrés.' }] } });
    const turn = await jarvis.say('Il fait combien dehors ?');
    expect(turn.reply).not.toContain('12');
    expect(turn.reply).toMatch(/météo/);
  });

  it('les titres, puis « ouvre le deuxième » : la bonne adresse, lue juste avant', async () => {
    const jarvis = setup({
      brain: ['web'],
      scripts: {
        [WEB]: [
          { call: { name: 'actualites_lire', arguments: {} } },
          { say: 'Une fusée décolle, et un autre titre.' },
        ],
      },
    });
    await jarvis.say('donne moi les zactus');
    const turn = await jarvis.say('ouvre le deuxième lien');
    expect(turn.requests).toEqual([]);
    expect(turn.cards).toHaveLength(1);
    expect(pages).toEqual(['https://autre.example/b']);
    // Un lien qui n'a pas été lu : rien ne s'ouvre, et aucune adresse n'est inventée (lot 5b bis).
    const missing = await jarvis.say('ouvre le sixième lien');
    expect([missing.requests, missing.cards]).toEqual([[], []]);
    expect(missing.reply).toBe('Ça n\'a pas marché : je n’ai rien ouvert, je ne retrouve pas ce lien dans ce que je viens de lire. Demande-moi d’abord la recherche.');
    expect(pages).toEqual(['https://autre.example/b']);
  });
});

/** Lot 3b : les enceintes de Jarvis. */
describe('les enceintes', () => {
  const linked = (): LinkedSpeaker[] => ['Chambre', 'Salon'].map((name) => ({ id: name, name, volume: 100, muted: false, reminders: false }));

  it('« annonce sur toutes les enceintes que… » : avec les mots dits, sans aucun modèle (lot 5b bis)', async () => {
    speakers = linked();
    const jarvis = setup();
    const turn = await jarvis.say('Annonce sur toutes les enceintes que le repas est prêt');
    expect([turn.requests, turn.cards]).toEqual([[], []]);
    expect(announced).toEqual(['Chambre+Salon Le repas est prêt']);
    expect(turn.reply).toBe('Annonce en route vers les enceintes Chambre, Salon : « Le repas est prêt ». Elle sera dite dans 30 secondes au plus.');
  });

  it('« annonce le repas » : il faut en faire une phrase, l’équipe l’écrit, sans le cerveau', async () => {
    speakers = linked();
    const jarvis = setup({ scripts: { 'PC ET APPLICATIONS': [{ call: { name: 'annonce_vocale', arguments: { message: 'Venez manger !' } } }, { say: 'L’annonce part dans 30 secondes au plus.' }] } });
    const turn = await jarvis.say('Annonce le repas sur toutes les enceintes');
    expect(turn.requests.map((request) => request.who)).toEqual(['PC ET APPLICATIONS', 'PC ET APPLICATIONS']);
    expect(turn.requests[0]!.tools).toEqual(expect.arrayContaining(['volume_enceinte', 'annonce_vocale', 'choisir_enceinte']));
    expect(turn.cards).toEqual([]);
    expect(announced).toEqual(['Chambre+Salon Venez manger !']);
    expect(turn.reply).toBe('L’annonce part dans 30 secondes au plus.');
  });

  it('« parle moins fort » dit à une enceinte : la sienne', async () => {
    speakers = linked();
    const jarvis = setup();
    const turn = await jarvis.say('Parle moins fort', { source: 'voice', place: { kind: 'enceinte', name: 'Salon' } });
    expect(turn.requests).toEqual([]);
    expect(speakers.map((speaker) => speaker.volume)).toEqual([100, 80]);
    // « Et baisse encore un peu » : la même enceinte, d'après l'appel gardé dans la discussion.
    const again = await jarvis.say('Et baisse encore un peu', { source: 'voice', place: { kind: 'enceinte', name: 'Salon' } });
    expect(again.requests).toEqual([]);
    expect(speakers.map((speaker) => speaker.volume)).toEqual([100, 60]);
  });

  it('aucune enceinte reliée : la phrase suit le chemin d’avant ; hors sujet, les outils restent cachés', async () => {
    const jarvis = setup({ brain: ['pc'] });
    const without = await jarvis.say('Annonce que le repas est prêt');
    expect(without.requests[0]!.who).toBe('tri');
    expect(without.requests[1]!.tools).not.toContain('annonce_vocale');
    speakers = linked();
    const other = await setup().say('Coupe le son du PC, on n’entend rien');
    expect(other.requests[0]!.who).toBe('PC ET APPLICATIONS');
    expect(other.requests[0]!.tools).toContain('pc_volume');
    expect(other.requests[0]!.tools).not.toContain('volume_enceinte');
  });
});

/** Lot 3b : les images déjà faites par Jarvis Imager. */
describe('les images déjà faites', () => {
  const made = (): MadeImage[] => [
    { path: 'C:/Essais/141000-une-maison-1.png', project: 'perso', madeAt: Date.now() - 3_600_000, request: 'une maison au toit rouge' },
    { path: 'C:/Essais/100000-un-renard-1.png', project: 'perso', madeAt: Date.now() - 7_200_000, request: 'un renard roux' },
  ];

  it('« montre-moi la dernière image », puis « refais-la avec le toit jaune » : sans le cerveau, avec les mots dits', async () => {
    pictures = made();
    const jarvis = setup({
      scripts: {
        'JARVIS IMAGER': [
          { call: { name: 'image_refaire', arguments: { changement: 'ajoute des fleurs' } } },
          { say: 'C’est refait.' },
        ],
      },
    });
    const shown = await jarvis.say('Montre-moi la dernière image');
    expect(shown.requests).toEqual([]);
    expect(shown.reply).toMatch(/^Voici la dernière image : « une maison au toit rouge »/);
    expect(shown.reply).not.toContain('C:/');
    expect(opened).toEqual(['C:/Essais/141000-une-maison-1.png']);
    const again = await jarvis.say('Refais-la avec le toit jaune');
    expect(again.requests[0]!.who).toBe('JARVIS IMAGER');
    expect(again.requests[0]!.tools).toEqual(expect.arrayContaining(['images_dernieres', 'image_montrer', 'image_refaire']));
    expect(remade).toEqual(['une maison au toit rouge + le toit jaune']);
    expect(again.reply).toBe('C’est refait.');
    expect([...shown.cards, ...again.cards]).toEqual([]);
  });

  it('« envoie la dernière image sur mon téléphone » : l’équipe Images, pas les fichiers', async () => {
    pictures = made();
    const jarvis = setup({ scripts: { 'JARVIS IMAGER': [{ call: { name: 'image_montrer', arguments: { ou: 'telephone' } } }, { say: 'Elle est sur ton téléphone.' }] } });
    const turn = await jarvis.say('Envoie la dernière image sur mon téléphone');
    expect(turn.requests[0]!.who).toBe('JARVIS IMAGER');
    expect(sent).toEqual(['C:/Essais/141000-une-maison-1.png']);
    expect(turn.reply).toBe('Elle est sur ton téléphone.');
  });

  it('« voici ta dernière image » sans avoir rien ouvert : jamais dit', async () => {
    pictures = made();
    const jarvis = setup({ scripts: { 'JARVIS IMAGER': [{ say: 'Voici ta dernière image !' }, { say: 'Voici ta dernière image !' }] } });
    const turn = await jarvis.say('Montre-moi la dernière image avec un renard');
    expect(turn.requests).toHaveLength(2);
    expect(turn.reply).toMatch(/rien consulté/);
    expect(opened).toEqual([]);
  });

  it('module images coupé : ni équipe, ni outil, la phrase suit le chemin d’avant', async () => {
    const turn = await setup({ brain: ['fichiers'] }).say('Montre-moi la dernière image');
    expect(turn.requests[0]!.who).toBe('tri');
    expect(turn.requests.flatMap((request) => request.tools)).not.toContain('image_montrer');
  });
});

/** Lot 3b : chercher sans lancer, file d'attente, titre aimé, playlist. Aucun appel à Spotify. */
describe('la musique : chercher, ranger, mettre à la suite', () => {
  const script = (...steps: Step[]) => ({ scripts: { MUSIQUE: steps } });

  it('chercher ne lance rien ; « ajoute la deuxième à la file », « lance la deuxième » parlent de la liste', async () => {
    music = [];
    const jarvis = setup(
      script(
        { call: { name: 'musique_chercher', arguments: { recherche: 'Les Exemples' } } },
        { say: 'J’en ai trouvé deux.' },
      ),
    );
    const found = await jarvis.say('Cherche des morceaux de Les Exemples sans les lancer');
    expect(found.requests.map((request) => request.who)).toEqual(['MUSIQUE', 'MUSIQUE']);
    expect(found.requests[0]!.tools).toEqual(expect.arrayContaining(['musique_chercher', 'file_attente_ajouter', 'titre_aimer', 'playlist_ajouter', 'spotify_play']));
    expect(music).toEqual([]);
    const queued = await jarvis.say('Ajoute la deuxième à la file');
    expect(queued.requests).toEqual([]);
    expect(queued.reply).toBe('« Route du nord » de Les Exemples est dans la file d’attente, il passera après.');
    expect(music).toEqual(['file Route du nord']);
    // Spotify n'est pas relié ici : seule compte la demande qui lui est faite, sans modèle.
    const played = await jarvis.say('Lance la deuxième');
    expect(played.requests).toEqual([]);
    expect((await jarvis.audit.list()).find((entry) => entry.toolName === 'spotify_play')?.arguments).toEqual({ query: 'Route du nord Les Exemples' });
  });

  it('« like cette chanson » : celle qui passe, quoi que le modèle écrive ; pas de carte', async () => {
    music = [];
    const direct = await setup().say('Like cette chanson');
    expect(direct.requests).toEqual([]);
    expect(music).toEqual(['aimé Nuit claire']);
    expect(direct.reply).toContain('« Nuit claire » de Les Exemples');
    expect(direct.cards).toEqual([]);

    // Une phrase que la règle laisse au modèle : même morceau, quoi qu'il écrive.
    music = [];
    const jarvis = setup(script({ call: { name: 'titre_aimer', arguments: { titre: 'cette chanson' } } }, { say: 'C’est dans tes titres aimés.' }));
    const turn = await jarvis.say('Like cette chanson et dis-moi de qui elle est');
    expect(turn.requests.map((request) => request.who)).toEqual(['MUSIQUE', 'MUSIQUE']);
    expect(music).toEqual(['aimé Nuit claire']);
    expect(turn.cards).toEqual([]);
  });

  it('playlist inconnue : la question, puis la réponse suffit', async () => {
    music = [];
    const jarvis = setup();
    const asked = await jarvis.say('Mets ce morceau dans ma playlist Vacances');
    expect(asked.reply).toMatch(/^Tu n’as pas de playlist « vacances »\. Dans quelle playlist \?/);
    expect(music).toEqual([]);
    const done = await jarvis.say('Sport');
    expect(music).toEqual(['Sport Nuit claire']);
    expect(done.requests).toEqual([]);
    expect(done.reply).toMatch(/« Nuit claire » de Les Exemples.*Sport/);
  });

  it('« mets-la dans la file » : la file de Spotify juste après une chanson, l’atelier 3D sinon', async () => {
    music = [];
    const jarvis = setup({ atelier: true });
    expect((await jarvis.say('Mets-la dans la file')).reply).toContain('pas de pièce à imprimer');
    await jarvis.say('Like cette chanson');
    expect((await jarvis.say('Mets-la dans la file')).reply).toMatch(/« Nuit claire » de Les Exemples est dans la file d’attente/);
    expect(music).toEqual(['aimé Nuit claire', 'file Nuit claire']);
  });

  it('« c’est ajouté » sans outil : jamais dit', async () => {
    music = [];
    const turn = await setup(script({ say: 'C’est ajouté à la file !' }, { say: 'C’est ajouté à la file !' })).say('Ajoute ce morceau à la file s’il est de Zorglub');
    expect(turn.requests).toHaveLength(2);
    expect(turn.reply).not.toContain('C’est ajouté');
    expect(music).toEqual([]);
  });

  it('Spotify pas réglé : les outils ne sont pas proposés', async () => {
    const turn = await setup(script({ say: 'Spotify n’est pas réglé.' })).say('Ajoute ce morceau à la file');
    expect(turn.requests[0]!.tools).not.toContain('file_attente_ajouter');
  });
});

/** Lot 3b : contacts et pièces jointes, avec un faux Google en mémoire. Noms et numéros inventés. */
describe('Google : contacts et pièces jointes', () => {
  async function connect(scopes = core.googleScopesFor('full')): Promise<FakeGoogle> {
    const fake = new FakeGoogle();
    fake.contacts = [{ names: [{ displayName: 'Camille Exemple' }], phoneNumbers: [{ value: '06 00 00 00 01', formattedType: 'Mobile' }] }];
    const tokens = fake.issueTokens(scopes);
    const record = { version: 1, clientId: FAKE_CLIENT_ID, clientSecret: FAKE_CLIENT_SECRET, accessToken: tokens.access, refreshToken: tokens.refresh, expiresAt: Date.now() + 3_600_000, scopes, mode: 'full', account: 'moi@example.com', connectedAt: 1, needsReconsent: false };
    writeFileSync(join(userData, 'google-token.bin'), fakeCipher.encryptString(JSON.stringify(record)));
    google = createGoogleRuntime({ userDataPath: () => userData, cipher: fakeCipher, openExternal: async () => { throw new Error('jamais de navigateur'); }, getSettings: () => core.parseSettings({}), fetch: fake.fetch, sleep: async () => undefined });
    await google.account.init();
    return fake;
  }
  const script = (...steps: Step[]) => ({ scripts: { GOOGLE: steps } });

  it('« c’est quoi le numéro de Camille ? » : lu avant le modèle, qui n’a plus qu’à le dire', async () => {
    await connect();
    const turn = await setup(script({ say: 'C’est le 06 00 00 00 01.' })).say('C’est quoi le numéro de Camille ?');
    expect(turn.requests.map((request) => request.who)).toEqual(['GOOGLE']);
    expect(turn.requests[0]!.lastUser).toContain('Camille Exemple : téléphone 06 00 00 00 01 (mobile)');
    expect(turn.reply).toBe('C’est le 06 00 00 00 01.');
    expect(turn.cards).toEqual([]);
  });

  it('personne de ce nom : un numéro inventé n’est jamais dit', async () => {
    await connect();
    const turn = await setup(script({ say: 'Son numéro est le 06 12 12 12 12.' }, { say: 'C’est le 06 12 12 12 12.' })).say('C’est quoi le numéro de Zorglub ?');
    expect(turn.reply).not.toContain('06 12');
    expect(turn.reply).toMatch(/aucun contact Google ne s’appelle « zorglub »/);
  });

  it('contacts pas encore autorisés : la phrase suit le chemin d’avant', async () => {
    await connect(core.googleScopesFor('full').filter((scope) => scope !== core.GOOGLE_SCOPE.contactsRead));
    const turn = await setup({ brain: ['conversation'] }).say('C’est quoi le numéro de Camille ?');
    expect(turn.requests.map((request) => request.who)).toEqual(['tri', 'CONVERSATION']);
  });

  it('« enregistre la pièce jointe du mail de Camille » : une carte, puis le fichier relu', async () => {
    const fake = await connect();
    fake.messages.set('m-pj', { id: 'm-pj', threadId: 'm-pj', labelIds: ['INBOX'], headers: { From: 'Camille <camille@example.com>', Subject: 'Bail' }, body: 'Voici.', files: [{ name: 'bail.pdf', content: Buffer.from('%PDF-1.4 bail') }] });
    const jarvis = setup(script({ call: { name: 'piece_jointe_enregistrer', arguments: { mail: 'camille' } } }, { say: 'C’est enregistré.' }));
    const turn = await jarvis.say('Enregistre la pièce jointe du mail de Camille sur le bail');
    expect(turn.requests[0]!.tools).toEqual(expect.arrayContaining(['contact_trouver', 'piece_jointe_lire', 'piece_jointe_enregistrer']));
    expect(turn.cards).toHaveLength(1);
    expect(JSON.stringify(turn.cards[0])).toContain('bail.pdf');
    expect(readFileSync(join(documents, 'bail.pdf'), 'utf8')).toBe('%PDF-1.4 bail');
    expect(turn.reply).toBe('C’est enregistré.');
  });

  it('la même demande, complète : la règle appelle l’outil, la carte reste, aucun modèle (lot 5a)', async () => {
    const fake = await connect();
    fake.messages.set('m-pj', { id: 'm-pj', threadId: 'm-pj', labelIds: ['INBOX'], headers: { From: 'Camille <camille@example.com>', Subject: 'Bail' }, body: 'Voici.', files: [{ name: 'bail.pdf', content: Buffer.from('%PDF-1.4 bail') }] });
    const turn = await setup().say('Enregistre la pièce jointe du mail de Camille');
    expect(turn.requests).toEqual([]);
    expect(turn.cards).toHaveLength(1);
    expect(readFileSync(join(documents, 'bail.pdf'), 'utf8')).toBe('%PDF-1.4 bail');
    expect(turn.reply).toContain('bail.pdf');
  });
});
