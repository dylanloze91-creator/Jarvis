import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/** Carte 04l dans la vraie session : faux modèles, faux outils, vrai service des rappels sur un dossier d'essai. Phrases inventées. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-souvenir-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.86', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { KnowledgeStore } = await import('./knowledge.js');

const START = new Date(2026, 11, 28, 14, 0, 0).getTime();
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterAll(() => {
  vi.useRealTimers();
  rmSync(userData, { recursive: true, force: true });
});

for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) mkdirSync(join(userData, name));
const NO_MODEL = async () => new Response('nope', { status: 404 });

describe('se souvenir de toutes les discussions (carte 04l)', () => {
  it('dit dans une autre discussion : retrouvé, daté, donné à l’équipe Conversation sans outil', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'a'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:vieille', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, from: 'Téléphone', text: 'user: pour la terrasse je prends du mélèze\nassistant: très bon choix' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'Du mélèze, tu me l’as dit le 19 décembre.' }] } });
    const out = await jarvis.say('qu’est-ce que j’avais décidé pour la terrasse ?');
    expect(out.who).toEqual(['CONVERSATION']);
    const sent = JSON.stringify(out.requests);
    expect(sent).toContain('je prends du mélèze');
    expect(sent).toContain('19 décembre 2026, depuis Téléphone');
  });

  it('sujet inconnu : la phrase suit son chemin, et l’équipe sait que rien n’a été retrouvé ; la question ne se retrouve pas elle-même', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'b'), fetchImpl: NO_MODEL });
    for (let turn = 0; turn < 2; turn += 1) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Je ne retrouve pas.' }] } });
      const out = await jarvis.say('on avait dit quoi pour la piscine ?');
      expect(out.who).toEqual(['tri', 'CONVERSATION']);
      expect(JSON.stringify(out.requests)).toContain('n’a rien retrouvé');
      expect(JSON.stringify(out.requests)).not.toContain('RETROUVÉ DANS');
    }
    expect((await knowledge.listChunks()).map((one) => one.text).join()).not.toContain('piscine');
  });

  it('« de quoi on a parlé hier ? » : les passages d’hier, jamais Internet ; un jour sans rien est dit sans modèle', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'd'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 86_400_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'D’une raclette.' }, { say: 'Une raclette.' }] } });
    const out = await jarvis.say('de quoi on a parlé hier ?');
    expect(out.who).toEqual(['CONVERSATION']);
    expect(out.calls).toEqual([]);
    expect(JSON.stringify(out.requests)).toContain('raclette');
    const autre = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [{ say: 'Une raclette.' }] } });
    expect(JSON.stringify((await autre.say('on avait dit quoi pour samedi ?')).requests)).toContain('RETROUVÉ DANS');
    const rien = await jarvis.say('de quoi on a parlé avant-hier ?');
    expect(rien.who).toEqual([]);
    expect(rien.reply).toContain('aucune discussion pour ce moment-là (avant-hier)');
  });

  it('« de quoi on parlait hier ? », « on en était où ? » : les passages ; en pleine discussion, la Conversation sans recherche', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'h'), fetchImpl: NO_MODEL });
    const say = Array.from({ length: 5 }, () => ({ say: 'D’une raclette.' }));
    const vide = await talk(core, ChatSession, { deps: { knowledge } });
    expect((await vide.say('on en était où ?')).reply).toContain('aucune discussion d’avant');
    await knowledge.indexConversation('conversation:hier', '', core.parseSettings({}), [{ at: START - 18 * 3_600_000, text: 'user: samedi on fait une raclette\nassistant: miam' }]);
    for (const said of ['de quoi on parlait hier ?', 'qu’est-ce qu’on disait hier soir ?', 'on en était où ?', 'qu’est-ce que j’avais décidé ?']) {
      const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { CONVERSATION: [...say] } });
      const out = await jarvis.say(said);
      expect(out.who, said).toEqual(['CONVERSATION']);
      expect(JSON.stringify(out.requests), said).toContain('raclette');
      const encore = await jarvis.say('de quoi on parlait ?');
      expect(encore.who).toEqual(['CONVERSATION']);
      expect(JSON.stringify(encore.requests)).not.toContain('RETROUVÉ DANS');
    }
  });

  it('« tu te souviens de mon anniversaire ? » : la Mémoire répond, avec ce qui a été retrouvé', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'e'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, text: 'user: anniversaire de Barnabé en mars' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { MÉMOIRE: [{ say: 'Pas le tien.' }] } });
    const out = await jarvis.say('tu te souviens de mon anniversaire ?');
    expect(out.who.join()).toMatch(/m[ée]moire/i);
  });

  it('« qu’est-ce que j’ai prévu samedi ? » va toujours au tri, jamais à l’armoire', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'f'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: START - 86_400_000, text: 'user: demain il va pleuvoir ?' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['google', 'google'] });
    for (const said of ['qu’est-ce que j’ai prévu samedi ?', 'j’ai prévu quoi demain ?']) expect((await jarvis.say(said)).who[0]).toBe('tri');
  });

  it('un fait dit après la question est rangé ; un texte lâché part avec tout ce qui en a été dit', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'g'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: Array.from({ length: 6 }, () => 'conversation'), scripts: { CONVERSATION: Array.from({ length: 6 }, () => ({ say: 'Le bail coûte 912 euros.' })), TÊTE: Array.from({ length: 6 }, () => ({ say: 'Le bail coûte 912 euros.' })) } });
    await jarvis.say('tu te souviens du garage ? il s’appelle Dupuis et il ferme à 18 heures');
    await jarvis.say(`Voici le contrat.\n${'Le bail du local est reconduit chaque année au même prix. '.repeat(80)}`);
    await jarvis.say('résume ce texte en une phrase');
    await jarvis.say('oublie ce texte');
    await jarvis.say('la clôture sera peinte en gris ce printemps');
    await vi.waitFor(async () => {
      const text = (await knowledge.listChunks()).map((one) => one.text).join();
      expect(text).toContain('Dupuis');
      expect(text).toContain('la clôture');
      expect(text).not.toContain('reconduit');
      expect(text).not.toContain('résume ce texte');
    }, { timeout: 20_000 });
  });

  it('ce qui vient d’être dit est rangé avec sa date', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'c'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'] });
    await jarvis.say('je pense que la grange sera finie avant le printemps, tu vois');
    await vi.waitFor(async () => {
      const chunks = await knowledge.listChunks();
      expect(chunks.map((one) => one.title)).toContain('Discussion du lundi 28 décembre 2026');
      expect(chunks.map((one) => one.text).join()).toContain('la grange');
    }, { timeout: 20_000 });
  });
});
