import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { LearningRecord } from '@jarvis/core';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** Les ratés de Jarvis (carte 11b) dans la vraie session. Faux modèles, vrais fichiers ; phrases inventées. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-rates-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.86', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { RatesService, FICHIER_RATES_EQUIPE } = await import('./rates/service.js');
const { TriDesRates } = await import('./rates/triDesRates.js');
const SCRIPT = join(__dirname, '../../../../equipe/rates.mjs');

let n = 0;
async function start(options: TalkOptions & { sansEquipe?: boolean } = {}) {
  const base = join(root, `monde-${(n += 1)}`);
  const equipe = join(base, 'donnees');
  if (!options.sansEquipe) mkdirSync(equipe, { recursive: true });
  const monde = { now: Date.now() };
  const journal: string[] = [];
  const fiches: Partial<LearningRecord>[] = [];
  const rates = new RatesService({
    dir: () => join(base, 'rates'),
    teamDir: () => (options.sansEquipe ? null : equipe),
    memoire: { listLearning: async () => fiches as LearningRecord[], deleteLearning: async (id) => void fiches.splice(fiches.findIndex((one) => one.id === id), 1) },
    now: () => monde.now,
    log: (line) => void journal.push(line),
  });
  const jarvis = await talk(core, ChatSession, { brain: Array(40).fill('conversation') as string[], scripts: { CONVERSATION: Array(40).fill({ say: 'Sydney.' }) }, ...options, deps: { rates, ...options.deps } });
  const lu = () => (existsSync(join(base, 'rates', 'rates.json')) ? core.journalRatesSchema.parse(JSON.parse(readFileSync(join(base, 'rates', 'rates.json'), 'utf8'))) : core.journalVide());
  const tout = () => [join(base, 'rates'), equipe].flatMap((dir) => (existsSync(dir) ? readdirSync(dir).map((nom) => readFileSync(join(dir, nom), 'utf8')) : [])).join('\n');
  return { ...jarvis, base, equipe, monde, rates, lu, tout, journal, fiches };
}

describe('« non, c’est faux »', () => {
  it('noté en silence ; la phrase suit son chemin ; ce qu’il voulait vient après', async () => {
    const jarvis = await start();
    await jarvis.say('quelle est la capitale de l’Australie');
    const out = await jarvis.say('non, c’est faux');
    expect([out.reply, out.cards]).toEqual(['Sydney.', []]);
    expect(jarvis.lu().rates).toMatchObject([{ demande: 'quelle est la capitale de l’Australie', reponse: 'Sydney.', dit: 'non, c’est faux', genre: 'faux', voulu: null, equipe: 'conversation' }]);
    await jarvis.say('la capitale de l’Australie, c’est Canberra');
    expect(jarvis.lu().rates).toMatchObject([{ voulu: 'la capitale de l’Australie, c’est Canberra' }]);
    expect(jarvis.journal).toEqual([]);
  });

  it('une retouche, un changement d’avis ou une autre demande ne notent rien', async () => {
    const jarvis = await start();
    await jarvis.say('raconte-moi une blague');
    for (const dit of ['non, plus courte', 'finalement non', 'merci', 'et une autre ?']) await jarvis.say(dit);
    expect(jarvis.lu().rates).toEqual([]);
  });

  it('se plaindre plusieurs fois, dans la vraie discussion : un seul raté, complété', async () => {
    const jarvis = await start();
    await jarvis.say('quelle est la capitale de l’Australie');
    for (const dit of ['non c’est faux', 'c’est faux', 't’as rien compris', 'c’est faux, je voulais Canberra']) await jarvis.say(dit);
    expect(jarvis.lu().rates).toMatchObject([{ demande: 'quelle est la capitale de l’Australie', dit: 'non c’est faux', voulu: 'je voulais Canberra' }]);
    await jarvis.rates.effacer(jarvis.lu().rates[0]!.id);
    expect(jarvis.lu().rates).toEqual([]);
  });

  it('la phrase d’après est privée : rien d’elle n’est gardé', async () => {
    const jarvis = await start();
    await jarvis.say('parle-moi d’un chat');
    await jarvis.say('non, c’est pas ça');
    const avant = await jarvis.saved();
    const dit = 'parle-moi d’un chat roux';
    const apres = [...avant.messages, { id: 'p', role: 'user' as const, content: dit, createdAt: 1, private: true as const }];
    await jarvis.rates.entend(dit, avant as never, null, async () => apres as never);
    expect(jarvis.tout()).not.toMatch(/roux/);
    expect(jarvis.lu().rates).toHaveLength(1);
  });

  it('le bouton : la bonne réponse parmi des pareilles, une seule fois', async () => {
    const jarvis = await start();
    await jarvis.say('quelle est la capitale de l’Australie');
    await jarvis.say('et la plus grande ville');
    const { messages } = await jarvis.saved();
    expect(await jarvis.rates.bouton(messages, 'Sydney.', 1, null)).toEqual({ ok: true, text: 'Noté.' });
    await jarvis.rates.bouton(messages, 'Sydney.', 1, null);
    expect(jarvis.lu().rates).toMatchObject([{ demande: 'quelle est la capitale de l’Australie', dit: null, genre: 'faux' }]);
    for (const [texte, rang] of [['autre chose', 0], ['Sydney.', 7]] as const) expect((await jarvis.rates.bouton(messages, texte, rang, null)).ok).toBe(false);
  });

  it('sans chef d’orchestre, rien n’est noté', async () => {
    const jarvis = await start({ orchestra: false });
    await jarvis.say('bonjour');
    await jarvis.say('non, c’est faux');
    expect(jarvis.lu().rates).toEqual([]);
  });
});

