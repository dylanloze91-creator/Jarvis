import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseSettings, readTeamCard, readTeamReport, type ChatRequest, type LLMProvider, type NtfyMessage, type Settings, type TeamState } from '@jarvis/core';
import { sendNtfy } from '../initiative/ntfy.js';
import { InitiativeService } from '../initiative/service.js';
import { readTeam } from './lire.js';
import { TopoFolder } from './relecture.js';
import { TopoService, type TopoDeps } from './service.js';

/** Carte 11c — fausse horloge, faux dépôt, faux ntfy, faux modèle ; vrais fichiers dans un dossier temporaire. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-topo-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

const MINUTE = 60_000;
const at = (hour: number, minute = 0, day = 29): number => new Date(2026, 11, day, hour, minute).getTime();
const REPORT = '## Senior\n- **En cours** : le minuteur en grand.\n- **À demander à Dylan** : une photo d’essai avec la webcam ?\n\n## Testeur\n- **Raté** : la recherche.\n- **Bon** : la voix.\n\n## Vérificateur\n_Pas encore rempli._';
const CARDS: Record<string, string> = {
  '01-rappels.md': '---\nstatut: validee\npour: senior\n---\n# 01 — Les rappels en premier',
  '02-minuteur.md': '---\nstatut: en-cours\npour: senior\n---\n# 02 — Le minuteur en grand',
};
/** 1 : senior, le minuteur ; 2 et 3 : testeur, la recherche puis la voix. */
const GOOD = 'FINI: 01\nCOINCE: 2\nSUITE: 1\nSENIOR: 1\nTESTEUR: 3';
const LATER = GOOD.replace(/FINI.*\n/, '');

