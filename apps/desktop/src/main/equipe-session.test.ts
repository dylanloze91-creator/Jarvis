import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** Piloter l'équipe en parlant (carte 11a) dans la vraie session. Faux dépôt, faux modèles, vrais fichiers ; questions inventées. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-equipe-session-'));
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
const { IdeesService, FICHIER_EQUIPE } = await import('./idees/service.js');
const { EquipeService } = await import('./equipe/service.js');
const { BoiteEquipe, DOSSIER_MOTS } = await import('./equipe/boite.js');

const SCRIPT = join(__dirname, '../../../../equipe/messages.mjs');
const JOUR = new Date();
const ligne = (texte: string): string => `- ${JOUR.getDate()}/${JOUR.getMonth() + 1}, ${JOUR.getHours()} h ${String(JOUR.getMinutes()).padStart(2, '0')} (senior) : ${texte}`;
const carte = (id: string, statut: string, titre: string, journal = '') => core.readTeamCard(`${id}-x.md`, `---\nstatut: ${statut}\npour: senior\n---\n# ${id} — ${titre}\n${journal}`)!;
const CARTES = [
  carte('01', 'validee', 'Les rappels'),
  carte('02', 'en-cours', 'Le minuteur', ligne('prise.')),
  carte('04', 'attend-dylan', 'Le tri', ligne('**Attend Dylan** : je garde le tri par date ?')),
  carte('05', 'attend-dylan', 'Le site', ligne('**Attend Dylan** : je peux publier la page ?')),
];

let n = 0;
async function start(options: TalkOptions & { sansEquipe?: boolean; cartes?: typeof CARTES } = {}) {
  const base = join(root, `monde-${(n += 1)}`);
  const dossier = join(base, 'donnees');
  if (!options.sansEquipe) mkdirSync(dossier, { recursive: true });
  const monde = { now: Date.now(), enLigne: true, lectures: 0, cartes: options.cartes ?? CARTES, attendre: null as Promise<void> | null };
  const chez = () => (options.sansEquipe ? null : dossier);
  const idees = new IdeesService({ dir: () => join(base, 'idees'), teamDir: chez });
  const equipe = new EquipeService({
    dossier: chez,
    boite: new BoiteEquipe(chez),
    read: async () => {
      monde.lectures += 1;
      await monde.attendre;
      if (!monde.enLigne) throw new Error('hors ligne');
      return { commit: 'a'.repeat(40), reportAt: monde.now, report: core.readTeamReport(''), cards: monde.cartes };
    },
    idee: (texte) => idees.pourLEquipe(texte),
    now: () => monde.now,
  });
  const jarvis = await talk(core, ChatSession, { ...options, deps: { idees: { answer: (said, ok) => idees.answer(said, ok) }, equipe, ...options.deps } });
  const mots = () => {
    try {
      return readdirSync(join(dossier, DOSSIER_MOTS)).filter((nom) => nom.startsWith('mot-')).sort().map((nom) => core.motSchema.parse(JSON.parse(readFileSync(join(dossier, DOSSIER_MOTS, nom), 'utf8'))));
    } catch {
      return [];
    }
  };
  /** Ce que fait un agent entre deux étapes. */
  const agent = (poste: string, ...plus: string[]) => execFileSync(process.execPath, [SCRIPT, poste, '--dossier', dossier, ...plus], { encoding: 'utf8' });
  return { ...jarvis, equipe, idees, monde, mots, agent, dossier };
}
const PENSE = { brain: ['conversation', 'conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Oui ?' }, { say: 'Oui ?' }, { say: 'Oui ?' }] } } satisfies TalkOptions;
const ENCEINTE = { place: { kind: 'enceinte' as const, name: 'chambre' }, source: 'voice' as const };

