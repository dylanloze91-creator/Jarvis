// Premier import : dossier de Jarvis Test avant tout getPath. Live n'appelle pas setPath.
import './editionBoot.js';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { readRouterScore } from './orchestra/routerScore.js';
import { VoiceStartBook } from './vitesse/voix.js';
import { ModelWarmer } from './vitesse/chauds.js';
import { mostUsedTeamOf } from './vitesse/usage.js';
import { join } from 'node:path';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  clipboard,
  globalShortcut,
  ipcMain,
  nativeImage,
  safeStorage,
  session as electronSession,
  shell,
} from 'electron';
import {
  applySecretEdit,
  checkOllamaStatus,
  isKnowCategoryId,
  manifestIsValid,
  maskSecrets,
  coderLearningPrompt,
  buildAuditEntry,
  compterFiche,
  ficheVide,
  randomId,
  type FacileHit,
  callClaude,
  renfortCaps,
  memoryRetrievalEnabled,
  skillLibraryEnabled,
  createDefaultMarketDataRegistry,
  createDefaultRegistry,
  createWebSearchRegistry,
  ollamaDescriptor,
  ollamaLoadOptions,
  parseSettings,
  holoActif,
  sanitizeQuestionnaireSetPatch,
  searchOpenMeteoPlaces,
  testOllamaConnection,
  PIPER_TTS_ID,
  SpeakerChrono,
  grantReservation,
  hotkeyFallback,
  hotkeyToRegister,
  portTakenSentence,
  reservedAllows,
  reservedHeld,
  shortcutTakenSentence,
  speakerRulesOnly,
  speakerStaysAwake,
  speakerUsesPiper,
  speakerWarmupEnabled,
  speakerWhisperHeld,
  homeInterface,
  parseNetStatus,
  type MarketDataProviderDescriptor,
  type ProviderDescriptor,
  type SearchProviderDescriptor,
  type OrchestraTeam,
  type Settings,
  validateRepo,
  normalizeDirectRequest,
  type ChatAttachment,
  type Reservations,
  type ReservedFunction,
  noteIntent,
  type RoutineStep,
  ToolResultMemory,
  type ToolManager,
  MoonrakerClient,
  phoneMayStartPrint,
  checkRoverBaseUrl,
  createMessage,
  formatPrintStatus,
  startPrintWatch,
  withMessages,
  HealthScreenWatch,
  isStopAllPhrase,
} from '@jarvis/core';
import {
  NotesBook,
  RoutineBook,
  expressNoteReply,
  handleRoutinePhrase,
  notesFilePath,
  routinesFilePath,
} from '@jarvis/core/quotidien/fichiers';
import {
  IpcChannel,
  type GoogleConfigDraft,
  type SendChatInput,
  type TeamValidationInput,
  type ChatEvent,
  type RuntimeStatus,
  type ToolInfo,
  type VoiceSpeakInput,
  type VoicePiperSpeakInput,
  type VoiceTranscribeInput,
  type ImagerDirectEvent,
  type SavoirEtatVue,
  type ImagerDirectResult,
} from '../shared/ipc.js';
import { FileAuditLogStore } from './audit-store.js';
import { SpotifyBridge } from './media/SpotifyBridge.js';
import { SiteBlockBridge } from './siteblock/SiteBlockBridge.js';
import { randomUUID } from 'node:crypto';
import { RoverClient } from './rover/RoverClient.js';
import { AppendiceService } from './appendices/service.js';
import { AppendiceStore } from './appendices/store.js';
import { APPENDICES_STOP_TOOL } from './tools/appendices.js';
import { ImagesService } from './images/ImagesService.js';
import { createGoogleRuntime } from './google/runtime.js';
import { PersonalizationStore } from './personalization.js';
import { KnowledgeStore } from './knowledge.js';
import { ChatSession } from './session.js';
import { CarnetHub } from './carnet/hub.js';
import { createMorningBriefing } from './quotidien/morning.js';
import { runPrinterReply } from './quotidien/printerReply.js';
import { creerAtelierPC, dossierAtelier, fabricationPC, lireFichierAtelier, rechercheCotesPC } from './atelier/atelierPC.js';
import { creerHoloDiscussion } from './holo/holoDiscussion.js';
import { HoloFenetre } from './holo/holoFenetre.js';
import { HoloService } from './holo/holoService.js';
import { SavoirPC } from './savoir/savoirPC.js';
import { creerYeuxPC } from './yeux/yeuxPC.js';
import { creerRegarder } from './yeux/regarder.js';
import { creerClaudeYeux } from './yeux/claudeYeux.js';
import { creerRegarderVideo } from './yeux/regarderVideo.js';
import { YeuxStore } from './yeux/store.js';
import { creerWebcam } from './yeux/webcam.js';
import { ouvrirFenetreWebcam } from './yeux/webcamFenetre.js';
import { CarnetFile } from './carnet/file.js';
import { appendTeamValidation, type TeamValidationPayload } from './orchestra/teamValidation.js';
import { PhoneService } from './phone/service.js';
import { PhoneStore } from './phone/store.js';
import { gatherRepoFacts } from './developer/repo.js';
import { runProcess } from './developer/runner.js';
import { QuestionnaireStore } from './questionnaire/store.js';
import { openAnnounce } from './speaker/announce.js';
import { loadSpeakerFirmware } from './speaker/firmwareBundle.js';
import { keptLanAddresses, lanInterfaces } from './speaker/lan.js';
import { collectSpeakerNet, elevateScript, readStatusScript, repairFirewall, repairPrivate } from './speaker/repair.js';
import { createMulticastSocket } from './speaker/mdnsSocket.js';
import { SpeakerService, localHostName } from './speaker/service.js';
import { SpeakerStore } from './speaker/store.js';
import { createSpeakerSynthesizer } from './speaker/synth.js';
import { transcribeViaRenderer } from './speaker/transcribe.js';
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
import { registerMachineIpc } from './machine/ipc.js';
import { registerDeveloperIpc } from './developer/ipc.js';
import { projectIdFromPlayArgs } from './developer/project/projectPlayArg.js';
import { ChatActivity } from './developer/task/chatActivity.js';
import { ChatMissionHub } from './chatMission/hub.js';
import { ChatMissionSync } from './chatMission/sync.js';
import { registerChatMissionIpc } from './chatMission/ipc.js';
import { FacileCoordinator } from './chatMission/facile.js';
import { facileAppsStore, readProjectFiles, renfortLedgerStore } from './chatMission/suiviStore.js';
import { summarizeYoutubeLink } from './youtube/runtime.js';
import { UpdateManager } from './updater.js';
import { VoiceBridge } from './voice.js';
import { PiperService, phoneVoiceMode } from './piper/service.js';
import { SpeakerChronoFile } from './speaker/chronoFile.js';
import { warmOllamaModels } from './speaker/warmupRun.js';
import { ModelIdleRelease, releaseBeforeQuit } from './modelIdleRelease.js';
import { GpuReservation } from './gpuReservation.js';
import { presentWindow } from './startup.js';
import { allowPermissionCheck, allowPermissionRequest, isAppDocumentUrl, originForLog } from './mediaPermissions.js';
import { isCopyableText } from './copyText.js';
import { safeTextStateIO } from './safeFile.js';
import { VoiceCaptureLog } from './voiceCaptureLog.js';
import { WakeLearningStore } from './wakeLearningStore.js';
import { LocalLearningStore } from './learning/store.js';
import { LocalLearningController } from './learning/controller.js';
import { ListeningIndicatorWindow } from './listeningIndicator.js';
import { edition } from './edition.js';
import { portIsFree } from './portFree.js';
import { markCopyAsked, readEditionDisk, readReservations, writeReservations } from './reservations.js';
import { copyInstalledLive } from './liveCopy.js';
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
const personalization = new PersonalizationStore();
const knowledge = new KnowledgeStore({ getUserDataPath: () => app.getPath('userData') });
const auditLog = new FileAuditLogStore();
const voice = new VoiceBridge(() => settings);
const piper = new PiperService();
const speakerChronoFile = new SpeakerChronoFile(() => join(app.getPath('userData'), 'logs', 'enceinte-chrono.jsonl'));
const speakerChrono = new SpeakerChrono({
  append: (line) => speakerChronoFile.append(line),
  clear: () => speakerChronoFile.clear(),
});
const updateManager = new UpdateManager();
const voiceCaptureLog = new VoiceCaptureLog(() => join(app.getPath('userData'), 'logs', 'voice-capture.log'));
const wakeLearning = new WakeLearningStore(() => app.getPath('userData'), (line) => voiceCaptureLog.append(line));
let listeningIndicator: ListeningIndicatorWindow | null = null;

