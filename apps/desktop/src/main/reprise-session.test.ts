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

  // La seule porte (`noRules`) : chaque famille de règles sans modèle, avec une phrase où l'on se reprend.
  // Aucune n'agit : pas d'outil avant le modèle, rien d'écrit. Une règle nouvelle s'ajoute à cette liste.
  it.each([
    ['souvenir', 'je m’appelle Alice, non, Alix'],
    ['souvenir', 'j’habite à Lyon, enfin non, à Nantes'],
    ['météo lue d’office', 'quel temps fait-il à Lyon, non, à Nantes'],
    ['bourse', 'quel est le cours de Airbus, non, de Nvidia'],
    ['note', 'note que le code du garage est bleu, enfin non, rouge'],
    ['minuteur', 'mets un minuteur de 10 minutes pour les 2 œufs, en fait 12'],
    ['réveil', 'mets un réveil à 6 heures trente, non, 7'],
    ['liste', 'ajoute des pommes à ma liste de courses, non, des poires'],
    ['musique', 'mets du jazz, en fait du rock'],
    ['musique', 'mets du métal, de la soul plutôt'],
    ['ordre direct', 'ouvre Chrome, non, Firefox'],
    ['dossier', 'crée un dossier Photos, euh, Images'],
    ['calcul', 'combien font 12 fois 3, non, 12 fois 4'],
    ['heure', 'quelle heure est-il à Tokyo, non, à Lima'],
    ['plan en étapes', 'mets du jazz, non, mets du rock'],
  ])('%s : « %s » — rien n’agit avant un modèle', async (_famille, dit) => {
    const service = daily();
    const ecrits: string[] = [];
    const tout = Object.fromEntries(['QUOTIDIEN', 'MUSIQUE', 'PC', 'FICHIERS', 'INTERNET', 'CONVERSATION', 'MEMOIRE', 'IMAGES', 'CODE'].map((team) => [team, [{ say: 'Compris.' }]]));
    const jarvis = await talk(core, ChatSession, {
      brain: ['conversation'],
      scripts: tout,
      deps: {
        pensebete: service,
        // Ce que la session appelle vraiment pour écrire une fiche avant le modèle (`turnContext`).
        knowledge: { indexConversation: async () => 0, applyLearning: async () => (ecrits.push('fiche écrite'), null) } as never,
        bourse: { answer: async () => (ecrits.push('bourse'), null) },
      },
    });
    const out = await jarvis.say(dit);
    expect(out.calls, 'aucun outil').toEqual([]);
    expect(out.who.length, 'un modèle a lu la phrase').toBeGreaterThan(0);
    expect(out.requests.at(-1)!.messages.at(-1)!.content).toBe(dit);
    expect(ecrits).toEqual([]);
    const etat = await service.snapshot();
    expect([etat.reminders.length, etat.lists.flatMap((one) => one.open).length]).toEqual([0, 0]);
    expect((await service.context()).notes).toEqual([]);
  });

  it('Imager dessine la phrase mot pour mot : une reprise y est redemandée, rien n’est dessiné', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['images'], scripts: { IMAGES: [{ say: 'Voilà.' }] } });
    const out = await jarvis.say('dessine un chat, non, un chien');
    expect(out.calls).toEqual([]);
    expect(out.who).toEqual([]);
    expect(out.reply).toBe(core.REPRISE_A_REDIRE);
  });

  it('le modèle veut tout annuler après « non, pas la peine en fait » : refusé, les rappels déjà posés restent (testeur)', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, {
      deps: { pensebete: service },
      brain: ['quotidien'],
      scripts: { QUOTIDIEN: [{ call: { name: 'rappels_annuler', arguments: { tous: true } } }, { say: 'D’accord, je ne pose rien.' }] },
    });
    await jarvis.say('mets un réveil à 7 heures');
    await jarvis.say('rappelle-moi à 18 heures de sortir le linge');
    expect((await service.snapshot()).reminders).toHaveLength(2);
    // « …, non, laisse tomber » tout court est maintenant une règle sans modèle (essai plus bas) : ici, une reprise que le modèle lit.
    const out = await jarvis.say('pose un minuteur de 7 minutes, non, pas la peine en fait');
    // L'appel est arrêté avant l'outil : il n'a rien exécuté, et l'équipe a reparlé après le refus.
    expect(out.calls).toEqual([]);
    expect(out.who).toEqual(['QUOTIDIEN', 'QUOTIDIEN']);
    expect((await service.snapshot()).reminders).toHaveLength(2);
    expect(out.reply).not.toMatch(/annulé/u);
  });

  it('le modèle ajoute « demain » que personne n’a dit : refusé, puis posé aujourd’hui avec les mots dits (testeur)', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, {
      deps: { pensebete: service },
      brain: ['quotidien'],
      scripts: {
        QUOTIDIEN: [
          { call: { name: 'rappels_creer', arguments: { type: 'rappel', quand: 'demain à 16 h 30', texte: 'passer prendre Zoé' } } },
          { call: { name: 'rappels_creer', arguments: { type: 'rappel', quand: 'à 16 h 30', texte: 'passer prendre Zoé' } } },
          { say: 'C’est posé pour 16 h 30.' },
        ],
      },
    });
    const out = await jarvis.say('rappelle-moi à 16 heures de passer prendre Zoé, non, 16 heures 30');
    // Seul le second appel arrive à l'outil (les outils de cet essai sont simulés).
    expect(out.calls).toEqual([{ name: 'rappels_creer', arguments: { type: 'rappel', quand: 'à 16 h 30', texte: 'passer prendre Zoé' } }]);
    // Et le vrai carnet, sans jour, choisit aujourd'hui quand l'heure est à venir (il est 14 h).
    await service.act({ type: 'reminder-create', kind: 'rappel', when: 'à 16 h 30', text: 'passer prendre Zoé' });
    const poses = (await service.snapshot()).reminders;
    expect(poses).toHaveLength(1);
    expect(poses[0]!.dueAt - START).toBe(150 * 60_000);
  });

  it('la réponse à une question de Jarvis : la valeur dite en dernier', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('mets un minuteur');
    const out = await jarvis.say('10 minutes, non, 12');
    expect(out.who).toEqual([]);
    const poses = (await service.snapshot()).reminders;
    expect(poses).toHaveLength(1);
    expect(poses[0]!.dueAt - START).toBe(12 * 60_000);
    expect(poses[0]!.text).toBe('');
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

describe('une lecture du moment où l’on se reprend : jamais de réponse sans relevé (mesuré par le testeur)', () => {
  const TEAMS = ['QUOTIDIEN', 'MUSIQUE', 'PC', 'FICHIERS', 'INTERNET', 'CONVERSATION', 'MEMOIRE', 'IMAGES', 'CODE'];
  const DE_TETE = '**Tours, demain** : -4 °C, neige légère le matin, puis des éclaircies.';
  it('la météo écrite de tête deux fois : rien n’en sort, la phrase honnête à la place', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['web'], scripts: Object.fromEntries(TEAMS.map((one) => [one, [{ say: DE_TETE }, { say: DE_TETE }]])) });
    const out = await jarvis.say('quel temps à Reims demain, non, à Tours ?');
    expect(out.reply).toBe(core.NOT_READ_REPLY);
    // La relance dit de lire, avec la valeur dite en dernier.
    expect(JSON.stringify(out.requests.at(-1))).toContain('dite en dernier');
  });
  it('une question en retour sort telle quelle', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['web'], scripts: Object.fromEntries(TEAMS.map((one) => [one, [{ say: 'Pour Reims ou pour Tours ?' }]])) });
    expect((await jarvis.say('quel temps à Reims demain, non, à Tours ?')).reply).toBe('Pour Reims ou pour Tours ?');
  });
  it('sans reprise, rien ne change : la lecture d’office d’avant', async () => {
    const jarvis = await talk(core, ChatSession, { brain: ['web'], scripts: Object.fromEntries(TEAMS.map((one) => [one, [{ say: 'Voilà.' }]])) });
    const out = await jarvis.say('quel temps à Tours demain ?');
    expect(out.reply).not.toBe(core.NOT_READ_REPLY);
  });
});