describe('« où en est l’équipe ? »', () => {
  it('trois phrases, sans modèle ni outil ; GitHub n’est relu qu’une minute plus tard', async () => {
    const jarvis = await start();
    const out = await jarvis.say('Jarvis, où en est l’équipe ?');
    expect(out.reply).toMatch(/^Fini : 1 tâche sur 4\. En cours, aux nouvelles de .+ : « Le minuteur »\. 2 questions t’attendent/);
    expect([out.who, out.calls, out.cards]).toEqual([[], [], []]);
    expect(out.of('route').at(-1)).toMatchObject({ label: 'L’équipe' });
    await jarvis.say('où en est l’équipe');
    expect(jarvis.monde.lectures).toBe(1);
    jarvis.monde.now += 61_000;
    await jarvis.say('où en est l’équipe');
    expect(jarvis.monde.lectures).toBe(2);
  });

  it('hors ligne : dit, et ce qui a été lu avant est daté', async () => {
    const jarvis = await start();
    jarvis.monde.enLigne = false;
    expect((await jarvis.say('où en est l’équipe ?')).reply).toContain('GitHub ne répond pas');
    jarvis.monde.enLigne = true;
    await jarvis.say('où en est l’équipe ?');
    jarvis.monde.enLigne = false;
    jarvis.monde.now += 61_000;
    expect((await jarvis.say('où en est l’équipe ?')).reply).toMatch(/^GitHub ne répond pas : voici ce que j’ai lu à .+ Fini : 1/);
  });

  it('pas d’équipe sur ce PC, ou pas de chef d’orchestre : la phrase suit son chemin d’avant', async () => {
    const ailleurs = await start({ ...PENSE, sansEquipe: true });
    expect((await ailleurs.say('où en est l’équipe ?')).who.length).toBeGreaterThan(0);
    const simple = await start({ orchestra: false });
    expect((await simple.say('où en est l’équipe ?')).who).toEqual(['chat']);
    expect(ailleurs.monde.lectures + simple.monde.lectures).toBe(0);
  });
});

