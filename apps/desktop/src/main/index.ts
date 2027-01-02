// Toujours en premier : un Jarvis d'essai prend ses propres dossiers avant tout le reste.
import './essai/boot.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readRouterScore } from './orchestra/routerScore.js';
import { join } from 'node:path';
import {
  BrowserWindow,
  Menu,
  Notification,
  Tray,
  app,
  dialog,
  clipboard,
  globalShortcut,
  ipcMain,
  nativeImage,
  powerMonitor,
  safeStorage,
  session as electronSession,
  shell as electronShell,
} from 'electron';
import {
  setOllamaRoute,
  strataFetch,
  modelServerRole,
  TETE_TEAM,
  teteAssignment,
  teteOn,
  teteRepondATout,
  BENCH_TASKS,
  appliquerChangements,
  avecTete,
  choisirModele,
  modeleDe,
  modelNumCtx,
  ROLES_MODELE,
  STRATA_SERT,
  type ChangementReglage,
  type RoleModele,
  createCodeAIProvider,
  modelManual,
  activeOrchestra,
  KEYLESS_NEWS_ORDER,
  searchWithFallback,
  clearedRecap,
  orchestraProviderConfig,
  applyPhoneSettingChange,
  applySecretEdit,
  checkOllamaStatus,
  isKnowCategoryId,
  manifestIsValid,
  maskSecrets,
  phoneFileNotification,
  type PhoneSentFile,
  phoneSettingsView,
  coderLearningPrompt,
  memoryRetrievalEnabled,
  skillLibraryEnabled,
  createDefaultMarketDataRegistry,
  createDefaultRegistry,
  createWebSearchRegistry,
  ollamaDescriptor,
  ollamaLoadOptions,
  parseSettings,
  holoActif,
  lireZonesDites,
  webcamsInterdites,
  NOTES_FOLDER_NAME,
  pensebeteActionSchema,
  retainedActionSchema,
  writtenByClaude,
  autoMemoryOn,
  recipeActionSchema,
  recipesOn,
  sanitizeQuestionnaireSetPatch,
  searchOpenMeteoPlaces,
  testOllamaConnection,
  PIPER_TTS_ID,
  SpeakerChrono,
  speakerRulesOnly,
  speakerStaysAwake,
  speakerUsesPiper,
  speakerWarmupEnabled,
  speakerQuickStartOn,
  outils3dOn,
  exemplesOn,
  speakerNativeWhisperOn,
  speakerWhisperHeld,
  homeInterface,
  parseNetStatus,
  SPEAKER_PORT,
  type MarketDataProviderDescriptor,
  type ProviderDescriptor,
  type SearchProviderDescriptor,
  type LLMProvider,
  type OrchestraTeam,
  sharedDiscussionOn,
  elementsDeLaFiche,
  type Settings,
  validateRepo,
  normalizeDirectRequest,
  type ChatAttachment,
  HealthScreenWatch,
  phoneMayStartPrint,
  SECRET_MARKER,
  type NtfyMessage,
  gameHolds,
  type ModelServerRole,
} from '@jarvis/core';
import {
  IpcChannel,
  type GoogleConfigDraft,
  type DiscussionState,
  type SendChatInput,
  type TeamValidationInput,
  type ChatEvent,
  type RuntimeStatus,
  type ToolInfo,
  type VoiceSpeakInput,
  type VoicePiperSpeakInput,
  type VoiceTranscribeInput,
  type ImagerDirectEvent,
  type ImagerDirectResult,
  type PenseBeteAnnouncePayload,
} from '../shared/ipc.js';
import { ESSAI_APP_ID, ESSAI_NOM, ESSAI_SERVER_PORTS, essai } from './essai/edition.js';
import { REFUS_ESSAI, garderOutils } from './essai/garde.js';
import { ecouterJournal, reglagesDeDepart } from './essai/depart.js';
import { copieDeLaLive, reglagesEssai } from './essai/reglages.js';
import { PorteEssai } from './essai/porte.js';
import { FileAuditLogStore } from './audit-store.js';
import { SpotifyBridge } from './media/SpotifyBridge.js';
import { SiteBlockBridge } from './siteblock/SiteBlockBridge.js';
import { RoverClient } from './rover/RoverClient.js';
import { ImagesService } from './images/ImagesService.js';
import { ATELIER_RACINE, creerAtelierPC, dossierAtelier, fabricationPC, lireFichierAtelier, rechercheCotesPC } from './atelier/atelierPC.js';
import { creerHoloDiscussion } from './holo/holoDiscussion.js';
import { HoloFenetre } from './holo/holoFenetre.js';
import { HoloService } from './holo/holoService.js';
import { PenseBeteService } from './pensebete/service.js';
import { nextPrintWaits, sayInHisRoom, waitingForHim } from './initiative/brancher.js';
import { readPrinterNtfyAddress, sendNtfy } from './initiative/ntfy.js';
import { homeOnly, phoneReminder } from './initiative/rappels.js';
import { BourseService } from './bourse/service.js';
import { dossierEquipe, IdeesService } from './idees/service.js';
import { CommandesService } from './commandes/service.js';
import { creerLireTicket } from './depenses/lireTicket.js';
import { DepensesService } from './depenses/service.js';
import { BoiteEquipe } from './equipe/boite.js';
import { EquipeService } from './equipe/service.js';
import { DOSSIER_APERCUS, enregistrerApercu } from './bandeau/enregistrer.js';
import { ProjetsService } from './projets/service.js';
import { NuitService } from './idees/nuit.js';
import { TriDuSoir } from './idees/triDuSoir.js';
import { RatesService } from './rates/service.js';
import { TriDesRates } from './rates/triDesRates.js';
import { InitiativeService, NEWS_AFTER_TALK_MS } from './initiative/service.js';
import { readPushes, readStop, readTeam, type TeamMemory } from './topo/lire.js';
import { TopoFolder } from './topo/relecture.js';
import { TopoService } from './topo/service.js';
import { cartesAuRepos, ChefAtelier, lancerAgent } from './equipe/atelier.js';
import { windowAnnounceChannel } from './pensebete/channels.js';
import { createGoogleRuntime } from './google/runtime.js';
import type { PathsPort } from './tools/equipes/chemins.js';
import { PersonalizationStore } from './personalization.js';
import { KnowledgeStore } from './knowledge.js';
import { ChatSession, type InitiativePort } from './session.js';
import { createInstalledModels } from './ollamaInstalled.js';
import { createLoadedModels } from './ollamaLoaded.js';
import { OllamaSplit } from './ollamaSplit.js';
import { creerRegarder } from './yeux/regarder.js';
import { creerWebcam } from './yeux/webcam.js';
import { ouvrirFenetreWebcam } from './yeux/webcamFenetre.js';
import { varierPhoto } from './yeux/varier.js';
import { creerRegarderVideo } from './yeux/regarderVideo.js';
import { creerYeux } from './yeux/yeux.js';
import { headContext } from './headContext.js';
import { strata } from './strata/strataService.js';
import { runCodeBenchmark } from './developer/models/benchRunner.js';
import { createOllamaApi } from './developer/models/ollamaApi.js';
import { patientFetch } from './developer/models/patientFetch.js';
import { ExamenModeles } from './modeles/examen.js';
import { LiaisonVx } from './vx/liaison.js';
import { fetchAvecTour, TourTete } from './vx/tourTete.js';
import { appendTeamValidation, type TeamValidationPayload } from './orchestra/teamValidation.js';
import { FamilyChangesStore } from './orchestra/familyChanges.js';
import { PhoneService } from './phone/service.js';
import { PhoneStore } from './phone/store.js';
import { PhonePush, PhonePushStore } from './phone/push.js';
import { PhoneFileShare } from './phone/partage.js';
import { screenshotFolder } from './tools/screenshot.js';
import { createPrinterPort, printerClient } from './imprimante/port.js';
import { PrintWatch } from './imprimante/suivi.js';
import { adresseImprimante } from './atelier/atelierPC.js';
import { PrisesService } from './prises/service.js';
import { HouseLights } from './maison/lumieres.js';
import { listLights } from './maison/reglages.js';
import { phoneAnnounceChannel } from './phone/pensebeteChannel.js';
import { gatherRepoFacts } from './developer/repo.js';
import { runProcess } from './developer/runner.js';
import { QuestionnaireStore } from './questionnaire/store.js';
import { openAnnounce } from './speaker/announce.js';
import { loadSpeakerFirmware } from './speaker/firmwareBundle.js';
import { keptLanAddresses, lanInterfaces } from './speaker/lan.js';
import { collectSpeakerNet, elevateScript, readStatusScript, repairFirewall, repairPrivate } from './speaker/repair.js';
import { createMulticastSocket } from './speaker/mdnsSocket.js';
import { SpeakerService, localHostName } from './speaker/service.js';
import { speakerAnnounceChannel } from './speaker/pensebeteChannel.js';
import { SpeakerStore } from './speaker/store.js';
import { createImagesPort } from './images/teamPort.js';
import { createSpeakersPort } from './speaker/voicePort.js';
import { createSpeakerSynthesizer } from './speaker/synth.js';
import { transcribeViaRenderer } from './speaker/transcribe.js';
import { createNativeWhisper, transcribeNativeFirst, type TransformersLike } from './speaker/nativeWhisper.js';
import { createRequire } from 'node:module';
import { availableParallelism, hostname } from 'node:os';
import { CurrentDiscussion } from './discussion/current.js';
import { DiscussionMemory } from './discussion/memory.js';
import { RecapKeeper } from './discussion/recap.js';
import { SelfMemory } from './discussion/selfMemory.js';
import { SouvenirImport } from './discussion/souvenirImport.js';
import { SavoirDiscussion } from './savoir/discussion.js';
import { readCarnetAction, SavoirStore } from './savoir/store.js';
import { RecipeBook } from './recettes/book.js';
import type { IdleModel } from './discussion/idleWork.js';
import { FileConversationStore, readSettings, setSettingsDiskStripsSecrets, settingsFileExists, writeSettings } from './store.js';
import { KeyVault } from './vault/store.js';
import { BackupService } from './backup/service.js';
import { PrivacyService } from './privacy/service.js';
import { HealthMonitor } from './health/runtime.js';
import { SPEAKER_SCREEN_ALL } from './speaker/server.js';
import { readGoogleHealth } from './health/googleProbe.js';
import { GOOGLE_TOKEN_FILE } from './google/runtime.js';
import { GoogleTokenStore } from './google/tokenStore.js';
import { readMachineSnapshot } from './machineStats.js';
import { createToolManager } from './tools/index.js';
import { watchWindowTitle } from './tools/platform/appWatch.js';
import { createInternetPort } from './web/port.js';
import { PowerControl } from './pc/power.js';
import { createPcPort } from './pc/port.js';
import { DOSSIER_PIECES_CAO, ServiceCao } from './cao/serviceCao.js';
import { cheminsOutils3d, creerExemplesStyle } from './cao/brancher.js';
import { registerMachineIpc } from './machine/ipc.js';
import { registerDeveloperIpc } from './developer/ipc.js';
import { projectIdFromPlayArgs } from './developer/project/projectPlayArg.js';
import { ChatActivity } from './developer/task/chatActivity.js';
import { ChatMissionHub } from './chatMission/hub.js';
import { ChatMissionSync } from './chatMission/sync.js';
import { registerChatMissionIpc } from './chatMission/ipc.js';
import { summarizeYoutubeLink } from './youtube/runtime.js';
import { UpdateManager } from './updater.js';
import { VoiceBridge } from './voice.js';
import { PiperService, phoneVoiceMode } from './piper/service.js';
import { SpeakerChronoFile } from './speaker/chronoFile.js';
import { warmOllamaModels } from './speaker/warmupRun.js';
import { GameWatch } from './jeu/gameWatch.js';
import { JeuEnCours } from './jeu/jeuEnCours.js';
import { ModelIdleRelease, releaseBeforeQuit } from './modelIdleRelease.js';
import { presentWindow } from './startup.js';
import { allowPermissionCheck, allowPermissionRequest, isAppDocumentUrl, originForLog } from './mediaPermissions.js';
import { isCopyableText } from './copyText.js';
import { VoiceCaptureLog } from './voiceCaptureLog.js';
import { WakeLearningStore } from './wakeLearningStore.js';
import { LocalLearningStore } from './learning/store.js';
import { LocalLearningController } from './learning/controller.js';
import { ListeningIndicatorWindow } from './listeningIndicator.js';
import { createOverlayWindow, pickSpeakerPort, type OverlayWindow } from './window.js';
import {
  currentVoiceAssetsRoot,
  inspectVoiceAssets,
  registerVoiceAssetsProtocol,
  registerVoiceAssetsScheme,
} from './voiceAssetsProtocol.js';

registerVoiceAssetsScheme();
// Whisper tourne dans un worker sur plusieurs threads (onnxruntime-web) :
// il faut SharedArrayBuffer, absent d'une page file:// non isolée. La
// fenêtre ne charge que l'interface locale (navigation bloquée).
app.commandLine.appendSwitch('enable-features', 'SharedArrayBuffer');

const isDev = !app.isPackaged;

/** Essai sans fenêtre : rien ne s'ouvre et rien ne s'affiche sur l'écran de l'utilisateur. */
const muet = essai?.sansFenetre === true;
const shell: Pick<typeof electronShell, 'openPath' | 'openExternal'> = muet
  ? {
      openPath: async () => 'Rien ne s’ouvre dans le Jarvis d’essai.',
      openExternal: async () => {
        throw new Error('Rien ne s’ouvre dans le Jarvis d’essai.');
      },
    }
  : electronShell;
/** Les réglages, dans les limites d'un essai. Live : tels quels. */
const cadrer = (value: Settings): Settings => (essai ? reglagesEssai(value, essai.racine) : value);

function teamValidationPayload(input: TeamValidationInput): TeamValidationPayload {
  return {
    phrase: input.phrase,
    context: input.context,
    proposedTeam: input.proposedTeam as OrchestraTeam,
    chosenTeam: input.chosenTeam as OrchestraTeam,
    path: input.path,
  };
}

const registry = createDefaultRegistry();
const searchRegistry = createWebSearchRegistry();
const marketDataRegistry = createDefaultMarketDataRegistry();
const store = new FileConversationStore();
/** Lot 5a — la même discussion sur le PC, le téléphone, Siri et les enceintes (chef d'orchestre, réglage). */
const discussion = new CurrentDiscussion({
  file: () => join(app.getPath('userData'), 'discussion-en-cours.json'),
  store,
  enabled: () => sharedDiscussionOn(settings),
  log: (line) => console.info(line),
});
/** Questions en attente et dernière équipe de chaque discussion, communes aux sessions des appareils. */
const discussionMemory = new DiscussionMemory();
const personalization = new PersonalizationStore();
const knowledge = new KnowledgeStore({
  getUserDataPath: () => app.getPath('userData'),
  // Pendant un jeu, la mémoire cherche par les mots : aucun petit modèle n'est chargé pour elle.
  fetchImpl: (input, init) => (gameWatch.holds() ? Promise.reject(new Error('un jeu tourne')) : fetch(input, init)),
});
const auditLog = new FileAuditLogStore();
const surOutil = essai ? ecouterJournal(auditLog) : null;
const voice = new VoiceBridge(() => settings);
const piper = new PiperService();
const speakerChronoFile = new SpeakerChronoFile(() => join(app.getPath('userData'), 'logs', 'enceinte-chrono.jsonl'));
const speakerChrono = new SpeakerChrono({
  append: (line) => speakerChronoFile.append(line),
  clear: () => speakerChronoFile.clear(),
});
const updateManager = new UpdateManager();
const voiceCaptureLog = new VoiceCaptureLog(() => join(app.getPath('userData'), 'logs', 'voice-capture.log'));
/** Les lumières du bureau : rien n'est cherché avant qu'on en parle. */
const houseLights = new HouseLights({ folder: () => app.getPath('userData') });
const wakeLearning = new WakeLearningStore(() => app.getPath('userData'), (line) => voiceCaptureLog.append(line));
let listeningIndicator: ListeningIndicatorWindow | null = null;