describe('la phrase finit par une annulation nette : rien n’est fait, aucun modèle (mesuré par le testeur)', () => {
  it('« ajoute du thé à ma liste de courses, non rien, laisse »', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, scripts: { QUOTIDIEN: [{ say: 'Ajouté.' }] } });
    const out = await jarvis.say('ajoute du thé à ma liste de courses, non rien, laisse');
    expect(out.reply).toBe(core.REPRISE_ANNULEE);
    expect(out.who).toEqual([]);
    expect(out.calls).toEqual([]);
    expect((await service.snapshot()).lists.flatMap((one) => one.open)).toEqual([]);
  });
});

describe('« A et non B » (carte 04q) : le réveil est posé à A, sans modèle, et celui d’avant reste', () => {
  it('« mets un réveil à 7 heures 5 et non 7 heures 50 », un réveil déjà posé', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    await jarvis.say('mets un réveil à 6 heures 10');
    const out = await jarvis.say('mets un réveil à 7 heures 5 et non 7 heures 50');
    expect(out.who).toEqual([]);
    expect((await service.snapshot()).reminders.map((one) => one.label.replace(/ \(.*$/, '')).sort()).toEqual(['réveil demain à 6 h 10', 'réveil demain à 7 h 05']);
  });
  // Vérificateur, 30/12 : le jour dit après la valeur écartée n'est plus perdu.
  it('« mets un réveil à 15 heures et non 16 après-demain » : posé après-demain, pas le premier 15 heures venu', async () => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    const out = await jarvis.say('mets un réveil à 15 heures et non 16 après-demain');
    expect(out.who).toEqual([]);
    const labels = (await service.snapshot()).reminders.map((one) => one.label);
    expect(labels).toHaveLength(1);
    expect(labels[0]).toMatch(/15 h/);
    expect(labels[0]).not.toMatch(/aujourd|demain à 15 h/);
  });
  // Deuxième renvoi : les minutes de l'heure écartée se collaient à l'heure gardée, ou devenaient le nom du réveil.
  // Troisième renvoi : en lettres, elles étaient posées sans un mot. Maintenant le modèle lit la phrase, rien n'est posé d'office.
  it.each(['mets un réveil à 6 heures et non 9 heures vingt lundi', 'rappelle-moi à 6 heures et non 9 heures dix de vider la machine', 'mets un minuteur de 4 minutes et non 5 minutes vingt', 'mets un réveil à 9 heures et non 4 heures de l’après-midi'])('« %s » : aucune règle ne pose rien', async (dit) => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service }, scripts: { QUOTIDIEN: [{ say: 'À quelle heure ?' }] } });
    expect((await jarvis.say(dit)).who).toContain('QUOTIDIEN');
    expect((await service.snapshot()).reminders).toEqual([]);
  });
  it.each([
    ['mets un réveil à 17h et non 18h40', 'réveil à 17 h'],
    ['mets un réveil à 6h10 et non 6h50', 'réveil demain à 6 h 10'],
    ['mets un réveil à 6 heures et non 9 heures et demie', 'réveil demain à 6 h'],
  ])('« %s » : la bonne heure, et rien d’autre dans son nom', async (dit, attendu) => {
    const service = daily();
    const jarvis = await talk(core, ChatSession, { deps: { pensebete: service } });
    expect((await jarvis.say(dit)).who).toEqual([]);
    expect((await service.snapshot()).reminders.map((one) => one.label.replace(/ \(dans.*$/, ''))).toEqual([attendu]);
  });
});
