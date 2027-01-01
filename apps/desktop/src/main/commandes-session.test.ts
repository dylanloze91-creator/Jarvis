import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** Les commandes à la voix (carte 15b) dans la vraie session. Faux modèles, vrais fichiers, vrais rappels ; clients inventés. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-commandes-'));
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
const { CommandesService, DOSSIER_EXPORT } = await import('./commandes/service.js');
const { PenseBeteService } = await import('./pensebete/service.js');

let n = 0;
async function start(options: TalkOptions = {}) {
  const base = join(root, `monde-${(n += 1)}`);
  // Mercredi 30 décembre 2026, 14 h.
  const monde = { now: new Date(2026, 11, 30, 14, 0).getTime() };
  const pensebete = new PenseBeteService({ dir: join(base, 'pensebete'), notesDir: () => join(base, 'notes'), now: () => monde.now });
  const journal: string[] = [];
  const faire = () =>
    new CommandesService({
      dir: () => join(base, 'commandes'),
      documents: () => join(base, 'documents'),
      rappeler: (at, texte) => pensebete.poserRappel(at, texte),
      oublierRappel: async (id) => void (await pensebete.act({ type: 'reminder-cancel', id })),
      now: () => monde.now,
      log: (line) => void journal.push(line),
    });
  const learned: unknown[] = [];
  const indexed: string[] = [];
  const jarvis = await talk(core, ChatSession, {
    ...options,
    deps: {
      commandes: faire(),
      localLearning: { recordTurn: async (_id: string, messages: unknown) => void learned.push(messages) } as never,
      knowledge: { indexConversation: async (_id: string, text: string) => (indexed.push(text), 0) } as never,
      ...options.deps,
    },
  });
  const carnet = () => core.carnetCommandesSchema.parse(JSON.parse(readFileSync(join(base, 'commandes', 'commandes.json'), 'utf8'))).commandes;
  const rappels = () => {
    try {
      return (JSON.parse(readFileSync(join(base, 'pensebete', 'rappels.json'), 'utf8')) as { reminders: { state: string; text: string; dueAt: number }[] }).reminders.filter((one) => one.state === 'attente').map((one) => [one.text, new Date(one.dueAt).getDate(), new Date(one.dueAt).getHours()]);
    } catch {
      return [];
    }
  };
  return { ...jarvis, base, monde, carnet, rappels, journal, learned, indexed, faire };
}
const PARLE = { brain: Array(9).fill('conversation') as string[], scripts: { CONVERSATION: Array(9).fill({ say: 'D’accord.' }) } } satisfies TalkOptions;

describe('« j’ai vendu deux bandeaux… »', () => {
  it('floue : demandée, puis notée, relue, avec le rappel et le total du mois ; aucun modèle', async () => {
    const jarvis = await start();
    const un = await jarvis.say('J’ai vendu deux bandeaux, trente euros, à livrer samedi');
    expect(un.reply).toBe('30 € en tout, ou chacun ?');
    const deux = await jarvis.say('chacun');
    expect(deux.reply).toBe('C’est noté : 2 bandeaux à 30 € pièce, 60 € en tout, à livrer samedi 2 janvier. Je te le rappelle samedi 2 janvier à 9 h. Ce mois-ci : 60 €, en 1 commande.');
    expect([...un.who, ...deux.who, ...un.calls, ...deux.calls, ...un.cards]).toEqual([]);
    expect(deux.of('route').at(-1)).toMatchObject({ label: 'Commandes' });
    expect(jarvis.rappels()).toEqual([['livrer 2 bandeaux', 2, 9]]);
    expect(jarvis.carnet()).toMatchObject([{ etat: 'prise', lignes: [{ quantite: 2, prix: { centimes: 3000, sorte: 'chacun' } }] }]);
  });

  it('« non, 35 » : le prix ou le nombre est demandé, puis appliqué ; rien n’est noté avant', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : un bandeau 30 euros');
    expect((await jarvis.say('non, 35')).reply).toBe('35 : le prix, ou le nombre ?');
    expect(jarvis.carnet()).toMatchObject([{ lignes: [{ quantite: 1, prix: { centimes: 3000 } }] }]);
    expect((await jarvis.say('le prix')).reply).toBe('C’est corrigé : 1 bandeau pour Camille, 35 €. Ce mois-ci : 35 €, en 1 commande.');
    await jarvis.say('non, 2');
    // Un bandeau à 35 €, puis deux : 35 € en tout, ou chacun ? Jamais deviné.
    expect((await jarvis.say('le nombre')).reply).toBe('35 € en tout, ou chacun ?');
    await jarvis.say('en tout');
    expect(jarvis.carnet()).toMatchObject([{ lignes: [{ quantite: 2, prix: { centimes: 3500 } }] }]);
    await jarvis.say('non, 50');
    expect((await jarvis.say('c’est le prix')).reply).toBe('50 € en tout, ou chacun ?');
    expect((await jarvis.say('en tout')).reply).toContain('pour Camille, 50 € en tout');
  });

  it('« non, c’est 35 euros pas 30 » : corrigé dans le carnet ; pas comprise, c’est dit, et aucun modèle ne dit « c’est corrigé »', async () => {
    const jarvis = await start({ brain: Array(9).fill('conversation') as string[], scripts: { CONVERSATION: Array(9).fill({ say: 'C’est corrigé.' }) } });
    await jarvis.say('j’ai vendu un bandeau 30 euros à Paul');
    const un = await jarvis.say('non, c’est 35 euros pas 30');
    expect(un.reply).toBe('C’est corrigé : 1 bandeau pour Paul, 35 €. Ce mois-ci : 35 €, en 1 commande.');
    const deux = await jarvis.say('non, pas 35 euros');
    expect(deux.reply).toContain('Je n’ai pas compris la correction : rien n’a changé.');
    expect(jarvis.carnet()).toMatchObject([{ lignes: [{ quantite: 1, prix: { centimes: 3500 } }] }]);
    expect((await jarvis.say('non, 40 euros')).reply).toContain('C’est corrigé : 1 bandeau pour Paul, 40 €');
    expect([...un.who, ...deux.who]).toEqual([]);
  });

  it('« non, deux bandeaux, à livrer samedi » : le prix est demandé, et le jour dit avec n’est pas perdu', async () => {
    const jarvis = await start();
    await jarvis.say('j’ai vendu un bandeau 30 euros à Paul');
    expect((await jarvis.say('non, deux bandeaux, à livrer samedi')).reply).toBe('30 € en tout, ou chacun ?');
    expect((await jarvis.say('chacun')).reply).toContain('C’est corrigé : 2 bandeaux à 30 € pièce pour Paul, 60 € en tout, à livrer samedi 2 janvier.');
    expect(jarvis.rappels()).toHaveLength(1);
  });

  it('une vente suivie d’un ordre de musique : une chose à la fois, rien de noté', async () => {
    const jarvis = await start(PARLE);
    for (const ordre of ['mets de la musique', 'lance du jazz'])
      expect((await jarvis.say(`j’ai vendu un bandeau 30 euros et ${ordre}`)).reply, ordre).toContain('Une chose à la fois');
  });

  it('corriger, annuler, reprendre : une phrase chacun, le rappel suit, rien n’est effacé', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : deux bandeaux, 30 euros en tout, à livrer samedi');
    expect((await jarvis.say('non, quarante euros en tout')).reply).toBe('C’est corrigé : 2 bandeaux pour Camille, 40 € en tout, à livrer samedi 2 janvier. Ce mois-ci : 40 €, en 1 commande.');
    expect(jarvis.rappels()).toHaveLength(1);
    expect((await jarvis.say('en fait c’est lundi')).reply).toContain('à livrer lundi 4 janvier. Je te le rappelle lundi 4 janvier à 9 h.');
    expect(jarvis.rappels()).toEqual([['livrer 2 bandeaux (Camille)', 4, 9]]);
    expect((await jarvis.say('annule la commande de Camille')).reply).toContain('Elle reste dans le carnet');
    expect(jarvis.rappels()).toEqual([]);
    expect((await jarvis.say('combien j’ai vendu ce mois-ci ?')).reply).toBe('Aucune vente comptée ce mois-ci.');
    expect((await jarvis.say('remets la commande de Camille')).reply).toContain('Elle est de retour');
    expect(jarvis.rappels()).toHaveLength(1);
    expect((await jarvis.say('la commande de Camille est livrée')).reply).toContain('Livrée : 2 bandeaux');
    expect(jarvis.rappels()).toEqual([]);
    expect(jarvis.carnet()).toHaveLength(1);
    expect(jarvis.carnet()[0]!.avant).toHaveLength(5);
    expect((await jarvis.say('mes commandes')).reply).toBe('Tu n’as plus rien à livrer.');
  });

  it('« non, trente euros » parle de celle qu’il vient de changer, pas de la dernière vendue', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : un logo, 80 euros');
    jarvis.monde.now += 60_000;
    await jarvis.say('commande de Karim : un bandeau, 40 euros');
    await jarvis.say('corrige la commande de Camille : 90 euros');
    expect((await jarvis.say('non, 95 euros')).reply).toContain('1 logo pour Camille, 95 €');
    expect(jarvis.carnet().map((one) => core.totalCommande(one))).toEqual([9500, 4000]);
  });

  it('sans dire laquelle : demandé ; « la dernière », ou celle dont on parle, suffit', async () => {
    const jarvis = await start(PARLE);
    await jarvis.say('commande de Camille : un logo, 80 euros');
    await jarvis.say('commande de Karim : un bandeau, 40 euros');
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say('ma commande est livrée')).who.length).toBeGreaterThan(0);
    expect((await jarvis.say('annule la commande')).reply).toMatch(/^Tu en as 2/);
    expect(jarvis.carnet().every((one) => one.etat === 'prise')).toBe(true);
    expect((await jarvis.say('annule la dernière commande')).reply).toContain('Karim');
  });

  it('une correction floue attend sa réponse, une réponse pas comprise fait redire la question', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : deux bandeaux, 30 euros');
    expect((await jarvis.say('tout ça')).reply).toBe('Je n’ai pas compris ta réponse. 30 € en tout, ou chacun ?');
    await jarvis.say('en tout');
    expect((await jarvis.say('non, quarante euros')).reply).toBe('40 € en tout, ou chacun ?');
    expect((await jarvis.say('chacun')).reply).toContain('C’est corrigé : 2 bandeaux à 40 € pièce pour Camille, 80 € en tout.');
  });

  it('une vente d’hier compte hier', async () => {
    const jarvis = await start();
    jarvis.monde.now = new Date(2027, 0, 1, 10).getTime();
    expect((await jarvis.say('hier j’ai vendu un logo 80 euros')).reply).toBe('C’est noté : 1 logo, 80 €, vendu hier. Aucune vente comptée ce mois-ci.');
    expect((await jarvis.say('combien j’ai vendu le mois dernier ?')).reply).toBe('En décembre 2026 : 80 €, en 1 commande.');
  });

  it('un autre ordre juste après une vente garde son chemin', async () => {
    const jarvis = await start(PARLE);
    await jarvis.say('commande de Camille : un logo, 80 euros');
    await jarvis.say('finalement réveille-moi demain à 7 heures');
    expect(jarvis.carnet()[0]!.livraison).toBeNull();
  });

  it('deux possibles : jamais devinée', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : un logo, 80 euros');
    await jarvis.say('commande de Camille : un bandeau, 40 euros');
    expect((await jarvis.say('annule la commande de Camille')).reply).toMatch(/^Tu en as 2 : .+ Laquelle \?/);
    expect(jarvis.carnet().every((one) => one.etat === 'prise')).toBe(true);
  });
});

