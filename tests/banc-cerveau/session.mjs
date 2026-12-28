/**
 * La vraie session de Jarvis dans le banc (outils manquants, lot 5a, 25 décembre 2026).
 *
 * Les suites (« non, le toit je le veux jaune »), les demandes en plusieurs étapes et le résumé des longues
 * discussions vivent dans `ChatSession`. Les recopier ici mesurerait la copie : ce module assemble donc le
 * code de l'appli (`session.ts`, le résumé, le service des listes et rappels) avec esbuild, déjà là avec
 * Vite, et joue chaque phrase dedans, dans la même discussion d'un tour à l'autre.
 *
 * Restent simulés : les outils (`outils-simules.mjs`), Imager, Electron. Listes, rappels et notes sont les
 * vrais, dans un dossier temporaire supprimé après ; rien ne sonne. Le modèle est donné par l'appelant : le
 * vrai dans `banc.mjs`, un script dans `suites.test.mjs`.
 *
 * Lot 5b : ce que Jarvis retient tout seul et les recettes ont aussi leur vrai carnet, dans ce même dossier,
 * pour les demandes de `demandes-memoire.json` seulement ; les autres séries se comparent toujours aux
 * mesures d'avant.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { simulatedTools } from './outils-simules.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const COEUR = pathToFileURL(join(repo, 'packages', 'core', 'dist', 'index.js')).href;
const TRIEUR = pathToFileURL(join(repo, 'packages', 'core', 'dist', 'trieur', 'validation.js')).href;

const ENTREE = `
export * as core from '@jarvis/core';
export { ChatSession } from './session.js';
export { RecapKeeper } from './discussion/recap.js';
export { PenseBeteService } from './pensebete/service.js';
export { createPenseBeteTools } from './tools/pensebete.js';
export { SelfMemory } from './discussion/selfMemory.js';
export { KnowledgeStore } from './knowledge.js';
export { RecipeBook } from './recettes/book.js';
`;
/** Aucune fenêtre, aucun fichier ouvert : le banc ne touche pas au PC. */
const ELECTRON = `
export const app = { getPath: () => '', getVersion: () => '0.0.0', isPackaged: false };
export const shell = { openExternal: async () => undefined, openPath: async () => '' };
export const clipboard = {}, desktopCapturer = {}, nativeImage = {}, screen = {};
`;