let worlds = 0;
function setup(options: { now?: number; initiative?: Record<string, unknown>; folder?: string; plus?: TopoDeps['plus'] } = {}) {
  const base = options.folder ?? join(root, `monde-${(worlds += 1)}`);
  const world = {
    now: options.now ?? at(9, 30),
    busy: false,
    online: true,
    ntfyDown: false,
    model: 'qwen4:essai' as string | null,
    replies: [] as string[],
    /** Ce que répond le testeur au texte déposé ; `null` : il n'est pas là. */
    tester: ((): { confirme: boolean; erreurs?: string[] } | null => ({ confirme: true })) as (text: string) => { confirme: boolean; erreurs?: string[] } | null,
    report: REPORT,
    reportAt: at(9, 0),
    cards: { ...CARDS },
    settings: parseSettings({ provider: 'ollama', orchestra: { enabled: true, brain: 'qwen2.5:7b' }, initiative: { topo: true, ntfyAddress: 'https://ntfy.exemple.fr/essai', ...options.initiative } }) as Settings,
  };
  const asked: ChatRequest[] = [];
  const sent: Array<{ at: number; title: string; message: string; actions?: Array<{ url: string }> }> = [];
  let during: (() => void) | null = null;
  const provider: LLMProvider = {
    id: 'faux',
    label: 'faux',
    model: 'faux',
    requiresApiKey: false,
    async *streamChat(request) {
      asked.push(request);
      during?.();
      if (request.signal?.aborted) throw new Error('coupé');
      yield { type: 'text', delta: world.replies.shift() ?? (/FINI, au choix\n01/.test(String(request.messages[0]!.content)) ? GOOD : LATER) };
      yield { type: 'done', finishReason: 'stop' };
    },
  };
  const ntfyServer = (async (_url: string, init: RequestInit) => {
    if (world.ntfyDown) throw new Error('panne');
    sent.push({ at: world.now, ...(JSON.parse(String(init.body)) as { title: string; message: string }) });
    return new Response('{}');
  }) as unknown as typeof fetch;
  const initiative = new InitiativeService({
    file: () => join(base, 'etat.json'),
    settings: () => world.settings,
    phoneOrigin: async () => 'https://pc.exemple.ts.net',
    ntfy: async (message: NtfyMessage) => (await sendNtfy(world.settings.initiative?.ntfyAddress ?? '', message, ntfyServer)).ok,
  } as unknown as ConstructorParameters<typeof InitiativeService>[0]);
  const folder = new TopoFolder(() => join(base, 'topo'));
  const make = (): TopoService =>
    new TopoService({
      file: () => join(base, 'topo.json'),
      settings: () => world.settings,
      read: async (): Promise<TeamState> => {
        if (!world.online) throw new Error('hors ligne');
        return { commit: 'b'.repeat(40), reportAt: world.reportAt, report: readTeamReport(world.report), cards: Object.entries(world.cards).map(([name, text]) => readTeamCard(name, text)!) };
      },
      model: async () => (world.model ? { name: world.model, provider } : null),
      busy: () => world.busy,
      folder,
      send: (title, text) => initiative.teamBrief(title, text),
      ...(options.plus ? { plus: options.plus } : {}),
      now: () => world.now,
      log: (line) => void logs.push(line),
    });
  const logs: string[] = [];
  let service = make();
  const deposits = (): string[] => {
    try {
      return readdirSync(join(base, 'topo')).filter((name) => name.startsWith('topo-'));
    } catch {
      return [];
    }
  };
  /** Avance minute par minute ; le testeur répond trois minutes après chaque dépôt. */
  const until = async (when: number): Promise<void> => {
    while (world.now < when) {
      await service.tick();
      world.now += MINUTE;
      for (const name of deposits()) {
        const answer = join(base, 'topo', name.replace('topo-', 'reponse-'));
        const paper = JSON.parse(readFileSync(join(base, 'topo', name), 'utf8')) as { empreinte: string; texte: string };
        const said = world.tester(paper.texte);
        if (said && !readdirSync(join(base, 'topo')).includes(name.replace('topo-', 'reponse-'))) writeFileSync(answer, JSON.stringify({ empreinte: paper.empreinte, erreurs: [], ...said }));
      }
    }
    await service.tick();
  };
  return { base, logs, world, asked, sent, until, deposits, restart: () => void (service = make()), sleepUntil: (when: number) => void (world.now = when), during: (work: (() => void) | null) => void (during = work), service: () => service, state: () => JSON.parse(readFileSync(join(base, 'topo.json'), 'utf8')) as { streak: number; slot: string } };
}

describe('le chef d’atelier dans le topo (carte 11d)', () => {
  const chef = () => {
    const vu = { regards: 0, dits: 0, texte: 'Bloqué : Le senior est arrêté.' };
    const ligne = async () => ((vu.regards += 1), { texte: vu.texte, dit: async () => void (vu.dits += 1) });
    // Une seconde qui casse et une troisième vide ne changent rien.
    return { vu, plus: [ligne, async () => { throw new Error('panne'); }, async () => ({ texte: '', dit: async () => undefined })] };
  };
  it('sa ligne part dans le texte relu, une seule fois regardée, et n’est notée qu’après l’envoi', async () => {
    const { vu, plus } = chef();
    const h = setup({ plus });
    await h.until(at(9, 58));
    expect(JSON.parse(readFileSync(join(h.base, 'topo', h.deposits()[0]!), 'utf8')).texte).toMatch(/^À toi : .*\nBloqué : Le senior est arrêté\.\n/);
    expect(vu).toMatchObject({ regards: 1, dits: 0 });
    await h.until(at(10, 5));
    expect(h.sent[0]!.message).toContain('\nBloqué : Le senior est arrêté.\n');
    expect(vu).toMatchObject({ regards: 1, dits: 1 });
  });
  it('version courte, et « rien de neuf » : la ligne y est aussi ; ntfy en panne : pas notée', async () => {
    const { vu, plus } = chef();
    const h = setup({ plus });
    h.world.model = null;
    await h.until(at(10, 5));
    expect(h.sent[0]!.message).toMatch(/Version courte[\s\S]*\nBloqué : /);
    h.world.model = 'qwen4:essai';
    await h.until(at(13, 5));
    await h.until(at(16, 5));
    expect(h.sent.at(-1)!.message).toMatch(/Rien de neuf dans l’équipe[^\n]*\nBloqué : Le senior est arrêté\.$/);
    h.world.ntfyDown = true;
    const avant = vu.dits;
    await h.until(at(19, 30));
    expect(vu.dits).toBe(avant);
  });
});

