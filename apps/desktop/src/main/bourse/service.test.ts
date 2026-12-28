import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { neutralSentence, parseSettings, type Followed, type News, type PriceHistory } from '@jarvis/core';
import { BourseService, dueSunday, type BourseDeps } from './service.js';

let dir = '';
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'jarvis-bourse-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

const VALUES: Record<string, Followed> = {
  exemplia: { symbol: 'EXA.PA', name: 'Exemplia', kind: 'action' },
  airbus: { symbol: 'AIR.PA', name: 'Airbus', kind: 'action' },
  bitcoin: { symbol: 'BTC-EUR', name: 'Bitcoin', kind: 'crypto' },
};

/** Fausse source : aucun appel réseau. */
function build(extra: Partial<BourseDeps> = {}, percent = 2) {
  const news: News[] = [];
  const log: string[] = [];
  let now = new Date(2026, 11, 27, 19, 5).getTime();
  const day = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
  const deps: BourseDeps = {
    file: () => join(dir, 'bourse', 'suivi.json'),
    settings: () => parseSettings({}),
    on: () => true,
    tells: () => true,
    news: async (one) => void news.push(one),
    articles: async () => [],
    find: async (name) => {
      const value = VALUES[name.toLowerCase()];
      if (value) return { kind: 'trouve', value, exact: true };
      if (name.toLowerCase() === 'double') return { kind: 'choix', values: [{ symbol: 'D1', name: 'Double Nord', kind: 'action' }, { symbol: 'D2', name: 'Double Sud', kind: 'action' }] };
      return { kind: 'rien' };
    },
    read: async (value): Promise<PriceHistory> => ({ symbol: value.symbol, price: 110, currency: 'EUR', asOf: new Date(now - 60_000).toISOString(), day: day(now), dayPercent: percent, closes: [{ day: day(now - 8 * 86_400_000), close: 100 }] }),
    now: () => now,
    log: (line) => log.push(line),
    ...extra,
  };
  return { service: new BourseService(deps), deps, news, log, at: (date: Date) => (now = date.getTime()) };
}