let settings: Settings = parseSettings({});
let reservations: Reservations = {};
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
    listLearning: () => knowledge.listLearning(),
    applyLearning: (record) => knowledge.applyLearning(record),
    setLearningStatus: (id, status) => knowledge.setLearningStatus(id, status),
    deleteLearning: (id) => knowledge.deleteLearning(id),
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
      const { searchWithFallback, webProviderOrder } = await import('@jarvis/core');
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
const rover = new RoverClient(() => settings);
// Appendices de Jarvis (Jarvis Development) : Jarvis Test seulement, coupés par défaut. Dans Live,
// `allowed` est faux : aucun outil, aucune requête, aucun fichier.
const appendices = new AppendiceService(AppendiceStore.inUserData(() => app.getPath('userData')), {
  allowed: Boolean(edition().appendices),
  cipher: {
    available: () => safeStorage.isEncryptionAvailable(),
    seal: (plain) => safeStorage.encryptString(plain).toString('base64'),
    open: (sealed) => safeStorage.decryptString(Buffer.from(sealed, 'base64')),
  },
  // « Arrête tout » arrête aussi le robot, s'il est réglé.
  extraStops: [
    {
      name: 'Robot',
      configured: () => rover.isConfigured(),
      stop: async () => {
        await rover.stop();
      },
    },
  ],
});
// Module images : Forge (Stable Diffusion) lancé au besoin, modèle de langage déchargé puis rechargé.
const images = new ImagesService({
  getSettings: () => settings,
  log: (line) => console.info(line),
  // Rechargement après une image et reformulation : mêmes options que le chat.
  ollamaOptions: (model: string) => ollamaLoadOptions(settings, model),
});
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
let facileCoordinator: FacileCoordinator | null = null;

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

// Écriture sûre des fichiers d'état (5.0.78), comme settings.json et speakers.json.
const notesBook = new NotesBook(() => notesFilePath(app.getPath('userData')), safeTextStateIO);
const routineBook = new RoutineBook(() => routinesFilePath(app.getPath('userData')), safeTextStateIO);
let routineCount = 0;

async function refreshRoutineCount(): Promise<void> {
  routineCount = (await routineBook.list()).length;
}

async function runRoutineStep(
  step: RoutineStep,
  execute: (name: string, args: Record<string, string | number>) => Promise<{ ok: boolean; content: string }>,
  voice: boolean,
): Promise<{ ok: boolean; content: string }> {
  if (step.tool === 'briefing') {
    if (settings.briefing?.enabled !== true) return { ok: false, content: "Le briefing n'est pas activé." };
    const text = await morningBriefing({ text: 'mon briefing', voice });
    return text ? { ok: true, content: text } : { ok: false, content: "Le briefing n'a rien dit." };
  }
  return execute(step.tool, step.args);
}

async function notesReply(input: {
  text: string;
  place: 'fenetre' | 'telephone' | 'enceinte';
}): Promise<string | null> {
  const intent = noteIntent(input.text);
  if (!intent) return null;
  return expressNoteReply(notesBook, intent, input.place);
}

async function routineReply(input: {
  text: string;
  voice: boolean;
  confirm: (summary: string) => Promise<boolean>;
  execute: (name: string, args: Record<string, string | number>) => Promise<{ ok: boolean; content: string }>;
}): Promise<string | null> {
  const reply = await handleRoutinePhrase(routineBook, input.text, {
    confirm: input.confirm,
    run: (step) => runRoutineStep(step, input.execute, input.voice),
  });
  await refreshRoutineCount();
  return reply;
}

async function printerReply(input: {
  text: string;
  place: 'fenetre' | 'telephone' | 'enceinte';
  confirm: (summary: string) => Promise<boolean>;
}): Promise<string | null> {
  return runPrinterReply(
    input,
    () => new MoonrakerClient(settings.printer?.baseUrl ?? '', settings.printer?.apiKey ?? ''),
    () => phoneMayStartPrint(settings.printer),
  );
}

let printWatch: { stop(): void } | null = null;

function syncPrintWatch(): void {
  printWatch?.stop();
  printWatch = null;
  const printer = settings.printer;
  if (printer?.enabled !== true || !printer.baseUrl || !checkRoverBaseUrl(printer.baseUrl).ok) return;
  const baseUrl = printer.baseUrl;
  const apiKey = printer.apiKey ?? '';
  printWatch = startPrintWatch({
    intervalMs: 60_000,
    read: async () => {
      try {
        return await new MoonrakerClient(baseUrl, apiKey).status();
      } catch {
        return null;
      }
    },
    onDone: (message) => {
      void announcePrint(message);
    },
  });
}

async function announcePrint(message: string): Promise<void> {
  const summaries = await store.list();
  const current = summaries[0] ? await store.get(summaries[0].id) : null;
  if (current) await store.save(withMessages(current, [...current.messages, createMessage('assistant', message)]));
  overlay?.browserWindow.webContents.send(IpcChannel.chatEvent, { type: 'notice', text: message });
}

// Mémoire courte des résultats d'outils de lecture : Jarvis Test seulement (table d'édition).
const toolMemory = edition().keepToolResults ? new ToolResultMemory() : null;

function buildTools(): ToolManager {
  // Réglages changés (moteur de recherche, clé…) : un résultat gardé avec l'ancien réglage ne ressert pas.
  toolMemory?.clear();
  return createToolManager({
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
    spotifyConnected: () => spotify.connectedNow(),
    ...(edition().appendices ? { appendices } : {}),
    notes: notesBook,
    routines: {
      book: routineBook,
      isAvailable: () => settings.routines?.enabled === true && routineCount > 0,
      tools: () => tools,
      extra: (step) => runRoutineStep(step, async () => ({ ok: false, content: '' }), false).then((result) => (step.tool === 'briefing' ? result : null)),
    },
    printer: {
      isAvailable: () => {
        const printer = settings.printer;
        return printer?.enabled === true && !!printer.baseUrl && checkRoverBaseUrl(printer.baseUrl).ok;
      },
      client: () => new MoonrakerClient(settings.printer?.baseUrl ?? '', settings.printer?.apiKey ?? ''),
      phoneMayStart: () => phoneMayStartPrint(settings.printer),
    },
    summarizeYoutube: (url, onProgress, signal) =>
      summarizeYoutubeLink({
        url,
        getSettings: () => settings,
        getWebContents: () => overlay?.browserWindow.webContents ?? null,
        onProgress,
        signal,
      }),
  }).useResultMemory(toolMemory);
}

