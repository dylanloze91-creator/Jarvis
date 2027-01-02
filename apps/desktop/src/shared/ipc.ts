import type {
  AuditEntry,
  ChatDevice,
  ChatMessage,
  ChatMissionEnvelope,
  ChatPlan,
  Conversation,
  ConversationRecap,
  ConversationSummary,
  FormulairePrise,
  GoogleAccessMode,
  GoogleServiceAccess,
  MarketDataProviderDescriptor,
  OllamaDiagnosticResult,
  OllamaStatusResult,
  PersonalizationProfile,
  KnowledgeStats,
  LearningMetrics,
  LearningRecord,
  SkillTrainRow,
  ProviderDescriptor,
  ReglageOutil,
  RiskLevel,
  SearchProviderDescriptor,
  Settings,
  SpeakerChronoView,
  HealthReport,
  QuestionnaireState,
  GeocodingPlace,
  ToolCategory,
  UpdateFailureKind,
  WakeSampleSource,
  WakeStatKind,
  WakeStatsSummary,
  WakeVerifierModel,
  ControleFiche,
  EntreeCarnet,
  FicheMonde,
  Rate,
  TacheRate,
  ResultatExamen,
  RoleModele,
} from '@jarvis/core';
import type { LocalLearningRuntimeStatus } from '@jarvis/core';
import type { AtelierEtat, VideoJointe } from '@jarvis/core';
import type { ImportLine, PenseBeteAction, PenseBeteSnapshot, RecipeAction, RecipeView, ReminderKind, RetainedAction, RetainedView } from '@jarvis/core';
import type { DirectProjectDefaults, ImageFormat, ImageProject } from '@jarvis/core';
import type { DeveloperApi } from './developerIpc.js';

/** Carte 14 : les examens gardés, celui qui passe, et ce qu'il faut dire (arrêté, refusé). */
export interface EtatExamen {
  examens: ResultatExamen[];
  enCours: { modele: string; texte: string } | null;
  dit: string | null;
  /** Le modèle d'avant, par rôle : pour y revenir d'un clic. */
  avant: Partial<Record<RoleModele, string>>;
}

/** Exemple étiqueté envoyé au main : caractéristiques + extrait de 2 s (aucun extrait pour un fond sonore). */
export interface WakeLearningSampleInput {
  id: string;
  label: 'positive' | 'negative';
  source: WakeSampleSource;
  features: number[];
  clip?: Float32Array;
}

export interface WakeLearningStatus {
  positives: number;
  negatives: number;
  clips: number;
  clipBytes: number;
  enrollment: number;
  maxClips: number;
  maxClipBytes: number;
  stats: WakeStatsSummary;
  model: {
    trainedAt: number;
    positives: number;
    negatives: number;
    vetoEnabled: boolean;
    vetoThreshold: number;
    rescueThreshold: number | null;
    cvRecall: number;
    cvRejection: number;
  } | null;
}

/** Captation de la commande après un réveil : pour l'orbe et le petit indicateur hors fenêtre. */
export interface ListeningIndicatorState {
  active: boolean;
}

import { HoloCanal } from './holoCanaux';

/** Carte 11b : les ratés réunis, et ceux pas encore rangés. */
export interface VueRates {
  taches: (TacheRate & { rates: Rate[] })[];
  seuls: Rate[];
}

/** Ce que l'utilisateur fait d'une réponse du carnet. */
export type CarnetAction =
  | { kind: 'retour'; id: string; retour: 'marche' | 'faux' | null }
  | { kind: 'corriger'; id: string; texte: string }
  | { kind: 'supprimer'; id: string };

