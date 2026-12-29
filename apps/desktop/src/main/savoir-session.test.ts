import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { talk, type Step, type TalkOptions } from './conversation.testkit.js';

/** La recherche vérifiée (carte 10, morceau 2) dans la vraie session. Faux web, faux modèle ; pages et chiffres inventés. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-savoir-session-'));
afterAll(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

vi.mock('electron', () => ({
  app: { getPath: () => root, getVersion: () => '5.0.84', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { ChatSession } = await import('./session.js');
const { SavoirStore } = await import('./savoir/store.js');
const { SavoirDiscussion } = await import('./savoir/discussion.js');

const QUESTION = 'Quel couple pour un servomoteur EX996R ?';
const LIGNE = 'Le servomoteur EX996R fournit un couple de 11 kg·cm sous 6 V.';
const URL_PAGE = 'https://boutique.test/ex996r';
const BONNE: Step = { say: '{"bonne":true}' };
const reponse = (texte: string): Step => ({ say: JSON.stringify({ trouve: true, reponse: texte, preuves: [{ page: 1, extrait: LIGNE }] }) });

async function start(steps: Step[], options: TalkOptions & { enabled?: boolean } = {}) {
  const lues: string[] = [];
  const jarvis = await talk(core, ChatSession, {
    ...options,
    scripts: { chat: steps, ...options.scripts },
    settings: { orchestra: { enabled: true, brain: 'qwen2.5:7b', cerveau: 'qwen4' }, ...(options.enabled === false ? {} : { savoir: { enabled: true } }), ...options.settings },
    deps: {
      savoir: {
        chercher: async () => [URL_PAGE],
        lire: async (url) => (lues.push(url), { texte: `Servomoteur EX996R (page inventée)\n${LIGNE}\nMoteur et capteur compris, pour robot.` }),
      },
      ...options.deps,
    },
  });
  return { ...jarvis, lues };
}

describe('la recherche vérifiée', () => {
  it('une lecture par la tête, une contre-lecture, la réponse prouvée et ses sources', async () => {
    const jarvis = await start([reponse('Il donne 11 kg·cm sous 6 V.'), BONNE]);
    const out = await jarvis.say(QUESTION);
    expect(out.who).toEqual(['chat', 'chat']);
    expect(out.reply).toContain('11 kg·cm');
    expect(out.reply).toContain(URL_PAGE);
    expect(out.of('route').at(-1)).toMatchObject({ team: 'web', label: 'Recherche vérifiée' });
    expect(out.of('waiting').map((event) => event.message)[0]).toContain('Je cherche sur Internet');
  });

  it('un chiffre inventé n’est jamais dit', async () => {
    const jarvis = await start([reponse('Il donne 25 kg·cm.'), reponse('Il donne 25 kg·cm.')]);
    const out = await jarvis.say(QUESTION);
    // Sans les sources : leur date porte l'heure (« 08:25 »).
    expect(out.reply.split('\n\nSources')[0]).not.toContain('25');
    expect(out.reply).toContain('rien trouvé de sûr');
  });

  it('à la voix, la consigne demande une réponse courte', async () => {
    const jarvis = await start([reponse('Il donne 11 kg·cm sous 6 V.'), BONNE]);
    expect((await jarvis.say(QUESTION, { source: 'voice' })).requests[0]!.system).toContain('voix haute');
  });

  it('réglage absent, ou sans chef d’orchestre : rien n’est cherché, le chemin d’avant', async () => {
    const eteint = await start([], { enabled: false });
    expect((await eteint.say(QUESTION)).of('route').at(-1)?.label).not.toBe('Recherche vérifiée');
    const sans = await start([], { settings: { orchestra: undefined } });
    await sans.say(QUESTION);
    expect([eteint.lues, sans.lues]).toEqual([[], []]);
  });

  it('une pièce qu’aucune liste ne connaît est cherchée', async () => {
    const jarvis = await start([{ say: '{"trouve":false}' }]);
    expect((await jarvis.say('Quel courant de drain maximum pour un ZRFZ44N ?')).of('route').at(-1)?.label).toBe('Recherche vérifiée');
  });

  it.each([
    'Combien de mémoire flash dans un ESP8266 ESP-12F ?',
    'Quel est l’angle de pas d’un moteur 28BYJ-48 ?',
    'Une vis M3, on perce à combien avant de tarauder ?',
    'Quel est le diamètre intérieur d’un roulement 608 ?',
    'Un condensateur marqué 104, ça fait combien ?',
    'À quelle température ramollit le PLA ?',
  ])('examen du 29 décembre, cherchée et non répondue de mémoire : %s', async (phrase) => {
    const jarvis = await start([{ say: '{"trouve":false}' }]);
    expect((await jarvis.say(phrase)).of('route').at(-1)?.label).toBe('Recherche vérifiée');
  });

  it('un trajet en voiture garde son chemin', async () => {
    const jarvis = await start([]);
    expect((await jarvis.say('combien de temps pour aller à Lyon en voiture')).of('route').at(-1)?.label).not.toBe('Recherche vérifiée');
    expect(jarvis.lues).toEqual([]);
  });

  it('une valeur technique répondue sans recherche est dite « de mémoire », à l’écran et dans la discussion', async () => {
    const phrase = 'Le ZX4056, ça tient bien la charge en général ?';
    for (const [dit, appris, note] of [
      ['Il charge à 2 A.', '', true],
      ['Oui, sans souci.', '', false],
      ['Oui, 2 A comme tu dis.', 'Sur ma fiche je lis 2 A pour le ZX4056.', false],
    ] as const) {
      const jarvis = await start([], { brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [...(appris ? [{ say: 'Noté.' }] : []), { say: dit }] } });
      if (appris) await jarvis.say(appris);
      const out = await jarvis.say(phrase);
      expect(out.reply).toContain(dit);
      expect(out.reply.includes(core.DE_MEMOIRE)).toBe(note);
      expect(out.of('done').at(-1)!.messages.at(-1)!.content.includes(core.DE_MEMOIRE)).toBe(note);
    }
  });

  it('question que rien ne reconnaît : une valeur technique est quand même signalée, un nombre banal non', async () => {
    for (const [phrase, dit, note] of [
      ['La puce des vieilles clés, elle garde combien ?', 'Environ 512 Mo.', true],
      ['Combien de joueurs dans une équipe de foot ?', 'Il y a 11 joueurs.', false],
    ] as const) {
      const jarvis = await start([], { brain: ['conversation'], scripts: { CONVERSATION: [{ say: dit }] } });
      expect((await jarvis.say(phrase)).reply.includes(core.DE_MEMOIRE)).toBe(note);
    }
  });

  it('un retour sur une question de pneus : la pression donnée porte la mention, pas celle qu’il vient de dire', async () => {
    for (const [phrase, note] of [['bon et alors, tu en penses quoi', true], ['je les ai gonflés à 2,3 bars', false]] as const) {
      const jarvis = await start([{ say: '{"trouve":false}' }], { brain: ['conversation'], scripts: { CONVERSATION: [{ say: 'Autour de 2,3 bars.' }] } });
      await jarvis.say('Quelle pression pour les pneus d’une Exemplar Zita 2016 ?');
      const out = await jarvis.say(phrase);
      expect(out.reply).toContain('2,3 bars');
      expect(out.reply.includes(core.DE_MEMOIRE), phrase).toBe(note);
    }
  });

  it('le moteur choisi refuse : dit une fois, et à chaque recherche qui ne trouve rien', async () => {
    const refus = 'Tavily, ton moteur de recherche, ne répond pas (quota ou fréquence dépassés).';
    const jarvis = await start([reponse('Il donne 11 kg·cm sous 6 V.'), BONNE, reponse('Il donne 11 kg·cm sous 6 V.'), BONNE, { say: '{"trouve":false}' }], {
      deps: { savoir: { chercher: async () => [URL_PAGE], lire: async () => ({ texte: `Servomoteur EX996R\n${LIGNE}\nMoteur, robot.` }), refusMoteur: () => refus } },
    });
    const dits: boolean[] = [];
    for (let i = 0; i < 3; i += 1) dits.push((await jarvis.say(QUESTION)).reply.includes(refus));
    expect(dits).toEqual([true, false, true]);
  });

  it('« et son courant ? » : la pièce est dans la phrase d’avant', async () => {
    const jarvis = await start([], { brain: ['conversation', 'conversation'], scripts: { CONVERSATION: [{ say: 'Une puce de charge.' }, { say: 'Il encaisse 49 A.' }] } });
    await jarvis.say('Je bricole avec un ZX4056');
    expect((await jarvis.say('et son courant maximum ?')).reply).toContain(core.DE_MEMOIRE);
  });

  it('une autre demande garde son chemin', async () => {
    const jarvis = await start([]);
    for (const phrase of ['mets du jazz', 'explique-moi les marées', 'rappelle-moi de vérifier le fusible demain à 9 h']) await jarvis.say(phrase);
    expect(jarvis.lues).toEqual([]);
  });

  it('pendant un jeu, la tête n’est pas appelée', async () => {
    const jarvis = await start([], { deps: { game: { on: () => true, holds: () => true, answerAnyway: () => undefined } as never } });
    const out = await jarvis.say(QUESTION);
    expect([out.who, jarvis.lues]).toEqual([[], []]);
  });

  it('un jeu lancé pendant la recherche : la tête n’est plus appelée', async () => {
    let joue = false;
    const jarvis = await start([], {
      deps: {
        game: { on: () => joue, holds: () => joue, answerAnyway: () => undefined } as never,
        savoir: { chercher: async () => ((joue = true), [URL_PAGE]), lire: async () => `Servomoteur EX996R (page inventée)\n${LIGNE}` },
      },
    });
    const out = await jarvis.say(QUESTION);
    expect([out.who, out.reply]).toEqual([[], core.GAME_HOLD_REPLY]);
  });

  it('un long texte sous les yeux de la tête : il répond de ce dont il parle, la recherche du reste', async () => {
    const texte = `Le journal de l’atelier. Le servomoteur EX996R a cassé mardi. ${'Camille range les outils et note ce qui manque sur le banc. '.repeat(400)}`;
    const jarvis = await start([{ say: 'Résumé.' }, { say: 'Mardi.' }, reponse('Il donne 11 kg·cm sous 6 V.'), BONNE], { deps: { ramBytes: () => 64 * 1024 ** 3 } });
    await jarvis.say(`Résume ce texte :\n${texte}`);
    const dedans = await jarvis.say('Pourquoi le servomoteur EX996R ne marche plus dans le journal ?');
    expect([dedans.of('route').at(-1)?.team, jarvis.lues]).toEqual(['tete', []]);
    // « AX12 » n’est pas dans le texte.
    const dehors = await jarvis.say('Quel couple pour un servomoteur AX12 ?');
    expect(dehors.of('route').at(-1)).toMatchObject({ label: 'Recherche vérifiée' });
  });

  it('un arrêt pendant la lecture n’affirme rien', async () => {
    let lache = (): void => undefined;
    const jarvis = await start([{ wait: new Promise<void>((resolve) => (lache = resolve)), say: '{"trouve":fal' }]);
    const tour = jarvis.say(QUESTION);
    await vi.waitFor(() => expect(jarvis.requests).toHaveLength(1));
    jarvis.session.cancel();
    lache();
    expect((await tour).reply).toBe('');
  });
});

describe('« Mon monde » et le carnet (véhicules, pages et valeurs inventés)', () => {
  const FUSIBLE = 'Fusible F23, 15 A : climatisation de la Exemplar Zita 2016.';
  const trouve = (texte: string, extrait = FUSIBLE): Step => ({ say: JSON.stringify({ trouve: true, reponse: texte, preuves: [{ page: 1, extrait }] }) });
  const ZITA = { marque: 'Exemplar', modele: 'Zita', annee: 2016, motorisation: '1.5 dXi' };
  const OLGA = { marque: 'Exemplar', modele: 'Olga', annee: 2011 };
  const CLIM = 'Quel fusible pour la clim de ma voiture ?';
  let n = 0;

  async function garage(steps: Step[], vehicules: object[], options: TalkOptions = {}) {
    const dossier = join(root, `garage-${(n += 1)}`);
    const store = new SavoirStore(() => dossier);
    expect((await store.setFiche({ vehicules })).ok).toBe(true);
    const cherche: string[] = [];
    const jarvis = await start(steps, {
      ...options,
      deps: {
        savoirNotes: new SavoirDiscussion(store),
        savoir: {
          chercher: async (requete) => (cherche.push(requete), ['https://garage.test/fusibles']),
          lire: async () => `Boîte à fusibles de la voiture Exemplar Zita 2016 (page inventée)\n${FUSIBLE}\nFusible F9, 20 A : essuie-glaces. Tableau de bord, moteur.`,
        },
        ...options.deps,
      },
    });
    return { ...jarvis, store, cherche };
  }

  it('rien trouvé, puis « t’es sûr ? », « réessaie », « et en hiver ? » : la même question, pour la même voiture, sans le petit modèle', async () => {
    const rien = { say: '{"trouve":false}' };
    const jarvis = await garage(Array.from({ length: 12 }, () => rien), [ZITA]);
    await jarvis.say('Quel couple de serrage pour les roues de la Zita ?');
    const premiere = jarvis.cherche.length;
    expect(premiere).toBeGreaterThan(0);
    const doute = await jarvis.say('t’es sûr ?');
    expect([doute.who, doute.reply]).toEqual([[], expect.stringMatching(/^Non : je n’ai rien trouvé de sûr/)]);
    await jarvis.say('réessaie');
    expect(jarvis.cherche.length).toBeGreaterThan(premiere);
    for (const [phrase, mots, jamais] of [['et en hiver ?', /hiver/, /été/], ['et en été ?', /été/, /hiver/]] as const) {
      const avant = jarvis.cherche.length;
      expect((await jarvis.say(phrase)).of('route').at(-1)?.label, phrase).toBe('Recherche vérifiée');
      const faites = jarvis.cherche.slice(avant);
      expect(faites.some((requete) => mots.test(requete)), faites.join(' | ')).toBe(true);
      expect(faites.some((requete) => jamais.test(requete))).toBe(false);
    }
    expect(jarvis.cherche.every((requete) => /Zita/.test(requete) && /2016/.test(requete))).toBe(true);
  });

  it('« ma voiture » : la bonne est cherchée ; la même question revient du carnet, sans modèle ni recherche', async () => {
    const jarvis = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE], [ZITA]);
    const premiere = await jarvis.say(CLIM);
    expect(premiere.reply).toContain('F23');
    expect(premiere.reply).toContain('dis-moi « ça a marché »');
    expect(premiere.reply.indexOf('ça a marché')).toBeLessThan(premiere.reply.indexOf('Sources ('));
    expect(jarvis.cherche.every((requete) => requete.includes('Exemplar Zita 2016'))).toBe(true);
    const lues = jarvis.cherche.length;
    for (const phrase of [CLIM, 'C’est quel fusible pour la clim de la Zita ?']) {
      const encore = await jarvis.say(phrase);
      expect([encore.who, jarvis.cherche.length], phrase).toEqual([[], lues]);
      expect(encore.reply, phrase).toMatch(/^D’après ton carnet.*F23/s);
      expect(encore.reply, phrase).toContain('https://garage.test/fusibles');
    }
    expect((await jarvis.store.carnet()).entrees).toHaveLength(1);
  });

  it('rien trouvé, puis « ça a marché » ou « c’était faux » : aucun modèle, aucune valeur ; « cherche à nouveau » relance (examen du 29 décembre)', async () => {
    const jarvis = await garage([{ say: '{"trouve":false}' }, trouve('C’est le fusible F23, de 15 A.'), BONNE], [ZITA]);
    await jarvis.say(CLIM);
    const lues = jarvis.cherche.length;
    for (const phrase of ['ça a marché', 'c’était faux']) {
      const out = await jarvis.say(phrase);
      expect([out.who, out.reply.includes('pas de réponse sûre')], phrase).toEqual([[], true]);
    }
    expect((await jarvis.store.carnet()).entrees).toEqual([]);
    expect((await jarvis.say('cherche à nouveau')).reply).toContain('F23');
    expect(jarvis.cherche.length).toBeGreaterThan(lues);
  });

  it('« ça a marché », « c’était faux », « cherche à nouveau »', async () => {
    const jarvis = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE, trouve('Le fusible F23, 15 A.'), BONNE], [ZITA]);
    await jarvis.say(CLIM);
    expect((await jarvis.say('Super, ça a marché')).reply).toContain('noté dans ton carnet');
    expect((await jarvis.store.carnet()).entrees[0]!.retour).toBe('marche');
    expect((await jarvis.say(CLIM)).reply).toContain('vérifié le');
    expect((await jarvis.say('en fait c’était faux')).reply).toContain('ne te redonnerai plus');
    const encore = await jarvis.say('cherche à nouveau');
    expect(encore.who).toEqual(['chat', 'chat']);
    expect(encore.reply).toContain('déjà dite fausse');
    expect((await jarvis.store.carnet()).entrees.map((one) => one.retour)).toEqual(['faux']);
  });

  it('« c’était faux » dit d’une autre tournure : la première ne revient plus « vérifiée » (raté du 28 décembre)', async () => {
    const reponse = trouve('C’est le fusible F23, de 15 A.');
    const jarvis = await garage([reponse, BONNE, reponse, BONNE, reponse, BONNE], [ZITA]);
    await jarvis.say(CLIM);
    await jarvis.say('ça a marché');
    expect((await jarvis.say('Quel fusible protège la clim de ma voiture ?')).reply).toContain('F23');
    expect((await jarvis.say('c’était faux')).reply).toContain('ne te redonnerai plus');
    const encore = (await jarvis.say(CLIM)).reply;
    expect(encore).toMatch(/^Attention : à « Quel fusible protège la clim de ma voiture \? », tu m’as dit que cette réponse était fausse/);
    // Son dernier mot l'emporte.
    await jarvis.say('si, ça a marché');
    expect((await jarvis.say(CLIM)).reply).not.toContain('Attention');
  });

  it('deux voitures : une seule question, et la réponse suffit', async () => {
    const jarvis = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE], [ZITA, OLGA]);
    expect((await jarvis.say(CLIM)).reply).toBe('La Zita ou la Olga ?');
    expect(jarvis.cherche).toEqual([]);
    const suite = await jarvis.say('la zita');
    expect(suite.reply).toContain('F23');
    expect((await jarvis.store.carnet()).entrees[0]!.element?.nom).toBe('Zita');
  });

  it('rien dans la fiche : le modèle est demandé, et « une Exemplar Zita de 2016 » reprend la question', async () => {
    const jarvis = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE], []);
    expect((await jarvis.say(CLIM)).reply).toContain('« Mon monde »');
    expect((await jarvis.say('c’est une Exemplar Zita de 2016')).reply).toContain('F23');
    expect(jarvis.cherche[0]).toContain('Zita');
  });

  it('une autre phrase efface l’attente : « ça a marché » ne vise plus rien', async () => {
    const jarvis = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE], [ZITA]);
    await jarvis.say(CLIM);
    await jarvis.say('Il est quelle heure ?');
    await jarvis.say('ça a marché');
    expect((await jarvis.store.carnet()).entrees[0]!.retour).toBeNull();
  });

  it('rien de trouvé n’entre pas au carnet ; réglage coupé : ni fiche ni carnet', async () => {
    const vide = await garage([{ say: '{"trouve":false}' }], [ZITA]);
    await vide.say(CLIM);
    expect((await vide.store.carnet()).entrees).toEqual([]);
    const coupe = await garage([], [ZITA], { settings: { savoir: undefined } });
    await coupe.say(CLIM);
    expect(coupe.cherche).toEqual([]);
  });

  it('« La Zita ou la Olga ? » : un ordre reste un ordre, un autre fusible est cherché à nouveau', async () => {
    const deux = await garage([], [ZITA, OLGA]);
    await deux.say(CLIM);
    await deux.say('rappelle-moi de laver la Zita samedi');
    expect(deux.cherche).toEqual([]);
    const une = await garage([trouve('C’est le fusible F23, de 15 A.'), BONNE, { say: '{"trouve":false}' }], [ZITA]);
    await une.say(CLIM);
    const lues = une.cherche.length;
    expect((await une.say('Où est le fusible de la clim de ma voiture ?')).reply).not.toContain('D’après ton carnet');
    expect(une.cherche.length).toBeGreaterThan(lues);
  });
});