let tools: ToolManager = buildTools();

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
 * « Jarvis, arrête tout » : règles seulement, avant tout modèle. L'arrêt passe par l'outil
 * `appendices_stop` (donc par le journal d'audit). Rien à arrêter : `null`, la phrase suit le
 * chemin d'avant. Jarvis Live n'a pas cette fonction (`undefined`).
 */
/** Atelier 3D dans la discussion : Jarvis Test seulement (`undefined` dans Live). */
const atelierReply = edition().atelier
  ? creerAtelierPC(() => settings, undefined, undefined, searchRegistry, { ouvrirDossier: (chemin) => void shell.openPath(chemin) })
  : undefined;
/**
 * Holo desk (Jarvis Test, `docs/specs/holo-desk.md`) : la pièce de l'atelier manipulée à la main
 * dans la vidéo de la webcam, dans une fenêtre à part (sa session autorise la vidéo seulement).
 * `null` dans Live. Coupé tant que `settings.holo.enabled` n'est pas vrai.
 */
const holoService =
  edition().holo && atelierReply
    ? new HoloService({
        fabrication: fabricationPC(),
        fichierReglage: () => join(app.getPath('userData'), 'holo.json'),
        reglage: () => settings.holo,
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
      titre: `Holo desk — ${edition().productName}`,
      actif: () => holoActif(settings, edition()),
      journal: (message) => console.log(message),
    })
  : null;
/** L'atelier vu par les sessions : avec le Holo desk devant lui quand il existe. */
const atelierDiscussion =
  atelierReply && holoService && holoFenetre
    ? creerHoloDiscussion(
        {
          actif: () => holoActif(settings, edition()),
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
          etatModifie: () => holoService.etatModifie(),
          discussionAJour: (etat) => {
            holoService.discussionAJour(etat);
            if (etat?.etape === 'piece') holoFenetre.envoyer({ type: 'piece' });
          },
        },
        atelierReply,
      )
    : atelierReply;
// Les yeux (Jarvis Test) : caméra de l'imprimante en lecture seule, photos en mémoire seulement.
const yeuxPC = edition().yeux
  ? creerYeuxPC({
      getSettings: () => settings,
      editionYeux: true,
      store: YeuxStore.inUserData(() => app.getPath('userData')),
      chiffre: {
        available: () => safeStorage.isEncryptionAvailable(),
        seal: (plain) => safeStorage.encryptString(plain).toString('base64'),
        open: (sealed) => safeStorage.decryptString(Buffer.from(sealed, 'base64')),
      },
      dossierPhotos: () => join(app.getPath('userData'), 'yeux', 'photos'),
      // Webcam du PC : fenêtre cachée dédiée, ouverte à la demande, fermée 5 s après la dernière photo.
      webcam: creerWebcam(ouvrirFenetreWebcam),
      telephone: true,
      // Étape 2 : regarder une photo et répondre (modèle de vision, recherche web vérifiée, modèle du chat).
      regarder: creerRegarder({
        getSettings: () => settings,
        searchRegistry,
        // Claude en renfort pour les photos : coupé tant que `yeux.claude.enabled` n'est pas coché.
        claude: creerClaudeYeux({ getSettings: () => settings, dossier: () => join(app.getPath('userData'), 'yeux') }),
      }),
      // Point 4 : une vidéo (images clés tirées par la fenêtre ou l'iPhone), son transcrit par Whisper dans la fenêtre.
      regarderVideo: creerRegarderVideo({
        getSettings: () => settings,
        transcrire: (pcm) => transcribeViaRenderer({ webContents: overlay?.browserWindow.webContents ?? null, pcm }),
      }),
    })
  : null;
const yeuxReply = yeuxPC ? (input: { text: string; place: 'fenetre' | 'telephone' | 'enceinte' }) => yeuxPC.tour(input) : undefined;
const regarderYeux = yeuxPC
  ? {
      garderPhotoJointe: (photo: { octets: Uint8Array; type: 'image/jpeg' | 'image/png' }) => yeuxPC.garderPhotoJointe(photo),
      garderVideoJointe: (video: unknown) => yeuxPC.garderVideoJointe(video),
      regarder: (input: Parameters<typeof yeuxPC.regarder>[0]) => yeuxPC.regarder(input),
    }
  : undefined;

const stopAllReply = edition().appendices
  ? async (input: { text: string }): Promise<string | null> => {
      if (!isStopAllPhrase(input.text) || !appendices.canStop()) return null;
      const outcome = await tools.execute(
        { id: randomUUID(), name: APPENDICES_STOP_TOOL, arguments: {} },
        { requestConfirmation: async () => false },
      );
      void auditLog.append(buildAuditEntry(outcome)).catch((error: unknown) => {
        console.warn('[jarvis] journal d’audit : arrêt général non inscrit', error);
      });
      return outcome.content || null;
    }
  : undefined;

/** Actif dans Test, coupé dans Live, tant que l'interrupteur n'a pas été touché. */
const carnet = new CarnetHub(edition().id, new CarnetFile(() => app.getPath('userData')));
/**
 * « L'assistant qui sait » : Jarvis Test seulement (`null` dans Live), et seulement si le réglage
 * `savoir.enabled` est coché. Internet et le modèle local : les fonctions de la recherche des cotes
 * de l'atelier (moteurs de Jarvis, mêmes gardes que `fetch_page`, lecture de PDF).
 */
const savoirPC = edition().savoir
  ? new SavoirPC({
      getSettings: () => settings,
      userData: () => app.getPath('userData'),
      recherche: rechercheCotesPC(() => settings, searchRegistry),
      noterRate: (input) => carnet.thumb(input),
      audit: (outcome) => void auditLog.append(buildAuditEntry(outcome)).catch(() => undefined),
      // La notification déjà en place sur le PC (ntfy) : son adresse est lue dans un fichier du PC,
      // `savoir/notification.json` des données de Jarvis, sinon celui de la veille des impressions.
      // Elle n'est jamais écrite dans le dépôt, ni dans les réglages. Sans fichier : rien n'est envoyé.
      notifier: async (texte) => {
        for (const fichier of [join(app.getPath('userData'), 'savoir', 'notification.json'), 'C:\\dev\\jarvis-data\\yeux\\veille\\notification.json']) {
          const adresse = await readFile(fichier, 'utf8')
            .then((brut) => (JSON.parse(brut) as { ntfy?: unknown }).ntfy)
            .catch(() => null);
          if (typeof adresse !== 'string' || !/^https:\/\//.test(adresse)) continue;
          await fetch(adresse, { method: 'POST', headers: { 'content-type': 'text/plain; charset=utf-8' }, body: texte, signal: AbortSignal.timeout(15_000) });
          return;
        }
      },
    })
  : null;
// La veille de la semaine (coupée par défaut) : regardée tous les quarts d'heure, passée une fois par semaine.
if (savoirPC) setInterval(() => void savoirPC.veille().catch(() => undefined), 15 * 60_000).unref();
const savoirReply = savoirPC ? (input: Parameters<SavoirPC['tour']>[0]) => savoirPC.tour(input) : undefined;
const morningBriefing = createMorningBriefing(() => app.getPath('userData'), () => settings, {
  appointments: async () => {
    const result = await google.calendar.list({ period: 'today', maxResults: 8 });
    const events = (result.data as { events?: { title?: string; when?: string }[] } | undefined)?.events ?? [];
    return events.map((event) => `${event.when ?? ''} ${event.title ?? ''}`.trim()).filter(Boolean);
  },
  pendingNotes: async () => (settings.notes?.enabled === true ? notesBook.pendingLabels() : []),
});

// Chronomètre « voix » : Jarvis Test seulement, comme le journal du tour.
const voiceStarts = edition().id === 'test' ? new VoiceStartBook(store) : undefined;

const session = new ChatSession({
  registry,
  get tools() {
    return tools;
  },
  store,
  auditLog,
  voice,
  getSettings: () => settings,
  personalization,
  knowledge,
  localLearning,
  getChatMissionHub: () => chatMissionHub,
  getFacile: () => facileCoordinator,
  images,
  openImagePath: (path) => shell.openPath(path),
  noteUserTurn: (turn) => {
    currentTurn.value = turn;
  },
  // Module images : une photo jointe est enregistrée dans le dossier des images (sous _references).
  saveAttachment: (input) => images.saveReference(input),
  healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
  carnet,
  briefing: morningBriefing,
  notes: notesReply,
  routines: routineReply,
  printer: printerReply,
  atelier: atelierDiscussion,
  yeux: yeuxReply,
  savoir: savoirReply,
  regarder: regarderYeux,
  stopAll: stopAllReply,
  voiceStarts,
});

// 5.0.63 — téléphone : une session de chat à part (un tour sur le téléphone n'annule pas celui de
// la fenêtre), mêmes outils, même historique, mêmes confirmations (affichées sur le téléphone).
const phoneSession = new ChatSession({
  registry,
  get tools() {
    return tools;
  },
  store,
  auditLog,
  voice,
  getSettings: () => settings,
  personalization,
  knowledge,
  localLearning,
  getChatMissionHub: () => chatMissionHub,
  images,
  openImagePath: (path) => shell.openPath(path),
  noteUserTurn: (turn) => {
    currentTurn.value = turn;
  },
  healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
  carnet,
  briefing: morningBriefing,
  notes: notesReply,
  routines: routineReply,
  printer: printerReply,
  atelier: atelierDiscussion,
  yeux: yeuxReply,
  savoir: savoirReply,
  regarder: regarderYeux,
  stopAll: stopAllReply,
});
const questionnaire = QuestionnaireStore.inUserData(() => app.getPath('userData'));
const phone = new PhoneService({
  store: PhoneStore.inUserData(() => app.getPath('userData')),
  port: edition().ports.phone,
  ...(edition().phoneHttpsPort ? { httpsPort: edition().phoneHttpsPort } : {}),
  mayRun: () => reservedAllows(edition(), reservations, 'phone'),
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
  validateTeam: (input) => appendTeamValidation(settings, teamValidationPayload(input)),
  conversation: (id) => store.get(id),
  icon: () => readFile(join(__dirname, '../../resources/icon.png')),
  version: () => app.getVersion(),
  phoneVoice: async () =>
    phoneVoiceMode(settings.voice.ttsProvider, await piper.isReady(settings.voice.ttsVoice || undefined)),
  synthesizeSpeech: async (text: string) =>
    piper.synthesizeWav({ text, voiceId: settings.voice.ttsVoice || undefined }),
  // Atelier 3D (Jarvis Test) : images et STL d'une pièce, par liens à usage unique.
  ...(atelierReply ? { fichierAtelier: (dossier: string, fichier: string) => lireFichierAtelier(dossier, fichier) } : {}),
  // L'assistant qui sait (Jarvis Test) : les boutons de retour sous une réponse, depuis le téléphone.
  ...(savoirPC ? { savoirRetour: async (id: string, retour: 'marche' | 'faux', conversationId: string) => void (await savoirPC.retour(id, retour, conversationId)) } : {}),
  // Les yeux (Jarvis Test) : photo de l'iPhone reçue, et photos de Jarvis par lien à usage unique.
  ...(yeuxPC
    ? {
        recevoirPhoto: (photo: { octets: Uint8Array; type: 'image/jpeg' | 'image/png'; appareil: string }) =>
          yeuxPC.recevoirPhotoTelephone(photo).then((r) => (r.ok ? { ok: true as const } : { ok: false as const, error: r.error })),
        recevoirVideo: (video: unknown, appareil: string) =>
          yeuxPC.recevoirVideoTelephone(video, appareil).then((r) => (r.ok ? { ok: true as const } : { ok: false as const, error: r.error })),
        photoYeux: (photoId: string) => {
          const photo = yeuxPC.photos.lire(photoId);
          return photo ? { type: photo.type, data: photo.octets } : null;
        },
      }
    : {}),
  log: (line) => console.info(line),
  broadcast: (status) => {
    const contents = overlay?.browserWindow.webContents;
    if (contents && !contents.isDestroyed()) contents.send(IpcChannel.phoneEvent, status);
  },
});

async function warmSpeakerSide(): Promise<void> {
  // Un réveil d'enceinte charge le modèle : c'est un usage, le repos repart de là.
  modelIdle.noteUse();
  const base =
    settings.provider === 'ollama' && settings.baseUrl.trim()
      ? settings.baseUrl.trim()
      : (ollamaDescriptor.defaultBaseUrl ?? 'http://127.0.0.1:11434');
  if (speakerStaysAwake(settings) || speakerWarmupEnabled(settings)) {
    // Mêmes options que le chat, sinon Ollama recharge le modèle (contexte 4 096 par défaut).
    await warmOllamaModels(settings, base, fetch, (model) => ollamaLoadOptions(settings, model));
  }
  if (speakerWarmupEnabled(settings) || speakerUsesPiper(settings)) {
    await piper.warm(settings.voice.ttsVoice || undefined);
  }
}

// 5.0.64 — enceintes : une session de chat **par enceinte** (une phrase au salon n'annule ni la
// fenêtre, ni le téléphone, ni la cuisine), mêmes outils, même historique. Une carte de
// confirmation y est refusée d'office (`server.ts`) : l'enceinte n'a pas d'écran.
const speakerStore = SpeakerStore.inUserData(() => app.getPath('userData'));
const speakers = new SpeakerService({
  store: speakerStore,
  onSpeakerSound: (name, elapsedMs) => {
    carnet.noteFirstSound(name, elapsedMs);
    void voiceStarts?.sound(`enceinte:${name}`).catch(() => undefined);
  },
  port: edition().ports.speaker,
  mayRun: () => reservedAllows(edition(), reservations, 'speaker'),
  keptAddresses: () => keptLanAddresses(),
  openAnnounce: async () => {
    try {
      const ifaces = await lanInterfaces();
      return openAnnounce(
        ifaces,
        { pcId: speakerStore.pcId, port: edition().ports.speaker, hostname: localHostName() },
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
      getSettings: () => settings,
      personalization,
      knowledge,
      localLearning,
      getChatMissionHub: () => chatMissionHub,
      images,
      noteUserTurn: (turn) => {
        currentTurn.value = turn;
      },
      healthReport: () => healthMonitor?.run() ?? Promise.reject(new Error('bilan indisponible')),
      carnet,
      voiceStarts,
      briefing: morningBriefing,
      notes: notesReply,
      routines: routineReply,
      printer: printerReply,
      atelier: atelierDiscussion,
      yeux: yeuxReply,
      savoir: savoirReply,
      stopAll: stopAllReply,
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
  transcribe: (pcm) => transcribeViaRenderer({ webContents: overlay?.browserWindow.webContents ?? null, pcm }),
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
});

/**
 * Modèles libérés après usage (27 novembre 2026) : dix minutes sans tour de discussion ni réveil
 * d'enceinte, et les modèles de la discussion encore chargés rendent la carte graphique. Ils se
 * rechargent à la demande suivante. Les modèles gardés chauds ne sont plus prolongés au repos.
 */
const modelIdle = new ModelIdleRelease({
  getSettings: () => settings,
  busy: () =>
    chatActivity.busy ||
    images.isBusy() ||
    (chatMissionHub?.missionBusy() ?? false) ||
    localLearning.status().running ||
    (developerIpc?.current()?.workInProgress() ?? false),
  log: (line) => console.info(`[jarvis] ${line}`),
});
chatActivity.onActivity = () => modelIdle.noteUse();

/**
 * Carte graphique réservée pendant une mission (29 novembre 2026) : Jarvis s'inscrit dans la table
 * partagée `C:\dev\jarvis-data\coordination\gpu.json`, que la veille des impressions lit avant de
 * charger son modèle de vision ; elle attend au lieu de faire décharger le Codeur. Windows seulement
 * (le chemin de la table est celui du PC de l'utilisateur).
 */
const gpuReservation =
  process.platform === 'win32'
    ? new GpuReservation({
        busy: () => (chatMissionHub?.missionComputing() ?? false) || (developerIpc?.current()?.computing() ?? false),
        what: () => 'mission de Jarvis Développeur en cours : le modèle du Codeur est chargé',
        log: (line) => console.info(line),
      })
    : null;

// Modèles gardés chauds : Jarvis Test seulement (table d'édition). Live : rien n'est créé.
const modelWarmer = edition().keepModelsWarm
  ? new ModelWarmer({
      getSettings: () => settings,
      idle: () => modelIdle.idle(),
      busy: () =>
        images.isBusy() ||
        (chatMissionHub?.missionBusy() ?? false) ||
        localLearning.status().running ||
        (developerIpc?.current()?.workInProgress() ?? false),
      mostUsedTeam: () => mostUsedTeamOf(store),
      log: (line) => console.info(line),
    })
  : null;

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
  userData: () => app.getPath('userData'),
  getSettings: () => settings,
  ...(savoirPC
    ? {
        savoir: {
          fiche: {
            count: async () => compterFiche(await savoirPC.fiche()),
            lines: async () => {
              const fiche = await savoirPC.fiche();
              return [
                ...fiche.vehicules.map((v) => `Véhicule : ${[v.marque, v.modele, v.annee, v.motorisation, v.note].filter(Boolean).join(', ')}`),
                ...fiche.machines.map((m) => `Machine : ${[m.nom, m.note].filter(Boolean).join(', ')}`),
                ...fiche.materiel.map((m) => `Matériel : ${[m.nom, m.note].filter(Boolean).join(', ')}`),
                ...fiche.projets.map((p) => `Projet : ${[p.nom, p.note].filter(Boolean).join(', ')}`),
                ...(fiche.metier ? [`Métier : ${fiche.metier}`] : []),
                ...fiche.sujets.map((sujet) => `Sujet à suivre : ${sujet}`),
              ];
            },
            wipe: () => savoirPC.effacerFiche(),
          },
          carnet: {
            count: async () => (await savoirPC.carnet()).entrees.length,
            lines: async () => (await savoirPC.carnet()).entrees.map((e) => ({ id: e.id, text: `${e.titre} → ${e.reponse}` })),
            wipe: () => savoirPC.effacerCarnet(),
          },
        },
      }
    : {}),
  personalization,
  knowledge: {
    listChunks: () => knowledge.listChunks(),
    replaceChunks: (chunks) => knowledge.replaceChunks(chunks as never),
    clearMemoryFiles: () => knowledge.clearMemoryFiles(),
  },
  conversations: {
    list: async () => (await store.list()).map((item) => ({ id: item.id, title: item.title })),
    read: async (id) => JSON.stringify((await store.get(id)) ?? {}),
    remove: (id) => store.remove(id),
    clear: () => store.clear(),
  },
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
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    overlay?.show();
    openPlayProject(projectIdFromPlayArgs(argv));
  });
  void bootstrap().catch((error: unknown) => {
    console.error(error);
    overlay?.show();
  });
}

async function bootstrap(): Promise<void> {
  app.setName(edition().productName);
  settingsFileExisted = await settingsFileExists();
  const [loaded] = await Promise.all([
    settingsFileExisted ? readSettings() : Promise.resolve(parseSettings({})),
    app.whenReady(),
  ]);
  const migrated = await vault.migrate(loaded);
  settings = migrated.memory;
  setSettingsDiskStripsSecrets(vault.encryptionAvailable());
  if (migrated.changed) await writeSettings(migrated.disk);
  await appendices.load().catch(() => undefined);
  tools = buildTools();
  await refreshRoutineCount();
  syncPrintWatch();
  if (settings.machine?.profile === 'modest' && settings.spotifyClientId.trim()) {
    void spotify.status();
  }
  // Pas attendu : la fenêtre ne patiente pas pour lire les jetons Google.
  // Profil modeste et premier lancement : Google n’est chargé qu’à l’ouverture des réglages.
  startGoogleIfAllowed();
  reservations = await readReservations(app.getPath('userData'));
  // Coupé par défaut : sans « Accès depuis le téléphone », aucun port n'est ouvert.
  void phone.init().catch((error: unknown) => console.error(error));
  // Coupé par défaut aussi : sans « Enceintes », le port 53131 reste fermé.
  void speakers.init().catch((error: unknown) => console.error(error));
  void carnet.load().catch((error: unknown) => console.error(error));
  void speakerChronoFile.readLast().then((samples) => speakerChrono.replace(samples));
  registerVoiceAssetsProtocol();
  voiceCaptureLog.append(
    `[démarrage] ${edition().productName} ${app.getVersion()} · Electron ${process.versions.electron} · Chromium ${process.versions.chrome} · ${process.platform} ${process.arch} · écoute ${settings.voice.enabled ? 'activée' : 'coupée'}`,
  );

  app.setAppUserModelId(edition().appId);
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
  overlay.browserWindow.setTitle(edition().productName);
  overlay.browserWindow.webContents.on('did-finish-load', () => {
    if (speakerWhisperHeld(settings)) {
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
  // Après la première image : le démarrage n'attend jamais Ollama.
  modelWarmer?.start();
  modelIdle.start();
  gpuReservation?.start();
  backupService?.start();
  // 5.0.64 : un raccourci déjà pris au démarrage (ou mal écrit) laissait Jarvis sans
  // porte d'entrée ; comme à l'enregistrement, on retombe sur Control+Space.
  // Test ne retombe pas dessus : ce raccourci reste à Live.
  await syncHotkey(false);
  createTray();

  // Poussé à l'interface dès qu'un état change (vérification, téléchargement,
  // progression…) : la fenêtre n'a jamais besoin de sonder l'état elle-même.
  updateManager.onStateChange((state) => {
    overlay?.browserWindow.webContents.send(IpcChannel.updateEvent, state);
  });
  updateManager.start();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) return;
    overlay?.show();
  });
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
  globalShortcut.unregisterAll();
  try {
    return globalShortcut.register(accelerator, () => overlay?.toggle());
  } catch {
    return false;
  }
}

/** Live : même repli qu'avant (Control+Space). Test : rien si la fonction est coupée, pas de repli. */
async function syncHotkey(persistFallback: boolean): Promise<void> {
  const current = edition();
  const wanted = hotkeyToRegister(current, settings.hotkey, reservedAllows(current, reservations, 'shortcut'));
  if (!wanted) {
    globalShortcut.unregisterAll();
    return;
  }
  if (registerHotkey(wanted)) return;
  const fallback = hotkeyFallback(current, wanted);
  if (!fallback) return;
  console.warn(`[jarvis] raccourci « ${wanted} » refusé par le système : ${fallback}`);
  registerHotkey(fallback);
  if (!persistFallback || settings.hotkey === fallback) return;
  settings = parseSettings({ ...settings, hotkey: fallback }, settings);
  await writeSettings(settings);
}

const RESERVED_NAMES: readonly ReservedFunction[] = ['wakeWord', 'speaker', 'phone', 'shortcut'];

function editionView(): {
  id: 'live' | 'test';
  productName: string;
  badge: { label: string; color: string } | null;
  phrase: string;
  held: Record<ReservedFunction, boolean>;
} {
  const current = edition();
  return {
    id: current.id,
    productName: current.productName,
    badge: current.badge,
    phrase: current.reservedPhrase,
    held: {
      wakeWord: reservedHeld(current, reservations, 'wakeWord'),
      speaker: reservedHeld(current, reservations, 'speaker'),
      phone: reservedHeld(current, reservations, 'phone'),
      shortcut: reservedHeld(current, reservations, 'shortcut'),
    },
  };
}

async function claimReserved(name: unknown): Promise<{
  ok: boolean;
  sentence?: string;
  state: ReturnType<typeof editionView>;
  settings?: Settings;
}> {
  if (typeof name !== 'string' || !RESERVED_NAMES.includes(name as ReservedFunction)) {
    return { ok: false, sentence: 'Fonction inconnue.', state: editionView() };
  }
  const fn = name as ReservedFunction;
  const current = edition();
  if (!reservedHeld(current, reservations, fn)) {
    return { ok: true, state: editionView(), settings: settingsForWindow() };
  }
  if (fn === 'speaker' || fn === 'phone') {
    const port = fn === 'speaker' ? current.ports.speaker : current.ports.phone;
    const free = await portIsFree(port, fn === 'phone' ? '127.0.0.1' : undefined);
    if (!free) return { ok: false, sentence: portTakenSentence(port), state: editionView() };
  }
  if (fn === 'shortcut' && !registerHotkey(current.shortcut)) {
    return { ok: false, sentence: shortcutTakenSentence(), state: editionView() };
  }
  reservations = grantReservation(reservations, fn);
  await writeReservations(app.getPath('userData'), reservations);
  if (fn === 'speaker') await speakers.setEnabled(true);
  if (fn === 'phone') await phone.setEnabled(true);
  if (fn === 'wakeWord') {
    settings = parseSettings({ ...settings, voice: { ...settings.voice, enabled: true } }, settings);
    await writeSettings(settings);
  }
  if (fn === 'shortcut' && settings.hotkey === 'Control+Space') {
    settings = parseSettings({ ...settings, hotkey: current.shortcut }, settings);
    await writeSettings(settings);
  }
  return { ok: true, state: editionView(), settings: settingsForWindow() };
}

function createTray(): void {
  const icon = nativeImage.createFromPath(join(__dirname, '../../resources/tray.png'));
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip(edition().productName);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `Ouvrir ${edition().productName}`, click: () => overlay?.show() },
      { type: 'separator' },
      { label: 'Quitter', click: () => app.quit() },
    ]),
  );
  tray.on('click', () => overlay?.toggle());
}