let settings: Settings = parseSettings({});
let settingsFileExisted = false;
const localLearningStore = new LocalLearningStore(() => app.getPath('userData'));
const localLearning = new LocalLearningController(
  localLearningStore,
  () => settings,
  async (patch) => {
    settings = parseSettings({ ...settings, ...patch }, settings);
    await writeSettings(settings);
    return settings;
  },
  () => app.getPath('userData'),
  {
    gameHolds: () => gameWatch.holds(),
    listLearning: () => knowledge.listLearning(),
    applyLearning: (record) => knowledge.applyLearning(record),
    setLearningStatus: (id, status) => knowledge.setLearningStatus(id, status),
    deleteLearning: (id) => selfMemory.remove(id),
    correctLearning: (id, content) => knowledge.correctLearning(id, content),
    restoreLearning: (id) => knowledge.restoreLearning(id),
    readRuns: async () => {
      try {
        const raw = await readFile(join(app.getPath('userData'), 'developer', 'code-model.json'), 'utf8');
        const data = JSON.parse(raw) as { modelRuns?: Array<{ success?: boolean }> };
        if (!Array.isArray(data.modelRuns)) return [];
        return data.modelRuns.flatMap((run) => (typeof run.success === 'boolean' ? [{ success: run.success }] : []));
      } catch {
        return [];
      }
    },
    search: async (query) => {
      const { webProviderOrder } = await import('@jarvis/core');
      const config = { provider: settings.searchProvider, apiKey: settings.searchApiKey };
      const order = webProviderOrder(searchRegistry, config);
      const response = await searchWithFallback(searchRegistry, order, config, { query, limit: 3 });
      return response.results.map((item) => ({
        title: item.title,
        url: item.url,
        snippet: item.snippet ?? '',
        ...(item.publishedAt ? { publishedAt: item.publishedAt } : {}),
      }));
    },
  },
);
localLearning.armPeriodic();
const spotify = new SpotifyBridge(() => settings);
const siteBlock = new SiteBlockBridge(() => settings);
/** Veille, arrêt, redémarrage demandés à Jarvis : délai annulable, et l'échec se dit (personne n'attend la réponse). */
const power = new PowerControl({
  onFailure: (action, reason) => {
    console.error(`[jarvis] ${action} du PC refusé par Windows : ${reason}`);
    if (!app.isReady() || !Notification.isSupported()) return;
    const what = { veille: 'mis en veille', redemarrer: 'redémarré', eteindre: 'éteint' }[action];
    new Notification({ title: 'Jarvis', body: `Le PC n’a pas été ${what} : Windows a refusé.`, silent: true }).show();
  },
});
const rover = new RoverClient(() => settings);
// Module images : Forge (Stable Diffusion) lancé au besoin, modèle de langage déchargé puis rechargé.
/**
 * 22 décembre 2026 — une carte graphique par modèle (réglage `orchestra.cartes`, absent = comme
 * avant) : deux serveurs de modèles lancés par Jarvis, un par carte. Le serveur Ollama de
 * l'utilisateur n'est jamais touché. Tant qu'ils ne sont pas prêts, tout passe par le serveur habituel.
 */
const ollamaSplit = new OllamaSplit({
  getSettings: () => settings,
  mainUrl: () => (settings.provider === 'ollama' ? settings.baseUrl : ''),
  stateFile: () => join(app.getPath('userData'), 'ollama-cartes.json'),
  ...(essai ? { ports: ESSAI_SERVER_PORTS, shareLive: true } : {}),
  log: (line) => console.info(line),
});

/**
 * Tâche 05d — Qwen 4 par Strata (réglage `strata`, absent = comme avant). Un seul endroit décide : toute demande faite
 * à un modèle d'Ollama passe par cette route, qui n'envoie à Strata que Qwen 4.
 */
strata.configure({
  getSettings: () => settings,
  ollamaUrls: () => [settings.baseUrl.trim() || ollamaDescriptor.defaultBaseUrl || 'http://127.0.0.1:11434', ...Object.values(ollamaSplit.servers() ?? {})],
  // Un essai ne décharge rien d'Ollama : la Live s'en sert peut-être. Qwen 4 déjà là : c'est Ollama qui sert, et c'est dit.
  mayUnload: () => !essai,
  // Sans le délai de 300 s du `fetch` de Node : Strata peut rester muet plus longtemps sur un long texte.
  fetch: patientFetch,
  log: (line) => console.info(`[jarvis] ${line}`),
});
setOllamaRoute((inner) => strataFetch(inner, strata.transport));

/** Carte 09h — VX et les essais de l'équipe lisent « un jeu tourne » avant de charger un modèle. */
const jeuEnCours = new JeuEnCours({ dossier: () => dossierVx() });
/** Un jeu passe avant tout (carte 09f) : la carte graphique est à lui dès qu'il s'ouvre, jusqu'à la fin de la partie. */
const gameWatch = new GameWatch({
  enabled: () => settings.jeu?.enabled !== false && settings.provider === 'ollama',
  folder: () => join(app.getPath('userData'), 'jeu'),
  onStart: () => {
    jeuEnCours.commence();
    chatActivity.hold(true);
    recaps.cancel();
    selfMemory.cancel();
    triDuSoir.cancel();
    triDesRates.cancel();
    topo.cancel();
    nuit.cancel();
    void images.releaseForGame().catch(() => undefined);
    void freeForGame();
    // Strata rend la carte comme Ollama, et revient après la partie.
    void strata.hold(true);
  },
  onEnd: () => {
    jeuEnCours.finie();
    void strata.hold(false);
    gameWaitsForTurn = false;
    localLearning.afterGame();
    // Ce qui a été retenu pendant la partie se cherchera aussi par le sens.
    void knowledge.fillEmbeddings(settings).catch(() => undefined);
    chatActivity.hold(false);
    recaps.resume();
    selfMemory.resume();
    triDuSoir.resume();
    triDesRates.resume();
  },
  log: (line) => console.log(line),
});
/** Le jeu s'est ouvert au milieu d'une réponse : la carte lui est rendue dès qu'elle est finie. */
let gameWaitsForTurn = false;
async function freeForGame(): Promise<void> {
  gameWaitsForTurn = !(await modelIdle.releaseForGame(() => chatActivity.busy));
}
const gamePort = {
  on: () => gameWatch.holds(),
  holds: (role: ModelServerRole | null) => gameWatch.holds() && (role === null || gameHolds(role, ollamaSplit.talkOnSmallCard())),
  answerAnyway: () => gameWatch.answerAnyway(),
};

const images = new ImagesService({
  gameHolds: () => gameWatch.holds(),
  // Qwen 4 par Strata : rechargé ou rendu par Strata, jamais chargé en double dans Ollama.
  fetchImpl: strata.fetch,
  releaseOthers: async () => {
    if (!(await strata.release())) console.warn('[jarvis] [strata] image : Strata garde la carte graphique, Forge aura moins de place.');
  },
  getSettings: () => settings,
  splitServers: () => ollamaSplit.servers(),
  log: (line) => console.info(line),
  // Rechargement après une image et reformulation : mêmes options que le chat.
  ollamaOptions: (model: string) => ollamaLoadOptions(settings, model, headContext.ramBytes()),
});
// Le mode direct d'Imager ne passe pas par les outils, et il décharge tous les modèles avant de chercher
// Forge : dans un essai, il s'arrête avant (les modèles de la Live restent chargés).
if (essai) {
  images.generateDirect = async () => {
    throw new Error(REFUS_ESSAI);
  };
}
// Jetons chiffrés par safeStorage (DPAPI), consentement dans le navigateur système.
const google = createGoogleRuntime({
  userDataPath: () => app.getPath('userData'),
  cipher: safeStorage,
  openExternal: (url) => shell.openExternal(url),
  getSettings: () => settings,
  log: (line) => console.info(line),
});
let overlay: OverlayWindow | null = null;
let googleStarted = false;
let developerIpc: ReturnType<typeof registerDeveloperIpc> | null = null;
let chatMissionHub: ChatMissionHub | null = null;
let chatMissionSync: ChatMissionSync | null = null;

function pushChatEvent(event: ChatEvent): void {
  const contents = overlay?.browserWindow.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IpcChannel.chatEvent, event);
}

let pendingPlayProjectId = projectIdFromPlayArgs(process.argv);

function openPlayProject(projectId: string | null): void {
  if (!projectId) return;
  const controller = developerIpc?.ensure();
  if (!controller) {
    pendingPlayProjectId = projectId;
    return;
  }
  pendingPlayProjectId = null;
  void controller.playProject(projectId);
}

// Outils 3D (moteur FreeCAD sans fenêtre) et mode « exemples » : décisions de l'utilisateur du
// 21 décembre 2026. Le moteur n'est lancé qu'au premier outil appelé ; coupés dans les réglages
// (`orchestra.outils3d`, `orchestra.exemples`) ou sans FreeCAD, Jarvis se comporte comme avant.
const cheminsCao = cheminsOutils3d(app, process.resourcesPath);
const serviceCao = new ServiceCao({
  dossierMoteur: cheminsCao.moteur,
  fichierTolerances: cheminsCao.tolerances,
  ...(essai ? { dossierPieces: DOSSIER_PIECES_CAO } : {}),
});
let caoPresent: { vu: number; oui: boolean } | null = null;
/** FreeCAD et le moteur sont-ils là ? Regardé au plus une fois par minute (lecture de dossiers). */
function caoDisponible(): boolean {
  const maintenant = Date.now();
  if (!caoPresent || maintenant - caoPresent.vu > 60_000) caoPresent = { vu: maintenant, oui: serviceCao.disponible() };
  return caoPresent.oui;
}
const outils3dActifs = (): boolean => outils3dOn(settings.orchestra) && caoDisponible();
const exemplesStyle = creerExemplesStyle(cheminsCao.phrases);

/** Carte 15g — la prise universelle : les logiciels que l'utilisateur branche lui-même. */
const prises = new PrisesService({
  userDataPath: () => app.getPath('userData'),
  cipher: safeStorage,
  imprimante: () => {
    const adresse = adresseImprimante(settings.printer, true);
    if (!adresse) return [];
    try {
      return [new URL(adresse).hostname];
    } catch {
      return [adresse];
    }
  },
  demander: async ({ titre, texte, oui }) => {
    const options = { type: 'warning' as const, title: 'Jarvis', message: titre, detail: texte, buttons: ['Annuler', oui], defaultId: 0, cancelId: 0, noLink: true };
    const fenetre = overlay?.browserWindow;
    const { response } = await (fenetre && !fenetre.isDestroyed() ? dialog.showMessageBox(fenetre, options) : dialog.showMessageBox(options));
    return response === 1;
  },
  log: (ligne) => console.info(ligne),
});

function buildTools() {
  const phone = {
    devices: () => (phoneStore.enabled ? phoneStore.devices() : null),
    send: (deviceId: string, path: string) => phoneFiles.send(deviceId, path),
    notify: (deviceId: string, file: PhoneSentFile) => phonePush.notifyDevice(deviceId, phoneFileNotification(file)),
  };
  /** Dossiers où les équipes écrivent, et ceux de Jarvis où elles n'écrivent jamais. */
  const folderPaths: PathsPort = {
    folders: () => ({
      documents: app.getPath('documents'),
      desktop: app.getPath('desktop'),
      downloads: app.getPath('downloads'),
      pictures: app.getPath('pictures'),
    }),
    privateFolders: () => [app.getPath('userData')],
  };
  const catalogue = createToolManager({
    pensebete,
    cao: serviceCao,
    caoActif: outils3dActifs,
    getSettings: () => settings,
    searchRegistry,
    marketDataRegistry,
    spotify,
    siteBlock,
    personalization,
    knowledge,
    google,
    rover,
    images,
    openImagePath: (path) => shell.openPath(path),
    currentTurn: () => currentTurn.value,
    // Écran des enceintes : proposé seulement si le pont tourne et qu'une enceinte est reliée.
    speakerScreen: {
      linkedNames: () =>
        speakers.isEnabled() && speakers.server.running
          ? speakerStore.speakers().filter((speaker) => !speaker.pending).map((speaker) => speaker.name)
          : [],
      show: (target, info) => speakers.server.showOnSpeaker(target, info),
    },
    // Outils réservés aux équipes du chef d'orchestre (`tools/equipes/`) : le chat seul ne les voit pas.
    teamTools: {
      google: { google, paths: folderPaths },
      files: {
        ...folderPaths,
        openPath: (path) => shell.openPath(path),
        windowTitled: (title) => watchWindowTitle(title),
        phone,
      },
      pc: createPcPort({
        clipboard,
        power,
        hostname: hostname(),
        playback: () => (spotify.connectedNow() ? spotify.getProvider().getPlaybackState() : null),
        warnings: () => [
          ...(chatMissionHub?.missionBusy() || developerIpc?.current()?.workInProgress() ? ['Une mission est en cours : elle sera interrompue.'] : []),
          ...(localLearning.status().running ? ['Un entraînement est en cours : il sera interrompu.'] : []),
        ],
      }),
      internet: createInternetPort({ getSettings: () => settings, searchRegistry, openExternal: (url) => shell.openExternal(url) }),
      speakers: createSpeakersPort(speakerStore, () => speakers.server),
      music: { library: () => spotify.getProvider(), configured: () => Boolean(settings.spotifyClientId.trim()) },
      images: createImagesPort(images, { openPath: (path) => shell.openPath(path), windowTitled: (title) => watchWindowTitle(title), phone }),
      printer: createPrinterPort({ getSettings: () => settings, photoFolder: screenshotFolder, openPath: (path) => shell.openPath(path), phone }),
      lights: { look: () => houseLights.look(), read: (id) => houseLights.read(id), change: (id, change) => houseLights.change(id, change) },
    },
    spotifyConnected: () => spotify.connectedNow(),
    summarizeYoutube: (url, onProgress, signal) =>
      summarizeYoutubeLink({
        url,
        getSettings: () => settings,
        getWebContents: () => overlay?.browserWindow.webContents ?? null,
        onProgress,
        signal,
        gameHolds: () => gameWatch.holds(),
      }),
  });
  // Carte 15g — les logiciels branchés : relus à chaque tour, réservés aux équipes. Aucun : le catalogue d'avant.
  catalogue.brancher(() => prises.outils());
  return essai ? garderOutils(catalogue, essai.racine) : catalogue;
}

// Rempli au démarrage (`bootstrap`), pas ici : le catalogue se sert de services déclarés plus bas, et le
// construire au chargement faisait planter Jarvis avant sa première fenêtre (28 décembre 2026).
let tools: ReturnType<typeof buildTools>;

function startGoogleIfAllowed(): void {
  if (googleStarted) return;
  if (!settingsFileExisted) return;
  if (settings.machine?.profile === 'modest') return;
  googleStarted = true;
  void google.account.init();
}

function ensureGoogleLoaded(): void {
  if (googleStarted) return;
  googleStarted = true;
  void google.account.init();
}
let tray: Tray | null = null;

const chatActivity = new ChatActivity();
/** Mode direct : le message de l'utilisateur en cours, lu par l'outil `generer_image` (jamais recopié par le modèle). */
const currentTurn: { value: { text: string; attachments: ChatAttachment[] } | null } = { value: null };
const vault = new KeyVault(() => app.getPath('userData'), safeStorage);
let healthMonitor: HealthMonitor | null = null;
let backupService: BackupService | null = null;

function settingsForWindow(): Settings {
  if (!vault.encryptionAvailable()) return settings;
  return maskSecrets(settings, vault.secretsNow());
}

/**
 * Enregistre un changement de réglages : le chemin du bouton « Enregistrer » de la fenêtre (coffre des
 * clés, fichier écrit sans les clés, masquage au clic ailleurs, raccourci, lancement au démarrage,
 * enceintes). L'onglet « Réglages » du téléphone passe par ici lui aussi.
 */
async function saveSettingsPatch(patch: Partial<Settings>): Promise<void> {
  const edited = applySecretEdit(settings, patch, await vault.load(), vault.encryptionAvailable());
  const next = cadrer(edited.settings);
  if (vault.encryptionAvailable()) await vault.save(edited.secrets);
  const hotkeyChanged = next.hotkey !== settings.hotkey;
  settings = next;
  gameWatch.sync();
  await writeSettings(cadrer(edited.disk));

  overlay?.setHideOnBlur(!settings.stayVisibleOnBlur && !isDev);
  overlay?.setAspect(settings.aspect ?? 'avant');
  if (hotkeyChanged && !registerHotkey(settings.hotkey)) {
    registerHotkey('Control+Space');
    settings = parseSettings({ ...settings, hotkey: 'Control+Space' });
    await writeSettings(settings);
  }
  if (app.isPackaged && !essai) {
    app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin });
  }

  if (speakerWhisperHeld(settings) && !speakerNativeWhisperOn(settings)) overlay?.browserWindow.webContents.send(IpcChannel.speakerHoldWhisper);
  // Une carte graphique par modèle : les deux serveurs suivent le réglage (lancés ou arrêtés), puis le préchauffage.
  const cartes = ollamaSplit.sync().catch(() => undefined);
  void strata.sync();
  printWatch.sync();
  initiative.sync();
  if (speakerStaysAwake(settings) || speakerWarmupEnabled(settings)) void cartes.then(() => warmSpeakerSide());
}

let settingsSaves: Promise<unknown> = Promise.resolve();

/** Un enregistrement à la fois (fenêtre et téléphone) : chacun part des réglages laissés par le précédent. */
function queueSettingsSave<T>(job: () => Promise<T>): Promise<T> {
  const run = settingsSaves.then(job);
  settingsSaves = run.catch(() => undefined);
  return run;
}

/** Un réglage changé ailleurs que dans la fenêtre : elle le reprend tout de suite (voix, panneau Réglages ouvert). */
function tellSettingsChanged(): void {
  const contents = overlay?.browserWindow.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IpcChannel.settingsChanged, { settings: settingsForWindow(), status: session.status() });
}

/**
 * Bases du quotidien : listes de choses à faire, rappels / minuteurs / réveils, carnet de notes.
 * Données hors de `settings.json` (`userData/pensebete/`), notes dans Documents → « Notes de Jarvis ».
 */
const pensebete = new PenseBeteService({
  dir: () => join(app.getPath('userData'), 'pensebete'),
  notesDir: () => join(app.getPath('documents'), NOTES_FOLDER_NAME),
  log: (message) => console.info(`[quotidien] ${message}`),
});
pensebete.onChange(() => {
  const contents = overlay?.browserWindow.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IpcChannel.pensebeteChanged);
});
// Sorties d'un rappel qui sonne. La fenêtre du PC d'abord ; les enceintes et le téléphone se branchent de la même façon.
pensebete.addChannel(
  windowAnnounceChannel({
    send: (payload) => {
      const contents = overlay?.browserWindow.webContents;
      if (contents && !contents.isDestroyed()) contents.send(IpcChannel.pensebeteAnnounce, payload);
    },
    quiet: () => {
      const contents = overlay?.browserWindow.webContents;
      if (contents && !contents.isDestroyed()) contents.send(IpcChannel.pensebeteAnnounce, null);
    },
    // Notification de Windows muette (le son vient de la fenêtre) : visible même fenêtre cachée.
    notify: (title, body) => {
      if (muet || !app.isReady() || !Notification.isSupported()) return;
      new Notification({ title, body: body.slice(0, 240), silent: true }).show();
    },
  }),
);

