import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/** Carte 04m dans la vraie session : faux modèles, faux outils, vrai service des rappels sur un dossier d'essai. Phrases inventées. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-reprise-'));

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
const { PenseBeteService } = await import('./pensebete/service.js');

const START = new Date(2026, 11, 28, 14, 0, 0).getTime();
beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: START }));
afterAll(() => {
  vi.useRealTimers();
  rmSync(userData, { recursive: true, force: true });
});

let folders = 0;
const daily = () => {
  const folder = join(userData, `essai-${(folders += 1)}`);
  let ids = 0;
  return new PenseBeteService({ dir: join(folder, 'etat'), notesDir: () => join(folder, 'Notes'), now: () => START, makeId: () => `id${(ids += 1)}`, timers: { set: () => null, clear: () => undefined } });
};

describe('se reprendre au milieu d’une phrase, dans la discussion', () => {
  it('une reprise possible : aucune règle rapide n’agit, le modèle de l’équipe lit la phrase entière', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, scripts: { QUOTIDIEN: [{ say: 'Rappel à 13 h.' }, { say: 'Réveil à 6 h 15.' }, { say: 'Des poires.' }], MUSIQUE: [{ say: 'De la soul.' }, { say: 'Du rock.' }] } });
    for (const [dit, equipe] of [
      ['rappelle-moi ce midi d’appeler le garage, non, à 13 heures', 'QUOTIDIEN'],
      ['mets un réveil à 6 heures, euh non, 6 heures et quart', 'QUOTIDIEN'],
      ['ajoute des pommes à ma liste de courses non des poires', 'QUOTIDIEN'],
      ['mets du métal, euh non, de la soul', 'MUSIQUE'],
      // Jamais coupée en deux étapes : « mets du jazz, non » aurait été joué.
      ['mets du jazz, non, mets du rock', 'MUSIQUE'],
    ] as const) {
      const out = await jarvis.say(dit);
      expect(out.who, dit).toEqual([equipe]);
      expect(out.calls, dit).toEqual([]);
      expect(out.requests[0]!.messages.at(-1)!.content, dit).toBe(dit);
      expect(out.of('started')[0]!.message.content).toBe(dit);
    }
    const etat = await service.snapshot();
    expect(etat.reminders).toEqual([]);
    expect(etat.lists.flatMap((one) => one.open)).toEqual([]);
  });

  it('un seul nombre avant, un seul après : la règle rapide agit sur le dernier, sans modèle', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    const volume = await jarvis.say('mets le volume du PC à 30, euh non, 45');
    expect(volume.calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 45 } }]);
    const reveil = await jarvis.say('mets un réveil à 6 heures, finalement 7 heures');
    const rappel = await jarvis.say('rappelle-moi dans 20 minutes de sortir le gâteau, non, dans 25 minutes');
    const garage = await jarvis.say('rappelle-moi à 18 heures d’appeler le garage, non, plutôt à 19 heures');
    expect([...volume.who, ...reveil.who, ...rappel.who, ...garage.who]).toEqual([]);
    expect((await service.snapshot()).reminders.map((one) => [one.kind, one.text, one.label.replace(/ \(.*$/, '')])).toEqual([
      ['rappel', 'sortir le gâteau', 'sortir le gâteau, à 14 h 25'],
      ['rappel', 'appeler le garage', 'appeler le garage, à 19 h'],
      ['reveil', '', 'réveil demain à 7 h'],
    ]);
  });

  it('une phrase qu’aucune règle ne prend va au tri telle quelle', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Mardi, donc.' }] } });
    const out = await jarvis.say('je pensais y aller lundi, enfin non, mardi');
    expect(out.reply).toContain('Mardi');
    expect(out.requests.at(-1)!.messages.at(-1)!.content).toBe('je pensais y aller lundi, enfin non, mardi');
  });

  it('sans reprise, rien ne change ; sans chef d’orchestre non plus', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    expect((await jarvis.say('mets le volume du PC à 30')).calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 30 } }]);
    expect((await jarvis.say('rappelle-moi à 18 heures d’appeler le garage')).who).toEqual([]);
    expect((await service.snapshot()).reminders.map((one) => one.text)).toEqual(['appeler le garage']);
    const sans = await talk(core, ChatSession, { orchestra: false, scripts: { chat: [{ say: 'Bien.' }] } });
    const out = await sans.say('mets le volume du PC à 30, euh non, 45');
    expect(out.requests.at(-1)!.messages.at(-1)!.content).toBe('mets le volume du PC à 30, euh non, 45');
  });
});
