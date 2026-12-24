import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

/**
 * Bases du quotidien et catalogue d'outils : sans le service, le modèle voit exactement le catalogue
 * d'avant ; avec lui, ses outils s'ajoutent à la fin, tous sûrs (aucune carte), et rien d'autre ne bouge.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-catalog-quotidien-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { createToolManager } = await import('./index.js');
const { SpotifyBridge } = await import('../media/SpotifyBridge.js');
const { SiteBlockBridge } = await import('../siteblock/SiteBlockBridge.js');
const { PersonalizationStore } = await import('../personalization.js');
const { KnowledgeStore } = await import('../knowledge.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

function catalog(values: Record<string, unknown>, wired: boolean) {
  const settings = core.parseSettings(values);
  const getSettings = () => settings;
  const acted: unknown[] = [];
  const manager = createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
    ...(wired
      ? {
          pensebete: {
            act: async (action: unknown) => {
              acted.push(action);
              return { ok: true, text: 'Fait.', spoken: 'Fait.' };
            },
          },
        }
      : {}),
  });
  return { manager, acted };
}

const PROFILES = {
  complet: {},
  modeste: { machine: { profile: 'modest', cpuOnly: true, measureFailed: false, detected: '8 Go', chosen: 'modeste' } },
};

describe.each(Object.entries(PROFILES))('catalogue %s et bases du quotidien', (_label, base) => {
  it('avec le service, les outils du quotidien s’ajoutent à la fin et le reste est identique', () => {
    const before = catalog(base, false).manager.schemas();
    const after = catalog(base, true).manager.schemas();
    expect(before.some((schema) => core.isPenseBeteToolName(schema.name))).toBe(false);
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.slice(before.length).map((schema) => schema.name)).toEqual([...core.PENSEBETE_TOOL_NAMES]);
  });

  it('tous sûrs : aucune carte de confirmation, donc utilisables depuis une enceinte', async () => {
    const { manager, acted } = catalog(base, true);
    let asked = 0;
    for (const name of core.PENSEBETE_TOOL_NAMES) {
      const info = manager.list().find((tool) => tool.name === name);
      expect(info?.risk, name).toBe('safe');
    }
    const outcome = await manager.execute(
      { id: 'c1', name: 'taches_ajouter', arguments: { taches: ['racheter du vinyle'] } },
      {
        signal: new AbortController().signal,
        requestConfirmation: async () => {
          asked += 1;
          return false;
        },
      },
    );
    expect(outcome.status).toBe('ok');
    expect(asked).toBe(0);
    expect(acted).toEqual([{ type: 'task-add', texts: ['racheter du vinyle'] }]);
  });

  it('l’équipe Quotidien n’existe que si ces outils sont enregistrés', () => {
    const names = (wired: boolean) => catalog(base, wired).manager.schemas().map((schema) => schema.name);
    expect(core.availableTeams(names(false))).not.toContain('quotidien');
    expect(core.availableTeams(names(true))).toContain('quotidien');
  });
});