describe('le topo de l’équipe (carte 11c)', () => {
  it('coupé par défaut : rien n’est lu, ni écrit, ni envoyé', async () => {
    const h = setup({ initiative: { topo: undefined } });
    await h.until(at(10, 30));
    expect([h.asked.length, h.sent.length, h.deposits().length]).toEqual([0, 0, 0]);
    expect(parseSettings({}).initiative).toBeUndefined();
  });

  it('écrit à 9 h 40, confirmé, parti à 10 h pile, même la nuit et « devants » coupés', async () => {
    const h = setup({ initiative: { nightStart: 0, nightEnd: 23 } });
    await h.until(at(9, 59));
    expect(h.sent).toEqual([]);
    expect(h.deposits()).toHaveLength(1);
    await h.until(at(12));
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.at).toBe(at(10));
    expect(h.sent[0]!.title).toBe('Topo de 10 h (rapport de 9 h)');
    expect(h.sent[0]!.message).toMatch(/^À toi : Une photo/);
    expect(h.sent[0]!.message).toContain('Senior, 50 % (1 tâche rendue sur 2)');
    expect(h.sent[0]!.message.length).toBeGreaterThan(300);
    // Un bouton pour ouvrir, aucun pour répondre.
    expect(h.sent[0]!.actions).toEqual([{ action: 'view', label: 'Ouvrir Jarvis', url: 'https://pc.exemple.ts.net' }]);
  });

  it('les cinq horaires, un envoi chacun ; rien de neuf tient en une phrase, sans modèle', async () => {
    const h = setup({ now: at(6) });
    await h.until(at(23));
    expect(h.sent.map((one) => new Date(one.at).getHours())).toEqual([7, 10, 13, 16, 19]);
    expect(h.asked).toHaveLength(1);
    expect(h.sent[1]!.message).toBe('Rien de neuf dans l’équipe depuis le topo de 7 h ; une question t’attend toujours.');
    // À 13 h, le rapport de 9 h a plus de trois heures.
    expect(h.sent[2]!.message).toMatch(/^Attention, le rapport/);
  }, 20_000);

  it('infirmé : Qwen 4 corrige avec la raison, deux fois au plus, puis version courte', async () => {
    const h = setup();
    let seen = 0;
    h.world.tester = () => ((seen += 1) === 1 ? { confirme: false, erreurs: ['la recherche n’a pas raté deux fois'] } : { confirme: true });
    h.world.report = REPORT.replace('- **Bon**', '- **Raté** : le tri.\n- **Bon**');
    h.world.replies = [GOOD, GOOD.replace('COINCE: 2', 'COINCE: 3')];
    await h.until(at(10, 5));
    expect(h.asked[1]!.messages[0]!.content).toContain('la recherche n’a pas raté deux fois');
    expect(h.sent[0]!.message).toContain('Ce qui coince : Raté : le tri.');
    expect(h.state().streak).toBe(0);

    const never = setup();
    never.world.tester = () => ({ confirme: false, erreurs: ['faux'] });
    await never.until(at(10, 30));
    expect(never.asked).toHaveLength(3);
    expect(never.sent).toHaveLength(1);
    expect(never.sent[0]!.message).toMatch(/encore faux après deux corrections[\s\S]*Une photo d’essai/);
  });

  it('testeur absent : version courte vingt minutes après l’heure, sans le choix de Qwen 4', async () => {
    const h = setup();
    h.world.tester = () => null;
    await h.until(at(11));
    expect(h.sent.map((one) => one.at)).toEqual([at(10, 20)]);
    expect(h.sent[0]!.message).toMatch(/testeur n’a pas répondu/);
    expect(h.sent[0]!.message).not.toContain('Fini et vérifié');
  });

  it('une réponse pour un autre texte, ou « confirmé » avec une erreur, ne confirme rien', async () => {
    const dir = join(root, 'reponses');
    const folder = new TopoFolder(() => dir);
    const digest = await folder.deposit({ horaire: '2026-12-29T10', titre: 'T', texte: 'x', commit: 'c', correction: 0, envoye: false });
    const reply = (body: unknown): void => writeFileSync(join(dir, `reponse-${digest}.json`), `\uFEFF${JSON.stringify(body)}`);
    expect(await folder.answer(digest)).toBeNull();
    reply({ empreinte: '000000000000', confirme: true });
    expect(await folder.answer(digest)).toBeNull();
    reply({ empreinte: digest, confirme: true, erreurs: ['une question oubliée'] });
    expect((await folder.answer(digest))?.confirme).toBe(false);
    reply({ empreinte: digest, confirme: true });
    expect((await folder.answer(digest))?.confirme).toBe(true);
  });

  it.each([['une réponse sans aucun choix', 'Le minuteur est prêt !'], ['une tâche pas finie', GOOD.replace('FINI: 01', 'FINI: 02')]])('%s, deux fois : le code choisit, rien de Qwen 4 ne part, et ce n’est pas compté bon', async (_name, faux) => {
    const h = setup();
    h.world.replies = [faux, faux];
    await h.until(at(10, 5));
    expect(h.asked).toHaveLength(2);
    expect(h.sent[0]!.message).toContain('Fini et vérifié : « Les rappels en premier ».');
    expect(h.sent[0]!.message).toContain('Ce qui coince : Raté : la recherche.');
    expect(h.sent[0]!.message).not.toMatch(/prêt|Version courte/);
    expect(h.state().streak).toBe(0);
  });

  it('un jeu : le topo attend et part après ; trop tard, il ne part pas', async () => {
    const h = setup();
    h.world.busy = true;
    await h.until(at(11));
    expect([h.asked.length, h.sent.length]).toEqual([0, 0]);
    h.world.busy = false;
    await h.until(at(11, 10));
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]!.title).toContain('rapport de 9 h');

    const long = setup();
    long.world.busy = true;
    await long.until(at(12, 45));
    long.world.busy = false;
    await long.until(at(15));
    expect(long.sent.map((one) => one.title)).toEqual(['Topo de 13 h (rapport de 9 h)']);
  });

  it('un jeu s’ouvre pendant l’écriture : Qwen 4 s’arrête, et recommence après', async () => {
    const h = setup();
    h.during(() => {
      h.during(null);
      h.service().cancel();
    });
    await h.until(at(10, 1));
    expect(h.asked).toHaveLength(2);
    expect(h.sent).toHaveLength(1);
  });

  it('PC éteint ou en veille à l’heure dite : pas de topo, pas de paquet au réveil', async () => {
    const off = setup({ now: at(10, 5) });
    await off.until(at(12, 30));
    expect(off.sent).toEqual([]);
    const asleep = setup();
    await asleep.until(at(9, 50));
    asleep.sleepUntil(at(11));
    await asleep.until(at(13, 1));
    expect(asleep.sent.map((one) => one.title.slice(0, 12))).toEqual(['Topo de 13 h']);
  });

  it('endormi pendant que Qwen 4 écrit, réveillé après l’heure : rien ne part, et le journal le dit', async () => {
    const h = setup();
    h.during(() => {
      h.during(null);
      h.world.now = at(11, 30);
    });
    await h.until(at(12, 30));
    expect(h.sent).toEqual([]);
    expect(h.logs.join()).toMatch(/abandonné : le PC dormait/);
  });

  it('jamais reçu : les nouvelles restent à dire au topo suivant', async () => {
    const h = setup();
    h.world.ntfyDown = true;
    await h.until(at(12, 30));
    h.world.ntfyDown = false;
    h.world.replies = [GOOD];
    await h.until(at(13, 1));
    expect(h.sent.map((one) => one.message)).toEqual([expect.stringContaining('« Les rappels en premier »')]);
  });

  it('après une version courte, ce qui est fini est encore nommé', async () => {
    const h = setup();
    h.world.tester = () => null;
    await h.until(at(12, 30));
    h.world.tester = () => ({ confirme: true });
    h.world.replies = [GOOD];
    await h.until(at(13, 1));
    expect(h.sent[1]!.message).toContain('« Les rappels en premier »');
  });

  it('dossier de relecture inutilisable : version courte, et Qwen 4 n’écrit qu’une fois', async () => {
    const h = setup();
    mkdirSync(h.base, { recursive: true });
    writeFileSync(join(h.base, 'topo'), 'un fichier à la place du dossier');
    await h.until(at(10, 30));
    expect(h.asked).toHaveLength(1);
    expect(h.sent.map((one) => one.message)).toEqual([expect.stringMatching(/pas pu donner mon texte à relire/)]);
  });

  it('une mission commence pendant l’écriture : Qwen 4 rend la carte', async () => {
    const h = setup();
    h.during(() => {
      h.during(null);
      h.world.busy = true;
      void h.service().tick();
    });
    await h.until(at(9, 50));
    expect([h.asked.length, h.deposits().length]).toEqual([1, 0]);
    h.world.busy = false;
    await h.until(at(10, 1));
    expect(h.sent).toHaveLength(1);
  });

  it('redémarré juste après l’envoi : jamais deux fois ; ntfy en panne : trois essais, puis tant pis', async () => {
    const h = setup();
    await h.until(at(10));
    h.sleepUntil(at(9, 58));
    h.restart();
    await h.until(at(10, 30));
    expect(h.sent).toHaveLength(1);
    const down = setup();
    down.world.ntfyDown = true;
    await down.until(at(10, 1));
    down.world.ntfyDown = false;
    await down.until(at(10, 30));
    expect(down.sent.map((one) => one.at)).toEqual([at(10, 2)]);
  });

  it('dépôt injoignable, ou pas de Qwen 4 : c’est dit', async () => {
    const h = setup();
    h.world.online = false;
    await h.until(at(10, 1));
    expect(h.sent[0]!.message).toMatch(/pas à lire le rapport/);
    const none = setup();
    none.world.model = null;
    await none.until(at(10, 1));
    expect(none.sent[0]!.message).toMatch(/je n’ai pas pu le préparer/);
  });

  it('dix bons de suite : il part sans relecture ; un topo parti faux, ou un nouveau modèle, la ramène', async () => {
    const h = setup({ now: at(6, 0, 10) });
    let turn = 0;
    const next = async (): Promise<void> => {
      // Une nouvelle à chaque fois, sinon « rien de neuf ».
      h.world.report = REPORT.replace('le minuteur en grand', `le minuteur en grand, essai ${(turn += 1)}`);
      const [hour, day] = [[7, 10, 13, 16, 19][(turn - 1) % 5]!, 10 + Math.floor((turn - 1) / 5)];
      h.sleepUntil(at(hour - 1, 38, day));
      await h.until(at(hour, 25, day));
    };
    for (let count = 0; count < 10; count += 1) await next();
    expect(h.state().streak).toBe(10);
    h.world.tester = () => null;
    await next();
    expect(h.sent.at(-1)!.at).toBe(at(7, 0, 12));
    expect(h.sent.at(-1)!.message).not.toMatch(/Version courte/);
    // Le testeur le relit après coup : il était faux.
    h.world.tester = () => ({ confirme: false, erreurs: ['faux'] });
    await h.until(at(7, 40, 12));
    h.world.tester = () => null;
    await next();
    expect(h.sent.at(-1)!.message).toMatch(/testeur n’a pas répondu/);
  }, 30_000);
});

