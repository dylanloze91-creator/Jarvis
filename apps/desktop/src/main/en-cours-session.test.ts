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
    const out = await jarvis.say('c’est prêt, plus la peine de compter');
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
    const out = await jarvis.say('le riz est cuit, plus la peine');
    expect(out.who).toEqual(['tri', 'CONVERSATION', 'QUOTIDIEN', 'QUOTIDIEN']);
    expect(out.calls.map((call) => call.name)).toEqual(['rappels_annuler']);
    expect(out.reply).not.toContain('ne peux pas');
  });

  // Troisième retour (vérificateur, 30/12) : on ne relit plus seulement les mots de la réponse, on relit le carnet.
  describe.each([['conversation', 'CONVERSATION'], ['quotidien', 'QUOTIDIEN']] as const)('équipe %s', (team, who) => {
    it.each(['Voilà, plus de minuteur.', 'Parfait, j’ai tout annulé.', 'Posé.', 'Bon appétit !', 'Hop, terminé pour le compte à rebours.', 'Très bien, je m’en occupe tout de suite pour toi.'])(
      'un minuteur tourne, le modèle répond « %s » sans outil : la réponse finit par ce qui est vrai',
      async (reponse) => {
        const service = daily();
        const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: [team], scripts: { [who]: [{ say: reponse }, { say: reponse }] } });
        await jarvis.say('mets un minuteur de 10 minutes');
        const out = await jarvis.say('le riz est cuit, plus la peine');
        expect(out.calls).toEqual([]);
        expect((await service.running()).timers).toHaveLength(1);
        expect(out.reply).toMatch(/tourne toujours\.$/);
        expect(out.reply.match(/tourne toujours/g)).toHaveLength(1);
      },
    );
  });
  it('une réponse de discussion qui ne peut rien laisser croire sort telle quelle', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Moi aussi, les feuilles rousses sont magnifiques en ce moment.' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    expect((await jarvis.say('j’adore cette saison')).reply).toBe('Moi aussi, les feuilles rousses sont magnifiques en ce moment.');
  });
  it('une réponse de discussion courte aussi (vérificateur, 30/12)', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Elle est belle.' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    expect((await jarvis.say('j’adore cette saison')).reply).toBe('Elle est belle.');
  });
  it('l’équipe pose la question, ou arrête vraiment : rien n’est ajouté', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['quotidien'], scripts: { QUOTIDIEN: [{ say: 'J’arrête le minuteur ?' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    expect((await jarvis.say('le riz est cuit, plus la peine')).reply).toBe('J’arrête le minuteur ?');
    // Les outils du banc d'essai sont faux : le carnet « après l'arrêt » est simulé (un minuteur au début du tour, plus aucun à la fin).
    let lus = 0;
    const autre = { ...daily(), running: async () => ({ timers: (lus += 1) === 1 ? ['minuteur de 10 minutes, encore 9 minutes'] : [] }) } as unknown as ReturnType<typeof daily>;
    const second = await talk(core, ChatSession, { deps: { pensebete: autre }, brain: ['quotidien'], scripts: { QUOTIDIEN: [{ call: { name: 'rappels_annuler', arguments: { type: 'minuteur' } } }, { say: 'Minuteur arrêté.' }] } });
    const fin = await second.say('le riz est cuit, plus la peine');
    expect(fin.reply).not.toContain('tourne toujours');
  });
  it('un ordre pendant qu’un minuteur tourne (« ajoute du lait à la liste ») : rien n’est ajouté à la réponse', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['quotidien'], scripts: { QUOTIDIEN: [{ say: 'C’est fait.' }, { say: 'C’est fait.' }] } });
    await jarvis.say('mets un minuteur de 10 minutes');
    expect((await jarvis.say('ajoute du lait à la liste')).reply).not.toContain('tourne toujours');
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