function registerIpc(): void {
  localLearning.registerIpc(ipcMain);
  // Holo desk (Jarvis Test). Dans Live : indisponible, rien ne s'ouvre.
  if (holoFenetre) holoFenetre.brancher(ipcMain, () => overlay?.browserWindow.webContents ?? null);
  else {
    ipcMain.handle(IpcChannel.holoDisponible, () => ({ existe: false, actif: false }));
    ipcMain.handle(IpcChannel.holoOuvrir, () => ({ ok: false, raison: 'Le Holo desk n’existe pas dans cette édition.' }));
  }
  ipcMain.handle(IpcChannel.printerTest, async () => {
    try {
      const printer = new MoonrakerClient(settings.printer?.baseUrl ?? '', settings.printer?.apiKey ?? '');
      return { ok: true, text: formatPrintStatus(await printer.status()) };
    } catch (error) {
      return { ok: false, text: error instanceof Error ? error.message : 'Imprimante injoignable.' };
    }
  });
  ipcMain.handle(IpcChannel.routinesList, () => routineBook.list());
  ipcMain.handle(IpcChannel.routinesSave, async (_event, raw: unknown) => {
    const routine = raw && typeof raw === 'object' ? (raw as { name?: unknown; steps?: unknown }) : {};
    if (typeof routine.name !== 'string' || !Array.isArray(routine.steps)) return routineBook.list();
    await routineBook.save({ name: routine.name, steps: routine.steps as RoutineStep[] });
    await refreshRoutineCount();
    return routineBook.list();
  });
  ipcMain.handle(IpcChannel.notesList, () => notesBook.list());
  ipcMain.handle(IpcChannel.notesCheck, (_event, query: unknown) => notesBook.check(typeof query === 'string' ? query : ''));
  ipcMain.handle(IpcChannel.notesErase, (_event, query: unknown) => notesBook.erase(typeof query === 'string' ? query : ''));
  ipcMain.handle(IpcChannel.carnetGet, () => carnet.view());
  ipcMain.handle(IpcChannel.carnetSet, (_event, patch: unknown) => {
    const record = patch && typeof patch === 'object' ? (patch as Record<string, unknown>) : {};
    return carnet
      .updateSettings({
        ...(typeof record.enabled === 'boolean' ? { enabled: record.enabled } : {}),
        ...(typeof record.fenetrePremierMotMs === 'number' ? { fenetrePremierMotMs: record.fenetrePremierMotMs } : {}),
        ...(typeof record.enceintePremierSonMs === 'number' ? { enceintePremierSonMs: record.enceintePremierSonMs } : {}),
      })
      .then(() => carnet.view());
  });
  ipcMain.handle(IpcChannel.carnetDismiss, (_event, ids: unknown) => {
    const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    return carnet.dismiss(list).then(() => carnet.view());
  });
  ipcMain.handle(IpcChannel.carnetAnnotate, (_event, ids: unknown, patch: unknown) => {
    const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    const record = patch && typeof patch === 'object' ? (patch as Record<string, unknown>) : {};
    const category = record.category;
    return carnet
      .annotate(list, {
        ...(typeof record.expected === 'string' ? { expected: record.expected } : {}),
        ...(category === 'regle' || category === 'bogue' || category === 'modele' || category === 'materiel' || category === 'pas-grave'
          ? { category }
          : {}),
      })
      .then(() => carnet.view());
  });
  ipcMain.handle(IpcChannel.carnetSundaySeen, (_event, day: unknown) => {
    if (typeof day !== 'string') return;
    return carnet.acknowledgeSunday(day);
  });
  ipcMain.handle(IpcChannel.carnetThumb, (_event, input: unknown) => {
    const record = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
    if (typeof record.conversationId !== 'string' || typeof record.replyText !== 'string') return;
    return carnet.thumb({
      conversationId: record.conversationId,
      userText: typeof record.userText === 'string' ? record.userText : '',
      replyText: record.replyText,
    });
  });
  ipcMain.handle(IpcChannel.carnetPrepare, () =>
    carnet.prepare(app.getPath('documents'), (path) => {
      void shell.showItemInFolder(path);
    }),
  );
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
      await session.send(event.sender, { ...input, attachments: sanitizeAttachments(input.attachments) });
    } finally {
      chatActivity.end();
    }
  });
  // Les yeux (Jarvis Test) : la fenêtre lit une photo gardée en mémoire, par sa référence seulement.
  ipcMain.handle(IpcChannel.yeuxPhoto, (_event, photoId: unknown) => {
    if (!yeuxPC || typeof photoId !== 'string' || !/^[0-9a-f-]{36}$/.test(photoId)) return { ok: false, error: 'Photo refusée.' };
    const photo = yeuxPC.photos.lire(photoId);
    if (!photo) return { ok: false, error: 'Photo plus disponible (elle n’est gardée que 30 minutes, en mémoire).' };
    return { ok: true, type: photo.type, data: photo.octets, prisA: photo.prisA };
  });
  ipcMain.handle(IpcChannel.yeuxDisponible, () => Boolean(yeuxPC?.disponible()));
  const idOeil = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{1,39}$/.test(id);
  ipcMain.handle(IpcChannel.yeuxListe, () => (yeuxPC ? yeuxPC.yeux() : []));
  ipcMain.handle(IpcChannel.yeuxVue, (_event, id: unknown) =>
    yeuxPC && idOeil(id) ? yeuxPC.vue(id) : { ok: false, error: 'Les yeux sont coupés.' },
  );
  ipcMain.handle(IpcChannel.yeuxAllumer, (_event, id: unknown, allume: unknown) =>
    yeuxPC && idOeil(id) && typeof allume === 'boolean' ? yeuxPC.allumer(id, allume) : { ok: false, error: 'Refusé.' },
  );
  ipcMain.handle(IpcChannel.yeuxRegler, (_event, id: unknown, reglage: unknown) => {
    if (!yeuxPC || !idOeil(id) || !reglage || typeof reglage !== 'object') return { ok: false, error: 'Refusé.' };
    const { piece, camera } = reglage as { piece?: unknown; camera?: unknown };
    if (piece !== undefined && (typeof piece !== 'string' || piece.length > 40)) return { ok: false, error: 'Refusé.' };
    if (camera !== undefined && (typeof camera !== 'string' || camera.length > 200)) return { ok: false, error: 'Refusé.' };
    return yeuxPC.regler(id, {
      ...(typeof piece === 'string' ? { piece } : {}),
      ...(typeof camera === 'string' ? { camera } : {}),
    });
  });
  ipcMain.handle(IpcChannel.yeuxWebcams, () => (yeuxPC ? yeuxPC.webcams() : []));
  ipcMain.handle(IpcChannel.yeuxAjouterWebcam, (_event, appareil: unknown, piece: unknown) =>
    yeuxPC && typeof appareil === 'string' && appareil.length > 0 && appareil.length <= 200 && typeof piece === 'string' && piece.length <= 40
      ? yeuxPC.ajouterWebcam(appareil, piece)
      : { ok: false, error: 'Refusé.' },
  );
  ipcMain.handle(IpcChannel.yeuxBrancher, (_event, id: unknown, adresse: unknown, jeton: unknown) =>
    yeuxPC && idOeil(id) && typeof adresse === 'string' && adresse.length <= 200 && typeof jeton === 'string' && jeton.length <= 512
      ? yeuxPC.brancher(id, adresse.trim(), jeton.trim())
      : { ok: false, error: 'Refusé.' },
  );
  ipcMain.handle(IpcChannel.yeuxGarder, (_event, photoId: unknown) => {
    if (!yeuxPC || typeof photoId !== 'string' || !/^[0-9a-f-]{36}$/.test(photoId)) return { ok: false, error: 'Photo refusée.' };
    return yeuxPC.garder(photoId);
  });

  // Atelier 3D (Jarvis Test) : la fenêtre ne lit que les fichiers des pièces de l'atelier.
  ipcMain.handle(IpcChannel.atelierFichier, async (_event, dossier: unknown, fichier: unknown) => {
    if (!edition().atelier || typeof dossier !== 'string' || typeof fichier !== 'string') return { ok: false, error: 'Fichier refusé.' };
    try {
      return { ok: true, data: await lireFichierAtelier(dossier, fichier) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
  ipcMain.handle(IpcChannel.atelierOuvrirDossier, async (_event, dossier: unknown) => {
    const chemin = edition().atelier && typeof dossier === 'string' ? dossierAtelier(dossier) : null;
    if (!chemin) return { ok: false, error: 'Dossier refusé.' };
    const error = await shell.openPath(chemin);
    return error ? { ok: false, error } : { ok: true };
  });
  // Module images : l'interface ne peut ouvrir que les fichiers du dossier des images de Jarvis.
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
  ipcMain.handle(IpcChannel.editionState, () => editionView());
  ipcMain.handle(IpcChannel.editionClaim, (_event, name: unknown) => claimReserved(name));
  ipcMain.handle(IpcChannel.editionCopyOffer, async () => {
    if (edition().id !== 'test') return { ask: false };
    const disk = await readEditionDisk(app.getPath('userData'));
    return { ask: disk.copyAsked !== true };
  });
  ipcMain.handle(IpcChannel.editionCopy, async (_event, choice: unknown) => {
    if (edition().id !== 'test') {
      return { ok: false, sentence: 'Jarvis Live ne copie pas ses propres réglages.', guide: null };
    }
    const userData = app.getPath('userData');
    if (choice === 'empty') {
      await markCopyAsked(userData);
      return { ok: true, sentence: 'Jarvis Test part de zéro.', guide: null };
    }
    if (choice !== 'yes') return { ok: false, sentence: 'Choix inconnu.', guide: null };
    try {
      const report = await copyInstalledLive(userData);
      await markCopyAsked(userData);
      const sentence =
        report.copied.length === 0
          ? 'Je n’ai pas trouvé de réglages dans Jarvis Live.'
          : report.secrets === 'reconnect'
            ? 'Réglages copiés. Jarvis Test va redémarrer.'
            : 'Réglages copiés depuis Jarvis Live. Jarvis Test va redémarrer.';
      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 700);
      return { ok: true, sentence, guide: report.guide };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, sentence: message, guide: null };
    }
  });
  ipcMain.handle(IpcChannel.settingsSet, async (_event, patch: Partial<Settings>) => {
    const edited = applySecretEdit(settings, patch, await vault.load(), vault.encryptionAvailable());
    const next = edited.settings;
    if (vault.encryptionAvailable()) await vault.save(edited.secrets);
    const hotkeyChanged = next.hotkey !== settings.hotkey;
    settings = next;
    await writeSettings(edited.disk);

    overlay?.setHideOnBlur(!settings.stayVisibleOnBlur && !isDev);
    if (hotkeyChanged) await syncHotkey(true);
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin });
    }

    syncPrintWatch();
    if (speakerWhisperHeld(settings)) overlay?.browserWindow.webContents.send(IpcChannel.speakerHoldWhisper);
    if (speakerStaysAwake(settings) || speakerWarmupEnabled(settings)) void warmSpeakerSide();
    return { settings: settingsForWindow(), status: session.status() };
  });

  const persistSettings = async (next: Settings): Promise<{ settings: Settings; status: RuntimeStatus }> => {
    const hotkeyChanged = next.hotkey !== settings.hotkey;
    settings = parseSettings(next, settings);
    await writeSettings(settings);
    overlay?.setHideOnBlur(!settings.stayVisibleOnBlur && !isDev);
    if (hotkeyChanged) await syncHotkey(true);
    if (app.isPackaged) {
      app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin });
    }
    syncPrintWatch();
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
  ipcMain.handle(IpcChannel.knowErase, async (_event, id: string, conversationId?: string) => {
    if (!isKnowCategoryId(id)) throw new Error('Catégorie inconnue.');
    await privacy.erase(id, conversationId);
    return privacy.summary();
  });
  ipcMain.handle(IpcChannel.knowEraseAll, async () => {
    await privacy.eraseAll();
    return privacy.summary();
  });

  // « L'assistant qui sait » (Jarvis Test) : la fiche, le carnet, les documents. Dans Live, rien.
  ipcMain.handle(IpcChannel.savoirEtat, async (): Promise<SavoirEtatVue> => {
    if (!savoirPC) return { disponible: false, fiche: ficheVide(), documents: [], compteur: null, cleClaude: false };
    return {
      disponible: true,
      fiche: await savoirPC.fiche(),
      documents: (await savoirPC.documents()).documents,
      compteur: await savoirPC.compteur().catch(() => null),
      cleClaude: Boolean(settings.developer.renfort?.apiKey?.trim()),
    };
  });
  ipcMain.handle(IpcChannel.savoirFiche, (_event, fiche: unknown) => savoirPC?.ecrireFiche(fiche) ?? { ok: false, raisons: ['Réservé à Jarvis Test.'] });
  ipcMain.handle(IpcChannel.savoirCarnet, async () => (savoirPC ? (await savoirPC.carnet()).entrees : []));
  ipcMain.handle(IpcChannel.savoirRetour, async (_event, id: unknown, retour: unknown, conversationId: unknown) => {
    if (!savoirPC || typeof id !== 'string') return [];
    const valeur = retour === 'marche' || retour === 'faux' ? retour : null;
    return (await savoirPC.retour(id, valeur, typeof conversationId === 'string' ? conversationId : '')).entrees;
  });
  ipcMain.handle(IpcChannel.savoirCorriger, async (_event, id: unknown, reponse: unknown) =>
    savoirPC && typeof id === 'string' && typeof reponse === 'string' ? (await savoirPC.corriger(id, reponse.slice(0, 2000))).entrees : [],
  );
  ipcMain.handle(IpcChannel.savoirSupprimer, async (_event, id: unknown) => (savoirPC && typeof id === 'string' ? (await savoirPC.supprimer(id)).entrees : []));
  ipcMain.handle(IpcChannel.savoirExporter, async () => {
    if (!savoirPC) return { ok: false, error: 'Réservé à Jarvis Test.' };
    const picked = await dialog.showSaveDialog({ defaultPath: 'jarvis-carnet-de-reponses.md', filters: [{ name: 'Texte', extensions: ['md', 'txt'] }] });
    if (picked.canceled || !picked.filePath) return { ok: false, error: 'Export annulé.' };
    await writeFile(picked.filePath, await savoirPC.exporter(), 'utf8');
    return { ok: true };
  });
  ipcMain.handle(IpcChannel.savoirDocumentAjouter, async (_event, elementId: unknown, dossier: unknown) => {
    if (!savoirPC) return { messages: ['Réservé à Jarvis Test.'], documents: [] };
    // Le choix du fichier se fait ici : la fenêtre n'envoie jamais de chemin.
    const picked = await dialog.showOpenDialog(
      dossier === true
        ? { properties: ['openDirectory'] }
        : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Documents', extensions: ['pdf', 'txt', 'md'] }] },
    );
    let chemins = picked.canceled ? [] : picked.filePaths;
    if (dossier === true && chemins[0]) {
      const base = chemins[0];
      chemins = (await readdir(base).catch(() => [] as string[])).filter((nom) => /\.(?:pdf|txt|md)$/i.test(nom)).slice(0, 20).map((nom) => join(base, nom));
    }
    const messages: string[] = [];
    if (chemins.length === 0) messages.push(picked.canceled ? 'Rien n’a été choisi.' : 'Aucun PDF ni fichier texte dans ce dossier.');
    for (const chemin of chemins) {
      // La carte de confirmation de l'outil : une boîte de Windows, avec la phrase exacte de l'outil.
      const r = await savoirPC.ajouterDocument(chemin, typeof elementId === 'string' && elementId ? elementId : null, async (resume) => {
        const choix = await dialog.showMessageBox({ type: 'question', buttons: ['Refuser', 'Autoriser'], defaultId: 0, cancelId: 0, title: 'Jarvis', message: resume, detail: chemin });
        return choix.response === 1;
      });
      messages.push(r.message);
    }
    return { messages, documents: (await savoirPC.documents()).documents };
  });
  ipcMain.handle(IpcChannel.savoirDocumentRetirer, async (_event, id: unknown) =>
    savoirPC && typeof id === 'string' ? (await savoirPC.retirerDocument(id)).documents : [],
  );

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
  ipcMain.handle(IpcChannel.historyRemove, (_event, id: string) => store.remove(id));
  ipcMain.handle(IpcChannel.historyClear, () => store.clear());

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
  ipcMain.handle(IpcChannel.systemSnapshot, () => readMachineSnapshot(app.getVersion()));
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
  ipcMain.on(IpcChannel.voiceSpeechStarted, (event) => {
    if (!fromMainWindow(event)) return;
    void voiceStarts?.sound('fenetre').catch(() => undefined);
  });
  ipcMain.on(IpcChannel.listeningLevel, (event, level: unknown) => {
    if (!fromMainWindow(event)) return;
    if (typeof level === 'number' && Number.isFinite(level)) listeningIndicator?.setLevel(level);
  });

  // Appendices (Jarvis Test seulement). Dans Live, le service répond « non permis » et ne fait rien.
  ipcMain.handle(IpcChannel.appendicesStatus, (_event, refresh: unknown) =>
    refresh === true ? appendices.refresh() : appendices.status(),
  );
  ipcMain.handle(IpcChannel.appendicesSetEnabled, (_event, enabled: unknown) => appendices.setEnabled(enabled === true));
  ipcMain.handle(IpcChannel.appendicesAdd, async (_event, input: unknown) => {
    const data = input && typeof input === 'object' ? (input as { baseUrl?: unknown; token?: unknown }) : {};
    const baseUrl = typeof data.baseUrl === 'string' ? data.baseUrl.slice(0, 200) : '';
    const token = typeof data.token === 'string' ? data.token.slice(0, 512) : '';
    const result = await appendices.add({ baseUrl, token });
    return result.ok ? { ok: true, status: appendices.status() } : { ok: false, sentence: result.sentence, status: appendices.status() };
  });
  ipcMain.handle(IpcChannel.appendicesRemove, (_event, id: unknown) =>
    typeof id === 'string' ? appendices.remove(id.slice(0, 60)) : appendices.status(),
  );
  ipcMain.handle(IpcChannel.appendicesStopAll, async () => {
    const sentence = (await stopAllReply?.({ text: 'arrête tout' }).catch(() => null)) ?? '';
    return { sentence, status: await appendices.refresh() };
  });
  ipcMain.handle(IpcChannel.phoneStatus, () => phone.status());
  ipcMain.handle(IpcChannel.phoneSetEnabled, (_event, enabled: unknown) => phone.setEnabled(enabled === true));
  ipcMain.handle(IpcChannel.phoneStartPairing, () => phone.startPairing());
  ipcMain.handle(IpcChannel.phoneCancelPairing, () => phone.cancelPairing());
  ipcMain.handle(IpcChannel.speakerStatus, () => speakers.status());
  ipcMain.handle(IpcChannel.speakerSetEnabled, async (_event, enabled: unknown) => {
    const status = await speakers.setEnabled(enabled === true);
    if (status.running) void warmSpeakerSide();
    if (speakerWhisperHeld(settings)) overlay?.browserWindow.webContents.send(IpcChannel.speakerHoldWhisper);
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
  ipcMain.handle(IpcChannel.updateCheck, () => updateManager.checkNow());
  ipcMain.handle(IpcChannel.updateInstall, () => updateManager.quitAndInstall());

  // Jarvis Développeur : session séparée du chat, créée seulement si le mode est activé.
  developerIpc = registerDeveloperIpc(ipcMain, {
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
      void facileCoordinator?.onDeveloperState(state);
    },
    registry,
    searchRegistry,
    userDataPath: () => app.getPath('userData'),
    chat: chatActivity,
    learningRecall: async (query) =>
      coderLearningPrompt(await knowledge.relevantLearning(query, 4), {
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
    easyDeveloper: () => edition().easyDeveloper === true,
  });
  // Développeur facile : Jarvis Test seulement (table d'édition). Live n'en a pas.
  facileCoordinator = edition().easyDeveloper
    ? new FacileCoordinator({
        developer: () => developerIpc?.ensure() ?? null,
        search: async (query) => {
          const outcome = await tools.execute(
            { id: randomId(), name: 'web_search', arguments: { query, limit: 5 } },
            { requestConfirmation: async () => false },
          );
          void auditLog.append(buildAuditEntry(outcome)).catch(() => undefined);
          if (outcome.status !== 'ok') return null;
          const results = (outcome.data as { results?: FacileHit[] } | undefined)?.results;
          return Array.isArray(results) ? results : [];
        },
        store,
        pushEvent: pushChatEvent,
        openExternal: (url) => shell.openExternal(url),
        // Étape 3 : la liste des applis et le registre des dépenses chez Claude, hors des réglages.
        apps: facileAppsStore(app.getPath('userData')),
        renfort: {
          settings: () => {
            const r = settings.developer.renfort;
            return {
              enabled: settings.developer.enabled && r?.enabled === true,
              apiKey: r?.apiKey ?? '',
              caps: renfortCaps(r),
              ...(r?.usdToEur !== undefined ? { usdToEur: r.usdToEur } : {}),
            };
          },
          ledger: renfortLedgerStore(app.getPath('userData')),
          caller: (apiKey) => callClaude(fetch, apiKey),
          readFiles: readProjectFiles,
        },
      })
    : null;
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
    missionWorktree: () => developerIpc?.current()?.state().codeTask?.worktreePath ?? null,
    facile: () => facileCoordinator,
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
  void phone.stop();
  void speakers.stop();
  void piper.stop();
  // Un Forge lancé par Jarvis ne survit pas à Jarvis (un Forge lancé par l'utilisateur n'est pas touché).
  void images.shutdown();
  modelWarmer?.stop();
  void gpuReservation?.stop();
  updateManager.stop();
  // Jarvis fermé : ses modèles ne restent pas chargés derrière lui. La demande est attendue (borné à
  // quelques secondes), puis Jarvis quitte : avant, le processus s'arrêtait entre la liste des modèles
  // et la demande de déchargement.
  modelIdle.stop();
  void releaseBeforeQuit(() => modelIdle.releaseNow()).finally(() => app.quit());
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
