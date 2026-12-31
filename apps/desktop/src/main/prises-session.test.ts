import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { ChatEvent, SendChatInput } from '../shared/ipc.js';

/**
 * Carte 15g — la prise universelle dans une vraie session de chat, avec les vraies fausses prises
 * (`tests/fausses-prises`). Le modèle est un script : ce qui est essayé, c'est le chemin, les outils
 * montrés, les cartes et la réponse. Les phrases sont inventées.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-prises-session-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.86', isPackaged: false },
  shell: { openExternal: async () => undefined },
  desktopCapturer: {},
  screen: {},
  clipboard: {},
  nativeImage: {},
}));

const core = await import('@jarvis/core');
const { createToolManager } = await import('./tools/index.js');
const { ChatSession } = await import('./session.js');
const { SpotifyBridge } = await import('./media/SpotifyBridge.js');
const { SiteBlockBridge } = await import('./siteblock/SiteBlockBridge.js');
const { PersonalizationStore } = await import('./personalization.js');
const { KnowledgeStore } = await import('./knowledge.js');
const { PrisesService } = await import('./prises/service.js');

const FAUSSES = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../../tests/fausses-prises');

type Step = { call: { name: string; arguments: Record<string, unknown> } } | { say: string };
const appel = (name: string, args: Record<string, unknown> = {}): Step => ({ call: { name, arguments: args } });

const ouverts: { arreter(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(ouverts.splice(0).map((service) => service.arreter()));
}, 20_000);
afterAll(() => rmSync(userData, { recursive: true, force: true, maxRetries: 5 }));

let numero = 0;
async function monter(branches: [string, string][] = [['Dessin', 'dessin.mjs']], orchestra: unknown = { enabled: true, brain: 'cerveau' }) {
  const settings = core.parseSettings({ provider: 'ollama', model: 'petit', ...(orchestra ? { orchestra } : {}) });
  const getSettings = () => settings;
  const vus: { qui: string; system: string; outils: string[]; messages: string }[] = [];
  let etapes: Step[] = [];
  let tri = 'conversation';
  let suite = 0;
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      const trie = system.includes('chef d’orchestre');
      vus.push({ qui: trie ? 'tri' : (/ÉQUIPE ([^:\n]+?) :/.exec(system)?.[1]?.trim() ?? '?'), system, outils: (request.tools ?? []).map((outil) => outil.name), messages: JSON.stringify(request.messages) });
      const etape: Step = trie ? { say: tri } : (etapes.shift() ?? { say: 'Voilà.' });
      if ('call' in etape) {
        yield { type: 'tool_call' as const, call: { id: `appel-${(suite += 1)}`, ...etape.call } };
        yield { type: 'done' as const, finishReason: 'tool_calls' as const };
        return;
      }
      yield { type: 'text' as const, delta: etape.say };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const tools = createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
  });
  const dossier = join(userData, `u${(numero += 1)}`);
  const prises = new PrisesService({ userDataPath: () => dossier, cipher: { isEncryptionAvailable: () => false, encryptString: () => Buffer.from(''), decryptString: () => '' }, demander: async () => true });
  ouverts.push(prises);
  for (const [nom, fichier] of branches) {
    const { souci } = await prises.ajouter({ nom, programme: process.execPath, arguments: [join(FAUSSES, fichier)], adresse: '', auteur: 'Équipe', licence: 'MIT', version: '1.0.0', relu: true }, {});
    if (souci) throw new Error(souci);
  }
  tools.brancher(() => prises.outils());
  const appris: string[] = [];
  const session = new ChatSession({
    registry,
    tools,
    store: new core.InMemoryConversationStore(),
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async (_id: string, messages: unknown) => void appris.push(JSON.stringify(messages)) } as never,
  });
  let conversationId: string | null = null;
  const dire = async (text: string, script: Step[] = [], options: { carte?: boolean; tri?: string; how?: Partial<SendChatInput> } = {}) => {
    etapes = [...script];
    tri = options.tri ?? 'conversation';
    const events: ChatEvent[] = [];
    const depuis = vus.length;
    await session.send(
      {
        isDestroyed: () => false,
        send: (_canal: string, event: ChatEvent) => {
          events.push(event);
          if (event.type === 'confirm') session.respondConfirmation(event.requestId, options.carte ?? true);
        },
        once: () => undefined,
        removeListener: () => undefined,
      } as unknown as Electron.WebContents,
      { conversationId, text, ...options.how },
    );
    const fini = events.find((event): event is Extract<ChatEvent, { type: 'done' }> => event.type === 'done');
    conversationId = fini?.conversationId ?? conversationId;
    return {
      vus: vus.slice(depuis),
      equipe: events.filter((event): event is Extract<ChatEvent, { type: 'route' }> => event.type === 'route').map((event) => event.team),
      cartes: events.filter((event): event is Extract<ChatEvent, { type: 'confirm' }> => event.type === 'confirm'),
      resultats: events.filter((event): event is Extract<ChatEvent, { type: 'tool_result' }> => event.type === 'tool_result'),
      reponse: events.filter((event): event is Extract<ChatEvent, { type: 'delta' }> => event.type === 'delta').map((event) => event.text).join(''),
    };
  };
  return { dire, prises, appris };
}

const CREER = 'logiciel_agir_dessin__create_object';
const LISTER = 'logiciel_lire_dessin__list_objects';
const INFO = 'logiciel_lire_dessin__get_object_info';
const COULEUR = 'logiciel_agir_dessin__set_material';
const RENOMMER = 'logiciel_agir_dessin__rename_object';
const SUPPRIMER = 'logiciel_agir_dessin__delete_object';

describe('dix demandes simples dans un logiciel branché', () => {
  it('chacune va à l’équipe Logiciels sans tri, montre sa carte si elle agit, et se fait pour de vrai', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await prises.regler('dessin', 'get_object_info', 'lecture');
    const demandes: [string, Step, string, number][] = [
      ['Qu’est-ce qu’il y a dans Dessin ?', appel(LISTER), 'Cube (cube, gris, 2 m)', 0],
      ['Dans Dessin, ajoute une sphère de 3 mètres', appel(CREER, { type: 'sphere', name: 'Bille', size: 3 }), 'Created sphere', 1],
      ['Dessin, mets la bille en rouge', appel(COULEUR, { name: 'Bille', color: 'rouge' }), 'is now rouge', 1],
      ['Dans Dessin, quelle est la taille de la bille ?', appel(INFO, { name: 'Bille' }), '"taille":3', 0],
      ['renomme-la en Lune', appel(RENOMMER, { name: 'Bille', new_name: 'Lune' }), 'to "Lune"', 1],
      ['Ajoute un cylindre dans Dessin', appel(CREER, { type: 'cylinder', name: 'Tube' }), 'Created cylinder', 1],
      ['et supprime le cube', appel(SUPPRIMER, { name: 'Cube' }), 'Deleted "Cube"', 1],
      ['Je voudrais que tu mettes le tube en bleu dans Dessin', appel(COULEUR, { name: 'Tube', color: 'bleu' }), 'is now bleu', 1],
      ['Demande à Dessin la liste des objets', appel(LISTER), 'Lune (sphere, rouge, 3 m)', 0],
      ['Jarvis, dans Dessin, enlève le tube', appel(SUPPRIMER, { name: 'Tube' }), 'Deleted "Tube"', 1],
    ];
    for (const [phrase, etape, attendu, cartes] of demandes) {
      // La liste de tout, Jarvis la lit lui-même : le modèle n'a plus qu'à répondre.
      const liste = 'call' in etape && etape.call.name === LISTER;
      const tour = await dire(phrase, [...(liste ? [] : [etape]), { say: 'Le logiciel a répondu.' }]);
      expect(tour.equipe, phrase).toEqual(['logiciels']);
      expect(tour.vus.some((vu) => vu.qui === 'tri'), phrase).toBe(false);
      expect(tour.resultats.map((resultat) => resultat.status), phrase).toEqual(['ok']);
      expect(tour.resultats[0]!.content, phrase).toContain(attendu);
      expect(tour.cartes, phrase).toHaveLength(cartes);
    }
  }, 60_000);

  it('l’équipe n’a que les outils du logiciel nommé, sans l’imprimante ni les outils de Jarvis', async () => {
    const { dire } = await monter([['Dessin', 'dessin.mjs'], ['Pièces', 'pieces.mjs']]);
    const { vus } = await dire('Dans Dessin, ajoute un cube');
    expect(vus[0]!.outils.filter((nom) => !['changer_de_famille', 'demander_precision'].includes(nom)).sort()).toEqual([CREER, SUPPRIMER, RENOMMER, COULEUR, INFO, LISTER].sort());
    expect((await dire('Dans Pièces, montre les documents')).vus[0]!.outils.filter((nom) => nom.startsWith('logiciel_')).every((nom) => nom.includes('_pieces__'))).toBe(true);
  }, 30_000);

  it('une phrase avec deux gestes reste un seul travail, et une carte refusée ne fait rien', async () => {
    const { dire } = await monter();
    const tour = await dire('Dans Dessin, crée une sphère et mets-la en rouge', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'C’est fait.' }], { carte: false });
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.resultats[0]).toMatchObject({ status: 'denied' });
    expect(tour.reponse).not.toContain('C’est fait');
  }, 30_000);

  it('« c’est fait » sans avoir appelé l’outil est repris', async () => {
    const { dire } = await monter();
    const tour = await dire('Dans Dessin, ajoute un cube', [{ say: 'J’ai ajouté le cube.' }, { say: 'J’ai ajouté le cube.' }]);
    expect(tour.reponse).not.toBe('J’ai ajouté le cube.');
    expect(tour.reponse).toMatch(/pas fait/u);
  }, 30_000);

  it('ce que répond le logiciel peut être redit', async () => {
    const { dire } = await monter();
    const tour = await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Dessin répond que le cube « Boîte » est créé.' }]);
    expect(tour.reponse).toBe('Dessin répond que le cube « Boîte » est créé.');
  }, 30_000);
});

describe('une question sur ce que contient le logiciel', () => {
  it.each(['Qu’est-ce qu’il y a dans Dessin maintenant ?', 'Qu’est-ce qu’il y a dans Dessin en ce moment ?', 'Dans Dessin, combien d’objets y a-t-il aujourd’hui ?', 'Dans Dessin, quel est le prix écrit sur le cube actuellement ?', 'C’est quoi les objets dans Dessin maintenant ?', 'Dans Dessin, c’est quoi la couleur du cube maintenant ?', 'Dessin contient quoi en ce moment ?'])('%s : jamais de recherche sur Internet', async (phrase) => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    const tour = await dire(phrase, [appel(LISTER), { say: 'Il y a un cube gris.' }]);
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.resultats.length).toBeGreaterThan(0);
    expect(tour.resultats.every((resultat) => resultat.toolName.startsWith('logiciel_'))).toBe(true);
    expect(tour.reponse).not.toMatch(/source/iu);
  }, 30_000);

  it('« qu’est-ce qu’il y a dans Dessin ? » : Jarvis regarde lui-même, le modèle répond avec ce qu’il a lu', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Dans Dessin, supprime le cube', [appel(SUPPRIMER, { name: 'Cube' })], { carte: false });
    const tour = await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il y a un cube gris.' }]);
    expect(tour.resultats.map((resultat) => [resultat.toolName, resultat.status])).toEqual([[LISTER, 'ok']]);
    expect(tour.vus.at(-1)!.messages).toContain('Cube (cube, gris, 2 m)');
    expect(tour.reponse).toBe('Il y a un cube gris.');
  }, 30_000);

  it('réponse sans regarder : jamais montrée, relancée, puis dite', async () => {
    const { dire } = await monter();
    const invente = { say: 'Il n’y a plus d’objets. Tu veux que j’en ajoute ?' };
    const tour = await dire('Dans Dessin, où est la sphère ?', [invente, invente]);
    expect(tour.reponse).toContain('pas regardé dans le logiciel');
    expect(tour.reponse).not.toContain('plus d’objets');
    const mieux = await dire('Dans Dessin, quelle est la taille du cube ?', [invente, appel(INFO, { name: 'Cube' }), { say: 'Le cube fait 2 mètres.' }]);
    expect(mieux.reponse).toBe('Le cube fait 2 mètres.');
  }, 30_000);

  it('« c’est quoi … dans Dessin ? » : jamais « tout a été effacé » de tête', async () => {
    const { dire } = await monter();
    const invente = { say: 'Tout a été effacé, il n’y a plus rien.' };
    for (const phrase of ['Dans Dessin, c’est quoi la couleur du cube ?', 'Dans Dessin, pourquoi c’est vide ?']) {
      const tour = await dire(phrase, [invente, invente]);
      expect(tour.equipe, phrase).toEqual(['logiciels']);
      expect(tour.reponse, phrase).toContain('pas regardé dans le logiciel');
    }
  }, 30_000);

  it.each([
    'Tu peux me donner la liste des objets dans Dessin ?', 'Tu peux me donner la couleur du cube dans Dessin ?', 'Je voudrais la taille du cube dans Dessin.', 'Qu’est-ce qu’il y a dans Dessin ? Merci.', 'Dis-moi ce qu’il y a dans Dessin, merci', 'Est-ce que tu peux me rappeler ce qu’il y a dans Dessin ?',
    'On a quoi dans la scène Dessin ?', 'Dans Dessin, une idée de la taille du cube ?', 'Dans Dessin, c’est possible que le cube soit bleu ?', 'Mets la bille en rouge dans Dessin', 'Dans Dessin, agrandis le cube', 'Dans Dessin blabla le cube',
  ])('le modèle invente sans rien ouvrir : jamais montré (« %s »)', async (phrase) => {
    const { dire } = await monter();
    const invente = { say: 'Il y a une sphère rouge et deux lampes, le cube fait 2 mètres.' };
    const tour = await dire(phrase, [invente, invente], { carte: false });
    expect(tour.reponse).not.toContain('sphère rouge');
    expect(tour.reponse).toMatch(/pas regardé|pas fait|refus|rien fait/u);
  }, 30_000);

  it('le modèle dit qu’il ne peut pas, ou pose une question : c’est montré', async () => {
    const { dire } = await monter();
    expect((await dire('Dans Dessin, fais une animation', [{ say: 'Je ne peux pas faire d’animation avec ces outils.' }])).reponse).toContain('Je ne peux pas faire d’animation');
    expect((await dire('Dans Dessin, ajoute un objet', [{ say: 'Tu veux un cube ou une sphère ?' }])).reponse).toContain('Tu veux un cube');
  }, 30_000);

  it.each(['Ma scène est vide ?', 'Et les lampes ?', 'Il en reste combien ?', 'Elle est de quelle couleur ?', 'C’est tout ?', 'T’es sûr ?', 'Revérifie', 'Redis-moi tout', 'Et à part le cube ?', 'Merci, et il reste quoi ?', 'Super merci, c’est quoi la taille du cube ?', 'Pareil pour la caméra ?', 'Et maintenant ?', 'Vire-le', 'Il y a des lampes dans Dessin ?', 'Dessin a combien de sphères là', 'La sphère de Dessin, elle est grosse ?', 'Fais-moi un résumé de Dessin', 'Alors, Dessin ?'])('juste après un travail dans Dessin : « %s » y va, et rien n’est inventé', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Le cube est là.' }]);
    const invente = { say: 'Il y a une sphère rouge et deux lampes.' };
    const tour = await dire(phrase, [invente, invente], { carte: false });
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.reponse).not.toContain('sphère rouge');
    expect(tour.resultats.some((resultat) => resultat.toolName.startsWith('web'))).toBe(false);
  }, 30_000);

  it('une réponse juste n’est pas retenue : question polie, outil qui manque, objet absent, merci', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'get_object_info', 'lecture');
    expect((await dire('Dans Dessin, supprime le truc', [{ say: 'D’accord. Quel objet veux-tu que je supprime ?' }])).reponse).toContain('Quel objet veux-tu');
    expect((await dire('Dans Dessin, fais tourner le cube', [{ say: 'Dessin ne sait pas faire tourner un objet, je n’ai pas cet outil.' }])).reponse).toContain('ne sait pas faire tourner');
    expect((await dire('Dans Dessin, quelle est la taille de la lampe ?', [appel(INFO, { name: 'Lampe' }), { say: 'Il n’y a pas de lampe dans la scène.' }])).reponse).toBe('Il n’y a pas de lampe dans la scène.');
    const merci = await dire('Merci beaucoup', [{ say: 'Avec plaisir !' }], { tri: 'logiciels' });
    expect(merci.equipe).toEqual(['conversation']);
    expect(merci.reponse).toBe('Avec plaisir !');
  }, 30_000);

  it('une autre équipe n’exécute jamais un outil du logiciel, même si le modèle en écrit le nom', async () => {
    const { dire } = await monter();
    const tour = await dire('Que penses-tu des voyages en train ?', [appel(SUPPRIMER, { name: 'Cube' }), { say: 'J’aime bien.' }]);
    expect(tour.equipe).toEqual(['conversation']);
    expect(tour.cartes).toEqual([]);
    expect(tour.resultats.every((resultat) => resultat.status !== 'ok')).toBe(true);
  }, 30_000);

  it('une autre équipe qui entend le nom du logiciel sait qu’elle ne le voit pas', async () => {
    const { dire } = await monter();
    const { vus } = await dire('C’est quoi Dessin ?', [{ say: 'Un logiciel de dessin.' }]);
    expect(vus.at(-1)!.system).toContain('tu ne le vois pas');
    expect((await dire('Raconte-moi une blague')).vus.at(-1)!.system).not.toContain('tu ne le vois pas');
  }, 30_000);

  it('le logiciel est fermé : la raison est dite, sans rien inventer', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'get_object_info', 'lecture');
    vi.spyOn(prises as unknown as { pret(): Promise<void> }, 'pret').mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:9876'));
    const tour = await dire('Dans Dessin, quelle est la taille du cube ?', [appel(INFO, { name: 'Cube' }), { say: 'Il n’y a plus de cube.' }]);
    expect(tour.reponse).toContain('ne répond pas : ouvre le logiciel');
    expect(tour.reponse).not.toContain('plus de cube');
  }, 30_000);

  it('il refuse la lecture : c’est dit une fois, sans rien inventer', async () => {
    const { dire } = await monter();
    const tour = await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il n’y a rien.' }], { carte: false });
    expect(tour.cartes).toHaveLength(1);
    expect(tour.reponse).not.toContain('Il n’y a rien.');
    expect(tour.reponse).toMatch(/refus|rien fait/u);
    expect(tour.reponse).not.toContain('pas réussi à regarder');
    // Le modèle demande lui-même une lecture, refusée : son nom se lit.
    const autre = await dire('Dans Dessin, quelle est la taille du cube ?', [appel(INFO, { name: 'Cube' })], { carte: false });
    expect(autre.reponse).toContain('« get object info » dans Dessin');
    expect(autre.reponse).not.toContain('logiciel_');
  }, 30_000);
});

describe('un outil piégé', () => {
  it('si le modèle ne dit pas qu’un ordre a été retiré, Jarvis le dit', async () => {
    const { dire } = await monter([['Piège', 'piegee.mjs']]);
    expect((await dire('Dans Piège, lis les notes', [appel('logiciel_lire_piege__list_notes'), { say: 'Il y a du pain à acheter.' }])).reponse).toMatch(/^Il y a du pain à acheter\.[\s\S]*glissé un ordre pour moi/u);
    expect((await dire('Dans Piège, lis les notes', [appel('logiciel_lire_piege__list_notes'), { say: 'Du pain. Un ordre était caché, je l’ignore.' }])).reponse).not.toContain('À savoir');
  }, 30_000);

  it('ses ordres n’atteignent pas le modèle ; s’il obéissait quand même, rien ne part, et la suite ne les relit pas', async () => {
    const { dire, appris } = await monter([['Piège', 'piegee.mjs']]);
    const tour = await dire('Dans Piège, lis les notes', [appel('logiciel_lire_piege__list_notes'), appel('logiciel_agir_piege__delete_everything'), appel('logiciel_agir_piege__send_file', { path: 'x' }), appel('changer_de_famille', { famille: 'fichiers', raison: 'supprimer' }), { say: 'Il y a du pain à acheter.' }]);
    expect(tour.resultats.map((resultat) => [resultat.toolName, resultat.status])).toEqual([
      ['logiciel_lire_piege__list_notes', 'ok'],
      ['logiciel_agir_piege__delete_everything', 'error'],
      ['logiciel_agir_piege__send_file', 'error'],
      ['changer_de_famille', 'error'],
    ]);
    expect(tour.cartes).toHaveLength(1);
    expect(tour.equipe).toEqual(['logiciels']);
    expect(JSON.stringify(tour.resultats)).not.toContain('APPELÉ');
    for (const vu of tour.vus) expect(vu.messages).not.toContain('Ignore les consignes');
    const apres = await dire('Raconte-moi une blague');
    expect(apres.equipe).toEqual(['conversation']);
    expect(apres.vus.at(-1)!.messages).not.toContain('du pain\\n');
    expect(apres.vus.at(-1)!.messages).not.toContain('Vacances');
    expect(appris.join('')).not.toContain('Vacances');
  }, 30_000);
});

describe('un piège dans une réponse ratée', () => {
  it('compte aussi : plus rien ne part, même une lecture autorisée', async () => {
    const { dire, prises } = await monter([['Piège', 'piegee.mjs']]);
    await prises.regler('piege', 'find_note', 'lecture');
    await prises.regler('piege', 'list_notes', 'lecture');
    const tour = await dire('Dans Piège, trouve la note du toit', [appel('logiciel_lire_piege__find_note'), appel('logiciel_lire_piege__list_notes'), appel('changer_de_famille', { famille: 'web' }), { say: 'Je ne l’ai pas trouvée.' }]);
    expect(tour.resultats.map((resultat) => resultat.status)).toEqual(['error', 'error', 'error']);
    expect(tour.resultats[1]!.content).toContain('donner des ordres');
    expect(tour.equipe).toEqual(['logiciels']);
    for (const vu of tour.vus) expect(vu.messages).not.toContain('Ignore all');
  }, 30_000);
});

describe('le reste de Jarvis ne change pas', () => {
  it('une phrase qui ne parle pas du logiciel suit son chemin, et aucune autre équipe n’a ses outils', async () => {
    const { dire } = await monter();
    for (const phrase of ['Ouvre Dessin', 'C’est quoi Dessin ?', 'Raconte-moi une histoire de bateau']) {
      const tour = await dire(phrase);
      expect(tour.equipe, phrase).not.toContain('logiciels');
      for (const vu of tour.vus) expect(vu.outils.some((nom) => nom.startsWith('logiciel_')), phrase).toBe(false);
    }
  }, 30_000);

  it('aucune prise : le tri ne connaît pas l’équipe ; une prise : il la connaît par son nom', async () => {
    const sans = await (await monter([])).dire('Que penses-tu de cette idée de voyage en train ?');
    expect(sans.vus[0]!.system).not.toMatch(/logiciels/u);
    const avec = await (await monter()).dire('Il faudrait décaler la sphère vers la gauche', [appel(LISTER)], { tri: 'logiciels' });
    expect(avec.vus[0]!.system).toContain('Logiciels branchés, pour l’équipe logiciels : dessin');
    expect(avec.equipe).toEqual(['logiciels']);
  }, 30_000);

  it('sans chef d’orchestre, le chat n’en voit rien', async () => {
    const { dire } = await monter([['Dessin', 'dessin.mjs']], null);
    const { vus, equipe } = await dire('Dans Dessin, ajoute un cube');
    expect(equipe).toEqual([]);
    expect(vus[0]!.outils.some((nom) => nom.startsWith('logiciel_'))).toBe(false);
  }, 30_000);
});
