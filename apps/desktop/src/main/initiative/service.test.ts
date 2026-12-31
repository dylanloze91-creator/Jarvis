import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseSettings, reportNews, type ChatDevice, type DayFacts, type NtfyMessage, type PhoneNotification, type PrintEvent, type Settings } from '@jarvis/core';
import { InitiativeService, type FinishedTurn, type NewsLine } from './service.js';

/**
 * Lot 6 — la seule porte de sortie de ce que Jarvis dit de lui-même. Fausse horloge, fausses sorties,
 * vrai fichier d'état dans un dossier temporaire. Aucune notification ne part. Noms inventés.
 */
const root = mkdtempSync(join(tmpdir(), 'jarvis-initiative-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const MINUTE = 60_000;
const at = (hour: number, minute = 0, day = 23): number => new Date(2026, 11, day, hour, minute).getTime();
const printed = (filename = 'boite.gcode', kind: PrintEvent['kind'] = 'finie'): PrintEvent => ({ kind, filename, seconds: 3600 }) as PrintEvent;
const PC: ChatDevice | undefined = undefined;
const SPEAKER = { kind: 'enceinte', name: 'Salon' } as ChatDevice;
const PHONE = { kind: 'telephone' } as ChatDevice;
const said = (text: string, more: Partial<FinishedTurn> = {}): FinishedTurn => ({ text, reply: 'Il est midi.', team: null, acted: false, speaker: false, asks: false, ...more });

let files = 0;
function setup(options: { settings?: Record<string, unknown>; file?: string; now?: number } = {}) {
  const world = {
    now: options.now ?? at(14),
    busy: false,
    next: false,
    phonePrints: true,
    seen: false,
    speaker: true,
    push: true,
    ntfy: null as boolean | null,
    reachable: true,
    facts: { tasks: [], reminders: [], waiting: [] } as DayFacts,
    settings: parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, printer: { enabled: true, announce: true }, initiative: { enabled: true }, ...options.settings }) as Settings,
  };
  const spoken: string[] = [];
  const lines: NewsLine[] = [];
  const pushed: PhoneNotification[] = [];
  const ntfys: NtfyMessage[] = [];
  let timer: { work: () => void; at: number } | null = null;
  const file = options.file ?? join(root, `etat-${(files += 1)}`, 'etat.json');
  const service = new InitiativeService({
    file: () => file,
    settings: () => world.settings,
    saveSettings: async (patch) => void (world.settings = { ...world.settings, ...patch }),
    facts: async () => world.facts,
    busy: () => world.busy,
    nextPrint: async () => world.next,
    phoneMayPrint: () => world.phonePrints,
    phoneOrigin: async () => 'https://pc.exemple.ts.net',
    window: (line) => void lines.push(line),
    windowSeen: () => world.seen,
    speaker: async (text) => (world.speaker ? (spoken.push(text), true) : false),
    push: async (notification) => (world.push ? (pushed.push(notification), true) : false),
    ntfy: async (message) => {
      if (world.ntfy === null) return null;
      ntfys.push(message);
      return world.ntfy;
    },
    phoneReachable: async () => world.reachable,
    now: () => world.now,
    setTimer: (work, ms) => (timer = { work, at: world.now + ms }),
    clearTimer: () => void (timer = null),
  });
  /** Avance l'horloge et joue chaque minuterie à son heure. */
  const until = async (when: number): Promise<void> => {
    for (let turns = 0; ; turns += 1) {
      if (turns > 20_000) throw new Error('la minuterie ne s’arrête pas');
      await service.idle();
      await new Promise((resolve) => setImmediate(resolve));
      await service.idle();
      if (!timer || timer.at > when) break;
      const { work, at: due } = timer as { work: () => void; at: number };
      timer = null;
      world.now = Math.max(world.now, due);
      work();
      // Le tour lit et écrit le vrai fichier : lui laisser le temps de finir.
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    world.now = when;
  };
  return { world, service, spoken, lines, pushed, ntfys, file, until, armed: () => timer !== null, start: () => service.start() };
}

describe('la bourse', () => {
  const point = () => reportNews('2026-12-27', 'Ton point de la semaine est prêt : Exemplia.', 'Le point entier : Exemplia, 110 €', at(14));

  it('la voix dit une phrase, la fenêtre écrit le point entier', async () => {
    const jarvis = setup();
    await jarvis.start();
    await jarvis.service.told(point());
    await jarvis.until(at(15));
    expect(jarvis.spoken).toEqual(['Ton point de la semaine est prêt : Exemplia.']);
    expect(jarvis.lines).toMatchObject([{ title: 'Bourse', text: 'Le point entier : Exemplia, 110 €', aloud: 'Ton point de la semaine est prêt : Exemplia.' }]);
  });

  it('dehors, ntfy ne reçoit aucun nom ; « arrête de m’annoncer la bourse » coupe tout', async () => {
    const jarvis = setup();
    Object.assign(jarvis.world, { ntfy: true, push: false });
    await jarvis.start();
    await jarvis.service.setMode(true);
    jarvis.ntfys.length = 0;
    await jarvis.service.told(point());
    await jarvis.until(at(15));
    expect(jarvis.ntfys).toHaveLength(1);
    expect(JSON.stringify(jarvis.ntfys)).not.toContain('Exemplia');
    expect(await jarvis.service.answer('arrête de m’annoncer la bourse', undefined)).toContain('je n’annonce plus');
    expect(jarvis.world.settings.bourse).toEqual({ report: false, alerts: false });
    expect(await jarvis.service.answer('annonce-moi le point bourse', undefined)).toContain('je t’annoncerai le point bourse');
    expect(jarvis.world.settings.bourse).toEqual({ report: true, alerts: false });
    expect(await jarvis.service.answer('arrête de m’annoncer les alertes bourse', undefined)).toContain('déjà coupé');
    await jarvis.service.answer('arrête de m’annoncer la bourse', undefined);
    await jarvis.service.told({ ...point(), id: 'autre' });
    await jarvis.until(at(17));
    expect(jarvis.ntfys).toHaveLength(1);
  });
});

describe('dire une nouvelle', () => {
  it('à la maison : l’enceinte la dit, la fenêtre l’écrit sans la redire, une seule fois', async () => {
    const jarvis = setup();
    await jarvis.start();
    await jarvis.service.print(printed());
    await jarvis.service.print(printed());
    await jarvis.until(at(15));
    expect(jarvis.spoken).toHaveLength(1);
    expect(jarvis.spoken[0]).toContain('boite');
    expect(jarvis.lines).toMatchObject([{ mute: true, asks: false }]);
    expect(jarvis.pushed).toEqual([]);
  });

  it('aucune enceinte ne répond : la fenêtre parle', async () => {
    const jarvis = setup();
    jarvis.world.speaker = false;
    await jarvis.start();
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 1));
    expect(jarvis.lines).toMatchObject([{ mute: false }]);
  });

  it('la nuit : rien, puis tout en une seule fois le matin', async () => {
    const jarvis = setup({ now: at(23) });
    await jarvis.start();
    await jarvis.service.print(printed('a.gcode'));
    await jarvis.until(at(23, 30));
    await jarvis.service.print(printed('b.gcode'));
    await jarvis.until(at(7, 59, 24));
    expect(jarvis.spoken).toEqual([]);
    await jarvis.until(at(8, 1, 24));
    expect(jarvis.spoken).toHaveLength(1);
    expect(jarvis.spoken[0]).toMatch(/a.*b/s);
  });

  it('pendant une discussion : elle attend la fin', async () => {
    const jarvis = setup();
    jarvis.world.busy = true;
    await jarvis.start();
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 2));
    expect(jarvis.spoken).toEqual([]);
    jarvis.world.busy = false;
    await jarvis.until(at(14, 3));
    expect(jarvis.spoken).toHaveLength(1);
  });

  it('après un redémarrage, ou avec deux Jarvis sur le même fichier : jamais deux fois', async () => {
    const first = setup();
    await first.start();
    await first.service.print(printed());
    await first.until(at(14, 1));
    const second = setup({ file: first.file, now: at(14, 2) });
    await second.start();
    await second.service.print(printed());
    await second.until(at(15));
    expect(first.spoken).toHaveLength(1);
    expect(second.spoken).toEqual([]);
  });

  it('sans chef d’orchestre, ou annonces coupées : rien, et rien sur le disque', async () => {
    for (const settings of [{ orchestra: undefined }, { printer: { enabled: true } }]) {
      const jarvis = setup({ settings });
      await jarvis.service.print(printed());
      await jarvis.until(at(15));
      expect(jarvis.lines).toEqual([]);
      expect(() => readFileSync(jarvis.file)).toThrow();
    }
  });
});