describe('« qu’est-ce qui m’attend ? », et sa réponse', () => {
  it('une question à la fois ; la réponse est gardée mot pour mot et arrive aux deux agents', async () => {
    const jarvis = await start();
    const un = await jarvis.say('Qu’est-ce qui m’attend ?');
    expect(un.reply).toMatch(/^2 choses t’attendent\. La première, du senior, pour « Le tri » : Je garde le tri par date \?/);
    const doute = await jarvis.say('oui, mais garde aussi le nom');
    expect(doute.reply).toBe('Je note « oui, mais garde aussi le nom » comme réponse pour « Le tri » ? Dis « oui » ou « non ».');
    expect(jarvis.mots()).toEqual([]);
    const deux = await jarvis.say('oui');
    expect(deux.reply).toContain('J’ai noté « oui, mais garde aussi le nom » pour « Le tri ».');
    expect(deux.reply).toContain('La dernière, du senior, pour « Le site » : Je peux publier la page ?');
    expect(deux.reply).toContain('Pour ça, il faudra aussi l’écrire toi-même');
    const trois = await jarvis.say('oui');
    expect(trois.reply).toBe('J’ai noté oui pour « Le site ». Ça ne suffit pas pour ce genre de chose : écris-le aussi dans la session de l’agent. C’était la dernière.');
    expect([...un.who, ...deux.who, ...trois.who, ...un.calls, ...deux.calls, ...trois.calls]).toEqual([]);
    expect(jarvis.mots()).toMatchObject([
      { sorte: 'reponse', sens: 'oui', dit: 'oui, mais garde aussi le nom', question: { carte: '04', texte: 'Je garde le tri par date ?'.replace('Je', 'je') }, aRedire: false },
      { sorte: 'reponse', sens: 'oui', dit: 'oui', question: { carte: '05' }, aRedire: true },
    ]);
    // Déjà répondu, pas encore lu : ni redemandé, ni dit reçu.
    expect((await jarvis.say('qu’est-ce qui m’attend ?')).reply).toContain('Tu as déjà répondu à 2 questions ; ce n’est pas encore lu');
    for (const poste of ['senior', 'testeur']) {
      const lu = jarvis.agent(poste);
      expect(lu).toContain('réponse de Dylan à la carte 04 : « oui, mais garde aussi le nom »');
      expect(lu).toContain('ne vaut pas accord');
      expect(jarvis.agent(poste)).toContain('Aucun mot neuf');
    }
    expect((await jarvis.say('qu’est-ce qui m’attend ?')).reply).toContain('et c’est lu');
  });

  it('un « oui » sans question en attente n’accorde rien', async () => {
    const jarvis = await start(PENSE);
    expect((await jarvis.say('oui')).reply).not.toContain('noté');
    await jarvis.say('où en est l’équipe ?');
    expect((await jarvis.say('oui')).reply).not.toContain('noté');
    expect(jarvis.mots()).toEqual([]);
  });

  it('une autre phrase, un autre appareil, une autre discussion ou dix minutes : la question ne vaut plus', async () => {
    const jarvis = await start({ brain: Array(9).fill('conversation'), scripts: { CONVERSATION: Array(9).fill({ say: 'D’accord.' }) } });
    const demande = () => jarvis.say('qu’est-ce qui m’attend ?');
    await demande();
    await jarvis.say('raconte-moi une blague');
    await jarvis.say('oui');
    await demande();
    await jarvis.say('oui', { place: { kind: 'telephone' } });
    await demande();
    await jarvis.say('oui', { conversationId: null });
    await demande();
    jarvis.monde.now += 11 * 60_000;
    await jarvis.say('oui');
    expect(jarvis.mots()).toEqual([]);
    // Le même « oui », juste après la question : l'essai ne passe pas à vide.
    await demande();
    await jarvis.say('oui');
    expect(jarvis.mots()).toHaveLength(1);
  });

  it('« oui, mets un minuteur » est un ordre pour Jarvis, pas une réponse', async () => {
    const jarvis = await start(PENSE);
    await jarvis.say('qu’est-ce qui m’attend ?');
    await jarvis.say('oui, mets un minuteur de dix minutes');
    expect(jarvis.mots()).toEqual([]);
  });

  it('« plus tard » est gardé, et la question revient après les autres', async () => {
    const jarvis = await start();
    await jarvis.say('qu’est-ce qui m’attend ?');
    expect((await jarvis.say('plus tard')).reply).toContain('J’ai noté plus tard pour « Le tri ». La dernière');
    expect((await jarvis.say('laisse tomber')).reply).toContain('je n’ai rien noté');
    expect(jarvis.mots().map((mot) => mot.sens)).toEqual(['plus-tard']);
    expect((await jarvis.say('qu’est-ce qui m’attend ?')).reply).toMatch(/^2 choses t’attendent\. La première, du senior, pour « Le site »/);
  });

  it('le dossier ne s’écrit pas : l’échec est dit, jamais « noté »', async () => {
    const jarvis = await start();
    writeFileSync(join(jarvis.dossier, DOSSIER_MOTS), 'pas un dossier');
    await jarvis.say('qu’est-ce qui m’attend ?');
    expect((await jarvis.say('oui')).reply).toContain('rien n’est noté');
  });

  it('rien ne l’attend dans l’équipe : les nouvelles de Jarvis suivent, comme avant', async () => {
    const initiative = { on: () => true, asking: () => false, reply: () => null, answer: async () => 'Une impression est finie.', after: async () => null, workDone: () => undefined };
    const jarvis = await start({ cartes: CARTES.slice(0, 2), deps: { initiative: initiative as never } });
    expect((await jarvis.say('qu’est-ce qui m’attend ?')).reply).toBe('L’équipe n’attend rien de toi. Une impression est finie.');
  });

  it('à la voix, sans redire « Jarvis », la réponse est pour lui et aucun modèle n’en juge', async () => {
    const jarvis = await start({ settings: { voice: { addresseeCheck: true } } });
    await jarvis.say('qu’est-ce qui m’attend ?', { source: 'voice' });
    const out = await jarvis.say('non', { source: 'voice', followUp: true });
    expect(out.who).toEqual([]);
    expect(jarvis.mots()).toMatchObject([{ sens: 'non', dit: 'non' }]);
  });

  describe('un « oui » dit à autre chose n’accorde rien', () => {
    it('la question est arrivée après coup : il était déjà passé à autre chose', async () => {
      const jarvis = await start(PENSE);
      let finir = (): void => undefined;
      jarvis.monde.attendre = new Promise((resolve) => (finir = resolve));
      const lente = jarvis.say('qu’est-ce qui m’attend ?');
      await vi.waitFor(() => expect(jarvis.monde.lectures).toBe(1));
      await jarvis.say('raconte-moi une blague');
      finir();
      await lente;
      await jarvis.say('oui');
      expect(jarvis.mots()).toEqual([]);
    });

    it('la question était une étape, une autre l’a suivie', async () => {
      const jarvis = await start(PENSE);
      await jarvis.say('dis-moi ce qui m’attend dans l’équipe puis monte le volume à 40');
      await jarvis.say('oui');
      expect(jarvis.mots()).toEqual([]);
    });

    it('un plan en pause s’arrête : le « oui » d’après ne le relance pas', async () => {
      const jarvis = await start({ brain: Array(9).fill('conversation'), scripts: { CONVERSATION: Array(9).fill({ say: 'Oui ?' }) } });
      expect((await jarvis.say('ouvre Word puis ouvre Excel puis monte le volume puis ouvre Discord puis ouvre Paint')).reply).toContain('?');
      await jarvis.say('où en est l’équipe ?');
      expect((await jarvis.say('oui')).calls).toEqual([]);
    });

    it('une sonnerie : « stop » et « ok » sont pour elle', async () => {
      const faits: string[] = [];
      const pensebete = { context: async () => ({ lists: [], notes: [], ringing: true }), act: async (action: { type: string }) => (faits.push(action.type), { reply: 'Arrêté.', ok: true }) };
      const jarvis = await start({ ...PENSE, deps: { pensebete: pensebete as never } });
      for (const dit of ['stop', 'ok']) {
        await jarvis.say('qu’est-ce qui m’attend ?');
        await jarvis.say(dit);
      }
      expect(faits).toEqual(['reminder-ack', 'reminder-ack']);
      expect(jarvis.mots()).toEqual([]);
    });
  });
});

