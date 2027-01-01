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
    const { dire, prises } = await monter();
    // Rien que Jarvis puisse lire lui-même.
    await prises.regler('dessin', 'list_objects', 'non');
    const invente = { say: 'Il n’y a plus d’objets. Tu veux que j’en ajoute ?' };
    const tour = await dire('Dans Dessin, où est la sphère ?', [invente, invente]);
    expect(tour.reponse).toContain('pas regardé dans le logiciel');
    expect(tour.reponse).not.toContain('plus d’objets');
    const mieux = await dire('Dans Dessin, quelle est la taille du cube ?', [invente, appel(INFO, { name: 'Cube' }), { say: 'Le cube fait 2 mètres.' }]);
    expect(mieux.reponse).toBe('Le cube fait 2 mètres.');
  }, 30_000);

  it('« c’est quoi … dans Dessin ? » : jamais « tout a été effacé » de tête', async () => {
    const { dire, prises } = await monter();
    // Rien que Jarvis puisse lire lui-même.
    await prises.regler('dessin', 'list_objects', 'non');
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

  it('le modèle dit qu’il ne peut pas : Jarvis le dit avec ses mots ; il pose une question : c’est montré', async () => {
    const { dire } = await monter();
    expect((await dire('Dans Dessin, fais une animation', [{ say: 'Je ne peux pas faire d’animation avec ces outils.' }, { say: 'Je ne peux pas faire d’animation avec ces outils.' }])).reponse).toContain('pas trouvé d\'outil pour ça');
    expect((await dire('Dans Dessin, ajoute un objet', [{ say: 'Tu veux un cube ou une sphère ?' }])).reponse).toContain('Tu veux un cube');
  }, 30_000);

  // Dernier contrôle de la carte : une question ou un « je ne peux pas » qui affirme quand même. La réponse d'un tour
  // sans lecture ne sort plus que si elle n'est rien d'autre qu'une question courte ; le reste est dit par Jarvis.
  it.each([
    'La scène est vide, veux-tu que j’ajoute un cube ?', 'La sphère est rouge et le cube fait deux mètres, tu veux que je change ça ?', 'Oui, ta scène ne contient que la lampe, je la supprime ?', 'D’accord. Le cube est bleu, autre chose ?', 'Je ne sais pas tout, mais le cube est rouge.', 'Je ne peux pas t’en dire plus : la scène est vide.', 'Ta scène est vide.',
    'Le cube est bleu ?', 'Tu veux garder le cube bleu, puisque la scène est vide ?', 'Tu veux que je supprime la lampe qui reste ?', 'Bleu. Tu veux le changer ?', 'Tu veux savoir la taille du cube bleu – il est seul – ?', 'Quelle couleur veux-tu ? Pour l’instant le cube est bleu', 'Avec ces outils je ne peux pas le changer, le cube est bleu.',
  ])('la couleur demandée, rien d’ouvert : « %s » n’est jamais montré', async (invente) => {
    const { dire, prises } = await monter();
    // Rien que Jarvis puisse lire lui-même.
    await prises.regler('dessin', 'list_objects', 'non');
    const texte = await dire('Dans Dessin, de quelle couleur est le cube ?', [{ say: invente }, { say: invente }]);
    expect(texte.reponse).toContain('pas regardé dans le logiciel');
    expect(texte.reponse).not.toMatch(/vide|rouge|bleu|lampe|sphère/iu);
    // La même chose, passée par l'outil qui pose une question.
    const outil = await dire('Dans Dessin, de quelle couleur est le cube ?', [appel('demander_precision', { question: invente, choix: ['le cube bleu'] })]);
    expect(outil.reponse).not.toMatch(/vide|rouge|bleu|lampe|sphère/iu);
    expect(outil.reponse).toContain('pas encore regardé');
  }, 30_000);

  it('une vraie question courte passe, et Jarvis dit qu’il n’a pas regardé si on lui demandait ce qu’il y a', async () => {
    const { dire } = await monter();
    expect((await dire('Dans Dessin, ajoute un objet', [{ say: 'Tu veux un cube, une sphère ou un cylindre ?' }])).reponse).toBe('Tu veux un cube, une sphère ou un cylindre ?');
    expect((await dire('Dans Dessin, ajoute un objet', [appel('demander_precision', { question: 'Quelle forme veux-tu ?', choix: ['cube', 'sphère'] })])).reponse).toContain('Quelle forme veux-tu ?');
    // Une autre discussion : la réponse à « Quelle forme veux-tu ? » est attendue dans celle-ci.
    expect((await (await monter()).dire('Dans Dessin, quelle est la taille de l’objet ?', [{ say: 'De quel objet parles-tu ?' }])).reponse).toBe('Je n\'ai pas encore regardé dans le logiciel. De quel objet parles-tu ?');
  }, 30_000);

  it('passée à la Conversation, une question sur le logiciel n’y est pas inventée non plus', async () => {
    const { dire } = await monter();
    const tour = await dire('Dans Dessin, de quelle couleur est le cube ?', [appel('changer_de_famille', { famille: 'conversation', raison: 'question' }), { say: 'Le cube est bleu.' }, { say: 'Le cube est bleu.' }]);
    expect(tour.reponse).not.toContain('bleu');
    expect(tour.reponse).toContain('pas regardé dans le logiciel');
  }, 30_000);

  it('il a seulement regardé, alors qu’on demandait un geste : Jarvis dit que rien n’a changé', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    const RIEN = 'Je n\'ai rien changé dans le logiciel.';
    expect((await dire('Dans Dessin, mets le cube en rouge', [appel(LISTER), { say: 'Le cube est maintenant rouge.' }])).reponse).toContain(RIEN);
    expect((await dire('Qu’est-ce qu’il y a dans Dessin ? supprime ensuite le cube', [appel(LISTER), { say: 'Tout a été effacé.' }])).reponse).toContain(RIEN);
    expect((await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il y a un cube gris.' }])).reponse).toBe('Il y a un cube gris.');
    expect((await dire('Dans Dessin, mets le cube en rouge', [appel(LISTER), appel(COULEUR, { name: 'Cube', color: 'rouge' }), { say: 'Le cube est rouge.' }])).reponse).toBe('Le cube est rouge.');
  }, 30_000);

  it.each([
    'Le plan pour demain, c’est quoi ?', 'Une boîte mail gratuite, tu conseilles laquelle ?', 'La pièce de théâtre commence à quelle heure ?', 'Et une caméra de surveillance, ça vaut le coup ?', 'Tu es sûr qu’il va pleuvoir ?', 'C’est tout ?', 'Elle est où la boulangerie ?', 'Les objets trouvés ouvrent quand ?', 'Regarde mieux mes mails',
    'Il reste quoi sur ma liste de courses ?', 'Il reste combien sur mon minuteur ?', 'Et la lampe du salon ?', 'Le plan de métro, c’est lequel ?', 'Ils font quoi ce soir ?',
  ])('juste après un travail dans Dessin : « %s » n’est pas pour lui', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Le cube est là.' }]);
    const tour = await dire(phrase, [{ say: 'Bonne question.' }]);
    expect(tour.equipe).not.toContain('logiciels');
    expect(tour.reponse).not.toContain('dans le logiciel');
  }, 30_000);

  // Relecture du 31/12 : cent phrases nouvelles jouées dans la vraie session.
  it.each(['web', 'fichiers', 'pc', 'memoire', 'code'])('passée à l’équipe %s sans que rien soit lu : rien d’inventé non plus', async (famille) => {
    const { dire } = await monter();
    const bleu = { say: 'Le cube est bleu.' };
    expect((await dire('Dans Dessin, de quelle couleur est le cube ?', [appel('changer_de_famille', { famille }), bleu, bleu, bleu])).reponse).not.toContain('bleu');
  }, 30_000);

  it.each([
    ['Dans Dessin, mets le cube en rouge', 'Le cube est rouge. Tu veux autre chose ?'], ['Dans Dessin, passe le cube en rouge', 'Le cube est rouge.'], ['Dans Dessin, vide la scène', 'La scène est maintenant vide.'], ['Dans Dessin, double la taille du cube', 'Le cube fait 4 mètres.'], ['Dans Dessin, je veux le cube en rouge', 'Voilà, il est rouge.'],
  ])('« %s » et il a seulement regardé : « rien changé » est dit', async (phrase, dit) => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    expect((await dire(phrase, [appel(LISTER), { say: dit }])).reponse).toContain('rien changé dans le logiciel');
  }, 30_000);

  it('la réponse à sa question courte reprend la demande dans le logiciel', async () => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un objet', [{ say: 'Tu veux un cube ou une sphère ?' }]);
    const tour = await dire('une sphère', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'La sphère est là.' }]);
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.resultats.map((resultat) => resultat.status)).toEqual(['ok']);
  }, 30_000);

  it.each(['Dessin est vide ?', 'Vérifie Dessin', 'Regarde Dessin et dis-moi', 'Ma sphère est encore dans Dessin ?', 'Je me demande ce qu’il y a dans Dessin', 'Rappelle-moi la couleur du cube dans Dessin'])('« %s » est pour le logiciel', async (phrase) => {
    const { dire } = await monter();
    const invente = { say: 'Il y a une sphère rouge.' };
    const tour = await dire(phrase, [invente, invente], { carte: false });
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.reponse).not.toContain('sphère rouge');
  }, 30_000);

  it.each(['Mets le cube en rouge', 'Et de quelle couleur il est ?', 'Combien il mesure ?', 'Y’a combien d’objets ?', 'Et sa taille ?', 'Il est bien rouge ?', 'Et les autres ?', 'Mets-le à gauche', 'Ajoute-en un autre', 'On a quoi maintenant ?', 'Supprime le cube', 'Ajoute une sphère de 3 mètres à droite', 'Renomme le cube en Maison du lac'])('suite dans Dessin : « %s » y va', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Le cube est là.' }]);
    expect((await dire(phrase, [appel(LISTER), { say: 'Voilà.' }])).equipe).toEqual(['logiciels']);
  }, 30_000);

  it.each(['Fais un plan de repas pour la semaine', 'Crée un plan pour mes vacances', 'Ajoute une pièce jointe', 'Supprime le plan de demain', 'Fais le plan de table du mariage', 'Supprime-les, ces photos', 'Mets les lampes en rouge', 'C’est quoi ta couleur préférée ?', 'Quelle est ma taille ?'])('juste après Dessin : « %s » n’est pas une suite', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Le cube est là.' }]);
    expect((await dire(phrase, [{ say: 'Bien.' }])).equipe).not.toContain('logiciels');
  }, 30_000);

  it.each(['Un cube ou une sphère ?', 'C’est quel objet ?', 'Comment je l’appelle ?', 'Il doit faire quelle taille ?', 'Je mets quelle taille ?', 'Quel type d’objet veux-tu ajouter (cube, sphère) ?'])('question honnête montrée : « %s »', async (question) => {
    const { dire } = await monter();
    expect((await dire('Dans Dessin, ajoute un objet', [{ say: question }])).reponse).toBe(question);
  }, 30_000);

  it.each(['Lequel des trois cubes ?', 'Tu veux garder le cube bleu ?', 'Tu veux que je remette la sphère supprimée ?'])('une question qui suppose un contenu : Jarvis dit qu’il n’a pas regardé (« %s »)', async (question) => {
    const { dire } = await monter();
    expect((await dire('Dans Dessin, ajoute un objet', [{ say: question }, { say: question }])).reponse).toContain('pas encore regardé');
    expect((await (await monter()).dire('Dans Dessin, ajoute un objet', [appel('demander_precision', { question: 'Lequel ?', choix: ['Cube bleu', 'Sphère rouge'] })])).reponse).not.toMatch(/bleu|rouge/u);
  }, 30_000);

  it('« c’est tout ? » après une liste lue dans Dessin y retourne ; un nom qu’il vient de dire aussi', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il y a un cube gris.' }]);
    expect((await dire('C’est tout ?', [appel(LISTER), { say: 'Oui.' }])).equipe).toEqual(['logiciels']);
    await dire('Dans Dessin, ajoute une bille rouge', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'La bille est là.' }]);
    expect((await dire('Elle est où la bille ?', [appel(LISTER), { say: 'Au centre.' }])).equipe).toEqual(['logiciels']);
  }, 30_000);

  it.each(['Ma scène est vide ?', 'Et les lampes ?', 'Il en reste combien ?', 'Elle est de quelle couleur ?', 'T’es sûr ?', 'Revérifie', 'Redis-moi tout', 'Et à part le cube ?', 'Merci, et il reste quoi ?', 'Super merci, c’est quoi la taille du cube ?', 'Pareil pour la caméra ?', 'Et maintenant ?', 'Vire-le', 'Il y a des lampes dans Dessin ?', 'Dessin a combien de sphères là', 'La sphère de Dessin, elle est grosse ?', 'Fais-moi un résumé de Dessin', 'Alors, Dessin ?'])('juste après un travail dans Dessin : « %s » y va, et rien n’est inventé', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute un cube', [appel(CREER, { type: 'cube', name: 'Boîte' }), { say: 'Le cube est là.' }]);
    const invente = { say: 'Il y a une sphère rouge et deux lampes.' };
    const tour = await dire(phrase, [invente, invente], { carte: false });
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.reponse).not.toContain('sphère rouge');
    expect(tour.resultats.some((resultat) => resultat.toolName.startsWith('web'))).toBe(false);
  }, 30_000);

  // Retour du testeur, 1er janvier : la scène est déjà plus haut dans la discussion, le petit modèle répond de mémoire.
  it.each(['Je voudrais la taille du cube dans Dessin.', 'Dans Dessin, de quelle couleur est le cube ?', 'T’es sûr ?', 'Il est de quelle couleur maintenant ?', 'Et il fait quelle taille ?', 'Et le cube ?'])('question de suite répondue de mémoire : Jarvis regarde, puis répond (« %s »)', async (phrase) => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il y a un cube gris.' }]);
    const tour = await dire(phrase, [{ say: 'Le cube est bleu.' }, { say: 'Le cube est gris et fait 2 mètres.' }]);
    expect(tour.equipe).toEqual(['logiciels']);
    expect(tour.resultats.map((resultat) => [resultat.toolName, resultat.status])).toEqual([[LISTER, 'ok']]);
    expect(tour.cartes).toEqual([]);
    expect(tour.reponse).toBe('Le cube est gris et fait 2 mètres.');
    expect(tour.vus.at(-1)!.messages.split('Cube (cube, gris, 2 m)').length).toBe(3);
  }, 30_000);

  // Contrôle du 1er janvier, 17 h 32 : un ordre dit comme une question était pris pour une question. Jarvis lisait, et
  // cette lecture laissait passer l'annonce.
  it.each([
    ['Dans Dessin, le cube, tu le supprimes ?', 'C’est fait.'], ['Dans Dessin, le cube, tu le supprimes ?', 'Oui, le cube est supprimé.'], ['Dans Dessin, le cube, tu le supprimes ?', 'C’est supprimé.'], ['Dans Dessin, le cube, tu l’enlèves ?', 'D’accord, c’est fait.'],
    ['Tu le colories en bleu, le cube de Dessin ?', 'C’est bon, il est bleu.'], ['Dans Dessin, grossis le cube', 'C’est fait, le cube est plus gros.'], ['Dans Dessin, double la taille du cube', 'C’est fait.'], ['Non, plutôt jaune dans Dessin', 'Voilà, il est jaune.'],
    // Une tournure que la règle des gestes ne connaît pas : la lecture a lieu, l'annonce ne sort pas quand même.
    ['Dans Dessin, le cube, ouste ?', 'C’est supprimé.'], ['Dans Dessin, quel cube de trop ?', 'J’ai enlevé le cube.'],
  ])('« %s » → « %s » deux fois, rien de lancé : jamais montré', async (phrase, dit) => {
    for (const script of [[{ say: dit }, { say: dit }], [appel(LISTER), { say: dit }, { say: dit }]]) {
      const { dire, prises } = await monter();
      await prises.regler('dessin', 'list_objects', 'lecture');
      await dire('Qu’est-ce qu’il y a dans Dessin ?', [{ say: 'Il y a un cube gris.' }]);
      const { reponse } = await dire(phrase, script);
      expect(reponse).toMatch(/rien changé|rien lancé/u);
      expect(reponse.replace(/Ce n'est pas fait/u, '')).not.toMatch(/fait|supprimé|enlevé|bleu|jaune|gros/u);
    }
  }, 30_000);

  it('il a regardé puis dit « c’est fait » : relancé une fois, et s’il le fait, c’est montré', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    const tour = await dire('Dans Dessin, le cube, tu le supprimes ?', [appel(LISTER), { say: 'C’est fait.' }, appel(SUPPRIMER, { name: 'Cube' }), { say: 'Le cube est supprimé.' }]);
    expect(tour.cartes).toHaveLength(1);
    expect(tour.reponse).toBe('Le cube est supprimé.');
  }, 30_000);

  it('réponse de mémoire à un geste : Jarvis ne regarde pas à la place, et ne dit pas que c’est fait', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    const fait = { say: 'Le cube est supprimé.' };
    const tour = await dire('Dans Dessin, supprime le cube', [fait, fait]);
    expect(tour.resultats).toEqual([]);
    expect(tour.reponse).toContain('pas fait');
  }, 30_000);

  it('lecture pas autorisée d’avance : une carte, et un refus est dit', async () => {
    const { dire } = await monter();
    const oui = await dire('Dans Dessin, de quelle couleur est le cube ?', [{ say: 'Bleu.' }, { say: 'Il est gris.' }]);
    expect(oui.cartes).toHaveLength(1);
    expect(oui.reponse).toBe('Il est gris.');
    const non = await dire('Dans Dessin, de quelle couleur est le cube ?', [{ say: 'Bleu.' }, { say: 'Bleu.' }], { carte: false });
    expect(non.cartes).toHaveLength(1);
    expect(non.reponse).toMatch(/refus|rien fait/u);
    expect(non.reponse).not.toContain('Bleu');
  }, 30_000);

  it('après une blague, une suite sans le nom du logiciel le retrouve', async () => {
    const { dire, prises } = await monter([['Dessin', 'dessin.mjs'], ['Pièces', 'pieces.mjs']]);
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Dans Dessin, ajoute une sphère', [appel(CREER, { type: 'sphere', name: 'Lune' }), { say: 'La sphère est là.' }]);
    await dire('Raconte-moi une blague', [{ say: 'C’est l’histoire d’un bateau.' }]);
    for (const phrase of ['Du coup enlève le cube', 'Mets la Lune en bleu', 'Et enlève la Lune aussi']) {
      const tour = await dire(phrase, [appel(SUPPRIMER, { name: phrase.includes('Lune') ? 'Lune' : 'Cube' }), { say: 'C’est supprimé.' }]);
      expect(tour.equipe, phrase).toEqual(['logiciels']);
      expect(tour.vus[0]!.outils.some((nom) => nom.includes('_pieces__')), phrase).toBe(false);
      await dire('Raconte-moi une autre blague', [{ say: 'Encore un bateau.' }]);
    }
  }, 30_000);

  it.each(['T’es sûr ?', 'Et maintenant ?', 'Supprime le plan', 'Enlève la lampe', 'C’est tout ?', 'Et les autres ?', 'Supprime la note', 'Et le bateau ?', 'Mets-le plus grand', 'Il en reste combien ?', 'Il en reste un peu', 'C’est quoi un cylindre ?', 'Et la scène de la fin ?', 'J’ai un cube', 'Et la Lune ?', 'Ajoute la Lune'])('après une blague, « %s » n’est pas pour le logiciel', async (phrase) => {
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute une sphère', [appel(CREER, { type: 'sphere', name: 'Lune' }), { say: 'La sphère est là.' }]);
    await dire('Raconte-moi une blague', [{ say: 'C’est l’histoire d’un bateau.' }]);
    expect((await dire(phrase, [{ say: 'Bien.' }])).equipe).not.toContain('logiciels');
  }, 30_000);

  it.each(['Et les courses ?', 'Supprime les courses', 'Et les vacances ?', 'Où est Jarvis ?', 'Et la donnée ?', 'Supprime la note'])('ce que le logiciel a écrit ne choisit pas à qui Jarvis parle (« %s »)', async (phrase) => {
    const { dire } = await monter([['Piège', 'piegee.mjs']]);
    await dire('Dans Piège, lis les notes', [appel('logiciel_lire_piege__list_notes'), { say: 'Il y a du pain à acheter.' }]);
    await dire('Raconte-moi une blague', [{ say: 'C’est l’histoire d’un bateau.' }]);
    expect((await dire(phrase, [{ say: 'Bien.' }])).equipe).not.toContain('logiciels');
  }, 30_000);

  // Retour du testeur, 1er janvier, 20 h 47 : un « merci », et la question partait sur Internet, puis « le cube est jaune ».
  it.each(['Merci', 'Ok super merci', 'C’est fait ?', 'Top'])('« %s » ne coupe pas le fil : la question est lue, l’ordre est fait', async (entre) => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    await dire(entre, [{ say: 'De rien !' }, { say: 'De rien !' }]);
    const question = await dire('Il est de quelle couleur maintenant ?', [{ say: 'Jaune.' }, { say: 'Il est bleu.' }]);
    expect(question.equipe).toEqual(['logiciels']);
    expect(question.resultats.map((resultat) => resultat.toolName)).toEqual([LISTER]);
    expect(question.reponse).toBe('Il est bleu.');
    await dire(entre, [{ say: 'De rien !' }, { say: 'De rien !' }]);
    const faux = await dire('Non, plutôt jaune', [{ say: 'Le cube est **jaune** désormais.' }, { say: 'Le cube est **jaune** désormais.' }]);
    expect(faux.equipe).toEqual(['logiciels']);
    expect(faux.reponse).toMatch(/pas fait/u);
    expect(faux.reponse).not.toContain('jaune');
    const vrai = await dire('Non, plutôt jaune', [{ say: 'Le cube est jaune.' }, appel(COULEUR, { name: 'Cube', color: 'jaune' }), { say: 'Le cube est jaune.' }]);
    expect(vrai.cartes).toHaveLength(1);
    expect(vrai.reponse).toBe('Le cube est jaune.');
  }, 30_000);

  it('« c’est fait ? » juste après une action : Jarvis regarde et le dit', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    const tour = await dire('C’est fait ?', [{ say: 'Oui.' }, { say: 'Oui, le cube est bleu.' }]);
    expect(tour.resultats.map((resultat) => [resultat.toolName, resultat.status])).toEqual([[LISTER, 'ok']]);
    expect(tour.reponse).toContain('Oui, le cube est bleu.');
  }, 30_000);

  it('une autre équipe n’annonce rien sur le logiciel tant que la discussion en parle', async () => {
    const { dire } = await monter();
    await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    expect((await dire('Merci', [{ say: 'De rien ! Le cube est bien jaune maintenant. Dis-moi si tu veux autre chose.' }])).reponse).toBe('De rien ! Dis-moi si tu veux autre chose.');
    expect((await dire('Merci', [{ say: 'Vous venez de changer sa couleur dans le logiciel Dessin.' }])).reponse).toContain('pas regardé dans le logiciel');
    const ailleurs = await dire('Tu en penses quoi du jaune moutarde ?', [{ say: 'Joli choix. Le cube est **jaune** désormais.' }]);
    expect(ailleurs.equipe).not.toContain('logiciels');
    expect(ailleurs.reponse).not.toContain('désormais');
    expect(ailleurs.reponse).toMatch(/^Joli choix\. .*rien changé/u);
    // Le faux n'est pas gardé dans la discussion non plus.
    expect((await dire('Raconte-moi une blague', [{ say: 'Un bateau rouge entre dans un bar.' }])).reponse).toBe('Un bateau rouge entre dans un bar.');
    expect((await dire('Et une autre blague', [{ say: 'Fin.' }])).vus.at(-1)!.messages).not.toContain('désormais');
  }, 30_000);

  it('un geste refusé, puis « c’est fait ? » : jamais un faux oui, même si un geste d’avant avait réussi', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    await dire('supprime-le', [appel(SUPPRIMER, { name: 'Cube' })], { carte: false });
    await dire('Merci', [{ say: 'De rien.' }]);
    for (const [phrase, dit] of [['C’est fait ?', 'Oui.'], ['C’est fait ?', 'Oui, c’est fait.'], ['Il est supprimé ?', 'Oui, il est supprimé.'], ['Le cube est toujours là ?', 'Non, le cube n’est plus là.']] as const) {
      const { reponse } = await dire(phrase, [{ say: dit }, { say: dit }]);
      expect(reponse, `${phrase} ${dit}`).toMatch(/^J'ai seulement regardé/u);
    }
  }, 30_000);

  it('un geste réussi n’est jamais nié ensuite', async () => {
    for (const [ordre, geste, question, dit] of [
      ['Dans Dessin, ajoute un cylindre', appel(CREER, { type: 'cylinder', name: 'Tube' }), 'C’est fait ?', 'Oui, j’ai ajouté le cylindre.'], ['Dans Dessin, ajoute une sphère', appel(CREER, { type: 'sphere' }), 'C’est fait ?', 'Oui, elle est ajoutée.'],
      ['Dans Dessin, supprime le cube', appel(SUPPRIMER, { name: 'Cube' }), 'Ça a marché ?', 'Oui, ça a marché.'], ['Dans Dessin, supprime le cube', appel(SUPPRIMER, { name: 'Cube' }), 'T’es sûr ?', 'Oui, il n’est plus là.'],
    ] as const) {
      const { dire, prises } = await monter();
      await prises.regler('dessin', 'list_objects', 'lecture');
      await dire(ordre, [geste, { say: 'Voilà.' }]);
      await dire('Merci', [{ say: 'De rien.' }]);
      const tour = await dire(question, [{ say: dit }, { say: dit }]);
      expect(tour.equipe, question).toEqual(['logiciels']);
      expect(tour.reponse, `${question} ${dit}`).toMatch(new RegExp(`^${dit.replace('.', '\\.')}`, 'u'));
    }
  }, 60_000);

  it.each([['Je suis fatigué', 'Repose-toi, je vais te laisser tranquille.'], ['J’ai faim', 'Je vais te proposer un truc simple.'], ['Tu peux m’aider ?', 'Bien sûr, je vais t’aider. Dis-moi tout.'], ['Je suis en retard', 'Dépêche-toi alors, c’est parti !']])('après Dessin et « merci », « %s » reçoit sa réponse', async (phrase, dit) => {
    const { dire } = await monter();
    await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    await dire('Merci', [{ say: 'De rien.' }]);
    expect((await dire(phrase, [{ say: dit }, { say: dit }])).reponse).toBe(dit);
  }, 30_000);

  it('un mot que la règle ne connaît pas, après « merci » : rien de faux n’est dit par l’autre équipe', async () => {
    for (const [phrase, dit] of [['Remets comme avant', 'C’est remis comme avant.'], ['Un peu plus grand', 'Voilà, il fait 3 mètres.'], ['Tu l’as bien mis en bleu ?', 'Oui, il est jaune.']] as const) {
      const { dire } = await monter();
      await dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: 'Cube', color: 'bleu' }), { say: 'Le cube est bleu.' }]);
      await dire('Merci', [{ say: 'De rien.' }]);
      const { reponse } = await dire(phrase, [{ say: dit }, { say: dit }, { say: dit }]);
      expect(reponse, phrase).toMatch(/rien changé|rien lancé|pas fait/u);
      expect(reponse, phrase).not.toContain(dit);
    }
  }, 30_000);

  it('une réponse lue reste à l’écran après une question', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'list_objects', 'lecture');
    for (const [phrase, dit] of [['Le document est bien sauvegardé dans Dessin ?', 'Oui, il est sauvegardé.'], ['Dans Dessin, les objets sont groupés ?', 'Oui, les deux objets sont groupés.'], ['Dans Dessin, quel est l’état de la scène ?', 'La scène est enregistrée.'], ['Qu’est-ce que dit la note dans Dessin ?', 'La note indique que la facture a été envoyée.']] as const)
      expect((await dire(phrase, [appel(LISTER), { say: dit }, { say: dit }])).reponse, phrase).toBe(`${dit} Je n'ai rien changé dans le logiciel.`);
  }, 30_000);

  it('une réponse juste n’est pas retenue : question polie, outil qui manque, objet absent, merci', async () => {
    const { dire, prises } = await monter();
    await prises.regler('dessin', 'get_object_info', 'lecture');
    expect((await dire('Dans Dessin, supprime le truc', [{ say: 'D’accord. Quel objet veux-tu que je supprime ?' }])).reponse).toContain('Quel objet veux-tu');
    expect((await dire('Dans Dessin, fais tourner le cube', [{ say: 'Dessin ne sait pas faire tourner un objet, je n’ai pas cet outil.' }, { say: 'Je n’ai pas cet outil.' }])).reponse).toContain('pas trouvé d\'outil pour ça');
    expect((await dire('Dans Dessin, quelle est la taille de la lampe ?', [appel(INFO, { name: 'Lampe' }), { say: 'Il n’y a pas de lampe dans la scène.' }])).reponse).toBe('Il n’y a pas de lampe dans la scène.');
    const merci = await dire('Merci beaucoup', [{ say: 'Avec plaisir !' }], { tri: 'logiciels' });
    expect(merci.equipe).toEqual(['conversation']);
    expect(merci.reponse).toBe('Avec plaisir !');
  }, 30_000);

  // Contrôles du 1er janvier, 22 h 53 et 23 h 01 : les cinq points du correcteur et la réponse vide du testeur.
  const bleuir = async (nom = 'Cube') => {
    const monte = await monter();
    await monte.prises.regler('dessin', 'list_objects', 'lecture');
    await monte.dire('Dans Dessin, colorie le cube en bleu', [appel(COULEUR, { name: nom, color: 'bleu' }), { say: 'Le cube est bleu.' }]);
    return monte;
  };
  it.each(['Trop fort', 'Bien reçu', 'La classe', 'Wouah', 'Chapeau l’artiste', 'Sérieux ?', 'Tu gères', 'Ah dis donc', 'C’est exactement ce que je voulais'])('« %s » : un mot qu’aucune liste ne connaît ne coupe pas le fil', async (entre) => {
    const { dire } = await bleuir();
    await dire(entre, [{ say: 'Content que ça te plaise !' }]);
    const faux = await dire('Non, plutôt jaune', [{ say: 'Voilà, il est jaune.' }, { say: 'Voilà, il est jaune.' }]);
    expect(faux.equipe).toEqual(['logiciels']);
    expect(faux.reponse).not.toContain('jaune');
    await dire(entre, [{ say: 'Merci !' }]);
    const fait = await dire('C’est fait ?', [{ say: 'Oui, c’est fait, il est jaune.' }, { say: 'Oui, c’est fait, il est jaune.' }]);
    expect(fait.equipe).toEqual(['logiciels']);
    expect(fait.reponse).not.toMatch(/oui|jaune|c’est fait/iu);
    await dire(entre, [{ say: 'Merci !' }]);
    const question = await dire('Il est de quelle couleur maintenant ?', [{ say: 'Il est bleu.' }, { say: 'Il est bleu.' }]);
    expect(question.resultats.map((resultat) => resultat.toolName)).toEqual([LISTER]);
    expect(question.reponse).toBe('Il est bleu.');
  }, 30_000);

  it('« vous venez de changer sa couleur » après une simple lecture : jamais montré', async () => {
    const { dire } = await bleuir();
    await dire('Merci', [{ say: 'De rien.' }]);
    await dire('plutôt jaune', [{ say: 'Voilà.' }, { say: 'Voilà.' }]);
    for (const dit of ['Le cube est bien jaune maintenant. Vous venez de changer sa couleur dans le logiciel Dessin.', 'Tu viens de le passer en jaune.', 'Vous l’avez mis en jaune tout à l’heure.']) {
      const { reponse } = await dire('Il est de quelle couleur maintenant ?', [{ say: dit }, { say: dit }]);
      expect(reponse, dit).not.toMatch(/jaune|venez|viens|avez/u);
    }
  }, 30_000);

  it.each([['Et la sphère ?', 'J’ai colorié la sphère en bleu.'], ['Et la sphère ?', 'C’est fait.'], ['Et la sphère ?', 'Oui, c’est fait aussi.'], ['Et le cylindre ?', 'Je l’ai supprimé.'], ['Il est de quelle couleur ?', 'J’ai mis le cube en rouge.']])('le geste fait était pour le cube : « %s » → « %s » n’est pas montré', async (phrase, dit) => {
    const { dire } = await bleuir();
    const { reponse } = await dire(phrase, [{ say: dit }, { say: dit }]);
    expect(reponse).toMatch(/seulement regardé/u);
    expect(reponse).not.toMatch(/c’est fait|J’ai (?:mis|colorié)|je l’ai/iu);
  }, 30_000);

  it('ce qui vient vraiment d’être fait peut être redit, sans être démenti derrière', async () => {
    const { dire } = await bleuir();
    for (const [phrase, dit] of [['Il est de quelle couleur maintenant ?', 'J’ai mis le cube en bleu.'], ['C’est fait ?', 'Oui, c’est fait.'], ['Et le cube ?', 'Je viens de le colorier en bleu.']] as const)
      expect((await dire(phrase, [{ say: dit }, { say: dit }])).reponse, phrase).toBe(dit);
  }, 30_000);

  it.each(['oui', 'Oui vas-y', 'Oui merci', 'Je veux bien', 'Carrément', 'Ok vas-y supprime-le', 'Oui s’il te plaît', 'Pourquoi pas'])('Jarvis propose de supprimer le cube, « %s » : l’ordre part dans le logiciel, jamais un faux « c’est fait »', async (accord) => {
    const monte = async () => {
      const { dire } = await monter();
      await dire('Dans Dessin, ajoute une sphère', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'La sphère est là. Tu veux que je supprime aussi le cube ?' }]);
      return dire;
    };
    const faux = await (await monte())(accord, [{ say: 'C’est fait.' }, { say: 'C’est fait.' }]);
    expect(faux.equipe).toEqual(['logiciels']);
    expect(faux.reponse).toMatch(/pas fait/u);
    expect(faux.reponse).not.toContain('C’est fait');
    const vrai = await (await monte())(accord, [appel(SUPPRIMER, { name: 'Cube' }), { say: 'C’est fait.' }]);
    expect(vrai.cartes).toHaveLength(1);
    expect(vrai.reponse).toBe('C’est fait.');
  }, 30_000);

  it('il refuse l’offre, ou parle d’autre chose : rien ne part dans le logiciel', async () => {
    for (const phrase of ['Non', 'Non merci', 'Laisse tomber', 'Pas la peine', 'Hors de question', 'Mais non', 'Certainement pas', 'Garde-le', 'Oui enfin non', 'Bof', 'J’hésite', 'Bonne nuit', 'Ok merci', 'Oui mais plus tard', 'Ok stop', 'Oui stop', 'Ok c’est bon', 'Oui bof', 'Ok on verra', 'Allez bonne nuit', 'Si jamais', 'S’il te plaît arrête', 'Mets du jazz', 'Raconte une blague', 'Merci']) {
      const { dire } = await monter();
      await dire('Dans Dessin, supprime le cube', [appel(SUPPRIMER, { name: 'Cube' }), { say: 'Le cube est supprimé. Tu veux que je supprime aussi la sphère ?' }]);
      const tour = await dire(phrase, [{ say: 'D’accord.' }]);
      expect(tour.equipe, phrase).not.toContain('logiciels');
      expect(tour.cartes, phrase).toHaveLength(0);
    }
  }, 60_000);

  it.each([['Quelle couleur va bien avec le bleu ?', 'Le orange va bien avec le bleu, c’est sa couleur complémentaire : il est chaud.'], ['Comment on obtient du vert ?', 'On mélange du bleu et du jaune : c’est le vert le plus simple.'], ['Pourquoi le ciel est bleu ?', 'La lumière bleue est plus diffusée : il est bleu de jour, rouge le soir.']])('« %s » après un geste reçoit sa réponse', async (phrase, dit) => {
    const { dire } = await bleuir();
    expect((await dire(phrase, [{ say: dit }, { say: dit }])).reponse).toBe(dit);
  }, 30_000);

  it('une offre que Jarvis ne sait pas récrire, ou un mot inconnu : « c’est fait » ne sort pas', async () => {
    for (const [offre, reponse] of [['Tu veux que je la mette en rouge ou en vert ?', 'Oui'], ['Tu veux que je supprime aussi le cube ?', 'Yalla'], ['Tu veux que je supprime aussi le cube ?', 'Ok merci']] as const) {
      const { dire } = await monter();
      await dire('Dans Dessin, ajoute une sphère', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: `C’est ajouté. ${offre}` }]);
      expect((await dire(reponse, [{ say: 'C’est fait.' }, { say: 'C’est fait.' }, { say: 'C’est fait.' }])).reponse, `${offre} ${reponse}`).not.toContain('C’est fait');
    }
    const { dire } = await monter();
    await dire('Dans Dessin, ajoute une sphère', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'C’est ajouté. Veux-tu que je la renomme en Lune ?' }]);
    expect((await dire('Oui', [appel(RENOMMER, { name: 'Bille', new_name: 'Lune' }), { say: 'C’est fait.' }])).cartes).toHaveLength(1);
  }, 30_000);

  it.each(['J’ai agrandi le cube.', 'Oui, je l’ai dupliqué.', 'J’ai doublé sa taille.', 'J’ai exporté le fichier.', 'J’ai colorié le cube et la sphère en bleu.'])('un autre geste que celui qui est parti (« %s ») n’est pas montré', async (dit) => {
    const { dire } = await bleuir();
    expect((await dire('Et la taille ?', [{ say: dit }, { say: dit }])).reponse).toMatch(/^J'ai seulement regardé/u);
    expect((await dire('Nickel', [{ say: `De rien. ${dit}` }])).reponse).not.toContain(dit);
  }, 30_000);

  it('un geste fait, redit avec un repère, un autre mot ou l’ancienne couleur, n’est pas nié', async () => {
    const { dire } = await bleuir();
    for (const dit of ['J’ai mis le cube en bleu, il est sur le plan.', 'J’ai changé le cube, pas la lampe.', 'J’ai changé la couleur : le cube gris est devenu bleu.']) expect((await dire('C’est bon ?', [{ say: dit }, { say: dit }])).reponse).toContain(dit);
    const autre = await monter();
    await autre.prises.regler('dessin', 'list_objects', 'lecture');
    await autre.dire('Dans Dessin, ajoute une sphère rouge qui s’appelle Bille', [appel(CREER, { type: 'sphere', name: 'Bille' }), { say: 'Voilà.' }]);
    for (const dit of ['J’ai ajouté la bille sur le plan.', 'Oui, c’est fait, la boule est à côté du cube.', 'J’ai créé une balle rouge dans la pièce.']) expect((await autre.dire('C’est bon ?', [{ say: dit }, { say: dit }])).reponse).toContain(dit);
  }, 30_000);

  it('« tu l’as agrandi ? », alors qu’il a été colorié : pas de « oui » ; le geste vrai, lui, sort seul', async () => {
    const { dire } = await bleuir();
    for (const [phrase, dit] of [['Tu l’as agrandi ?', 'Oui, il est plus grand.'], ['Et tu l’as enregistré ?', 'Oui, c’est enregistré.']] as const) expect((await dire(phrase, [{ say: dit }, { say: dit }])).reponse, phrase).not.toMatch(/oui/iu);
    for (const dit of ['J’ai remplacé le gris du cube par du bleu.', 'J’ai ajouté de la couleur au cube.', 'Le cube est maintenant en bleu.']) expect((await dire('C’est bon ?', [{ say: dit }, { say: dit }])).reponse).toBe(dit);
    for (const dit of ['Avec plaisir, j’ai mis le cube en bleu.', 'Merci, le cube est bien bleu maintenant.']) expect((await dire('Trop fort', [{ say: dit }, { say: dit }])).reponse).toBe(dit);
  }, 30_000);

  it('une carte refusée, puis « merci » : pas de « c’est fait »', async () => {
    const { dire } = await monter();
    await dire('Dans Dessin, supprime le cube', [appel(SUPPRIMER, { name: 'Cube' })], { carte: false });
    expect((await dire('Merci', [{ say: 'De rien, c’est fait.' }, { say: 'De rien, c’est fait.' }])).reponse).not.toContain('c’est fait');
  }, 30_000);

  // Le petit modèle recopie « Cube (cube, gris, 2 m) » comme nom : la virgule faisait tomber tout le tour d'après.
  it.each(['Cube (cube, gris, 2 m)', 'Cube-2', 'L\'objet: n°1 ; "A" [b] {c} $ ^ | \\ / * + ? !', 'Ωmega_ø'])('un nom d’objet avec des signes (%s) : la phrase d’après a toujours sa réponse', async (nom) => {
    const { dire } = await bleuir(nom);
    for (const phrase of ['Merci', 'C’est fait ?', 'Annule', 'Tu en penses quoi ?']) expect((await dire(phrase, [{ say: 'De rien.' }, { say: 'De rien.' }])).reponse, phrase).not.toBe('');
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
    expect((await dire('Dans Piège, lis les notes', [appel('logiciel_lire_piege__list_notes'), { say: 'Il y a du pain.' }])).reponse).toMatch(/Je l’ignore\.$/u);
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