describe('dehors', () => {
  const outside = async (options: Parameters<typeof setup>[0] = {}) => {
    const jarvis = setup(options);
    await jarvis.start();
    await jarvis.service.setMode(true, PC);
    // La notification d'essai du départ a son essai à elle : ici on compte les nouvelles.
    jarvis.pushed.length = 0;
    return jarvis;
  };

  it('une notification et rien sur les enceintes ; sans la page, ntfy passe seul, sans nom de fichier', async () => {
    const page = await outside();
    await page.service.print(printed());
    await page.until(at(14, 1));
    expect([page.spoken.length, page.pushed.length]).toEqual([0, 1]);
    const ntfy = await outside();
    Object.assign(ntfy.world, { ntfy: true, push: false });
    await ntfy.service.print(printed());
    await ntfy.until(at(14, 1));
    // La page est essayée d'abord ; aucun téléphone ne la reçoit.
    expect([ntfy.spoken.length, ntfy.ntfys.length]).toEqual([0, 1]);
    expect(JSON.stringify(ntfy.ntfys)).not.toContain('boite');
  });

  it('ntfy répond « reçu » sans personne abonné : la page du téléphone passe d’abord', async () => {
    const jarvis = setup();
    jarvis.world.ntfy = true;
    await jarvis.start();
    await jarvis.service.setMode(true, PC);
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 1));
    expect(jarvis.pushed.map((one) => one.tag)).toEqual(['mode-dehors', expect.stringContaining('nouvelle-')]);
    expect(jarvis.ntfys).toEqual([]);
  });

  it('la question « je la lance ? » au loin : posée sur la page du téléphone, sans jeton ntfy', async () => {
    const jarvis = setup();
    Object.assign(jarvis.world, { next: true, ntfy: true });
    await jarvis.start();
    await jarvis.service.setMode(true, PC);
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 1));
    expect(jarvis.pushed.at(-1)!.body).toContain('je la lance ?');
    expect(jarvis.ntfys).toEqual([]);
    expect(jarvis.service.reply('oui', PHONE)).toHaveProperty('request');
  });

  it('en passant dehors, une notification d’essai part et la réponse dit par où', async () => {
    const page = setup();
    await page.start();
    const byPage = await page.service.setMode(true, PC);
    expect(page.pushed.map((one) => one.body)).toEqual(['Mode dehors : je te préviens ici.']);
    expect(byPage).toContain('sur ton téléphone');
    await page.service.setMode(true, PC);
    expect(page.pushed).toHaveLength(1);

    const ntfy = setup();
    Object.assign(ntfy.world, { push: false, ntfy: true });
    await ntfy.start();
    const byNtfy = await ntfy.service.setMode(true, PC);
    expect(ntfy.ntfys).toEqual([{ title: 'Jarvis', text: 'Mode dehors : je te préviens ici.' }]);
    expect(byNtfy).toContain('abonne-toi à ton sujet');

    const down = setup();
    down.world.push = false;
    await down.start();
    expect(await down.service.setMode(true, PC)).toContain('n’est pas partie');

    const nobody = setup();
    Object.assign(nobody.world, { push: false, reachable: false });
    await nobody.start();
    expect(await nobody.service.setMode(true, PC)).toContain('« Activer les notifications »');
  });

  it('ntfy en panne : la page du téléphone prend le relais ; rien ne part : nouvel essai, pas de perte', async () => {
    const jarvis = await outside();
    jarvis.world.ntfy = false;
    jarvis.world.push = false;
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 5));
    expect(jarvis.lines).toEqual([]);
    jarvis.world.push = true;
    await jarvis.until(at(14, 15));
    expect(jarvis.pushed).toHaveLength(1);
  });

  it('aucun téléphone : la nouvelle attend son retour, puis est dite même si le point du jour est déjà fait', async () => {
    const jarvis = await outside();
    await jarvis.service.after(said('bonjour', { device: PHONE }));
    jarvis.world.reachable = false;
    await jarvis.service.print(printed());
    await jarvis.until(at(15));
    expect([jarvis.spoken.length, jarvis.pushed.length, jarvis.armed()]).toEqual([0, 0, false]);
    // Il reparle au PC : le mode change, et l'horloge repart.
    expect(await jarvis.service.after(said('quelle heure est-il'))).toBe('Te revoilà : je repasse en mode maison.');
    await jarvis.until(at(15, 1));
    expect(jarvis.spoken).toHaveLength(1);
  });

  it('« je suis rentré » dit ce qui attendait, et ne le redit pas', async () => {
    const jarvis = await outside();
    jarvis.world.reachable = false;
    await jarvis.service.print(printed());
    await jarvis.until(at(15));
    const back = await jarvis.service.answer('je suis rentré', PC);
    expect(back).toContain('mode maison');
    expect(back).toContain('boite');
    await jarvis.until(at(17));
    expect(jarvis.spoken).toEqual([]);
  });

  it('une phrase juste après « je sors », ou venue du téléphone, ne le fait pas rentrer', async () => {
    const jarvis = await outside();
    jarvis.world.now += 5 * MINUTE;
    await jarvis.service.after(said('éteins la lumière'));
    expect(jarvis.service.away()).toBe(true);
    jarvis.world.now += 60 * MINUTE;
    await jarvis.service.after(said('quelle heure est-il', { device: PHONE }));
    expect(jarvis.service.away()).toBe(true);
    await jarvis.service.after(said('quelle heure est-il', { device: SPEAKER, speaker: true }));
    expect(jarvis.service.away()).toBe(false);
  });
});

