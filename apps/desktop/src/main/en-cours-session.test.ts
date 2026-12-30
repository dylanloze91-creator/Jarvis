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
      'un minuteur tourne, le modèle répond « %s » sans outil : la réponse finit par ce qui est vrai, et Jarvis demande',
      async (reponse) => {
        const service = daily();
        const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: [team], scripts: { [who]: [{ say: reponse }, { say: reponse }] } });
        await jarvis.say('mets un minuteur de 10 minutes');
        const out = await jarvis.say('le riz est cuit, plus la peine');
        expect(out.calls).toEqual([]);
        expect((await service.running()).timers).toHaveLength(1);
        // Oui de Dylan, 30/12 : il demande, au lieu de seulement le dire.
        expect(out.reply).toMatch(/Le minuteur de 10 minutes tourne toujours\. Je l’arrête \?$/);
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

  describe('« Je l’arrête ? » (oui de Dylan, 30/12)', () => {
    const demande = async (minuteurs: string[], reponse = 'Bon appétit !', phrase = 'la soupe est prête') => {
      const service = daily();
      const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: reponse }, { say: 'Il est tard.' }] } });
      for (const un of minuteurs) await jarvis.say(un);
      const out = await jarvis.say(phrase);
      return { service, jarvis, out, restent: async () => (await service.running()).named.map((one) => one.name) };
    };
    it.each(['oui', 'arrête-le', 'oui vas-y', 'tu peux l’arrêter'])('« %s » : arrêté, sans modèle', async (reponse) => {
      const { jarvis, out, restent } = await demande(['mets un minuteur de 10 minutes']);
      expect(out.reply).toBe('Bon appétit ! Le minuteur de 10 minutes tourne toujours. Je l’arrête ?');
      expect(await restent()).toHaveLength(1);
      const fin = await jarvis.say(reponse);
      expect(fin.who).toEqual([]);
      expect(fin.reply).toContain('C\'est annulé');
      expect(await restent()).toEqual([]);
    });
    it.each(['non', 'laisse-le', 'non laisse tourner', 'pas encore'])('« %s » : il continue', async (reponse) => {
      const { jarvis, restent } = await demande(['mets un minuteur de 10 minutes']);
      const fin = await jarvis.say(reponse);
      expect(fin.reply).toContain('je le laisse tourner');
      expect(await restent()).toHaveLength(1);
    });
    it.each(['le facteur est passé ce matin', 'quelle heure est-il ?', 'ajoute du beurre à ma liste de courses'])('« %s » : un autre sujet n’arrête rien, et un « oui » plus tard non plus', async (autre) => {
      const { jarvis, restent } = await demande(['mets un minuteur de 10 minutes']);
      await jarvis.say(autre);
      expect(await restent()).toHaveLength(1);
      await jarvis.say('oui');
      expect(await restent()).toHaveLength(1);
    });
    // Correcteur, 30/12 : une demande prise par VX sort du tour avant le reste, et « oui » arrêtait le minuteur.
    it('une demande à VX entre la question et « oui » : rien n’est arrêté', async () => {
      const service = daily();
      const vx = { active: () => true, question: async () => 'VX est ouvert.', demander: async () => ({ etat: 'fait' as const, texte: 'C’est fait dans VX.' }) };
      const jarvis = await talk(core, ChatSession, { deps: { pensebete: service, vx: vx as never }, brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Bon appétit !' }, { say: 'Il est tard.' }] } });
      await jarvis.say('mets un minuteur de 10 minutes');
      expect((await jarvis.say('la soupe est prête')).reply).toContain('Je l’arrête ?');
      expect((await jarvis.say('VX, raccourcis l’introduction')).reply).toContain('C’est fait dans VX');
      await jarvis.say('oui');
      expect((await service.running()).named).toHaveLength(1);
    });
    it.each(['le riz n’est pas du tout cuit', 'rien n’est prêt'])('« %s » : rien n’est fini, il ne demande pas', async (phrase) => {
      const { out } = await demande(['mets un minuteur de 10 minutes'], 'Bon appétit !', phrase);
      expect(out.reply).not.toContain('Je l’arrête ?');
    });
    it('deux minuteurs : il demande lequel, « oui » ne suffit pas, « celui de cinq minutes » n’en arrête qu’un', async () => {
      const { jarvis, out, restent } = await demande(['mets un minuteur de 5 minutes', 'mets un minuteur de 25 minutes']);
      expect(out.reply).toMatch(/Les 2 minuteurs tournent toujours\. Lequel j’arrête : minuteur de 5 minutes, minuteur de 25 minutes \?$/);
      expect((await jarvis.say('oui')).reply).toMatch(/^Lequel j’arrête/);
      expect(await restent()).toHaveLength(2);
      await jarvis.say('celui de cinq minutes');
      expect(await restent()).toEqual(['minuteur de 25 minutes']);
    });
    it('le modèle dit lui-même que le minuteur tourne : seule la question est ajoutée', async () => {
      const { jarvis, out, restent } = await demande(['mets un minuteur de 10 minutes'], 'Miam. Le minuteur tourne encore.');
      expect(out.reply).toBe('Miam. Le minuteur tourne encore. Je l’arrête ?');
      await jarvis.say('oui');
      expect(await restent()).toEqual([]);
    });
    it('le modèle pose déjà la question : rien n’est ajouté, et « oui » l’arrête', async () => {
      const { jarvis, out, restent } = await demande(['mets un minuteur de 10 minutes'], 'Tu veux que j’arrête le minuteur ?');
      expect(out.reply).toBe('Tu veux que j’arrête le minuteur ?');
      await jarvis.say('oui');
      expect(await restent()).toEqual([]);
    });
    it('le modèle répond à côté par une autre question : le minuteur n’est pas oublié', async () => {
      const { out } = await demande(['mets un minuteur de 10 minutes'], 'Tu veux une idée de dessert ?', 'le gratin est cuit');
      expect(out.reply).toBe('Tu veux une idée de dessert ? Le minuteur de 10 minutes tourne toujours. Dis « arrête le minuteur » pour l’arrêter.');
    });
    it('« oui » à la question du modèle ne touche pas au minuteur', async () => {
      const { jarvis, restent } = await demande(['mets un minuteur de 10 minutes'], 'Tu veux une idée de dessert ?', 'le gratin est cuit');
      await jarvis.say('oui');
      expect(await restent()).toHaveLength(1);
    });
    // Relecture, 30/12 : une question posée à tort faisait d'un « ok » dit pour autre chose l'arrêt du minuteur.
    it.each([
      ['on a mangé des biscuits', 'Miam.', 'exactement'],
      ['le circuit est tout neuf', 'Il doit être rapide.', 'ok'],
      ['je suis prêt pour la réunion', 'Parfait.', 'ok'],
      ['le rôti n’est pas encore cuit', 'D’accord.', 'oui'],
      ['il neige depuis hier', 'Oui, il fait froid.', 'carrément'],
    ])('« %s » ne dit pas que c’est fini : rien n’est demandé, « %s », puis « %s » n’arrête rien', async (phrase, reponse, suite) => {
      const { jarvis, out, restent } = await demande(['mets un minuteur de 10 minutes'], reponse, phrase);
      expect(out.reply).not.toContain('Je l’arrête ?');
      await jarvis.say(suite);
      expect(await restent()).toHaveLength(1);
    });
    it.each(['Il reste beaucoup de temps au minuteur, autre chose ?', 'Je n’arrête pas le minuteur, c’est ça ?', 'J’arrête le minuteur ou je le prolonge ?'])('le modèle demande « %s » : « oui » n’arrête rien', async (reponse) => {
      const { jarvis, restent } = await demande(['mets un minuteur de 10 minutes'], reponse, 'le gratin est cuit');
      await jarvis.say('oui');
      expect(await restent()).toHaveLength(1);
    });
    it('une question du modèle qui n’a rien à voir, sans rien de fini : elle sort seule', async () => {
      const { out } = await demande(['mets un minuteur de 10 minutes'], 'Et toi, tu préfères la mer ?', 'j’aime la montagne');
      expect(out.reply).toBe('Et toi, tu préfères la mer ?');
    });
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
