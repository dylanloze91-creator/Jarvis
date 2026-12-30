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

for (const name of ['a', 'b', 'c', 'd', 'e']) mkdirSync(join(userData, name));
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

  it('« tu te souviens de mon anniversaire ? » : la Mémoire répond, avec ce qui a été retrouvé', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'e'), fetchImpl: NO_MODEL });
    await knowledge.indexConversation('conversation:a', '', core.parseSettings({}), [{ at: START - 9 * 86_400_000, text: 'user: anniversaire de Barnabé en mars' }]);
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, scripts: { MÉMOIRE: [{ say: 'Pas le tien.' }] } });
    const out = await jarvis.say('tu te souviens de mon anniversaire ?');
    expect(out.who.join()).toMatch(/m[ée]moire/i);
  });

  it('ce qui vient d’être dit est rangé avec sa date', async () => {
    const knowledge = new KnowledgeStore({ getUserDataPath: () => join(userData, 'c'), fetchImpl: NO_MODEL });
    const jarvis = await talk(core, ChatSession, { deps: { knowledge }, brain: ['conversation'] });
    await jarvis.say('je pense que la grange sera finie avant le printemps, tu vois');
    await vi.waitFor(async () => {
      const chunks = await knowledge.listChunks();
      expect(chunks.map((one) => one.title)).toContain('Discussion du lundi 28 décembre 2026');
      expect(chunks.map((one) => one.text).join()).toContain('la grange');
    });
  });
});