describe('la question de la pièce suivante', () => {
  const asked = async (away = false) => {
    const jarvis = setup();
    jarvis.world.next = true;
    Object.assign(jarvis.world, away ? { ntfy: true, push: false } : { ntfy: null });
    await jarvis.start();
    if (away) await jarvis.service.setMode(true, PC);
    jarvis.ntfys.length = 0;
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 1));
    return jarvis;
  };

  it('elle parle du plateau, et « oui » vaut la demande à l’atelier, qui montrera sa carte', async () => {
    const jarvis = await asked();
    expect(jarvis.lines[0]).toMatchObject({ asks: true });
    expect(jarvis.lines[0]!.text).toContain('le plateau est vide et je la lance ?');
    // L'enceinte ne pose pas de question : elle ne lance jamais d'impression.
    expect(jarvis.spoken[0]).not.toContain('?');
    expect(jarvis.service.reply('oui', PC)).toEqual({ request: 'Le plateau est vide, lance la suivante.' });
    expect(jarvis.service.reply('oui', PC)).toBeNull();
  });

  it('« non », une autre phrase, dix minutes ou une enceinte : rien n’est lancé', async () => {
    expect((await asked()).service.reply('non', PC)).toEqual({ text: 'D’accord, la file attend.' });
    const other = await asked();
    expect(other.service.reply('quelle heure est-il', PC)).toBeNull();
    expect(other.service.reply('oui', PC)).toBeNull();
    const late = await asked();
    late.world.now += 11 * MINUTE;
    expect(late.service.reply('oui', PC)).toBeNull();
    expect((await asked()).service.reply('oui', SPEAKER)).toBeNull();
  });

  it('un bouton de la question passe avant une autre question du téléphone ; trop tard, il ne vaut rien', async () => {
    const jarvis = await asked();
    expect(jarvis.service.reply('oui', PHONE, true)).toBeNull();
    expect(jarvis.service.claim('une-autre')).toBe(false);
    expect(jarvis.service.claim(jarvis.lines[0]!.id)).toBe(true);
    // Le « oui » du bouton n'est jamais parti : une minute après, un autre « oui » n'est pas le sien.
    jarvis.world.now += MINUTE;
    expect(jarvis.service.reply('oui', PHONE, true)).toBeNull();
    jarvis.service.claim();
    expect(jarvis.service.reply('oui', PHONE, true)).toHaveProperty('request');
    expect(jarvis.service.claim()).toBe(false);
  });

  it('dans la notification : un jeton, une réponse, et la page ne prend ce « oui » qu’une fois', async () => {
    const jarvis = await asked(true);
    const token = jarvis.ntfys[0]!.answer!.token;
    expect(jarvis.service.pending('x'.repeat(22))).toBeNull();
    expect(jarvis.service.pending(token)).toContain('je la lance ?');
    expect(jarvis.service.take()).toBe(false);
    expect(jarvis.service.answered(token, true)).toBe(true);
    expect(jarvis.service.answered(token, true)).toBe(false);
    expect([jarvis.service.take(), jarvis.service.take()]).toEqual([true, false]);
    // Le jeton n'est écrit nulle part.
    expect(readFileSync(jarvis.file, 'utf8')).not.toContain(token);
  });

  it('le téléphone ne peut pas lancer d’impression : aucune question', async () => {
    const jarvis = setup();
    Object.assign(jarvis.world, { next: true, ntfy: true, push: false, phonePrints: false });
    await jarvis.start();
    await jarvis.service.setMode(true, PC);
    jarvis.ntfys.length = 0;
    await jarvis.service.print(printed());
    await jarvis.until(at(14, 1));
    expect(jarvis.ntfys).toEqual([{ title: 'Jarvis', text: 'L’impression est finie.' }]);
  });
});