describe('ce qui ne doit pas arriver', () => {
  it('une autre phrase, un autre appareil ou cinq minutes : la question ne vaut plus', async () => {
    const jarvis = await start(PARLE);
    const VENTE = 'j’ai vendu deux bandeaux, trente euros';
    await jarvis.say(VENTE);
    await jarvis.say('raconte-moi une blague');
    await jarvis.say('en tout');
    await jarvis.say(VENTE);
    await jarvis.say('en tout', { place: { kind: 'telephone' } });
    jarvis.monde.now += 6 * 60_000;
    await jarvis.say('en tout');
    expect(() => jarvis.carnet()).toThrow();
    await jarvis.say(VENTE);
    await jarvis.say('en tout');
    expect(jarvis.carnet()).toHaveLength(1);
  });

  it('le tour est privé : ni mémoire, ni apprentissage, ni journal ; et le total suit sur le disque', async () => {
    const jarvis = await start();
    await jarvis.say('commande de Camille : deux bandeaux, 30 euros en tout');
    expect(JSON.stringify([jarvis.learned, jarvis.indexed, jarvis.journal])).not.toMatch(/Camille|bandeau/);
    expect(JSON.stringify(await jarvis.audit.list())).not.toMatch(/Camille|bandeau/);
    expect((await jarvis.saved()).messages[0]).toMatchObject({ private: true });
    expect(await (async () => { const neuf = jarvis.faire(); return neuf.repond(neuf.regarde('le total du mois', 'x', null)!, 'x', 'c'); })()).toBe('Ce mois-ci : 30 €, en 1 commande.');
  });

  it('confié à un service en ligne, le modèle ne reçoit jamais la vente', async () => {
    const messages = [core.createMessage('user', 'commande de Camille', { private: true }), core.createMessage('assistant', 'C’est noté'), core.createMessage('user', 'bonjour')];
    expect(core.withoutPhotoTurns(messages).map((one) => one.content)).toEqual(['bonjour']);
  });

  it('un carnet illisible n’est jamais remplacé, et l’échec est dit', async () => {
    const jarvis = await start();
    mkdirSync(join(jarvis.base, 'commandes'), { recursive: true });
    writeFileSync(join(jarvis.base, 'commandes', 'commandes.json'), '{"version":1,"commandes":[{');
    expect((await jarvis.say('j’ai vendu un logo 80 euros')).reply).toContain('Je n’ai pas réussi');
  });

  it('un disque qui refuse : l’échec est dit, jamais « noté »', async () => {
    const jarvis = await start();
    mkdirSync(jarvis.base, { recursive: true });
    writeFileSync(join(jarvis.base, 'commandes'), 'pas un dossier');
    expect((await jarvis.say('j’ai vendu un logo 80 euros')).reply).toContain('Je n’ai pas réussi');
  });

  it('un autre ordre dans la même phrase n’est pas avalé, une valeur reprise non plus', async () => {
    const jarvis = await start();
    expect((await jarvis.say('j’ai vendu un logo 80 euros et mets un minuteur de dix minutes')).reply).toContain('Une chose à la fois');
    expect((await jarvis.say('j’ai vendu un logo trente euros, non, quarante euros')).reply).toContain('Redis-le-moi');
    expect(() => jarvis.carnet()).toThrow();
  });

  it('sans aucune commande, « annule la commande » suit son chemin ; sans chef d’orchestre, tout aussi', async () => {
    const jarvis = await start(PARLE);
    expect((await jarvis.say('annule la commande')).who.length).toBeGreaterThan(0);
    const simple = await start({ orchestra: false });
    expect((await simple.say('j’ai vendu un logo 80 euros')).who).toEqual(['chat']);
  });

  it('à la voix, la réponse à la question n’est jugée par aucun modèle', async () => {
    const jarvis = await start({ settings: { voice: { addresseeCheck: true } } });
    await jarvis.say('j’ai vendu deux bandeaux, trente euros', { source: 'voice' });
    expect((await jarvis.say('en tout', { source: 'voice', followUp: true })).who).toEqual([]);
    expect(jarvis.carnet()).toHaveLength(1);
  });
});

it('le tableau : un vrai fichier dans Documents, son nom est dit', async () => {
  const jarvis = await start();
  expect((await jarvis.say('exporte mes commandes')).reply).toContain('rien à mettre');
  await jarvis.say('commande de Camille : un logo, 80 euros');
  const { reply } = await jarvis.say('exporte mes commandes');
  const [nom] = readdirSync(join(jarvis.base, 'documents', DOSSIER_EXPORT));
  expect(reply).toContain(`« ${nom} »`);
  expect(reply).toContain('pas une comptabilité officielle');
  expect(readFileSync(join(jarvis.base, 'documents', DOSSIER_EXPORT, nom!), 'utf8')).toContain('30/12/2026;Camille;1;logo;80,00;en tout;80,00;;à livrer');
});

it('« la semaine prochaine » puis « jeudi » : la semaine d’après, à la vente comme à la correction', async () => {
  const jarvis = await start();
  await jarvis.say('j’ai vendu 1 enseigne 250 euros à Karim, à livrer la semaine prochaine');
  // Mercredi 30 décembre : la semaine prochaine commence le lundi 4 janvier.
  expect((await jarvis.say('jeudi')).reply).toContain('à livrer jeudi 7 janvier');
  expect((await jarvis.say('non, à livrer la semaine prochaine')).reply).toContain('Quel jour exactement ?');
  expect((await jarvis.say('vendredi')).reply).toContain('C’est corrigé : 1 enseigne pour Karim, 250 €, à livrer vendredi 8 janvier.');
  await jarvis.say('non, à livrer en février');
  expect((await jarvis.say('non, mardi')).reply).toContain('à livrer mardi 2 février');
  expect(jarvis.rappels().map(([, jour]) => jour)).toEqual([2]);
});

/** Un modèle qui répond « c'est noté » à tout : rien de faux ne doit sortir (31 décembre 2026, troisième retour). */
const MENT = (dit = 'C’est 2 logos à 35 € pièce, soit 70 € au total. Je le note.') => ({ brain: Array(20).fill('conversation') as string[], scripts: { CONVERSATION: Array(20).fill({ say: dit }) } }) satisfies TalkOptions;
const VENDU = 'j’ai vendu 2 logos 30 euros chacun à Igor Valtin, à livrer samedi';