export const IpcChannel = {
  chatSend: 'chat:send',
  /** Atelier 3D : fichier d'une pièce (STL de l'écran 3D), et son dossier. */
  atelierFichier: 'atelier:fichier',
  atelierOuvrirDossier: 'atelier:ouvrir-dossier',
  /** Holo desk (Jarvis d'essai) : voir `holoCanaux.ts`. */
  ...HoloCanal,
  chatCancel: 'chat:cancel',
  chatEvent: 'chat:event',
  confirmRespond: 'chat:confirm-respond',
  chatMissionLaunch: 'chat:mission-launch',
  chatMissionDecline: 'chat:mission-decline',
  chatMissionSetProject: 'chat:mission-set-project',
  chatMissionPatchProposal: 'chat:mission-patch-proposal',
  chatMissionOpenFolder: 'chat:mission-open-folder',
  chatMissionReload: 'chat:mission-reload',
  orchestraValidateTeam: 'orchestra:validate-team',
  orchestraRouterScore: 'orchestra:router-score',
  orchestraGpuSplitStatus: 'orchestra:gpu-split-status',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  /** Les réglages ont été changés ailleurs que dans la fenêtre (onglet Réglages du téléphone). */
  settingsChanged: 'settings:changed',
  settingsProviders: 'settings:providers',
  settingsSearchProviders: 'settings:search-providers',
  settingsMarketDataProviders: 'settings:market-data-providers',
  settingsOllamaStatus: 'settings:ollama-status',
  settingsOllamaTest: 'settings:ollama-test',
  settingsSpotifyStatus: 'settings:spotify-status',
  settingsSpotifyConnect: 'settings:spotify-connect',
  settingsSpotifyDisconnect: 'settings:spotify-disconnect',
  settingsSpotifyListDevices: 'settings:spotify-list-devices',
  settingsSiteBlockStatus: 'settings:siteblock-status',
  settingsRoverStatus: 'settings:rover-status',
  settingsImagesStatus: 'settings:images-status',
  imagesOpen: 'images:open',
  /** Les yeux : allumés ou non, et une photo gardée en mémoire, par sa référence. */
  yeuxActif: 'yeux:actif',
  yeuxPhoto: 'yeux:photo',
  yeuxWebcams: 'yeux:webcams',
  imagesDirectCatalog: 'images:direct-catalog',
  imagesDirectGenerate: 'images:direct-generate',
  imagesDirectCancel: 'images:direct-cancel',
  imagesDirectPanel: 'images:direct-panel',
  imagesDirectEvent: 'images:direct-event',
  settingsGeocodeSearch: 'settings:geocode-search',
  settingsGoogleStatus: 'settings:google-status',
  settingsGoogleConnect: 'settings:google-connect',
  settingsGoogleCancel: 'settings:google-cancel',
  settingsGoogleDisconnect: 'settings:google-disconnect',
  settingsPersonalizationGet: 'settings:personalization-get',
  settingsPersonalizationReset: 'settings:personalization-reset',
  settingsKnowledgeStats: 'settings:knowledge-stats',
  settingsKnowledgeClear: 'settings:knowledge-clear',
  historyList: 'history:list',
  historyGet: 'history:get',
  historyRemove: 'history:remove',
  historyClear: 'history:clear',
  historyRecap: 'history:recap',
  historyRecapClear: 'history:recap-clear',
  toolsList: 'tools:list',
  auditList: 'audit:list',
  auditClear: 'audit:clear',
  windowHide: 'window:hide',
  windowResize: 'window:resize',
  windowSetChrome: 'window:set-chrome',
  windowIsVisible: 'window:is-visible',
  windowShown: 'window:shown',
  systemSnapshot: 'system:snapshot',
  systemCopyText: 'system:copy-text',
  voiceTranscribe: 'voice:transcribe',
  voiceSpeak: 'voice:speak',
  voicePiperSpeak: 'voice:piper-speak',
  voicePiperStatus: 'voice:piper-status',
  voiceAssetsReport: 'voice:assets-report',
  voiceCopyReport: 'voice:copy-report',
  voiceCaptureLog: 'voice:capture-log',
  voiceOpenMicrophonePrivacy: 'voice:open-microphone-privacy',
  wakeLearningStatus: 'wake-learning:status',
  wakeLearningAddSample: 'wake-learning:add-sample',
  wakeLearningStats: 'wake-learning:stats',
  wakeLearningModel: 'wake-learning:model',
  wakeLearningRetrain: 'wake-learning:retrain',
  wakeLearningClear: 'wake-learning:clear',
  wakeLearningReset: 'wake-learning:reset',
  localLearningStatus: 'local-learning:status',
  localLearningEvent: 'local-learning:event',
  localLearningSnapshot: 'local-learning:snapshot',
  localLearningTrain: 'local-learning:train',
  localLearningRollback: 'local-learning:rollback',
  localLearningSetStatus: 'local-learning:set-status',
  localLearningCorrect: 'local-learning:correct',
  localLearningRestore: 'local-learning:restore',
  localLearningExportSkills: 'local-learning:export-skills',
  localLearningRemove: 'local-learning:remove',
  listeningIndicator: 'listening:indicator',
  listeningLevel: 'listening:level',
  youtubeTranscribe: 'youtube:transcribe-audio',
  youtubeTranscribeProgress: 'youtube:transcribe-progress',
  youtubeTranscribeResult: 'youtube:transcribe-result',
  updateGetState: 'update:get-state',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateEvent: 'update:event',
  machineStatus: 'machine:status',
  machineAnalyze: 'machine:analyze',
  machinePull: 'machine:pull',
  machinePullCancel: 'machine:pull-cancel',
  machinePullEvent: 'machine:pull-event',
  machineApply: 'machine:apply',
  questionnaireGet: 'questionnaire:get',
  questionnaireSet: 'questionnaire:set',
  questionnaireApply: 'questionnaire:apply',
  questionnaireRestore: 'questionnaire:restore',
  phoneStatus: 'phone:status',
  phoneSetEnabled: 'phone:set-enabled',
  phoneStartPairing: 'phone:start-pairing',
  phoneCancelPairing: 'phone:cancel-pairing',
  phoneRevoke: 'phone:revoke',
  phoneEvent: 'phone:event',
  /** Lot 5a — discussion commune au PC, au téléphone et aux enceintes. */
  discussionState: 'discussion:state',
  discussionNew: 'discussion:new',
  discussionChanged: 'discussion:changed',
  /** Lot 5b — ce que Jarvis a retenu tout seul. */
  memoryGet: 'memory:get',
  memoryAct: 'memory:act',
  memoryRetained: 'memory:retained',
  recipesGet: 'recipes:get',
  recipesAct: 'recipes:act',
  bandeauEnregistrer: 'bandeau:enregistrer',
  bandeauDossier: 'bandeau:dossier',
  pensebeteGet: 'pensebete:get',
  pensebeteAct: 'pensebete:act',
  pensebeteNote: 'pensebete:note',
  pensebeteOpenNotes: 'pensebete:open-notes',
  pensebeteChanged: 'pensebete:changed',
  pensebeteAnnounce: 'pensebete:announce',
  /** Lot 6 — prendre les devants. */
  initiativeGet: 'initiative:get',
  initiativeSetMode: 'initiative:set-mode',
  initiativeClaim: 'initiative:claim',
  initiativeTestNtfy: 'initiative:test-ntfy',
  initiativeUsePrinter: 'initiative:use-printer-address',
  initiativeChanged: 'initiative:changed',
  initiativeVoice: 'initiative:voice',
  /** Lot 4 — les lumières du bureau. */
  maisonLights: 'maison:lights',
  maisonBlink: 'maison:blink',
  maisonRename: 'maison:rename',
  maisonForget: 'maison:forget',
  prisesListe: 'prises:liste',
  prisesAjouter: 'prises:ajouter',
  prisesRegler: 'prises:regler',
  prisesAccepter: 'prises:accepter',
  prisesActiver: 'prises:activer',
  prisesRetirer: 'prises:retirer',
  prisesEssayer: 'prises:essayer',
  speakerStatus: 'speaker:status',
  speakerSetEnabled: 'speaker:set-enabled',
  speakerAdd: 'speaker:add',
  speakerRemove: 'speaker:remove',
  speakerBeginInstall: 'speaker:begin-install',
  speakerCommitInstall: 'speaker:commit-install',
  speakerAbandonInstall: 'speaker:abandon-install',
  speakerPorts: 'speaker:ports',
  speakerPickPort: 'speaker:pick-port',
  speakerFirmware: 'speaker:firmware',
  speakerEvent: 'speaker:event',
  speakerTranscribeRequest: 'speaker:transcribe-request',
  speakerTranscribeResult: 'speaker:transcribe-result',
  speakerShowConversation: 'speaker:show-conversation',
  speakerChrono: 'speaker:chrono',
  speakerChronoReset: 'speaker:chrono-reset',
  speakerHoldWhisper: 'speaker:hold-whisper',
  speakerNetStatus: 'speaker:net-status',
  speakerRepair: 'speaker:repair',
  speakerMakePrivate: 'speaker:make-private',
  speakerSignal: 'speaker:signal',
  speakerRename: 'speaker:rename',
  healthCurrent: 'health:current',
  healthRefresh: 'health:refresh',
  healthEvent: 'health:event',
  backupState: 'backup:state',
  backupNow: 'backup:now',
  backupList: 'backup:list',
  backupPick: 'backup:pick',
  backupRestore: 'backup:restore',
  knowSummary: 'know:summary',
  knowView: 'know:view',
  knowExport: 'know:export',
  savoirGet: 'savoir:get',
  savoirFiche: 'savoir:fiche',
  savoirAct: 'savoir:act',
  modelesExamen: 'modeles:examen',
  modelesExaminer: 'modeles:examiner',
  modelesArreter: 'modeles:arreter',
  modelesChoisir: 'modeles:choisir',
  modelesRevenir: 'modeles:revenir',
  ratesVue: 'rates:vue',
  ratesFaux: 'rates:faux',
  ratesEffacer: 'rates:effacer',
  knowImportOpen: 'know:import-open',
  knowImportMe: 'know:import-me',
  knowImportApply: 'know:import-apply',
  knowErase: 'know:erase',
  knowEraseAll: 'know:erase-all',
} as const;

export type { HealthReport };

export interface BackupListItem {
  name: string;
  createdAt: string;
  note: string;
  entries: string[];
  /** Faux si le manifeste manque ou est illisible : le bouton Restaurer reste gris. */
  restorable: boolean;
}

export interface KnowSummaryItem {
  id: string;
  label: string;
  hint: string;
  count: number;
  included: boolean;
}

export interface KnowLine {
  id: string;
  text: string;
}

/** Carte 15g — un logiciel branché, tel que les réglages le montrent. Ni valeur de variable, ni chemin caché. */
export interface PriseVue {
  id: string;
  nom: string;
  commande: string;
  auteur: string;
  licence: string;
  version: string;
  active: boolean;
  /** Les noms des variables gardées, jamais leurs valeurs. */
  variables: string[];
  souci?: string;
  outils: {
    nom: string;
    description: string;
    reglage: ReglageOutil;
    possibles: ReglageOutil[];
    aRevoir?: true;
    suspect?: true;
    imprimante?: true;
  }[];
}

export interface ReponsePrise {
  prises: PriseVue[];
  /** Ce qui n'a pas pu être fait, en une phrase. */
  souci?: string;
}

/** Lot 4 — une lumière du bureau, telle que montrée dans Réglages → Maison. */
export interface HouseLight {
  /** Le nom annoncé par la lampe. */
  id: string;
  /** Le nom donné par l'utilisateur. */
  name?: string;
  /** « allumée, en bleu, à 40 % » ; `null` : elle ne répond pas. */
  state: string | null;
}