describe('depuis une enceinte', () => {
  it('l’état et la question se disent, une idée se garde ; ni réponse, ni ordre', async () => {
    const jarvis = await start(PENSE);
    expect((await jarvis.say('où en est l’équipe ?', ENCEINTE)).reply).toContain('Le minuteur');
    expect((await jarvis.say('qu’est-ce qui m’attend ?', ENCEINTE)).reply).toContain('passe par le PC ou le téléphone');
    await jarvis.say('oui', ENCEINTE);
    expect((await jarvis.say('dis au testeur de lâcher la carte graphique', ENCEINTE)).reply).toContain('passe par le PC ou le téléphone');
    expect(jarvis.mots()).toEqual([]);
    expect((await jarvis.say('ajoute ça aux tâches : un bouton rouge', ENCEINTE)).reply).toBe('C’est gardé dans tes idées, et donné à l’équipe.');
  });
});

describe('les ordres et les idées', () => {
  it('un ordre entier est laissé au bon agent, et « lu » n’est dit que sur son reçu', async () => {
    const jarvis = await start();
    const out = await jarvis.say('Dis au testeur de lâcher la carte graphique et de fermer Strata');
    expect(out.reply).toContain('C’est laissé au testeur : « lâcher la carte graphique et de fermer Strata ». Il le lira entre deux étapes');
    expect([...out.who, ...out.calls]).toEqual([]);
    expect(jarvis.mots()).toMatchObject([{ sorte: 'mot', pour: ['testeur'], aRedire: false }]);
    expect((await jarvis.say('il l’a lu ?')).reply).toContain('n’est pas encore lu par le testeur');
    expect(jarvis.agent('senior')).toContain('Aucun mot neuf');
    expect(jarvis.agent('testeur', '--voir')).toContain('lâcher la carte graphique');
    expect((await jarvis.say('il l’a lu ?')).reply).toContain('n’est pas encore lu');
    jarvis.agent('testeur');
    await jarvis.say('dis au senior de finir le tri');
    expect((await jarvis.say('est-ce que le testeur a lu mon message ?')).reply).toContain('est lu par le testeur');
  });

  it('pause, puis reprenez : redit à chaque lecture tant que ça dure', async () => {
    const jarvis = await start();
    expect((await jarvis.say('l’équipe, pause')).reply).toContain('au senior et aux deux testeurs : « faire une pause »');
    expect(jarvis.agent('senior')).toContain('EN PAUSE');
    expect(jarvis.agent('senior')).toMatch(/Aucun mot neuf[\s\S]*EN PAUSE/);
    expect((await jarvis.say('où en est l’équipe ?')).reply).toMatch(/^Tu as mis l’équipe en pause/);
    jarvis.monde.now += 1_000;
    expect((await jarvis.say('reprenez')).reply).toContain('« reprendre »');
    for (const poste of ['senior', 'testeur']) expect(jarvis.agent(poste)).not.toContain('EN PAUSE');
  });

  it('un agent du cloud ne lit pas ce PC : c’est dit, et rien n’est laissé', async () => {
    const jarvis = await start();
    expect((await jarvis.say('dis au vérificateur de reprendre la 04')).reply).toContain('travaille dans le cloud');
    expect(jarvis.mots()).toEqual([]);
  });

  it('« dis au senior de publier » : laissé, avec l’avertissement des deux côtés', async () => {
    const jarvis = await start();
    expect((await jarvis.say('dis au senior de publier la version')).reply).toContain('il lui faut aussi ton oui écrit dans sa session');
    expect(jarvis.agent('senior')).toContain('ne vaut pas accord');
  });

  it('une idée pour l’équipe : gardée, donnée, et la liste de l’utilisateur n’y gagne rien', async () => {
    const jarvis = await start();
    const out = await jarvis.say('Ajoute ça aux tâches : un bouton rouge et un vert');
    expect(out.reply).toBe('C’est gardé dans tes idées, et donné à l’équipe.');
    expect([...out.who, ...out.calls]).toEqual([]);
    expect(JSON.parse(readFileSync(join(jarvis.dossier, FICHIER_EQUIPE), 'utf8'))).toMatchObject([{ texte: 'un bouton rouge et un vert' }]);
    expect((await jarvis.idees.toutes()).map((one) => one.etat)).toEqual(['passee']);
  });
});