/** Atelier 3D dans la discussion (5.0.81) : pièces dessinées par règles, OpenSCAD et OrcaSlicer s'ils sont installés. */
const atelierReply = creerAtelierPC(() => settings, undefined, undefined, searchRegistry, {
  live: true,
  ramBytes: headContext.ramBytes,
  jeu: () => gameWatch.holds(),
  ouvrirDossier: (chemin) => void shell.openPath(chemin),
  // Même décoché depuis : il a pu laisser une version que la discussion ne connaît pas encore.
  numeroReserve: () => !muet && settings.holo !== undefined,
});

/** « Mon monde » et le carnet de réponses (carte 10, morceau 3). */
const savoirStore = new SavoirStore(() => app.getPath('userData'));
const savoirNotes = new SavoirDiscussion(savoirStore);
/** Internet pour la recherche vérifiée (carte 10) : les moteurs, la lecture des pages et des PDF de l'atelier. */
const internetDuSavoir = rechercheCotesPC(() => settings, searchRegistry);

/** Jarvis et VX (le montage) : un seul se sert de Qwen 4 à la fois (`docs/specs/jarvis-et-vx.md`). Coupé par défaut. */
const dossierVx = () => join(process.env.LOCALAPPDATA ?? app.getPath('appData'), 'Jarvis-VX');
const tourTete = new TourTete({ dossier: dossierVx });
/** « Où en est mon montage ? », « dis à VX de… » : par règles, dans la même case. */
const liaisonVx = new LiaisonVx({ dossier: dossierVx, active: () => settings.vx?.enabled === true });
const teteFetch = fetchAvecTour(headContext.fetch, tourTete, () => settings.vx?.enabled === true);

/**
 * Holo desk (`docs/specs/holo-desk.md`) : la pièce de l'atelier manipulée à la main dans l'image de la webcam,
 * dans une fenêtre à part, dont la session n'accorde que la vidéo. Coupé tant que `settings.holo.enabled`
 * n'est pas vrai : l'atelier est alors celui d'avant. Essai sans fenêtre : `null`.
 */
const holoService =
  !muet
    ? new HoloService({
        fabrication: { ...fabricationPC(), numeroReserve: true },
        fichierReglage: () => join(app.getPath('userData'), 'holo.json'),
        reglage: () => settings.holo,
        interdites: () => webcamsInterdites(settings.yeux?.webcams),
        garderWebcams: async (choix) => {
          settings = parseSettings({ ...settings, holo: { ...settings.holo, ...choix } }, settings);
          await writeSettings(settings);
        },
      })
    : null;
const holoFenetre = holoService
  ? new HoloFenetre({
      service: holoService,
      racineFichiers: () => join(currentVoiceAssetsRoot(), 'holo'),
      preload: join(__dirname, '../preload/holo.js'),
      charger: (fenetre) => loadRenderer(fenetre, 'holo.html'),
      titre: `Holo desk — ${essai ? ESSAI_NOM : 'Jarvis'}`,
      actif: () => holoActif(settings, true),
      journal: (message) => console.log(message),
    })
  : null;
/** L'atelier vu par les discussions : avec le Holo desk devant lui quand il existe. */
const atelierDiscussion =
  holoService && holoFenetre
    ? creerHoloDiscussion(
        {
          actif: () => holoActif(settings, true),
          ouvert: () => holoFenetre.ouvert(),
          ouvrir: (etat) => {
            holoService.prendre(etat);
            holoFenetre.ouvrir();
          },
          fermer: () => holoFenetre.fermer(),
          annuler: async () => {
            const reponse = await holoService.annuler();
            holoFenetre.envoyer({ type: 'reponse', reponse });
            return reponse;
          },
          remettre: () => holoFenetre.envoyer({ type: 'remettre' }),
          partieAllumee: () => holoService.partieAllumee(),
          combienDe: (mot) => holoService.combienDe(mot),
          degager: async (mot) => {
            const reponse = await holoService.enlever(mot);
            holoFenetre.envoyer({ type: 'reponse', reponse });
            return reponse;
          },
          colorier: (demande) => holoFenetre.envoyer({ type: 'zones', demande }),
          etatModifie: (dossier) => holoService.etatModifie(dossier),
          recent: () => holoFenetre.recent(),
          discussionAJour: (etat) => {
            holoService.discussionAJour(etat);
            if (etat?.etape === 'piece') holoFenetre.envoyer({ type: 'piece' });
          },
        },
        atelierReply,
        lireZonesDites,
      )
    : atelierReply;

// La tête (Qwen 4) n'est proposée au cerveau que si son modèle est installé.
const installedModels = createInstalledModels();
// 22 décembre 2026 — Qwen 4 met plusieurs minutes à se charger à froid, et le `fetch` de Node coupe
// une réponse sans en-têtes au bout de 300 s : la tête (et elle seule) passe par une requête sans ce
// délai. `loadedModels` sert aux nouvelles d'attente (« Je charge Qwen 4… » ou « Qwen 4 réfléchit… »).
const loadedModels = createLoadedModels();

// Filet de sécurité des équipes : les demandes passées d'une équipe à une autre, notées sur ce PC
// pour le futur trieur (`userData/orchestre/changements-de-famille.json`).
const familyChanges = FamilyChangesStore.inUserData(() => app.getPath('userData'));

/** Le cerveau qui parle, pour un travail fait après la réponse ; `null` sans chef d'orchestre. */
function talkingModel(): IdleModel | null {
  const orchestra = activeOrchestra(settings);
  if (!orchestra || gameWatch.holds()) return null;
  const baseUrl = ollamaSplit.urlFor(modelServerRole(null, settings.orchestra)) ?? settings.baseUrl;
  return {
    provider: registry.createOrFallback({ ...orchestraProviderConfig({ ...settings, baseUrl }, orchestra.brain, 'carte', true, headContext.ramBytes()), fetch: teteRepondATout(settings.orchestra) ? teteFetch : headContext.fetch }).provider,
    loaded: async () => (await loadedModels.isLoaded(baseUrl, orchestra.brain)) === true,
  };
}

/** Le début des longues discussions, résumé après la réponse, sur le modèle déjà chargé (lot 5a). */
const recaps: RecapKeeper = new RecapKeeper({
  store,
  model: talkingModel,
  busy: () => gpuInUse() || images.working || selfMemory.working || topo.working || triDesRates.working || nuit.working,
  log: (line) => console.log(line),
});

/** Lot 5b — ce que l'utilisateur dit de durable sur lui, retenu après la réponse, par le même modèle. */
const selfMemory: SelfMemory = new SelfMemory({
  store,
  knowledge,
  on: () => autoMemoryOn(settings),
  recalls: () => activeOrchestra(settings) !== null,
  model: talkingModel,
  busy: () => gpuInUse() || images.working || recaps.working || topo.working || triDuSoir.working || triDesRates.working || nuit.working,
  onRetained: (records) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.memoryRetained, records.filter((item) => !item.retained?.toConfirm).map(({ id, content }) => ({ id, content })));
  },
  log: (line) => console.log(line),
});

/** Lot 5b — les recettes gardées par l'utilisateur, communes à tous les appareils. */
const recipes = new RecipeBook({ userData: () => app.getPath('userData'), on: () => recipesOn(settings) });

// Les yeux (coupés par défaut) : une photo jointe avec une question, regardée par un modèle local.
// Une webcam cochée ne s'allume que pour une photo demandée ; la fenêtre cachée se ferme aussitôt.
const webcam = creerWebcam(ouvrirFenetreWebcam);
const ollamaDesYeux = (): string => (settings.provider === 'ollama' && settings.baseUrl) || ollamaDescriptor.defaultBaseUrl!;
const yeux = creerYeux({
  getSettings: () => settings,
  webcam,
  regarderVideo: creerRegarderVideo({ ollama: ollamaDesYeux, varier: varierPhoto, transcrire: (pcm) => transcribeSpeech(pcm) }),
  regarder: creerRegarder({
    varier: varierPhoto,
    getSettings: () => settings,
    searchRegistry,
    ollama: ollamaDesYeux,
  }),
});

/** Lot 6 — prendre les devants (`initiative`, plus bas) : les sessions sont créées avant lui. */
const initiativePort: InitiativePort = {
  on: () => initiative.on(),
  asking: (device) => initiative.asking(device),
  reply: (text, device, asksHere) => initiative.reply(text, device, asksHere),
  answer: (text, device) => initiative.answer(text, device),
  after: (turn) => initiative.after(turn),
  workDone: (work) => initiative.workDone(work),
};
/** Cartes 09d et 09e — la boîte à idées : `userData/idees/idees.json`, jamais dans les réglages. */
const ideesService = new IdeesService({
  dir: () => join(app.getPath('userData'), 'idees'),
  log: (line) => console.warn(line),
  // Le dossier de l'équipe, hors du dépôt : seulement s'il est déjà là, Jarvis ne le crée jamais.
  teamDir: dossierEquipe,
});
// Carte 09e — le tri du soir : le modèle qui parle, déjà chargé, quand rien d'autre ne tourne. Il propose seulement.
const triDuSoir: TriDuSoir = new TriDuSoir({
  idees: ideesService,
  model: talkingModel,
  busy: () => gpuInUse() || images.working || recaps.working || selfMemory.working || topo.working || triDesRates.working || nuit.working,
  log: (line) => console.log(`[jarvis] ${line}`),
});
/** Carte 11b — le journal des ratés : `userData/rates`, un titre sans ses phrases pour l'équipe. */
const rates = new RatesService({
  dir: () => join(app.getPath('userData'), 'rates'),
  teamDir: dossierEquipe,
  memoire: knowledge,
  log: (line) => console.warn(line),
});
const triDesRates: TriDesRates = new TriDesRates({
  rates,
  model: talkingModel,
  busy: () => gpuInUse() || images.working || recaps.working || selfMemory.working || topo.working || triDuSoir.working || nuit.working,
  log: (line) => console.log(`[jarvis] ${line}`),
});
const ideesPort = { answer: (said: string, confirmee?: boolean) => ideesService.answer(said, confirmee) };
/** Carte 15b — les commandes notées à la voix : `userData/commandes`, et rien ailleurs. */
const commandes = new CommandesService({
  dir: () => join(app.getPath('userData'), 'commandes'),
  documents: () => app.getPath('documents'),
  rappeler: (at, texte) => pensebete.poserRappel(at, texte),
  oublierRappel: async (id) => void (await pensebete.act({ type: 'reminder-cancel', id })),
  log: (line) => console.warn(line),
});
/** Carte 15f — les tickets et factures en photo : `userData/depenses`, et rien ailleurs. */
const depenses = new DepensesService({
  dir: () => join(app.getPath('userData'), 'depenses'),
  documents: () => app.getPath('documents'),
  lireTicket: creerLireTicket({ ollama: ollamaDesYeux, varier: varierPhoto }),
  ventes: (periode) => commandes.bilan(periode),
  log: (line) => console.warn(line),
});
/** Carte 11a — piloter l'équipe en parlant : lue sur le dépôt public, sans jeton ; ce qui est dit reste dans un dossier du PC. */
const teamMemory: TeamMemory = {};
const equipe = new EquipeService({
  dossier: dossierEquipe,
  boite: new BoiteEquipe(dossierEquipe),
  read: () => readTeam(fetch, teamMemory),
  idee: (texte) => ideesService.pourLEquipe(texte),
  log: (line) => console.warn(line),
});
void equipe.prepare().catch(() => undefined);
/** Carte 15a — « où j'en étais ? » : listes, notes, mémoire et cartes de l'équipe, en lecture seule. */
const projets = new ProjetsService({ pensebete, memoire: knowledge, equipe, log: (line) => console.warn(line) });
/** Carte 15c — « creuse cette idée cette nuit » : le service est créé plus bas, avec le topo. */
const nuitPort = { answer: (dit: string, how: { oral: boolean }) => nuit.answer(dit, how) };
const boursePort = { answer: (text: string, device?: string, signal?: AbortSignal) => bourse.answer(text, device, signal) };

const session = new ChatSession({
  registry,
  get tools() {
    return tools;
  },
  store,
  auditLog,
  voice,
  powerPending: () => power.pending() !== null,
  getSettings: () => settings,
  personalization,
  knowledge,
  localLearning,
  getChatMissionHub: () => chatMissionHub,
  images,
  yeux,
  vx: liaisonVx,
  openImagePath: (path) => shell.openPath(path),
  noteUserTurn: (turn) => {
    currentTurn.value = turn;
  },
  // Module images : une photo jointe est enregistrée dans le dossier des images (sous _references).
  saveAttachment: (input) => images.saveReference(input),
  healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
  hasModel: (model) => installedModels.has(settings.baseUrl, model),
  heavyFetch: teteFetch,
  ramBytes: headContext.ramBytes,
  heavyWaiting: () => tourTete.attente() ?? strata.notice(),
  heavyTurn: (signal) => tourTete.prendre(signal),
  game: gamePort,
  isModelLoaded: (model) => loadedModels.isLoaded(ollamaSplit.urlFor('tete') ?? settings.baseUrl, model),
  ollamaUrlFor: (role) => ollamaSplit.urlFor(role),
  exemplesStyle: (demande, equipe, outils) => (exemplesOn(settings.orchestra) ? exemplesStyle(demande, equipe, outils) : ''),
  familyChanges,
  atelier: atelierDiscussion,
  pensebete,
  discussion,
  memory: discussionMemory,
  recaps,
  selfMemory,
  recipes,
  initiative: initiativePort,
  bourse: boursePort,
  idees: ideesPort,
  commandes,
  depenses,
  equipe,
  projets,
  rates,
  nuit: nuitPort,
  savoir: internetDuSavoir,
  savoirNotes,
});
discussion.onChange((change) => {
  const contents = overlay?.browserWindow.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IpcChannel.discussionChanged, change);
});