/** 5.0.64 — Enceinte Jarvis : état montré dans Réglages → Enceintes. */
export interface SpeakerStatus {
  /** Interrupteur « Enceintes Jarvis » (coupé par défaut). */
  enabled: boolean;
  /** Le pont écoute sur le port (adresses privées seulement). */
  running: boolean;
  port: number;
  /** Raison d'un démarrage raté (port pris…), sinon `null`. */
  error: string | null;
  /** Adresses IPv4 locales du PC, la plus utile d'abord. */
  addresses: string[];
  /** Nom `<pc>.local` du PC. */
  hostName: string;
  /**
   * Whisper des enceintes dans le processus principal (`speakerNativeWhisper`, 21 décembre 2026) :
   * la fenêtre n'a pas à charger son propre Whisper pour elles. Absent : comme avant.
   */
  nativeWhisper?: boolean;
  speakers: Array<{
    id: string;
    name: string;
    createdAt: number;
    /** Dernière phrase reçue (en mémoire seulement ; `null` depuis le démarrage). */
    lastTurnAt: number | null;
    pending?: boolean;
    fw?: string;
    rssi?: number;
    ip?: string;
    lastHelloAt?: number;
    mac?: string;
    rename?: string;
  }>;
}

/** Réponse de « Ajouter une enceinte » : le jeton et le bloc `secrets.h` ne sont montrés qu'ici. */
export interface SpeakerAdded {
  status: SpeakerStatus;
  speaker: { id: string; name: string };
  /** Bloc à coller dans `include/secrets.h` du programme de la carte. */
  secrets: string;
}

/** Main → renderer : afficher la discussion de l'enceinte sur l'écran du PC. */
export interface SpeakerShowConversation {
  conversationId: string;
}

/** Main → renderer : une phrase de l'enceinte à transcrire par le Whisper local. */
export interface SpeakerTranscribeRequest {
  requestId: string;
  /** PCM mono 16 kHz, amplitude [-1, 1]. */
  pcm: Float32Array;
}

/** Renderer → main : la transcription, ou l'erreur. */
export interface SpeakerTranscribeResult {
  requestId: string;
  text?: string;
  error?: string;
}

/** 5.0.63 — Jarvis sur le téléphone : état montré dans Réglages → Téléphone. */
export interface PhoneStatus {
  /** Interrupteur « Accès depuis le téléphone » (coupé par défaut). */
  enabled: boolean;
  /** Le serveur local (127.0.0.1) tourne. */
  running: boolean;
  port: number;
  /** Raison d'un démarrage raté (port pris…), sinon `null`. */
  error: string | null;
  tailscale: {
    installed: boolean;
    online: boolean;
    /** Nom du PC sur le réseau Tailscale (ex. `pc-de-dylan.tail1a2b.ts.net`). */
    dnsName: string | null;
    /** Jarvis est publié en HTTPS par `tailscale serve` ; `null` = inconnu. */
    served: boolean | null;
  };
  /** Adresse à ouvrir sur le téléphone. */
  url: string | null;
  /** Commande à taper une fois dans PowerShell. */
  serveCommand: string;
  /**
   * `notifications` : cet appareil a activé les notifications des rappels.
   * `shortcut` : une clé de raccourci (« Dis Siri, Jarvis ») a été créée depuis cet appareil.
   */
  devices: Array<{ id: string; name: string; createdAt: number; notifications?: boolean; shortcut?: boolean }>;
  /** Code de jumelage en cours (6 chiffres, 10 minutes) et adresse du QR code. */
  pairing: { code: string; expiresAt: number; url: string | null } | null;
}

export interface MachineSetupStatus {
  /** Vrai seulement au premier lancement, tant que le profil n’est pas enregistré. */
  setupRequired: boolean;
  /** Faux si un fichier de réglages existait déjà : aucun téléchargement. */
  downloadAllowed: boolean;
}

export interface MachineAnalysis {
  detected: string;
  chosen: string;
  profile: 'modest' | 'standard' | 'full';
  chatModel: string;
  cpuOnly: boolean;
  measureFailed: boolean;
  download: {
    allowed: boolean;
    alreadyInstalled: boolean;
    ollamaPresent: boolean;
  };
}

export interface MachinePullProgress {
  status: string;
  completed: number;
  total: number;
}

export interface MachinePullResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface SendChatInput {
  conversationId: string | null;
  text: string;
  /**
   * Origine du message : `voice` pour la reconnaissance vocale, `text` pour
   * le clavier (défaut). Sert uniquement à avertir le modèle, dans le prompt
   * système, que le texte peut contenir des erreurs de transcription — ne
   * touche jamais le contenu affiché ni celui persisté dans l'historique.
   */
  source?: 'voice' | 'text';
  /**
   * 5.0.62 — phrase vocale dite **sans** « Jarvis », pendant la discussion. La session vérifie
   * d'abord qu'elle lui est adressée ; sinon `not_addressed` et rien n'est enregistré.
   */
  followUp?: boolean;
  /**
   * Enceinte seulement : la phrase de suivi est jugée par les règles
   * (`followUpAddressee`), jamais par un modèle. La fenêtre ne le met pas.
   */
  rulesOnlyAddressee?: boolean;
  /** D'où vient la phrase (atelier 3D : rien ne se lance depuis une enceinte). Absent = la fenêtre. Jamais transmis au modèle. */
  place?: { kind: 'fenetre' } | { kind: 'enceinte'; name: string } | { kind: 'telephone'; siri?: true };
  /** Module images : photos jointes (3 au plus, 20 Mo chacune), enregistrées par le processus principal. */
  attachments?: ChatAttachmentInput[];
  /** Les yeux : une vidéo jointe, déjà réduite à ses images clés et à son son par la fenêtre. Contrôlée par `lireVideoJointe`. */
  video?: VideoJointe;
}

/** Photo jointe telle que l'interface l'envoie (octets en base64, sans préfixe `data:`). */
export interface ChatAttachmentInput {
  name: string;
  mime: string;
  dataBase64: string;
}

export interface SpotifyStatus {
  /** Un identifiant client Spotify est renseigné dans les réglages. */
  configured: boolean;
  /** Un jeton local existe (compte connecté au moins une fois). */
  connected: boolean;
  /** Connecté, mais sans l'accord pour les titres aimés et les playlists (demandé depuis le 25 décembre 2026). */
  libraryMissing?: boolean;
}

export type SpotifyConnectResult = { ok: true } | { ok: false; error: string };

export interface SpotifyConnectDeviceSummary {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
}

export interface SiteBlockStatus {
  /** Un jeton est disponible (réglages ou fichier api.json de SiteBlock). */
  configured: boolean;
  /** L’API loopback a répondu. */
  reachable: boolean;
  blockingActiveNow?: boolean;
  error?: string;
}

export interface SiteBlockCredentials {
  baseUrl?: string;
  token?: string;
}

/** Robot Jarvis Rover : réponse du test de connexion des réglages. */
export interface RoverConnectionStatus {
  /** Une adresse est renseignée. */
  configured: boolean;
  /** Le service du robot a répondu (`/api/sante`). */
  reachable: boolean;
  /** Le jeton est accepté (`/api/verifier`). */
  authorized: boolean;
  /** `simulation` ou `materiel`. */
  mode?: string;
  version?: string;
  error?: string;
}

export interface RoverCredentials {
  baseUrl?: string;
  token?: string;
}

