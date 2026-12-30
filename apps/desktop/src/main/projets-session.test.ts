import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** « Où j'en étais ? » (carte 15a) dans la vraie session : vraies listes et vraies notes sur le disque, faux dépôt, faux modèles. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-projets-session-'));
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
const { PenseBeteService } = await import('./pensebete/service.js');
const { EquipeService } = await import('./equipe/service.js');
const { BoiteEquipe } = await import('./equipe/boite.js');
const { ProjetsService } = await import('./projets/service.js');

let n = 0;
async function start(options: TalkOptions & { sansEquipe?: boolean; memoireEnPanne?: boolean } = {}) {
  const base = join(root, `monde-${(n += 1)}`);
  const dossier = join(base, 'equipe');
  mkdirSync(dossier, { recursive: true });
  const notes = join(base, 'notes');
  mkdirSync(notes);
  const pensebete = new PenseBeteService({ dir: () => join(base, 'pensebete'), notesDir: () => notes });
  let lectures = 0;
  const chez = () => (options.sansEquipe ? null : dossier);
  const equipe = new EquipeService({
    dossier: chez,
    boite: new BoiteEquipe(chez),
    read: async () => {
      lectures += 1;
      const cards = [core.readTeamCard('01-x.md', '---\nstatut: a-faire\npour: senior\n---\n# 01 — Les rappels')!];
      return { commit: 'a'.repeat(40), reportAt: Date.now(), report: core.readTeamReport(''), cards };
    },
    idee: async () => '',
  });
  const fiche = (content: string, plus: object = {}) => ({ id: content, type: 'fact', content, origin: 'user', createdAt: Date.now(), lastCheckedAt: 0, confidence: 1, confidenceReason: '', status: 'validated', sources: [], links: [], ...plus }) as never;
  const memoire = {
    listLearning: async () => {
      if (options.memoireEnPanne) throw new Error('illisible');
      return [fiche('Le bateau est à Brest'), fiche('Le bateau est à Lorient', { status: 'stale' }), fiche('Le bateau coule', { retained: { subject: '', value: '', said: 'Le bateau coule', toConfirm: true } })];
    },
    toldMemories: async () => [],
  };
  const projets = new ProjetsService({ pensebete, memoire, equipe });
  const jarvis = await talk(core, ChatSession, { ...options, deps: { pensebete: pensebete as never, equipe, projets, ...options.deps } });
  return { ...jarvis, pensebete, notes, lectures: () => lectures };
}
const PENSE = { brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Oui ?' }, { say: 'Oui ?' }] } } satisfies TalkOptions;

describe('« où j’en étais ? »', () => {
  it('ce qu’il a dit à Jarvis revient tel quel, sans modèle ni outil', async () => {
    const jarvis = await start();
    await jarvis.say('Crée une liste Rover');
    await jarvis.say('Ajoute câbler les moteurs à ma liste Rover');
    await jarvis.say('Ajoute peindre le capot à ma liste Rover');
    await jarvis.say('J’ai fini de câbler les moteurs');
    writeFileSync(join(jarvis.notes, 'Rover.txt'), '02/01/2020 10:00 — il manque le connecteur\n');
    const out = await jarvis.say('Jarvis, où j’en étais sur le rover ?');
    expect(out.reply).toMatch(/^Rover\. La dernière chose faite : « câbler les moteurs » \(cochée aujourd’hui\)\. Ensuite, dans ta liste « Rover » : « peindre le capot »\. Le 2 janvier 2020, tu notais « il manque le connecteur » ; depuis, tu as coché/);
    expect(out.reply).toContain(core.TITRE_DETAIL);
    expect([out.who, out.calls, out.cards]).toEqual([[], [], []]);
    expect(out.of('route').at(-1)).toMatchObject({ label: 'Mes projets' });
    expect(jarvis.lectures()).toBe(0);
  });

  it('du téléphone, tout ; d’une enceinte, seulement ce qui se dit', async () => {
    const jarvis = await start();
    await jarvis.say('Crée une liste Rover');
    await jarvis.say('Ajoute câbler les moteurs à ma liste Rover');
    expect((await jarvis.say('où j’en étais ?', { place: { kind: 'telephone', name: 'essai' } as never })).reply).toContain('- À faire :');
    const enceinte = await jarvis.say('où j’en étais ?', { place: { kind: 'enceinte', name: 'chambre' }, source: 'voice' });
    expect(enceinte.reply).toMatch(/^Rover : .*Jarvis : côté équipe, 0 tâche finie sur 1/);
    expect(enceinte.reply).not.toContain('- À faire');
    expect(jarvis.lectures()).toBe(1);
  });

  it('la mémoire : ni fiche remplacée, ni doute ; en panne, c’est dit', async () => {
    const jarvis = await start();
    const { reply } = await jarvis.say('où j’en étais avec le bateau ?');
    expect(reply).toContain('« Le bateau est à Brest » ; je ne sais pas si c’est encore vrai');
    expect(reply).not.toMatch(/Lorient|coule/);
    const panne = await start({ memoireEnPanne: true });
    expect((await panne.say('où j’en étais avec le bateau ?')).reply).toMatch(/^Je ne sais pas : .*Je n’ai pas pu lire ma mémoire/);
  });

  it('dans une demande en deux étapes, chacune à son tour', async () => {
    const jarvis = await start();
    await jarvis.say('Crée une liste Rover');
    const out = await jarvis.say('ajoute câbler les moteurs à ma liste Rover et dis-moi où j’en étais sur le rover');
    expect(out.reply).toContain('« câbler les moteurs »');
    expect(out.who).toEqual([]);
  });

  it('pas un projet, ou sans chef d’orchestre : le chemin d’avant', async () => {
    const jarvis = await start(PENSE);
    expect((await jarvis.say('où en est ma commande ?')).who.length).toBeGreaterThan(0);
    const simple = await start({ orchestra: false });
    expect((await simple.say('où j’en étais ?')).who).toEqual(['chat']);
    const ailleurs = await start({ ...PENSE, sansEquipe: true });
    expect((await ailleurs.say('où en est Jarvis ?')).who.length).toBeGreaterThan(0);
    expect(jarvis.lectures() + simple.lectures() + ailleurs.lectures()).toBe(0);
  });
});
