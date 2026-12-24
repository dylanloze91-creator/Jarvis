import { describe, expect, it, vi } from 'vitest';
import { requiresConfirmation, type ToolContext } from '@jarvis/core';
import { createSiteBlockTools } from './siteblock.js';
import type { SiteBlockBridge, SiteBlockStatus } from '../siteblock/SiteBlockBridge.js';

function fakeStatus(overrides: Partial<SiteBlockStatus> = {}): SiteBlockStatus {
  return {
    ok: true,
    blockingEnabled: true,
    blockingActiveNow: true,
    status: 'active',
    enforcement: 'hosts',
    domains: ['instagram.com'],
    periods: [],
    focus: { active: true, until: '2026-09-24T22:00:00.000Z' },
    lockout: { active: false, until: null, minutes: 0 },
    ...overrides,
  };
}

function fakeBridge(overrides: Partial<SiteBlockBridge> = {}): SiteBlockBridge {
  return {
    status: vi.fn(async () => fakeStatus()),
    setBlocking: vi.fn(async (enabled: boolean) =>
      fakeStatus({ blockingActiveNow: enabled, blockingEnabled: enabled }),
    ),
    addDomain: vi.fn(async () => fakeStatus()),
    removeDomain: vi.fn(async () => fakeStatus({ domains: [] })),
    startFocus: vi.fn(async () => fakeStatus()),
    stopFocus: vi.fn(async () => fakeStatus({ focus: { active: false, until: null } })),
    addPeriod: vi.fn(async () => fakeStatus()),
    removePeriod: vi.fn(async () => fakeStatus()),
    connectionStatus: vi.fn(async () => ({ configured: true, reachable: true })),
    ...overrides,
  } as unknown as SiteBlockBridge;
}

function fakeContext(): ToolContext {
  return { requestConfirmation: async () => true };
}