/** Mode direct de Jarvis Imager : ce que le panneau affiche (modèles sur le disque, défauts par projet). */
export interface ImagerDirectCatalog {
  enabled: boolean;
  forgeDir: string;
  outputRoot: string;
  checkpoints: { file: string; label: string }[];
  loras: string[];
  samplers: readonly string[];
  schedulers: readonly string[];
  formats: { id: ImageFormat; width: number; height: number }[];
  projects: Record<ImageProject, DirectProjectDefaults>;
  adetailerInstalled: boolean;
  improve: boolean;
  holdForge: boolean;
  keepTxtPerso: boolean;
  busy: boolean;
}

export interface ImagerDirectFile {
  png: string;
  txt?: string;
  seed: number;
  /** `data:image/png;base64,…` pour l'aperçu. */
  preview: string;
}

export type ImagerDirectResult =
  | {
      ok: true;
      folder: string;
      files: ImagerDirectFile[];
      width: number;
      height: number;
      durationMs: number;
      warnings: string[];
      finalPrompt: string;
      finalNegative: string;
      improved: boolean;
      forgeHeld: boolean;
      brainReloaded: string | null;
    }
  | { ok: false; error: string };

/** Avancement d'une image directe, poussé au panneau. */
export type ImagerDirectEvent =
  | { type: 'progress'; value: number; message: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

/** Module images : valeurs du formulaire pas encore enregistrées, pour « Tester Forge ». */
export interface ImagesConfigDraft {
  forgeDir?: string;
  forgeUrl?: string;
  outputRoot?: string;
}

/** Module images : état de Forge et des fichiers, pour les réglages et l'outil `images_etat`. */
export interface ImagesStatusInfo {
  enabled: boolean;
  forgeDir: string;
  forgeUrl: string;
  outputRoot: string;
  presetsPath: string;
  launcherFound: boolean;
  checkpointFound: boolean;
  vaeFound: boolean;
  forgeRunning: boolean;
  loras: string[];
  /** Jarvis Imager : modèles connus et présents, modèle actif, ADetailer installé, fichier des règles. */
  checkpoints: { id: string; label: string; file: string }[];
  activeCheckpoint: string | null;
  adetailerInstalled: boolean;
  rulesPath: string;
  error?: string;
}

/** Valeurs du formulaire Google pas encore enregistrées, pour se connecter avant « Enregistrer ». */
export interface GoogleConfigDraft {
  clientId?: string;
  clientSecret?: string;
  access?: GoogleAccessMode;
}

/** État Google vu par l'interface. Aucun jeton ne quitte le processus principal. */
export interface GoogleStatus {
  /** Un identifiant client est renseigné (réglages, brouillon ou connexion existante). */
  configured: boolean;
  /** Un compte a donné son accord et ses jetons sont sur ce PC. */
  connected: boolean;
  /** Google a retiré l'accès (7 jours en mode Test, révocation, mot de passe changé). */
  needsReconsent: boolean;
  /** Le navigateur est ouvert, Jarvis attend le retour de Google. */
  connecting: boolean;
  account: string | null;
  /** Mode réellement appliqué : le plus prudent entre les réglages et le consentement. */
  access: GoogleAccessMode | null;
  requestedAccess: GoogleAccessMode;
  services: GoogleServiceAccess[];
  /** Jetons chiffrés sur le disque (faux : mémoire seulement, chiffrement Windows indisponible). */
  persistent: boolean;
  redirectUri: string;
  /** L'identifiant client des réglages n'est pas celui qui a reçu le consentement. */
  clientMismatch: boolean;
  connectedAt: number | null;
}

export type GoogleConnectResult =
  | { ok: true; status: GoogleStatus }
  | { ok: false; error: string; status: GoogleStatus };

export interface GoogleDisconnectResult {
  revoked: boolean;
  message: string;
  status: GoogleStatus;
}

export interface ToolInfo {
  name: string;
  description: string;
  risk: RiskLevel;
  category?: ToolCategory;
  forceConfirm: boolean;
}

/** La discussion commune : `shared` faux = chaque appareil a la sienne. `id` nul : aucune en cours. */
export interface DiscussionState {
  shared: boolean;
  id: string | null;
}

/** La discussion en cours a changé, sur cet appareil ou sur un autre. */
export interface DiscussionChange {
  id: string;
  /** `message` : un appareil vient de parler ; `reponse` : son tour est fini ; `nouvelle` : page blanche pour tous. */
  what: 'message' | 'reponse' | 'nouvelle';
  from?: ChatDevice;
  at: number;
}

/** Événements poussés du processus principal vers l'interface pendant un tour. */
export type ChatEvent =
  | { type: 'started'; conversationId: string; message: ChatMessage }
  /**
   * `whole` : la réponse entière, courte et déjà faite pour l'oral (un plan, une règle) ; l'enceinte et Siri
   * la disent en entier. `notice` : une annonce avant la réponse (« Je passe la main à Qwen 4… »).
   */
  | { type: 'delta'; text: string; whole?: true; notice?: true }
  | {
      type: 'confirm';
      requestId: string;
      toolName: string;
      details: string;
      /** Commande ou action exacte à afficher telle quelle (obligatoire pour `run_command`). */
      command?: string;
      /** Confirmation incompressible : l'interface le signale distinctement. */
      forced?: boolean;
      /** Pendant une étape d'un plan : refusée d'office, l'enceinte et Siri attendent la réponse finale, qui le dit. */
      step?: true;
    }
  /**
   * 5.0.60 — chef d'orchestre : l'équipe qui traite la demande et son modèle, avant la réponse.
   * `how` : calcul exact sans modèle, règle express, ou choix du cerveau. Jamais envoyé sans orchestre.
   * `ordre` : ordre évident, l'outil est appelé par les règles et sa phrase est la réponse.
   * `changement` (filet de sécurité) : une équipe a passé la demande à une autre ; second événement
   * du même tour, avec `from` (le nom de l'équipe de départ).
   */
  | {
      type: 'route';
      team: string;
      label: string;
      model: string;
      how: 'calcul' | 'express' | 'ordre' | 'cerveau' | 'trieur' | 'mission-directe' | 'direct' | 'changement';
      from?: string;
      /** Validation en direct : pastilles ✓ / Changer (seulement si réglages actifs). */
      validation?: {
        phrase: string;
        context: string;
        proposedTeam: string;
        path: 'express' | 'cerveau' | 'trieur';
        teams: { id: string; label: string }[];
      };
    }
  | {
      type: 'tool_start';
      callId: string;
      toolName: string;
      /** 5.0.64 — phrase française de l'outil (`summarize`), affichée à la place du nom technique. */
      summary?: string;
    }
  | { type: 'tool_progress'; callId: string; message: string }
  | {
      type: 'tool_result';
      callId: string;
      toolName: string;
      status: 'ok' | 'error' | 'denied';
      content: string;
      /**
       * L'outil n'a rien fait et pose une question (« Je le remplace ? »), dite juste après par
       * l'équipe : l'enceinte garde le micro ouvert pour la réponse.
       */
      asks?: true;
      /** Pendant une étape d'un plan : pas de phrase réflexe, la réponse finale dit tout. */
      step?: true;
    }
  | { type: 'error'; message: string }
  /** Lot 5a — une demande en plusieurs étapes : où en est chacune. `messageId` : le message de la demande. */
  | { type: 'plan'; messageId: string; plan: ChatPlan }
  /** Lot 6 — ce que Jarvis ajoute de lui-même après sa réponse (le point du retour). Déjà enregistré, marqué `news`. */
  | { type: 'news'; message: ChatMessage }
  /**
   * 22 décembre 2026 — une nouvelle pendant qu'un modèle lent travaille (« Je charge Qwen 4… »,
   * « Je cherche sur Internet… »). Ce n'est pas un message : rien n'est enregistré ni lu à voix
   * haute. `overdue` : plus de 3 minutes sans réponse, Jarvis le dit. Sur le téléphone, ces lignes
   * empêchent aussi la connexion de rester muette.
   * `say` (lot 5a) : la même nouvelle, à dire tout de suite à voix haute (« D’accord, je fais ça en
   * deux étapes. ») par l'appareil qui parle.
   */
  | { type: 'waiting'; message: string; elapsedMs: number; overdue?: boolean; say?: string }
  /**
   * 5.0.62 — la phrase de suivi ne s'adressait pas à Jarvis (conversation dans la pièce) :
   * pas de tour, pas d'historique, et la discussion vocale se ferme. Seul événement envoyé.
   */
  | { type: 'not_addressed'; text: string }
  /** 5.0.68 — mission proposée dans la discussion (carte, pas une confirmation d'outil). */
  | { type: 'mission_proposal'; message: ChatMessage; voiceHint: string }
  /** Mise à jour du bloc mission (suivi, rapport) dans un message existant. */
  | {
      type: 'mission_update';
      conversationId: string;
      messageId: string;
      envelope: ChatMissionEnvelope;
    }
  /**
   * Mode direct d'Imager : le modèle a répondu sans appeler generer_image alors que la demande
   * ressemblait à une image. Le bouton « Envoyer à Imager » renvoie `/image <texte>`.
   */
  | { type: 'imager_offer'; text: string }
  /** Atelier 3D : une pièce rendue, à afficher en 3D sous la réponse `messageId`. */
  | { type: 'atelier'; messageId: string; etat: AtelierEtat }
  | { type: 'done'; conversationId: string; messages: ChatMessage[] };

export type WindowChrome = 'compact' | 'dashboard';

/** CPU, RAM et version lus sur la machine. `null` = pas encore connu. */
export interface MachineSnapshot {
  cpuPercent: number | null;
  logicalCores: number | null;
  ramUsedBytes: number | null;
  ramTotalBytes: number | null;
  version: string | null;
  /** Un jeu est ouvert : rien ne s'anime (carte 18). Absent de l'aperçu hors Electron. */
  jeu?: boolean;
  /** La fenêtre est masquée ou réduite : rien ne se dessine. La page, elle, se croit toujours visible (écoute du réveil). */
  cachee?: boolean;
}

export interface RuntimeStatus {
  providerId: string;
  providerLabel: string;
  model: string;
  usingFallback: boolean;
  /** Vrai si une clé OpenAI est configurée pour la voix (jamais transmise elle-même au renderer). */
  voiceKeyConfigured: boolean;
}

/**
 * Requêtes vocales qui doivent obligatoirement passer par le processus
 * principal : ce sont les seules à impliquer une clé API, qui ne doit
 * jamais atteindre le renderer. Tout le reste de la voix (capture micro,
 * détection du mot de réveil, reconnaissance et synthèse locales) se passe
 * entièrement dans le renderer, sans IPC.
 */
export interface YoutubeTranscribeRequest {
  requestId: string;
  bytes: Uint8Array;
}

export interface YoutubeTranscribeProgress {
  requestId: string;
  message: string;
}

export interface YoutubeTranscribeResult {
  requestId: string;
  ok: boolean;
  text?: string;
  error?: string;
}

export interface VoiceTranscribeInput {
  /** PCM mono, amplitude normalisée [-1, 1]. */
  pcm: Float32Array;
  sampleRate: number;
  language?: string;
}

export type VoiceTranscribeResult = { ok: true; text: string } | { ok: false; error: string };

export interface VoiceSpeakInput {
  text: string;
  voice?: string;
  /** 5.0.64 — `wav` pour l'enceinte ; absent = format habituel du moteur (mp3). */
  format?: 'mp3' | 'wav';
}

export type VoiceSpeakResult =
  { ok: true; data: Uint8Array; mimeType: string } | { ok: false; error: string };

export interface VoicePiperSpeakInput {
  text: string;
  voice?: string;
  /** Une seule phrase (découpage côté renderer pour lire pendant la suite). */
  sentence?: boolean;
}

export type VoicePiperSpeakResult = VoiceSpeakResult;

export interface VoicePiperStatus {
  ready: boolean;
  benchmarkMs: number | null;
}

/** Vue du processus principal sur les fichiers voix, pour « Tester la voix ». */
export interface VoiceAssetsReport {
  appVersion: string;
  platform: string;
  arch: string;
  packaged: boolean;
  electron: string;
  chrome: string;
  /** Dossier qui contient `ort/`, `whisper/`, `openwakeword/`. */
  root: string;
  files: Array<{ host: string; path: string; exists: boolean; size: number; minBytes: number }>;
}

/**
 * Étapes de la mise à jour automatique. `unsupported` couvre le mode
 * développement (aucun `app-update.yml` empaqueté : la vérification n'a
 * jamais de sens hors application packagée) — l'interface l'affiche comme
 * une simple absence de fonctionnalité, jamais comme une erreur.
 */
export type UpdatePhase =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'error';

export interface UpdateProgress {
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  bytesPerSecond: number;
}

export interface UpdateState {
  currentVersion: string;
  phase: UpdatePhase;
  /** Version disponible ou en cours de téléchargement/déjà téléchargée. */
  availableVersion?: string;
  progress?: UpdateProgress;
  lastCheckedAt?: number;
  /** Message d'erreur en français, prêt à afficher — présent seulement si `phase === 'error'`. */
  errorMessage?: string;
  errorKind?: UpdateFailureKind;
  /**
   * `empty` : le dépôt GitHub n'a aucune Release (vérifié, pas une panne).
   * `ok` : un latest.yml a été lu.
   */
  feedStatus?: 'ok' | 'empty';
  /** Faux en mode développement : on peut vérifier, pas télécharger/installer. */
  canInstall: boolean;
}

export interface TeamValidationInput {
  phrase: string;
  context: string;
  proposedTeam: string;
  chosenTeam: string;
  path: 'express' | 'cerveau' | 'trieur';
}

/** Réponse d'une action d'écran des bases du quotidien. */
export interface PenseBeteActResult {
  ok: boolean;
  text: string;
}

export interface PenseBeteNote {
  name: string;
  content: string;
  updatedAt: number;
}

/** Où Jarvis croit que l'utilisateur est. `on` : le chef d'orchestre est allumé. */
export interface InitiativeStatus {
  on: boolean;
  away: boolean;
  since: number;
}

/** Une annonce à faire dans la fenêtre : son, voix, ligne à l'écran. */
export interface PenseBeteAnnouncePayload {
  id: string;
  kind: ReminderKind;
  title: string;
  text: string;
  /** Ce que la voix dit, quand la ligne écrite est plus longue. */
  aloud?: string;
  missed: boolean;
  /** 0 : première annonce ; 1, 2… : répétition tant que personne ne répond. */
  repeat: number;
  /** Lot 6 — une nouvelle, pas un rappel : ni sonnerie ni « C'est vu ». `muette` : déjà dite ailleurs, écrite seulement. */
  news?: 'dite' | 'muette';
  /** Une nouvelle qui finit par une question : « Oui » et « Non » sous la ligne. */
  asks?: true;
}

export interface JarvisApi {
  chat: {
    send(input: SendChatInput): Promise<void>;
    cancel(): Promise<void>;
    onEvent(listener: (event: ChatEvent) => void): () => void;
    respondConfirmation(requestId: string, approved: boolean): Promise<void>;
    launchMissionProposal(input: {
      messageId: string;
      proposalId: string;
      projectId: string;
      request: string;
    }): Promise<void>;
    declineMissionProposal(input: { messageId: string; proposalId: string }): Promise<void>;
    setMissionProposalProject(input: {
      messageId: string;
      proposalId: string;
      projectId: string;
    }): Promise<void>;
    patchMissionProposal(input: {
      messageId: string;
      proposalId: string;
      objectif: string;
    }): Promise<void>;
    openMissionFolder(input: { messageId: string; missionId: string }): Promise<void>;
    reloadConversationMissions(conversationId: string): Promise<void>;
  };
  orchestra: {
    validateTeam(input: TeamValidationInput): Promise<{ ok: true } | { ok: false; error: string }>;
    /** Dernier score mesuré du trieur, s'il existe. N'active rien. */
    routerScore(): Promise<{ line: string; advice: string } | null>;
    /** « Une carte graphique par modèle » : où en sont les deux serveurs de modèles de Jarvis. */
    gpuSplitStatus(): Promise<{ wanted: boolean; state: 'coupe' | 'demarrage' | 'pret' | 'indisponible'; detail: string }>;
  };
  /**
   * Holo desk (Jarvis d'essai). Ouvre la fenêtre à part avec la pièce affichée (`null` : la dernière, ou la boîte
   * d'essai). `existe` : ce Jarvis l'a ; `actif` : et il est activé. Absent de l'aperçu hors Electron.
   */
  holo?: {
    disponible(): Promise<{ existe: boolean; actif: boolean }>;
    ouvrir(etat: AtelierEtat | null): Promise<{ ok: true } | { ok: false; raison: string }>;
  };
  /** Les yeux : une photo montrée à Jarvis, gardée en mémoire dans le PC. */
  yeux: {
    actif(): Promise<boolean>;
    photo(photoId: string): Promise<{ ok: true; type: string; data: Uint8Array } | { ok: false; error: string }>;
    /** Les noms des webcams branchées, pour les réglages. Aucune ne s'allume. */
    webcams(): Promise<string[]>;
  };
  images: {
    /** Ouvre dans la visionneuse une image ou un fichier du dossier des images de Jarvis (rien d'autre). */
    open(path: string): Promise<{ ok: true } | { ok: false; error: string }>;
    /** Mode direct : modèles et LoRA présents, défauts par projet, options. */
    directCatalog(): Promise<ImagerDirectCatalog>;
    /** Mode direct : génère depuis le panneau (la demande est validée côté processus principal). */
    directGenerate(request: unknown): Promise<ImagerDirectResult>;
    directCancel(): Promise<void>;
    /** Panneau ouvert ou fermé (option « garder Forge chargé »). */
    directPanel(open: boolean): Promise<void>;
    onDirectEvent(listener: (event: ImagerDirectEvent) => void): () => void;
  };
  settings: {
    get(): Promise<{ settings: Settings; status: RuntimeStatus }>;
    set(patch: Partial<Settings>): Promise<{ settings: Settings; status: RuntimeStatus }>;
    /** Réglages changés depuis le téléphone : la fenêtre les reprend tout de suite. Rend la fonction d'arrêt. */
    onChanged(listener: (payload: { settings: Settings; status: RuntimeStatus }) => void): () => void;
    providers(): Promise<ProviderDescriptor[]>;
    searchProviders(): Promise<SearchProviderDescriptor[]>;
    marketDataProviders(): Promise<MarketDataProviderDescriptor[]>;
    /** Sonde le serveur Ollama local (détecté / absent / injoignable) et liste ses modèles installés. */
    ollamaStatus(baseUrl?: string): Promise<OllamaStatusResult>;
    /** Test de connexion complet : serveur, modèle installé, puis appel d'outil réel. */
    ollamaTest(input: { baseUrl?: string; model: string }): Promise<OllamaDiagnosticResult>;
    /** État de connexion Spotify. `clientId` optionnel = valeur non encore enregistrée, pour la tester avant « Enregistrer ». */
    spotifyStatus(clientId?: string): Promise<SpotifyStatus>;
    /** Lance le flux d'autorisation Spotify (ouvre le navigateur, attend le retour avec expiration). */
    spotifyConnect(clientId?: string): Promise<SpotifyConnectResult>;
    /** Supprime le jeton Spotify local. */
    spotifyDisconnect(clientId?: string): Promise<void>;
    /** Liste les enceintes Spotify Connect visibles pour le compte connecté. */
    spotifyListDevices(clientId?: string): Promise<SpotifyConnectDeviceSummary[]>;
    /** Sonde l’API locale SiteBlock. Les champs optionnels testent un brouillon non encore enregistré. */
    siteBlockStatus(credentials?: SiteBlockCredentials): Promise<SiteBlockStatus>;
    /** Teste le robot (adresse puis jeton). Les champs optionnels testent un brouillon non encore enregistré. */
    roverStatus(credentials?: RoverCredentials): Promise<RoverConnectionStatus>;
    /** Module images : Forge installé, allumé, modèle SDXL présent. Le brouillon teste des valeurs pas encore enregistrées. */
    imagesStatus(draft?: ImagesConfigDraft): Promise<ImagesStatusInfo>;
    /** Propositions Open-Meteo pour le lieu « Chez moi » (sans clé). */
    geocodeSearch(query: string): Promise<GeocodingPlace[]>;
    /** État de la connexion Google. Le brouillon teste des valeurs pas encore enregistrées. */
    googleStatus(draft?: GoogleConfigDraft): Promise<GoogleStatus>;
    /** Consentement Google dans le navigateur système (PKCE, retour sur 127.0.0.1:53125). */
    googleConnect(draft?: GoogleConfigDraft): Promise<GoogleConnectResult>;
    /** Abandonne l'attente du retour de Google. */
    googleCancel(): Promise<void>;
    /** Révoque l'accès chez Google et efface les jetons de ce PC. */
    googleDisconnect(): Promise<GoogleDisconnectResult>;
    /** Lit la mémoire de personnalisation persistante (fichier local). */
    personalizationGet(): Promise<PersonalizationProfile>;
    /** Efface toute la mémoire de personnalisation persistante. */
    personalizationReset(): Promise<PersonalizationProfile>;
    /** Statistiques de l’index documentaire local. */
    knowledgeStats(): Promise<KnowledgeStats>;
    /** Efface l’index documentaire local. */
    knowledgeClear(): Promise<KnowledgeStats>;
  };
  history: {
    list(): Promise<ConversationSummary[]>;
    get(id: string): Promise<Conversation | null>;
    remove(id: string): Promise<void>;
    clear(): Promise<void>;
    /** Le résumé que Jarvis garde du début d'une longue discussion. */
    recap(id: string): Promise<ConversationRecap | null>;
    /** Efface ce résumé ; les messages restent. */
    clearRecap(id: string): Promise<void>;
  };
  tools: {
    list(): Promise<ToolInfo[]>;
  };
  audit: {
    list(limit?: number): Promise<AuditEntry[]>;
    clear(): Promise<void>;
  };
  window: {
    hide(): Promise<void>;
    resize(height: number): Promise<void>;
    /** Étroit = overlay actuel. Large = tableau de bord. */
    setChrome(mode: WindowChrome): Promise<void>;
    /** Vrai une fois la fenêtre affichée. Le mot de réveil attend ça. */
    isVisible(): Promise<boolean>;
    /** Émis à chaque affichage. Ne pas rater un événement déjà parti : combiner avec `isVisible`. */
    onShown(listener: () => void): () => void;
  };
  /**
   * Atelier 3D. Absent de l'aperçu hors Electron. Seulement les fichiers des dossiers de pièces,
   * sous le dossier de l'atelier (nom simple, vérifié côté main).
   */
  atelier?: {
    fichier(dossier: string, fichier: string): Promise<{ ok: true; data: Uint8Array } | { ok: false; error: string }>;
    ouvrirDossier(dossier: string): Promise<{ ok: true } | { ok: false; error: string }>;
  };
  system: {
    /** Relevé réel. Les champs inconnus restent `null`. */
    snapshot(): Promise<MachineSnapshot>;
    /**
     * Copie un texte dans le presse-papiers par le processus principal. `navigator.clipboard` est
     * refusé dans la fenêtre (gestionnaire d'autorisations : micro seul) : « Copier le bloc » des
     * enceintes ne copiait rien. Rend `false` si le texte est refusé (vide ou trop long).
     */
    copyText(text: string): Promise<boolean>;
  };
  voice: {
    transcribe(input: VoiceTranscribeInput): Promise<VoiceTranscribeResult>;
    speak(input: VoiceSpeakInput): Promise<VoiceSpeakResult>;
    piperSpeak(input: VoicePiperSpeakInput): Promise<VoicePiperSpeakResult>;
    piperStatus(): Promise<VoicePiperStatus>;
    assetsReport(): Promise<VoiceAssetsReport>;
    /** Copie le détail du diagnostic dans le presse-papiers (texte seul). */
    copyReport(text: string): Promise<void>;
    /** Une ligne du journal de capture (durées, erreurs) : console du main + `logs/voice-capture.log`. */
    log(line: string): void;
    /** Ouvre Paramètres Windows > Confidentialité > Microphone. Faux hors Windows. */
    openMicrophonePrivacy(): Promise<boolean>;
    /** Début / fin de la captation d'une commande (indicateur hors fenêtre). */
    setListening(active: boolean): void;
    /** Niveau du micro (0–1) pendant la captation, pour l'indicateur. */
    sendLevel(level: number): void;
  };
  /** Apprentissage du réveil : tout reste dans le dossier de données de l'appli. */
  localLearning: {
    status(): Promise<LocalLearningRuntimeStatus>;
    onEvent(listener: (status: LocalLearningRuntimeStatus) => void): () => void;
    snapshot(): Promise<{
      records: LearningRecord[];
      metrics: LearningMetrics;
      line: string | null;
      running: boolean;
    }>;
    train(): Promise<LocalLearningRuntimeStatus>;
    rollback(): Promise<LocalLearningRuntimeStatus>;
    setStatus(id: string, status: LearningRecord['status']): Promise<LearningRecord[]>;
    correct(id: string, content: string): Promise<LearningRecord[]>;
    restore(id: string): Promise<LearningRecord[]>;
    exportSkills(): Promise<SkillTrainRow[]>;
    remove(id: string): Promise<LearningRecord[]>;
  };
  wakeLearning: {
    status(): Promise<WakeLearningStatus>;
    addSample(input: WakeLearningSampleInput): Promise<{ model: WakeVerifierModel | null; retrained: boolean } | null>;
    recordStats(kinds: WakeStatKind[]): Promise<void>;
    model(): Promise<WakeVerifierModel | null>;
    retrain(): Promise<WakeVerifierModel | null>;
    clear(): Promise<WakeLearningStatus>;
    reset(): Promise<WakeLearningStatus>;
  };
  /** Écoute YouTube : le processus principal envoie l'audio, Whisper tourne ici. */
  youtube: {
    onTranscribe(listener: (request: YoutubeTranscribeRequest) => void): () => void;
    reportProgress(payload: YoutubeTranscribeProgress): void;
    reportResult(payload: YoutubeTranscribeResult): void;
  };
  /** 5.0.63 — accès depuis le téléphone (Tailscale). */
  phone: {
    status(): Promise<PhoneStatus>;
    setEnabled(enabled: boolean): Promise<PhoneStatus>;
    startPairing(): Promise<PhoneStatus>;
    cancelPairing(): Promise<PhoneStatus>;
    revoke(deviceId: string): Promise<PhoneStatus>;
    /** Appareil relié depuis le téléphone pendant que les réglages sont ouverts. */
    onEvent(listener: (status: PhoneStatus) => void): () => void;
  };
  /** Bases du quotidien : listes de choses à faire, rappels / minuteurs / réveils, carnet de notes. */
  /** Lot 5a — la discussion en cours, la même sur le PC, le téléphone et les enceintes. */
  discussion: {
    state(): Promise<DiscussionState>;
    startNew(): Promise<void>;
    onChange(listener: (change: DiscussionChange) => void): () => void;
  };
  /** Carte 15e — l'aperçu d'un bandeau : une image JPEG, écrite dans un dossier fixe de Documents. */
  bandeau: {
    enregistrer(image: ArrayBuffer, publier: boolean): Promise<{ ok: boolean; text: string }>;
    ouvrirDossier(): Promise<boolean>;
  };
  pensebete: {
    get(): Promise<PenseBeteSnapshot>;
    /** Une action d'écran (ajouter, cocher, décaler…), bornée par le schéma côté processus principal. */
    act(action: PenseBeteAction): Promise<PenseBeteActResult>;
    readNote(name: string): Promise<PenseBeteNote | null>;
    /** Ouvre le dossier « Notes de Jarvis » dans l'explorateur (chemin fixe, rien ne vient de la fenêtre). */
    openNotesFolder(): Promise<boolean>;
    onChanged(listener: () => void): () => void;
    /** Un rappel, un minuteur ou un réveil sonne (ou a été manqué pendant que le PC était éteint). */
    /** `null` : tout ce qui sonnait a reçu une réponse, se taire. */
    onAnnounce(listener: (announcement: PenseBeteAnnouncePayload | null) => void): () => void;
  };
  /** Lot 6 — prendre les devants : maison ou dehors, et les notifications ntfy. */
  initiative: {
    get(): Promise<InitiativeStatus>;
    /** Un bouton « Oui » ou « Non » est touché. `false` : cette question n'attend plus. */
    claim(id: string): Promise<boolean>;
    /** Rend la phrase de Jarvis. */
    setMode(away: boolean): Promise<string>;
    /** Une notification d'essai. `address` : l'adresse tapée, pas encore enregistrée. */
    testNtfy(address: string): Promise<{ ok: boolean; text: string }>;
    /** Reprend et enregistre l'adresse déjà utilisée pour l'imprimante. L'adresse ne revient pas ici. */
    usePrinterAddress(): Promise<{ ok: boolean; text: string }>;
    onChanged(listener: () => void): () => void;
    /** La fenêtre écoute ou parle : une nouvelle attend. */
    voice(busy: boolean): void;
  };
  /** Carte 15g — les logiciels branchés par la prise universelle. Chaque geste rend la liste à jour. */
  prises: {
    liste(): Promise<PriseVue[]>;
    /** Montre d'abord l'accord sur la commande exacte. `variables` : jamais relues par la fenêtre. */
    ajouter(formulaire: FormulairePrise, variables: Record<string, string>): Promise<ReponsePrise>;
    regler(id: string, outil: string, reglage: ReglageOutil): Promise<ReponsePrise>;
    accepter(id: string): Promise<ReponsePrise>;
    activer(id: string, active: boolean): Promise<ReponsePrise>;
    retirer(id: string): Promise<ReponsePrise>;
    essayer(id: string): Promise<ReponsePrise>;
  };
  /** Lot 4 — les lumières du bureau. */
  maison: {
    /** Cherche les lampes sur le réseau de la maison. */
    lights(): Promise<HouseLight[]>;
    /** Faux : la lampe n'a pas répondu. */
    blink(id: string): Promise<boolean>;
    /** Nom vide : la lampe reprend le sien. */
    rename(id: string, name: string): Promise<HouseLight[]>;
    forget(id: string): Promise<HouseLight[]>;
  };
  /** 5.0.64 — enceintes Jarvis (ESP32-S3 sur le Wi-Fi local). */
  speaker: {
    status(): Promise<SpeakerStatus>;
    setEnabled(enabled: boolean): Promise<SpeakerStatus>;
    /** Crée une enceinte et rend, une seule fois, le bloc `secrets.h` avec son jeton. */
    add(name: string): Promise<SpeakerAdded>;
    remove(speakerId: string): Promise<SpeakerStatus>;
    beginInstall(name: string, mac: string): Promise<SpeakerStatus & { speakerId: string; token: string; replaced: boolean; pcId: string; hosts: string[] }>;
    commitInstall(id: string, fw?: string): Promise<SpeakerStatus>;
    abandonInstall(id: string): Promise<SpeakerStatus>;
    pickPort(portId: string): Promise<void>;
    /** Programme à écrire, ou `null` s'il n'est pas dans cette version. */
    firmware(): Promise<{ version: string; files: Array<{ name: string; address: number; md5: string; data: Uint8Array }> } | null>;
    onPorts(listener: (ports: Array<{ portId: string; label: string }>) => void): () => void;
    /** Phrase reçue d'une enceinte pendant que les réglages sont ouverts. */
    onEvent(listener: (status: SpeakerStatus) => void): () => void;
    /** Le processus principal demande une transcription Whisper (la fenêtre a Whisper, pas lui). */
    onTranscribe(listener: (request: SpeakerTranscribeRequest) => void): () => void;
    reportTranscript(payload: SpeakerTranscribeResult): void;
    /** La discussion de l'enceinte a quelque chose à montrer. */
    onShow(listener: (event: SpeakerShowConversation) => void): () => void;
    chrono(): Promise<SpeakerChronoView>;
    resetChrono(): Promise<SpeakerChronoView>;
    /** Whisper des enceintes : le charger et ne plus le lâcher. */
    onHoldWhisper(listener: () => void): () => void;
    /** Lecture seule : règles et profil du réseau de la maison. */
    netStatus(): Promise<{
      lines: Array<{ id: string; ok: boolean; sentence: string }>;
      homeIndex: number | null;
      homeName: string | null;
      notice: string | null;
    }>;
    /** Clic « Réparer » : Windows demande l'accord. */
    repair(): Promise<{ ok: true } | { ok: false; sentence: string }>;
    /** Clic « Passer ce réseau en Privé » : seulement l'index de la maison. */
    makePrivate(index: number): Promise<{ ok: true } | { ok: false; sentence: string }>;
    /** Le prochain hello demande à la carte de se signaler. */
    signal(id: string): Promise<SpeakerStatus>;
    /** Le prochain hello porte le nouveau nom. */
    rename(id: string, name: string): Promise<SpeakerStatus>;
  };
  update: {
    getState(): Promise<UpdateState>;
    /** Vérification manuelle (bouton des réglages). Ne rejette jamais : l'état d'erreur passe par l'événement. */
    check(): Promise<void>;
    /** Redémarre l'application et installe la mise à jour déjà téléchargée. */
    install(): Promise<void>;
    onEvent(listener: (state: UpdateState) => void): () => void;
  };
  /** Jarvis Développeur (voir `developerIpc.ts`) : refusé tant que le mode est coupé. */
  developer: DeveloperApi;
  /** Premier lancement : mesure de la machine, puis profil. Aucun téléchargement si des réglages existent déjà. */
  machine: {
    status(): Promise<MachineSetupStatus>;
    analyze(): Promise<MachineAnalysis>;
    pull(): Promise<MachinePullResult>;
    cancelPull(): Promise<void>;
    apply(): Promise<{ settings: Settings; status: RuntimeStatus }>;
    onPull(listener: (progress: MachinePullProgress) => void): () => void;
  };
  health: {
    current(): Promise<HealthReport | null>;
    refresh(): Promise<HealthReport>;
    onReport(listener: (report: HealthReport) => void): () => void;
  };
  backup: {
    state(): Promise<{ lastAt: number | null; ok: boolean; file: string; error: string }>;
    now(): Promise<{ ok: boolean; file: string; error: string }>;
    list(): Promise<BackupListItem[]>;
    pickDirectory(): Promise<string | null>;
    restore(name: string): Promise<{ ok: boolean; file: string; error: string }>;
  };
  /** Lot 5b — ce que Jarvis a retenu tout seul : voir, confirmer, corriger, oublier. */
  memory: {
    get(): Promise<RetainedView>;
    act(action: RetainedAction): Promise<{ ok: boolean; text: string }>;
    /** Quelque chose vient d'être retenu : le petit signe dans la discussion. */
    onRetained(listener: (items: { id: string; content: string }[]) => void): () => void;
  };
  /** Lot 5b — les recettes gardées : voir, renommer, ranger aux archives, reprendre. */
  recipes: {
    get(): Promise<RecipeView>;
    act(action: RecipeAction): Promise<{ ok: boolean; text: string }>;
  };
  /** Carte 10 : « Mon monde » et le carnet de réponses. */
  savoir: {
    get(): Promise<{ fiche: FicheMonde; carnet: EntreeCarnet[] }>;
    /** Contrôlée par Jarvis : une plaque ou un numéro de série la fait refuser, avec la raison. */
    setFiche(fiche: unknown): Promise<ControleFiche>;
    act(action: CarnetAction): Promise<EntreeCarnet[]>;
  };
  /** Carte 14 : l'examen d'un modèle déjà installé. Il ne change aucun réglage. */
  modeles: {
    examen(): Promise<EtatExamen>;
    examiner(modele: string): Promise<EtatExamen>;
    arreter(): Promise<EtatExamen>;
    /** Enregistré tout de suite, à partir des réglages déjà enregistrés. */
    choisir(role: RoleModele, modele: string): Promise<{ settings: Settings; status: RuntimeStatus }>;
    /** Remet exactement ce que le dernier choix de ce rôle avait changé. */
    revenir(role: RoleModele): Promise<{ settings: Settings; status: RuntimeStatus }>;
  };
  /** Carte 11b : le journal des ratés de Jarvis. */
  rates: {
    vue(): Promise<VueRates>;
    /** Le bouton « C'était faux » sous une réponse. */
    faux(conversationId: string, reponse: string, rang: number): Promise<{ ok: boolean; text: string }>;
    /** Sans `id` : tous. Effacé partout, fichier de l'équipe compris. */
    effacer(id?: string): Promise<VueRates>;
  };
  know: {
    summary(): Promise<KnowSummaryItem[]>;
    view(id: string): Promise<KnowLine[]>;
    exportAll(): Promise<{ ok: boolean; error?: string }>;
    /** Carte 09i : choisir un fichier de souvenirs et en montrer les lignes. Rien n'est retenu. */
    importOpen(): Promise<{ ok: true; file: string; lines: ImportLine[]; /** Le prénom sous lequel le fichier parle de lui. */ self?: string; /** Peut-être : à demander. */ maybe?: string } | { ok: false; error: string | null }>;
    /** « Oui, c'est moi » : la même liste, relue avec ce prénom. */
    importMe(): ReturnType<JarvisApi['know']['importOpen']>;
    /** Retenir les lignes cochées de la dernière liste montrée. */
    importApply(ids: string[]): Promise<{ ok: boolean; text: string }>;
    erase(id: string, conversationId?: string): Promise<KnowSummaryItem[]>;
    eraseAll(): Promise<KnowSummaryItem[]>;
  };
  /** Questionnaire d’accueil 5.0.70 (`userData/questionnaire.json`). */
  questionnaire: {
    get(): Promise<QuestionnaireState>;
    set(patch: Partial<QuestionnaireState>): Promise<QuestionnaireState>;
    apply(): Promise<{ state: QuestionnaireState; settings: Settings; status: RuntimeStatus }>;
    restore(): Promise<{ state: QuestionnaireState; settings: Settings | null; status: RuntimeStatus }>;
  };
}