describe('lire le dépôt public', () => {
  const sha = 'c'.repeat(40);
  const serve = (change: (url: string) => string | null = () => null): { urls: string[]; fetch: typeof fetch } => {
    const urls: string[] = [];
    return {
      urls,
      fetch: (async (url: string, init: RequestInit) => {
        urls.push(url);
        expect(JSON.stringify(init.headers)).not.toMatch(/authorization/i);
        const body =
          change(url) ??
          (url.includes('/git/ref/') ? JSON.stringify({ object: { sha } })
          : url.includes('/commits?') ? JSON.stringify([{ commit: { committer: { date: '2026-12-29T08:00:00Z' } } }])
          : url.includes('/contents/') ? JSON.stringify([...Object.keys(CARDS), '../x.md', 'LISEZ.txt'].map((name) => ({ name })))
          : url.endsWith('RAPPORT.md') ? REPORT
          : CARDS[url.split('/').at(-1)!]);
        return new Response(body);
      }) as unknown as typeof fetch,
    };
  };

  it('tout vient du même commit, sans jeton, et seulement des adresses connues', async () => {
    const server = serve();
    const team = await readTeam(server.fetch);
    expect(team.cards.map((card) => card.id)).toEqual(['01', '02']);
    expect(team.reportAt).toBe(Date.parse('2026-12-29T08:00:00Z'));
    expect(team.report.questions).toHaveLength(1);
    for (const url of server.urls) expect(url).toMatch(/^https:\/\/(?:api\.github\.com\/repos|raw\.githubusercontent\.com)\/dylanloze91-creator\/Jarvis\//);
    expect(server.urls.slice(1).every((url) => url.includes(sha))).toBe(true);
  });

  it('une réponse inattendue est une erreur, jamais une équipe vide', async () => {
    await expect(readTeam(serve((url) => (url.includes('/git/ref/') ? '{}' : null)).fetch)).rejects.toThrow();
    await expect(readTeam(serve((url) => (url.includes('/contents/') ? '[]' : null)).fetch)).rejects.toThrow();
  });

  it('avec une mémoire : rien de neuf, une seule demande ; un envoi neuf, seules les cartes changées sont relues', async () => {
    const memoire = {};
    let commit = sha;
    const cartes: Record<string, { sha: string; texte: string }> = Object.fromEntries(Object.entries(CARDS).map(([name, texte], index) => [name, { sha: `blob${index}`, texte }]));
    const change = (url: string): string | null =>
      url.includes('/git/ref/') ? JSON.stringify({ object: { sha: commit } })
      : url.includes('/contents/') ? JSON.stringify(Object.entries(cartes).map(([name, one]) => ({ name, sha: one.sha })))
      : (cartes[url.split('/').at(-1)!]?.texte ?? null);
    await readTeam(serve(change).fetch, memoire);
    const pareil = serve(change);
    expect((await readTeam(pareil.fetch, memoire)).cards).toHaveLength(2);
    expect(pareil.urls).toHaveLength(1);
    commit = 'd'.repeat(40);
    cartes['02-minuteur.md'] = { sha: 'blob9', texte: CARDS['02-minuteur.md']!.replace('en-cours', 'validee') };
    const neuf = serve(change);
    expect((await readTeam(neuf.fetch, memoire)).cards.map((card) => card.status)).toEqual(['validee', 'validee']);
    expect(neuf.urls.filter((url) => url.includes('/taches/')).map((url) => url.split('/').at(-1))).toEqual(['02-minuteur.md']);
    // Une lecture ratée ne laisse pas un état à moitié neuf.
    commit = 'e'.repeat(40);
    await expect(readTeam(serve((url) => (url.includes('/contents/') ? '[]' : change(url))).fetch, memoire)).rejects.toThrow();
    commit = 'd'.repeat(40);
    expect((await readTeam(serve(change).fetch, memoire)).cards).toHaveLength(2);
  });
});
