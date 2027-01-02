import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { TeamToolsPort } from './equipes/index.js';

const userData = mkdtempSync(join(tmpdir(), 'jarvis-catalog-equipes-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const { ACCORDS, phraseAccord } = await import('../../shared/accordEnAppel.js');
const core = await import('@jarvis/core');
const { createToolManager } = await import('./index.js');
const { createTeamOnlyTools } = await import('./equipes/index.js');
const { SpotifyBridge } = await import('../media/SpotifyBridge.js');
const { SiteBlockBridge } = await import('../siteblock/SiteBlockBridge.js');
const { PersonalizationStore } = await import('../personalization.js');
const { KnowledgeStore } = await import('../knowledge.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

/**
 * Outils réservés aux équipes du chef d'orchestre (outils manquants, lots 3a et suivants) : le chat
 * sans chef d'orchestre garde son catalogue, au caractère près. Vaut pour tout outil ajouté à
 * `createTeamOnlyTools`, présent ou à venir.
 */
const port = {
  files: {
    folders: () => ({ documents: userData, desktop: userData, downloads: userData, pictures: userData }),
    privateFolders: () => [],
    openPath: async () => '',
    phone: { devices: () => [], send: () => null, notify: async () => false },
  },
  pc: {
    volume: async () => ({ ok: false, reason: '', timedOut: false }),
    power: { pending: () => null, schedule: (action) => ({ action, at: 0 }), cancel: () => null, delayMs: () => 60_000 },
    clipboard: { read: async () => ({ text: '', other: false, secret: false }), write: async () => undefined },
  },
  internet: {
    checkPage: async () => ({ ok: true }),
    openPage: async () => undefined,
    home: () => null,
    places: async () => [],
    weather: async () => ({ days: [], hours: [] }),
    news: async () => ({ providerId: '', label: '', results: [], attempts: [] }),
  },
  speakers: {
    linked: () => [{ id: 'a', name: 'Chambre', volume: 100, muted: false, reminders: false }],
    setVolume: async () => undefined,
    setReminders: async () => undefined,
    say: () => [],
  },
  images: {
    enabled: () => true,
    recent: async () => [],
    remake: async () => ({ text: '', path: '' }),
    failure: () => ({ ok: false, content: '' }),
    openPath: async () => '',
    opensAfter: () => false,
    phone: { devices: () => null, send: () => null, notify: async () => false },
  },
  google: {
    google: { account: { isConnected: () => true, canReadNow: () => true } } as never,
    paths: { folders: () => ({ documents: 'D', desktop: 'B', downloads: 'T', pictures: 'I' }), privateFolders: () => [] },
  },
  music: {
    configured: () => true,
    library: () => {
      throw new Error('Spotify n’est pas appelé ici.');
    },
  },
  printer: {
    configured: () => true,
    phoneMayStart: () => true,
    report: async () => {
      throw new Error('L’imprimante n’est pas appelée ici.');
    },
    files: async () => [],
    slicerSeconds: async () => null,
    order: async () => undefined,
    photo: async () => 'none',
    openPath: async () => '',
    phone: { devices: () => null, send: () => null, notify: async () => false },
  },
  lights: {
    look: async () => [],
    read: async () => {
      throw new Error('Aucune lampe n’est appelée ici.');
    },
    change: async () => undefined,
  },
} satisfies TeamToolsPort;

function catalog(values: Record<string, unknown>, teamTools?: TeamToolsPort) {
  const settings = core.parseSettings(values);
  const getSettings = () => settings;
  return createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
    ...(teamTools ? { teamTools } : {}),
  });
}

const NAMES = createTeamOnlyTools(port).map((tool) => tool.name);

describe('outils réservés aux équipes', () => {
  it('le chat sans chef d’orchestre voit exactement le même catalogue avec et sans eux', () => {
    expect(NAMES.length).toBeGreaterThan(0);
    expect(JSON.stringify(catalog({}, port).schemas())).toBe(JSON.stringify(catalog({}).schemas()));
  });

  it('ils sont tous marqués, dans le catalogue des équipes, à la fin', () => {
    const manager = catalog({}, port);
    for (const name of NAMES) expect(manager.get(name)?.teamsOnly, name).toBe(true);
    expect(manager.teamSchemas().map((tool) => tool.name).slice(-NAMES.length)).toEqual(NAMES);
  });

  it('chaque outil qui demande un accord a sa phrase pour un appel, et aucune ne lit un détail (18b)', () => {
    const google = { googleClientId: 'x', roverBaseUrl: 'http://127.0.0.1:1' };
    const aConfirmer = catalog(google, port).list().filter((tool) => tool.risk === 'confirm').map((tool) => tool.name);
    expect(aConfirmer).toContain('delete_file');
    expect(aConfirmer.filter((name) => !Object.hasOwn(ACCORDS, name))).toEqual([]);
    expect(phraseAccord('outil_inconnu')).toBe('J’ai besoin de ton accord, regarde l’écran.');
    expect(phraseAccord('constructor')).toBe('J’ai besoin de ton accord, regarde l’écran.');
  });

  it('profil modeste : aucun', () => {
    const modest = { machine: { profile: 'modest', cpuOnly: true, measureFailed: false, detected: '8 Go', chosen: 'modeste' } };
    expect(catalog(modest, port).teamSchemas().map((tool) => tool.name).filter((name) => NAMES.includes(name))).toEqual([]);
  });

  it('chacun appartient à une équipe, et une équipe ne cite aucun outil qui n’existe pas', () => {
    for (const name of NAMES) {
      const teams = core.ORCHESTRA_TEAMS.filter((team) => core.teamHasTool(team, name));
      expect(teams, name).not.toEqual([]);
    }
    const seen = core.teamToolView(catalog({}, port)).schemas().map((tool) => tool.name);
    // Profil modeste seulement, ou enceinte reliée.
    const elsewhere = ['get_current_time', 'afficher_sur_enceinte'];
    for (const team of ['fichiers', 'pc', 'web'] as const) {
      for (const name of core.TEAM_SPECS[team].tools) if (!name.includes('*') && !elsewhere.includes(name)) expect(seen, `${team} : ${name}`).toContain(name);
    }
  });

  it('le banc du cerveau en a la copie exacte (nom, description, paramètres)', () => {
    const copy = JSON.parse(readFileSync(new URL('../../../../../tests/banc-cerveau/outils.json', import.meta.url), 'utf8')) as {
      name: string;
      description: string;
      equipes?: boolean;
      parameters: unknown;
    }[];
    expect(copy.filter((tool) => tool.equipes).map(({ name, description, parameters }) => ({ name, description, parameters }))).toEqual(
      createTeamOnlyTools(port).map((tool) => ({ name: tool.name, description: tool.description, parameters: JSON.parse(JSON.stringify(tool.jsonSchema)) })),
    );
  });

  it('appelé par le chat seul, même deviné : inconnu, sans carte', async () => {
    let cards = 0;
    for (const name of NAMES) {
      const outcome = await catalog({}, port).execute(
        { id: name, name, arguments: { nom: 'a.txt', contenu: 'x', chemin: 'a.txt', nouveau_nom: 'b' } },
        { requestConfirmation: async () => ((cards += 1), true) },
      );
      expect(outcome.status, name).toBe('error');
      expect(outcome.content, name).toMatch(/inconnu/i);
    }
    expect(cards).toBe(0);
  });
});
