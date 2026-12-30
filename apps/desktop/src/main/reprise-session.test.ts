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
  it('un rappel et un réveil prennent la dernière heure, avec le bon intitulé', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    const dit = 'rappelle-moi à 18 heures d’appeler le garage, non, plutôt à 19 heures';
    const rappel = await jarvis.say(dit);
    expect(rappel.who).toEqual([]);
    await jarvis.say('mets un réveil à 6 heures, euh non, 6 heures et quart');
    const poses = (await service.snapshot()).reminders;
    expect(poses.map((one) => [one.kind, one.text, one.label])).toEqual([
      ['rappel', 'appeler le garage', 'appeler le garage, à 19 h'],
      ['reveil', '', 'réveil demain à 6 h 15'],
    ]);
    // La phrase affichée et enregistrée reste la sienne.
    expect(rappel.of('started')[0]!.message.content).toBe(dit);
  });

  it('une liste : la dernière chose, sur la bonne liste', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('ajoute des pommes à ma liste de courses, non, des poires');
    const listes = (await service.snapshot()).lists;
    expect(listes.map((one) => [one.name, one.open.map((task) => task.text)])).toEqual([
      ['Perso', []],
      ['courses', ['des poires']],
    ]);
  });

  it('le volume et la musique : la dernière valeur, sans modèle', async () => {
    const jarvis = await talk(core, ChatSession);
    const volume = await jarvis.say('mets le volume du PC à 30, euh non, 45');
    expect(volume.calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 45 } }]);
    const musique = await jarvis.say('mets du métal, euh non, de la soul');
    expect(musique.calls).toEqual([{ name: 'spotify_play', arguments: { query: 'soul' } }]);
    expect([...volume.who, ...musique.who]).toEqual([]);
  });

  it('pas sûr de ce qui est remplacé : aucune règle rapide n’agit, Jarvis demande de redire', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    for (const said of ['mets du jazz, euh non, rock', 'mets un minuteur de 10 minutes pour les 2 œufs, non, 12', 'mets un réveil à 6 heures, non, laisse tomber']) {
      const out = await jarvis.say(said);
      expect(out.reply, said).toBe(core.REPRISE_A_REDIRE);
      expect(out.calls, said).toEqual([]);
      expect(out.who, said).toEqual([]);
    }
    expect((await service.snapshot()).reminders).toEqual([]);
  });

  it('une phrase qu’aucune règle rapide ne prend va au modèle telle quelle', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Mardi, donc.' }] } });
    const out = await jarvis.say('je pensais y aller lundi, enfin non, mardi');
    expect(out.reply).toContain('Mardi');
    expect(out.requests.at(-1)!.messages.at(-1)!.content).toBe('je pensais y aller lundi, enfin non, mardi');
  });

  it('sans reprise, rien ne change ; sans chef d’orchestre non plus', async () => {
    const jarvis = await talk(core, ChatSession);
    expect((await jarvis.say('mets le volume du PC à 30')).calls).toEqual([{ name: 'pc_volume', arguments: { action: 'regler', valeur: 30 } }]);
    const sans = await talk(core, ChatSession, { orchestra: false, scripts: { chat: [{ say: 'Bien.' }] } });
    const out = await sans.say('mets le volume du PC à 30, euh non, 45');
    expect(out.requests.at(-1)!.messages.at(-1)!.content).toBe('mets le volume du PC à 30, euh non, 45');
  });
});
