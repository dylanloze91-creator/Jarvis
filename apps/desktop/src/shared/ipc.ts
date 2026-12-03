import type {
  AuditEntry,
  ChatMessage,
  ChatMissionEnvelope,
  Conversation,
  ConversationSummary,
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
  RiskLevel,
  SearchProviderDescriptor,
  Settings,
  SpeakerChronoView,
  HealthReport,
  QuestionnaireState,
  GeocodingPlace,
  CarnetPlace,
  NoteItem,
  Routine,
  CarnetSettingsFile,
  RateCategory,
  ToolCategory,
  UpdateFailureKind,
  WakeSampleSource,
  WakeStatKind,
  WakeStatsSummary,
  WakeVerifierModel,
} from '@jarvis/core';
import type { AtelierEtat, EtatCarte, Oeil, PhotoDiscussion, VideoJointe } from '@jarvis/core';

/** Écran « Yeux » : une carte par œil. Données seulement, lecture seule. */
export interface VueOeilYeux {
  oeil: Oeil;
  branche: boolean;
  photo: (PhotoDiscussion & { type: string; data: Uint8Array }) | null;
  raisonPhoto: string | null;
  etat: EtatCarte | null;
  raisonEtat: string | null;
  file: string[];
}
export type ResultatVueYeux = { ok: true; vue: VueOeilYeux } | { ok: false; error: string };
import type { LocalLearningRuntimeStatus } from '@jarvis/core';
import type { DirectProjectDefaults, ImageFormat, ImageProject } from '@jarvis/core';
import type { CompteurSavoir, DocumentIndexe, EntreeCarnet, FicheMonde } from '@jarvis/core';
import type { DeveloperApi } from './developerIpc.js';