describe('la liste', () => {
  it('suivre, redire, lister, oublier ; gardée sur le disque', async () => {
    const { service, deps } = build();
    expect(await service.answer('Qu’est-ce que je suis ?')).toContain('Tu ne suis aucune valeur');
    expect(await service.answer('Suis l’action Exemplia')).toBe('C’est fait, je suis Exemplia (EXA.PA).');
    expect(await service.answer('Suis l’action Exemplia')).toBe('Tu suis déjà Exemplia.');
    expect(await service.answer('suis le bitcoin')).toContain('en euros');
    expect(await new BourseService(deps).answer('Qu’est-ce que je suis ?')).toBe('Tu suis Exemplia et Bitcoin.');
    expect(await service.answer('ne suis plus exemplia')).toBe('C’est fait, je ne suis plus Exemplia.');
    expect(await service.answer('arrête de suivre le bitcoin')).toBe('C’est fait, je ne suis plus Bitcoin.');
    expect(JSON.parse(await readFile(deps.file(), 'utf8'))).toMatchObject({ values: [] });
  });

  it('deux d’un coup', async () => {
    const { service } = build();
    expect(await service.answer('suis l’action Exemplia et le bitcoin')).toMatch(/Exemplia.*Bitcoin/);
    expect(await service.answer('mes valeurs, c’est quoi ?')).toBeNull();
    expect(await service.answer('Quelles valeurs je suis ?')).toBe('Tu suis Exemplia et Bitcoin.');
  });

  it('un nom pour deux valeurs : Jarvis demande', async () => {
    const { service } = build();
    expect(await service.answer('suis l’action Double')).toBe('Laquelle : Double Nord (D1) ou Double Sud (D2) ?');
    expect(await service.answer('la deuxième', 'telephone')).toBeNull();
    expect(await service.answer('la deuxième')).toContain('Double Sud');
    await service.answer('suis l’action Double');
    expect(await service.answer('quelle heure est-il ?')).toBeNull();
    expect(await service.answer('la première')).toBeNull();
  });

  it('sans indice de bourse, un nom inconnu ne part jamais chez la source', async () => {
    const asked: string[] = [];
    const { service } = build({ find: async (name) => (asked.push(name), { kind: 'rien' }) });
    for (const said of ['suis Marie', 'surveille Steam', 'suis dehors', 'suis parti', 'surveille l’impression', 'surveille Spotify', 'suis-je à la maison ?']) expect(await service.answer(said), said).toBeNull();
    expect(asked).toEqual([]);
  });

  it('une des valeurs n’est pas trouvée : les autres sont suivies, et c’est dit', async () => {
    const { service } = build();
    const said = await service.answer('Suis Airbus, Zzz et le bitcoin');
    expect(said).toContain('je suis Airbus');
    expect(said).toContain('Je n’ai pas traité « Zzz »');
    expect(await service.answer('Quelles valeurs je suis ?')).toBe('Tu suis Airbus et Bitcoin.');
    expect(await service.answer('ne suis plus Airbus et le bitcoin')).toMatch(/plus Airbus.*plus Bitcoin/);
  });

  it('deux noms hors de la liste connue, quand la phrase parle de bourse', async () => {
    const { service } = build({ find: async (name) => (/ et /.test(name) ? { kind: 'rien' } : { kind: 'trouve', exact: true, value: { symbol: `${name}.PA`, name, kind: 'action' } }) });
    await service.answer('Ajoute Kalray et Nanobiotix à mes actions');
    expect(await service.answer('Quelles valeurs je suis ?')).toBe('Tu suis Kalray et Nanobiotix.');
  });

  it('une autre demande jointe, ou un prénom : dit, et jamais envoyé à la source', async () => {
    const asked: string[] = [];
    const { service } = build({ find: async (name) => (asked.push(name), { kind: 'trouve', exact: true, value: VALUES.airbus! }) });
    expect(await service.answer('suis Airbus et dis-moi l’heure')).toMatch(/je suis Airbus.*redis-le à part/);
    await service.answer('suis Airbus et Marie');
    expect(asked).toEqual(['Airbus', 'Airbus']);
  });

  it('« Laquelle ? » accepte le symbole ou le mot qui les distingue', async () => {
    const two: Followed[] = [{ symbol: 'DSY.PA', name: 'Dassault Systèmes', kind: 'action' }, { symbol: 'AM.PA', name: 'Dassault Aviation', kind: 'action' }];
    for (const said of ['AM.PA', 'Aviation', 'la deuxième']) {
      const { service } = build({ find: async () => ({ kind: 'choix', values: two }) });
      await service.answer('suis Dassault', said);
      expect(await service.answer(said, said), said).toContain('je suis Dassault Aviation');
      await service.answer('ne suis plus Dassault Aviation');
    }
  });

  it('un mot du nom ne retire rien', async () => {
    const { service } = build({ find: async () => ({ kind: 'trouve', exact: true, value: { symbol: 'AF.PA', name: 'Air France-KLM', kind: 'action' } }) });
    await service.answer('suis Air France');
    expect(await service.answer('arrête de suivre France')).toContain('mais Air France-KLM');
    expect(await service.answer('arrête de suivre Air France')).toContain('je ne suis plus Air France-KLM');
  });

  it('« prendre les devants » coupé : la première fois, Jarvis dit ce qui ne viendra pas', async () => {
    const { service } = build({ tells: () => false });
    expect(await service.answer('suis le bitcoin')).toContain('Prendre les devants');
    expect(await service.answer('suis Airbus')).not.toContain('Prendre les devants');
  });

  it('le premier contrôle suit le démarrage ; deux à la fois ne font qu’un point', async () => {
    const { service, news } = build({ firstMs: 5, checkMs: 60_000 });
    await service.answer('Suis Airbus');
    await Promise.all([service.check(), service.check()]);
    service.start();
    await new Promise((resolve) => setTimeout(resolve, 60));
    service.stop();
    expect(news).toHaveLength(1);
  });

  it('inconnue : dit si la phrase parle de bourse, sinon la phrase suit son chemin', async () => {
    const { service } = build();
    expect(await service.answer('suis Marie')).toBeNull();
    expect(await service.answer('suis l’action Zzz')).toContain('Je n’ai pas trouvé « Zzz »');
    expect(await service.answer('ne suis plus Marie')).toBeNull();
    expect(await service.answer('Je suis fatigué')).toBeNull();
  });

  it('sans chef d’orchestre, rien ; source en panne, dit ; disque qui refuse, jamais « c’est fait »', async () => {
    expect(await build({ on: () => false }).service.answer('Suis l’action Exemplia')).toBeNull();
    const down = build({ read: async () => Promise.reject(new Error('panne')) }).service;
    await down.answer('Suis l’action Exemplia');
    expect(await down.answer('point bourse')).toContain('Je n’arrive pas à lire les cours');
    await writeFile(join(dir, 'fichier'), '');
    expect(await build({ file: () => join(dir, 'fichier', 'suivi.json') }).service.answer('Suis l’action Exemplia').catch(() => 'erreur')).not.toContain('C’est fait');
  });
});