// 5.0.63 — téléphone : une session de chat à part (un tour sur le téléphone n'annule pas celui de
// la fenêtre), mêmes outils, même historique, mêmes confirmations (affichées sur le téléphone).
/** Une session de chat « côté téléphone » : mêmes outils, même historique, mêmes confirmations. */
function newPhoneSession(): ChatSession {
  return new ChatSession({
    registry,
    get tools() {
      return tools;
    },
    store,
    auditLog,
    voice,
    powerPending: () => power.pending() !== null,
    getSettings: () => settings,
    personalization,
    knowledge,
    localLearning,
    getChatMissionHub: () => chatMissionHub,
    yeux,
    vx: liaisonVx,
    images,
    openImagePath: (path) => shell.openPath(path),
    noteUserTurn: (turn) => {
      currentTurn.value = turn;
    },
    healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
    hasModel: (model) => installedModels.has(settings.baseUrl, model),
    heavyFetch: teteFetch,
    ramBytes: headContext.ramBytes,
    heavyWaiting: () => tourTete.attente() ?? strata.notice(),
    heavyTurn: (signal) => tourTete.prendre(signal),
    game: gamePort,
    isModelLoaded: (model) => loadedModels.isLoaded(ollamaSplit.urlFor('tete') ?? settings.baseUrl, model),
    ollamaUrlFor: (role) => ollamaSplit.urlFor(role),
    exemplesStyle: (demande, equipe, outils) => (exemplesOn(settings.orchestra) ? exemplesStyle(demande, equipe, outils) : ''),
    familyChanges,
    atelier: atelierDiscussion,
    pensebete,
    discussion,
    memory: discussionMemory,
    recaps,
    selfMemory,
    recipes,
    initiative: initiativePort,
    bourse: boursePort,
    idees: ideesPort,
    commandes,
    depenses,
    equipe,
    projets,
    rates,
    nuit: nuitPort,
    savoir: internetDuSavoir,
    savoirNotes,
  });
}
const phoneSession = newPhoneSession();
const questionnaire = QuestionnaireStore.inUserData(() => app.getPath('userData'));
const phoneStore = PhoneStore.inUserData(() => app.getPath('userData'));
// Notifications des rappels sur les téléphones reliés (Web Push de la page installée sur l'écran
// d'accueil). État dans `userData/phone-push.json` : la clé privée du PC n'en sort jamais.
const phonePush = new PhonePush({
  store: PhonePushStore.inUserData(() => app.getPath('userData')),
  deviceIds: () => phoneStore.devices().map((device) => device.id),
  // Accès depuis le téléphone coupé : rien n'est envoyé.
  enabled: () => phoneStore.enabled,
  log: (line) => console.info(line),
});
// Ce que Jarvis fabrique pendant un tour du téléphone lui est envoyé (image, pièce 3D, capture),
// seulement depuis cette liste fermée de dossiers ; le chemin sur le PC ne part jamais.
const phoneFiles = new PhoneFileShare({
  roots: () => [images.settings().outputRoot, ATELIER_RACINE, DOSSIER_PIECES_CAO, screenshotFolder()],
  log: (line) => console.info(line),
});
const phone = new PhoneService({
  nuee: () => settings.aspect === 'nuee',
  yeux: () => yeux.actif(),
  files: phoneFiles,
  // Atelier 3D : images et STL d'une pièce, par liens à usage unique.
  fichierAtelier: (dossier: string, fichier: string) => lireFichierAtelier(dossier, fichier),
  store: phoneStore,
  push: phonePush,
  onDeviceRemoved: async (id) => {
    phoneFiles.forgetDevice(id);
    await phonePush.forgetDevice(id);
  },
  deviceNotifications: (id) => phonePush.hasDevice(id),
  chat: {
    send: async (sender, input) => {
      chatActivity.begin();
      try {
        await phoneSession.send(sender as unknown as Electron.WebContents, input);
      } finally {
        chatActivity.end();
      }
    },
    respondConfirmation: (requestId, approved) => phoneSession.respondConfirmation(requestId, approved),
    cancel: () => phoneSession.cancel(),
  },
  // Raccourci de l'iPhone (« Dis Siri, Jarvis ») : une session de chat par clé de raccourci. Un tour
  // demandé par Siri n'annule ni celui de la page du téléphone, ni celui de la fenêtre. Une carte
  // de confirmation y est refusée d'office (`phone/siri.ts`).
  siri: {
    conversations: store,
    sharedDiscussion: () => discussion.on(),
    chatFor: () => {
      const siriSession = newPhoneSession();
      return {
        send: async (sender, input) => {
          chatActivity.begin();
          try {
            await siriSession.send(sender as unknown as Electron.WebContents, input);
          } finally {
            chatActivity.end();
          }
        },
        respondConfirmation: (requestId, approved) => siriSession.respondConfirmation(requestId, approved),
        cancel: () => siriSession.cancel(),
      };
    },
  },
  validateTeam: (input) => appendTeamValidation(settings, teamValidationPayload(input)),
  conversation: (id) => store.get(id),
  discussion: {
    state: async () => (discussion.on() ? { id: await discussion.peek(), changedAt: discussion.changedAt } : null),
    startNew: () => discussion.startNew({ kind: 'telephone' }),
  },
  icon: () => readFile(join(__dirname, '../../resources/icon.png')),
  version: () => app.getVersion(),
  phoneVoice: async () =>
    phoneVoiceMode(settings.voice.ttsProvider, await piper.isReady(settings.voice.ttsVoice || undefined)),
  synthesizeSpeech: async (text: string) =>
    piper.synthesizeWav({ text, voiceId: settings.voice.ttsVoice || undefined }),
  // Listes, rappels et notes sur le téléphone : les mêmes actions que la fenêtre du PC.
  pensebete: {
    snapshot: () => pensebete.snapshot(),
    act: async (action) => {
      const result = await pensebete.act(action);
      return { ok: result.ok, text: result.text };
    },
    readNote: (name) => pensebete.readNote(name),
  },
  // Ce que Jarvis a retenu tout seul : la même liste et les mêmes gestes que la fenêtre du PC.
  memory: {
    view: () => selfMemory.view(),
    act: (action) => selfMemory.act(action),
    latest: () => selfMemory.latest(),
  },
  // Carte 09e — la boîte à idées : trier depuis le téléphone.
  ideas: { fresh: () => ideesService.aTrier(), decide: (id, choix) => ideesService.decider(id, choix) },
  // Maison ou dehors, et la réponse à la question d'une notification.
  initiative: {
    on: () => initiative.on(),
    view: () => initiative.view(),
    setMode: (away, device) => initiative.setMode(away, device),
    pending: (token) => initiative.pending(token),
    answered: (token, yes) => initiative.answered(token, yes),
    take: () => initiative.take(),
    claim: () => initiative.claim(),
  },
  // Onglet « Réglages » du téléphone : la liste blanche du cœur (`phoneSettings.ts`), jamais une clé.
  settings: {
    view: () => phoneSettingsView(settingsForWindow()),
    change: (path, value) =>
      queueSettingsSave(async () => {
        // Calculé sur les réglages tels que la fenêtre les voit (clés remplacées par le marqueur) : le
        // changement est celui qu'elle enverrait, et il suit le même chemin d'enregistrement.
        const result = applyPhoneSettingChange(settingsForWindow(), path, value);
        if (!result.ok) return result;
        if (result.changed) {
          await saveSettingsPatch(result.patch);
          tellSettingsChanged();
        }
        return { ok: true };
      }),
  },
  log: (line) => console.info(line),
  broadcast: (status) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.phoneEvent, status);
  },
});

// 21 décembre 2026 : Whisper des enceintes dans le processus principal (moteur ONNX natif, livré
// avec l'installateur) : environ 2 s par phrase au lieu de 4,7 s dans la fenêtre. Chargé à la
// demande (ou au réveil des enceintes) ; s'il manque, la fenêtre transcrit comme avant.
const nodeRequire = createRequire(import.meta.url);
const nativeWhisper = createNativeWhisper({
  modelRoot: join(currentVoiceAssetsRoot(), 'whisper'),
  loadTransformers: async () => nodeRequire('@huggingface/transformers') as TransformersLike,
  threads: Math.min(4, Math.max(1, Math.floor(availableParallelism() / 2))),
  log: (line) => console.info(line),
});

/** Un tour, une mission, un entraînement ou un travail de Développeur est en cours. */
function travailEnCours(): boolean {
  return (
    chatActivity.busy ||
    (chatMissionHub?.missionBusy() ?? false) ||
    localLearning.status().running ||
    (developerIpc?.current()?.workInProgress() ?? false)
  );
}
/** La même chose, ou l'examen d'un modèle : rien d'autre ne prend la carte graphique. */
function gpuInUse(): boolean {
  return travailEnCours() || examenModeles.passe;
}

/** Un candidat trop gros pour ce PC rate son examen et le dit ; la vraie tête garde son grand contexte (`headContext`). */
const examenFetch = fetchAvecTour(patientFetch, tourTete, () => settings.vx?.enabled === true);
/** L'examen d'un modèle installé (carte 14) : à la main, dans les réglages. Il ne change rien et ne télécharge rien. */
const examenModeles = new ExamenModeles({
  file: () => join(app.getPath('userData'), 'modeles', 'examens.json'),
  installe: (modele) => installedModels.has(settings.baseUrl, modele),
  preparer: async (modele) => {
    // Un seul grand modèle chargé à la fois, où qu'il soit.
    if (!STRATA_SERT(modele) && !(await strata.release())) throw new Error('Strata garde la carte graphique : réessaie dans un instant.');
  },
  // Le candidat passe l'examen comme s'il était la tête : même contexte, même transport.
  fournisseur: (modele) => registry.createOrFallback({ ...orchestraProviderConfig(avecTete(settings, modele), modele, 'carte', false, headContext.ramBytes()), fetch: examenFetch }).provider,
  banc: async (modele, signal, avance) => {
    let fait = 0;
    // La même taille que pour parler : sinon Ollama recharge le modèle au milieu de l'examen.
    const numCtx = modelNumCtx(modele, 'carte', headContext.ramBytes(), modele);
    const ollama = createOllamaApi(settings.baseUrl.trim() || ollamaDescriptor.defaultBaseUrl!, examenFetch);
    const { tasks } = await runCodeBenchmark({
      provider: createCodeAIProvider(registry, { model: modele, baseUrl: ollama.baseUrl, options: { numCtx, keepAlive: '10m', ...modelManual(modele, 'code', numCtx) }, fetch: examenFetch }),
      expertsInRam: false,
      ollama,
      run: runProcess,
      workDir: join(app.getPath('userData'), 'modeles', 'banc'),
      tsc: (await developerIpc?.current()?.tscLocation().catch(() => null)) ?? null,
      signal,
      onTask: (_tache, etat) => {
        if (etat !== 'running') avance((fait += 1), BENCH_TASKS.length);
      },
    });
    return tasks;
  },
  revient: (role, { modele, retour }) => modeleDe(role, settings) !== modele && modeleDe(role, { ...settings, ...appliquerChangements(settings, retour).patch }) === modele,
  // Un modèle dont Jarvis se sert reste chargé : une discussion qui a coupé l'examen l'attend peut-être.
  garder: (modele) => !gameWatch.holds() && [...ROLES_MODELE.map((role) => modeleDe(role, settings)), ...Object.values(settings.orchestra?.teams ?? {}).map((une) => une?.model)].includes(modele),
  decharger: (modele) => createOllamaApi(settings.baseUrl.trim() || ollamaDescriptor.defaultBaseUrl!, examenFetch).unload(modele),
  occupe: () => (gameWatch.holds() ? 'Un jeu est ouvert.' : travailEnCours() || images.working || recaps.working || selfMemory.working || topo.working || triDuSoir.working || triDesRates.working || nuit.working ? 'Je suis occupé avec toi ou avec un travail.' : settings.provider !== 'ollama' ? 'L’examen ne concerne que les modèles de ce PC (Ollama).' : null),
  log: (line) => console.info(line),
});

/**
 * Modèles libérés après usage : dix minutes sans tour de discussion ni réveil d'enceinte, et les
 * modèles de la discussion encore chargés rendent la carte graphique (ils se rechargent à la demande).
 */
const modelIdle = new ModelIdleRelease({
  alsoRelease: async () => void (await strata.release()),
  getSettings: () => settings,
  // Un essai qui se sert des serveurs de la Live n'y décharge rien.
  extraBaseUrls: () => (ollamaSplit.borrowed() ? [] : Object.values(ollamaSplit.servers() ?? {})),
  // Un essai ne décharge rien : la Live se sert peut-être du même modèle. Ollama le libère seul au repos.
  ...(essai ? { spare: () => true } : {}),
  busy: gpuInUse,
  log: (line) => console.log(`[jarvis] ${line}`),
});
chatActivity.onActivity = () => {
  modelIdle.noteUse();
  if (chatActivity.busy) {
    topo.cancel();
    nuit.cancel();
  }
  if (gameWaitsForTurn && !chatActivity.busy) void freeForGame();
  for (const work of [recaps, selfMemory, triDuSoir, triDesRates]) {
    if (chatActivity.busy) work.cancel();
    else work.resume();
  }
  // Un tour vient de finir : le soir, les idées neuves attendent leur tri.
  if (!chatActivity.busy) {
    triDuSoir.turnEnded();
    triDesRates.turnEnded();
  }
};

async function warmSpeakerSide(): Promise<void> {
  // Un réveil d'enceinte (ou le démarrage) charge le modèle : c'est un usage, le repos repart de là.
  modelIdle.noteUse();
  // Une phrase arrive : elle ne doit pas attendre la fin d'un résumé.
  for (const work of [recaps, selfMemory, triDuSoir, triDesRates]) {
    work.cancel();
    work.resume(20_000);
  }
  const base =
    ollamaSplit.urlFor(modelServerRole(null, settings.orchestra)) ??
    (settings.provider === 'ollama' && settings.baseUrl.trim()
      ? settings.baseUrl.trim()
      : (ollamaDescriptor.defaultBaseUrl ?? 'http://127.0.0.1:11434'));
  if ((speakerStaysAwake(settings) || speakerWarmupEnabled(settings)) && !gameWatch.holds()) {
    // La liste d'Ollama dit ce que chaque modèle peut lire : à savoir avant de le charger.
    await installedModels.has(base, settings.model);
    // Mêmes options que le chat, sinon Ollama recharge le modèle (contexte 4 096 par défaut).
    await warmOllamaModels(settings, base, strata.fetch, (model) => ollamaLoadOptions(settings, model, headContext.ramBytes()));
  }
  if (speakerWarmupEnabled(settings) || speakerUsesPiper(settings)) {
    await piper.warm(settings.voice.ttsVoice || undefined);
  }
  if (speakerNativeWhisperOn(settings)) {
    await nativeWhisper.warm().catch((error: unknown) => {
      console.info(`[enceinte] Whisper natif non chargé : ${error instanceof Error ? error.message : String(error)}`);
    });
  }
}