describe('createSiteBlockTools', () => {
  it('déclare huit outils : lecture safe, mutations confirm + forceConfirm', () => {
    const tools = createSiteBlockTools({ siteBlock: fakeBridge() });
    expect(tools.map((tool) => tool.name)).toEqual([
      'siteblock_get_status',
      'siteblock_set_blocking',
      'siteblock_add_domain',
      'siteblock_remove_domain',
      'siteblock_start_focus',
      'siteblock_stop_focus',
      'siteblock_add_period',
      'siteblock_remove_period',
    ]);

    expect(tools[0]?.risk).toBe('safe');
    expect(tools[0]?.forceConfirm).toBe(false);
    for (const tool of tools.slice(1)) {
      expect(tool.risk).toBe('confirm');
      expect(tool.forceConfirm).toBe(true);
      expect(tool.category).toBe('apps');
      expect(
        requiresConfirmation(tool, {}, {
          apps: 'never',
          files: 'never',
          capture: 'never',
          shell: 'never',
        }),
      ).toBe(true);
    }
  });

  it('siteblock_start_focus appelle le pont avec la durée demandée', async () => {
    const siteBlock = fakeBridge();
    const tools = createSiteBlockTools({ siteBlock });
    const tool = tools.find((item) => item.name === 'siteblock_start_focus')!;

    const result = await tool.run({ minutes: 90, domains: ['tiktok.com'] }, fakeContext());

    expect(siteBlock.startFocus).toHaveBeenCalledWith(90, ['tiktok.com']);
    expect(result.ok).toBe(true);
    expect(result.content).toContain('90 minutes');
  });

  it('refuse un horaire invalide pour une période', async () => {
    const tools = createSiteBlockTools({ siteBlock: fakeBridge() });
    const tool = tools.find((item) => item.name === 'siteblock_add_period')!;
    const result = await tool.run({ start: '9h', end: '25:00' }, fakeContext());
    expect(result.ok).toBe(false);
    expect(result.content).toMatch(/Arguments invalides/);
  });

  it('§ 8 : l’état rendu par SiteBlock est comparé à la demande', async () => {
    const run = (name: string, input: Record<string, unknown>, bridge: Partial<SiteBlockBridge>) =>
      createSiteBlockTools({ siteBlock: fakeBridge(bridge) })
        .find((item) => item.name === name)!
        .run(input, fakeContext());

    // Le site demandé n'est pas dans la liste rendue : avant, « Site ajouté au blocage » quand même.
    const notAdded = await run('siteblock_add_domain', { domain: 'reddit.com' }, {});
    expect(notAdded).toMatchObject({ ok: false, outcome: 'definitive' });
    expect(notAdded.content).toMatch(/^Échec : .*reddit\.com n'est pas dans sa liste/);

    // Une adresse complète ou « www. » reste le même site.
    const url = await run('siteblock_add_domain', { domain: 'https://www.instagram.com/direct' }, {});
    expect(url.ok).toBe(true);

    const stillThere = await run(
      'siteblock_remove_domain',
      { domain: 'instagram.com' },
      { removeDomain: vi.fn(async () => fakeStatus()) },
    );
    expect(stillThere.ok).toBe(false);
    expect(stillThere.content).toMatch(/toujours dans sa liste/);

    const until = new Date(2026, 8, 24, 18, 30).toISOString();
    const locked = await run(
      'siteblock_set_blocking',
      { enabled: false },
      { setBlocking: vi.fn(async () => fakeStatus({ lockout: { active: true, until, minutes: 60 } })) },
    );
    expect(locked.ok).toBe(false);
    expect(locked.content).toBe("Échec : le blocage est toujours actif : il est verrouillé jusqu'à 18 h 30.");

    const noFocus = await run(
      'siteblock_start_focus',
      { minutes: 25 },
      { startFocus: vi.fn(async () => fakeStatus({ focus: { active: false, until: null } })) },
    );
    expect(noFocus.ok).toBe(false);

    const period = { id: 'p1', name: 'Soir', start: '20:00', end: '22:00', enabled: true };
    const added = await run(
      'siteblock_add_period',
      { start: '20:00', end: '22:00' },
      { addPeriod: vi.fn(async () => fakeStatus({ periods: [period] })) },
    );
    expect(added.content).toBe('Période SiteBlock créée : 20:00 → 22:00.');
    const kept = await run(
      'siteblock_remove_period',
      { id: 'p1' },
      { removePeriod: vi.fn(async () => fakeStatus({ periods: [period] })) },
    );
    expect(kept.ok).toBe(false);
  });

  it('§ 8 : un SiteBlock qui ne rend pas son état est relu ; sinon « pas pu vérifier »', async () => {
    const bare = { ok: true } as unknown as SiteBlockStatus;
    const read = fakeBridge({ addDomain: vi.fn(async () => bare) });
    const add = createSiteBlockTools({ siteBlock: read }).find((item) => item.name === 'siteblock_add_domain')!;
    expect((await add.run({ domain: 'instagram.com' }, fakeContext())).content).toBe(
      'Site ajouté au blocage : instagram.com.',
    );
    expect(read.status).toHaveBeenCalledTimes(1);

    const blind = fakeBridge({
      addDomain: vi.fn(async () => bare),
      status: vi.fn(async () => {
        throw new Error('fermé');
      }),
    });
    const tool = createSiteBlockTools({ siteBlock: blind }).find((item) => item.name === 'siteblock_add_domain')!;
    const result = await tool.run({ domain: 'instagram.com' }, fakeContext());
    expect(result.content).toMatch(/pas pu vérifier/);
    expect(result.content).not.toMatch(/Site ajouté/);
  });

  it('propage une erreur du pont sans prétendre que le blocage a changé', async () => {
    const siteBlock = fakeBridge({
      addDomain: vi.fn(async () => {
        throw new Error('Impossible de joindre SiteBlock. Vérifie que SiteBlock est lancé sur ce PC.');
      }),
    });
    const tools = createSiteBlockTools({ siteBlock });
    const tool = tools.find((item) => item.name === 'siteblock_add_domain')!;
    const result = await tool.run({ domain: 'instagram.com' }, fakeContext());
    expect(result.ok).toBe(false);
    expect(result.content).toContain('Impossible de joindre SiteBlock');
    expect(result.outcome).toBe('missing_dependency');
  });

  it('un nom inventé n’arrive jamais à SiteBlock : refusé avant la carte, avec la question (lot 2 bis)', async () => {
    const siteBlock = fakeBridge({});
    const tools = createSiteBlockTools({ siteBlock });
    const find = (name: string) => tools.find((item) => item.name === name)!;
    const invented = 'ne pouvez me donner le nom du site à bloquer';
    for (const [name, args] of [
      ['siteblock_add_domain', { domain: invented }],
      ['siteblock_remove_domain', { domain: 'ce site' }],
      ['siteblock_start_focus', { minutes: 20, domains: ['reddit.com', invented] }],
    ] as const) {
      const stopped = await find(name).precheck!(args, fakeContext());
      expect(stopped, name).toMatchObject({ ok: false, outcome: 'definitive', ask: { question: expect.stringMatching(/^Quel site veux-tu/) } });
      expect((await find(name).run(args, fakeContext())).ok, name).toBe(false);
    }
    expect(siteBlock.addDomain).not.toHaveBeenCalled();
    expect(siteBlock.startFocus).not.toHaveBeenCalled();
    expect(await find('siteblock_add_domain').precheck!({ domain: 'reddit' }, fakeContext())).toBeNull();
    // Un site connu part avec son adresse.
    await find('siteblock_add_domain').run({ domain: 'reddit' }, fakeContext());
    expect(siteBlock.addDomain).toHaveBeenCalledWith('reddit.com');
  });
});
