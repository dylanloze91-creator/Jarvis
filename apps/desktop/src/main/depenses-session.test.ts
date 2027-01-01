import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { talk, type TalkOptions } from './conversation.testkit.js';

/** Les tickets en photo (carte 15f) dans la vraie session. Faux Ollama, vrais fichiers ; magasins et montants inventés. */
const root = mkdtempSync(join(tmpdir(), 'jarvis-depenses-'));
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
const { DepensesService, DOSSIER_DEPENSES } = await import('./depenses/service.js');
const { creerLireTicket } = await import('./depenses/lireTicket.js');
const { creerYeux } = await import('./yeux/yeux.js');

const TICKET = { lignes: ['ENCRE 25,75', 'RUBAN 10,00', 'TOTAL HT 35,75', 'TVA 20% 7,15', 'TOTAL TTC 42,90'], fournisseur: 'Papeterie du Port', date: '12/12/2026', articles: ['25,75', '10,00'], total_ht: '35,75', tva: ['7,15'], total_ttc: '42,90', devise: 'EUR' };
const photo = (n: number) => ({ attachments: [{ name: 'photo.jpg', mime: 'image/jpeg' as const, dataBase64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, n, 0xff, 0xd9]).toString('base64') }] });

let n = 0;
async function start(options: TalkOptions & { yeux?: boolean; lectures?: (object | 'boucle' | 'panne')[] } = {}) {
  const base = join(root, `monde-${(n += 1)}`);
  const monde = { now: new Date(2026, 11, 30, 14, 0).getTime(), lectures: [...(options.lectures ?? [])], vues: [] as string[], rendu: 0, pendant: null as (() => Promise<void>) | null };
  const fetchImpl = (async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body) as { messages?: { images?: string[] }[] };
    if (String(url).endsWith('/api/generate')) {
      monde.rendu += 1;
      return new Response('{}');
    }
    monde.vues.push(body.messages!.at(-1)!.images![0]!);
    await monde.pendant?.();
    const lu = monde.lectures.shift() ?? TICKET;
    if (lu === 'panne') return new Response(JSON.stringify({ error: 'boum' }), { status: 500 });
    if (lu === 'boucle') return new Response(JSON.stringify({ error: 'token repeat limit reached' }), { status: 500 });
    return new Response(`${JSON.stringify({ message: { content: JSON.stringify(lu) } })}\n`);
  }) as unknown as typeof fetch;
  const journal: string[] = [];
  const faire = () =>
    new DepensesService({
      dir: () => join(base, 'depenses'),
      documents: () => join(base, 'documents'),
      lireTicket: creerLireTicket({ ollama: () => 'http://127.0.0.1:1', varier: (octets, essai, quart = 0) => new Uint8Array([...octets, essai, quart]), fetchImpl }),
      ventes: async () => ({ centimes: 10_000, sansPrix: 0 }),
      now: () => monde.now,
      log: (line) => void journal.push(line),
    });
  const learned: unknown[] = [];
  const indexed: string[] = [];
  const settings = { yeux: { enabled: options.yeux !== false } };
  const yeux = creerYeux({ getSettings: () => core.parseSettings(settings), regarder: async () => ({ texte: 'Je vois un ticket.', vision: { description: '', texteLu: [], reponse: '', doutes: [], brute: false }, recherches: [], modeleVision: '', parLeChat: false, prive: false }) });
  const jarvis = await talk(core, ChatSession, {
    ...options,
    settings,
    deps: {
      depenses: faire(),
      yeux,
      localLearning: { recordTurn: async (_id: string, messages: unknown) => void learned.push(messages) } as never,
      knowledge: { indexConversation: async (_id: string, text: string) => (indexed.push(text), 0) } as never,
      ...options.deps,
    },
  });
  const dossier = join(base, 'depenses');
  const carnet = () => (existsSync(join(dossier, 'depenses.json')) ? core.carnetDepensesSchema.parse(JSON.parse(readFileSync(join(dossier, 'depenses.json'), 'utf8'))).depenses : []);
  const photos = () => (existsSync(join(dossier, 'photos')) ? readdirSync(join(dossier, 'photos')) : []);
  return { ...jarvis, base, dossier, monde, carnet, photos, faire, journal, learned, indexed };
}
const PARLE = { brain: Array(9).fill('conversation') as string[], scripts: { CONVERSATION: Array(9).fill({ say: 'D’accord.' }) } } satisfies TalkOptions;