/** Le tri du soir, avec un faux modèle. */
async function trier(jarvis: Awaited<ReturnType<typeof start>>, reponse: string, how: { charge?: boolean; heure?: number } = {}) {
  const demandes: string[] = [];
  const soir = new Date();
  soir.setHours(how.heure ?? 21, 0, 0, 0);
  const tri = new TriDesRates({
    rates: jarvis.rates,
    busy: () => false,
    now: () => soir.getTime(),
    delayMs: 0,
    model: () => ({ loaded: async () => how.charge !== false, provider: { async *streamChat(request: { messages: { content: string }[] }) { demandes.push(request.messages[0]!.content); yield { type: 'text', delta: reponse }; } } as never }),
  });
  tri.turnEnded();
  await new Promise((resolve) => setTimeout(resolve, 60));
  // De vrais fichiers : sous Windows, écrire prend parfois plus longtemps.
  while (tri.working) await new Promise((resolve) => setTimeout(resolve, 5));
  return demandes;
}

describe('le tri du soir, et l’équipe', () => {
  async function dix() {
    const jarvis = await start();
    for (const quoi of ['du matin', 'de sport', 'de Camille', 'calme', 'rock', 'jazz', 'du garage', 'pour lire', 'du soir', 'douce']) {
      await jarvis.say(`parle-moi de la playlist ${quoi}`);
      await jarvis.say('t’as rien compris');
    }
    return jarvis;
  }
  const REPONSE = JSON.stringify(Array.from({ length: 10 }, (_, index) => ({ n: index + 1, avec: index ? 1 : null, titre: 'Donne la musique au lieu de la chercher' })));

  it('dix ratés semblables : une tâche, donnée sans ses phrases ; corrigée, elle est dite, puis revient si elle revient', async () => {
    const jarvis = await dix();
    expect(await trier(jarvis, REPONSE)).toHaveLength(1);
    const donne = readFileSync(join(jarvis.equipe, FICHIER_RATES_EQUIPE), 'utf8');
    expect(JSON.parse(donne)).toMatchObject([{ fois: 10, titre: 'Donne la musique au lieu de la chercher', genre: 'demande mal comprise' }]);
    expect(donne).not.toMatch(/Camille|playlist|Sydney|rien compris/i);
    const id = (JSON.parse(donne) as { id: string }[])[0]!.id;
    const agent = (...args: string[]) => execFileSync(process.execPath, [SCRIPT, ...args, '--dossier', jarvis.equipe], { encoding: 'utf8' });
    expect(agent()).toContain(`${id}, 10 fois : Donne la musique`);
    agent('--corrige', id, 'je lance la bonne playlist');
    jarvis.monde.now = Date.now() + 1000;
    expect(await jarvis.rates.matin()).toBe('Un raté corrigé ces sept derniers jours : je lance la bonne playlist.');
    expect((await jarvis.say('quels sont tes ratés ?')).reply).toMatch(/^Cette semaine, tu m’as repris 10 fois\. .*je lance la bonne playlist/);
  });

  it('réponse illisible, modèle pas chargé, ou en plein jour : rien ne change', async () => {
    const jarvis = await dix();
    await trier(jarvis, 'je ne sais pas');
    expect(await trier(jarvis, REPONSE, { charge: false })).toEqual([]);
    expect(await trier(jarvis, REPONSE, { heure: 14 })).toEqual([]);
    expect(jarvis.lu().groupes).toEqual([]);
  });

  it('un raté effacé disparaît partout', async () => {
    const jarvis = await dix();
    await trier(jarvis, REPONSE);
    jarvis.fiches.push({ id: 'f1', type: 'correction', content: 't’as rien compris' }, { id: 'f2', type: 'preference', content: 'réponses courtes' });
    const camille = jarvis.lu().rates.find((one) => one.demande.includes('Camille'))!;
    const vue = await jarvis.rates.effacer(camille.id);
    expect(vue.taches[0]).toMatchObject({ fois: 9 });
    expect(jarvis.tout()).not.toMatch(/Camille/);
    expect(jarvis.fiches.map((one) => one.id)).toEqual(['f2']);
    await jarvis.rates.effacer();
    expect(jarvis.tout()).not.toMatch(/playlist|compris/);
    expect(JSON.parse(readFileSync(join(jarvis.equipe, FICHIER_RATES_EQUIPE), 'utf8'))).toEqual([]);
  });

  it('pas d’équipe sur ce PC : le journal marche, rien n’est donné', async () => {
    const jarvis = await start({ sansEquipe: true });
    await jarvis.say('bonjour');
    await jarvis.say('t’as rien compris');
    expect(jarvis.lu().rates).toHaveLength(1);
    expect(existsSync(jarvis.equipe)).toBe(false);
  });
});