/** Ce que Réglages → Moi montre de « l'assistant qui sait ». */
export interface SavoirEtatVue {
  /** Faux dans Jarvis Live : la section n'est pas montrée. */
  disponible: boolean;
  fiche: FicheMonde;
  documents: DocumentIndexe[];
  /** « Ce mois-ci, Claude a été appelé N fois sur M questions (X €). » */
  compteur: CompteurSavoir | null;
  /** Une clé Anthropic est-elle réglée (jamais la clé elle-même) ? */
  cleClaude: boolean;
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

export const IpcChannel = {
  chatSend: 'chat:send',
  chatCancel: 'chat:cancel',
  chatEvent: 'chat:event',
  confirmRespond: 'chat:confirm-respond',
  chatMissionLaunch: 'chat:mission-launch',
  chatMissionDecline: 'chat:mission-decline',
  chatMissionSetProject: 'chat:mission-set-project',
  chatMissionPatchProposal: 'chat:mission-patch-proposal',
  chatMissionOpenFolder: 'chat:mission-open-folder',
  chatMissionReload: 'chat:mission-reload',
  chatFacileChoice: 'chat:facile-choice',
  chatFacileAnswer: 'chat:facile-answer',
  chatFacileOpenFolder: 'chat:facile-open-folder',
  chatFacileOpenApp: 'chat:facile-open-app',
  chatFacileRenfort: 'chat:facile-renfort',
  chatFacileAppOpen: 'chat:facile-app-open',
  chatFacileAppFolder: 'chat:facile-app-folder',
  orchestraValidateTeam: 'orchestra:validate-team',
  orchestraRouterScore: 'orchestra:router-score',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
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
  /** Atelier 3D (Jarvis Test) : fichier d'une pièce (STL de l'écran 3D), et son dossier. */
  atelierFichier: 'atelier:fichier',
  atelierOuvrirDossier: 'atelier:ouvrir-dossier',
  /** Holo desk (Jarvis Test) : voir `holoCanaux.ts`. */
  ...HoloCanal,
  /** Les yeux (Jarvis Test) : une photo gardée en mémoire dans le PC, par sa référence. */
  yeuxPhoto: 'yeux:photo',
  /** Écran « Yeux » : disponible, une vue (image + état + file, lecture seule), garder une photo. */
  yeuxDisponible: 'yeux:disponible',
  yeuxListe: 'yeux:liste',
  yeuxVue: 'yeux:vue',
  yeuxGarder: 'yeux:garder',
  yeuxAllumer: 'yeux:allumer',
  yeuxBrancher: 'yeux:brancher',
  yeuxRegler: 'yeux:regler',
  yeuxWebcams: 'yeux:webcams',
  yeuxAjouterWebcam: 'yeux:ajouter-webcam',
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
  /** Chronomètre « voix » : la fenêtre commence à dire une réponse. */
  voiceSpeechStarted: 'voice:speech-started',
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
  editionState: 'edition:state',
  editionClaim: 'edition:claim',
  editionCopyOffer: 'edition:copy-offer',
  editionCopy: 'edition:copy',
  carnetGet: 'carnet:get',
  carnetSet: 'carnet:set',
  carnetDismiss: 'carnet:dismiss',
  carnetAnnotate: 'carnet:annotate',
  carnetSundaySeen: 'carnet:sunday-seen',
  carnetThumb: 'carnet:thumb',
  carnetPrepare: 'carnet:prepare',
  notesList: 'notes:list',
  notesCheck: 'notes:check',
  notesErase: 'notes:erase',
  routinesList: 'routines:list',
  routinesSave: 'routines:save',
  printerTest: 'printer:test',
  appendicesStatus: 'appendices:status',
  appendicesSetEnabled: 'appendices:set-enabled',
  appendicesAdd: 'appendices:add',
  appendicesRemove: 'appendices:remove',
  appendicesStopAll: 'appendices:stop-all',
  phoneStatus: 'phone:status',
  phoneSetEnabled: 'phone:set-enabled',
  phoneStartPairing: 'phone:start-pairing',
  phoneCancelPairing: 'phone:cancel-pairing',
  phoneRevoke: 'phone:revoke',
  phoneEvent: 'phone:event',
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
  knowErase: 'know:erase',
  knowEraseAll: 'know:erase-all',
  /** « L'assistant qui sait » (Jarvis Test) : fiche « mon monde », carnet de réponses, documents. */
  savoirEtat: 'savoir:etat',
  savoirFiche: 'savoir:fiche',
  savoirCarnet: 'savoir:carnet',
  savoirRetour: 'savoir:retour',
  savoirCorriger: 'savoir:corriger',
  savoirSupprimer: 'savoir:supprimer',
  savoirExporter: 'savoir:exporter',
  savoirDocumentAjouter: 'savoir:document-ajouter',
  savoirDocumentRetirer: 'savoir:document-retirer',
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
/** Un appendice relié à Jarvis Test (Jarvis Development). Jamais de jeton ici. */
export interface AppendiceView {
  id: string;
  genre: 'oeil' | 'bras' | 'jambes' | 'oreille' | 'sens' | 'main' | 'ecran' | 'energie';
  nom: string;
  piece?: string;
  risque: 'lire' | 'agir' | 'bouger';
  capacites: Array<{ nom: string; description?: string; risque: 'lire' | 'agir' | 'bouger' }>;
  version: string;
  baseUrl: string;
  /** Faux : le jeton est à redonner (pas de chiffrement sur ce PC, ou fichier venu d'ailleurs). */
  hasToken: boolean;
  etat?: 'pret' | 'occupe' | 'arrete' | 'arret_urgence' | 'erreur';
  reachable?: boolean;
  lastSeenAt?: number;
  error?: string;
}

export interface AppendiceStatus {
  /** Faux dans Jarvis Live : les appendices n'existent que dans Jarvis Test. */
  allowed: boolean;
  enabled: boolean;
  /** Faux : le jeton ne peut pas être gardé chiffré, il reste en mémoire. */
  encryption: boolean;
  max: number;
  appendices: AppendiceView[];
}

export type AppendiceAddReply = { ok: true; status: AppendiceStatus } | { ok: false; sentence: string; status: AppendiceStatus };

export interface AppendiceStopAllReply {
  /** Phrase à afficher ; vide s'il n'y avait rien à arrêter. */
  sentence: string;
  status: AppendiceStatus;
}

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
  devices: Array<{ id: string; name: string; createdAt: number }>;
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
  /** Module images : photos jointes (3 au plus, 20 Mo chacune), enregistrées par le processus principal. */
  attachments?: ChatAttachmentInput[];
  /**
   * D'où vient la phrase, pour le carnet des ratés et le journal du tour (Jarvis Test).
   * Absent = la fenêtre. N'est jamais transmis au modèle.
   */
  place?: CarnetPlace;
}

export interface CarnetGroupView {
  id: string;
  type: string;
  rule: string;
  count: number;
  userText: string;
  replyStart: string;
  ids: string[];
  expected?: string;
  category?: RateCategory;
}

/** Phrase du dimanche. `speak` est faux : elle n'est jamais lue à voix haute. */
export interface CarnetSunday {
  text: string;
  speak: false;
  day: string;
}

export interface CarnetView {
  settings: CarnetSettingsFile;
  edition: 'live' | 'test';
  groups: CarnetGroupView[];
  sunday: CarnetSunday | null;
  falseAlarms: Record<string, number>;
}

/** Photo jointe telle que l'interface l'envoie (octets en base64, sans préfixe `data:`). */
export interface ChatAttachmentInput {
  name: string;
  mime: string;
  dataBase64: string;
  /**
   * Les yeux, point 4 : une vidéo lue par la fenêtre (images clés et son), jamais le fichier lui-même.
   * Seulement avec `mime` = `VIDEO_JOINTE_MIME` ; `dataBase64` est alors la première image (aperçu).
   */
  video?: VideoJointe;
}

/** Type d'une pièce jointe « vidéo lue par la fenêtre » (images clés et son, pas le fichier). */
export const VIDEO_JOINTE_MIME = 'video/x-jarvis-images';

export interface SpotifyStatus {
  /** Un identifiant client Spotify est renseigné dans les réglages. */
  configured: boolean;
  /** Un jeton local existe (compte connecté au moins une fois). */
  connected: boolean;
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

/** Événements poussés du processus principal vers l'interface pendant un tour. */
export type ChatEvent =
  | { type: 'started'; conversationId: string; message: ChatMessage }
  | { type: 'delta'; text: string }
  | { type: 'notice'; text: string }
  | {
      type: 'confirm';
      requestId: string;
      toolName: string;
      details: string;
      /** Commande ou action exacte à afficher telle quelle (obligatoire pour `run_command`). */
      command?: string;
      /** Confirmation incompressible : l'interface le signale distinctement. */
      forced?: boolean;
    }
  /**
   * 5.0.60 — chef d'orchestre : l'équipe qui traite la demande et son modèle, avant la réponse.
   * `how` : calcul exact sans modèle, règle express, ou choix du cerveau. Jamais envoyé sans orchestre.
   */
  | {
      type: 'route';
      team: string;
      label: string;
      model: string;
      how: 'calcul' | 'express' | 'cerveau' | 'trieur' | 'mission-directe' | 'direct';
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
    }
  | { type: 'error'; message: string }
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
      /** Développeur facile : un moment important, dit à voix haute si la demande venait de la voix. */
      voiceHint?: string;
    }
  /** Développeur facile : la carte d'une création apparaît dans la discussion, sans rien dire de plus. */
  | { type: 'mission_card'; message: ChatMessage }
  /**
   * Mode direct d'Imager : le modèle a répondu sans appeler generer_image alors que la demande
   * ressemblait à une image. Le bouton « Envoyer à Imager » renvoie `/image <texte>`.
   */
  | { type: 'imager_offer'; text: string }
  /** Atelier 3D (Jarvis Test) : une pièce rendue, à afficher en 3D sous la réponse `messageId`. */
  | { type: 'atelier'; messageId: string; etat: AtelierEtat }
  /** Les yeux (Jarvis Test) : une photo de la caméra de l'imprimante sous la réponse `messageId`. */
  | { type: 'yeux'; messageId: string; photo: PhotoDiscussion }
  | { type: 'done'; conversationId: string; messages: ChatMessage[] };

export type WindowChrome = 'compact' | 'dashboard';

/** CPU, RAM et version lus sur la machine. `null` = pas encore connu. */
export interface MachineSnapshot {
  cpuPercent: number | null;
  logicalCores: number | null;
  ramUsedBytes: number | null;
  ramTotalBytes: number | null;
  version: string | null;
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

export type ReservedName = 'wakeWord' | 'speaker' | 'phone' | 'shortcut';

export interface EditionView {
  id: 'live' | 'test';
  productName: string;
  badge: { label: string; color: string } | null;
  phrase: string;
  held: Record<ReservedName, boolean>;
}

export interface EditionClaimResult {
  ok: boolean;
  sentence?: string;
  state: EditionView;
  settings?: Settings;
}

export interface LiveCopyResult {
  ok: boolean;
  sentence: string;
  guide: string | null;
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
    /** Développeur facile : choix sous « Ça existe déjà », réponse à une question, dossier du projet. */
    facileChoice(choice: 'construire' | 'voir' | 'changer'): Promise<void>;
    facileAnswer(text: string): Promise<void>;
    facileOpenFolder(): Promise<void>;
    facileOpenApp(): Promise<void>;
    /** Étape 3 : réponse à la carte « Claude en renfort » (jamais un appel sans ce clic). */
    facileRenfort(choice: 'oui' | 'non' | 'arrete'): Promise<void>;
    /** Étape 3, « Mes applis » : ouvrir une appli prête, ou son dossier. Rend un message si ça rate. */
    facileAppOpen(id: string): Promise<{ ok: boolean; message: string }>;
    facileAppFolder(id: string): Promise<void>;
    reloadConversationMissions(conversationId: string): Promise<void>;
  };
  orchestra: {
    validateTeam(input: TeamValidationInput): Promise<{ ok: true } | { ok: false; error: string }>;
    /** Dernier score mesuré du trieur, s'il existe. N'active rien. */
    routerScore(): Promise<{ line: string; advice: string } | null>;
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
  /**
   * Atelier 3D (Jarvis Test). Absent de l'aperçu hors Electron. Seulement les fichiers des
   * dossiers de pièces, sous le dossier de l'atelier (nom simple, vérifié côté main).
   */
  atelier?: {
    fichier(dossier: string, fichier: string): Promise<{ ok: true; data: Uint8Array } | { ok: false; error: string }>;
    ouvrirDossier(dossier: string): Promise<{ ok: true } | { ok: false; error: string }>;
  };
  /**
   * Holo desk (Jarvis Test). Absent de l'aperçu hors Electron. Ouvre la fenêtre à part avec la
   * pièce affichée (`null` : la dernière, ou la boîte d'essai). `existe` : l'édition l'a ; `actif` : et il est activé.
   */
  holo?: {
    disponible(): Promise<{ existe: boolean; actif: boolean }>;
    ouvrir(etat: AtelierEtat | null): Promise<{ ok: true } | { ok: false; raison: string }>;
  };
  /** Les yeux (Jarvis Test). Absent de l'aperçu hors Electron. Une photo en mémoire, par sa référence. */
  yeux?: {
    photo(photoId: string): Promise<{ ok: true; type: string; data: Uint8Array; prisA: number } | { ok: false; error: string }>;
    disponible(): Promise<boolean>;
    liste(): Promise<Oeil[]>;
    vue(id: string): Promise<ResultatVueYeux>;
    garder(photoId: string): Promise<{ ok: true; chemin: string } | { ok: false; error: string }>;
    allumer(id: string, allume: boolean): Promise<{ ok: true } | { ok: false; error: string }>;
    brancher(id: string, adresse: string, jeton: string): Promise<{ ok: true } | { ok: false; error: string }>;
    regler(id: string, reglage: { piece?: string; camera?: string }): Promise<{ ok: true } | { ok: false; error: string }>;
    webcams(): Promise<{ id: string; nom: string }[]>;
    ajouterWebcam(appareil: string, piece: string): Promise<{ ok: true; id: string } | { ok: false; error: string }>;
  };
  settings: {
    get(): Promise<{ settings: Settings; status: RuntimeStatus }>;
    set(patch: Partial<Settings>): Promise<{ settings: Settings; status: RuntimeStatus }>;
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
    /** Chronomètre « voix » : premier son d'une réponse dite. Ne transporte rien. */
    speechStarted?(): void;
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
  /** Appendices de Jarvis (Jarvis Test seulement) : registre et « Tout arrêter ». */
  appendices: {
    /** `refresh` : relit l'état de chaque appendice avant de répondre. */
    status(refresh?: boolean): Promise<AppendiceStatus>;
    setEnabled(enabled: boolean): Promise<AppendiceStatus>;
    add(input: { baseUrl: string; token: string }): Promise<AppendiceAddReply>;
    remove(id: string): Promise<AppendiceStatus>;
    stopAll(): Promise<AppendiceStopAllReply>;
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
  notes: {
    list(): Promise<NoteItem[]>;
    check(query: string): Promise<NoteItem | null>;
    erase(query: string): Promise<NoteItem | null>;
  };
  routines: {
    list(): Promise<Routine[]>;
    save(routine: Routine): Promise<Routine[]>;
  };
  printer: {
    test(): Promise<{ ok: boolean; text: string }>;
  };
  carnet: {
    get(): Promise<CarnetView>;
    set(patch: Partial<Pick<CarnetSettingsFile, 'enabled' | 'fenetrePremierMotMs' | 'enceintePremierSonMs'>>): Promise<CarnetView>;
    dismiss(ids: string[]): Promise<CarnetView>;
    annotate(ids: string[], patch: { expected?: string; category?: RateCategory }): Promise<CarnetView>;
    sundaySeen(day: string): Promise<void>;
    thumb(input: { conversationId: string; userText: string; replyText: string }): Promise<void>;
    prepare(): Promise<string>;
  };
  backup: {
    state(): Promise<{ lastAt: number | null; ok: boolean; file: string; error: string }>;
    now(): Promise<{ ok: boolean; file: string; error: string }>;
    list(): Promise<BackupListItem[]>;
    pickDirectory(): Promise<string | null>;
    restore(name: string): Promise<{ ok: boolean; file: string; error: string }>;
  };
  know: {
    summary(): Promise<KnowSummaryItem[]>;
    view(id: string): Promise<KnowLine[]>;
    exportAll(): Promise<{ ok: boolean; error?: string }>;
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
  /**
   * « L'assistant qui sait » (Jarvis Test seulement). Absent dans l'aperçu Vite ; dans Jarvis Live,
   * `etat()` répond `disponible: false` et rien d'autre ne fait quoi que ce soit.
   */
  savoir?: {
    etat(): Promise<SavoirEtatVue>;
    /** Enregistre la fiche ; refusée entière si elle porte une plaque, un VIN ou un numéro de série. */
    ecrireFiche(fiche: unknown): Promise<{ ok: true; fiche: FicheMonde } | { ok: false; raisons: string[] }>;
    carnet(): Promise<EntreeCarnet[]>;
    /** « Ça a marché » / « C'était faux » (ou `null` pour retirer le retour). */
    retour(id: string, retour: 'marche' | 'faux' | null, conversationId?: string): Promise<EntreeCarnet[]>;
    corriger(id: string, reponse: string): Promise<EntreeCarnet[]>;
    supprimer(id: string): Promise<EntreeCarnet[]>;
    exporter(): Promise<{ ok: boolean; error?: string }>;
    /** Ouvre le choix de fichiers (ou d'un dossier) côté main, puis la confirmation, puis range. */
    ajouterDocuments(elementId: string | null, dossier: boolean): Promise<{ messages: string[]; documents: DocumentIndexe[] }>;
    retirerDocument(id: string): Promise<DocumentIndexe[]>;
  };
  /** Absent dans l'aperçu Vite. Live : `held` est faux partout. */
  edition?: {
    state(): Promise<EditionView>;
    claim(name: ReservedName): Promise<EditionClaimResult>;
    onClaimed(listener: (result: EditionClaimResult) => void): () => void;
    copyOffer(): Promise<{ ask: boolean }>;
    copy(choice: 'yes' | 'empty'): Promise<LiveCopyResult>;
  };
}
