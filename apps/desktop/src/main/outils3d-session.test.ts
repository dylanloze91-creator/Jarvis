import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { ChatEvent } from '../shared/ipc.js';

/**
 * 21 décembre 2026 — outils 3D et mode « exemples » dans une vraie session de chat, sans modèle
 * ni carte graphique (le modèle et le moteur de dessin sont simulés) :
 * - l'atelier garde les pièces qu'il connaît ; ce qu'il n'a pas va à la tête (Qwen 4) et à ses
 *   outils `cao_*`, après une phrase d'annonce dite par Jarvis ;
 * - les retouches d'une pièce des outils 3D retournent à la tête ;
 * - interrupteurs coupés, Qwen 4 absent ou FreeCAD absent : le chemin d'avant, à l'identique.
 */
const userData = mkdtempSync(join(tmpdir(), 'jarvis-outils3d-'));

vi.mock('electron', () => ({
  app: { getPath: () => userData, getVersion: () => '5.0.82', isPackaged: false },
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
const { creerExemplesStyle, cheminsOutils3d } = await import('./cao/brancher.js');

afterAll(() => rmSync(userData, { recursive: true, force: true }));

const QWEN4 = 'qwen4:35b-a3b';
const ORCHESTRA = { enabled: true, brain: 'qwen2.5:7b' };
const exemplesStyle = creerExemplesStyle(cheminsOutils3d({ isPackaged: false, getAppPath: () => process.cwd() }, '').phrases);

const PIECE = {
  nom: 'Attache',
  gabarit: 'attache_male_femelle',
  matiere: 'PETG',
  version: 1,
  peut_annuler: false,
  peut_retablir: false,
  dimensions: [{ nom: 'longueur', valeur: 40, min: 20, max: 300, unite: 'mm', libelle: 'Longueur' }],
  taille_piece_mm: [90, 22, 25],
  axes: [],
  volume_imprimante_mm: [300, 300, 300],
  elements: [],
};

interface Vu {
  model: string;
  system: string;
  tools: string[];
}

function monter(options: { orchestra?: unknown; qwen4?: boolean; freecad?: boolean; exemples?: boolean; brainReply?: string } = {}) {
  const settings = core.parseSettings({ provider: 'ollama', model: 'qwen2.5:3b', orchestra: options.orchestra ?? ORCHESTRA });
  const getSettings = () => settings;
  const requetes: Vu[] = [];
  const commandes: Record<string, unknown>[] = [];
  const pourAtelier: string[] = [];
  const registry = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => ({
    id: 'ollama',
    label: 'Ollama',
    model: config.model,
    requiresApiKey: false,
    async *streamChat(request) {
      const system = request.system ?? '';
      requetes.push({ model: config.model, system, tools: (request.tools ?? []).map((tool) => tool.name) });
      if (system.includes('chef d’orchestre')) {
        yield { type: 'text' as const, delta: options.brainReply ?? 'conversation' };
        yield { type: 'done' as const, finishReason: 'stop' as const };
        return;
      }
      // La tête simulée : un seul appel d'outil 3D par tour, puis une phrase.
      const dejaAppele = request.messages.at(-1)?.role === 'tool';
      const dernier = [...request.messages].reverse().find((message) => message.role === 'user')?.content ?? '';
      if (config.model === QWEN4 && !dejaAppele && (request.tools ?? []).some((tool) => tool.name === 'cao_creer_piece')) {
        const call = /plus large/.test(dernier)
          ? { id: 'c2', name: 'cao_changer_dimension', arguments: { nom: 'largeur', delta: 10 } }
          : { id: 'c1', name: 'cao_creer_piece', arguments: { gabarit: 'attache_male_femelle' } };
        yield { type: 'tool_call' as const, call };
        yield { type: 'done' as const, finishReason: 'tool_calls' as const };
        return;
      }
      yield { type: 'text' as const, delta: 'Voilà.' };
      yield { type: 'done' as const, finishReason: 'stop' as const };
    },
  }));
  const events: ChatEvent[] = [];
  const sender = { isDestroyed: () => false, send: (_channel: string, event: ChatEvent) => events.push(event) } as unknown as Electron.WebContents;
  const tools = createToolManager({
    getSettings,
    searchRegistry: core.createDefaultSearchRegistry(),
    marketDataRegistry: core.createDefaultMarketDataRegistry(),
    spotify: new SpotifyBridge(getSettings),
    siteBlock: new SiteBlockBridge(getSettings),
    personalization: new PersonalizationStore(),
    knowledge: new KnowledgeStore({ getUserDataPath: () => userData }),
    cao: {
      appeler: async (commande) => {
        commandes.push(commande);
        return { ok: true, message: 'Pièce créée : Attache.', piece: PIECE } as never;
      },
    },
    // Comme dans l'appli : réglage « Outils 3D » et FreeCAD présent.
    caoActif: () => core.outils3dOn(settings.orchestra) && options.freecad !== false,
  });
  // L'atelier réel (règles du cœur), sans OpenSCAD.
  const atelier = async (input: { text: string; messages: readonly unknown[] }) => {
    const d = core.deciderAtelier(input.text, core.dernierAtelier(input.messages as Parameters<typeof core.dernierAtelier>[0]), { mesures: {} });
    if (d.kind === 'rien') return null;
    pourAtelier.push(input.text);
    if (d.kind === 'dire') return { texte: d.texte, ...(d.etat ? { etat: d.etat } : {}) };
    return { texte: `Atelier : ${d.kind}.` };
  };
  const store = new core.InMemoryConversationStore();
  const session = new ChatSession({
    registry,
    tools,
    store,
    auditLog: new core.InMemoryAuditLogStore(),
    getSettings,
    voice: { hasApiKey: () => false } as never,
    personalization: { get: async () => core.emptyPersonalization() } as never,
    knowledge: { indexConversation: async () => 0 } as never,
    localLearning: { recordTurn: async () => undefined } as never,
    hasModel: async (model) => options.qwen4 !== false && model === QWEN4,
    atelier: atelier as never,
    ...(options.exemples === false
      ? {}
      : { exemplesStyle: (demande, equipe, outils) => (core.exemplesOn(settings.orchestra) ? exemplesStyle(demande, equipe, outils) : '') }),
  });
  let conversationId: string | null = null;
  const dire = async (text: string) => {
    const debut = events.length;
    const vuesAvant = requetes.length;
    await session.send(sender, { conversationId, text });
    const tour = events.slice(debut);
    const started = tour.find((event) => event.type === 'started');
    if (started?.type === 'started') conversationId = started.conversationId;
    return {
      route: tour.find((event) => event.type === 'route') as Extract<ChatEvent, { type: 'route' }> | undefined,
      reponse: tour
        .filter((event): event is Extract<ChatEvent, { type: 'delta' }> => event.type === 'delta')
        .map((event) => event.text)
        .join(''),
      requetes: requetes.slice(vuesAvant),
      outils: tour.filter((event) => event.type === 'tool_result').map((event) => (event.type === 'tool_result' ? event.toolName : '')),
    };
  };
  return { dire, commandes, pourAtelier, requetes };
}

describe('outils 3D dans la discussion : l’atelier et la tête se partagent les pièces', () => {
  it('« attache mâle femelle en queue d’aronde » : Jarvis annonce, Qwen 4 dessine avec les outils 3D', async () => {
    const { dire, commandes, pourAtelier } = monter();
    const tour = await dire("je voudrais une attache mâle femelle en queue d'aronde, comme sur les bacs du rover");
    expect(pourAtelier).toEqual([]); // l'atelier l'aurait prise pour un « bac à compartiments »
    expect(tour.route).toMatchObject({ team: 'tete', model: QWEN4, how: 'express' });
    expect(tour.reponse.startsWith(core.ANNONCE_PIECE_3D)).toBe(true);
    expect(tour.outils).toEqual(['cao_creer_piece']);
    expect(commandes[0]).toMatchObject({ commande: 'creer', gabarit: 'attache_male_femelle' });
    // Le 7B n'a pas été consulté : la règle a décidé, seul Qwen 4 a travaillé.
    expect(tour.requetes.every((requete) => requete.model === QWEN4)).toBe(true);
    const consignes = tour.requetes[0]!.system;
    expect(consignes).toContain('PIÈCES 3D : tu dessines les pièces avec les outils cao_*');
    expect(consignes).toContain('PETG, sauf si l’utilisateur en demande une autre');
    expect(consignes).toContain('n’est pas vérifié pour cette matière');
    expect(consignes).not.toContain('Ce n\'est pas toi qui le fais');
    expect(tour.requetes[0]!.tools).toEqual(expect.arrayContaining(['cao_creer_piece', 'cao_finaliser_piece', 'web_search']));
  });

  it('« boîte de 120 par 80 avec un couvercle » : l’atelier la garde, sans aucun modèle', async () => {
    const { dire, commandes, pourAtelier, requetes } = monter();
    const tour = await dire('fais-moi une boîte de 120 par 80 avec un couvercle');
    expect(pourAtelier).toHaveLength(1);
    expect(tour.reponse).toContain('Boîte avec couvercle');
    expect(tour.route).toBeUndefined();
    expect(requetes).toEqual([]);
    expect(commandes).toEqual([]);
  });

  it('une pièce que l’atelier ne connaît pas (« un carter pour le moteur ») passe à la tête', async () => {
    const { dire, pourAtelier } = monter();
    const tour = await dire('modélise-moi un carter pour le moteur du rover');
    expect(pourAtelier).toEqual([]);
    expect(tour.route).toMatchObject({ team: 'tete' });
    expect(tour.reponse.startsWith(core.ANNONCE_PIECE_3D)).toBe(true);
  });

  it('5.0.82 : un objet sans modèle mais d’une forme proche (« une tour de 5 cm ») reste à l’atelier, qui propose sa forme', async () => {
    const phrase = 'modélise-moi une tour de 5 cm de haut';
    const { dire, pourAtelier } = monter();
    const tour = await dire(phrase);
    expect(pourAtelier).toEqual([phrase]);
    expect(tour.reponse).toContain('pas de modèle de tour');
    expect(tour.reponse).not.toContain(core.ANNONCE_PIECE_3D);
  });

  it('« fais-la plus large de 10 » après une pièce des outils 3D : retour à la tête ; « merci » non', async () => {
    const { dire, commandes } = monter();
    await dire('rajoute-moi une attache mâle en queue d’aronde de 40 de long');
    const suite = await dire('Fais-la plus large de 10.');
    expect(suite.route).toMatchObject({ team: 'tete' });
    expect(suite.outils).toEqual(['cao_changer_dimension']);
    expect(commandes.at(-1)).toMatchObject({ commande: 'changer_dimension', nom: 'largeur', delta: 10 });
    const merci = await dire('merci');
    expect(merci.route?.team).toBe('conversation');
    // Une pièce neuve que l'atelier connaît : il reprend la main, et la suite est pour lui.
    const boite = await dire('fais-moi une boîte de 80 par 50 par 30');
    expect(boite.route).toBeUndefined();
    expect(boite.reponse).toContain('Atelier');
  });

  it('interrupteur « Outils 3D » éteint : l’atelier reprend tout, la tête n’a plus les outils', async () => {
    const { dire, pourAtelier, commandes } = monter({ orchestra: { ...ORCHESTRA, outils3d: false }, brainReply: 'tete' });
    const phrase = "je voudrais une attache mâle femelle en queue d'aronde, comme sur les bacs du rover";
    const tour = await dire(phrase);
    expect(pourAtelier).toEqual([phrase]);
    expect(tour.reponse).not.toContain(core.ANNONCE_PIECE_3D);
    const lourd = await dire('Organise-moi un plan détaillé pour transformer le garage en atelier de menuiserie');
    expect(lourd.route).toMatchObject({ team: 'tete' });
    const tete = lourd.requetes.find((requete) => requete.model === QWEN4)!;
    expect(tete.tools.some((name) => name.startsWith('cao_'))).toBe(false);
    expect(tete.system).not.toContain('PIÈCES 3D');
    expect(commandes).toEqual([]);
  });

  it('Qwen 4 absent, ou FreeCAD absent : rien ne change, l’atelier répond comme avant', async () => {
    const phrase = 'modélise-moi un carter pour le moteur du rover';
    for (const options of [{ qwen4: false }, { freecad: false }]) {
      const { dire, pourAtelier } = monter(options);
      const tour = await dire(phrase);
      expect(pourAtelier, JSON.stringify(options)).toEqual([phrase]);
      expect(tour.reponse).toContain('Je sais faire');
      expect(tour.reponse).not.toContain(core.ANNONCE_PIECE_3D);
    }
  });
});

describe('mode « exemples » dans la discussion', () => {
  const demande = 'la RTX X 2060 elle est a combien de température la';

  it('l’équipe reçoit des phrases proches, limitées à ses outils', async () => {
    const { dire } = monter({ brainReply: 'pc' });
    const tour = await dire(demande);
    expect(tour.route).toMatchObject({ team: 'pc' });
    const consignes = tour.requetes.at(-1)!.system;
    expect(consignes).toContain('Voici comment cet utilisateur formule des demandes proches');
    const cites = [...consignes.matchAll(/: ([a-z_0-9]+)\(\{/g)].map((m) => m[1]!);
    expect(cites.length).toBeGreaterThan(0);
    expect(cites.every((outil) => core.teamHasTool('pc', outil))).toBe(true);
    expect(consignes).toContain('nvidia-smi');
  });

  it('interrupteur « Mode exemples » éteint, ou mode non branché : les consignes d’avant, à l’identique', async () => {
    const sans = await monter({ exemples: false, brainReply: 'pc' }).dire(demande);
    const coupe = await monter({ orchestra: { ...ORCHESTRA, exemples: false }, brainReply: 'pc' }).dire(demande);
    const avec = await monter({ brainReply: 'pc' }).dire(demande);
    const propre = (texte: string) => texte.replace(/Date et heure du PC : [^\n]*/g, '');
    expect(propre(coupe.requetes.at(-1)!.system)).toBe(propre(sans.requetes.at(-1)!.system));
    expect(coupe.requetes.at(-1)!.system).not.toContain('Voici comment cet utilisateur');
    expect(avec.requetes.at(-1)!.system.startsWith(sans.requetes.at(-1)!.system.split('Date et heure')[0]!)).toBe(true);
  });

  it('un outil cité dans le recueil mais pas encore créé (imprimante_*) n’est jamais montré', async () => {
    const { dire } = monter({ brainReply: 'pc' });
    const tour = await dire('mets l’imprimante en pause deux minutes');
    for (const requete of tour.requetes) expect(requete.system).not.toMatch(/imprimante_|rappel_creer/);
  });

});
