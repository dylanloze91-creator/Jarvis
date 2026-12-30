import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { talk } from './conversation.testkit.js';

/** Carte 04n dans la vraie session : le tri et l'équipe savent ce qui est en cours. Phrases inventées. */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-en-cours-'));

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

describe('ce qui est en cours, dans la discussion (carte 04n)', () => {
  it('un minuteur tourne : le tri et l’équipe le savent, pour une phrase qui ne nomme rien', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['quotidien'], scripts: { QUOTIDIEN: [{ say: 'Lequel ?' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    const out = await jarvis.say('c’est bon, tu peux le retirer');
    const tri = out.requests.find((one) => one.who === 'tri');
    expect(tri?.system).toContain('En ce moment : un minuteur tourne');
    expect(tri?.system).toContain('(équipe quotidien)');
    const equipe = out.requests.find((one) => one.who === 'QUOTIDIEN');
    expect(equipe!.system + JSON.stringify(equipe!.messages)).toContain('CE QUI EST EN COURS : un minuteur tourne');
    expect(equipe!.system + JSON.stringify(equipe!.messages)).toContain('sans avoir appelé l’outil');
  });

  it('un minuteur tourne, la Conversation répond « Minuteur arrêté. » sans outil : la phrase ne sort pas, le minuteur tourne toujours', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Minuteur arrêté.' }, { say: 'Minuteur arrêté.' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    // Une question reste à la Conversation (seconde façon, plus bas) : c'est là que le garde sert encore.
    const out = await jarvis.say('c’est prêt, tu peux arrêter de compter ?');
    expect(out.calls).toEqual([]);
    expect(out.reply).not.toContain('Minuteur arrêté');
    expect((await service.running()).timers).toHaveLength(1);
  });

  it('le tri choisit la Conversation, qui dit ne pas pouvoir : le Quotidien reprend la demande et arrête le minuteur', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, {
      deps: { pensebete: service },
      brain: ['conversation'],
      scripts: { CONVERSATION: [{ say: 'Je ne peux pas annuler le minuteur.' }], QUOTIDIEN: [{ call: { name: 'rappels_annuler', arguments: { type: 'minuteur' } } }, { say: 'Minuteur arrêté.' }] },
    });
    await jarvis.say('mets un minuteur de 10 minutes');
    const out = await jarvis.say('le riz est cuit, tu peux arrêter ?');
    expect(out.who).toEqual(['tri', 'CONVERSATION', 'QUOTIDIEN', 'QUOTIDIEN']);
    expect(out.calls.map((call) => call.name)).toEqual(['rappels_annuler']);
    expect(out.reply).not.toContain('ne peux pas');
  });

  // Seconde façon (mesure du testeur) : la phrase n'arrive plus à la Conversation, qui n'a pas l'outil.
  it('un minuteur tourne, le tri choisit la Conversation pour « le riz est cuit, plus la peine » : le tour va au Quotidien, qui l’arrête', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, {
      deps: { pensebete: service },
      brain: ['conversation'],
      scripts: { CONVERSATION: [{ say: 'Bon appétit !' }], QUOTIDIEN: [{ call: { name: 'rappels_annuler', arguments: { type: 'minuteur' } } }, { say: 'Minuteur arrêté.' }] },
    });
    await jarvis.say('mets un minuteur de 10 minutes');
    const out = await jarvis.say('le riz est cuit, plus la peine');
    expect(out.who).toEqual(['tri', 'QUOTIDIEN', 'QUOTIDIEN']);
    expect(out.calls.map((call) => call.name)).toEqual(['rappels_annuler']);
    expect(out.requests.find((one) => one.who === 'QUOTIDIEN')!.system + JSON.stringify(out.requests.find((one) => one.who === 'QUOTIDIEN')!.messages)).toContain('ne demande peut-être rien');
  });
  it.each(['merci', 'c’est quoi un minuteur ?', 'raconte-moi une blague'])('un minuteur tourne, « %s » reste à la Conversation', async (dit) => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Avec plaisir.' }], QUOTIDIEN: [{ say: 'Non.' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    const out = await jarvis.say(dit);
    expect(out.who).not.toContain('QUOTIDIEN');
    expect((await service.running()).timers).toHaveLength(1);
  });
  it('rien en cours : « le riz est cuit, plus la peine » reste à la Conversation', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Bon appétit !' }] } });
    expect((await jarvis.say('le riz est cuit, plus la peine')).who).toEqual(['tri', 'CONVERSATION']);
  });

  it('rien en cours : ni le tri ni l’équipe ne reçoivent de ligne en plus', async () => {
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: daily() }, brain: ['conversation'] });
    const out = await jarvis.say('c’est bon, tu peux le retirer');
    const tout = out.requests.map((one) => one.system + JSON.stringify(one.messages)).join('\n');
    expect(tout).not.toContain('En ce moment :');
    expect(tout).not.toContain('CE QUI EST EN COURS');
  });

  it('une phrase que les règles savent lire n’attend pas le tri : « arrête le minuteur » l’arrête', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('mets un minuteur de 10 minutes');
    const out = await jarvis.say('arrête le minuteur');
    expect(out.who).toEqual([]);
    expect((await service.running()).timers).toEqual([]);
  });
});