describe('un long travail', () => {
  const work = { conversationId: 'c1', model: 'Qwen 4', askedAt: at(13, 50), endedAt: at(14), failed: false };
  it('une nouvelle seulement s’il n’était plus devant', async () => {
    for (const [seen, gone, device, times] of [
      [true, false, PC, 0],
      [false, false, PC, 1],
      [false, false, PHONE, 0],
      [false, true, PHONE, 1],
      [true, false, SPEAKER, 1],
      [false, true, { kind: 'siri' } as ChatDevice, 0],
    ] as const) {
      const jarvis = setup();
      jarvis.world.seen = seen;
      await jarvis.start();
      await jarvis.service.workDone({ ...work, gone, ...(device ? { device } : {}) });
      await jarvis.until(at(14, 1));
      expect(jarvis.lines, JSON.stringify({ seen, gone, device })).toHaveLength(times);
    }
  });
});

it('un long travail attend toujours si l’utilisateur parle dans une autre discussion', async () => {
  for (const [conversationId, times] of [['autre', 1], ['c1', 0]] as const) {
    const jarvis = setup({ now: at(23) });
    await jarvis.start();
    await jarvis.service.workDone({ conversationId: 'c1', model: 'Qwen 4', askedAt: at(22, 50), endedAt: at(23), failed: false, gone: false, device: SPEAKER });
    await jarvis.service.after(said('quelle heure est-il', { conversationId, asks: true }));
    await jarvis.until(at(8, 1, 24));
    expect(jarvis.lines, conversationId).toHaveLength(times);
  }
});

