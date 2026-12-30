import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseSettings, readTeamCard, readTeamReport, type EnvoiEquipe, type Relancable, type Settings, type TeamState } from '@jarvis/core';
import { readPushes, readStop, saysStop } from '../topo/lire.js';
import { cartesAuRepos, ChefAtelier, milieu } from './atelier.js';

/** Carte 11d — fausse horloge, faux dépôt, faux téléphone, faux lanceur ; cartes inventées. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-atelier-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const at = (hour: number, minute = 0): number => new Date(2026, 11, 30, hour, minute).getTime();
const carte = (id: string, statut: string, pour: string, ...journal: string[]): string => `---\nstatut: ${statut}\npour: ${pour}\n---\n# ${id} — Tâche ${id}\n## Journal\n${journal.join('\n')}`;
const REPORT = '## Senior\n- **État** : terminé, 30/12 8 h 00\n\n## Testeur\n- **État** : terminé, 30/12 8 h 10';

let mondes = 0;
function monde(initiative: Record<string, unknown> = { topo: true }) {
  const file = join(root, `m-${(mondes += 1)}`, 'atelier.json');
  const world = {
    now: at(11, 30),
    settings: parseSettings({ initiative }) as Settings,
    cards: { '21-a.md': carte('21', 'a-corriger', 'senior', '- 30/12, 8 h 05 (testeur) : à corriger.') } as Record<string, string>,
    envois: [{ branche: 'claude/equipe', at: at(8, 5) }] as EnvoiEquipe[] | null,
    pause: false,
    phone: true,
    lectures: 0,
  };
  const sent: [string, string][] = [];
  const lances: Relancable[] = [];
  const logs: string[] = [];
  const state = (): TeamState => ({ commit: 'a'.repeat(40), reportAt: at(8), report: readTeamReport(REPORT), cards: Object.entries(world.cards).map(([nom, texte]) => readTeamCard(nom, texte)!) });
  const make = () =>
    new ChefAtelier({
      file: () => file,
      settings: () => world.settings,
      read: async () => ((world.lectures += 1), state()),
      envois: async () => {
        if (!world.envois) throw new Error('403');
        return world.envois;
      },
      arret: async () => false,
      mots: async () => ({ pause: world.pause, repondues: new Set<string>() }),
      carteLibre: async () => null,
      send: async (title, text) => (world.phone ? (sent.push([title, text]), true) : false),
      relancer: async (poste) => (lances.push(poste), true),
      now: () => world.now,
      log: (line) => void logs.push(line),
    });
  return { world, sent, lances, logs, state, chef: make(), make, file };
}

describe('dans le topo', () => {
  it('une fois par blocage : dit quand c’est parti, redit seulement si ça recommence', async () => {
    const h = monde();
    h.world.envois!.push({ branche: 'claude/autre', at: at(11, 20) });
    const ligne = await h.chef.pourLeTopo(h.state());
    expect(ligne.texte).toBe('Bloqué : Le senior n’a plus donné signe de vie après 8 h, et « Tâche 21 » l’attend.');
    // Pas parti : il le redira.
    expect((await h.chef.pourLeTopo(h.state())).texte).toBe(ligne.texte);
    await ligne.dit();
    expect((await h.make().pourLeTopo(h.state())).texte).toBe('');
    // Débloqué, puis bloqué de nouveau.
    h.world.envois!.push({ branche: 'claude/equipe-21-a', at: at(11, 25) });
    expect((await h.chef.pourLeTopo(h.state())).texte).toBe('');
    h.world.now = at(14);
    h.world.envois!.push({ branche: 'claude/autre', at: at(13, 50) });
    expect((await h.chef.pourLeTopo(h.state())).texte).toContain('Le senior n’a plus donné signe de vie après 11 h 25');
  });
  it('GitHub ne donne pas les envois : rien n’est dit, rien n’est oublié', async () => {
    const h = monde();
    await (await h.chef.pourLeTopo(h.state())).dit();
    const avant = readFileSync(h.file, 'utf8');
    h.world.envois = null;
    expect((await h.chef.pourLeTopo(h.state())).texte).toBe('');
    expect(readFileSync(h.file, 'utf8')).toBe(avant);
  });
  it('en pause : rien ; après la pause, ce qui était déjà dit ne l’est pas de nouveau', async () => {
    const h = monde();
    await (await h.chef.pourLeTopo(h.state())).dit();
    h.world.pause = true;
    expect((await h.chef.pourLeTopo(h.state())).texte).toBe('');
    h.world.pause = false;
    expect((await h.chef.pourLeTopo(h.state())).texte).toBe('');
  });
});

describe('entre deux topos', () => {
  it('toute l’équipe est arrêtée : une notification, une seule, à mi-chemin', async () => {
    const h = monde();
    for (h.world.now = at(10); h.world.now < at(18, 30); h.world.now += 60_000) await h.chef.tick();
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toEqual(['L’équipe est arrêtée', 'Toute l’équipe est arrêtée : plus un signe de personne après 8 h 10, alors que du travail l’attend : « Tâche 21 ».']);
    // 11 h 30, 14 h 30, 17 h 30.
    expect(h.world.lectures).toBe(3);
  });
  it('un seul agent arrêté : pas de notification, le topo le dira', async () => {
    const h = monde();
    h.world.envois!.push({ branche: 'claude/autre', at: at(11, 20) });
    await h.chef.tick();
    expect(h.sent).toEqual([]);
    expect((await h.chef.pourLeTopo(h.state())).texte).toContain('Le senior');
  });
  it('pas parti : le topo d’après le dit ; GitHub en panne : une lecture, pas une par minute', async () => {
    const h = monde();
    h.world.phone = false;
    await h.chef.tick();
    expect((await h.chef.pourLeTopo(h.state())).texte).toContain('Toute l’équipe est arrêtée');
    const panne = monde();
    panne.world.envois = null;
    for (const minute of [30, 31, 32]) {
      panne.world.now = at(11, minute);
      await panne.chef.tick();
    }
    expect([panne.world.lectures, panne.sent.length]).toEqual([1, 0]);
  });
  it('coupé avec le topo : aucune lecture ; `parseSettings({})` ne gagne rien', async () => {
    const h = monde({});
    await h.chef.tick();
    expect(h.world.lectures).toBe(0);
    expect(parseSettings({}).initiative).toBeUndefined();
  });
  it('le milieu : jamais la nuit, jamais en retard', () => {
    const heures = [7, 10, 13, 16, 19];
    expect([at(8, 29), at(8, 30), at(8, 49), at(8, 50), at(20, 30), at(1)].map((one) => milieu(one, heures) !== null)).toEqual([false, true, true, false, false, false]);
    expect([milieu(at(12), [9]), milieu(at(12), [9, 9])]).toEqual([null, null]);
  });
});

describe('relancer : écrit, éteint', () => {
  it('éteint tant que rien ne l’allume', async () => {
    const h = monde();
    await h.chef.tick();
    expect(h.lances).toEqual([]);
  });
  it('allumé : le bon agent, une seule fois par arrêt', async () => {
    const h = monde({ topo: true, relancer: true });
    await h.chef.pourLeTopo(h.state());
    await h.chef.pourLeTopo(h.state());
    expect(h.lances).toEqual(['senior']);
  });
});

describe('les lectures', () => {
  const faux = (corps: unknown) => (async () => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps))) as unknown as typeof fetch;
  it('les envois : ceux des branches, avec leur heure', async () => {
    const lu = await readPushes(faux([
      { activity_type: 'push', ref: 'refs/heads/claude/equipe-21-a', timestamp: '2026-12-30T10:00:00Z' },
      { activity_type: 'branch_deletion', ref: 'refs/heads/x', timestamp: '2026-12-30T10:00:00Z' },
      { activity_type: 'push', ref: 'refs/tags/x', timestamp: '2026-12-30T10:00:00Z' },
      { activity_type: 'push', ref: 'refs/heads/y', timestamp: 'hier' },
    ]));
    expect(lu).toEqual([{ branche: 'claude/equipe-21-a', at: Date.parse('2026-12-30T10:00:00Z') }]);
    await expect(readPushes(faux({ message: 'non' }))).rejects.toThrow();
  });
  it('« ARRÊT » : en tête de ligne seulement', async () => {
    expect(await readStop('a'.repeat(40), faux('# Règles\n\n**ARRÊT : plus rien de neuf** (30/12)'))).toBe(true);
    expect(saysStop('- L’abonnement : la ligne « **ARRÊT : plus rien de neuf** » écrite ici l’arrête aussi.')).toBe(false);
  });
  it('la carte graphique : au repos deux fois de suite, sinon non ; muette, on ne sait pas', async () => {
    const suite = (...lues: (string | null)[]) => cartesAuRepos(async () => lues.shift() ?? null, 0);
    expect(await Promise.all([suite('0\n3', '1\n0'), suite('0\n60'), suite('0', '45'), suite(null), suite('[N/A]')])).toEqual([true, false, false, null, null]);
  });
});