describe('« range ce ticket »', () => {
  it('lu deux fois, montré à côté de sa photo, rangé après le oui, avec la photo ; rien n’est su ailleurs', async () => {
    const jarvis = await start();
    const un = await jarvis.say('Range ce ticket', photo(1));
    expect(un.reply).toBe('Je lis : Papeterie du Port, 12 décembre 2026, 42,90 €, dont 7,15 € de TVA. Le compte tombe juste. Je range cette dépense ?');
    expect(un.of('started')[0]!.message.yeux).toBeTruthy();
    expect(jarvis.monde.vues).toHaveLength(2);
    expect(jarvis.monde.vues[0]).not.toBe(jarvis.monde.vues[1]);
    expect(jarvis.monde.rendu).toBe(1);
    expect([jarvis.carnet(), jarvis.photos()]).toEqual([[], []]);
    const deux = await jarvis.say('oui');
    expect(deux.reply).toBe('C’est rangé, avec sa photo : Papeterie du Port, 12 décembre 2026, 42,90 €, dont 7,15 € de TVA. Ce mois-ci : 42,90 € de dépenses, en 1 ticket, dont 7,15 € de TVA. Garde bien le papier : ma photo ne le remplace pas.');
    const [depense] = jarvis.carnet();
    expect(depense).toMatchObject({ total: 4290, tva: 715, prouve: true, etat: 'rangee' });
    expect(readFileSync(join(jarvis.dossier, 'photos', depense!.photo)).toString('base64')).toBe(photo(1).attachments[0]!.dataBase64);
    expect([...un.who, ...deux.who, ...un.calls, ...deux.calls]).toEqual([]);
    expect(JSON.stringify([jarvis.learned, jarvis.indexed, jarvis.journal, await jarvis.audit.list()])).not.toMatch(/Papeterie|42,90|4290/);
  });

  it('montant douteux : demandé, et « oui » ne suffit pas', async () => {
    const jarvis = await start({ lectures: [TICKET, { ...TICKET, total_ttc: '47,90', lignes: ['TOTAL 47,90'] }] });
    expect((await jarvis.say('ajoute cette facture', photo(1))).reply).toContain('Je lis 42,90 € ou 47,90 € pour le total : je ne suis pas sûr. Quel est le total ?');
    expect((await jarvis.say('oui')).reply).toMatch(/^Je n’ai pas compris ta réponse\. Je lis 42,90/);
    expect(jarvis.carnet()).toEqual([]);
    expect((await jarvis.say('42,90')).reply).toContain('Je range cette dépense ?');
    await jarvis.say('oui');
    expect(jarvis.carnet()).toMatchObject([{ total: 4290, tva: 715, prouve: true }]);
  });

  it('un avoir : demandé, jamais rangé comme une dépense ; la photo n’est pas tournée pour rien', async () => {
    const avoir = { ...TICKET, lignes: ['Retour lampe -24,90', 'TOTAL -24,90 €', 'Remboursé sur CB 24,90'], articles: [], total_ht: '', tva: [], total_ttc: '-24,90' };
    const jarvis = await start({ lectures: [avoir, { ...avoir, total_ttc: '24,90' }] });
    expect((await jarvis.say('range ce ticket', photo(1))).reply).toBe('On dirait un avoir ou un remboursement de 24,90 € : de l’argent qui te revient, pas une dépense. Je ne sais pas encore ranger ça. Je le laisse de côté ? Si c’est quand même une dépense, dis-moi son total.');
    expect((await jarvis.say('oui')).reply).toBe('D’accord, je n’ai rien rangé et je ne garde pas la photo.');
    expect((await jarvis.say('combien j’ai dépensé ce mois-ci ?')).reply).toContain('encore rangé aucun ticket');
  });
  it('le même ticket deux fois : la même photo est refusée, une autre photo est signalée', async () => {
    const jarvis = await start();
    await jarvis.say('range ce ticket', photo(1));
    await jarvis.say('oui');
    expect((await jarvis.say('range ce ticket', photo(1))).reply).toMatch(/^Cette photo est déjà rangée : Papeterie du Port/);
    expect(jarvis.monde.vues).toHaveLength(2);
    expect((await jarvis.say('range ce ticket', photo(2))).reply).toContain('Tu as déjà rangé Papeterie du Port, 12 décembre 2026, 42,90 €, dont 7,15 € de TVA : je range celui-ci quand même ?');
    expect((await jarvis.say('laisse tomber')).reply).toContain('je n’ai rien rangé');
    expect([jarvis.carnet().length, jarvis.photos().length]).toEqual([1, 1]);
  });

  it('corriger, annuler, remettre : rien n’est effacé', async () => {
    const jarvis = await start();
    await jarvis.say('range ce ticket', photo(1));
    expect((await jarvis.say('non')).reply).toContain('Qu’est-ce qui est faux ?');
    expect((await jarvis.say('la date c’est hier')).reply).toContain('29 décembre 2026');
    expect((await jarvis.say('range')).reply).toContain('C’est rangé');
    expect((await jarvis.say('non, le total c’est 50 euros')).reply).toBe('Je corrige la dépense que tu viens de ranger ? Elle devient : Papeterie du Port, 29 décembre 2026, 50 €, dont 7,15 € de TVA.');
    expect(jarvis.carnet()).toMatchObject([{ total: 4290 }]);
    expect((await jarvis.say('oui')).reply).toContain('C’est corrigé : Papeterie du Port, 29 décembre 2026, 50 €');
    expect((await jarvis.say('annule la dernière dépense')).reply).toMatch(/^C’est annulé .*Aucune dépense rangée ce mois-ci\.$/);
    expect((await jarvis.say('remets la dépense')).reply).toContain('Elle est de retour');
    expect(jarvis.carnet()).toMatchObject([{ total: 5000, etat: 'rangee', avant: [{ total: 4290 }, { etat: 'rangee' }, { etat: 'annulee' }] }]);
    expect(jarvis.photos()).toHaveLength(1);
    expect((await jarvis.say('ce qui rentre et ce qui sort ce mois-ci')).reply).toContain('100 € de ventes notées, 50 € de dépenses rangées. Il reste 50 €.');
    expect((await jarvis.say('exporte mes dépenses')).reply).toContain('garde les originaux');
    expect(readFileSync(join(jarvis.base, 'documents', DOSSIER_DEPENSES, readdirSync(join(jarvis.base, 'documents', DOSSIER_DEPENSES))[0]!), 'utf8')).toContain('29/12/2026;Papeterie du Port');
  });

  it('une autre phrase ferme la question : un « oui » plus tard ne range rien', async () => {
    const jarvis = await start(PARLE);
    await jarvis.say('range ce ticket', photo(1));
    await jarvis.say('il fait beau aujourd’hui');
    await jarvis.say('oui');
    expect([jarvis.carnet(), jarvis.photos()]).toEqual([[], []]);
    // Le ticket lu n'est pas perdu : il le redemande.
    expect((await jarvis.say('range le ticket')).reply).toContain('42,90 €, dont 7,15 € de TVA. Le compte tombe juste. Je range cette dépense ?');
    expect((await jarvis.say('combien j’ai dépensé ce mois-ci ?')).reply).toContain('dis « range le ticket » pour y revenir');
    await jarvis.say('oui');
    expect(jarvis.carnet()).toEqual([]);
    await jarvis.say('range le ticket');
    expect((await jarvis.say('oui')).reply).toContain('C’est rangé');
  });

  it('une vente entre deux : « le total c’est 40 euros » ne touche plus à la dépense', async () => {
    const ventes = { regarde: (dit: string) => (dit.startsWith('J’ai vendu') ? { sorte: 'ordre', ordre: { sorte: 'vente' } } : null), oublie: () => undefined, prepare: async () => undefined, concerne: () => null, autreTour: () => undefined, bavardage: () => undefined, repond: async () => 'C’est noté.' };
    const jarvis = await start({ ...PARLE, deps: { commandes: ventes as never } });
    await jarvis.say('range ce ticket', photo(1));
    await jarvis.say('oui');
    await jarvis.say('J’ai vendu deux bandeaux à 30 euros en tout');
    await jarvis.say('le total c’est 40 euros');
    await jarvis.say('oui');
    expect(jarvis.carnet()).toMatchObject([{ total: 4290 }]);
  });

  it('deux appareils, le même ticket : rangé une seule fois', async () => {
    const jarvis = await start();
    const telephone = { place: { kind: 'telephone', name: 'essai' } as never };
    await jarvis.say('range ce ticket', photo(1));
    await jarvis.say('range ce ticket', { ...photo(1), ...telephone });
    await jarvis.say('oui', telephone);
    const pc = await jarvis.say('range le ticket');
    expect(pc.reply).toContain('je range celui-ci quand même ?');
    expect((await jarvis.say('oui')).reply).toContain('déjà rangée');
    expect(jarvis.carnet()).toHaveLength(1);
  });

  it('un autre appareil ne répond pas à la question', async () => {
    const jarvis = await start(PARLE);
    await jarvis.say('range ce ticket', { ...photo(1), place: { kind: 'telephone', name: 'essai' } as never });
    await jarvis.say('oui');
    expect(jarvis.carnet()).toEqual([]);
    await jarvis.say('range ce ticket', { ...photo(1), place: { kind: 'telephone', name: 'essai' } as never });
    expect((await jarvis.say('oui', { place: { kind: 'telephone', name: 'essai' } as never })).reply).toContain('C’est rangé');
  });

  it('photo couchée : tournée ; illisible, en panne, yeux coupés : dit, rien de rangé', async () => {
    const vide = { ...TICKET, total_ttc: '', lignes: [] };
    const couche = await start({ lectures: [vide, TICKET, TICKET] });
    expect((await couche.say('range ce ticket', photo(1))).reply).toContain('Je range cette dépense ?');
    const flou = await start({ lectures: ['boucle', 'boucle', 'boucle'] });
    expect((await flou.say('range ce ticket', photo(1))).reply).toContain('Je n’arrive pas à lire ce ticket');
    const panne = await start({ lectures: ['panne'] });
    const out = await panne.say('range ce ticket', photo(1));
    expect(out.reply).toMatch(/^Je n’ai pas pu lire le ticket : .*Rien n’est rangé\.$/);
    expect(panne.monde.rendu).toBe(1);
    const coupes = await start({ yeux: false });
    expect((await coupes.say('range ce ticket', photo(1))).reply).toContain('allume « Les yeux »');
  });

  it('arrêté pendant la lecture : rien n’est demandé ensuite', async () => {
    const jarvis = await start(PARLE);
    jarvis.monde.pendant = async () => jarvis.session.cancel();
    expect((await jarvis.say('range ce ticket', photo(1))).reply).toBe('');
    await jarvis.say('oui');
    expect(jarvis.carnet()).toEqual([]);
  });

  it('un carnet abîmé est mis de côté et dit, jamais un total faux', async () => {
    const jarvis = await start();
    await jarvis.say('range ce ticket', photo(1));
    await jarvis.say('oui');
    writeFileSync(join(jarvis.dossier, 'depenses.json'), 'abîmé');
    for (const nom of readdirSync(jarvis.dossier).filter((one) => one.includes('.bak'))) rmSync(join(jarvis.dossier, nom));
    // Un Jarvis relancé, qui ne l'a pas en mémoire.
    const relance = await talk(core, ChatSession, { deps: { depenses: jarvis.faire() } });
    expect((await relance.say('combien j’ai dépensé ce mois-ci ?')).reply).toContain('ne s’est pas écrit ou ne se lit pas');
    expect(readdirSync(jarvis.dossier).some((nom) => nom.includes('illisible'))).toBe(true);
    expect(jarvis.photos()).toHaveLength(1);
  });

  it('une question sur une photo reste aux yeux ; sans chef d’orchestre, rien ne change', async () => {
    const jarvis = await start();
    expect((await jarvis.say('C’est combien sur ce ticket ?', photo(1))).reply).toBe('Je vois un ticket.');
    const simple = await start({ orchestra: false });
    await simple.say('range ce ticket', photo(1));
    expect(simple.monde.vues).toEqual([]);
  });
});