describe('le dimanche et les alertes', () => {
  it('une seule fois, même après un redémarrage ; en retard jusqu’au lendemain', async () => {
    const { service, deps, news, at } = build();
    await service.answer('Suis l’action Exemplia');
    at(new Date(2026, 11, 27, 18, 0));
    await service.check();
    expect(news).toEqual([]);
    at(new Date(2026, 11, 28, 9, 0));
    await service.check();
    await service.check();
    await new BourseService(deps).check();
    expect(news.map((one) => one.id)).toEqual(['point-bourse:2026-12-27']);
    expect(news[0]!.what).toMatchObject({ about: 'point-bourse', headline: expect.stringContaining('Exemplia, en hausse de 10,0 %') });
    expect([dueSunday(new Date(2026, 11, 29, 9), 19), dueSunday(new Date(2026, 11, 26, 20), 19)]).toEqual([null, null]);
  });

  it('source en panne le dimanche : rien n’est noté comme donné', async () => {
    let down = true;
    const good = build().deps.read!;
    const { service, news } = build({ read: (value) => (down ? Promise.reject(new Error('panne')) : good(value)) });
    await service.answer('Suis l’action Exemplia');
    await service.check();
    expect(news).toEqual([]);
    down = false;
    await service.check();
    expect(news).toHaveLength(1);
  });

  it('une valeur qui bouge : une alerte, jamais la nuit, jamais coupée, sans nom dehors ni au journal', async () => {
    const { service, news, log, at } = build({ settings: () => parseSettings({ bourse: { report: false } }) }, 6);
    await service.answer('Suis l’action Exemplia');
    await service.answer('Suis le bitcoin');
    at(new Date(2026, 11, 23, 23, 30));
    await service.check();
    expect(news).toEqual([]);
    at(new Date(2026, 11, 23, 15, 0));
    await service.check();
    expect(news.map((one) => one.sort)).toEqual(['bourse']);
    expect(news[0]!.what).toMatchObject({ about: 'alerte', name: 'Exemplia', percent: 6 });
    expect(neutralSentence(news[0]!)).not.toContain('Exemplia');
    expect(log.join()).not.toContain('Exemplia');
    const off = build({ settings: () => parseSettings({ bourse: { report: false, alerts: false } }) }, 40);
    await off.service.check();
    expect(off.news).toEqual([]);
    const quiet = build({ tells: () => false }, 40);
    await quiet.service.check();
    expect(quiet.news).toEqual([]);
  });
});