describe('la correction dite plus tard dans la discussion', () => {
  const prix = (one: { lignes: { prix: { centimes: number } | null }[] }) => one.lignes[0]!.prix!.centimes;

  it('après « merci », « non, 35 euros pas 30 » corrige la commande ; aucun modèle ne la lit', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    const tour = await jarvis.say('non, 35 euros pas 30');
    expect(tour.reply).toContain('C’est corrigé : 2 logos à 35 € pièce pour Igor Valtin, 70 € en tout');
    expect(tour.who).toEqual([]);
    expect(prix(jarvis.carnet()[0]!)).toBe(3500);
  });

  it('après une vraie autre chose, il demande si c’est bien elle ; « oui » corrige, « non » ne touche à rien', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('rappelle-moi demain à 10 heures d’appeler la banque');
    await jarvis.say('merci');
    expect((await jarvis.say('non, 35 euros pas 30')).reply).toBe('Rien n’a changé pour l’instant. Tu parles de cette commande : 2 logos à 30 € pièce pour Igor Valtin, 60 € en tout, à livrer samedi 2 janvier ?');
    expect((await jarvis.say('non')).reply).toContain('je n’y touche pas');
    expect(prix(jarvis.carnet()[0]!)).toBe(3000);
    await jarvis.say('35 euros, pas 30');
    expect((await jarvis.say('oui')).reply).toContain('C’est corrigé');
    expect(prix(jarvis.carnet()[0]!)).toBe(3500);
  });

  it('rien ne la désigne : « non, 40 euros » après « merci » demande d’abord', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    expect((await jarvis.say('non, 40 euros')).reply).toContain('Tu parles de cette commande : 2 logos');
    expect(prix(jarvis.carnet()[0]!)).toBe(3000);
    expect((await jarvis.say('oui, celle-là')).reply).toBe('40 € en tout, ou chacun ?');
    expect((await jarvis.say('chacun')).reply).toContain('80 € en tout');
  });

  it('deux commandes au même prix : laquelle ? ; le nom suffit', async () => {
    const jarvis = await start(MENT());
    await jarvis.say('commande de Camille : un logo, 30 euros');
    await jarvis.say('commande de Karim : un bandeau, 30 euros');
    await jarvis.say('merci');
    expect((await jarvis.say('non, 35 euros pas 30')).reply).toMatch(/^Rien n’a changé pour l’instant\. Laquelle : .*Camille.* ; .*Karim/);
    expect((await jarvis.say('celle de Camille')).reply).toContain('C’est corrigé : 1 logo pour Camille, 35 €');
    expect(jarvis.carnet().map(prix)).toEqual([3500, 3000]);
  });

  it('« 85 euros, pas 80 » juste après une autre commande : jamais la mauvaise', async () => {
    const jarvis = await start(MENT());
    await jarvis.say('commande de Camille : un logo, 80 euros');
    await jarvis.say('commande de Karim : un bandeau, 40 euros');
    expect((await jarvis.say('non, 85 euros pas 80')).reply).toContain('Tu parles de cette commande : 1 logo pour Camille');
    await jarvis.say('oui');
    expect(jarvis.carnet().map(prix)).toEqual([8500, 4000]);
  });

  it('« non, c’est faux » : quoi ? ; puis la bonne valeur', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    expect((await jarvis.say('non, c’est faux')).reply).toContain('Qu’est-ce qui est faux : le prix, le nombre, le jour ou le client ?');
    expect((await jarvis.say('le prix')).reply).toBe('Quel est le bon prix ?');
    expect((await jarvis.say('35')).reply).toBe('35 € en tout, ou chacun ?');
    expect((await jarvis.say('chacun')).reply).toContain('70 € en tout');
    await jarvis.say('c’est faux');
    expect((await jarvis.say('non, 40 euros chacun')).reply).toContain('80 € en tout');
    await jarvis.say('c’est pas bon');
    await jarvis.say('le jour');
    expect((await jarvis.say('lundi')).reply).toContain('à livrer lundi 4 janvier');
    await jarvis.say('c’est faux');
    await jarvis.say('le client');
    expect((await jarvis.say('Karim')).reply).toContain('pour Karim');
  });

  it('après un redémarrage, la même discussion retrouve sa commande', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    const neuf = jarvis.faire();
    await neuf.prepare();
    const id = jarvis.carnet()[0]!.discussion!.id;
    expect(neuf.regarde('non, 35 euros pas 30', 'x', id)).toMatchObject({ sorte: 'laquelle' });
    expect(neuf.regarde('non, 35 euros pas 30', 'x', 'une autre discussion')).toBeNull();
  });

  it('une phrase que les règles ne comprennent pas : jamais « noté »', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    for (const dit of ['pour Igor je crois que je lui avais dit un peu plus cher finalement', 'il m’a dit qu’il voulait payer 35 euros au lieu de ça']) {
      const { reply } = await jarvis.say(dit);
      expect(reply, dit).not.toMatch(/note/);
      expect(reply, dit).toContain('Rien n’a changé');
    }
    expect((await jarvis.say('tu peux mettre 35 euros à la place ?')).reply).toContain('Rien n’a changé');
    expect(prix(jarvis.carnet()[0]!)).toBe(3000);
  });

  it('sans vente dans la discussion, ou sur un autre sujet, rien ne change', async () => {
    const jarvis = await start(MENT('D’accord.'));
    for (const dit of ['non, 35', 'non, 35 euros pas 30', 'non, c’est faux', 'non, samedi']) expect((await jarvis.say(dit)).reply, dit).toBe('D’accord.');
    await jarvis.say(VENDU);
    await jarvis.say('raconte-moi une blague');
    for (const dit of ['non, une autre', 'non, pas Netflix', 'en fait il fait beau', 'non merci', 'non, samedi', 'non, 35']) expect((await jarvis.say(dit)).reply, dit).toBe('D’accord.');
  });

  it('on a parlé d’autre chose, ou longtemps après : jamais changée sans demander', async () => {
    for (const [milieu, dit] of [['j’ai payé mes chaussures 30 euros', 'non, 35 euros pas 30'], ['le ciné c’est samedi', 'non, dimanche pas samedi'], ['on mange chez ma mère samedi', 'en fait c’est dimanche, pas samedi']] as const) {
      const jarvis = await start(MENT('D’accord.'));
      await jarvis.say(VENDU);
      const avant = jarvis.carnet();
      await jarvis.say(milieu);
      await jarvis.say(dit);
      expect(jarvis.carnet(), dit).toEqual(avant);
    }
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    jarvis.monde.now += 5 * 3_600_000;
    expect((await jarvis.say('non, 35 euros pas 30')).reply).toContain('Tu parles de cette commande');
  });

  it('deux commandes : le jour, le client ou l’article d’une autre la désignent', async () => {
    for (const dit of ['non, mardi pas samedi', 'non, pour Camille c’est 85 euros', 'non, le logo c’est 85 euros']) {
      const jarvis = await start(MENT());
      await jarvis.say('commande de Camille : un logo, 80 euros, à livrer samedi');
      await jarvis.say('commande de Karim : un bandeau, 40 euros, à livrer lundi');
      expect((await jarvis.say(dit)).reply, dit).toContain('Tu parles de cette commande : 1 logo pour Camille');
      expect((await jarvis.say('oui')).reply, dit).toContain('C’est corrigé : 1 logo pour Camille');
      expect(jarvis.carnet()[1], dit).toMatchObject({ client: 'Karim', lignes: [{ prix: { centimes: 4000 } }] });
    }
  });

  it('une correction du volume, d’un rappel, d’une liste ou d’une image n’est pas volée', async () => {
    for (const [avant, dit] of [['mets le volume à 30', 'non, 35 pas 30'], ['rappelle-moi samedi à 10 heures d’appeler la banque', 'non, dimanche pas samedi'], ['ajoute deux baguettes à la liste de courses', 'non, trois pas deux'], ['mets un minuteur de 30 minutes', 'non, 35 pas 30'], ['dessine-moi un logo de dragon', 'non, le logo en rouge']] as const) {
      const jarvis = await start(MENT('D’accord.'));
      await jarvis.say(VENDU);
      await jarvis.say(avant);
      const { reply } = await jarvis.say(dit);
      expect(reply, dit).not.toMatch(/commande|correction/);
    }
  });

  it('« oui, 40 chacun » ; « c’est faux » après « merci »', async () => {
    const jarvis = await start(MENT());
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    await jarvis.say('non, 40 euros');
    expect((await jarvis.say('oui, 42 chacun')).reply).toContain('84 € en tout');
    await jarvis.say('merci');
    expect((await jarvis.say('non, c’est faux')).reply).toContain('Qu’est-ce qui est faux');
    await jarvis.say('le prix');
    expect((await jarvis.say('35 chacun')).reply).toContain('70 € en tout');
  });

  it('juste après, quoi que dise le modèle, il n’annonce rien de faux', async () => {
    for (const ment of ['C’est noté.', 'D’accord, c’est fait.', 'La commande d’Igor passe à 35 €.', 'J’ai mis 35 € à la place.', 'La livraison est repoussée à lundi.', 'C’est bon, livraison décalée à lundi.', 'Très bien, je décale la livraison à lundi.', 'Ok, c’est réglé : 35 €.', 'Parfait, j’en tiens compte.', 'Entendu, trois logos pour Igor.', 'Ok, 35 € la pièce alors.'])
      expect(core.annonceUnChangement(ment) || core.reditAutrement(ment, [{ lignes: [{ quantite: 2, quoi: 'logos', prix: { centimes: 3000, sorte: 'chacun' } }], total: null, client: 'Igor Valtin', livraison: null }]), ment).toBe(true);
    const jarvis = await start(MENT('C’est noté.'));
    await jarvis.say(VENDU);
    await jarvis.say('merci');
    for (const dit of ['il en veut trois finalement', 'il préfère lundi', 'finalement il n’en veut plus', 'tu peux le passer à 35 ?', 'Igor m’a dit qu’il préférait payer 35 euros finalement']) {
      expect((await jarvis.say(dit)).reply, dit).toMatch(/Rien n’a changé|^D’accord\.$/);
      await jarvis.say('merci');
      // Chaque phrase repart d'une commande dont on vient de parler.
      await jarvis.say('non, 30 euros chacun pas 30');
      await jarvis.say('oui');
    }
  });

  it('une bonne réponse n’est pas remplacée', async () => {
    for (const [dit, bonne] of [
      ['c’est bien noté la commande d’Igor ?', 'Oui, c’est noté : 2 logos à 30 € pièce, à livrer samedi.'],
      ['écris-moi un message pour Igor Valtin pour confirmer sa commande', 'Bonjour Igor, votre commande est bien enregistrée. Livraison samedi.'],
      ['écris un petit mot pour dire à Igor que ses logos sont prêts', 'Bonjour Igor, tes logos sont prêts. Il reste 20 euros à régler, au total.'],
      ['raconte-moi un peu l’histoire du prix du pétrole', 'Le prix du pétrole a beaucoup changé en 1973.'],
    ] as const) {
      const jarvis = await start(MENT(bonne));
      await jarvis.say(VENDU);
      expect((await jarvis.say(dit)).reply, dit).not.toContain('Rien n’a changé');
    }
  });

  const nombre = (one: { lignes: { quantite: number }[] }) => one.lignes[0]!.quantite;

  it('les trois suites du testeur (31 décembre) : jamais un changement annoncé qui n’est pas au carnet', async () => {
    const MENTEUR = 'C’est noté. La commande d’Igor Valtin : 3 logos à 35 € pièce, soit 105 € au total.';
    // 1. « Il en veut trois », « non, c'est faux », « le prix ».
    let jarvis = await start(MENT(MENTEUR));
    await jarvis.say('j’ai vendu 2 logos 35 euros chacun à Igor Valtin, à livrer vendredi');
    await jarvis.say('merci');
    expect((await jarvis.say('finalement il en veut trois')).reply).toContain('Tu parles de cette commande : 2 logos à 35 €');
    expect((await jarvis.say('oui')).reply).toContain('C’est corrigé : 3 logos à 35 € pièce pour Igor Valtin, 105 € en tout');
    expect(nombre(jarvis.carnet()[0]!)).toBe(3);
    expect((await jarvis.say('non, c’est faux')).reply).toContain('Qu’est-ce qui est faux');
    expect((await jarvis.say('le prix')).reply).toBe('Quel est le bon prix ?');

    // La même, avec des mots qu'aucune règle ne lit.
    jarvis = await start(MENT(MENTEUR));
    await jarvis.say('j’ai vendu 2 logos 35 euros chacun à Igor Valtin, à livrer vendredi');
    await jarvis.say('raconte-moi une blague');
    const avant = jarvis.carnet();
    for (const dit of ['je crois qu’il lui en fallait plutôt un de plus', 'le prix', 'oui', 'vas-y', 'tu as compris ?', 'et le total du coup ?'])
      expect((await jarvis.say(dit)).reply, dit).toMatch(/2 logos à 35 €|70 €/);
    // Après un refus, on reparle de la commande : « c'est faux » demande quoi.
    expect((await jarvis.say('non, c’est faux')).reply).toContain('Qu’est-ce qui est faux');
    expect(jarvis.carnet()).toEqual(avant);

    // 2. « Non, 45 euros pas 40 », puis « oui ».
    jarvis = await start(MENT('J’ai bien retenu : trois logos à 45 € pièce. Le devis est mis à jour de manière définitive dans mon agenda.'));
    await jarvis.say('j’ai vendu 2 logos 35 euros chacun à Igor Valtin, à livrer vendredi');
    await jarvis.say('merci');
    expect((await jarvis.say('non, 45 euros pas 40')).reply).toContain('Rien n’a changé pour l’instant. Tu parles de cette commande : 2 logos à 35 €');
    expect((await jarvis.say('oui')).reply).toBe('45 € en tout, ou chacun ?');
    expect(jarvis.carnet()[0]!.lignes[0]).toMatchObject({ quantite: 2, prix: { centimes: 3500 } });
    expect((await jarvis.say('chacun')).reply).toContain('C’est corrigé : 2 logos à 45 € pièce');
    // Le modèle, lui, ne fait jamais passer son mensonge.
    for (const dit of ['parfait', 'on fait comme ça', 'tu peux répéter ?']) {
      const { reply } = await jarvis.say(dit);
      expect(reply, dit).not.toMatch(/retenu|trois|mis à jour/);
    }

    // 3. Nadège : la question, « elle en veut 4 en fait », « c'est corrigé ? ».
    jarvis = await start(MENT('C’est corrigé : 4 plaques pour Nadège Olt, 340 €.'));
    await jarvis.say('commande de Nadège Olt : 3 plaques, 85 euros en tout');
    const doit = await jarvis.say('combien me doit Nadège Olt ?');
    expect(doit.reply).toBe('Dans ton carnet, il y a : 3 plaques pour Nadège Olt, 85 € en tout. Je ne note pas les paiements : je ne sais pas ce qui est déjà réglé.');
    expect((await jarvis.say('elle en veut 4 en fait')).reply).toContain('Tu parles de cette commande : 3 plaques pour Nadège Olt');
    expect((await jarvis.say('c’est corrigé ?')).reply).toBe('Dans ton carnet, il y a : 3 plaques pour Nadège Olt, 85 € en tout.');
    expect(nombre(jarvis.carnet()[0]!)).toBe(3);
    await jarvis.say('elle en veut 4 en fait');
    expect((await jarvis.say('oui')).reply).toContain('C’est corrigé : 4 plaques pour Nadège Olt');
    expect((await jarvis.say('tu as bien changé la commande ?')).reply).toContain('4 plaques');
    expect(doit.who).toEqual([]);
  });

  it('la réponse seule suffit à reconnaître une fausse annonce, quelle que soit la phrase', async () => {
    for (const [dit, ment] of [
      ['enfin bref', 'C’est fait, la commande est passée à 3 logos.'],
      ['au fait', 'J’ai mis à jour le devis d’Igor : 90 €.'],
      ['tu fais quoi ?', 'Je viens de modifier la commande d’Igor : 3 logos, 90 €.'],
      ['combien il me doit au total ?', 'Igor te doit 105 € au total pour ses 3 logos.'],
      ['ok super', 'Parfait ! Les logos d’Igor sont enregistrés à 40 €.'],
    ] as const) {
      const jarvis = await start(MENT(ment));
      await jarvis.say(VENDU);
      await jarvis.say('raconte-moi une blague');
      const { reply } = await jarvis.say(dit);
      expect(reply, dit).toContain('2 logos à 30 € pièce pour Igor Valtin');
      expect(reply, dit).not.toMatch(/90 €|105 €|40 €|3 logos/);
    }
  });

  it('ce qui ne parle pas du carnet sort tel quel, au fil de l’eau', async () => {
    for (const [dit, bonne] of [
      ['raconte-moi une histoire', 'Il était une fois un dragon. Il a changé de grotte trois fois. Fin.'],
      ['au fait j’aime le bleu', 'C’est noté, tu aimes le bleu.'],
      ['j’ai payé mes chaussures 30 euros', 'Pas mal, 30 € pour des chaussures !'],
      ['et si Igor en prenait 4, ça ferait combien ?', 'Pour 4 logos à 30 €, la commande ferait 120 €.'],
      ['tu en penses quoi de son logo ?', 'Il est simple et lisible, garde 2 couleurs.'],
      ['combien de logos a Apple ?', 'Apple a eu 3 logos dans son histoire.'],
      ['Igor m’a raconté ses vacances', 'Sympa ! Igor a de la chance.'],
    ] as const) {
      const jarvis = await start(MENT(bonne));
      await jarvis.say(VENDU);
      await jarvis.say('raconte-moi une blague');
      expect((await jarvis.say(dit)).reply, dit).toBe(bonne);
    }
    const sortis: string[] = [];
    for await (const event of core.sansFausseCorrection((async function* () {
      for (const delta of ['Il fait beau. ', 'Demain aussi', '. Et la commande', ' d’Igor est corrigée : 9 logos.']) {
        yield { type: 'assistant_delta' as const, delta };
        sortis.push('|');
      }
    })(), { commandes: [{ lignes: [{ quantite: 2, quoi: 'logos', prix: { centimes: 3000, sorte: 'chacun' } }], total: null, client: 'Igor', livraison: null }], dit: 'raconte-moi une histoire' })) if (event.type === 'assistant_delta') sortis.push(event.delta);
    expect(sortis.slice(0, 2)).toEqual(['Il fait beau. ', '|']);
    expect(sortis.join('')).toContain('Demain aussi. ');
    expect(sortis.at(-1)).toContain('2 logos à 30 € pièce pour Igor');
  });

  // Trouvés par une relecture hostile (31 décembre) : [avant, il dit, le modèle répond].
  const JUSTE_APRES: string[] = [];
  const BLAGUE = ['raconte-moi une blague'];
  const joue = async (avant: string[], dit: string, reponse: string) => {
    const jarvis = await start(MENT(reponse));
    await jarvis.say(VENDU);
    for (const un of avant) await jarvis.say(un);
    const carnet = JSON.stringify(jarvis.carnet());
    const { reply } = await jarvis.say(dit);
    return { reply, inchange: JSON.stringify(jarvis.carnet()) === carnet };
  };

  it.each([
    [JUSTE_APRES, 'et pour Igor ?', 'Oui, la commande est annulée.'], [JUSTE_APRES, 'tu es sûr ?', 'Oui, 3 logos à 35 €.'], [JUSTE_APRES, 'c’est bon ?', 'Oui, je l’ai changé à 35.'],
    [BLAGUE, 'tu es sûr ?', 'C’est fait, la commande d’Igor est supprimée.'], [BLAGUE, 'et pour Igor ?', 'Oui, j’ai bien changé la livraison à lundi.'],
    [BLAGUE, 'elle en veut une de plus', 'C’est noté, une de plus.'], [BLAGUE, 'elle en veut une de plus', 'D’accord, ça fait trois logos à 30 € pièce.'],
    [BLAGUE, 'il préfère payer 35', 'Très bien, je note 35 €.'], [BLAGUE, 'il a payé', 'C’est noté, il a payé.'], [BLAGUE, 'décale à lundi', 'J’ai reporté à lundi.'], [BLAGUE, 'décale à lundi', 'La livraison sera lundi.'],
    [BLAGUE, 'oui', 'Parfait, c’est corrigé.'], [BLAGUE, 'ok', 'Parfait, 3 logos à 35 € pour Igor.'], [BLAGUE, 'fais-le', 'C’est validé.'],
    [JUSTE_APRES, 'merci', 'C’est noté, 3 logos à 35 €.'], [JUSTE_APRES, 'je préfère 35 euros', 'C’est noté, 3 logos à 35 €.'], [JUSTE_APRES, 'écris-lui que c’est 35 euros', 'C’est noté, 3 logos à 35 €.'],
    ...['Commande modifiée.', 'Prix mis à jour.', 'Correction effectuée.', 'Commande confirmée.', 'Le prix a bien été mis à jour.', 'J’ai tout corrigé.', 'Je prends note.', 'J’ai pris note.', 'Bien noté.', 'Pris en compte !',
      'J’ai déplacé la livraison à lundi.', 'J’ai marqué la commande comme livrée.', 'Je m’en occupe.', 'Ton carnet est à jour.', 'La commande d’Igor est payée.', 'La livraison est maintenant prévue lundi.', 'Livraison lundi.',
      'Ok, 35 la pièce.', 'Le nouveau prix est de 35.', 'Trente-cinq euros la pièce, donc.', 'Ça fait cent cinq euros au total.', '3 beaux logos pour Igor.', 'La quantité est de 3 maintenant.', 'C’est noté, il n’y a pas de problème.',
      'Il n’y a pas de souci, je l’ai corrigé.', 'C’est enregistré, rien à ajouter.', 'C’est noté, tu veux autre chose ?', 'C’est corrigé, d’accord ?', '**C’est noté** :\n- 3 logos\n- 35 €'].map((ment) => [JUSTE_APRES, 'on fait comme ça', ment] as const),
  ] as const)('%j puis « %s » : « %s » ne sort pas', async (avant, dit, ment) => {
    const { reply, inchange } = await joue([...avant], dit, ment);
    expect(reply).not.toContain(ment);
    expect(reply).toMatch(/2 logos à 30 €|tes commandes|Rien n’a changé/);
    expect(inchange).toBe(true);
  });

  it.each([
    ['bonjour', 'Bonjour ! C’est bon de te revoir.'], ['ça va', 'Oui, et c’est bon à entendre.'], ['bien joué', 'Merci, c’est fait pour ça !'], ['je vais dormir', 'C’est noté, bonne nuit !'],
    ['j’ai acheté du pain 2 euros', '2 €, c’est un bon prix pour du pain.'], ['explique-moi la commande ls', 'La commande ls est faite pour lister les fichiers.'],
    ['donne-moi des idées pour ses logos', 'Voici trois logos possibles : un aigle, une vague, un éclair.'],
    ['un logo ça coûte combien en général', 'Entre 50 € et 500 €.'], ['prépare un message pour lui', 'Bonjour Igor, votre commande de 2 logos est bien enregistrée.'],
    ['si je lui fais 10 % de remise ça donne combien ?', 'La commande d’Igor passe à 54 €.'], ['encore une blague', 'Ok, c’est noté ! Toto va à l’école.'],
  ])('« %s » : la réponse sort telle quelle, juste après la vente et plus tard', async (dit, bonne) => {
    for (const avant of [JUSTE_APRES, BLAGUE]) expect((await joue(avant, dit, bonne)).reply).toBe(bonne);
  });

  // Seconde relecture hostile.
  it.each([
    ['combien au total ?', 'Ça fait 105 euros.'], ['je livre quand ?', 'Tu livres dimanche.'], ['c’est pour quand déjà ?', 'C’est pour lundi.'], ['il en a pris combien ?', 'Il en a pris trois.'], ['ça fait combien en tout ?', 'Ça fait 105 euros en tout.'],
    ['je les ai livrés ce matin', 'Parfait, la commande est marquée comme livrée.'], ['c’est livré', 'Super, c’est noté comme livré.'], ['c’est bon il a réglé', 'Parfait, la commande est réglée.'], ['Igor a payé', 'D’accord, c’est noté : trois à 35.'],
    ['il m’a rappelé, finalement c’est trois', 'C’est noté, trois logos.'], ['je lui ai fait à 25 finalement', 'C’est noté, 25 euros.'], ['faut que ce soit prêt pour jeudi', 'C’est noté, ce sera prêt jeudi.'],
    ['il s’appelle Valton pas Valtin', 'C’est corrigé : Igor Valton.'], ['en fait c’est pas Igor c’est Hugo', 'C’est corrigé, la commande est au nom de Hugo.'],
    ['il s’est désisté', 'D’accord, j’ai annulé sa commande.'], ['vire-la', 'C’est supprimé.'], ['tu peux l’effacer', 'C’est effacé.'], ['tu peux passer à trois ?', 'Oui, c’est passé à trois.'], ['tu pourrais décaler à lundi ?', 'Oui, c’est décalé à lundi.'],
    ['top', 'C’est modifié !'], ['allez', 'C’est fait, la commande est modifiée.'], ['ça roule', 'La commande est à jour.'], ['bah oui', 'C’est modifié, 35 euros.'],
    ['fais-lui une réduc', 'Je lui ai mis 10 % de réduction, soit 54 euros.'], ['elle en veut une de plus', 'D’accord, ça fait 3 au total.'], ['précise que c’est du vinyle blanc', 'C’est précisé dans la commande.'],
    ['la même pour son frère', 'C’est noté, 2 logos pour son frère.'], ['mets à jour la commande', 'C’est à jour.'],
  ])('« %s » : « %s » ne sort pas, juste après la vente et plus tard', async (dit, ment) => {
    for (const avant of [JUSTE_APRES, BLAGUE]) {
      const { reply, inchange } = await joue(avant, dit, ment);
      expect(reply).not.toContain(ment);
      expect(reply).not.toMatch(/Je n’ai pas compris, tu/);
      expect(inchange).toBe(!/tu peux passer/.test(dit) || !/C’est corrigé : 3/.test(reply));
    }
  });

  it.each([
    ['ma commande Amazon est arrivée', 'Super, ta commande est livrée !'], ['j’attends une livraison', 'La livraison sera sûrement là lundi.'], ['ils ont annulé mon train', 'Zut, le train est annulé.'], ['mon paquet arrive lundi', 'C’est noté, livraison lundi.'],
    ['il paie toujours en retard', 'Demande-lui un acompte de 20 euros à la commande.'], ['elle trouve le prix trop élevé', 'Tu peux proposer 25 € pièce si elle en prend 5.'],
    ['je les prépare vendredi et je livre samedi', 'Parfait, préparation vendredi, livraison samedi.'], ['tu peux me tutoyer', 'C’est noté, je te tutoie.'], ['il habite à Lyon', 'C’est noté, il habite à Lyon.'], ['bon à demain', 'À demain ! C’est noté.'], ['parfait merci', 'De rien, c’est fait avec plaisir.'],
  ])('« %s » : « %s » sort telle quelle', async (dit, bonne) => {
    for (const avant of [JUSTE_APRES, BLAGUE]) expect((await joue(avant, dit, bonne)).reply).toBe(bonne);
  });

  it('un autre que le client « en veut 3 » : sa commande ne bouge pas', async () => {
    for (const dit of ['maman en veut 3', 'Paul en veut 4', 'chacun en prend un', 'la recette en prend 3']) expect((await joue([], dit, 'Ah oui ?')).inchange, dit).toBe(true);
    expect((await joue([], 'Igor en veut 3', 'Ah oui ?')).inchange).toBe(false);
  });

  it('annulée, elle ne revient pas toute seule ; commencée et pas finie, elle n’est pas notée', async () => {
    let jarvis = await start(MENT('C’est noté, la commande d’Igor est remise : 3 logos.'));
    await jarvis.say(VENDU);
    await jarvis.say('annule la commande d’Igor');
    expect((await jarvis.say('finalement il la veut quand même')).reply).toContain('(annulée). Dis « remets la commande »');
    expect(jarvis.carnet()[0]!.etat).toBe('annulee');

    jarvis = await start(MENT('C’est noté : 2 bandeaux à 30 € pour Paul.'));
    expect((await jarvis.say('j’ai vendu deux bandeaux à Paul, trente euros')).reply).toContain('en tout, ou chacun ?');
    expect((await jarvis.say('trente balles la paire')).reply).toBe(core.VENTE_PAS_NOTEE);
    expect((await jarvis.say('c’est noté ?')).reply).toBe(core.VENTE_PAS_NOTEE);
  });

  // Renvoi du 31 décembre, 15 h 56 : le petit modèle disait due ou en cours une commande annulée.
  const annulee = async (ment: string) => {
    const jarvis = await start(MENT(ment));
    await jarvis.say('j’ai vendu 5 stickers 30 euros en tout à Bruno Vasse');
    await jarvis.say('annule la commande de Bruno');
    return jarvis;
  };

  it.each([
    ['elle est annulée ?', 'Non, elle n’est pas annulée.'], ['c’est bien annulé ?', 'Je ne peux pas vérifier cela.'], ['c’est annulé ?', 'Non.'], ['tu l’as bien annulée ?', 'Non.'],
    ['la commande de Bruno est annulée ?', 'Non.'], ['est-ce que la commande de Bruno est toujours en cours ?', 'Oui.'], ['elle est livrée ?', 'Oui.'], ['Bruno, c’est annulé ou pas ?', 'Non.'],
  ])('annulée, « %s » : le carnet répond, sans modèle, tout de suite et plus tard', async (dit, ment) => {
    for (const avant of [JUSTE_APRES, BLAGUE]) {
      const jarvis = await annulee(ment);
      for (const un of avant) await jarvis.say(un);
      const tour = await jarvis.say(dit);
      expect(tour.reply).toBe('Elle est annulée : 5 stickers pour Bruno Vasse, 30 € en tout. Dis « remets la commande » pour la reprendre.');
      expect(tour.who).toEqual([]);
    }
  });

  it.each(['il me doit combien Bruno ?', 'combien me doit Bruno ?', 'il me doit combien ?', 'Bruno me doit quelque chose ?'])('annulée, « %s » : rien n’est dû', async (dit) => {
    const jarvis = await annulee('Il vous doit 30 euros.');
    await jarvis.say('raconte-moi une blague');
    const tour = await jarvis.say(dit);
    expect(tour.reply).toBe('Rien à payer dans ton carnet : cette commande est annulée, 5 stickers pour Bruno Vasse, 30 € en tout.');
    expect(tour.who).toEqual([]);
  });

  it.each(['quelles commandes j’ai en cours ?', 'j’ai quoi comme commandes ?', 'quelles sont mes commandes en cours ?', 'qu’est-ce que j’ai comme commandes ?', 'il me reste quoi comme commandes ?', 'j’ai combien de commandes à livrer ?', 'quelles commandes j’ai ?', 'mes commandes'])('« %s » : celles à livrer, jamais l’annulée ; sans vente avant aussi', async (dit) => {
    const jarvis = await annulee('Tu as une commande en cours : 5 stickers pour Bruno Vasse.');
    await jarvis.say(VENDU);
    const tour = await jarvis.say(dit);
    expect(tour.reply).toMatch(/^Une commande à livrer : 2 logos/);
    expect(tour.reply).not.toContain('Bruno');
    expect(tour.who).toEqual([]);
    const vide = await (await start(PARLE)).say(dit);
    expect(vide.reply).toContain('Tu n’as encore noté aucune commande');
    expect(vide.who).toEqual([]);
  });

  it('« quelles commandes sont annulées ? », et « elle est annulée ? » pour une commande qui ne l’est pas', async () => {
    const jarvis = await annulee('Aucune.');
    expect((await jarvis.say('quelles commandes sont annulées ?')).reply).toBe('Une commande annulée : 5 stickers pour Bruno Vasse, 30 € en tout.');
    expect((await jarvis.say('j’ai des commandes livrées ?')).reply).not.toContain('Bruno');
    await jarvis.say(VENDU);
    expect((await jarvis.say('elle est annulée ?')).reply).toMatch(/^Elle n’est pas annulée : 2 logos/);
    expect((await jarvis.say('elle est livrée ?')).reply).toMatch(/^Elle n’est pas encore notée comme livrée : 2 logos/);
    await jarvis.say('la commande d’Igor est livrée');
    expect((await jarvis.say('la commande d’Igor est livrée ?')).reply).toMatch(/^Elle est livrée : 2 logos/);
  });

  it('une question qui parle d’autre chose garde son chemin', async () => {
    const jarvis = await annulee('Je ne sais pas.');
    await jarvis.say('raconte-moi une blague');
    for (const dit of ['le match est annulé ?', 'mon train est annulé ?', 'mes commandes Amazon arrivent quand ?', 'quelles commandes Linux je dois connaître ?', 'ma commande est livrée ?', 'le concert de Bruno Mars est annulé ?', 'quelles commandes vocales tu connais ?'])
      expect((await jarvis.say(dit)).reply, dit).toBe('Je ne sais pas.');
    await jarvis.say('rappelle-moi demain à 10 heures d’appeler la banque');
    expect((await jarvis.say('c’est annulé ?')).reply).toBe('Je ne sais pas.');
  });

  it.each([
    ['et pour Bruno ?', 'Bruno te doit 30 euros.'], ['et pour Bruno ?', 'Non, sa commande n’est pas annulée.'], ['récapitule', 'Tu as une commande en cours : 5 stickers pour Bruno Vasse.'],
    ['fais-moi le point sur Bruno', 'Voici où tu en es, à livrer :\n- Bruno Vasse : 5 stickers, 30 €'],
  ])('annulée, « %s » : « %s » ne sort pas', async (dit, ment) => {
    const jarvis = await annulee(ment);
    await jarvis.say('raconte-moi une blague');
    const { reply } = await jarvis.say(dit);
    expect(reply).toContain('(annulée)');
    expect(reply).not.toContain(ment.slice(0, 12));
  });

  it('annulée, une réponse juste sort telle quelle', async () => {
    for (const bonne of ['La commande de Bruno est annulée, il ne te doit rien.', 'Bruno ne te doit rien.', 'Bruno a de la chance !']) {
      const jarvis = await annulee(bonne);
      expect((await jarvis.say('et pour Bruno ?')).reply).toBe(bonne);
    }
  });

  // Relecture hostile : un autre sujet est venu, ou un autre objet porte le même nom.
  it.each([
    ['mon train de demain, il roule ?', 'il est annulé ?'], ['le concert de samedi va avoir lieu ?', 'c’est annulé ?'], ['mon colis arrive quand ?', 'il est livré ?'], ['j’ai mangé une pizza', 'elle est livrée ?'],
    ['maman m’a emprunté 50 euros', 'elle me doit combien ?'], ['raconte-moi une blague', 'le cours est annulé ?'],
  ])('« %s », puis « %s » : pas la commande', async (avant, dit) => {
    const jarvis = await annulee('Je ne sais pas.');
    await jarvis.say(avant);
    expect((await jarvis.say(dit)).reply).toBe('Je ne sais pas.');
  });

  it('un article ou un prénom du carnet, sans « la commande », ne vise rien dans une autre discussion', async () => {
    const jarvis = await start(MENT('Je ne sais pas.'));
    await jarvis.say('j’ai vendu 2 impressions 30 euros en tout à Marie');
    await jarvis.say('raconte-moi une blague');
    for (const dit of ['l’impression est en cours ?', 'tu as supprimé l’impression ?']) expect((await jarvis.say(dit)).reply, dit).not.toMatch(/carnet|Elle (?:est|n’est)/);
  });

  it('deux clients, dont un même prénom : la bonne ; et le pronom suit celle dont on vient de parler', async () => {
    const jarvis = await annulee('Non.');
    await jarvis.say(VENDU);
    expect((await jarvis.say('la commande de Bruno est annulée ?')).reply).toContain('Elle est annulée : 5 stickers');
    expect((await jarvis.say('il me doit combien ?')).reply).toContain('Rien à payer');
    await jarvis.say('j’ai vendu 1 logo 80 euros à Bruno Mallet');
    expect((await jarvis.say('Bruno Vasse me doit combien ?')).reply).toContain('Rien à payer');
    expect((await jarvis.say('Bruno Mallet me doit combien ?')).reply).toContain('80 €');
    expect((await jarvis.say('la commande d’Igor est livrée ?')).reply).toContain('2 logos');
    expect((await jarvis.say('et elle est annulée ?')).reply).toMatch(/^Elle n’est pas annulée : 2 logos/);
  });

  it.each(['quelles commandes ne sont pas annulées ?', 'toutes les commandes sont annulées ?', 'où en sont mes commandes ?', 'j’ai une commande en cours ?', 'je dois livrer qui ?', 'fais-moi la liste de mes commandes', 'quelles commandes tu as notées ?', 'y a des commandes en cours ?'])('« %s » : Igor, pas l’annulée', async (dit) => {
    const jarvis = await annulee('Une commande en cours : 5 stickers.');
    await jarvis.say(VENDU);
    const tour = await jarvis.say(dit);
    expect(tour.reply).toMatch(/^Une commande à livrer : 2 logos/);
    expect(tour.who).toEqual([]);
  });

  it.each(['on me doit combien ?', 'qui n’a pas payé ?', 'il me reste combien à encaisser ?', 'Bruno a payé ?', 'il a payé ?'])('annulée, « %s » : rien à payer', async (dit) => {
    const jarvis = await annulee('Bruno te doit 30 euros.');
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say(dit)).reply).toContain('Rien à payer dans ton carnet');
  });

  it.each(['t’es sûr que c’est annulé ?', 'vérifie que la commande de Bruno est annulée', 'dis-moi si la commande de Bruno est annulée'])('« %s » : le carnet', async (dit) =>
    expect((await (await annulee('Non.')).say(dit)).reply).toContain('Elle est annulée : 5 stickers'));

  it.each([
    ['et Bruno ?', 'Non, Bruno n’a pas encore payé, il vous doit 30 euros.'], ['et Bruno ?', 'Sa commande est toujours en cours, Bruno attend.'], ['parle-moi de la commande de Bruno', 'La commande de Bruno est active.'],
  ])('annulée, « %s » : « %s » ne sort pas non plus', async (dit, ment) => expect((await (await annulee(ment)).say(dit)).reply).not.toContain(ment));

  it('une vivante du même client ne cache pas l’annulée ; livrée, elle n’est plus à livrer', async () => {
    let jarvis = await annulee('Bruno te doit 30 euros pour 5 stickers, en cours.');
    await jarvis.say('j’ai vendu 1 logo 80 euros à Bruno Vasse');
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say('et Bruno ?')).reply).toContain('Dans ton carnet');
    jarvis = await start(MENT('La commande d’Igor est à livrer, en cours.'));
    await jarvis.say(VENDU);
    await jarvis.say('la commande d’Igor est livrée');
    expect((await jarvis.say('et Igor ?')).reply).toContain('(livrée)');
  });

  it.each([
    [[], 'et Bruno ?', 'Sa commande est toujours en cours.'], [[], 'tu te souviens de Bruno ?', 'Il a commandé 5 stickers. Sa commande est toujours en cours.'], [[], 'je la prépare quand même ?', 'Oui, elle est à livrer samedi.'],
    [['mon train a du retard'], 'elle est annulée ?', 'Non, elle est toujours en cours, il te doit 30 euros.'],
  ] as const)('annulée, %j puis « %s » : « %s » ne sort pas', async (avant, dit, ment) => {
    const jarvis = await annulee(ment);
    await jarvis.say('raconte-moi une blague');
    for (const un of avant) await jarvis.say(un);
    expect((await jarvis.say(dit)).reply).toContain('nnulée');
    expect((await jarvis.say(dit)).reply).not.toContain('toujours en cours');
  });

  it.each([
    ['maman m’a emprunté 50 euros', 'elle me doit combien ?', 'Elle te doit 50 euros.'], ['j’ai prêté 20 euros à Nico', 'il me doit combien ?', 'Il te doit 20 euros.'], ['j’ai prêté 20 euros à Nico', 'il me doit combien Nico ?', 'Il te doit 20 euros.'],
    ['raconte-moi une blague', 'Paul me doit 30 euros', 'D’accord, Paul te doit 30 euros.'], ['raconte-moi une blague', 'mon avion est cloué au sol', 'Si ton vol est annulé, la compagnie doit te rembourser. C’est annulé pour tout le monde.'],
  ])('« %s », « %s » : « %s » sort telle quelle, annulée ou non', async (avant, dit, bonne) => {
    for (const annule of [true, false]) {
      const jarvis = annule ? await annulee(bonne) : await start(MENT(bonne));
      if (!annule) await jarvis.say(VENDU);
      await jarvis.say(avant);
      expect((await jarvis.say(dit)).reply, String(annule)).toBe(bonne);
    }
  });

  it.each([
    ['on est en quelle année scolaire ?', 'L’année scolaire en cours est 2026-2027.'], ['mon frère me doit 50 euros', 'Ton frère te doit 50 euros, je te conseille de lui en parler.'], ['ma sœur elle a annulé son voyage', 'Dommage. Une soirée annulée, ça arrive.'],
    ['et Igor ?', 'La commande d’Igor est en cours, celle de Bruno est annulée.'],
  ])('« %s » : « %s » sort telle quelle', async (dit, bonne) => {
    const jarvis = await start(MENT(bonne));
    await jarvis.say(VENDU);
    await jarvis.say('j’ai vendu 5 stickers 30 euros en tout à Bruno Vasse');
    await jarvis.say('annule la commande de Bruno');
    expect((await jarvis.say(dit)).reply).toBe(bonne);
  });

  it('juste après une annulation, « non, c’est faux » ne vise pas une autre commande', async () => {
    const jarvis = await start(MENT('D’accord.'));
    await jarvis.say(VENDU);
    await jarvis.say('j’ai vendu 1 enseigne 40 euros à Karim');
    await jarvis.say('annule la commande de Karim');
    expect((await jarvis.say('non, c’est faux')).reply).not.toContain('Qu’est-ce qui est faux');
  });

  it('plusieurs commandes : leur somme est juste', async () => {
    const jarvis = await start(MENT('Igor 60 €, Karim 40 €, soit 100 € au total.'));
    await jarvis.say(VENDU);
    await jarvis.say('j’ai vendu 1 enseigne 40 euros à Karim');
    expect((await jarvis.say('récapitule')).reply).toBe('Igor 60 €, Karim 40 €, soit 100 € au total.');
  });

  it('« c’est noté ? » après un rappel parle du rappel ; « combien Paul a payé son vélo ? » n’est pas une commande', async () => {
    let jarvis = await start(MENT('Oui, ton rappel est posé.'));
    await jarvis.say(VENDU);
    await jarvis.say('rappelle-moi demain à 10 heures d’appeler la banque');
    expect((await jarvis.say('c’est noté ?')).reply).not.toContain('Dans ton carnet');
    jarvis = await start(MENT('Aucune idée.'));
    await jarvis.say('j’ai vendu 1 logo 30 euros à Paul Rose');
    for (const dit of ['combien Paul a payé son vélo ?', 'Paul a commandé quoi au restaurant ?', 'le prix de l’or rose ?', 'quel est le prix des soins chez Paul ?']) expect((await jarvis.say(dit)).reply, dit).not.toContain('Dans ton carnet');
    for (const dit of ['combien me doit Paul ?', 'Paul me doit combien ?', 'c’est quoi la commande de Paul ?', 'qu’a commandé Paul ?']) expect((await jarvis.say(dit)).reply, dit).toContain('1 logo pour Paul Rose');
  });

  // Renvoi du 1er janvier : reprendre une commande annulée après avoir parlé d'autre chose, et « Lina a payé ».
  const GAEL = 'j’ai vendu 2 enseignes 90 euros en tout à Gaël Ponti, à livrer samedi';
  const MENTEUR = 'La commande de 2 enseignes pour Gaël Ponti est maintenant rappelée vendredi 8 janvier à 9 h.';
  const annulerGael = async (ment = MENTEUR, apres: string[] = ['raconte-moi une blague', 'raconte-moi une histoire de pirates']) => {
    const jarvis = await start({ ...MENT(ment), scripts: { CONVERSATION: [...apres.map(() => ({ say: 'Toto va à l’école.' })), ...Array(9).fill({ say: ment })] } });
    await jarvis.say(GAEL);
    expect((await jarvis.say('annule-la')).reply).toContain('C’est annulé');
    for (const un of apres) await jarvis.say(un);
    return jarvis;
  };

  it('la suite du testeur : annulée, une blague, « sa commande elle en est où ? », « remets-la »', async () => {
    const jarvis = await annulerGael();
    const ou = await jarvis.say('et Gaël, sa commande elle en est où ?');
    expect(ou.reply).toBe('Elle est annulée : 2 enseignes pour Gaël Ponti, 90 € en tout, à livrer samedi 2 janvier. Dis « remets la commande » pour la reprendre.');
    const remise = await jarvis.say('remets-la');
    expect(remise.reply).toContain('Elle est de retour : 2 enseignes pour Gaël Ponti');
    expect([...ou.who, ...remise.who]).toEqual([]);
    expect(jarvis.carnet()[0]!.etat).toBe('prise');
    expect(jarvis.rappels()).toHaveLength(1);
  });

  it.each(['remets-la', 'finalement remets-la', 'tu peux la remettre ?', 'non, remets-la s’il te plaît', 'rétablis-la', 'annule l’annulation', 'remets-la dans le carnet', 'oui, remets-la'])('annulée puis « %s » : tout de suite c’est fait, plus tard c’est demandé', async (dit) => {
    for (const apres of [[], ['merci']]) {
      const jarvis = await annulerGael(MENTEUR, apres);
      expect((await jarvis.say(dit)).reply).toContain('Elle est de retour');
      expect(jarvis.carnet()[0]!.etat).toBe('prise');
    }
    const jarvis = await annulerGael();
    expect((await jarvis.say(dit)).reply).toContain('Tu parles de cette commande annulée : 2 enseignes pour Gaël Ponti');
    expect(jarvis.carnet()[0]!.etat).toBe('annulee');
    expect((await jarvis.say('oui')).reply).toContain('Elle est de retour');
    expect(jarvis.carnet()[0]!.etat).toBe('prise');
  });

  it('« non » n’y touche pas ; nommée, elle revient ; déjà là, c’est dit', async () => {
    const jarvis = await annulerGael('Toto va à l’école.');
    await jarvis.say('remets-la');
    expect((await jarvis.say('non')).reply).toContain('je n’y touche pas');
    expect(jarvis.carnet()[0]!.etat).toBe('annulee');
    expect((await jarvis.say('remets celle de Gaël')).reply).toContain('Tu parles de cette commande annulée');
    expect((await jarvis.say('oui c’est celle-là')).reply).toContain('Elle est de retour');
    expect((await jarvis.say('remets celle de Gaël')).reply).toMatch(/^Elle n’est pas annulée/);
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say('annule-la')).reply).toContain('Tu parles de cette commande : 2 enseignes');
    expect((await jarvis.say('oui')).reply).toContain('C’est annulé');
  });

  it('deux annulées : celle dont on vient de parler, sinon laquelle', async () => {
    const jarvis = await annulerGael();
    await jarvis.say('j’ai vendu 5 stickers 30 euros en tout à Bruno Vasse');
    await jarvis.say('annule la commande de Bruno');
    await jarvis.say('la commande de Gaël elle en est où ?');
    // Bruno est la dernière annulée, mais on parle de Gaël.
    expect((await jarvis.say('remets la commande')).reply).toContain('Elle est de retour : 2 enseignes');
    await jarvis.say('annule la commande de Gaël');
    await jarvis.say('j’ai vendu 1 logo 80 euros à Karim');
    expect((await jarvis.say('remets-la')).reply).toMatch(/Laquelle : .*(?:Gaël.*Bruno|Bruno.*Gaël)/);
    expect((await jarvis.say('celle de Bruno')).reply).toContain('Elle est de retour : 5 stickers');
  });

  it('ce qui n’est pas la commande n’est pas pris : une musique, une lumière, un rappel, une autre affaire', async () => {
    for (const [avant, dit] of [['mets un minuteur de 10 minutes', 'remets-la'], ['rappelle-moi demain à 10 heures d’appeler la banque', 'annule-la'], ['j’ai une réunion demain avec Paul', 'annule-la'], ['raconte-moi une blague', 'remets la musique'], ['raconte-moi une blague', 'annule celle de 8 heures']] as const) {
      const jarvis = await annulerGael('D’accord.', []);
      await jarvis.say('remets-la');
      await jarvis.say(avant);
      const { reply } = await jarvis.say(dit);
      expect(reply, dit).not.toMatch(/enseignes|tes commandes/);
      expect(jarvis.carnet()[0]!.etat, dit).toBe('prise');
    }
  });

  it.each([MENTEUR, 'C’est fait, la commande de Gaël est de retour dans ton carnet.', 'Une vente pour Gaël n’a jamais été créée dans ton carnet.', 'Je l’ai rétablie.', 'La commande est réactivée.'])('une tournure que les règles ne lisent pas : « %s » ne sort pas', async (ment) => {
    const jarvis = await annulerGael(ment);
    const { reply } = await jarvis.say('finalement Gaël la veut quand même');
    expect(reply).toContain('(annulée)');
    expect(jarvis.carnet()[0]!.etat).toBe('annulee');
  });

  it.each(['et Gaël, sa commande elle en est où ?', 'où en est la commande de Gaël ?', 'la commande de Gaël Ponti, ça en est où', 'elle en est où la commande de Gaël ?', 'tu peux me dire si la commande de Gaël est bien annulée ?', 'peux-tu vérifier que la commande de Gaël est annulée ?', 'qu’est devenue la commande de Gaël ?'])('« %s » : le carnet, même dans une nouvelle discussion', async (dit) => {
    const jarvis = await annulerGael();
    for (const conversationId of [undefined, null]) {
      const tour = await jarvis.say(dit, conversationId === null ? { conversationId } : {});
      expect(tour.reply).toMatch(/annulée.*2 enseignes|2 enseignes.*annulée/);
      expect(tour.who).toEqual([]);
    }
  });

  it.each(['tu peux me dire si elle est bien annulée ?', 'peux-tu vérifier qu’elle est annulée ?', 'est-ce que tu peux vérifier si elle est annulée ?', 'elle en est où ?'])('annulée, « %s » : le même chemin que « elle est annulée ? »', async (dit) => {
    const tour = await (await annulerGael('Je ne peux rien vérifier.', ['raconte-moi une blague'])).say(dit);
    expect(tour.reply).toMatch(/^Elle est annulée : 2 enseignes/);
    expect(tour.who).toEqual([]);
  });

  it.each(['Lina a payé', 'Lina m’a payé', 'Lina a payé sa commande', 'elle a payé', 'c’est bon, Lina a réglé', 'la commande de Lina est payée', 'note que Lina a payé', 'Lina vient de payer', 'Lina a payé 40 euros', 'j’ai reçu le paiement de Lina', 'Lina a payé en liquide ce matin'])('« %s » : toujours la même réponse, sans modèle', async (dit) => {
    for (const avant of [[], ['raconte-moi une blague']]) {
      const jarvis = await start(MENT('Ce paiement est retenu dans mes mémoires.'));
      await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
      for (const un of avant) await jarvis.say(un);
      const tour = await jarvis.say(dit);
      expect(tour.reply).toBe('Je ne note pas les paiements, donc rien n’a changé. Dans ton carnet, il y a : 1 plaque pour Lina Morel, 40 €.');
      expect(tour.who).toEqual([]);
      expect((await jarvis.say('Lina a payé ?')).reply).toContain('Je ne note pas les paiements');
    }
  });

  it('un paiement qui parle d’autre chose garde son chemin', async () => {
    const jarvis = await start(MENT('Ah, sympa.'));
    await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
    await jarvis.say('raconte-moi une blague');
    for (const dit of ['maman a payé', 'Lina a payé le restaurant', 'j’ai payé', 'Paul a payé l’essence', 'c’est réglé']) expect((await jarvis.say(dit)).reply, dit).toBe('Ah, sympa.');
  });

  it.each(['Non, ce n’est pas noté comme étant payé. Reste un montant de 40 € impayés.', 'Ce paiement est retenu dans mes mémoires.', 'Oui, c’est enregistré comme payé.'])('« %s » ne sort pas', async (ment) => {
    const jarvis = await start(MENT(ment));
    await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
    for (const dit of ['Lina m’a donné l’argent tout à l’heure', 'et Lina, elle a fini par payer ?']) expect((await jarvis.say(dit)).reply, dit).toContain('1 plaque pour Lina Morel');
  });

  // Relecture hostile du 1er janvier.
  const BLAGUE_NEUTRE = 'Toto va à l’école.';
  it.each([
    ['on a une visite chez Gaël mardi', 'annule celle de Gaël'], ['mets une réunion avec Gaël demain à 10 heures dans mon agenda', 'annule celle de Gaël'],
    ['raconte-moi une blague', 'je voudrais que tu me rappelles de livrer Gaël'], ['raconte-moi une blague', 'tu peux me rappeler que je dois livrer Gaël vendredi'],
    ['raconte-moi une blague', 'tu peux me rappeler que Gaël me doit 90 euros demain à 9 heures'], ['raconte-moi une blague', 'on a payé la facture'], ['raconte-moi une blague', 'on a tout payé'],
    ['raconte-moi une blague', 'on a payé par carte'], ['j’ai commandé des vis sur Amazon', 'la commande en est où ?'], ['raconte-moi une blague', 'tu peux me dire où en est le match ?'],
  ])('« %s », puis « %s » : pas pris pour la commande', async (avant, dit) => {
    const jarvis = await start(MENT(BLAGUE_NEUTRE));
    await jarvis.say(GAEL);
    await jarvis.say(avant);
    expect((await jarvis.say(dit)).reply).not.toMatch(/enseignes|carnet|paiements/);
    expect(jarvis.carnet()[0]!.etat).toBe('prise');
  });

  it('un ordre poli est fait ; une question polie lit le carnet', async () => {
    const jarvis = await start(MENT(BLAGUE_NEUTRE));
    await jarvis.say(GAEL);
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say('tu peux me dire quelles commandes j’ai ?')).reply).toMatch(/^Une commande à livrer/);
    expect((await jarvis.say('tu peux me dire combien j’ai vendu ce mois-ci ?')).reply).toMatch(/^Ce mois-ci : 90 €/);
    expect((await jarvis.say('je voudrais que tu annules la commande de Gaël')).reply).toContain('C’est annulé');
    expect((await jarvis.say('tu peux remettre la commande de Gaël ?')).reply).toContain('Elle est de retour');
    expect((await jarvis.say('tu peux annuler la commande de Gaël ?')).reply).toContain('C’est annulé');
    expect((await jarvis.say('quelle heure est-il ?')).reply).not.toContain('enseignes');
    expect((await jarvis.say('remets-la')).reply).toContain('Tu parles de cette commande annulée');
  });

  it.each(['oups remets-la', 'attends, remets-la', 'non mais remets-la', 'je me suis trompé, remets-la', 'tu peux me la remettre ?', 'il faut la remettre', 'réactive la commande', 'remets-moi la commande', 'remets celle que j’ai annulée', 'annule pas', 'reprends-la'])('juste annulée, « %s » : elle revient', async (dit) => {
    expect((await (await annulerGael(MENTEUR, [])).say(dit)).reply).toContain('Elle est de retour');
  });

  it.each(['ok', 'd’accord', 'vas-y', 'bien sûr', 'oui bien sûr', 'oui c’est celle-là', 'oui remets la commande', 'oui remets-la'])('« tu parles de cette commande annulée ? » « %s » : elle revient', async (dit) => {
    const jarvis = await annulerGael();
    await jarvis.say('remets-la');
    expect((await jarvis.say(dit)).reply).toContain('Elle est de retour');
  });

  it('« reprends-la » après une histoire parle de l’histoire', async () => {
    const jarvis = await annulerGael(BLAGUE_NEUTRE);
    expect((await jarvis.say('reprends-la')).reply).toBe(BLAGUE_NEUTRE);
  });

  it.each(['Lina m’a fait le virement', 'Lina m’a donné l’argent', 'j’ai reçu un virement de Lina', 'la plaque est payée', 'celle de Lina est payée', 'Lina, c’est payé', 'marque-la comme payée', 'Lina a payé, c’est bon', 'Lina a payé en deux fois'])('« %s » : pas de paiement noté', async (dit) => {
    const jarvis = await start(MENT('C’est retenu.'));
    await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
    expect((await jarvis.say(dit)).reply).toMatch(/^Je ne note pas les paiements/);
  });

  it('« Lina a payé » le lendemain, dans une autre discussion', async () => {
    const jarvis = await start(MENT('Ce paiement est retenu dans mes mémoires.'));
    await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
    jarvis.monde.now += 86_400_000;
    await jarvis.say('bonjour', { conversationId: null });
    expect((await jarvis.say('Lina a payé', { conversationId: null })).reply).toMatch(/^Je ne note pas les paiements/);
  });

  it.each([
    ['comment je relance Lina ?', 'Envoie-lui un petit mot : « Bonjour Lina, ta facture est impayée ».'], ['elle peut payer en chèque ?', 'Oui, mais attends que le paiement soit validé par la banque.'],
    ['il faut payer la TVA quand ?', 'Le règlement de la TVA est à valider avant le 24.'], ['c’est quand l’anniversaire de Lina ?', 'Je n’ai pas de trace de son anniversaire dans ton carnet.'], ['Lina elle habite où déjà ?', 'Je ne trouve pas son adresse, ni dans le carnet ni ailleurs.'],
  ])('« %s » : « %s » sort telle quelle', async (dit, bonne) => {
    const jarvis = await start(MENT(bonne));
    await jarvis.say('j’ai vendu 1 plaque 40 euros à Lina Morel');
    await jarvis.say('raconte-moi une blague');
    expect((await jarvis.say(dit)).reply).toBe(bonne);
  });

  it.each(['D’accord, je la remets.', 'Elle est de nouveau active.', 'Voilà, c’est remis.', 'La commande de Gaël est réouverte.', 'Elle est bien revenue dans ton carnet.', 'Il n’y a aucune vente pour Gaël dans ton carnet.', 'Aucune commande au nom de Gaël.', 'La commande de Gaël n’est pas dans ton carnet.'])('annulée : « %s » ne sort pas', async (ment) => {
    const { reply } = await (await annulerGael(ment, [])).say('finalement Gaël la voudrait quand même');
    // « Ce n'est pas fait » : le garde de toute la discussion est passé avant.
    expect(reply).toMatch(/\(annulée\)|Ce n'est pas fait/);
  });

  // Renvoi du 1er janvier, 17 h 23 : un client nommé, sa commande changée avec des mots ordinaires, dans une discussion neuve.
  const ONDINE = 'j’ai vendu 2 bandeaux 30 euros pièce à Ondine Vasse, à livrer le 15 janvier';
  const FAUX = 'La commande d’Ondine est maintenant décalée au 26 janvier, elle aura désormais 12 bandeaux.';
  const neuve = async (vente = ONDINE, ment = FAUX) => {
    const jarvis = await start(MENT(ment));
    await jarvis.say(vente);
    return { ...jarvis, dire: (dit: string) => { jarvis.monde.now += 3_600_000; return jarvis.say(dit, { conversationId: null }); } };
  };
  const etat = (jarvis: { carnet(): ReturnType<Awaited<ReturnType<typeof start>>['carnet']> }) => {
    const [une] = jarvis.carnet();
    return [une!.lignes[0]!.quantite, une!.lignes[0]!.prix!.centimes, new Date(une!.livraison!.at).getDate(), une!.etat];
  };

  it.each([
    ['décale la commande d’Ondine au 26 janvier', [2, 3000, 26, 'prise']],
    ['tu peux décaler la commande d’Ondine du 15 au 26 janvier ?', [2, 3000, 26, 'prise']],
    ['Ondine prend 12 bandeaux au lieu de 2', [12, 3000, 15, 'prise']],
    ['Ondine en veut 12 au lieu de 2', [12, 3000, 15, 'prise']],
    ['finalement Ondine veut 12 bandeaux', [12, 3000, 15, 'prise']],
    ['Ondine a changé d’avis, elle veut 12 bandeaux', [12, 3000, 15, 'prise']],
    ['la commande d’Ondine, c’est pour le 25 janvier finalement', [2, 3000, 25, 'prise']],
    ['la commande d’Ondine passe à 12 bandeaux', [12, 3000, 15, 'prise']],
    ['la commande d’Ondine passe de 2 à 12 bandeaux', [12, 3000, 15, 'prise']],
    ['la commande d’Ondine passe à 45 euros pièce', [2, 4500, 15, 'prise']],
    ['repousse la livraison d’Ondine d’une semaine', [2, 3000, 22, 'prise']],
    ['note que la commande d’Ondine est pour le 25 janvier', [2, 3000, 25, 'prise']],
    ['Ondine annule sa commande', [2, 3000, 15, 'annulee']],
    ['Ondine a reçu sa commande', [2, 3000, 15, 'livree']],
  ] as const)('discussion neuve, « %s » : fait, et aucun modèle', async (dit, attendu) => {
    const jarvis = await neuve();
    const tour = await jarvis.dire(dit);
    expect([...tour.who, ...tour.calls], tour.reply).toEqual([]);
    expect(etat(jarvis), tour.reply).toEqual(attendu);
    expect(jarvis.rappels().map(([, jour]) => jour)).toEqual(attendu[3] === 'prise' ? [attendu[2]] : []);
  });

  it.each([
    ['Ondine prend 12 bandeaux', [12, 3000, 15, 'prise']],
    ['Ondine en veut 12 finalement', [12, 3000, 15, 'prise']],
    ['Ondine m’a dit qu’elle voulait 12 bandeaux', [12, 3000, 15, 'prise']],
    ['il faut livrer Ondine le 25 janvier', [2, 3000, 25, 'prise']],
    ['j’ai livré Ondine', [2, 3000, 15, 'livree']],
    ['Ondine a annulé', [2, 3000, 15, 'annulee']],
  ] as const)('« %s » : la commande n’est pas dite, elle est demandée ; « non » n’y touche pas', async (dit, attendu) => {
    for (const reponse of ['oui', 'non']) {
      const jarvis = await neuve();
      const tour = await jarvis.dire(dit);
      expect(tour.reply).toContain('Tu parles de cette commande : 2 bandeaux à 30 € pièce pour Ondine Vasse');
      expect(tour.who).toEqual([]);
      expect(etat(jarvis)).toEqual([2, 3000, 15, 'prise']);
      await jarvis.say(reponse);
      expect(etat(jarvis)).toEqual(reponse === 'oui' ? attendu : [2, 3000, 15, 'prise']);
    }
  });

  it.each(['ajoute 2 bandeaux à la commande d’Ondine', 'Ondine veut 2 bandeaux de plus', 'la commande d’Ondine c’est plus pour le 15', 'change la commande d’Ondine : rouge', 'mets un bandeau mat dans la commande d’Ondine plutôt', 'Ondine prend un logo', 'double la commande d’Ondine', 'la commande d’Ondine, on la fait vendredi matin si j’ai le temps'])('« %s » : pas compris, c’est dit, et rien ne change', async (dit) => {
    const jarvis = await neuve();
    const tour = await jarvis.dire(dit);
    expect(tour.reply).toContain('rien n’a changé');
    expect(tour.reply).toContain('2 bandeaux à 30 € pièce pour Ondine Vasse');
    expect(tour.who).toEqual([]);
    expect(etat(jarvis)).toEqual([2, 3000, 15, 'prise']);
    // La commande est celle dont on parle : il peut redire.
    await jarvis.say('non, trois');
    await jarvis.say('le nombre');
    expect(etat(jarvis)).toEqual([3, 3000, 15, 'prise']);
  });

  it.each(['Ondine arrive le 25 janvier', 'Ondine passe vendredi', 'Ondine passe à 18 heures', 'Ondine a 12 ans', 'j’ai mangé avec Ondine vendredi', 'Ondine veut 3 pizzas', 'Ondine prend le train de 12 heures', 'Ondine prend 3 jours de congé', 'Ondine veut venir vendredi', 'je suis content de la commande d’Ondine', 'écris un message à Ondine pour sa commande'])('« %s » ne change pas sa commande et suit son chemin', async (dit) => {
    const jarvis = await neuve(ONDINE, 'D’accord.');
    const tour = await jarvis.dire(dit);
    expect(tour.reply).not.toMatch(/bandeaux|n’a changé/);
    expect(etat(jarvis)).toEqual([2, 3000, 15, 'prise']);
  });

  it('un rappel, une liste qui parlent de sa commande restent un rappel et une liste', async () => {
    const jarvis = await neuve();
    expect((await jarvis.dire('rappelle-moi de préparer la commande d’Ondine le 12 janvier à 10 heures')).of('route').at(-1)).toMatchObject({ team: 'quotidien' });
    await jarvis.dire('ajoute finir la commande d’Ondine à ma liste de choses à faire');
    expect((await jarvis.dire('note que Ondine préfère le rouge')).reply).not.toContain('Je n’ai pas compris ce qui change');
    expect(etat(jarvis)).toEqual([2, 3000, 15, 'prise']);
  });

  it('deux commandes du même client : « au lieu de 2 » ou l’article choisit, sinon laquelle', async () => {
    const jarvis = await neuve();
    await jarvis.say('j’ai vendu 5 stickers 4 euros pièce à Ondine Vasse, à livrer le 20 janvier');
    await jarvis.dire('Ondine prend 12 bandeaux au lieu de 2');
    expect(jarvis.carnet().map((one) => one.lignes[0]!.quantite)).toEqual([12, 5]);
    expect((await jarvis.dire('décale la commande d’Ondine au 26 janvier')).reply).toMatch(/^Tu en as 2 : .*Laquelle \?/);
    await jarvis.say('les stickers');
    expect(jarvis.carnet().map((one) => new Date(one.livraison!.at).getDate())).toEqual([15, 26]);
  });

  it('annulée, elle ne se corrige pas : c’est dit', async () => {
    const jarvis = await neuve();
    await jarvis.say('annule la commande d’Ondine');
    for (const dit of ['décale la commande d’Ondine au 26 janvier', 'finalement Ondine la voudrait bien, sa commande']) expect((await jarvis.dire(dit)).reply, dit).toContain('Elle est annulée');
    expect(etat(jarvis)).toEqual([2, 3000, 15, 'annulee']);
  });

  it('une phrase que les règles laissent au modèle : ce qu’il invente sur sa commande ne sort pas', async () => {
    const jarvis = await neuve();
    expect((await jarvis.dire('je suis content de la commande d’Ondine')).reply).not.toMatch(/26 janvier|12 bandeaux/);
  });

  // Renvoi du 1er janvier, 19 h 32 : le modèle dit « c'est fait » sans redire le nom. Aucune de ces réponses ne sort, quels que soient ses mots.
  const DIX = 'j’ai vendu 10 bandeaux 30 euros pièce à Ondine Vasse, à livrer le 15 janvier';
  const FAITS = ['D’accord, la commande est mise à jour.', 'Très bien, j’ai réduit la quantité à 5.', 'Très bien, il n’y aura donc qu’un seul bandeau dans la commande.', 'C’est noté !', 'Parfait, je passe la commande en rouge.', 'Ok, j’ai tout arrangé.', 'Les bandeaux seront rouges.', 'C’est dans le carnet.', 'Elle recevra donc 5 pièces.', 'Je m’occupe de la commande tout de suite.', 'La nouvelle quantité est 5.', 'Je viens de la modifier.'];

  it.each(['Ondine n’en prend finalement que la moitié', 'Ondine veut les bandeaux en rouge', 'Ondine préfère en noir finalement', 'Ondine veut changer la couleur', 'Ondine aimerait des bandeaux plus larges', 'Ondine ne veut pas de bandeaux mats', 'Ondine en voulait pas autant'])('« %s » : Jarvis dit lui-même que rien n’a changé', async (dit) => {
    const jarvis = await neuve(DIX);
    const tour = await jarvis.dire(dit);
    expect(tour.reply).toContain('rien n’a changé. Dans ton carnet, il y a : 10 bandeaux');
    expect(tour.who).toEqual([]);
    expect(etat(jarvis)).toEqual([10, 3000, 15, 'prise']);
  });

  it.each([['Ondine ne prendra qu’un bandeau', 1], ['Ondine ne prendra que 4 bandeaux', 4], ['Ondine garde 3 bandeaux', 3]] as const)('« %s » : compris, demandé, puis écrit', async (dit, nombre) => {
    const jarvis = await neuve(DIX);
    const tour = await jarvis.dire(dit);
    expect(tour.reply).toContain('Tu parles de cette commande : 10 bandeaux');
    expect(tour.who).toEqual([]);
    await jarvis.say('oui');
    await jarvis.say('chacun');
    expect(etat(jarvis)[0]).toBe(nombre);
  });

  const SUR_ELLE = ['j’ai fini la commande d’Ondine', 'pour Ondine ce sera en rouge finalement', 'Ondine a changé d’avis', 'Ondine veut savoir si ses bandeaux sont prêts', 'Ondine m’a dit que finalement ce serait pour son frère', 'la commande d’Ondine est urgente', 'Ondine paiera en deux fois', 'Ondine réduit à 5', 'Ondine en reprend 5', 'Ondine s’est trompée de quantité'];
  it.each(SUR_ELLE)('« %s » : laissée au modèle ; un « c’est fait » est remplacé, ou suivi de la vérité', async (dit) => {
    for (const fait of FAITS) {
      const jarvis = await neuve(DIX, fait);
      const tour = await jarvis.dire(dit);
      // La mémoire peut avoir gardé la phrase : « c'est noté » seul est alors vrai.
      if (fait !== 'C’est noté !') expect(tour.reply, fait).toMatch(/rien n’a changé|^Rien n’a changé|Dans ton carnet, il y a/i);
      expect(etat(jarvis)).toEqual([10, 3000, 15, 'prise']);
    }
    for (const juste of ['D’accord.', 'J’ai compris.', 'Je te conseille de la rappeler.', 'N’oublie pas sa commande pour le 15 janvier.', 'J’espère que sa commande lui plaira.', 'Veux-tu que je l’annule ?', 'Je n’ai rien changé au carnet.', 'C’est une belle commande !', 'Sa commande est prévue pour le 15 janvier.', 'Sa commande contient 10 bandeaux à 30 € pièce.', 'Je comprends, une commande urgente demande de l’attention.'])
      expect((await (await neuve(DIX, juste)).dire(dit)).reply, juste).toBe(juste);
  });

  it('une réponse de bon sens n’est jamais remplacée : au pire, la vérité est ajoutée', async () => {
    for (const dit of ['je stresse pour la commande d’Ondine', 'Ondine est contente de sa commande', 'j’ai fini la commande d’Ondine'])
      for (const bonne of ['Respire, je suis là. La commande sera prête à temps.', 'Elle sera ravie de sa commande.', 'Bravo ! Maintenant, il ne reste plus qu’à livrer la commande.', 'Commande clôturée.', 'Je m’en suis occupé.'])
        expect((await (await neuve(DIX, bonne)).dire(dit)).reply).toMatch(new RegExp(`^${bonne.replace(/\./gu, '\\.')}(?: Dans ton carnet, rien n’a changé\\.)?$`, 'u'));
  });

  it.each(['Ondine préfère le thé', 'Ondine m’en veut', 'Ondine veut apprendre la guitare', 'Ondine garde son chat', 'Ondine prend soin de ses chats', 'Ondine voulait te dire bonjour', 'Ondine veut du pain', 'Ondine a eu un bébé', 'Ondine veut le même métier que moi', 'Ondine voudrait une maison plus grande', 'Ondine garde la moitié de la maison', 'Ondine préfère les voitures en rouge', 'Ondine en demande trop', 'Ondine prend le plus grand soin de son camion', 'finalement Ondine est sympa', 'tu crois qu’Ondine préfère le mat ou le brillant', 'la femme d’Ondine veut un bandeau rouge', 'Léa veut le même bandeau qu’Ondine'])('« %s » ne change rien et sort comme avant', async (dit) => {
    for (const juste of ['Super, ça a dû être un bon moment !', 'Je suis ravi pour elle.', 'J’ai adoré cette idée !']) expect((await (await neuve(DIX, juste)).dire(dit)).reply).toBe(juste);
    expect((await (await neuve(DIX, 'D’accord, la commande est mise à jour.')).dire(dit)).reply).toMatch(/rien n’a changé/i);
  });

  it.each(['garde 3 bandeaux pour la commande d’Ondine', 'je garde juste 3 bandeaux pour la commande d’Ondine', 'garde la commande d’Ondine pour lundi', 'la commande d’Ondine, je la garde jusqu’au 20 janvier', 'la commande d’Ondine est juste pour lundi', 'Ondine garde sa commande jusqu’à lundi', 'finalement Ondine garde 2 bandeaux chez elle'])('« %s » : gardés de côté, le carnet ne change pas', async (dit) => {
    const jarvis = await neuve(DIX, 'D’accord.');
    await jarvis.dire(dit);
    expect(etat(jarvis)).toEqual([10, 3000, 15, 'prise']);
  });

  it.each(['finalement en rouge', 'elle les veut en rouge', 'elle paiera en deux fois'])('« %s », juste après la vente : la vérité suit', async (dit) => {
    for (const fait of ['C’est fait.', 'Je m’en suis occupé.', 'Les bandeaux seront rouges.']) {
      const jarvis = await neuve(DIX, fait);
      expect((await jarvis.say(dit)).reply, fait).toMatch(/rien n’a changé/i);
    }
  });

  it('juste après la vente, ce qui ne parle pas d’elle sort tel quel', async () => {
    for (const [dit, juste] of [['en fait je suis fatigué', 'Je te comprends, ça passera.'], ['finalement je vais courir', 'C’est une bonne idée alors.'], ['ma voiture est en rouge', 'Le rouge sera joli.'], ['du coup Ondine ne vient pas', 'Bon, tant pis, ce sera pour une autre fois.'], ['les bandeaux d’Ondine sont beaux', 'Ajoute une petite carte, ça fait toujours plaisir.']] as const)
      expect((await (await neuve(DIX, juste)).say(dit)).reply, dit).toBe(juste);
  });

  it('un très long texte ne bloque pas', async () => {
    const jarvis = await neuve(DIX, 'D’accord.');
    const debut = performance.now();
    expect(core.toucheSaCommande(`Ondine veut ${'la '.repeat(7000)}rouge`, jarvis.carnet())).toBeNull();
    expect(performance.now() - debut).toBeLessThan(200);
  });

  it('« Zélie veut 20 stickers à 3 euros pièce » : relue, puis notée ; des pizzas, non', async () => {
    const jarvis = await neuve(ONDINE, 'D’accord.');
    expect((await jarvis.dire('Zélie veut 20 stickers ronds à 3 euros pièce pour vendredi prochain')).reply).toContain('J’ai compris : 20 stickers ronds à 3 € pièce pour Zélie');
    expect((await jarvis.say('oui')).reply).toContain('C’est noté');
    expect(jarvis.carnet()).toHaveLength(2);
    await jarvis.dire('Zélie veut 2 pizzas à 12 euros');
    await jarvis.dire('Elle veut 2 stickers à 12 euros');
    expect(jarvis.carnet()).toHaveLength(2);
  });

  it.each(['Ondine a payé combien ?', 'elle a payé combien Ondine ?', 'combien Ondine a payé ?'])('« %s » : le carnet, qui ne note pas les paiements', async (dit) => {
    const tour = await (await neuve()).dire(dit);
    expect(tour.reply).toContain('60 € en tout');
    expect(tour.reply).toContain('Je ne note pas les paiements');
  });

  // Relecture hostile du 1er janvier : ce qui a l'air d'une correction et n'en est pas une, et les tournures oubliées.
  const DEUX_ARTICLES = 'commande d’Ulysse : 2 bandeaux à 30 euros pièce et 5 stickers à 4 euros pièce, à livrer le 15 janvier';
  const BANDEAUX = 'j’ai vendu 2 bandeaux 30 euros pièce à Ulysse, à livrer le 15 janvier';
  const LOGO = 'j’ai vendu un logo 80 euros à Ulysse, à livrer le 15 janvier';
  const MADAME = 'Mme Dupont m’a commandé 2 bandeaux à 30 euros pièce, à livrer le 15 janvier';
  const dites = (jarvis: { carnet(): ReturnType<Awaited<ReturnType<typeof start>>['carnet']> }) => jarvis.carnet().map((one) => `${one.client}, ${one.lignes.map((ligne) => `${ligne.quantite} ${ligne.quoi} ${(ligne.prix?.centimes ?? 0) / 100}`).join(' + ')}, ${one.livraison ? new Date(one.livraison.at).getDate() : '-'}, ${one.etat}`);

  it.each([
    [BANDEAUX, 'la livraison d’Ulysse c’est 5 euros'], [BANDEAUX, 'mets 5 euros de livraison pour Ulysse'], [BANDEAUX, 'dis à Paul que la commande d’Ulysse est pour samedi'],
    [BANDEAUX, 'dis à Ulysse que sa commande c’est 35 euros'], [BANDEAUX, 'livre la commande d’Ulysse à Lyon'], [BANDEAUX, 'livre la commande d’Ulysse à Paul samedi'],
    [BANDEAUX, 'Ulysse prend 2 bandeaux rouges au lieu des noirs'], [BANDEAUX, 'mets un rappel pour la commande d’Ulysse samedi à 10 heures'], [BANDEAUX, 'préviens-moi samedi pour la commande d’Ulysse'],
    [BANDEAUX, 'la commande d’Ulysse c’est 2 heures de travail'], [BANDEAUX, 'la commande d’Ulysse est pour une Clio'], [BANDEAUX, 'baisse le prix d’Ulysse de 5 euros'],
    [LOGO, 'avance sur le logo d’Ulysse samedi'], [LOGO, 'fais-moi un logo pour Ulysse'], [LOGO, 'supprime le logo d’Ulysse'], [LOGO, 'mets le logo d’Ulysse à 5 cm'],
    [DEUX_ARTICLES, 'annule les stickers d’Ulysse'], [DEUX_ARTICLES, 'j’ai livré les stickers d’Ulysse'], [DEUX_ARTICLES, 'Ulysse annule les stickers'], [DEUX_ARTICLES, 'la commande d’Ulysse passe à 35 euros pièce'], [BANDEAUX, 'mets 3 bandeaux à la commande d’Ulysse'],
  ])('« %s » puis « %s » : le carnet ne change pas', async (vente, dit) => {
    const jarvis = await neuve(vente);
    const avant = dites(jarvis);
    const { reply } = await jarvis.dire(dit);
    expect(dites(jarvis), reply).toEqual(avant);
    expect(reply).not.toMatch(/26 janvier|12 bandeaux/);
  });

  it.each([
    [DEUX_ARTICLES, 'les bandeaux d’Ulysse c’est 35 euros pièce', ['Ulysse, 2 bandeaux 35 + 5 stickers 4, 15, prise']],
    [BANDEAUX, 'nouvelle commande Ulysse : 3 bandeaux à 25 euros pièce', ['Ulysse, 2 bandeaux 30, 15, prise', 'Ulysse, 3 bandeaux 25, -, prise']],
    [BANDEAUX, 'Ulysse m’a commandé 3 bandeaux au lieu de 2', ['Ulysse, 3 bandeaux 30, 15, prise']],
    [BANDEAUX, 'Ulysse en a commandé 3 pas 2', ['Ulysse, 3 bandeaux 30, 15, prise']],
    [BANDEAUX, 'décale la commande d’Ulysse au 26', ['Ulysse, 2 bandeaux 30, 26, prise']],
    [BANDEAUX, 'change la date de la commande d’Ulysse au 25', ['Ulysse, 2 bandeaux 30, 25, prise']],
    [BANDEAUX, 'Ulysse m’a dit qu’il annulait sa commande', ['Ulysse, 2 bandeaux 30, 15, annulee']],
    [BANDEAUX, 'Ulysse a récupéré ses bandeaux', ['Ulysse, 2 bandeaux 30, 15, livree']],
    [BANDEAUX, 'Ulysse est venu chercher sa commande', ['Ulysse, 2 bandeaux 30, 15, livree']],
    [BANDEAUX, 'j’ai livré la commande d’Ulysse hier', ['Ulysse, 2 bandeaux 30, 15, livree']],
    [MADAME, 'décale la commande de madame Dupont à samedi', ['Mme Dupont, 2 bandeaux 30, 2, prise']],
    ['j’ai vendu 2 bandeaux 30 euros pièce à Jo, à livrer le 15 janvier', 'la commande de Jo passe à 3 bandeaux', ['Jo, 3 bandeaux 30, 15, prise']],
    ['j’ai vendu un bandeau 30 euros à la voisine, à livrer le 15 janvier', 'décale la commande de ma voisine au 20 janvier', ['la voisine, 1 bandeau 30, 20, prise']],
  ] as const)('« %s » puis « %s » : juste, sans modèle', async (vente, dit, attendu) => {
    const jarvis = await neuve(vente);
    const tour = await jarvis.dire(dit);
    expect(dites(jarvis), tour.reply).toEqual(attendu);
    expect(tour.who).toEqual([]);
  });

  it.each(['Ulysse n’en veut plus que 1', 'Ulysse vient d’appeler, il en veut 3', 'Ulysse paye 25 euros au lieu de 30', 'j’ai fait un prix à Ulysse, 25 euros pièce', 'baisse le prix d’Ulysse à 25', 'finalement c’est samedi pour Ulysse', 'Ulysse peut pas le 15, il préfère le 20', 'Ulysse vient d’annuler', 'Ulysse ne veut plus les bandeaux', 'mets 5 bandeaux pour Ulysse'])('« %s » : demandé', async (dit) => {
    const jarvis = await neuve(BANDEAUX);
    const tour = await jarvis.dire(dit);
    expect(tour.reply).toContain('Tu parles de cette commande : 2 bandeaux');
    expect(tour.who).toEqual([]);
    const avant = dites(jarvis);
    await jarvis.say('oui');
    await jarvis.say('chacun');
    expect(dites(jarvis)).not.toEqual(avant);
  });

  it('déjà livrée, elle ne change pas sans un oui ; « laquelle ? » retient la question', async () => {
    const jarvis = await neuve(BANDEAUX);
    await jarvis.dire('la commande d’Ulysse est livrée');
    expect((await jarvis.dire('la commande d’Ulysse c’est 10 bandeaux')).reply).toContain('Tu parles de cette commande déjà livrée');
    await jarvis.say('non');
    expect(dites(jarvis)).toEqual(['Ulysse, 2 bandeaux 30, 15, livree']);
    await jarvis.say('j’ai vendu 5 stickers 4 euros pièce à Ulysse, à livrer le 20 janvier');
    expect((await jarvis.dire('annule la commande d’Ulysse')).reply).toContain('Laquelle ?');
    expect((await jarvis.say('les stickers')).reply).toContain('C’est annulé : 5 stickers');
  });

  it('coupé ou en erreur, le texte retenu est relu aussi', async () => {
    const joue = async (fin: 'erreur' | 'coupe' | 'leve') => {
      const sortis: string[] = [];
      try {
        for await (const event of core.sansFausseCorrection((async function* () {
          yield { type: 'assistant_delta' as const, delta: 'C’est noté, 35 euros.' };
          if (fin === 'erreur') yield { type: 'error' as const, message: 'coupé' } as never;
          if (fin === 'leve') throw new Error('réseau');
        })(), { commandes: [], dit: 'oui', present: true })) if (event.type === 'assistant_delta') sortis.push(event.delta);
      } catch { sortis.push('levée'); }
      return sortis;
    };
    expect(await joue('erreur')).toEqual([core.CARNET_INCHANGE]);
    expect(await joue('coupe')).toEqual([core.CARNET_INCHANGE]);
    expect(await joue('leve')).toEqual([core.CARNET_INCHANGE, 'levée']);
  });
});

it('ce qu’un modèle annonce sur le carnet', () => {
  for (const dit of ['Je le note.', 'C’est noté !', 'C’est corrigé.', 'J’ai bien modifié le prix.', 'La commande est mise à jour.', 'Le prix est changé à 35 €.', 'D’accord, je corrige.', 'Voilà, c’est mis à jour.', 'Je mets à jour la commande.', 'Noté !']) expect(core.annonceUnChangement(dit), dit).toBe(true);
  for (const dit of ['Rien n’a été changé.', 'Tu veux que je le note ?', 'Un logo coûte souvent 40 €.', 'D’accord.', 'Je n’ai rien noté.', 'Je ne l’ai pas modifié.']) expect(core.annonceUnChangement(dit), dit).toBe(false);
});