// 5.0.64 — enceintes : une session de chat **par enceinte** (une phrase au salon n'annule ni la
// fenêtre, ni le téléphone, ni la cuisine), mêmes outils, même historique. Une carte de
// confirmation y est refusée d'office (`server.ts`) : l'enceinte n'a pas d'écran.
const speakerStore = SpeakerStore.inUserData(() => app.getPath('userData'));
/** Une phrase en texte, sur ce PC : Whisper natif s'il est là, sinon celui de la fenêtre (enceintes, son d'une vidéo). */
const transcribeSpeech = transcribeNativeFirst({
  native: () => (speakerNativeWhisperOn(settings) ? nativeWhisper : null),
  fallback: (pcm) => transcribeViaRenderer({ webContents: overlay?.browserWindow.webContents ?? null, pcm }),
  log: (line) => console.info(line),
});
const speakers = new SpeakerService({
  store: speakerStore,
  keptAddresses: () => keptLanAddresses(),
  openAnnounce: async () => {
    try {
      const ifaces = await lanInterfaces();
      return openAnnounce(
        ifaces,
        { pcId: speakerStore.pcId, port: SPEAKER_PORT, hostname: localHostName() },
        (address) => {
          const socket = createMulticastSocket(address);
          if (!socket) throw new Error('annonce impossible');
          return socket;
        },
      );
    } catch (error) {
      console.info(`[enceinte] pas d'annonce mDNS : ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  },
  chatFor: () => {
    const speakerSession = new ChatSession({
      registry,
      get tools() {
        return tools;
      },
      store,
      auditLog,
      voice,
      powerPending: () => power.pending() !== null,
      getSettings: () => settings,
      personalization,
      knowledge,
      localLearning,
      getChatMissionHub: () => chatMissionHub,
      images,
      noteUserTurn: (turn) => {
        currentTurn.value = turn;
      },
      vx: liaisonVx,
      healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
      hasModel: (model) => installedModels.has(settings.baseUrl, model),
      heavyFetch: teteFetch,
      ramBytes: headContext.ramBytes,
      heavyWaiting: () => tourTete.attente() ?? strata.notice(),
      heavyTurn: (signal) => tourTete.prendre(signal),
      game: gamePort,
      isModelLoaded: (model) => loadedModels.isLoaded(ollamaSplit.urlFor('tete') ?? settings.baseUrl, model),
      ollamaUrlFor: (role) => ollamaSplit.urlFor(role),
  exemplesStyle: (demande, equipe, outils) => (exemplesOn(settings.orchestra) ? exemplesStyle(demande, equipe, outils) : ''),
      familyChanges,
      atelier: atelierDiscussion,
      pensebete,
      discussion,
      memory: discussionMemory,
      recaps,
      selfMemory,
      recipes,
      initiative: initiativePort,
      bourse: boursePort,
      idees: ideesPort,
      commandes,
      depenses,
      equipe,
      projets,
      rates,
      nuit: nuitPort,
      savoir: internetDuSavoir,
      savoirNotes,
    });
    return {
      send: async (sender, input) => {
        chatActivity.begin();
        try {
          await speakerSession.send(sender as unknown as Electron.WebContents, input);
        } finally {
          chatActivity.end();
        }
      },
      respondConfirmation: (requestId, approved) => speakerSession.respondConfirmation(requestId, approved),
      cancel: () => speakerSession.cancel(),
    };
  },
  transcribe: transcribeSpeech,
  nativeWhisper: () => speakerNativeWhisperOn(settings),
  synthesizer: createSpeakerSynthesizer({
    getSettings: () => settings,
    voice,
    piper,
    log: (line) => console.info(line),
  }),
  voiceSettings: () => settings.voice,
  version: () => app.getVersion(),
  chrono: speakerChrono,
  rulesOnlyAddressee: () => speakerRulesOnly(settings),
  warmupEnabled: () => speakerWarmupEnabled(settings),
  quickStart: () => speakerQuickStartOn(settings),
  warm: () => {
    void warmSpeakerSide();
  },
  conversations: store,
  log: (line) => console.info(line),
  broadcast: (status) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.speakerEvent, status);
  },
  onShowOnPc: (conversationId) => {
    const win = overlay;
    if (!win || win.browserWindow.isDestroyed()) return;
    win.showInactive();
    const contents = win.browserWindow.webContents;
    if (!contents.isDestroyed()) {
      contents.send(IpcChannel.speakerShowConversation, { conversationId });
    }
  },
  // « stop » dit à une enceinte ne passe pas par la discussion : un rappel qui sonne se tait quand même.
  onStop: () => {
    void pensebete
      .isRinging()
      .then((ringing) => (ringing ? pensebete.act({ type: 'reminder-ack' }) : null))
      .catch(() => undefined);
  },
});
// Un rappel sonne aussi sur les enceintes (son et phrase, texte sur l'écran de celles qui en ont un).
// Dehors (« je sors »), rien sur les enceintes.
pensebete.addChannel(
  homeOnly(
    speakerAnnounceChannel({
      announce: (info) => speakers.server.announce(info),
      quiet: () => speakers.server.quietAnnouncements(),
      show: (target, info) => speakers.server.showOnSpeaker(target, info),
    }),
    () => initiative.away(),
  ),
);
// Et arrive sur les téléphones reliés qui ont activé les notifications (une par rappel). Dehors, par ntfy si aucun ne l'a reçu.
pensebete.addChannel(
  phoneAnnounceChannel({
    notify: phoneReminder({
      push: (notification) => phonePush.notifyAll(notification),
      ntfy: (text) => notifyByNtfy({ title: 'Jarvis', text }),
      away: () => initiative.away(),
    }),
  }),
);

/** `null` : pas d'adresse ntfy réglée. */
async function notifyByNtfy(message: NtfyMessage): Promise<boolean | null> {
  const address = settings.initiative?.ntfyAddress?.trim();
  if (!address) return null;
  const sent = await sendNtfy(address, message);
  if (!sent.ok) console.info(`[initiative] ntfy : ${sent.error}`);
  return sent.ok;
}

/** La fenêtre écoute (micro ouvert) ou parle. */
let windowVoiceBusy = false;
/** Un rappel vient de sonner : une nouvelle ne lui coupe pas la parole. */
let lastRingAt = 0;
pensebete.addChannel({ id: 'initiative', announce: () => void (lastRingAt = Date.now()) });

/**
 * Lot 6 — ce que Jarvis dit sans qu'on le lui demande : une seule porte, avec le chef d'orchestre
 * seulement. Trace dans `userData/initiative/etat.json`.
 */
const initiative: InitiativeService = new InitiativeService({
  file: () => join(app.getPath('userData'), 'initiative', 'etat.json'),
  settings: () => settings,
  saveSettings: async (patch) => {
    await queueSettingsSave(() => saveSettingsPatch(patch));
    tellSettingsChanged();
  },
  facts: async () => {
    // L'idée de la nuit : dans le topo s'il est allumé, sinon ici.
    const also = (await Promise.all([rates.matin(), settings.initiative?.topo === true ? '' : nuit.motDuMatin()].map((one) => Promise.resolve(one).catch(() => '')))).filter(Boolean).join(' ');
    return { ...(await pensebete.ahead()), waiting: waitingForHim(developerIpc?.current()?.state()), ...(also ? { also } : {}) };
  },
  busy: () => windowVoiceBusy || Date.now() - lastRingAt < NEWS_AFTER_TALK_MS || chatActivity.wantsPriority(NEWS_AFTER_TALK_MS),
  nextPrint: () => nextPrintWaits(printerClient(settings.printer)),
  phoneMayPrint: () => phoneStore.enabled && phoneMayStartPrint(settings.printer),
  phoneOrigin: async () => {
    const { running, tailscale, url } = await phone.status();
    return running && tailscale.online && tailscale.served ? url : null;
  },
  window: (line) => {
    const contents = overlay?.browserWindow.webContents;
    if (!contents || contents.isDestroyed()) return;
    const payload: PenseBeteAnnouncePayload = { id: line.id, kind: 'rappel', title: line.title, text: line.text, ...(line.aloud ? { aloud: line.aloud } : {}), missed: false, repeat: 0, news: line.mute ? 'muette' : 'dite', ...(line.asks ? { asks: true as const } : {}) };
    contents.send(IpcChannel.pensebeteAnnounce, payload);
    if (!line.mute && app.isReady() && Notification.isSupported()) new Notification({ title: line.title, body: (line.aloud ?? line.text).slice(0, 240), silent: true }).show();
  },
  windowSeen: () => overlay?.browserWindow.isVisible() === true && !overlay.browserWindow.isMinimized(),
  speaker: async (text) => sayInHisRoom(createSpeakersPort(speakerStore, () => speakers.server), (id) => speakers.heardAt(id), text, Date.now()),
  push: async (notification) => (await phonePush.notifyAll(notification)) > 0,
  ntfy: notifyByNtfy,
  phoneReachable: async () => Boolean(settings.initiative?.ntfyAddress?.trim()) || (await phonePush.reachesSomeone()),
  changed: () => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.initiativeChanged);
  },
  log: (line) => console.info(line),
});

/** Carte 09g — les valeurs suivies : la liste dans `userData/bourse/suivi.json`, les annonces par `initiative`. */
const bourse: BourseService = new BourseService({
  file: () => join(app.getPath('userData'), 'bourse', 'suivi.json'),
  settings: () => settings,
  on: () => activeOrchestra(settings) !== null,
  tells: () => initiative.on(),
  news: (news) => initiative.told(news),
  articles: async (query, signal) => {
    const found = await searchWithFallback(searchRegistry, [...KEYLESS_NEWS_ORDER], { provider: 'google-news' }, { query, limit: 12, freshness: 'week', signal });
    return found.results.map((one) => ({ title: one.title, url: one.url, source: one.publisher ?? one.source, publishedAt: one.publishedAt }));
  },
  log: (line) => console.info(line),
});

/** Carte 11c — le topo de l'équipe par ntfy : écrit par la tête, confirmé par le testeur. Coupé par défaut. */
/** La tête (Qwen 4), pour un travail fait sans lui ; `null` : coupée, ou pas installée. */
async function laTete(): Promise<{ name: string; provider: LLMProvider } | null> {
  if (!activeOrchestra(settings) || !teteOn(settings.orchestra)) return null;
  const { model, place } = teteAssignment(settings.orchestra);
  const baseUrl = ollamaSplit.urlFor(modelServerRole(TETE_TEAM, settings.orchestra)) ?? settings.baseUrl;
  if (!(await installedModels.has(baseUrl, model))) return null;
  return { name: model, provider: registry.createOrFallback({ ...orchestraProviderConfig({ ...settings, baseUrl }, model, place, false, headContext.ramBytes()), fetch: teteFetch }).provider };
}

const topo: TopoService = new TopoService({
  file: () => join(app.getPath('userData'), 'initiative', 'topo.json'),
  settings: () => settings,
  read: () => readTeam(fetch, teamMemory),
  // Le topo a une heure : le travail de la nuit lui rend Qwen 4.
  model: () => (nuit.cancel(), laTete()),
  busy: () => gameWatch.holds() || gpuInUse() || images.working || recaps.working || selfMemory.working || triDuSoir.working || triDesRates.working,
  folder: new TopoFolder(),
  send: (title, text) => initiative.teamBrief(title, text),
  plus: [(state) => chefAtelier.pourLeTopo(state), () => nuit.pourLeTopo()],
  log: (line) => console.info(line),
});

/** Vingt minutes sans un tour, avant de prendre la carte graphique la nuit. */
const CALME_NUIT_MS = 20 * 60_000;
const nuitPrise = (): boolean =>
  gameWatch.holds() || gpuInUse() || chatActivity.wantsPriority(CALME_NUIT_MS) || images.working || recaps.working || selfMemory.working || topo.working || triDuSoir.working || triDesRates.working;
/** Carte 15c — une idée creusée la nuit. Un jeu, une discussion, une mission (la nôtre ou celle du testeur) passent avant. */
const nuit: NuitService = new NuitService({
  dir: () => join(app.getPath('userData'), 'idees'),
  idees: ideesService,
  internet: () => (settings.savoir?.enabled === true ? internetDuSavoir : null),
  modele: laTete,
  pris: nuitPrise,
  libre: async () => {
    // Une autre fenêtre se sert peut-être de la carte graphique ; on ne sait pas : on laisse la place.
    return !nuitPrise() && (await cartesAuRepos()) === true;
  },
  log: (line) => console.info(line),
});

/** Carte 11d — le chef d'atelier : ce qui bloque l'équipe, dans le topo et une fois entre deux. Coupé avec le topo. */
const chefAtelier: ChefAtelier = new ChefAtelier({
  file: () => join(app.getPath('userData'), 'initiative', 'atelier.json'),
  settings: () => settings,
  read: () => readTeam(fetch, teamMemory),
  envois: () => readPushes(fetch),
  arret: (commit) => readStop(commit, fetch),
  mots: () => equipe.pourLAtelier(),
  carteLibre: async () => (gameWatch.holds() || gpuInUse() ? false : cartesAuRepos()),
  send: (title, text) => initiative.teamBrief(title, text),
  relancer: lancerAgent,
  log: (line) => console.info(line),
});

/** Impressions finies, ratées, en pause : coupé tant que `printer.announce` n'est pas coché. */
const printWatch = new PrintWatch({
  enabled: () => settings.printer?.announce === true && printerClient(settings.printer) !== null,
  read: async () => {
    const printer = printerClient(settings.printer);
    if (!printer) throw new Error('imprimante non réglée');
    return printer.report();
  },
  // Avec le chef d'orchestre, l'initiative choisit quand et où le dire.
  announce: (announcement) => {
    if (!initiative.on()) pensebete.announce([announcement]);
  },
});
printWatch.onEvent((event) => void initiative.print(event).catch((error: unknown) => console.error('[initiative]', error)));

backupService = new BackupService({
  userData: () => app.getPath('userData'),
  getSettings: () => settings,
  version: () => app.getVersion(),
  isIdle: () =>
    !chatActivity.busy &&
    !(chatMissionHub?.missionBusy() ?? false) &&
    !localLearning.status().running &&
    !(developerIpc?.current()?.workInProgress() ?? false),
  relaunch: () => {
    app.relaunch();
    app.exit(0);
  },
});

const privacy = new PrivacyService({
  rates: {
    lines: async () => {
      const { taches, seuls } = await rates.vue();
      return [...taches.flatMap((one) => one.rates), ...seuls].map((one) => ({ id: one.id, text: `${one.demande} → ${one.reponse}${one.dit ? ` (tu as dit : « ${one.dit} »)` : ''}` }));
    },
    clear: async () => void (await rates.effacer()),
  },
  savoir: {
    monde: {
      lines: async () => (await savoirStore.fiche().then(elementsDeLaFiche)).map((one) => ({ id: one.id, text: one.contexte })),
      clear: () => savoirStore.wipe('mon-monde'),
    },
    carnet: {
      lines: async () => (await savoirStore.carnet()).entrees.map((one) => ({ id: one.id, text: `${one.titre} → ${one.reponse}` })),
      clear: () => savoirStore.wipe('carnet'),
    },
  },
  userData: () => app.getPath('userData'),
  getSettings: () => settings,
  personalization,
  knowledge: {
    listChunks: () => knowledge.listChunks(),
    replaceChunks: (chunks) => knowledge.replaceChunks(chunks as never),
    clearMemoryFiles: () => knowledge.clearMemoryFiles(),
  },
  conversations: {
    list: async () => (await store.list()).map((item) => ({ id: item.id, title: item.title })),
    read: async (id) => JSON.stringify((await store.get(id)) ?? {}),
    remove: async (id) => {
      await store.remove(id);
      if (discussion.on()) await discussion.forget(id);
      await knowledge.forgetConversation(id);
    },
    clear: async () => {
      await store.clear();
      if (discussion.on()) await discussion.forget();
      await knowledge.forgetConversation();
    },
  },
  recipes,
  questionnaire: {
    read: async () => {
      await questionnaire.load();
      return questionnaire.snapshot();
    },
    wipe: async () => {
      await questionnaire.wipe();
    },
  },
  wake: {
    count: async () => (await wakeLearning.status()).clips,
    clear: async () => {
      await wakeLearning.clearSamples();
    },
  },
});

const healthScreen = new HealthScreenWatch();
healthMonitor = new HealthMonitor({
  getSettings: () => settings,
  userData: () => app.getPath('userData'),
  ollamaBaseUrl: () => settings.baseUrl || ollamaDescriptor.defaultBaseUrl || 'http://127.0.0.1:11434',
  piperReady: async () => (await piper.isReady(settings.voice.ttsVoice || undefined)) === true,
  spotify: async () => {
    const status = await spotify.status();
    const speakerName = (settings.spotifyDeviceName ?? '').trim();
    if (!status.connected || !speakerName) return { tokenOk: status.connected, speakerVisible: speakerName ? false : null };
    const devices = await spotify.listDevices().catch(() => []);
    const wanted = speakerName.toLowerCase();
    const visible = devices.some((device) => device.name.toLowerCase() === wanted || device.name.toLowerCase().includes(wanted));
    return { tokenOk: true, speakerVisible: visible };
  },
  google: () =>
    readGoogleHealth({
      loaded: google.account.healthView(),
      readToken: () => new GoogleTokenStore(() => join(app.getPath('userData'), GOOGLE_TOKEN_FILE), safeStorage).load(),
    }),
  phoneEnabled: () => phone.isEnabled(),
  phonePublished: async () => (await phone.status()).tailscale.served === true,
  speakersEnabled: () => speakers.isEnabled(),
  speakersHeard: async () => (await speakers.status()).speakers.some((speaker) => speaker.lastTurnAt !== null),
  robotReachable: async () => (await rover.connectionStatus()).reachable,
  backupState: async () => {
    const state = await backupService!.state();
    return { lastAt: state.lastSuccessAt, ok: state.ok };
  },
  vaultReady: async () => {
    await vault.load();
    return { encryptionAvailable: vault.encryptionAvailable(), unreadable: vault.isUnreadable() };
  },
  broadcast: (report) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.healthEvent, report);
    // Un contrôle qui passe au rouge s'affiche sur l'écran des enceintes, une fois par incident.
    for (const info of healthScreen.next(report)) speakers.server.showOnSpeaker(SPEAKER_SCREEN_ALL, info);
  },
});

if (!app.requestSingleInstanceLock()) {
  // Un essai lancé deux fois : le second n'a rien ouvert, il part tout de suite.
  if (muet) app.exit(0);
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    overlay?.show();
    openPlayProject(projectIdFromPlayArgs(argv));
  });
  void bootstrap().catch((error: unknown) => {
    console.error(error);
    // Sans fenêtre, personne ne verrait un essai à moitié démarré.
    if (muet) app.exit(1);
    overlay?.show();
  });
}

async function bootstrap(): Promise<void> {
  app.setName(essai ? ESSAI_NOM : 'Jarvis');
  modelIdle.start();
  if (essai && (process.env.JARVIS_ESSAI_REPRENDRE === '1' || !(await settingsFileExists()))) {
    const depart = await reglagesDeDepart();
    if (depart) await writeSettings(cadrer(depart));
  }
  settingsFileExisted = await settingsFileExists();
  const [loaded] = await Promise.all([
    settingsFileExisted ? readSettings() : Promise.resolve(parseSettings({})),
    app.whenReady(),
  ]);
  const migrated = await vault.migrate(loaded);
  settings = cadrer(migrated.memory);
  setSettingsDiskStripsSecrets(vault.encryptionAvailable());
  if (migrated.changed) await writeSettings(migrated.disk);
  // Réglage absent (cas habituel) : rien n'est lancé, rien n'est lu.
  void ollamaSplit.sync().catch(() => undefined);
  // Carte 04l : l'armoire gardait les passages de discussions supprimées avant qu'elle sache les oublier.
  void store.ids().then((ids) => (ids?.length ? knowledge.pruneConversations(ids) : undefined)).catch(() => undefined);
  strata.start();
  gameWatch.sync();
  await prises.charger().catch((error: unknown) => console.error('[jarvis] logiciels branchés non lus :', error));
  tools = buildTools();
  if (settings.machine?.profile === 'modest' && settings.spotifyClientId.trim()) {
    void spotify.status();
  }
  // Pas attendu : la fenêtre ne patiente pas pour lire les jetons Google.
  // Profil modeste et premier lancement : Google n’est chargé qu’à l’ouverture des réglages.
  startGoogleIfAllowed();
  // Coupé par défaut : sans « Accès depuis le téléphone », aucun port n'est ouvert.
  if (!essai) void phone.init().catch((error: unknown) => console.error(error));
  // Coupé par défaut aussi : sans « Enceintes », le port 53131 reste fermé.
  if (!essai) void speakers
    .init()
    .then(async () => {
      // Whisper des enceintes chargé à l'avance (comme la fenêtre le faisait), après le démarrage.
      if (!speakerNativeWhisperOn(settings) || !(await speakers.status()).running) return;
      setTimeout(() => {
        void nativeWhisper.warm().catch((error: unknown) => {
          console.info(`[enceinte] Whisper natif non chargé : ${error instanceof Error ? error.message : String(error)}`);
        });
      }, 10_000);
    })
    .catch((error: unknown) => console.error(error));
  void speakerChronoFile.readLast().then((samples) => speakerChrono.replace(samples));
  registerVoiceAssetsProtocol();
  voiceCaptureLog.append(
    `[démarrage] Jarvis ${app.getVersion()} · Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · ${process.platform} ${process.arch} · écoute ${settings.voice.enabled ? 'activée' : 'coupée'}`,
  );

  app.setAppUserModelId(essai ? ESSAI_APP_ID : 'com.thedexios.jarvis');
  if (essai?.sansFenetre) {
    await ouvrirEssaiSansFenetre(essai.racine);
    return;
  }
  if (process.platform === 'darwin') app.dock?.hide();

  // Micro seul, depuis l'interface ; chaque décision va dans le journal de capture.
  const devServer = isDev ? process.env.ELECTRON_RENDERER_URL : undefined;
  electronSession.defaultSession.setPermissionRequestHandler(
    (_webContents, permission, callback, details) => {
      const media = details as { mediaTypes?: string[]; requestingUrl?: string };
      const allowed = allowPermissionRequest(permission, media, devServer);
      if (permission === 'media' || !allowed) {
        voiceCaptureLog.append(
          `[autorisation] demande ${permission}${media.mediaTypes?.length ? ` (${media.mediaTypes.join(', ')})` : ''} de ${originForLog(media.requestingUrl)} → ${allowed ? 'accordée' : 'refusée'}`,
        );
      }
      callback(allowed);
    },
  );
  // Le gestionnaire unique (micro + port série) est posé dans createOverlayWindow.
  // En développement, garder la fenêtre visible quand le focus part (devtools, éditeur).
  overlay = createOverlayWindow(!settings.stayVisibleOnBlur && !isDev, () => quitting, {
    allowCheck: (permission, mediaType) => {
      const allowed = allowPermissionCheck(permission, mediaType);
      if (!allowed && permission === 'media') {
        voiceCaptureLog.append(`[autorisation] vérification media (${mediaType ?? '?'}) → refusée`);
      }
      return allowed;
    },
    isJarvisOrigin: (origin) => isAppDocumentUrl(origin, devServer),
  });
  if (settings.aspect === 'nuee') overlay.setAspect('nuee');
  overlay.browserWindow.webContents.on('did-finish-load', () => {
    if (speakerWhisperHeld(settings) && !speakerNativeWhisperOn(settings)) {
      overlay?.browserWindow.webContents.send(IpcChannel.speakerHoldWhisper);
    }
  });
  registerIpc();
  const window = overlay.browserWindow;
  listeningIndicator = new ListeningIndicatorWindow(
    () => overlay?.browserWindow ?? null,
    (indicator) => loadRenderer(indicator, 'indicator.html'),
  );
  listeningIndicator.attachToMain(window);
  await presentWindow(
    {
      once: (event, listener) => window.once(event, listener),
      show: () => overlay?.show(),
    },
    () => loadRenderer(window),
  );
  // Le bilan attend la première image (0.4.14) : il ne bloque pas l'ouverture.
  void healthMonitor?.run();
  // Rappels, minuteurs, réveils : l'horloge repart quelques secondes après la fenêtre (elle annonce
  // alors ce qui a été manqué pendant que le PC était éteint), et se recale à la sortie de veille.
  void pensebete.start(PENSEBETE_FIRST_TICK_MS).catch((error: unknown) => console.error('[quotidien]', error));
  void initiative.start(PENSEBETE_FIRST_TICK_MS);
  bourse.start();
  topo.start();
  chefAtelier.start();
  nuit.start();
  powerMonitor.on('resume', () => {
    void pensebete.resync();
    initiative.sync();
    bourse.resync();
  });
  powerMonitor.on('unlock-screen', () => {
    void pensebete.resync();
    initiative.sync();
  });
  printWatch.sync();
  if (!essai) backupService?.start();
  // 5.0.64 : un raccourci déjà pris au démarrage (ou mal écrit) laissait Jarvis sans
  // porte d'entrée ; comme à l'enregistrement, on retombe sur Control+Space.
  if (!registerHotkey(settings.hotkey) && settings.hotkey !== 'Control+Space') {
    console.warn(`[jarvis] raccourci « ${settings.hotkey} » refusé par le système : Control+Space`);
    registerHotkey('Control+Space');
  }
  createTray();

  // Poussé à l'interface dès qu'un état change (vérification, téléchargement,
  // progression…) : la fenêtre n'a jamais besoin de sonder l'état elle-même.
  updateManager.onStateChange((state) => {
    overlay?.browserWindow.webContents.send(IpcChannel.updateEvent, state);
  });
  if (!essai) updateManager.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) return;
    overlay?.show();
  });
}

/** Personne ne lui parle depuis une demi-heure : l'essai s'arrête et rend la carte graphique. */
const ESSAI_SILENCE_MS = 30 * 60_000;

/** Jarvis d'essai sans fenêtre : la même session que la fenêtre, jointe par un tube local. */
async function ouvrirEssaiSansFenetre(racine: string): Promise<void> {
  registerIpc();
  void pensebete.start(PENSEBETE_FIRST_TICK_MS).catch((error: unknown) => console.error('[quotidien]', error));
  const porte = new PorteEssai(racine, {
    chat: {
      send: async (sender, input) => {
        chatActivity.begin();
        try {
          await session.send(sender as Electron.WebContents, input);
        } finally {
          chatActivity.end();
        }
      },
      respondConfirmation: (requestId, approved) => session.respondConfirmation(requestId, approved),
      cancel: () => session.cancel(),
    },
    surOutil: surOutil!,
    avantTour: () => ollamaSplit.sync(),
    demonstration: () => settings.provider === 'mock' || session.status().usingFallback,
    nouvelleDiscussion: async () => {
      if (discussion.on()) await discussion.startNew();
    },
    etat: () => ({ version: app.getVersion(), statut: session.status(), serveurs: ollamaSplit.status(), strata: strata.status(), donnees: app.getPath('userData') }),
    quitter: () => app.quit(),
  });
  app.on('will-quit', () => porte.fermer());
  await porte.ouvrir();
  setInterval(() => {
    if (porte.silenceMs() > ESSAI_SILENCE_MS) app.quit();
  }, 60_000).unref();
}

async function loadRenderer(window: BrowserWindow, page = 'index.html'): Promise<void> {
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (isDev && devServer) {
    await window.loadURL(page === 'index.html' ? devServer : `${devServer.replace(/\/+$/, '')}/${page}`);
  } else {
    await window.loadFile(join(__dirname, `../renderer/${page}`));
  }
}

/**
 * Le raccourci global est la porte d'entrée de l'assistant : il doit toujours
 * rester enregistré, même si l'utilisateur en choisit un autre.
 */
function registerHotkey(accelerator: string): boolean {
  // Le raccourci est à la Live : un essai s'ouvre par son icône.
  if (essai) return true;
  globalShortcut.unregisterAll();
  try {
    return globalShortcut.register(accelerator, () => overlay?.toggle());
  } catch {
    return false;
  }
}

function createTray(): void {
  const icon = nativeImage.createFromPath(join(__dirname, '../../resources/tray.png'));
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip(essai ? ESSAI_NOM : 'Jarvis');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Ouvrir ${essai ? ESSAI_NOM : 'Jarvis'}`, click: () => overlay?.show() },
      { type: 'separator' },
      { label: 'Quitter', click: () => app.quit() },
    ]),
  );
  tray.on('click', () => overlay?.toggle());
}