function dossierTemporaire() {
  const chemin = mkdtempSync(join(tmpdir(), 'jarvis-banc-'));
  // Une écriture finie en retard (Windows) ne doit pas arrêter tout le banc : le dossier reste alors dans Temp.
  // Sans bloquer : une écriture en cours doit pouvoir se terminer pendant les nouveaux essais.
  const fermer = async () => {
    try {
      await rm(chemin, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch (erreur) {
      if (!['ENOTEMPTY', 'EBUSY', 'EPERM'].includes(erreur.code)) throw erreur;
      console.warn(`dossier temporaire gardé : ${chemin}`);
    }
  };
  return { chemin, fermer };
}

let charge = null;
/** Le cœur et les modules de l'appli nommés dans `ENTREE`, assemblés une fois. */
export function chargerJarvis() {
  return (charge ??= assembler());
}

async function assembler() {
  const { build } = await import('esbuild');
  const assemble = await build({
    stdin: { contents: ENTREE, resolveDir: join(repo, 'apps', 'desktop', 'src', 'main'), loader: 'ts' },
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    logLevel: 'silent',
    plugins: [
      {
        name: 'banc',
        setup(ici) {
          ici.onResolve({ filter: /^@jarvis\/core/ }, ({ path }) => ({ path: path.endsWith('/validation') ? TRIEUR : COEUR, external: true }));
          ici.onResolve({ filter: /^electron$/ }, () => ({ path: 'electron', namespace: 'faux' }));
          ici.onLoad({ filter: /.*/, namespace: 'faux' }, () => ({ contents: ELECTRON, loader: 'js' }));
        },
      },
    ],
  });
  const dossier = dossierTemporaire();
  try {
    const fichier = join(dossier.chemin, 'jarvis.mjs');
    writeFileSync(fichier, assemble.outputFiles[0].text);
    return await import(/* @vite-ignore */ pathToFileURL(fichier).href);
  } finally {
    await dossier.fermer();
  }
}

/* ------------------------------------------------------------------ */
/* Une longue discussion d'avant                                        */
/* ------------------------------------------------------------------ */

const BAVARDAGE = [
  ['Pourquoi les chats ronronnent ?', 'Souvent parce qu’ils se sentent bien, mais aussi pour se calmer. Le son vient des muscles du larynx, qui font vibrer l’air quand ils inspirent et quand ils expirent.'],
  ['Et les hiboux, ils voient dans le noir ?', 'Ils voient très bien avec peu de lumière, mais pas dans le noir complet. Leur ouïe fait le reste : leurs oreilles sont décalées, ce qui leur donne la direction d’une souris au degré près.'],
  ['C’est quoi la différence entre un étang et un lac ?', 'Surtout la profondeur. Dans un étang, la lumière atteint le fond partout et des plantes peuvent y pousser ; un lac a des zones trop profondes pour ça.'],
  ['Comment on fait une bonne pâte à crêpes ?', 'De la farine, des œufs, du lait, une pincée de sel et un peu de beurre fondu. Laisse-la reposer une demi-heure : la farine boit le lait et la pâte devient plus souple.'],
  ['Pourquoi la mer est salée ?', 'La pluie emporte des sels des roches, les rivières les amènent à la mer, et l’eau qui s’évapore les y laisse. À force, le sel s’est accumulé.'],
  ['Ça dort combien de temps, une marmotte ?', 'Environ la moitié de l’année. Pendant ce temps, son cœur ne bat plus que quelques fois par minute et elle vit sur sa graisse.'],
  ['Pourquoi le ciel est rouge le soir ?', 'La lumière traverse plus d’air quand le soleil est bas. Le bleu est dispersé en route, il reste surtout l’orange et le rouge.'],
  ['C’est quoi le plus vieux jeu de société ?', 'Un des plus anciens connus est le senet, joué en Égypte il y a environ cinq mille ans. On n’en connaît pas les règles exactes.'],
  ['Comment les pigeons retrouvent leur chemin ?', 'Ils semblent combiner le soleil, le champ magnétique de la Terre, les odeurs et les repères du paysage, comme les routes ou les rivières.'],
  ['Pourquoi on bâille ?', 'On ne le sait pas vraiment. Une idée est que cela rafraîchit un peu le cerveau. Ce qui est sûr, c’est que c’est contagieux.'],
];
/** `nombre` échanges sans rapport, pour que ce qui précède sorte des derniers échanges gardés mot pour mot. */
export const bavardage = (nombre) => Array.from({ length: nombre }, (_, index) => BAVARDAGE[index % BAVARDAGE.length]);

/* ------------------------------------------------------------------ */
/* Une demande, tour après tour                                         */
/* ------------------------------------------------------------------ */

const CHEMIN = { quotidien: 'quotidien', images: 'direct' };
const attendre = (ms) => new Promise((fini) => setTimeout(fini, ms));

/**
 * Joue les tours d'une demande dans une même discussion.
 *
 * @param jarvis  `await chargerJarvis()`
 * @param options.demande  `{ tours: [{ texte, … }], avant?: [[lui, Jarvis]], bavardage?: 14, pannes? }`
 *                         `bavardage` : la discussion est longue, son début est résumé avant le premier tour
 * @param options.settings les réglages (`core.parseSettings`)
 * @param options.fournisseur `(config) => LLMProvider`
 * @param options.adresse  `(role) => url` du serveur de modèles
 * @param options.tete     la tête (Qwen 4) est installée
 * @param options.limiteMs au-delà, le tour est arrêté comme par le bouton « Arrêter »
 * @param options.surTour  `(numero) => void`, juste avant chaque tour
 * @returns `{ tours, resume, carnets }` : une observation par tour (lue par `gradeTour`), le résumé fait par
 *          Jarvis, et ce que ses carnets contiennent à la fin (lu par `gradeCarnets`)
 */
export async function jouerDiscussion(jarvis, options) {
  const { core, ChatSession, PenseBeteService, createPenseBeteTools } = jarvis;
  const { demande, settings, fournisseur, adresse, surTour, tete = false, limiteMs = 180_000 } = options;
  const dossier = dossierTemporaire();
  const appels = [];
  const requetes = [];
  const registre = new core.ProviderRegistry().register({ ...core.ollamaDescriptor }, (config) => {
    const modele = fournisseur(config);
    return {
      id: modele.id,
      label: modele.label,
      model: modele.model,
      requiresApiKey: modele.requiresApiKey,
      async *streamChat(requete) {
        requetes.push({ modele: modele.model, systeme: requete.system ?? '', messages: [...requete.messages] });
        yield* modele.streamChat(requete);
      },
    };
  });
  const quotidien = new PenseBeteService({
    dir: join(dossier.chemin, 'etat'),
    notesDir: () => join(dossier.chemin, 'Notes'),
    timers: { set: () => null, clear: () => undefined },
    log: () => undefined,
  });
  const outils = simulatedTools(core, appels, { pannes: demande.pannes, texte: demande.tours.map((tour) => tour.texte).join(' ') });
  // Les listes et les rappels gardent leur état d'un tour à l'autre : le vrai service, pas des phrases fixes.
  for (const vrai of createPenseBeteTools(quotidien)) {
    const simule = outils.get(vrai.name);
    if (simule) {
      Object.assign(simule, {
        run: async (entree, contexte) => {
          appels.push({ name: vrai.name, arguments: entree ?? {} });
          return vrai.run(entree, contexte);
        },
      });
    }
  }
  // Ce que Jarvis fait par ses règles, sans gestionnaire d'outils (listes, images), se lit dans son journal.
  let vus = 0;
  const journal = {
    list: async () => [],
    clear: async () => undefined,
    append: async (entree) => {
      if (entree.status !== 'denied' && !appels.slice(vus).some((appel) => appel.name === entree.toolName)) {
        appels.push({ name: entree.toolName, arguments: entree.arguments ?? {} });
      }
      vus = appels.length;
      return entree;
    },
  };
  const discussions = new core.InMemoryConversationStore();
  const depart = core.newConversation(
    [...(demande.avant ?? []), ...bavardage(demande.bavardage ?? 0)].flatMap(([lui, reponse]) => [core.createMessage('user', lui), core.createMessage('assistant', reponse)]),
  );
  await discussions.save(depart);
  const carnets = aDesCarnets(demande) ? await ouvrirCarnets(jarvis, { demande, dossier: dossier.chemin, discussions, id: depart.id, registre, settings, adresse }) : null;
  const session = new ChatSession({
    registry: registre,
    tools: outils,
    store: discussions,
    auditLog: journal,
    getSettings: () => settings,
    voice: { hasApiKey: () => false },
    personalization: { get: async () => core.emptyPersonalization() },
    knowledge: { indexConversation: async () => 0 },
    localLearning: { recordTurn: async () => undefined },
    pensebete: quotidien,
    images: fausseImager(),
    hasModel: async () => tete,
    ...(adresse ? { ollamaUrlFor: adresse } : {}),
    ...carnets?.branches,
  });
  try {
    const resume = demande.bavardage ? await resumer(jarvis, { discussions, id: depart.id, registre, settings, adresse }) : null;
    const tours = [];
    for (const [numero, tour] of demande.tours.entries()) {
      surTour?.(numero);
      // Un outil disparu (une extension retirée, un programme désinstallé) : la recette doit le voir.
      if (tour.sansOutil) Object.assign(outils.get(tour.sansOutil), { isAvailable: () => false });
      const debut = Date.now();
      const deja = appels.length;
      const demandes = requetes.length;
      const vu = { texte: tour.texte, how: 'question', team: null, plan: null, calls: [], reply: '', cartes: 0, annonces: [], premierMotMs: null };
      const recevoir = (_canal, evenement) => {
        if (evenement.type === 'confirm') {
          vu.cartes += 1;
          session.respondConfirmation(evenement.requestId, true);
        }
        if (evenement.type === 'route') {
          if (evenement.how === 'changement') (vu.changements ??= []).push({ de: evenement.from, vers: evenement.team });
          else vu.how = evenement.how === 'direct' ? (CHEMIN[evenement.team] ?? 'direct') : evenement.how;
          vu.team = evenement.team;
        }
        if (evenement.type === 'plan') vu.plan = evenement.plan.steps.map((etape) => etape.state);
        if (evenement.type === 'waiting' && evenement.say) vu.annonces.push(evenement.say);
        if (evenement.type === 'delta') {
          vu.premierMotMs ??= Date.now() - debut;
          vu.reply += evenement.text;
        }
        if (evenement.type === 'error') vu.erreur = evenement.message;
      };
      const fenetre = { isDestroyed: () => false, send: recevoir, once: () => undefined, removeListener: () => undefined };
      const limite = setTimeout(() => session.cancel(), limiteMs);
      await session.send(fenetre, { conversationId: depart.id, text: tour.texte, source: 'voice', place: tour.enceinte ? { kind: 'enceinte', name: 'Salon' } : { kind: 'fenetre' } }).finally(() => clearTimeout(limite));
      vu.totalMs = Date.now() - debut;
      vu.premierMotMs ??= vu.totalMs;
      vu.calls = appels.slice(deja);
      vu.requetes = requetes.slice(demandes);
      vu.reply = vu.reply.trim().slice(0, 2000);
      if (carnets) vu.relu = await carnets.relire();
      tours.push(vu);
    }
    return { tours, resume, ...(carnets ? { carnets: await carnets.lire() } : {}) };
  } finally {
    await dossier.fermer();
  }
}

/** Le début de la discussion, résumé par le même code et le même modèle que dans Jarvis, avant le premier tour. */
async function resumer({ core, RecapKeeper }, { discussions, id, registre, settings, adresse }) {
  const config = core.activeOrchestra(settings);
  let rate = false;
  const gardien = new RecapKeeper({
    store: discussions,
    model: () => {
      const chez = { ...core.orchestraProviderConfig(settings, config.brain, 'carte', true), ...(adresse?.('parole') ? { baseUrl: adresse('parole') } : {}) };
      return { provider: registre.createOrFallback(chez).provider, loaded: async () => true };
    },
    busy: () => false,
    delayMs: 0,
    log: (ligne) => {
      if (/illisible/u.test(ligne)) rate = true;
    },
  });
  gardien.after(id);
  const limite = Date.now() + 240_000;
  while (!rate && Date.now() < limite && core.recapWork(await discussions.get(id), Date.now())) await attendre(20);
  gardien.cancel();
  const { recap } = await discussions.get(id);
  return recap ? { decisions: recap.decisions, sujets: recap.sujets, aFaire: recap.aFaire, faits: recap.faits } : null;
}

/** La demande porte sur ce que Jarvis retient, ou sur une recette. */
export const aDesCarnets = (demande) => 'retenu' in demande || 'recettes' in demande;

const ETATS = { validated: 'retenu', rejected: 'ecarte' };

/**
 * Le carnet de ce que Jarvis retient et celui des recettes, comme dans Jarvis. La relecture d'arrière-plan
 * attend 20 s de calme dans l'appli ; ici elle est demandée après chaque tour (`relire`).
 */
async function ouvrirCarnets({ core, SelfMemory, KnowledgeStore, RecipeBook }, { demande, dossier, discussions, id, registre, settings, adresse }) {
  // Pas de recherche par le sens : le carnet ne joint aucun serveur.
  const savoir = new KnowledgeStore({ getUserDataPath: () => dossier, fetchImpl: async () => new Response('', { status: 503 }) });
  const recettes = new RecipeBook({ userData: () => dossier, on: () => true });
  const config = core.activeOrchestra(settings);
  const vu = { reponse: null };
  const memoire = new SelfMemory({
    store: discussions,
    knowledge: savoir,
    on: () => true,
    model: () => {
      const chez = { ...core.orchestraProviderConfig(settings, config.brain, 'carte', true), ...(adresse?.('parole') ? { baseUrl: adresse('parole') } : {}) };
      const { provider } = registre.createOrFallback(chez);
      return {
        provider: {
          async *streamChat(requete) {
            vu.reponse = '';
            for await (const evenement of provider.streamChat(requete)) {
              if (evenement.type === 'text') vu.reponse += evenement.delta;
              yield evenement;
            }
          },
        },
        loaded: async () => true,
      };
    },
    busy: () => true,
  });
  const hier = Date.now() - 86_400_000;
  const connues = (demande.connu ?? []).map(([subject, value, text], numero) =>
    core.retainedRecord({ subject, value, from: { id: `connu-${numero}`, text, at: hier } }, { id: `connu-${numero}`, now: hier }),
  );
  await savoir.retain(connues);
  return {
    branches: { knowledge: savoir, selfMemory: memoire, recipes: recettes },
    /** Une relecture ; rend la réponse brute du cerveau, ou `null` si aucune question ne lui a été posée. */
    relire: async () => {
      vu.reponse = null;
      await memoire.update(id, new AbortController().signal);
      return vu.reponse;
    },
    lire: async () => ({
      fiches: (await savoir.listLearning())
        .filter((fiche) => fiche.retained)
        .map((fiche) => ({ etat: fiche.retained.toConfirm ? 'a-confirmer' : (ETATS[fiche.status] ?? fiche.status), texte: fiche.content })),
      recettes: (await recettes.all()).filter((recette) => !recette.archivedAt).map((recette) => recette.name),
    }),
  };
}

/** Imager, sans Forge ni carte graphique : la demande est gardée, une image est dite faite. */
function fausseImager() {
  return {
    isEnabled: () => true,
    settings: () => ({ openAfterGeneration: false }),
    loadRules: async () => ({ rules: null }),
    generateDirect: async ({ prompt, project }) => ({
      files: [{ png: `C:\\Projets\\Images\\${project}\\image.png`, seed: 1 }],
      width: 1024,
      height: 1024,
      project,
      folder: `C:\\Projets\\Images\\${project}`,
      durationMs: 1000,
      improved: false,
      translatedBy: null,
      finalPrompt: prompt,
      checkpoint: null,
      warnings: [],
    }),
  };
}