it('deux premiers messages finis en même temps : le point se fait une fois', async () => {
  const jarvis = setup({ now: at(9) });
  jarvis.world.facts = { tasks: [{ id: 't1', text: 'acheter du ruban', createdAt: at(8) }], reminders: [], waiting: [] };
  const both = await Promise.all([jarvis.service.after(said('bonjour')), jarvis.service.after(said('bonjour', { device: SPEAKER, speaker: true }))]);
  expect(both.filter(Boolean)).toHaveLength(1);
});

describe('ce qui se règle en parlant, et le point du jour', () => {
  it('« arrête de m’annoncer les impressions » change le réglage et le dit', async () => {
    const jarvis = setup();
    expect(await jarvis.service.answer('arrête de m’annoncer les impressions', PC)).toContain('je n’annonce plus la fin des impressions');
    expect(jarvis.world.settings.printer?.announce).toBe(false);
    expect(await jarvis.service.answer('arrête avec ça', PC)).toBeNull();
    expect(await jarvis.service.answer('je sors les poubelles', PC)).toBeNull();
  });

  it('au premier message seulement ; pas après une question, pas la nuit à une enceinte', async () => {
    const jarvis = setup({ now: at(9) });
    jarvis.world.facts = { tasks: [{ id: 't1', text: 'acheter du ruban', createdAt: at(8) }], reminders: [], waiting: [] };
    expect(await jarvis.service.after(said('mets un minuteur', { asks: true }))).toBeNull();
    expect(await jarvis.service.after(said('quelle heure est-il'))).toContain('acheter du ruban');
    expect(await jarvis.service.after(said('quelle heure est-il'))).toBeNull();
    const night = setup({ now: at(23) });
    night.world.facts = jarvis.world.facts;
    expect(await night.service.after(said('quelle heure est-il', { device: SPEAKER, speaker: true }))).toBeNull();
    expect(await night.service.after(said('quelle heure est-il'))).toContain('acheter du ruban');
  });
});