function registerIpc(): void {
  localLearning.registerIpc(ipcMain);
  // Holo desk : indisponible dans un essai sans fenêtre, rien ne s'ouvre.
  if (holoFenetre) holoFenetre.brancher(ipcMain, () => overlay?.browserWindow.webContents ?? null);
  else {
    ipcMain.handle(IpcChannel.holoDisponible, () => ({ existe: false, actif: false }));
    ipcMain.handle(IpcChannel.holoOuvrir, () => ({ ok: false, raison: 'Le Holo desk n’existe pas ici.' }));
  }
  ipcMain.handle(IpcChannel.localLearningSnapshot, () => localLearning.snapshot());
  ipcMain.handle(IpcChannel.localLearningTrain, () => localLearning.trainNow().then(() => localLearning.status()));
  ipcMain.handle(IpcChannel.localLearningRollback, () => localLearning.rollback());
  ipcMain.handle(IpcChannel.localLearningSetStatus, (_event, id: unknown, status: unknown) => {
    if (typeof id !== 'string') return [];
    if (status !== 'candidate' && status !== 'validated' && status !== 'review' && status !== 'stale' && status !== 'rejected') return [];
    return localLearning.setRecordStatus(id, status);
  });
  ipcMain.handle(IpcChannel.localLearningCorrect, (_event, id: unknown, content: unknown) => {
    if (typeof id !== 'string' || typeof content !== 'string') return [];
    return localLearning.correctRecord(id, content);
  });
  ipcMain.handle(IpcChannel.localLearningRestore, (_event, id: unknown) =>
    typeof id === 'string' ? localLearning.restoreRecord(id) : [],
  );
  ipcMain.handle(IpcChannel.localLearningExportSkills, () => localLearning.exportSkillRows());
  ipcMain.handle(IpcChannel.localLearningRemove, (_event, id: unknown) =>
    typeof id === 'string' ? localLearning.removeRecord(id) : [],
  );
  localLearning.setBroadcast((status) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) {
      contents.send(IpcChannel.localLearningEvent, status);
    }
  });

  registerMachineIpc({
    getSettings: () => settings,
    setSettings: (next) => {
      settings = next;
    },
    fileExistedAtStart: () => settingsFileExisted,
    refreshTools: () => {
      tools = buildTools();
    },
    onApplied: (next) => {
      settingsFileExisted = true;
      if (next.machine?.profile === 'modest' && next.spotifyClientId.trim()) {
        void spotify.status();
      }
      if (next.machine?.profile !== 'modest') {
        googleStarted = false;
        startGoogleIfAllowed();
      }
    },
    status: () => ({ settings: settingsForWindow(), status: session.status() }),
  });

  ipcMain.handle(IpcChannel.chatSend, async (event, input: SendChatInput) => {
    if (input.source === 'voice') {
      voiceCaptureLog.append(`[commande] reçue par l'agent (${input.text.length} caractères)`);
    }
    // Jarvis Développeur (décision 5) : une tâche de code en cours cède la place pendant ce tour.
    chatActivity.begin();
    try {
      await session.send(event.sender, { ...input, place: { kind: 'fenetre' }, attachments: sanitizeAttachments(input.attachments) });
    } finally {
      chatActivity.end();
    }
  });
  // Module images : l'interface ne peut ouvrir que les fichiers du dossier des images de Jarvis.
  // Atelier 3D : la fenêtre ne lit que les fichiers des pièces de l'atelier.
  ipcMain.handle(IpcChannel.atelierFichier, async (_event, dossier: unknown, fichier: unknown) => {
    if (typeof dossier !== 'string' || typeof fichier !== 'string') return { ok: false, error: 'Fichier refusé.' };
    try {
      return { ok: true, data: await lireFichierAtelier(dossier, fichier) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
  ipcMain.handle(IpcChannel.atelierOuvrirDossier, async (_event, dossier: unknown) => {
    const chemin = typeof dossier === 'string' ? dossierAtelier(dossier) : null;
    if (!chemin) return { ok: false, error: 'Dossier refusé.' };
    const erreur = await shell.openPath(chemin);
    return erreur ? { ok: false, error: erreur } : { ok: true };
  });
  ipcMain.handle(IpcChannel.yeuxActif, () => yeux.actif());
  ipcMain.handle(IpcChannel.yeuxWebcams, () => webcam.noms());
  ipcMain.handle(IpcChannel.yeuxPhoto, (_event, photoId: unknown) => {
    const photo = typeof photoId === 'string' ? yeux.lire(photoId) : null;
    return photo ? { ok: true, type: photo.type, data: photo.octets } : { ok: false, error: 'Photo effacée : elle n’est gardée que 30 minutes, en mémoire.' };
  });
  ipcMain.handle(IpcChannel.imagesOpen, async (_event, path: unknown) => {
    if (typeof path !== 'string' || path.length > 600) return { ok: false, error: 'Chemin invalide.' };
    if (!images.isInsideOutputRoot(path) || !/\.(png|jpe?g|webp|txt)$/i.test(path)) {
      return { ok: false, error: 'Seuls les fichiers du dossier des images de Jarvis peuvent être ouverts ici.' };
    }
    const error = await shell.openPath(path);
    return error ? { ok: false, error } : { ok: true };
  });
  // Mode direct de Jarvis Imager : panneau « Imager direct » (la demande est validée ici, côté main).
  let directController: AbortController | null = null;
  ipcMain.handle(IpcChannel.imagesDirectCatalog, () => images.directCatalog());
  ipcMain.handle(IpcChannel.imagesDirectGenerate, async (event, raw: unknown): Promise<ImagerDirectResult> => {
    const parsed = normalizeDirectRequest(raw);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const improveRaw = (raw as { improve?: unknown } | null)?.improve;
    const improve = improveRaw === true ? true : improveRaw === false ? false : undefined;
    directController?.abort();
    const controller = new AbortController();
    directController = controller;
    const contents = event.sender;
    const push = (payload: ImagerDirectEvent): void => {
      if (!contents.isDestroyed()) contents.send(IpcChannel.imagesDirectEvent, payload);
    };
    let last = 0;
    chatActivity.begin();
    try {
      const result = await images.generateDirect(
        { ...parsed.request, ...(improve !== undefined ? { improve } : {}) },
        {
          onProgress: (message) => push({ type: 'progress', value: last, message }),
          onProgressValue: (value, eta) => {
            last = Math.max(last, value);
            push({ type: 'progress', value: last, message: `Forge : ${Math.round(last * 100)} %${eta > 0 ? `, encore ${Math.round(eta)} s environ` : ''}` });
          },
          signal: controller.signal,
        },
      );
      push({ type: 'done' });
      return {
        ok: true,
        folder: result.folder,
        files: result.files,
        width: result.width,
        height: result.height,
        durationMs: result.durationMs,
        warnings: result.warnings,
        finalPrompt: result.finalPrompt,
        finalNegative: result.finalNegative,
        improved: result.improved,
        forgeHeld: result.forgeHeld,
        brainReloaded: result.brainReloaded,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      push({ type: 'error', message });
      return { ok: false, error: message };
    } finally {
      if (directController === controller) directController = null;
      chatActivity.end();
    }
  });
  ipcMain.handle(IpcChannel.imagesDirectCancel, () => {
    directController?.abort();
  });
  ipcMain.handle(IpcChannel.imagesDirectPanel, (_event, open: unknown) => images.setDirectPanelOpen(open === true));
  ipcMain.handle(IpcChannel.chatCancel, () => session.cancel());
  ipcMain.handle(IpcChannel.confirmRespond, (_event, requestId: string, approved: boolean) =>
    session.respondConfirmation(requestId, approved),
  );
  ipcMain.handle(IpcChannel.orchestraValidateTeam, (_event, input: TeamValidationInput) =>
    appendTeamValidation(settings, teamValidationPayload(input)),
  );
  ipcMain.handle(IpcChannel.orchestraGpuSplitStatus, () => ollamaSplit.status());
  ipcMain.handle(IpcChannel.orchestraRouterScore, () => {
    const userData = app.getPath('userData');
    const appPath = app.getAppPath();
    const places = [
      join(userData, 'trieur-dernier-score.json'),
      userData,
      join(appPath, '..', '..', 'rapports'),
      join(appPath, '..', '..', '..', 'rapports'),
      join(process.cwd(), 'rapports'),
      join(process.cwd(), '..', '..', 'rapports'),
    ];
    const dataDir = settings.orchestra?.trieurDataDir?.trim();
    if (dataDir) places.push(dataDir);
    // 5.0.77 : le Jarvis installé ne vit pas dans le dépôt ; les rapports du banc sont dans la
    // copie de travail réglée dans Jarvis Développeur (sinon la ligne de score n'apparaissait jamais).
    const repoPath = settings.developer?.repoPath?.trim();
    if (repoPath) places.push(join(repoPath, 'rapports'));
    return readRouterScore(places);
  });

  ipcMain.handle(IpcChannel.settingsGet, () => ({ settings: settingsForWindow(), status: session.status() }));
  ipcMain.handle(IpcChannel.settingsSet, async (_event, patch: Partial<Settings>) => {
    // Les webcams du Holo desk se choisissent dans sa fenêtre : la page des réglages ne les efface pas.
    const { camFace, camGauche } = settings.holo ?? {};
    const holo = patch.holo ? { ...patch.holo, ...(camFace !== undefined ? { camFace } : {}), ...(camGauche !== undefined ? { camGauche } : {}) } : undefined;
    await queueSettingsSave(() => saveSettingsPatch(holo ? { ...patch, holo } : patch));
    // Décoché : la fenêtre se ferme, donc la caméra s'éteint.
    if (!holoActif(settings, true)) holoFenetre?.fermer();
    return { settings: settingsForWindow(), status: session.status() };
  });

  const persistSettings = async (next: Settings): Promise<{ settings: Settings; status: RuntimeStatus }> => {
    const hotkeyChanged = next.hotkey !== settings.hotkey;
    settings = cadrer(parseSettings(next, settings));
    await writeSettings(settings);
    overlay?.setHideOnBlur(!settings.stayVisibleOnBlur && !isDev);
    overlay?.setAspect(settings.aspect ?? 'avant');
    if (hotkeyChanged && !registerHotkey(settings.hotkey)) {
      registerHotkey('Control+Space');
      settings = parseSettings({ ...settings, hotkey: 'Control+Space' }, settings);
      await writeSettings(settings);
    }
    if (app.isPackaged && !essai) {
      app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin });
    }
    return { settings: settingsForWindow(), status: session.status() };
  };

  ipcMain.handle(IpcChannel.healthCurrent, () => healthMonitor?.latest() ?? null);
  ipcMain.handle(IpcChannel.healthRefresh, () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')));
  ipcMain.handle(IpcChannel.backupState, () => backupService?.state() ?? { lastAt: null, ok: true, file: '', error: '' });
  ipcMain.handle(IpcChannel.backupNow, () => backupService?.backupNow() ?? { ok: false, file: '', error: 'Sauvegarde indisponible.' });
  ipcMain.handle(IpcChannel.backupList, async () => {
    const items = (await backupService?.list()) ?? [];
    return items.map((item) => ({
      name: item.name,
      createdAt: item.manifest?.createdAt ?? '',
      note: item.manifest?.note ?? '',
      entries: item.manifest?.entries.map((entry) => entry.path) ?? [],
      restorable: manifestIsValid(item.manifest),
    }));
  });
  ipcMain.handle(IpcChannel.backupPick, async () => {
    const picked = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return picked.canceled ? null : (picked.filePaths[0] ?? null);
  });
  ipcMain.handle(IpcChannel.backupRestore, (_event, name: string) =>
    backupService?.restore(typeof name === 'string' ? name : '') ?? { ok: false, file: '', error: 'Sauvegarde indisponible.' },
  );
  ipcMain.handle(IpcChannel.memoryGet, () => selfMemory.view());
  ipcMain.handle(IpcChannel.memoryAct, async (_event, raw: unknown) => {
    const parsed = retainedActionSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, text: 'Action illisible.' };
    try {
      return await selfMemory.act(parsed.data);
    } catch (error) {
      return { ok: false, text: `Je n’ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}.` };
    }
  });
  ipcMain.handle(IpcChannel.recipesGet, () => recipes.view());
  ipcMain.handle(IpcChannel.recipesAct, async (_event, raw: unknown) => {
    const parsed = recipeActionSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, text: 'Action illisible.' };
    try {
      return await recipes.act(parsed.data);
    } catch (error) {
      return { ok: false, text: `Je n’ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}.` };
    }
  });
  ipcMain.handle(IpcChannel.knowSummary, () => privacy.summary());
  ipcMain.handle(IpcChannel.knowView, (_event, id: string) => {
    if (!isKnowCategoryId(id)) throw new Error('Catégorie inconnue.');
    return privacy.view(id);
  });
  ipcMain.handle(IpcChannel.knowExport, async () => {
    const picked = await dialog.showSaveDialog({
      defaultPath: 'jarvis-ce-que-je-sais.zip',
      filters: [{ name: 'Zip', extensions: ['zip'] }],
    });
    if (picked.canceled || !picked.filePath) return { ok: false, error: 'Export annulé.' };
    const bytes = await privacy.exportAll();
    await writeFile(picked.filePath, bytes);
    return { ok: true };
  });
  const souvenirs = new SouvenirImport({
    pick: async () => {
      const picked = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Souvenirs', extensions: ['md', 'markdown', 'txt'] }] });
      return picked.canceled ? null : (picked.filePaths[0] ?? null);
    },
    knowledge,
    names: async () => {
      const { user } = await personalization.get();
      return Object.entries(user).flatMap(([key, value]) => (/^(?:pr[ée]nom|nom|name|firstname)$/iu.test(key.trim()) ? [value.trim()] : []));
    },
    used: () => settings.localLearning?.enabled !== false,
  });
  ipcMain.handle(IpcChannel.savoirGet, async () => ({ fiche: await savoirStore.fiche(), carnet: (await savoirStore.carnet()).entrees }));
  ipcMain.handle(IpcChannel.savoirFiche, (_event, fiche: unknown) => savoirStore.setFiche(fiche));
  ipcMain.handle(IpcChannel.savoirAct, async (_event, data: unknown) => {
    const action = readCarnetAction(data);
    if (!action) return (await savoirStore.carnet()).entrees;
    const entrees = await savoirStore.act(action);
    const fausse = action.kind === 'retour' && action.retour === 'faux' ? entrees.find((one) => one.id === action.id) : undefined;
    if (fausse) await rates.duCarnet(fausse);
    return entrees;
  });
  ipcMain.handle(IpcChannel.modelesExamen, () => examenModeles.etat());
  ipcMain.handle(IpcChannel.modelesExaminer, (_event, modele: unknown) => (typeof modele === 'string' && modele.length <= 200 ? examenModeles.lancer(modele) : examenModeles.etat()));
  // Un modèle change toujours à partir des réglages enregistrés, et l'état d'avant est gardé pour y revenir d'un clic.
  const changerModele = async (role: RoleModele, quoi: () => ChangementReglage[] | null | Promise<ChangementReglage[] | null>): Promise<{ settings: Settings; status: RuntimeStatus }> => {
    await queueSettingsSave(async () => {
      const changements = await quoi();
      if (!changements) return;
      const ancien = modeleDe(role, settings);
      const { patch, retour } = appliquerChangements(settings, changements);
      await saveSettingsPatch(patch);
      if (modeleDe(role, settings) !== ancien) await examenModeles.remplace(role, { modele: ancien, retour });
    });
    return { settings: settingsForWindow(), status: session.status() };
  };
  const estRole = (role: unknown): role is RoleModele => ROLES_MODELE.includes(role as RoleModele);
  ipcMain.handle(IpcChannel.modelesChoisir, (_event, role: unknown, modele: unknown) =>
    changerModele(role as RoleModele, () => (estRole(role) && typeof modele === 'string' && modele.length <= 200 ? choisirModele(settings, role, modele) : null)),
  );
  ipcMain.handle(IpcChannel.modelesRevenir, (_event, role: unknown) => changerModele(role as RoleModele, () => (estRole(role) ? examenModeles.retour(role) : null)));
  ipcMain.handle(IpcChannel.modelesArreter, () => {
    examenModeles.arreter();
    return examenModeles.etat();
  });
  ipcMain.handle(IpcChannel.ratesVue, () => rates.vue());
  ipcMain.handle(IpcChannel.ratesEffacer, (_event, id: unknown) => {
    triDesRates.cancel();
    // Un identifiant abîmé n'efface jamais tout.
    if (id !== undefined && (typeof id !== 'string' || !/^[0-9a-f]{12}$/.test(id))) return rates.vue();
    return rates.effacer(id);
  });
  ipcMain.handle(IpcChannel.ratesFaux, async (_event, conversationId: unknown, reponse: unknown, rang: unknown) => {
    if (typeof conversationId !== 'string' || typeof reponse !== 'string' || typeof rang !== 'number' || !Number.isInteger(rang) || rang < 0) return { ok: false, text: 'Rien n’est noté.' };
    return rates.bouton((await store.get(conversationId))?.messages ?? [], reponse, rang, discussionMemory.lastTeam.get(conversationId) ?? null);
  });
  ipcMain.handle(IpcChannel.knowImportOpen, () => souvenirs.open());
  ipcMain.handle(IpcChannel.knowImportMe, () => souvenirs.itsMe());
  ipcMain.handle(IpcChannel.knowImportApply, (_event, ids: unknown) =>
    souvenirs.apply(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string').slice(0, 5_000) : []),
  );
  ipcMain.handle(IpcChannel.knowErase, async (_event, id: string, conversationId?: string) => {
    if (!isKnowCategoryId(id)) throw new Error('Catégorie inconnue.');
    // Un passage en cours ne doit rien réécrire derrière l'effacement.
    selfMemory.cancel();
    await privacy.erase(id, conversationId);
    return privacy.summary();
  });
  ipcMain.handle(IpcChannel.knowEraseAll, async () => {
    selfMemory.cancel();
    await privacy.eraseAll();
    return privacy.summary();
  });

  ipcMain.handle(IpcChannel.questionnaireGet, async () => {
    await questionnaire.load();
    return questionnaire.snapshot();
  });
  ipcMain.handle(IpcChannel.questionnaireSet, async (_event, patch: unknown) =>
    questionnaire.set(sanitizeQuestionnaireSetPatch(patch)),
  );
  ipcMain.handle(IpcChannel.questionnaireApply, async () => {
    const repoPath = settings.developer.repoPath?.trim();
    let developerRepoValid = false;
    if (repoPath) {
      const facts = await gatherRepoFacts(repoPath, runProcess);
      developerRepoValid = validateRepo(facts, app.getVersion(), []).ok;
    }
    const ollama = await checkOllamaStatus(settings.baseUrl || ollamaDescriptor.defaultBaseUrl!);
    const applied = await questionnaire.apply({
      readSettings: () => Promise.resolve(settings),
      writeSettingsPatch: async (patch) => {
        const next = parseSettings({ ...settings, ...patch }, settings);
        const payload = await persistSettings(next);
        return payload.settings;
      },
      mergePersonalization: async (patch) => {
        await personalization.merge(patch);
      },
      replacePersonalization: async (profile) => {
        await personalization.replace(profile);
      },
      environment: {
        ollamaModels: ollama.models.map((model) => model.name),
        developerRepoValid,
        personalization: await personalization.get(),
      },
    });
    if (applied.openDashboard) overlay?.setChrome('dashboard');
    return { state: applied.state, settings: applied.settings, status: session.status() };
  });
  ipcMain.handle(IpcChannel.questionnaireRestore, async () => {
    const restored = await questionnaire.restore({
      readSettings: () => Promise.resolve(settings),
      writeSettings: async (next) => {
        const payload = await persistSettings(next);
        return payload.settings;
      },
      replacePersonalization: async (profile) => {
        await personalization.replace(profile);
      },
    });
    if (!restored.settings) {
      return { state: restored.state, settings: null, status: session.status() };
    }
    return { state: restored.state, settings: restored.settings, status: session.status() };
  });

  ipcMain.handle(IpcChannel.settingsProviders, (): ProviderDescriptor[] => registry.list());
  ipcMain.handle(IpcChannel.settingsSearchProviders, (): SearchProviderDescriptor[] =>
    searchRegistry.list(),
  );
  ipcMain.handle(IpcChannel.settingsMarketDataProviders, (): MarketDataProviderDescriptor[] =>
    marketDataRegistry.list(),
  );
  ipcMain.handle(IpcChannel.settingsOllamaStatus, (_event, baseUrl?: string) =>
    checkOllamaStatus(baseUrl || settings.baseUrl || ollamaDescriptor.defaultBaseUrl),
  );
  ipcMain.handle(
    IpcChannel.settingsOllamaTest,
    (_event, input: { baseUrl?: string; model: string }) =>
      testOllamaConnection({
        baseUrl: input.baseUrl || settings.baseUrl || ollamaDescriptor.defaultBaseUrl,
        model: input.model,
      }),
  );
  ipcMain.handle(IpcChannel.settingsSpotifyStatus, (_event, clientId?: string) =>
    spotify.status(clientId),
  );
  ipcMain.handle(IpcChannel.settingsSpotifyConnect, (_event, clientId?: string) =>
    spotify.connect(clientId),
  );
  ipcMain.handle(IpcChannel.settingsSpotifyDisconnect, (_event, clientId?: string) =>
    spotify.disconnect(clientId),
  );
  ipcMain.handle(IpcChannel.settingsSpotifyListDevices, (_event, clientId?: string) =>
    spotify.listDevices(clientId),
  );
  ipcMain.handle(
    IpcChannel.settingsSiteBlockStatus,
    (_event, credentials?: { baseUrl?: string; token?: string }) =>
      siteBlock.connectionStatus(credentials),
  );
  ipcMain.handle(
    IpcChannel.settingsRoverStatus,
    (_event, credentials?: { baseUrl?: string; token?: string }) =>
      rover.connectionStatus(sanitizeRoverCredentials(credentials)),
  );
  ipcMain.handle(IpcChannel.settingsImagesStatus, (_event, draft?: { forgeDir?: string; forgeUrl?: string; outputRoot?: string }) =>
    images.status(sanitizeImagesDraft(draft)),
  );
  ipcMain.handle(IpcChannel.settingsGeocodeSearch, async (_event, query: string) => {
    const q = typeof query === 'string' ? query.trim() : '';
    if (q.length < 2 || q.length > 120) return [];
    return searchOpenMeteoPlaces(q, { count: 6 });
  });
  ipcMain.handle(IpcChannel.settingsGoogleStatus, (_event, draft?: GoogleConfigDraft) => {
    ensureGoogleLoaded();
    return google.account.status(sanitizeGoogleDraft(draft));
  });
  ipcMain.handle(IpcChannel.settingsGoogleConnect, (_event, draft?: GoogleConfigDraft) => {
    ensureGoogleLoaded();
    return google.account.connect(sanitizeGoogleDraft(draft));
  });
  ipcMain.handle(IpcChannel.settingsGoogleCancel, () => google.account.cancelConnect());
  ipcMain.handle(IpcChannel.settingsGoogleDisconnect, () => google.account.disconnect());
  ipcMain.handle(IpcChannel.settingsPersonalizationGet, () => personalization.get());
  ipcMain.handle(IpcChannel.settingsPersonalizationReset, () => personalization.reset());
  ipcMain.handle(IpcChannel.settingsKnowledgeStats, () => knowledge.stats());
  ipcMain.handle(IpcChannel.settingsKnowledgeClear, () =>
    knowledge.clear().then(() => knowledge.stats()),
  );

  ipcMain.handle(IpcChannel.historyList, () => store.list());
  ipcMain.handle(IpcChannel.historyGet, (_event, id: string) => store.get(id));
  ipcMain.handle(IpcChannel.historyRemove, async (_event, id: string) => {
    await store.remove(id);
    // La discussion en cours vient d'être supprimée : la phrase suivante, d'où qu'elle vienne, en ouvre une neuve.
    if (discussion.on()) await discussion.forget(id);
    await knowledge.forgetConversation(id);
  });
  ipcMain.handle(IpcChannel.historyRecap, async (_event, id: string) => (await store.get(id))?.recap ?? null);
  ipcMain.handle(IpcChannel.historyRecapClear, async (_event, id: string) => {
    await store.update(id, (stored) => (stored?.recap ? { ...stored, recap: clearedRecap(stored.recap) } : null));
  });
  ipcMain.handle(IpcChannel.historyClear, async () => {
    await store.clear();
    if (discussion.on()) await discussion.forget();
    await knowledge.forgetConversation();
  });
  ipcMain.handle(IpcChannel.discussionState, async (): Promise<DiscussionState> =>
    discussion.on() ? { shared: true, id: await discussion.peek() } : { shared: false, id: null },
  );
  ipcMain.handle(IpcChannel.discussionNew, async () => {
    if (discussion.on()) await discussion.startNew({ kind: 'fenetre' });
  });

  ipcMain.handle(IpcChannel.toolsList, (): ToolInfo[] =>
    tools
      .list()
      .filter((tool) => !tool.internal && (tool.isAvailable?.() ?? true))
      .map(({ name, description, risk, category, forceConfirm }) => ({
        name,
        description,
        risk,
        category,
        forceConfirm,
      })),
  );

  ipcMain.handle(IpcChannel.auditList, (_event, limit?: number) => auditLog.list(limit));
  ipcMain.handle(IpcChannel.auditClear, () => auditLog.clear());

  ipcMain.handle(IpcChannel.windowHide, () => overlay?.hide());
  ipcMain.handle(IpcChannel.windowIsVisible, () => overlay?.browserWindow.isVisible() ?? false);
  ipcMain.handle(IpcChannel.windowResize, (_event, height: number) => overlay?.resize(height));
  ipcMain.handle(IpcChannel.windowSetChrome, (_event, mode: 'compact' | 'dashboard') => {
    if (mode === 'compact' || mode === 'dashboard') overlay?.setChrome(mode);
  });
  ipcMain.handle(IpcChannel.systemSnapshot, () => ({
    ...readMachineSnapshot(app.getVersion()),
    // La partie, même quand il a dit « réponds quand même » : la sphère, elle, attend.
    jeu: gameWatch.playing(),
    cachee: !overlay || !overlay.browserWindow.isVisible() || overlay.browserWindow.isMinimized(),
  }));
  ipcMain.handle(IpcChannel.systemCopyText, (_event, text: unknown) => {
    if (!isCopyableText(text)) return false;
    clipboard.writeText(text);
    return true;
  });

  ipcMain.handle(IpcChannel.voiceTranscribe, (_event, input: VoiceTranscribeInput) =>
    voice.transcribe(input),
  );
  ipcMain.handle(IpcChannel.voiceSpeak, (_event, input: VoiceSpeakInput) => voice.speak(input));
  ipcMain.handle(IpcChannel.voicePiperStatus, async () => ({
    ready: await piper.isReady(settings.voice.ttsVoice || undefined),
    benchmarkMs: piper.streamingBenchmarkMs,
  }));
  ipcMain.handle(IpcChannel.voicePiperSpeak, async (_event, input: VoicePiperSpeakInput) => {
    if (settings.voice.ttsProvider !== PIPER_TTS_ID) {
      return { ok: false as const, error: 'Choisissez la voix Piper dans les réglages.' };
    }
    try {
      const wav = input.sentence
        ? await piper.synthesizeSentenceWav(input.text, input.voice)
        : await piper.synthesizeWav({ text: input.text, voiceId: input.voice });
      return { ok: true as const, data: wav, mimeType: 'audio/wav' };
    } catch (error) {
      return {
        ok: false as const,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });
  ipcMain.handle(IpcChannel.voiceAssetsReport, async () => {
    const root = currentVoiceAssetsRoot();
    return {
      appVersion: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      packaged: app.isPackaged,
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      root,
      files: await inspectVoiceAssets(root),
    };
  });
  ipcMain.handle(IpcChannel.voiceCopyReport, (_event, text: unknown) => {
    if (typeof text === 'string') clipboard.writeText(text.slice(0, 20_000));
  });
  ipcMain.on(IpcChannel.voiceCaptureLog, (_event, line: unknown) => {
    if (typeof line === 'string') voiceCaptureLog.append(line);
  });
  // URI fixe, rien ne vient du renderer : Paramètres > Confidentialité > Microphone.
  ipcMain.handle(IpcChannel.voiceOpenMicrophonePrivacy, async () => {
    if (process.platform !== 'win32') return false;
    await shell.openExternal('ms-settings:privacy-microphone');
    return true;
  });

  // Apprentissage du réveil : refusé tant que l'option n'est pas activée.
  ipcMain.handle(IpcChannel.wakeLearningStatus, () => wakeLearning.status());
  ipcMain.handle(IpcChannel.wakeLearningAddSample, (_event, input: unknown) =>
    settings.voice.wakeLearning ? wakeLearning.addSample(input) : null,
  );
  ipcMain.handle(IpcChannel.wakeLearningStats, (_event, kinds: unknown) =>
    settings.voice.wakeLearning ? wakeLearning.recordStats(kinds) : undefined,
  );
  ipcMain.handle(IpcChannel.wakeLearningModel, () => wakeLearning.model());
  ipcMain.handle(IpcChannel.wakeLearningRetrain, () => wakeLearning.retrain());
  ipcMain.handle(IpcChannel.wakeLearningClear, () => wakeLearning.clearSamples());
  ipcMain.handle(IpcChannel.wakeLearningReset, () => wakeLearning.reset());

  const fromMainWindow = (event: Electron.IpcMainEvent): boolean => event.sender === overlay?.browserWindow.webContents;
  ipcMain.on(IpcChannel.listeningIndicator, (event, payload: unknown) => {
    if (!fromMainWindow(event)) return;
    const active = (payload as { active?: unknown } | null)?.active === true;
    listeningIndicator?.setActive(active);
  });
  ipcMain.on(IpcChannel.listeningLevel, (event, level: unknown) => {
    if (!fromMainWindow(event)) return;
    if (typeof level === 'number' && Number.isFinite(level)) listeningIndicator?.setLevel(level);
  });

  // Bases du quotidien : l'écran des listes, des rappels et des notes. Chaque action est bornée par le schéma.
  ipcMain.handle(IpcChannel.pensebeteGet, () => pensebete.snapshot());
  ipcMain.handle(IpcChannel.pensebeteAct, async (_event, raw: unknown) => {
    const parsed = pensebeteActionSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, text: 'Action refusée.' };
    try {
      const result = await pensebete.act(parsed.data);
      return { ok: result.ok, text: result.text };
    } catch (error) {
      return { ok: false, text: error instanceof Error ? error.message : String(error) };
    }
  });
  ipcMain.handle(IpcChannel.pensebeteNote, (_event, name: unknown) =>
    typeof name === 'string' && name.length > 0 && name.length <= 120 ? pensebete.readNote(name) : null,
  );
  // Le dossier ouvert est toujours celui des notes : rien ne vient de la fenêtre.
  // Carte 15e — l'aperçu d'un bandeau : nom et dossier fixés ici, rien ne vient de la fenêtre que l'image.
  ipcMain.handle(IpcChannel.bandeauEnregistrer, (_event, octets: unknown, publier: unknown) => enregistrerApercu(app.getPath('documents'), octets, publier));
  ipcMain.handle(IpcChannel.bandeauDossier, async () => {
    const dossier = join(app.getPath('documents'), DOSSIER_APERCUS);
    try {
      await mkdir(dossier, { recursive: true });
      return (await shell.openPath(dossier)) === '';
    } catch {
      return false;
    }
  });
  ipcMain.handle(IpcChannel.pensebeteOpenNotes, async () => {
    try {
      return (await shell.openPath(await pensebete.ensureNotesFolder())) === '';
    } catch {
      return false;
    }
  });

  // Lot 6 — prendre les devants. Une adresse ntfy entre ici, elle n'en ressort jamais.
  ipcMain.handle(IpcChannel.initiativeGet, async () => {
    const { on, away, since } = await initiative.view();
    return { on, away, since };
  });
  ipcMain.handle(IpcChannel.initiativeClaim, (_event, id: unknown) => typeof id === 'string' && initiative.claim(id));
  ipcMain.handle(IpcChannel.initiativeSetMode, (_event, away: unknown) => (initiative.on() ? initiative.setMode(away === true) : 'Allume d’abord « Prendre les devants », puis « Enregistrer ».'));
  ipcMain.handle(IpcChannel.initiativeTestNtfy, async (_event, typed: unknown) => {
    const address = typed === SECRET_MARKER ? (settings.initiative?.ntfyAddress ?? '') : String(typed ?? '');
    if (!address.trim()) return { ok: false, text: 'Il n’y a pas encore d’adresse ntfy.' };
    const sent = await sendNtfy(address, { title: 'Jarvis', text: 'Les notifications de Jarvis arrivent bien ici.' });
    return sent.ok ? { ok: true, text: 'Essai envoyé : regarde ton téléphone.' } : { ok: false, text: sent.error };
  });
  ipcMain.handle(IpcChannel.initiativeUsePrinter, async () => {
    const found = await readPrinterNtfyAddress();
    if (!found.ok) return { ok: false, text: found.error };
    await queueSettingsSave(() => saveSettingsPatch({ initiative: { ...settings.initiative, ntfyAddress: found.address } }));
    tellSettingsChanged();
    return { ok: true, text: 'L’adresse de l’imprimante est enregistrée.' };
  });
  ipcMain.on(IpcChannel.initiativeVoice, (event, busy: unknown) => {
    if (fromMainWindow(event)) windowVoiceBusy = busy === true;
  });

  // Les lumières du bureau : cherchées sur le réseau à l'ouverture de la section des réglages.
  const lightId = (id: unknown): string => (typeof id === 'string' && id.length <= 200 ? id : '');
  ipcMain.handle(IpcChannel.prisesListe, () => prises.liste());
  ipcMain.handle(IpcChannel.prisesAjouter, (_event, formulaire: unknown, variables: unknown) => prises.ajouter(formulaire, variables));
  ipcMain.handle(IpcChannel.prisesRegler, (_event, id: unknown, outil: unknown, reglage: unknown) => prises.regler(id, outil, reglage));
  ipcMain.handle(IpcChannel.prisesAccepter, (_event, id: unknown) => prises.accepter(id));
  ipcMain.handle(IpcChannel.prisesActiver, (_event, id: unknown, active: unknown) => prises.activer(id, active));
  ipcMain.handle(IpcChannel.prisesRetirer, (_event, id: unknown) => prises.retirer(id));
  ipcMain.handle(IpcChannel.prisesEssayer, (_event, id: unknown) => prises.essayer(id));
  ipcMain.handle(IpcChannel.maisonLights, async () => listLights(await houseLights.look(true)));
  ipcMain.handle(IpcChannel.maisonBlink, (_event, id: unknown) =>
    houseLights.blink(lightId(id)).then(
      () => true,
      () => false,
    ),
  );
  ipcMain.handle(IpcChannel.maisonRename, async (_event, id: unknown, name: unknown) => {
    await houseLights.rename(lightId(id), typeof name === 'string' ? name : '');
    return listLights(await houseLights.look());
  });
  ipcMain.handle(IpcChannel.maisonForget, async (_event, id: unknown) => {
    await houseLights.forget(lightId(id));
    return listLights(await houseLights.look());
  });
  ipcMain.handle(IpcChannel.phoneStatus, () => phone.status());
  ipcMain.handle(IpcChannel.phoneSetEnabled, (_event, enabled: unknown) => (essai ? phone.status() : phone.setEnabled(enabled === true)));
  ipcMain.handle(IpcChannel.phoneStartPairing, () => phone.startPairing());
  ipcMain.handle(IpcChannel.phoneCancelPairing, () => phone.cancelPairing());
  ipcMain.handle(IpcChannel.speakerStatus, () => speakers.status());
  ipcMain.handle(IpcChannel.speakerSetEnabled, async (_event, enabled: unknown) => {
    if (essai) return speakers.status();
    const status = await speakers.setEnabled(enabled === true);
    if (status.running) void warmSpeakerSide();
    if (speakerWhisperHeld(settings) && !speakerNativeWhisperOn(settings)) overlay?.browserWindow.webContents.send(IpcChannel.speakerHoldWhisper);
    return status;
  });
  ipcMain.handle(IpcChannel.speakerChrono, () => speakerChrono.view());
  ipcMain.handle(IpcChannel.speakerChronoReset, () => {
    speakerChrono.reset();
    return speakerChrono.view();
  });
  ipcMain.handle(IpcChannel.speakerAdd, (_event, name: unknown) => speakers.add(typeof name === 'string' ? name : ''));
  ipcMain.handle(IpcChannel.speakerBeginInstall, (_event, payload: unknown) => {
    const body = payload as { name?: unknown; mac?: unknown } | null;
    const mac = typeof body?.mac === 'string' ? body.mac : '';
    return speakers.beginInstall(typeof body?.name === 'string' ? body.name : '', mac);
  });
  ipcMain.handle(IpcChannel.speakerCommitInstall, (_event, payload: unknown) => {
    const body = payload as { id?: unknown; fw?: unknown } | null;
    if (typeof body?.id !== 'string') return speakers.status();
    return speakers.commitInstall(body.id, typeof body.fw === 'string' ? body.fw : undefined);
  });
  ipcMain.handle(IpcChannel.speakerAbandonInstall, (_event, id: unknown) =>
    typeof id === 'string' ? speakers.abandonInstall(id) : speakers.status(),
  );
  ipcMain.handle(IpcChannel.speakerPickPort, (_event, portId: unknown) => {
    if (typeof portId === 'string' && portId.length < 200) pickSpeakerPort(portId);
  });
  ipcMain.handle(IpcChannel.speakerFirmware, () => {
    const dir = app.isPackaged ? join(process.resourcesPath, 'speaker-firmware') : join(app.getAppPath(), 'speaker-firmware');
    return loadSpeakerFirmware(dir);
  });
  ipcMain.handle(IpcChannel.speakerRemove, (_event, id: unknown) =>
    typeof id === 'string' && id.length <= 100 ? speakers.remove(id) : speakers.status(),
  );
  const speakerScript = (name: string): string =>
    app.isPackaged ? join(process.resourcesPath, name) : join(app.getAppPath(), 'resources', name);
  ipcMain.handle(IpcChannel.speakerNetStatus, async () => {
    const status = await speakers.status();
    const kept = await keptLanAddresses();
    return collectSpeakerNet({
      platform: process.platform,
      read: () => readStatusScript(speakerScript('speaker-net-status.ps1')),
      bridgeRunning: status.running,
      kept,
      speakers: status.speakers.map((speaker) => ({
        name: speaker.name,
        lastHelloAt: speaker.lastHelloAt ?? speaker.lastTurnAt,
      })),
      now: Date.now(),
    });
  });
  ipcMain.handle(IpcChannel.speakerRepair, async () => {
    if (process.platform !== 'win32') return { ok: false, sentence: 'Ce contrôle est prévu pour Windows.' };
    const status = await speakers.status();
    return repairFirewall(status.port, speakerScript('speaker-firewall.ps1'), {
      readStatus: async () => '',
      elevate: elevateScript,
    });
  });
  ipcMain.handle(IpcChannel.speakerSignal, (_event, id: unknown) =>
    typeof id === 'string' && id.length <= 100 ? speakers.signal(id) : speakers.status(),
  );
  ipcMain.handle(IpcChannel.speakerRename, (_event, payload: unknown) => {
    const body = payload as { id?: unknown; name?: unknown } | null;
    if (typeof body?.id !== 'string' || body.id.length > 100 || typeof body.name !== 'string') return speakers.status();
    return speakers.rename(body.id, body.name.slice(0, 40));
  });
  ipcMain.handle(IpcChannel.speakerMakePrivate, async (_event, index: unknown) => {
    if (process.platform !== 'win32') return { ok: false, sentence: 'Ce contrôle est prévu pour Windows.' };
    try {
      const parsed = parseNetStatus(await readStatusScript(speakerScript('speaker-net-status.ps1')));
      const home = parsed ? homeInterface(parsed.profiles, await keptLanAddresses()) : null;
      return await repairPrivate(index, home, speakerScript('speaker-private.ps1'), {
        readStatus: async () => '',
        elevate: elevateScript,
      });
    } catch {
      return { ok: false, sentence: "Je n'arrive pas à lire le réseau." };
    }
  });
  ipcMain.handle(IpcChannel.phoneRevoke, (_event, id: unknown) =>
    typeof id === 'string' && id.length <= 100 ? phone.revoke(id) : phone.status(false),
  );

  ipcMain.handle(IpcChannel.updateGetState, () => updateManager.getState());
  ipcMain.handle(IpcChannel.updateCheck, () => (essai ? undefined : updateManager.checkNow()));
  ipcMain.handle(IpcChannel.updateInstall, () => updateManager.quitAndInstall());

  // Jarvis Développeur : session séparée du chat, créée seulement si le mode est activé.
  developerIpc = registerDeveloperIpc(ipcMain, {
    ...(essai ? { reservedRepo: copieDeLaLive } : {}),
    getSettings: () => settings,
    appVersion: () => app.getVersion(),
    platform: process.platform,
    home: app.getPath('home'),
    logsDir: () => join(app.getPath('userData'), 'logs'),
    oneDriveRoots: () => [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].filter((root): root is string => Boolean(root)),
    auditLog,
    target: () => overlay?.browserWindow.webContents ?? null,
    onDeveloperState: (state) => {
      void chatMissionSync?.onDeveloperState(state);
    },
    registry,
    searchRegistry,
    userDataPath: () => app.getPath('userData'),
    chat: chatActivity,
    learningRecall: async (query) =>
      coderLearningPrompt((await knowledge.relevantLearning(query, 4)).filter((record) => !writtenByClaude(record)), {
        query,
        memory: memoryRetrievalEnabled(settings.developer),
        skills: skillLibraryEnabled(settings.developer),
      }),
    learningRecords: async (query) => knowledge.applicableLearning(query, 4),
    ruleLearning: async (query) => knowledge.ruleLearning(query, 4),
    rememberLearning: async (record) => {
      await knowledge.applyLearning(record);
    },
    settleLearning: async (id, outcome) => {
      await knowledge.settleMethod(id, outcome);
    },
  });
  chatMissionHub = new ChatMissionHub({
    getSettings: () => settings,
    developer: () => developerIpc?.current() ?? null,
    realBenches: () => developerIpc?.current()?.state().model.realBenches ?? [],
  });
  chatMissionSync = new ChatMissionSync({
    hub: chatMissionHub,
    store,
    pushEvent: pushChatEvent,
  });
  registerChatMissionIpc(ipcMain, {
    hub: () => chatMissionHub,
    sync: () => chatMissionSync,
    store,
    pushEvent: pushChatEvent,
    openMission: async (missionId, projectId) => {
      await developerIpc?.ensure()?.openMission(missionId, projectId);
    },
  });
  openPlayProject(pendingPlayProjectId);
}

function sanitizeGoogleDraft(draft: unknown): GoogleConfigDraft | undefined {
  if (!draft || typeof draft !== 'object') return undefined;
  const value = draft as Record<string, unknown>;
  return {
    clientId: typeof value.clientId === 'string' ? value.clientId.slice(0, 300) : undefined,
    clientSecret: typeof value.clientSecret === 'string' ? value.clientSecret.slice(0, 300) : undefined,
    access: value.access === 'readonly' || value.access === 'full' ? value.access : undefined,
  };
}

/** Brouillon du renderer pour le test du robot : deux chaînes bornées, rien d'autre. */
function sanitizeRoverCredentials(credentials: unknown): { baseUrl?: string; token?: string } | undefined {
  if (!credentials || typeof credentials !== 'object') return undefined;
  const value = credentials as Record<string, unknown>;
  return {
    baseUrl: typeof value.baseUrl === 'string' ? value.baseUrl.slice(0, 300) : undefined,
    token: typeof value.token === 'string' ? value.token.slice(0, 300) : undefined,
  };
}

/** Bases du quotidien : l'horloge des rappels attend que la fenêtre soit prête à sonner. */
const PENSEBETE_FIRST_TICK_MS = 8_000;

/** Vrai dès `before-quit` : la fenêtre principale se laisse fermer (voir `window.ts`). */
let quitting = false;
app.on('before-quit', () => {
  quitting = true;
});

app.on('window-all-closed', () => {
  // L'assistant vit dans la zone de notification : fermer la fenêtre ne quitte pas.
});

/** La sortie attend une fois la libération des modèles (essai 4 de la 5.0.82 : sans attente, le 7B restait chargé). */
let modelsReleasedForQuit = false;
app.on('will-quit', (event) => {
  if (modelsReleasedForQuit) return;
  modelsReleasedForQuit = true;
  event.preventDefault();
  globalShortcut.unregisterAll();
  holoFenetre?.fermer();
  // Jarvis fermé : ses modèles ne restent pas chargés derrière lui. La demande est attendue (borné à
  // quelques secondes), puis Jarvis quitte : avant, le processus s'arrêtait entre la liste des modèles
  // et la demande de déchargement.
  modelIdle.stop();
  gameWatch.quit();
  jeuEnCours.quitter();
  // Les deux serveurs de modèles lancés par Jarvis (réglage « une carte par modèle ») s'arrêtent avec lui.
  void Promise.all([
    releaseBeforeQuit(() => modelIdle.releaseNow()),
    releaseBeforeQuit(() => ollamaSplit.stop(), 8_000),
    releaseBeforeQuit(() => strata.stop(), 8_000),
    releaseBeforeQuit(() => prises.arreter(), 8_000),
  ]).finally(() => app.quit());
  printWatch.stop();
  initiative.stop();
  topo.stop();
  chefAtelier.stop();
  nuit.stop();
  bourse.stop();
  pensebete.stop();
  void phone.stop();
  void speakers.stop();
  void piper.stop();
  // Un Forge lancé par Jarvis ne survit pas à Jarvis (un Forge lancé par l'utilisateur n'est pas touché).
  void images.shutdown();
  updateManager.stop();
  serviceCao.arreter();
});

/** Photos jointes venues de l'interface : 3 au plus, type image, base64 bornée (≈ 20 Mo d'octets). */
function sanitizeAttachments(list: unknown): SendChatInput['attachments'] {
  if (!Array.isArray(list) || !list.length) return undefined;
  const clean: NonNullable<SendChatInput['attachments']> = [];
  for (const item of list.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.slice(0, 120) : '';
    const mime = typeof record.mime === 'string' ? record.mime.slice(0, 60) : '';
    const dataBase64 = typeof record.dataBase64 === 'string' ? record.dataBase64 : '';
    if (!name || !dataBase64 || dataBase64.length > 28_000_000) continue;
    clean.push({ name, mime, dataBase64 });
  }
  return clean.length ? clean : undefined;
}

function sanitizeImagesDraft(draft: unknown): { forgeDir?: string; forgeUrl?: string; outputRoot?: string } | undefined {
  if (!draft || typeof draft !== 'object') return undefined;
  const record = draft as Record<string, unknown>;
  const pick = (key: string) => (typeof record[key] === 'string' ? (record[key] as string).slice(0, 400) : undefined);
  const forgeDir = pick('forgeDir');
  const forgeUrl = pick('forgeUrl');
  const outputRoot = pick('outputRoot');
  return {
    ...(forgeDir !== undefined ? { forgeDir } : {}),
    ...(forgeUrl !== undefined ? { forgeUrl } : {}),
    ...(outputRoot !== undefined ? { outputRoot } : {}),
  };
}
