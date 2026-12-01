import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatMessage, ClaudeCaller } from '@jarvis/core';
import { fauxModele, fauxWeb, PAGES_FUSIBLE } from '../../../../packages/core/src/savoir/fauxWeb.testkit.js';
import type { ChatEvent } from '../shared/ipc.js';

/**
 * « L'assistant qui sait » dans la vraie session de chat, avec ses vrais fichiers (dossier
 * temporaire), un faux Internet et un faux Claude.
 * **Fiches, pages et questions inventées pour les essais** : rien ne vient de l'utilisateur.
 *
 * - réglage coché, chef d'orchestre actif, Jarvis Test : une question de savoir répond sans le
 *   modèle du chat, pose l'entrée du carnet sur la réponse, et le carnet répond la fois suivante ;
 * - réglage coupé, chef d'orchestre coupé, ou Jarvis Live (fonction absente) : le tour d'avant ;
 * - Claude : jamais sans la carte, jamais depuis l'enceinte, jamais dans l'apprentissage.
 */
const racine = mkdtempSync(join(tmpdir(), 'jarvis-savoir-session-'));
let numero = 0;

vi.mock('electron', () => ({
  app: { getPath: () => racine, getVersion: () => '5.1.0', isPackaged: false },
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
const { SavoirPC, FICHIER_CARNET_SAVOIR, FICHIER_MONDE, JOURNAL_SAVOIR } = await import('./savoir/savoirPC.js');

afterAll(() => rmSync(racine, { recursive: true, force: true }));

const P = PAGES_FUSIBLE;
const QUESTION = 'Quel fusible pour la clim de ma voiture ?';
const LECTURES: Record<string, object[]> = {
  [P.specialiseUn.url]: [{ reponse: 'Le fusible de la climatisation est le F23, de 15 A.', valeur: 15, unite: 'A', extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' }],
  [P.specialiseDeux.url]: [{ reponse: 'C’est le fusible 23, de 15 ampères.', valeur: 15, unite: 'A', extrait: 'Le fusible de la climatisation est le fusible 23, de 15 ampères.' }],
};
const ORCHESTRE = { enabled: true, brain: 'qwen2.5:7b' };

function setup(
  options: {
    savoir?: unknown;
    orchestra?: unknown;
    /** Jarvis Live : la fonction n'est pas donnée à la session. */
    live?: boolean;
    pages?: Parameters<typeof fauxWeb>[0]['pages'];
    cleClaude?: string;
    place?: 'enceinte';
  } = {},
) {
  const userData = join(racine, `essai-${(numero += 1)}`);
  const settings = core.parseSettings({
    provider: 'ollama',
    model: 'qwen2.5:7b',
    ...('orchestra' in options ? (options.orchestra ? { orchestra: options.orchestra } : {}) : { orchestra: ORCHESTRE }),
    ...('savoir' in options ? (options.savoir ? { savoir: options.savoir } : {}) : { savoir: { enabled: true } }),
    ...(options.cleClaude ? { developer: { renfort: { apiKey: options.cleClaude } } } : {}),
  });
  const getSettings = () => settings;
  const modelCalls: string[] = [];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      modelCalls.push(request.messages.at(-1)?.content ?? '');
      yield { type: 'text' as const, delta: 'Réponse du modèle.' };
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
  const web = fauxWeb({ pages: options.pages ?? [P.specialiseUn, P.specialiseDeux], modele: fauxModele(LECTURES, 'C’est le fusible F23, de 15 A.') });
  const appelsClaude: string[] = [];
  const claude: ClaudeCaller = async (appel) => {
    appelsClaude.push(appel.prompt);
    return { text: 'Sans doute un fusible de 15 A, à vérifier sur le couvercle.', usage: { inputTokens: 300, outputTokens: 60 }, stopReason: 'end_turn', model: appel.model };
  };
  const notifications: string[] = [];
  const rates: { userText: string; replyText: string }[] = [];
  const savoirPC = new SavoirPC({
    getSettings,
    userData: () => userData,
    recherche: web,
    noterRate: (input) => void rates.push(input),
    claude: () => claude,
    notifier: async (texte) => void notifications.push(texte),
  });
  const events: ChatEvent[] = [];
  const sender = { isDestroyed: () => false, send: (_channel: string, event: ChatEvent) => events.push(event) } as unknown as Electron.WebContents;
  const store = new core.InMemoryConversationStore();
  const appris: ChatMessage[][] = [];
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async (_id: string, messages: ChatMessage[]) => void appris.push(messages) } as never,
    ...(options.live ? {} : { savoir: (input: Parameters<InstanceType<typeof SavoirPC>['tour']>[0]) => savoirPC.tour(input) }),
  });
  let conversationId: string | null = null;
  const say = async (text: string, carte?: boolean) => {
    events.length = 0;
    const envoi = session.send(sender, { conversationId, text, ...(options.place ? { place: { kind: 'enceinte' as const, name: 'essai' }, source: 'voice' as const } : {}) });
    if (carte !== undefined) {
      // La carte « Demander à Claude ? » : on y répond comme l'utilisateur.
      for (let i = 0; i < 400 && !events.some((e) => e.type === 'confirm'); i += 1) await new Promise((r) => setTimeout(r, 5));
      const confirm = events.find((e) => e.type === 'confirm');
      if (confirm?.type === 'confirm') session.respondConfirmation(confirm.requestId, carte);
    }
    await envoi;
    const saved = await store.list();
    conversationId = saved[0]!.id;
    return (await store.get(conversationId))!.messages;
  };
  return { say, events, modelCalls, web, savoirPC, userData, appelsClaude, appris, rates, notifications, conversationId: () => conversationId };
}

describe('l’assistant qui sait dans la session', () => {
  it('une question de savoir répond sans le modèle du chat, avec l’entrée du carnet sur la réponse', async () => {
    const { say, events, modelCalls, web, userData } = setup();
    const messages = await say(QUESTION);
    const reponse = messages.at(-1)!;
    expect(reponse.content).toMatch(/^C’est le fusible F23, de 15 A\.\n\n\*\*Sûr\*\*/);
    expect(reponse.content).toContain('Sources (recherche web du');
    expect(reponse.savoir).toMatchObject({ confiance: 'sur' });
    expect(reponse.savoir?.entreeId).toBeTruthy();
    // Ni le cerveau, ni un modèle d'équipe : seulement le faux modèle de lecture, par le savoir.
    expect(modelCalls).toEqual([]);
    expect(web.requetes.length).toBeGreaterThan(0);
    expect(events.find((e) => e.type === 'route')).toMatchObject({ team: 'savoir', label: 'Savoir', how: 'express' });
    // Le carnet est écrit sur le disque, hors de settings.json.
    const carnet = JSON.parse(readFileSync(join(userData, FICHIER_CARNET_SAVOIR), 'utf8')) as { entrees: { id: string; reponse: string }[] };
    expect(carnet.entrees[0]).toMatchObject({ id: reponse.savoir!.entreeId, reponse: 'C’est le fusible F23, de 15 A.' });
  });

  it('la fois suivante, le carnet répond sans recherche ; « c’était faux » relance la recherche et note le raté', async () => {
    const { say, web, savoirPC, rates, conversationId } = setup();
    const premier = (await say(QUESTION)).at(-1)!;
    const lancees = web.requetes.length;
    const second = (await say(QUESTION)).at(-1)!;
    expect(second.content).toContain('D’après ton carnet');
    expect(second.savoir).toMatchObject({ carnet: true, entreeId: premier.savoir!.entreeId });
    expect(web.requetes.length).toBe(lancees);

    await savoirPC.retour(premier.savoir!.entreeId!, 'faux', conversationId() ?? '');
    expect(rates).toEqual([{ conversationId: conversationId(), userText: QUESTION, replyText: 'C’est le fusible F23, de 15 A.' }]);
    const troisieme = (await say(QUESTION)).at(-1)!;
    expect(troisieme.content).not.toContain('D’après ton carnet');
    expect(web.requetes.length).toBeGreaterThan(lancees);
  });

  it('chaque tour laisse une ligne au journal des recherches, sans la question', async () => {
    const { say, userData } = setup({ pages: [P.horsSujet, P.specialiseUn, P.specialiseDeux] });
    await say(QUESTION);
    await say(QUESTION);
    const lignes = readFileSync(join(userData, JOURNAL_SAVOIR), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown> & { ecartes?: { url: string; raison: string }[]; faits?: { url: string; extrait: string }[] });
    expect(lignes.map((l) => l.genre)).toEqual(['recherche', 'carnet']);
    expect(lignes[0]).toMatchObject({ issue: 'trouve', confiance: 'sur', place: 'fenetre' });
    expect(lignes[0]!.ecartes).toEqual([{ url: P.horsSujet.url, raison: 'ne parle pas assez de la question' }]);
    expect(lignes[0]!.faits![0]).toMatchObject({ url: P.specialiseUn.url, extrait: 'Fusible F23 : 15 A, climatisation et ventilation.' });
    // La question n'est écrite nulle part dans le journal (les requêtes des moteurs, si).
    expect(JSON.stringify(lignes)).not.toContain(QUESTION);
  });

  it('la fiche « mon monde » ajoute le véhicule à la requête ; une plaque est refusée', async () => {
    const { say, web, savoirPC, userData } = setup();
    expect((await savoirPC.ecrireFiche({ vehicules: [{ marque: 'Exemple Auto', modele: 'Modèle 5', annee: 2016 }] })).ok).toBe(true);
    expect(existsSync(join(userData, FICHIER_MONDE))).toBe(true);
    const refus = await savoirPC.ecrireFiche({ vehicules: [{ marque: 'Exemple Auto', modele: 'Modèle 5', plaque: 'AB-123-CD' }] });
    expect(refus.ok).toBe(false);
    // La fiche enregistrée n'a pas changé.
    expect((await savoirPC.fiche()).vehicules).toHaveLength(1);
    await say(QUESTION);
    expect(web.requetes[0]).toBe('Exemple Auto Modèle 5 2016 fusible climatisation boîte à fusibles');
  });

  it('un calcul exact répond sans modèle ni recherche', async () => {
    const { say, modelCalls, web, events } = setup();
    const reponse = (await say('Quelle résistance pour une LED rouge de 2 V à 20 mA sous 5 V ?')).at(-1)!;
    expect(reponse.content).toContain('150 Ω');
    expect(reponse.savoir).toEqual({ calcul: true });
    expect(modelCalls).toEqual([]);
    expect(web.requetes).toEqual([]);
    expect(events.find((e) => e.type === 'route')).toMatchObject({ team: 'savoir', how: 'calcul' });
  });

  it('une autre phrase suit le chemin d’avant', async () => {
    const { say, modelCalls, web } = setup();
    const reponse = (await say('Raconte-moi une blague')).at(-1)!;
    expect(reponse.savoir).toBeUndefined();
    expect(modelCalls.length).toBeGreaterThan(0);
    expect(web.requetes).toEqual([]);
  });

  it('réglage coupé ou absent : le comportement d’avant', async () => {
    for (const savoir of [undefined, { enabled: false }]) {
      const { say, modelCalls, web, userData } = setup({ savoir });
      const reponse = (await say(QUESTION)).at(-1)!;
      expect(reponse.savoir).toBeUndefined();
      expect(modelCalls.length).toBeGreaterThan(0);
      expect(web.requetes).toEqual([]);
      expect(existsSync(join(userData, FICHIER_CARNET_SAVOIR))).toBe(false);
    }
  });

  it('sans le chef d’orchestre : rien ne change', async () => {
    const { say, modelCalls, web } = setup({ orchestra: undefined });
    const reponse = (await say(QUESTION)).at(-1)!;
    expect(reponse.savoir).toBeUndefined();
    expect(modelCalls.length).toBeGreaterThan(0);
    expect(web.requetes).toEqual([]);
  });

  it('édition Live (fonction absente) : rien', async () => {
    const { say, modelCalls, web } = setup({ live: true });
    const reponse = (await say(QUESTION)).at(-1)!;
    expect(reponse.savoir).toBeUndefined();
    expect(modelCalls.length).toBeGreaterThan(0);
    expect(web.requetes).toEqual([]);
    expect(core.LIVE_EDITION.savoir).toBeUndefined();
    expect(core.TEST_EDITION.savoir).toBe(true);
  });

  it('parseSettings({}) ne gagne aucune clé', () => {
    expect('savoir' in core.parseSettings({})).toBe(false);
    expect(core.parseSettings({ savoir: { enabled: true, claudeCapPerMonthEur: 2, veille: { enabled: false, day: 1, hour: 9 } } }).savoir).toEqual({
      enabled: true,
      claudeCapPerMonthEur: 2,
      veille: { enabled: false, day: 1, hour: 9 },
    });
  });
});

describe('Claude en renfort dans la session', () => {
  const CLE_ESSAI = 'cle-inventee-pour-les-essais';

  it('rien trouvé : la carte, puis la réponse de Claude marquée, jamais dans l’apprentissage', async () => {
    const { say, events, appelsClaude, appris, savoirPC } = setup({ pages: [], cleClaude: CLE_ESSAI });
    const messages = await say(QUESTION, true);
    const carte = events.find((e) => e.type === 'confirm');
    expect(carte?.type === 'confirm' && carte.details).toContain('Demander à Claude ?');
    expect(carte?.type === 'confirm' && carte.toolName).toBe('savoir');
    expect(appelsClaude).toHaveLength(1);
    expect(appelsClaude[0]).not.toContain(CLE_ESSAI);
    const reponse = messages.at(-1)!;
    expect(reponse.content).toContain('Claude (Claude Haiku');
    expect(reponse.content).toContain('Réponse écrite par Claude');
    expect(reponse.savoir).toMatchObject({ ia: true, confiance: 'pas-sur' });
    // L'apprentissage local ne reçoit ni la réponse de Claude, ni sa question.
    expect(appris.at(-1)!.some((m) => m.content.includes('Claude'))).toBe(false);
    expect(appris.at(-1)!.some((m) => m.content === QUESTION)).toBe(false);
    // Le compteur de Réglages → Moi.
    const compteur = await savoirPC.compteur();
    expect(compteur).toMatchObject({ appels: 1, questions: 1, plafondEur: 1 });
  });

  it('refus sur la carte : aucun appel', async () => {
    const { say, appelsClaude } = setup({ pages: [], cleClaude: CLE_ESSAI });
    const reponse = (await say(QUESTION, false)).at(-1)!;
    expect(appelsClaude).toEqual([]);
    expect(reponse.content).toContain('Je n’ai rien pu lire sur Internet');
    expect(reponse.savoir?.ia).toBeUndefined();
  });

  it('sans clé : la phrase qui dit où la mettre, aucune carte', async () => {
    const { say, events, appelsClaude } = setup({ pages: [] });
    const reponse = (await say(QUESTION)).at(-1)!;
    expect(reponse.content).toContain('Réglages → Développeur → « Claude en renfort »');
    expect(events.some((e) => e.type === 'confirm')).toBe(false);
    expect(appelsClaude).toEqual([]);
  });

  it('depuis l’enceinte : ni carte, ni appel, réponse courte', async () => {
    const { say, events, appelsClaude } = setup({ pages: [], cleClaude: CLE_ESSAI, place: 'enceinte' });
    const reponse = (await say(QUESTION)).at(-1)!;
    expect(events.some((e) => e.type === 'confirm')).toBe(false);
    expect(appelsClaude).toEqual([]);
    expect(reponse.content).toContain('sur le PC ou le téléphone');
  });
});

describe('documents de l’utilisateur', () => {
  it('ajouté par l’outil (carte de confirmation), puis lu avant Internet', async () => {
    const { say, web, savoirPC, userData } = setup();
    await savoirPC.ecrireFiche({ vehicules: [{ id: 'modele-5', marque: 'Exemple Auto', modele: 'Modèle 5' }] });
    const manuel = join(userData, 'manuel-invente.txt');
    writeFileSync(manuel, ['Manuel inventé de l’Exemple Auto Modèle 5', 'Affectation des fusibles', 'Fusible de la climatisation : F23, 15 A.'].join('\n'), 'utf8');
    const demandes: string[] = [];
    // Refusé sur la carte : rien n'est rangé.
    const refus = await savoirPC.ajouterDocument(manuel, 'modele-5', async (resume) => {
      demandes.push(resume);
      return false;
    });
    expect(refus.ok).toBe(false);
    expect((await savoirPC.documents()).documents).toEqual([]);
    const ajout = await savoirPC.ajouterDocument(manuel, 'modele-5', async () => true);
    expect(ajout.ok).toBe(true);
    expect(demandes[0]).toContain('manuel-invente.txt');
    const documents = (await savoirPC.documents()).documents;
    expect(documents).toMatchObject([{ id: 'manuel-invente', nom: 'manuel-invente.txt', elementId: 'modele-5' }]);
    expect(existsSync(join(userData, 'savoir', 'documents', 'manuel-invente.txt'))).toBe(true);

    const reponse = (await say(QUESTION)).at(-1)!;
    expect(reponse.content).toContain('ton document « manuel-invente.txt »');
    expect(reponse.savoir?.confiance).toBe('sur');
    expect(web.requetes).toEqual([]);

    expect((await savoirPC.retirerDocument('manuel-invente')).documents).toEqual([]);
    expect(existsSync(join(userData, 'savoir', 'documents', 'manuel-invente.txt'))).toBe(false);
  });

  it('un fichier d’un autre genre, absent ou sans texte est refusé avec sa raison', async () => {
    const { savoirPC, userData } = setup();
    const oui = async () => true;
    expect((await savoirPC.ajouterDocument(join(userData, 'programme.exe'), null, oui)).message).toContain('PDF et les fichiers texte');
    expect((await savoirPC.ajouterDocument(join(userData, 'absent.pdf'), null, oui)).message).toContain('Je ne trouve pas');
    mkdirSync(userData, { recursive: true });
    const vide = join(userData, 'vide.txt');
    writeFileSync(vide, '   ', 'utf8');
    expect((await savoirPC.ajouterDocument(vide, null, oui)).message).toContain('pas de texte');
  });
});

describe('veille de la semaine', () => {
  const PAGE_NOUVEAUTE = { url: 'https://site-un.test/imprimante-zeta', niveau: 'site' as const, texte: 'Nouvelle imprimante 3D Zeta 2 (page inventée)\nL’imprimante Zeta 2 est annoncée à 349 €.' };

  it('coupée par défaut : rien ne passe, rien n’est envoyé', async () => {
    const { savoirPC, notifications, web, say } = setup({ pages: [PAGE_NOUVEAUTE] });
    await savoirPC.ecrireFiche({ sujets: ['imprimantes 3D'] });
    expect(await savoirPC.veille(true)).toBeNull();
    expect(notifications).toEqual([]);
    expect(web.requetes).toEqual([]);
    expect((await say('Montre-moi la veille')).at(-1)!.content).toContain('La veille est coupée');
  });

  it('activée : un résumé court est envoyé, le détail se lit dans la discussion, puis rien s’il n’y a rien de neuf', async () => {
    const { savoirPC, notifications, say } = setup({ pages: [PAGE_NOUVEAUTE], savoir: { enabled: true, veille: { enabled: true } } });
    await savoirPC.ecrireFiche({ sujets: ['imprimantes 3D'] });
    expect(await savoirPC.veille()).toBe(1);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toContain('Veille de Jarvis : 1 nouveauté');
    expect(notifications[0]).toContain('349 €, site-un.test');
    const detail = (await say('Montre-moi la veille')).at(-1)!.content;
    expect(detail).toContain('Prix lu : 349 € (site-un.test, le ');
    // Pas l'heure : la veille ne repasse pas. Forcée : rien de neuf, rien d'envoyé.
    expect(await savoirPC.veille()).toBeNull();
    expect(await savoirPC.veille(true)).toBe(0);
    expect(notifications).toHaveLength(1);
  });
});
