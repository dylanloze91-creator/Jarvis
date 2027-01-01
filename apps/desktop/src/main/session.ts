import { existsSync } from 'node:fs';
import type { WebContents } from 'electron';
import {
  Agent,
  lireIdeeDictee,
  reponseAuDoute,
  derniereValeur,
  enCoursNote,
  direCeQuiTourne,
  sansFausseCorrection,
  siRienFait,
  suiteDeCommande,
  phraseSansDemande,
  peutDireFini,
  ditFini,
  type RunningTimer,
  readRequest,
  musicJustPaused,
  timerJustStopped,
  enCoursPourLeTri,
  type EnCours,
  lireReprise,
  REPRISE_A_REDIRE,
  REPRISE_ANNULEE,
  repriseAnnulee,
  buildAuditEntry,
  buildPersonalizationPrompt,
  createMessage,
  newConversation,
  randomId,
  withMessages,
  withoutPast,
  mergeTurn,
  settledMessages,
  upToTurn,
  withSiteBlockPrompt,
  withKnowledgePrompt,
  classifyUtterance,
  EXPRESS_RULES,
  EXPRESS_RULE_TOOLS,
  expressToolReply,
  expressToolRule,
  type DirectOrder,
  type ExpressRule,
  type ToolCallOutcome,
  coderLearningPrompt,
  memoryRetrievalEnabled,
  skillLibraryEnabled,
  learningReminder,
  noteToRecord,
  enforceConstraints,
  debugLog,
  withVoiceOriginNotice,
  activePersona,
  teamPersonaPrompt,
  userFirstName,
  chatProviderConfig,
  activeOrchestra,
  activeRouter,
  addresseeCheckEnabled,
  addresseeUserPrompt,
  ADDRESSEE_SYSTEM_PROMPT,
  CLARIFICATION_TTL_MS,
  followUpAddressee,
  parseAddresseeReply,
  availableTeams,
  clockLinePrompt,
  clockReply,
  detectStockRequest,
  expressTeam,
  isTeamCorrection,
  readStockOutcomes,
  speakStockOutcomes,
  stockNotFoundReply,
  orchestraBasePrompt,
  orchestraProviderConfig,
  coveredByRecap,
  recapPrompt,
  OLLAMA_RECOMMENDED_NUM_CTX,
  modelNumCtx,
  isLongText,
  requestOfLongText,
  longTextFrom,
  lostText,
  textsInView,
  comesBackToText,
  droppedAfterText,
  LOST_TEXT_NOTE,
  LOST_TEXT_REPLY,
  LOST_TEXT_ASK,
  textHereNote,
  droppedTexts,
  DROPPED_TEXT_REPLY,
  dropsGivenText,
  givenTextIds,
  isPlainChat,
  isThanks,
  memoryChoiceIsForText,
  refersToText,
  planCurrentInfoTurn,
  asksToKeep,
  coveredBefore,
  readingMinutes,
  modelServerRole,
  parseRouterReply,
  routerSystemPrompt,
  routerUserPrompt,
  solveArithmetic,
  exactCalc,
  enqueter,
  DE_MEMOIRE,
  affirme,
  suiteTechnique,
  demandeQuelqueChose,
  parleDUnePiece,
  repondEncoreA,
  domaineSavoir,
  valeurDeMemoire,
  estQuestionSavoir,
  type DepsEnquete,
  type CalculEnAttente,
  teamMissedNotice,
  teamAssignment,
  teteOn,
  teteIsHandoff,
  TETE_HANDOFF_NOTICE,
  headTurn,
  isHandoffNotice,
  withoutHandoffNotices,
  TETE_TEAM,
  teamPrompt,
  TEAM_SPECS,
  asksFormula,
  ORCHESTRA_TEAMS,
  chatMissionsEnabled,
  CHAT_MISSION_DIRECT_INTRO,
  CODE_MISSION_TOOL_PROMPT,
  directMissionRequest,
  asksToCancelIt,
  asksToCancelMission,
  maybeCancelsMission,
  applianceReply,
  addsWhatWasSaid,
  deviceLabel,
  earlierTalkNote,
  NOT_RECALLED_REPLY,
  asksAboutMe,
  asksWhatJarvisSaid,
  citeFacts,
  citeRecalled,
  mayBeTold,
  memoryFactAsked,
  saysSomething,
  sharedFactAsked,
  nothingRecalled,
  withoutMoment,
  type RecallAsked,
  type RecalledQuote,
  asksOwnFact,
  isRecallQuestion,
  NOTHING_ABOUT_USER_NOTE,
  personalAsked,
  recallAsked,
  HEAD_CALLED_NOTE,
  lastTalk,
  namedThing,
  talkFollowUp,
  talkHistory,
  WHAT_IS_IT_PROMPT,
  looksLikeHealthIntent,
  musicDoubt,
  musicSoundOrder,
  lectureDuContenu,
  affirmeSurLeLogiciel,
  annonceDansLeLogiciel,
  dernierGeste,
  dernierGesteFait,
  offreAcceptee,
  reditLeGeste,
  filDuLogiciel,
  suiteDuLogiciel,
  lectureDOffice,
  logicielsVises,
  MUST_LOOK_RETRY_NOTE,
  NOTE_AUTRE_EQUIPE,
  nommeUnLogiciel,
  prisesBranchees,
  sansReponsesDeLogiciels,
  CANCEL_POWER_TOOL,
  stopsPowerAction,
  vagueOffDoubt,
  misheardQuantity,
  looksUnintelligible,
  resolveClarification,
  precisionPending,
  hopNote,
  isFreshOrder,
  onlyTells,
  readInitiative,
  readMemoryOrder,
  readTelling,
  TELLING_NOTE,
  TOLD_OF_OTHERS_NOTE,
  tellsOfOthers,
  orderForTurn,
  ruleForTurn,
  recentTools,
  runWithSafetyNet,
  teamTurnSetup,
  teamViewToolNames,
  turnFacts,
  sealPrivateMessages,
  hidePrivateAnswers,
  withoutForgotten,
  withoutPrivateTurns,
  withoutPhotoTurns,
  PRIVATE_ANSWER_ELSEWHERE,
  TEAM_MEMORY_PROMPT,
  type SafetyNetHop,
  musicChoiceIsDoubtful,
  routerSaysNotUnderstood,
  routerSaysFollowUp,
  readFollowUp,
  genericFollowUp,
  lastAction,
  mayBeFollowUp,
  letGoReply,
  teamOfTool,
  type FollowUp,
  type PastAction,
  PLAN_MAX_STEPS,
  PLAN_SYSTEM_PROMPT,
  answersOnly,
  callsTheHead,
  headRequest,
  demandeTicket,
  lireCommande,
  directOrder,
  extractSpotifyPlayQuery,
  type DemandePoint,
  type PhraseEquipe,
  extendPlan,
  hiddenStep,
  isReadOnlyTool,
  looksLikePenseBeteIntent,
  newPlan,
  parsePlan,
  patchMessage,
  planClosing,
  planDropped,
  planOpening,
  RECIPE_OFFER,
  RECIPE_SYSTEM_PROMPT,
  closeRecipes,
  filledSteps,
  foldRequest,
  impliedChanges,
  SHORT_SPEECH_PROMPT,
  asksForMore,
  readMore,
  type ReadingPlace,
  readRecipeAnswer,
  readRecipeChoice,
  sameAsRecipe,
  readRecipeOrder,
  readReplayAnswer,
  recipeBlocked,
  recipeChanges,
  recipeDraft,
  recipeHint,
  recipeKeptReply,
  recipeListReply,
  recipeOpening,
  recipeQuestion,
  recipeRequest,
  recipesFullReply,
  recipeShowReply,
  recipesOn,
  whichRecipeReply,
  type Recipe,
  type RecipeAction,
  type RecipeChange,
  type RecipeDraft,
  planTooLong,
  runPlan,
  saysContinue,
  saysStop,
  splitRequest,
  withoutPlans,
  type PlanRun,
  NO_TEAM_NOTE,
  tellMeWhenDone,
  saysNotUnderstandable,
  UNDERSTANDABLE_SYSTEM_PROMPT,
  understandableUserPrompt,
  MUSIC_DOUBT_QUESTION,
  NOT_UNDERSTOOD_REPLY,
  waitingDuration,
  waitingNews,
  isWaitingOverdue,
  teteRepondATout,
  teteAPart,
  textRoom,
  WAITING_EVERY_MS,
  WAITING_QUIET_MS,
  HEAVY_TURN_DEADLINE_MS,
  ATELIER_NOTE_EQUIPES,
  masquerAtelier,
  pourAtelier,
  type AtelierEtat,
  looksLikeWrittenMissionProposal,
  missionFromUserPhrase,
  PROPOSER_MISSION_TOOL_NAME,
  redactSecrets,
  withAttachmentNotes,
  lastUserHasImageAttachment,
  SPEAKER_SCREEN_TOOL,
  SPEAKER_VOLUME_TOOL,
  parseSpeakerScreenRequest,
  type SpeakerScreenRequest,
  MAX_ATTACHMENTS_PER_MESSAGE,
  type ChatAttachment,
  type ChatMissionProposalPayload,
  type AgentEvent,
  type LLMProvider,
  type OrchestraConfig,
  type OrchestraTeam,
  type ModelPlace,
  type AuditLogStore,
  type ChatDevice,
  type ChatMessage,
  type ConfirmationRequest,
  type Conversation,
  type ConversationStore,
  type ProviderRegistry,
  type HealthReport,
  type Settings,
  type ModelServerRole,
  type ProviderConfig,
  type ToolCall,
  type ToolManager,
  type ToolTurn,
  parseImageCommand,
  detectDirectImageRequest,
  guessProject,
  directFollowUp,
  stripDirectTurns,
  isDirectImageMessage,
  looksLikeImageIntent,
  isImageToolName,
  MODELE_VISION_PROVISOIRE,
  readVx,
  splitVx,
  type VxOrder,
  WEBCAM_SEULEMENT_ICI,
  type DemandeWebcam,
  type VideoYeux,
  type PhotoDiscussion,
  type ImageProject,
  ANNONCE_PIECE_3D,
  NOTE_TETE_OUTILS_3D,
  atelierPasseLaMain,
  demandeOutils3d,
  suiteDePiece3d,
  deciderAtelier,
  dernierAtelier,
  CONTACT_TOOL,
  musicJustPlayed,
  musicLibraryRequest,
  type PendingClarification,
  readPenseBete,
  resolvePending,
  summaryForAction,
  toolCallForAction,
  type PenseBeteAction,
  type PenseBeteDecision,
  type PenseBetePending,
  type PenseBeteReply,
  answersAnyway,
  GAME_HOLD_REPLY,
} from '@jarvis/core';
import type { SavoirDiscussion, Search } from './savoir/discussion.js';
import { describeDirectResult, type ImagesService } from './images/ImagesService.js';
import type { ChatEvent, RuntimeStatus, SendChatInput } from '../shared/ipc.js';
import type { CurrentDiscussion } from './discussion/current.js';
import type { BourseService } from './bourse/service.js';
import type { CommandesService } from './commandes/service.js';
import type { DepensesService, PhraseDepense } from './depenses/service.js';
import type { EquipeService } from './equipe/service.js';
import type { ProjetsService } from './projets/service.js';
import type { RatesService } from './rates/service.js';
import type { NuitService } from './idees/nuit.js';
import type { InitiativeService } from './initiative/service.js';
import { deviceKey, DiscussionMemory } from './discussion/memory.js';
import { Looking } from './looking.js';
import type { LiaisonVx } from './vx/liaison.js';
import type { Yeux } from './yeux/yeux.js';
import type { Parler } from './yeux/regarder.js';
import { planFacts, stepRelay, type PausedPlan, type PlanFacts, type StepOfTurn } from './planTurn.js';
import { IpcChannel } from '../shared/ipc.js';
import { canOfferTeamValidation, validationPathForHow } from './orchestra/teamValidation.js';
import type { PersonalizationStore } from './personalization.js';
import type { ExchangeToKeep, KnowledgeStore } from './knowledge.js';
import type { VoiceBridge } from './voice.js';
import type { LocalLearningController } from './learning/controller.js';
import type { ChatMissionHub } from './chatMission/hub.js';
import { createProposerMissionTool } from './chatMission/proposerMissionTool.js';

/** Délai du cerveau pour choisir une équipe, chargement compris. */
const BRAIN_DEADLINE_MS = 90_000;
/** Seconde question au cerveau quand il a dit « incompris » : un mot, modèle déjà chargé. */
const UNDERSTANDABLE_DEADLINE_MS = 10_000;
/**
 * 5.0.62 — délai de la question « est-ce pour Jarvis ? ». Au-delà, la phrase est traitée comme
 * une demande : mieux vaut répondre pour rien que perdre une vraie question.
 */
const ADDRESSEE_DEADLINE_MS = 10_000;

interface TurnRoute {
  team: OrchestraTeam | 'calcul' | 'horloge' | 'bourse' | 'incompris';
  label: string;
  model: string;
  how: 'calcul' | 'express' | 'ordre' | 'cerveau' | 'trieur';
  /** Les équipes disponibles à ce tour : celles à qui une équipe peut passer la demande (`changer_de_famille`). */
  teams?: OrchestraTeam[];
  /** Réponse déjà prête (calcul) : aucun modèle n'est appelé. */
  reply?: string;
  provider?: LLMProvider;
  /**
   * Règle express à outil : l'outil est appelé sans modèle. `provider` reste celui de l'équipe,
   * qui ne sert que si l'outil échoue.
   */
  expressTool?: ExpressRule;
  /**
   * Ordre évident (`directOrders.ts`) : l'agent de l'équipe appelle l'outil tout de suite (carte,
   * politiques et journal habituels) et répond avec sa phrase, sans appel au modèle.
   */
  order?: DirectOrder;
  /** Jarvis pose une question au lieu d'agir (doute sur la musique) : à retenir pour la réponse. */
  clarify?: PendingClarification;
  /** Modèle lent (la tête, Qwen 4) : nouvelles régulières pendant l'attente, sous ce nom. */
  heavy?: { model: string };
  /** Consigne de plus pour l'équipe, ce tour seulement (demande claire qu'aucune équipe ne sait faire, suite). */
  note?: string;
  /** Le cerveau a dit « suite » : la demande d'avant, complétée, remplace le texte du tour. */
  request?: string;
}

/** Les équipes qui venaient de répondre en parlant, sans outil. */
const TALKED_BEFORE = new Set(['conversation', 'web', 'memoire', 'tete']);

/** Réponse fixe, au même format que les événements de l'agent. */
async function* fixedReply(text: string): AsyncGenerator<AgentEvent> {
  yield { type: 'assistant_delta', delta: text };
  yield { type: 'assistant_message', message: createMessage('assistant', text) };
  yield { type: 'done' };
}

/** Une phrase dite avant la réponse de l'équipe (message à part, puis la suite telle quelle). */
async function* withHandoffNotice(notice: string, run: AsyncGenerator<AgentEvent>): AsyncGenerator<AgentEvent> {
  yield { type: 'assistant_delta', delta: `${notice}

` };
  yield { type: 'assistant_message', message: createMessage('assistant', notice) };
  yield* run;
}

async function* directMissionIntroStream(intro: string): AsyncGenerator<AgentEvent> {
  yield { type: 'assistant_delta', delta: intro };
  yield { type: 'assistant_message', message: createMessage('assistant', intro) };
  yield { type: 'done' };
}

interface SessionDeps {
  registry: ProviderRegistry;
  /** Mode direct de Jarvis Imager (`/image`, demandes repérées par règles) : sans lui, pas de chemin direct. */
  images?: ImagesService;
  /** Les yeux : une photo jointe avec une question. Absents ou coupés : le chemin d'avant. */
  yeux?: Yeux;
  /** VX, le logiciel de montage : « où en est mon montage ? », « dis à VX de… ». Absent ou coupé : le chemin d'avant. */
  vx?: Pick<LiaisonVx, 'active' | 'question' | 'demander'>;
  /** Ouvre l'image produite dans la visionneuse (`shell.openPath`, côté main). */
  openImagePath?: (path: string) => Promise<string | void>;
  /** Le message de l'utilisateur en cours (mot pour mot, photos), pour l'outil `generer_image`. */
  noteUserTurn?: (turn: { text: string; attachments: ChatAttachment[] }) => void;
  tools: ToolManager;
  store: ConversationStore;
  auditLog: AuditLogStore;
  getSettings: () => Settings;
  voice: VoiceBridge;
  personalization: PersonalizationStore;
  knowledge: KnowledgeStore;
  localLearning: LocalLearningController;
  /** 5.0.68 — missions depuis la discussion (après le contrôleur Développeur). */
  getChatMissionHub?: () => ChatMissionHub | null;
  /**
   * Module images : enregistre une photo jointe (dossier des images) et rend la pièce jointe
   * du message. Absent : les photos jointes sont refusées avec un message clair.
   */
  saveAttachment?: (input: { name: string; mime: string; data: Buffer }) => Promise<ChatAttachment>;
  /** Bilan de santé, sans modèle. Absent : la phrase suit le chat habituel. */
  healthReport?: () => Promise<HealthReport>;
  /**
   * Le modèle est-il installé dans Ollama ? Sert à ne proposer la tête (Qwen 4, travail lourd)
   * que si elle est là. Absent : la tête n'est jamais proposée (comme avant).
   */
  hasModel?: (model: string) => Promise<boolean>;
  /**
   * 22 décembre 2026 — transport des modèles lents (la tête, Qwen 4) : un `fetch` sans délai
   * d'en-têtes. Celui de Node coupe à 300 s une réponse qui n'a pas commencé ; Qwen 4 a mis plus
   * de 5 minutes à se charger et sa demande a été coupée. Absent : le `fetch` global, comme le
   * reste du chat (qui le garde dans tous les cas).
   */
  heavyFetch?: typeof fetch;
  /** Mémoire du PC, en octets : elle décide du contexte de la tête (`modelNumCtx`). Absent : 8 192, comme avant. */
  ramBytes?: () => number;
  /** Le modèle est-il chargé dans Ollama ? Sert aux nouvelles (« Je charge Qwen 4… »). Absent : on ne sait pas. */
  isModelLoaded?: (model: string) => Promise<boolean | null>;
  /** « VX se sert de Qwen 4 : j'attends mon tour », ou `null`. Absent : jamais d'attente à dire. */
  heavyWaiting?: () => string | null;
  /** Attend le tour de Qwen 4 et rend de quoi le rendre. Rejette au bout de dix minutes, avec sa phrase. */
  heavyTurn?: (signal: AbortSignal) => Promise<() => void>;
  /** Un jeu tourne : ce modèle le gênerait-il ? `null` : le serveur de modèles habituel. Absent : jamais. */
  game?: { on: () => boolean; holds: (role: ModelServerRole | null) => boolean; answerAnyway: () => void };
  /** Horloge des nouvelles d'attente (essais). Absent : les vraies minuteries. */
  waitingClock?: { everyMs?: number; quietMs?: number; deadlineMs?: number; lookingMs?: number };
  /**
   * Une carte graphique par modèle (réglage `orchestra.cartes`) : l'adresse du serveur de modèles
   * de ce rôle quand les deux serveurs de Jarvis sont prêts, sinon `null`. Absent ou `null` : le
   * serveur habituel (`settings.baseUrl`), comme avant. Ne concerne que le chef d'orchestre.
   */
  ollamaUrlFor?: (role: ModelServerRole) => string | null;
  /**
   * Mode « exemples » : le bloc de consignes des phrases du recueil les plus proches de la demande,
   * pour cette équipe et ses outils présents ('' : rien d'assez proche, ou mode coupé). Absent :
   * les consignes des équipes sont celles d'avant, à l'identique.
   */
  exemplesStyle?: (demande: string, equipe: OrchestraTeam, outils: readonly string[]) => string;
  /**
   * Filet de sécurité (`changer_de_famille`) : une équipe a passé la demande à une autre, qui l'a
   * gardée. Le couple « phrase, bonne équipe, équipe de départ » est noté sur le PC pour le futur
   * trieur (`orchestra/familyChanges.ts`). Absent : rien n'est noté.
   */
  familyChanges?: { record(change: { phrase: string; team: OrchestraTeam; from: OrchestraTeam }): unknown };
  /**
   * Bases du quotidien : listes de choses à faire, rappels / minuteurs / réveils, carnet de notes.
   * Les demandes claires sont lues par règles et faites avant tout modèle. Absent : rien ne change.
   */
  pensebete?: PenseBeteSessionPort;
  /**
   * Lot 5a (25 décembre 2026) — la discussion commune au PC, au téléphone et aux enceintes : sans
   * identifiant, la phrase va dans la discussion en cours. Absent ou coupé : une discussion par appareil.
   */
  discussion?: SharedDiscussion;
  /** Question en attente et dernière équipe de chaque discussion, partagées par les sessions. Absent : propres à celle-ci. */
  memory?: DiscussionMemory;
  /** Le résumé des longues discussions, mis à jour après la réponse (lot 5a). Absent : jamais. */
  recaps?: { after(conversationId: string): void };
  /**
   * Lot 5b — Jarvis retient tout seul ce qui est durable, après la réponse ; « qu'est-ce que tu as retenu
   * aujourd'hui ? », « oublie ça » et « non, c'est faux, mon dentiste c'est… » sont lus par règles. Absent : jamais.
   */
  selfMemory?: {
    after(conversationId: string): void;
    answer(text: string, conversationId: string, aloud: boolean): Promise<string | null>;
    /** « Mon chien s'appelle Rex » : écrit tout de suite, par règles. `true` : c'est dans le carnet. */
    learn(text: string, conversationId: string, from?: ChatDevice): Promise<boolean>;
  };
  /**
   * Lot 5b — les recettes : une demande en plusieurs étapes réussie, gardée après le « oui » de
   * l'utilisateur, puis refaite étape par étape avec ses cartes. Absent : jamais proposées.
   */
  recipes?: RecipePort;
  /**
   * Lot 6 — prendre les devants : « je sors », « quoi de neuf ? », la réponse à la question d'une nouvelle,
   * et ce qui s'ajoute après la réponse au retour de l'utilisateur. Tout par règles. Absent ou sans chef
   * d'orchestre : la session d'avant.
   */
  initiative?: InitiativePort;
  /** Carte 09g — « suis Airbus », « fais-moi le point bourse » : par règles, chiffres de la source. Absent : comme avant. */
  bourse?: Pick<BourseService, 'answer'>;
  /** Carte 09e — « Jarvis, idée… » : gardée mot pour mot, par règles, avec le chef d'orchestre. Absent : comme avant. */
  idees?: { answer(said: string, confirmee?: boolean): Promise<string | null> };
  /** Carte 15b — « j'ai vendu deux bandeaux… » : noté par règles, sans modèle. Le tour est privé. Absent : rien ne change. */
  commandes?: Pick<CommandesService, 'regarde' | 'oublie' | 'repond' | 'prepare' | 'concerne' | 'touche' | 'autreTour' | 'bavardage'>;
  /** Carte 15f — « range ce ticket », avec une photo : lu par les yeux, contrôlé par du code, rangé après son oui. Privé. Absent : rien ne change. */
  depenses?: Pick<DepensesService, 'regarde' | 'oublie' | 'jette' | 'repond' | 'photo'>;
  /**
   * Carte 11a — « où en est l'équipe ? », « qu'est-ce qui m'attend ? », une réponse, un ordre à l'équipe : par règles,
   * avant tout modèle. Absent, ou pas d'équipe sur ce PC : rien ne change.
   */
  equipe?: Pick<EquipeService, 'regarde' | 'oublie' | 'repond'>;
  /** Carte 15a — « où j'en étais ? », sur un projet ou sur tous : par règles, avec le chef d'orchestre. Absent : comme avant. */
  projets?: Pick<ProjetsService, 'regarde' | 'repond'>;
  /** Carte 11b — « non, c'est faux » : le raté est noté en silence, avec le chef d'orchestre. Absent : rien n'est noté. */
  rates?: Pick<RatesService, 'entend' | 'answer'>;
  /** Carte 15c — « creuse cette idée cette nuit » : par règles, avec le chef d'orchestre. Absent : comme avant. */
  nuit?: Pick<NuitService, 'answer'>;
  /** Carte 10 — Internet pour la recherche vérifiée ; le modèle est la tête. Absent : comme avant. */
  savoir?: Pick<DepsEnquete, 'chercher' | 'lire' | 'lirePlan'> & { /** Pourquoi le moteur choisi n'a pas répondu à la dernière recherche. */ refusMoteur?(): string | null };
  /** Autour d'elle : la fiche « Mon monde », le carnet de réponses, et la phrase d'après. Absent : la recherche seule. */
  savoirNotes?: Pick<SavoirDiscussion, 'names' | 'follow' | 'before' | 'after'>;
  /**
   * Une veille, un arrêt ou un redémarrage du PC est annoncé et pas encore parti : « annule » l'arrête
   * alors sans modèle (outils manquants, lot 3a). Absent : rien ne change.
   */
  powerPending?: () => boolean;
  /**
   * Atelier 3D : « fais-moi une boîte », questions, versions, « imprime-la ». Règles seules, avant
   * tout modèle. `null` : la phrase n'est pas pour l'atelier. Absent : rien ne change.
   */
  atelier?: ((input: {
    text: string;
    messages: readonly ChatMessage[];
    place: 'fenetre' | 'telephone' | 'enceinte';
    confirm: (summary: string) => Promise<boolean>;
    progress: (message: string) => void;
  }) => Promise<{ texte: string; etat?: AtelierEtat } | null>) & {
    /** Carte 08c — la phrase colorie la pièce du Holo desk ouvert : ni Imager, ni un plan, ni une suite ne la prennent. */
    pourHolo?: (text: string, place: 'fenetre' | 'telephone' | 'enceinte') => boolean;
  };
}

/** Ce que la session attend du service des bases du quotidien (`main/pensebete/service.ts`). */
export interface PenseBeteSessionPort {
  /** Listes et notes qui existent, et si quelque chose sonne : de quoi lire la phrase. */
  context(): Promise<{ lists: string[]; notes: string[]; ringing: boolean }>;
  act(action: PenseBeteAction): Promise<PenseBeteReply & { confirm?: PenseBeteAction; nothing?: boolean }>;
  /** L'utilisateur parle à Jarvis : les répétitions d'une sonnerie s'arrêtent. */
  hush?(): Promise<void>;
  /** L'heure du PC (essais). */
  now?(): number;
  /** Carte 04n — les minuteurs qui tournent, tels qu'on les dit, puis avec de quoi les arrêter. */
  running?(): Promise<{ timers: string[]; named: RunningTimer[] }>;
}

/** Ce que la session attend du carnet de recettes (`recettes/book.ts`). */
export interface RecipePort {
  all(): Promise<Recipe[]>;
  /** Faut-il proposer de garder cette suite d'étapes ? Une seule fois par suite. */
  offer(draft: RecipeDraft): Promise<boolean>;
  /** `null` : le carnet est plein, rien n'est gardé. */
  keep(draft: RecipeDraft, name?: string): Promise<Recipe | null>;
  used(id: string): Promise<void>;
  act(action: RecipeAction): Promise<{ ok: boolean; text: string }>;
}

/** Ce que la session attend des initiatives de Jarvis (`initiative/service.ts`). */
export type InitiativePort = Pick<InitiativeService, 'on' | 'asking' | 'reply' | 'answer' | 'after' | 'workDone'>;

/** Ce que la session attend de la discussion en cours (`discussion/current.ts`). */
export type SharedDiscussion = Pick<CurrentDiscussion, 'on' | 'peek' | 'current' | 'isFresh' | 'note'>;

/** Un tour pris par les bases du quotidien : la réponse, et l'action faite s'il y en a une. */
/** Le temps de lire une fiche technique. */
const CALC_WAIT_MS = 5 * 60_000;

interface PenseBeteTurn {
  reply: string;
  /** L'équipe affichée ; absente : Quotidien. */
  team?: OrchestraTeam;
  /** Le nom affiché, s'il n'est pas celui de l'équipe. */
  label?: string;
  /** Un client, un prix : ni mémoire, ni apprentissage, ni service en ligne. */
  private?: true;
  pending?: PenseBetePending;
  /** « Dis-m'en plus » : où la lecture s'arrête cette fois. */
  reading?: ReadingPlace | null;
  done?: PenseBeteDone;
  /** « Pas des pâtes, du riz » : le retrait, fait avant l'ajout. */
  before?: PenseBeteDone;
  /** « Oublie ce que tu sais sur… » : la réponse redit ce qui est oublié, plus rien ne la relit (carte 04l). */
  forgotten?: true;
}

interface PenseBeteDone {
  name: string;
  arguments: Record<string, unknown>;
  summary: string;
  ok: boolean;
  content: string;
  durationMs: number;
}

/**
 * Fait le pont entre l'agent (dans `@jarvis/core`) et l'interface : un tour de
 * conversation, ses événements de streaming, ses demandes de confirmation et
 * la persistance du résultat.
 */
/** La dernière réponse de Jarvis finissait par une question. */
function endsWithQuestion(messages: readonly ChatMessage[]): boolean {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message?.role !== 'assistant') continue;
    return typeof message.content === 'string' && /\?\s*$/.test(message.content.trim());
  }
  return false;
}

/**
 * Règle express à outil : l'outil de lecture est appelé sans modèle, et la discussion garde les
 * mêmes messages que si le modèle l'avait appelé (appel, résultat, réponse). C'est voulu : avec
 * une réponse toute faite sans trace d'outil, le modèle imitait ensuite ce tour et répondait à la
 * demande suivante sans appeler d'outil (banc du 19 novembre 2026 : 1 sur 10).
 * Outil en échec : rien n'est montré, l'équipe répond avec son modèle (`fallback`).
 */
async function* expressToolRun(
  rule: ExpressRule,
  tools: ToolManager,
  signal: AbortSignal,
  onFailure: (outcome: ToolCallOutcome) => void,
  fallback: AsyncGenerator<AgentEvent>,
): AsyncGenerator<AgentEvent> {
  const call = { id: randomId(), name: rule.outil ?? '', arguments: {} };
  let outcome: ToolCallOutcome | null = null;
  try {
    outcome = await tools.execute(call, { signal, requestConfirmation: async () => false });
  } catch {
    outcome = null;
  }
  if (!outcome || outcome.status !== 'ok' || !outcome.content.trim()) {
    if (outcome) onFailure(outcome);
    yield* fallback;
    return;
  }
  yield { type: 'assistant_message', message: createMessage('assistant', '', { toolCalls: [call] }) };
  yield { type: 'tool_start', call };
  const toolMessage = createMessage('tool', outcome.content, {
    toolCallId: call.id,
    toolName: call.name,
    toolStatus: outcome.status,
  });
  yield { type: 'tool_result', outcome, message: toolMessage };
  const text = expressToolReply(rule, outcome.content);
  yield { type: 'assistant_delta', delta: text };
  yield { type: 'assistant_message', message: createMessage('assistant', text) };
  yield { type: 'done' };
}

/** Ce que `readPlan` a lu : un plan neuf, ou la suite d'un plan en pause. */
type PlanStart =
  | { kind: 'neuf'; conversation: Conversation; run: PlanRun; facts: PlanFacts }
  | { kind: 'reponse' | 'suite' | 'abandon'; conversation: Conversation; paused: PausedPlan };

/** Un tour ordinaire dont `readPlan` sait déjà quelque chose : l'équipe, la réponse, ou la phrase à suivre. */
type KnownTurn =
  | { kind: 'tete' }
  | { kind: 'dit'; conversation: Conversation; reply: PenseBeteTurn }
  | { kind: 'rendu'; conversation: Conversation; text: string };

/** Les équipes à prévenir qu'un long texte de la discussion n'est plus sous leurs yeux. */
const LOST_TEXT_TEAMS: ReadonlySet<OrchestraTeam> = new Set<OrchestraTeam>(['conversation', 'memoire', TETE_TEAM, 'web', 'fichiers']);

/** Au-delà, « la vidéo » ne parle plus de VX. */
const VX_TALK_MS = 10 * 60_000;
/** « C'est prêt ? » après un tour sur VX peut parler du repas : le modèle juge si c'est pour Jarvis. */
const ROOM_TALK = /^\s*(?:et\s+)?(?:c['’]|il\s|elle\s|ça\s+y\s)\s*est\b/iu;

/**
 * Ce que l'utilisateur a dit dans une discussion, et rien d'autre (décision du 30/12) : ni une réponse de Jarvis, ni une question,
 * ni un tour privé, ni un texte lâché (« oublie ce texte ») avec tout ce qui en a été dit.
 */
function toldHere(messages: readonly ChatMessage[]): ChatMessage[] {
  const dropped = droppedTexts(messages);
  const told: ChatMessage[] = [];
  let given: string | null = null;
  for (const message of withoutPrivateTurns(settledMessages([...messages]))) {
    if (message.role !== 'user' || message.news || isDirectImageMessage(message) || hiddenStep(message) || !message.content.trim()) continue;
    const ends = given !== null && droppedTexts(messages.slice(0, messages.findIndex((one) => one.id === message.id) + 1)).has(given);
    if (dropped.has(message.id)) given = message.id;
    const asks = !message.content.includes('?') && isRecallQuestion(message.content, new Date(message.createdAt));
    if (given === null && !asks && saysSomething(message.content)) told.push(message);
    if (ends && !dropped.has(message.id)) given = null;
  }
  return told;
}

const PICKS = /^(?:(?:bon|ok|d'accord|finalement|alors|allez|oui),? )*(?:je|on) (?:vais |va )?(?:prends?|prendre|gardes?|garder|choisi[st]|pars? sur|partir sur) .{2,40}$/;
/** Une demande de cette discussion parle du sujet, et Jarvis y a vraiment répondu (pas par la phrase fixe). */
function answeredAbove(messages: readonly ChatMessage[], subjects: readonly string[]): boolean {
  let about = false;
  return withoutPrivateTurns(settledMessages([...messages])).some((message) => {
    if (message.role === 'user') {
      const plain = foldRequest(message.content);
      about = !saysSomething(message.content) && subjects.every((word) => plain.includes(word));
      return false;
    }
    return about && message.role === 'assistant' && message.content.trim() !== '' && message.content !== NOT_RECALLED_REPLY && !/^(?:Tu m’as dit|J’ai noté) /.test(message.content);
  });
}

export class ChatSession {
  private readonly pendingConfirmations = new Map<string, (approved: boolean) => void>();
  private controller: AbortController | null = null;
  /** Le tour en cours joue un plan : une étape finie ne libère pas `controller`, « stop » arrête tout. */
  private planController: AbortController | null = null;
  /** 5.0.62 : un envoi plus récent rend caduque une vérification de destinataire en cours. */
  private sendSeq = 0;
  /** Fenêtre, téléphone et chaque enceinte ont leur question Spotify. */
  private readonly spotifyVoiceSessionId = randomId();
  /** Dernière équipe, pièce 3D et question en attente de chaque discussion : communes aux appareils (lot 5a). */
  private readonly memory: DiscussionMemory;

  constructor(private readonly deps: SessionDeps) {
    this.memory = deps.memory ?? new DiscussionMemory();
  }

  private async turnContext(
    settings: Settings,
    text: string,
    source: 'text' | 'voice',
    /** 5.0.60 (orchestre) : consigne de base et fragments à ajouter. Absent : le prompt d'avant. */
    orchestra?: { base: string; siteBlock: boolean; knowledge: boolean; learn?: boolean },
    /** Jarvis venait de poser une question : « non… » y répond, ce n'est pas une correction à retenir. */
    afterQuestion = false,
  ): Promise<{
    systemPrompt: string;
    /** Les deux morceaux de `systemPrompt` : ce qui ne change pas, et ce que la mémoire ajoute à cette phrase. */
    base: string;
    memory: string;
    learningReview?: (reply: string) => string | null;
    learningFinalize?: (reply: string) => string;
  }> {
    const personal =
      withVoiceOriginNotice(orchestra?.base ?? settings.systemPrompt, source) +
      buildPersonalizationPrompt(await this.deps.personalization.get());
    const base = orchestra
      ? // Équipe Mémoire : sa consigne cite les outils regroupés qu'elle voit (`teamFacades.ts`), pas
        // ceux du chat sans chef d'orchestre.
        [personal, orchestra.siteBlock ? withSiteBlockPrompt('') : '', orchestra.knowledge ? TEAM_MEMORY_PROMPT : '']
          .map((part) => part.trim())
          .filter(Boolean)
          .join(' ')
      : withKnowledgePrompt(withSiteBlockPrompt(personal));
    const learningOn = settings.localLearning?.enabled !== false;
    if (!learningOn) return { systemPrompt: base, base, memory: '' };
    const kind = classifyUtterance(text);
    const knowledge = this.deps.knowledge;
    // `learn: false` : une seconde équipe reprend la même phrase (filet de sécurité), déjà notée.
    if (kind !== 'one-off' && knowledge.applyLearning && orchestra?.learn !== false) {
      await knowledge
        .applyLearning(noteToRecord({ id: randomId(), text, now: Date.now(), kind, afterQuestion }))
        .catch(() => undefined);
    }
    const recall = knowledge.promptLearning ?? knowledge.relevantLearning;
    const hits = recall ? await recall.call(knowledge, text, 4).catch(() => []) : [];
    const dev = settings.developer;
    const memory = coderLearningPrompt(hits, {
      query: text,
      memory: memoryRetrievalEnabled(dev),
      skills: skillLibraryEnabled(dev),
    });
    const trusted = hits.filter(
      (item) =>
        // Un fait retenu tout seul n'est jamais une règle à faire respecter.
        !item.retained &&
        (item.origin === 'user' || item.origin === 'mission') &&
        !(item.type === 'experience' && item.hint),
    );
    const finalize = (reply: string): string => {
      const checked = enforceConstraints(reply, trusted, { limit: dev?.maxFixAttempts });
      if (settings.debugLogging) {
        for (const line of checked.trace) debugLog(true, 'contrainte', `${line.stage} : ${line.detail}`);
      }
      return checked.ok ? checked.source : reply;
    };
    return {
      systemPrompt: memory ? `${base}\n\n${memory}` : base,
      base,
      memory,
      ...(trusted.length
        ? { learningReview: (reply: string) => learningReminder(reply, trusted), learningFinalize: finalize }
        : {}),
    };
  }

  status(): RuntimeStatus {
    const settings = this.deps.getSettings();
    const { provider, fellBack } = this.deps.registry.createOrFallback(chatProviderConfig(settings));
    return {
      providerId: provider.id,
      providerLabel: provider.label,
      model: provider.model,
      usingFallback: fellBack,
      voiceKeyConfigured: this.deps.voice.hasApiKey(),
    };
  }

  cancel(): void {
    this.ideaAsked = null;
    this.controller?.abort();
    this.controller = null;
    for (const resolve of this.pendingConfirmations.values()) resolve(false);
    this.pendingConfirmations.clear();
  }

  respondConfirmation(requestId: string, approved: boolean): void {
    const resolve = this.pendingConfirmations.get(requestId);
    if (!resolve) return;
    this.pendingConfirmations.delete(requestId);
    resolve(approved);
  }

  async send(sender: WebContents, input: SendChatInput): Promise<void> {
    const heardAt = Date.now();
    const emit = (event: ChatEvent): void => {
      if (!sender.isDestroyed()) sender.send(IpcChannel.chatEvent, event);
    };

    // 5.0.62 — une phrase dite sans « Jarvis » pendant la discussion : lui est-elle adressée ?
    // Vérifié avant d'annuler quoi que ce soit : une conversation dans la pièce ne coupe rien.
    const seq = (this.sendSeq += 1);
    if (input.source === 'voice' && input.followUp) {
      const checkSettings = this.deps.getSettings();
      // Carte 09e — « idée… » s'adresse à Jarvis : aucun modèle ne la lit pour en juger. Dans le doute, elle est jugée comme une autre.
      const dictee = lireIdeeDictee(input.text);
      const idea = Boolean(this.deps.idees) && activeOrchestra(checkSettings) !== null && ((dictee !== null && !dictee.doute) || (this.ideaPending() !== null && reponseAuDoute(input.text) !== null));
      // Carte 15b — une vente, ou « en tout » juste après « en tout, ou chacun ? » : pour Jarvis, sans qu'un modèle en juge.
      const forOrders = activeOrchestra(checkSettings) === null ? null : this.deps.commandes?.regarde(input.text, deviceKey(chatDevice(input.place)), input.conversationId);
      const ordersFirst = forOrders ? !['ordre', 'laquelle'].includes(forOrders.sorte) || (forOrders.sorte === 'ordre' && forOrders.ordre.sorte === 'vente') : false;
      // Carte 15f — « oui », « 42,90 », juste après « je range cette dépense ? » : pour Jarvis.
      const forExpenses = activeOrchestra(checkSettings) !== null && this.readExpense(input)?.sorte === 'suite';
      // Carte 11a — « oui », juste après une question de l'équipe : la réponse est pour Jarvis.
      const forTeam = this.readTeam(input)?.sorte === 'reponse';
      if (!idea && !ordersFirst && !forExpenses && !forTeam && addresseeCheckEnabled(checkSettings.voice)) {
        // Discussion commune : la phrase se juge avec la discussion en cours, sans en ouvrir une neuve.
        const heard =
          input.conversationId === null && this.deps.discussion?.on()
            ? { ...input, conversationId: await this.deps.discussion.peek().catch(() => null) }
            : input;
        const addressed = await this.addressedToJarvis(checkSettings, heard).catch(() => true);
        if (seq !== this.sendSeq) return;
        if (!addressed) {
          if (checkSettings.debugLogging) debugLog(true, 'voix', 'phrase de suivi pas pour Jarvis : ignorée');
          emit({ type: 'not_addressed', text: input.text });
          return;
        }
      }
    }

    if (this.deps.game?.on() && answersAnyway(input.text)) {
      this.deps.game.answerAnyway();
      if (this.heldForGame) input = { ...input, text: this.heldForGame };
    }
    this.heldForGame = null;
    // Carte 09e — « C'est une idée à garder ? » : la question ne vaut que pour la phrase d'après, dans la même discussion.
    const asked = this.ideaPending();
    this.ideaAsked = null;
    const here = asked && (!input.conversationId || input.conversationId === asked.conversation) && !input.attachments?.length;
    const kept = here ? reponseAuDoute(input.text) : null;
    this.ideaReply = asked && kept ? { said: asked.said, kept } : null;
    // « Non » : la phrase d'avant était une demande. Elle suit son chemin, comme si elle venait d'être dite.
    if (asked && kept === 'non') input = { ...input, text: asked.said };
    this.askedNow = input.text;
    // Carte 11a — lue une fois, ici : la question de l'équipe ne vaut que pour la phrase d'après.
    this.teamPhrase = this.ideaReply ? null : this.readTeam(input);
    if (!this.teamPhrase) this.deps.equipe?.oublie(deviceKey(chatDevice(input.place)));
    this.cancel();
    const controller = new AbortController();
    this.controller = controller;
    // Lot 5a (25 décembre 2026) — « mets du jazz et monte le volume à 70 » : une étape à la fois.
    const orders = this.deps.commandes;
    const plan =
      (await this.missionStop(input)) ??
      (this.ideaReply ? null : await this.newsReply(input).catch(() => null)) ??
      (await this.expenseTurn(input)) ??
      (await this.orderTurn(input)) ??
      (await this.readOn(input)) ??
      (await this.readPlan(input, controller.signal).catch((error: unknown) => {
        console.error('[jarvis] demande en plusieurs étapes non lue :', error);
        return null;
      }));
    // Carte 15b — une question (« en tout, ou chacun ? ») ne vaut que pour la phrase d'après.
    const taken = plan?.kind === 'dit' && plan.reply.private ? plan.reply.label : null;
    // Une vente ferme la question du ticket, et l'inverse : « le total c'est 40 » parle de la dernière.
    if (taken !== 'Commandes') {
      orders?.oublie(deviceKey(chatDevice(input.place)));
      orders?.autreTour(input.conversationId ?? (this.deps.discussion?.on() ? await this.deps.discussion.peek().catch(() => null) : null));
    }
    if (taken !== 'Dépenses') this.deps.depenses?.oublie(deviceKey(chatDevice(input.place)));
    const known = plan?.kind === 'tete' || plan?.kind === 'dit' || plan?.kind === 'rendu' ? plan : null;
    if (plan && !known && (await this.planTurn(sender, input, controller, plan as PlanStart))) return;
    const how: Parameters<ChatSession['turn']>[3] = {
      heardAt,
      ...(known?.kind === 'tete' ? { team: TETE_TEAM } : {}),
      ...(known?.kind === 'dit' ? { conversation: known.conversation, answered: known.reply } : {}),
      ...(known?.kind === 'rendu' ? { conversation: known.conversation, instead: known.text } : {}),
    };
    await this.turn(sender, input, controller, how);
    await how.apres?.();
    // Le tour est sorti avant (VX, une webcam) : la question de l'équipe ne vaut plus.
    if (this.teamPhrase) {
      this.teamPhrase = null;
      this.deps.equipe?.oublie(deviceKey(chatDevice(input.place)));
    }
  }

  /**
   * Un tour de la discussion. `step` : une étape d'un plan ; `team` : l'équipe est déjà choisie ;
   * `answered` : la réponse aussi ; `instead` : la demande d'avant, que ce « non » rend au chemin habituel.
   */
  private async turn(
    sender: WebContents,
    received: SendChatInput,
    controller: AbortController,
    how: { step?: StepOfTurn; team?: OrchestraTeam; heardAt?: number; conversation?: Conversation; answered?: PenseBeteTurn; instead?: string; /** Rempli par le tour : à faire une fois qu'il est écrit. */ apres?: () => Promise<void> } = {},
  ): Promise<void> {
    /** Le texte rejoué après une question de Jarvis (« oui ») remplace celui du tour, pas celui du message. */
    let input = received;
    const { step } = how;
    /** Une étape d'après n'est jamais la correction de celle d'avant. */
    const nextStep = step !== undefined && step.index > 0 && !step.answer;
    /** Un très long texte confié à la tête : ses phrases ne sont pas des ordres, aucune règle ne les lit. */
    const pasted = how.team === TETE_TEAM && isLongText(received.text);
    /** « Je regarde. » si la réponse se fait attendre (équipes du chef d'orchestre ; un plan a sa propre annonce). */
    let looking: Looking | null = null;
    const emit = (event: ChatEvent): void => {
      looking?.saw(event);
      if (!sender.isDestroyed()) sender.send(IpcChannel.chatEvent, event);
    };
    let conversationId = input.conversationId ?? '';
    const device = chatDevice(input.place);
    const superseded = (): boolean =>
      controller.signal.aborted && this.controller !== null && this.controller !== controller;
    try {
    const settings = this.deps.getSettings();
    const discussion = this.deps.discussion?.on() ? this.deps.discussion : null;
    const stored = how.conversation ?? (await this.loadConversation(input.conversationId, discussion));
    // Ce que ce tour lit : sans la phrase d'un autre appareil encore sans réponse, ni, hors de la
    // fenêtre du PC, une réponse tirée d'un contenu privé (le presse-papiers).
    const conversation: Conversation = {
      ...stored,
      // Une demande en plusieurs étapes se lit comme autant d'échanges.
      messages: withoutHandoffNotices(withoutPlans(visibleFrom(device, settledMessages(stored.messages)))),
    };
    conversationId = conversation.id;
    // Carte 11b — se plaint-il de la réponse d'avant ? Noté sur le PC une fois ce tour écrit, sans rien y changer.
    if (!step && !how.instead && activeOrchestra(settings)) {
      const outil = conversation.messages.findLast((message) => message.role === 'user' || (message.role === 'tool' && message.toolName))?.toolName;
      const equipe = teamOfTool(outil ?? null, this.memory.lastTeam.get(conversation.id) ?? null, new Set(ORCHESTRA_TEAMS));
      how.apres = async () => this.deps.rates?.entend(received.text, conversation, equipe, async () => (await this.deps.store.get(conversation.id))?.messages ?? []);
    }
    /** Enceinte ou Siri : une ou deux phrases sont dites, le reste se lit à l'écran. */
    const aloud = withoutScreen(input.place);
    this.memory.toldAloud(conversation.id, device, null);
    // La réponse à une question que VX a posée pendant un plan (« de deux secondes ») est pour VX.
    const askedByVx = this.vxAsked.get(conversation.id);
    this.vxAsked.delete(conversation.id);
    const answersVx = step?.answer === true && this.deps.vx?.active() === true && askedByVx?.plan === step.plan && askedByVx.index === step.index;
    const vx = this.vxOrder(input, conversation.id) ?? (answersVx ? { kind: 'demande' as const, texte: input.text } : null);
    this.memory.vxTalk.delete(conversation.id);
    if (vx) {
      const talk = { at: Date.now() };
      this.memory.vxTalk.set(conversation.id, talk);
      await this.vxTurn(sender, emit, conversation, input, vx, controller, superseded, device, step);
      // Compté depuis la réponse (VX peut mettre plusieurs minutes), sauf si on a parlé d'autre chose entre-temps :
      // l'entrée n'est alors plus celle de ce tour.
      talk.at = Date.now();
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    // Carte 15f — « range ce ticket », avec sa photo : avant les yeux et Imager.
    if (this.deps.depenses && input.attachments?.length && !input.video && activeOrchestra(settings) && demandeTicket(input.text)) {
      await this.ticketTurn(emit, conversation, input, controller, superseded, device);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    // Les yeux : une photo jointe avec une question est regardée, en mémoire seulement ; une demande
    // d'image (« fais-en un sticker ») reste à Imager.
    const montree = input.attachments?.length ? this.deps.yeux?.recevoir(input.attachments, input.text) : null;
    // « Regarde le bureau » : la photo d'une webcam cochée, seulement depuis la fenêtre du PC.
    const webcam = montree || input.video || input.attachments?.length ? null : (this.deps.yeux?.demandeWebcam(input.text) ?? null);
    if (webcam) {
      const vu = input.place && input.place.kind !== 'fenetre' ? { dit: WEBCAM_SEULEMENT_ICI } : webcam;
      await this.yeuxTurn(emit, settings, conversation, input, vu, controller, superseded, device, step);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    if (input.video) {
      const lue = this.deps.yeux?.recevoirVideo(input.video) ?? { dit: 'Les yeux sont coupés.' };
      await this.yeuxTurn(emit, settings, conversation, input, lue, controller, superseded, device, step);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    if (montree) {
      await this.yeuxTurn(emit, settings, conversation, input, montree, controller, superseded, device);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    // Photos jointes : enregistrées sur le disque avant le tour ; seul leur chemin ira au modèle.
    const attachments = await this.saveAttachments(input);
    this.deps.noteUserTurn?.({ text: how.instead ?? input.text, attachments });
    // 22 décembre 2026 — Jarvis avait posé une question dans le doute (« Tu veux dire 1000 watts ? »,
    // « Tu veux que je mette de la musique ? ») : « oui » rejoue la demande corrigée, « non » l'abandonne,
    // autre chose est une nouvelle demande. Le message enregistré reste ce que l'utilisateur a dit.
    // Carte 04n (correcteur, 30/12) — « Je l'arrête ? », puis une demande à VX ou un coup d'œil à la webcam, puis « oui » :
    // le minuteur était arrêté. Ces tours sortent avant d'arriver ici ; la question ne vaut que juste après sa phrase.
    const stopAsked = this.memory.dailyQuestions.get(conversation.id);
    if (stopAsked?.kind === 'timer-stop' && stopAsked.after !== conversation.messages.findLast((message) => message.role === 'user')?.id) this.memory.settle(conversation.id, 'dailyQuestions');
    // Carte 04m — la réponse à une question de Jarvis (« De combien de temps ? — 10 minutes, non, 12 ») : la
    // valeur dite en dernier est la réponse. Le message enregistré reste ce qui a été dit.
    const lastValue =
      !how.instead && !attachments.length && activeOrchestra(settings) && (this.memory.questions.has(conversation.id) || this.memory.dailyQuestions.has(conversation.id))
        ? derniereValeur(input.text)
        : null;
    if (lastValue) input = { ...input, text: lastValue };
    const said = input.text;
    if (how.instead) input = { ...input, text: how.instead };
    const asked = this.memory.questions.get(conversation.id);
    /** La question en attente a été posée sur un autre appareil : une phrase sans rapport ne l'efface pas. */
    const askedElsewhere = this.memory.askedElsewhere(conversation.id, device);
    const read = asked && !attachments.length && !how.instead ? resolveClarification(asked, said) : null;
    // Un ordre sans rapport donné à la place de la réponse (« mets un minuteur de dix minutes ») :
    // une nouvelle demande, pas une précision.
    const answer =
      asked?.kind === 'precision' &&
      read?.action === 'replay' &&
      isFreshOrder(said, asked.team ?? '', new Set(availableTeams(this.deps.tools.teamSchemas().map((tool) => tool.name))))
        ? null
        : read;
    if (asked && (!askedElsewhere || (answer !== null && answer.action !== 'ignore'))) this.memory.settle(conversation.id, 'questions');
    const replayed = answer?.action === 'replay';
    if (answer?.action === 'replay') input = { ...input, text: answer.text };
    // 24 décembre 2026 — la question venait d'une équipe (`demander_precision`, ou une question écrite en
    // texte) : la demande, complétée par la réponse, lui revient telle quelle, sans repasser par les
    // règles ni par le tri. Sauf l'équipe Conversation, qui n'a aucun outil : « ouvre l'appli » s'y était
    // perdu, et la demande complétée (« … (précision : Discord) ») repasse par le tri.
    const askedTeam =
      replayed && asked?.kind === 'precision' && asked.team && asked.team !== 'conversation' && ORCHESTRA_TEAMS.includes(asked.team as OrchestraTeam) &&
        // « Le son du PC ou de la musique ? — la musique » : la demande change d'équipe, les règles la donnent à la Musique.
        !(asked.team === 'pc' && musicSoundOrder(input.text))
        ? (asked.team as OrchestraTeam)
        : undefined;
    // Une unité écrite comme la dictée l'entend, avec son chiffre (« 1000 ouates ») : corrigée sans rien demander.
    const quantity = replayed || pasted || attachments.length ? null : misheardQuantity(input.text, conversation.messages);
    if (quantity?.corrected) input = { ...input, text: quantity.corrected };
    // Carte 04m — « à 18 heures, non, plutôt à 19 heures » : les règles rapides agissaient sur la première valeur.
    // Dès qu'une reprise est possible, aucune d'elles n'agit : la phrase entière va au modèle de l'équipe que les
    // règles auraient choisie, comme la réponse à une question d'équipe. Un seul nombre avant et après : récrite.
    // L'atelier 3D n'a pas de modèle pour ça : Jarvis demande de redire. Le message enregistré reste ce qui a été dit.
    const repair =
      replayed || pasted || attachments.length || how.instead || asked !== undefined || this.memory.dailyQuestions.has(conversation.id) || !activeOrchestra(settings)
        ? null
        : lireReprise(input.text);
    if (repair?.kind === 'corrigee') input = { ...input, text: repair.text };
    const repaired = repair?.kind === 'reprise';
    /**
     * La seule porte : un texte collé, ou une phrase où l'on se reprend. Aucune règle sans modèle ne la lit
     * (nouvelles, bourse, carnet, calcul, suites, souvenirs, quotidien, musique, atelier, Imager) : elle va au modèle.
     * Toute règle nouvelle de ce tour doit la respecter ; `reprise-session.test.ts` les énumère.
     */
    /**
     * Carte 04o — il raconte ce que fait ou dit quelqu'un d'autre (« mon voisin met deux réveils ») : ce n'est pas un
     * ordre. Même porte : aucune règle n'agit, et l'équipe Conversation, qui n'a aucun outil, répond d'une phrase.
     * Ce qu'il dit de ses proches reste retenu comme avant (`telling`).
     */
    const narrated =
      !repair && !replayed && !pasted && !attachments.length && !how.instead && !how.team && asked === undefined && !this.memory.dailyQuestions.has(conversation.id) &&
      Boolean(activeOrchestra(settings)) && tellsOfOthers(input.text);
    const unsure = pasted || repaired;
    /**
     * Carte 15g — « dans Blender, ajoute un cube » : la phrase nomme un logiciel branché. Même porte : aucune règle
     * (atelier, lumières, listes, suites) ne la prend, elle va à l'équipe Logiciels.
     */
    const software =
      !repair && !replayed && !pasted && !narrated && !attachments.length && !how.instead && !how.team && asked === undefined && !this.memory.dailyQuestions.has(conversation.id) &&
      Boolean(activeOrchestra(settings)) && logicielsVises(input.text, this.software()).length > 0;
    const noRules = unsure || narrated || software;
    const repairTeam = !repaired
      ? undefined
      : looksLikePenseBeteIntent(input.text)
        ? ('quotidien' as OrchestraTeam)
        : (expressTeam({ text: input.text, history: [], available: new Set(availableTeams(this.deps.tools.teamSchemas().map((tool) => tool.name))), logiciels: this.software() }) ??
          directOrder(input.text)?.team ??
          undefined);
    // L'atelier 3D n'a pas de modèle pour une reprise, et Imager dessine la phrase mot pour mot : Jarvis demande de redire.
    const unsureRepair =
      repaired &&
      (repairTeam === 'images' || (!repairTeam && Boolean(this.deps.atelier) && pourAtelier(input.text, conversation.messages)));
    const precisionTeam = askedTeam ?? repairTeam ?? (software ? ('logiciels' as OrchestraTeam) : undefined);
    // Mode direct de Jarvis Imager : `/image …` ou une demande repérée par règles part à Imager sans
    // aucun modèle de langage ; le tour est marqué `direct` et jamais renvoyé au modèle ensuite.
    // Atelier 3D : une demande de pièce passe avant (« dessine-moi un boîtier… »).
    // Outils 3D (21 décembre 2026) : ce que l'atelier n'a pas (queue d'aronde, patte de fixation,
    // insert…, ou une pièce qu'il ne connaît pas) va à la tête, qui a les outils `cao_*`.
    // Bases du quotidien (24 décembre 2026) : liste de choses à faire, rappel, minuteur, réveil, note.
    // Une demande claire est faite ici, par règles, avant l'atelier, Imager et tout modèle.
    // « Annule » pendant le délai d'un arrêt du PC : tout de suite, avant tout le reste.
    const stopsPower = Boolean(this.deps.powerPending?.()) && stopsPowerAction(said) ? await this.cancelPower(said, input) : null;
    // Lot 6 — « je sors », « quoi de neuf ? », « arrête de m'annoncer les impressions » : par règles. La
    // réponse à une question de Jarvis (« Qu'est-ce que je note ? ») n'en est jamais une.
    const waited = !askedElsewhere && (asked !== undefined || this.memory.dailyQuestions.has(conversation.id));
    // Carte 11a — une phrase pour l'équipe : son état, ce qui attend l'utilisateur, sa réponse, un ordre, une idée pour elle.
    const team = step ? this.readTeam({ ...input, text: said, conversationId: conversation.id }) : this.teamPhrase;
    this.teamPhrase = null;
    const answersTeam = team !== null && ['reponse', 'douteuse', 'laisse', 'suivante'].includes(team.sorte);
    // Demander l'état se comprend même quand Jarvis attend une réponse, comme « quelle heure est-il ? ».
    const asksTeam = team !== null && ['etat', 'attente', 'lu'].includes(team.sorte);
    const aboutTeam =
      !team || stopsPower || pasted || (noRules && !answersTeam) || how.answered || how.instead || attachments.length || ((waited || replayed) && !asksTeam) || !activeOrchestra(settings)
        ? null
        : await this.teamTurn(team, said, conversation.id, device, emit, controller.signal);
    // Une autre étape, ou une phrase prise ailleurs (une nouvelle, un « annule » pour l'arrêt du PC) : la question ne vaut plus.
    if (!aboutTeam) this.deps.equipe?.oublie(deviceKey(device));
    // Carte 09e — « Jarvis, idée… » : gardée mot pour mot, par règles. Rien d'autre n'est fait de la phrase.
    // Ce qui est dit de l'équipe passe par la même porte : plus aucune règle ni aucun modèle ne lit la phrase.
    // Carte 15a — « où j'en étais sur le rover ? » : même porte. Se comprend aussi quand Jarvis attend une réponse.
    const point = aboutTeam || stopsPower || noRules || how.answered || how.instead || attachments.length || input.video || replayed || !activeOrchestra(settings) ? null : (this.deps.projets?.regarde(said) ?? null);
    const aboutNight =
      aboutTeam || stopsPower || noRules || how.answered || how.instead || attachments.length || waited || replayed || !activeOrchestra(settings) ? null : ((await this.deps.nuit?.answer(said, { oral: withoutScreen(input.place) }).catch(() => null)) ?? null);
    const aboutProjects = point ? await this.pointTurn(point, device, emit) : null;
    const aboutMisses =
      aboutTeam || aboutProjects || stopsPower || noRules || how.answered || how.instead || attachments.length || waited || replayed || !activeOrchestra(settings) ? null : ((await this.deps.rates?.answer(said).catch(() => null)) ?? null);
    const aboutIdea =
      aboutTeam ? aboutTeam : aboutProjects ? aboutProjects : aboutMisses ? aboutMisses : aboutNight ? aboutNight : stopsPower || pasted || how.answered || how.instead || attachments.length || waited || replayed || !activeOrchestra(settings)
        ? null
        : await this.ideaTurn(said, conversation.id);
    const aboutNews =
      stopsPower || aboutIdea || noRules || how.answered || how.instead || attachments.length || waited
        ? null
        : ((await this.deps.initiative?.answer(said, device).catch(() => null)) ?? null);
    // Carte 09g — les valeurs suivies en bourse.
    const aboutStocks =
      stopsPower || aboutIdea || aboutNews || noRules || how.answered || how.instead || attachments.length || waited
        ? null
        : ((await this.deps.bourse?.answer(said, `${deviceKey(device)}:${conversation.id}`, controller.signal).catch(() => null)) ?? null);
    // Carte 10 — un calcul exact, une conversion, ou la valeur que Jarvis vient de demander.
    // Toute phrase, même prise ailleurs, efface la valeur attendue.
    const calcKey = `${deviceKey(device)}:${conversation.id}`;
    // « La Clio », « ça a marché », « cherche à nouveau », juste après une réponse trouvée.
    const found =
      activeOrchestra(settings) && settings.savoir?.enabled === true
        ? ((await this.deps.savoirNotes?.follow(calcKey, stopsPower || aboutIdea || aboutNews || aboutStocks || noRules || how.answered || how.instead || attachments.length || waited ? '' : said).catch(() => null)) ?? null)
        : null;
    if (found && 'text' in found) input = { ...input, text: found.text };
    const calcKept = this.calcs.get(calcKey);
    this.calcs.delete(calcKey);
    const calc =
      found || stopsPower || aboutIdea || aboutNews || aboutStocks || noRules || how.answered || how.instead || attachments.length || (waited && !replayed) || !activeOrchestra(settings)
        ? null
        : this.exactCalc(calcKey, calcKept, input.text, input.source === 'voice' || device?.kind === 'enceinte' || device?.kind === 'siri');
    // Lot 5a (25 décembre 2026) — « non, le toit je le veux jaune », « non, 20 minutes », « un peu moins » :
    // la phrase corrige ou prolonge ce qui vient d'être fait. Elle est récrite en demande complète
    // (`suites.ts`), puis suit le chemin habituel, avec ses cartes. Sans chef d'orchestre, rien ne change.
    const pourHolo = this.deps.atelier?.pourHolo?.(input.text, input.place?.kind ?? 'fenetre') === true;
    let follow =
      pourHolo || found || nextStep || noRules || stopsPower || aboutIdea || aboutNews || aboutStocks || calc || how.answered || attachments.length || answer?.action === 'drop' || replayed || (this.memory.dailyQuestions.has(conversation.id) && !askedElsewhere)
        ? null
        : this.followUp(settings, input.text, conversation);
    // « Arrête tout » pendant qu'un minuteur sonne : c'est la sonnerie, pas la musique.
    if (follow?.by === 'musique coupée' && (await this.deps.pensebete?.context().catch(() => null))?.ringing) follow = null;
    if (follow) input = { ...input, text: follow.request };
    /** Une vraie suite : ni l'atelier, ni les outils 3D, ni le mode direct d'Imager ne la reprennent. */
    const continues = follow !== null && follow.by !== 'ordre neuf';
    const daily =
      stopsPower ??
      (repaired && repriseAnnulee(input.text) ? { reply: REPRISE_ANNULEE, team: 'conversation' as const } : null) ??
      (unsureRepair ? { reply: REPRISE_A_REDIRE, team: 'conversation' as const } : null) ??
      how.answered ??
      (aboutIdea ? { reply: aboutIdea, team: 'quotidien' as const, label: aboutTeam ? 'L’équipe' : aboutProjects ? 'Mes projets' : aboutMisses ? 'Mes ratés' : aboutNight ? 'Idée de la nuit' : 'Boîte à idées' } : null) ??
      (aboutNews ? { reply: aboutNews } : null) ??
      (aboutStocks ? { reply: aboutStocks, team: 'web' as const } : null) ??
      (found && 'reply' in found ? { reply: found.reply, team: 'web' as const, label: 'Carnet' } : null) ??
      (calc ? { reply: calc, team: 'conversation' as const, label: 'Calcul exact' } : null) ??
      (found || noRules || attachments.length || answer?.action === 'drop' || precisionTeam || follow?.note
        ? null
        : ((await this.memoryRequest(conversation.id, input, asked !== undefined)) ??
          (await this.pensebeteRequest(conversation.id, input, askedElsewhere, follow?.daily, { first: follow?.dailyFirst, settings, history: conversation.messages, signal: controller.signal })) ??
          this.letGo(settings, said, conversation, nextStep || follow !== null || replayed)));
    // Lot 5b bis (25 décembre 2026) — ce qu'il dit de lui, sous une forme courante, est écrit avant la
    // réponse : « c'est noté » est alors vrai. Une réponse à une question de Jarvis n'en est pas une.
    const telling =
      found || aboutIdea || how.answered?.private || step || unsure || attachments.length || (daily && daily.team === 'memoire') || follow || answer || (asked && !askedElsewhere) || !activeOrchestra(settings) ? null : readTelling(said);
    const learned = telling?.facts.length ? await this.learn(said, conversation.id, device) : false;
    /** Il raconte, il ne demande rien : une phrase de l'équipe Conversation, sans tri ni outil. */
    const tellsOnly = narrated || (telling?.plain === true && !how.team && onlyTells(said));
    // « Mets-la dans la file » juste après une chanson : la file de Spotify, sauf si une pièce 3D est là.
    const music =
      !noRules &&
      musicLibraryRequest(input.text) !== null &&
      musicJustPlayed(conversation.messages) &&
      dernierAtelier(conversation.messages)?.etape !== 'piece';
    const pieceVersTete =
      noRules || attachments.length || daily || precisionTeam || music || continues || pourHolo ? false : await this.pieceVersTete(settings, input.text, conversation);
    const atelier = pieceVersTete || noRules || precisionTeam || music || continues ? undefined : this.deps.atelier;
    const pourLAtelier = Boolean(atelier) && (pourHolo || pourAtelier(input.text, conversation.messages));
    const direct =
      noRules || attachments.length || pourLAtelier || pieceVersTete || daily || precisionTeam || continues
        ? null
        : await this.directImageRequest(input.text, conversation.messages);
    const userMessage = createMessage('user', said, {
      ...(how.answered?.private ? { private: true as const } : {}),
      ...(attachments.length ? { attachments } : {}),
      ...(direct ? { direct: 'image' as const, directPrompt: direct.prompt } : {}),
      // La demande complète suivie par ce tour : une suite de suite repart d'elle.
      ...(input.text !== said ? { asked: input.text } : {}),
      ...(device ? { from: device } : {}),
      ...(step ? { step: { plan: step.plan, index: step.index, ...(step.answer ? { answer: true as const } : {}) } } : {}),
    });
    const messages: ChatMessage[] = [...conversation.messages, userMessage];
    /** Copie pour le modèle : sans les tours directs, les photos devenues des notes ; `messages` (affiché, enregistré) ne change pas. */
    // Les réponses de l'atelier 3D sont masquées : un modèle qui les lisait les imitait.
    // Discussion confiée à un service en ligne : ce qui a été lu sur une photo n'y part pas.
    const enLigne = !this.localVoice(settings);
    const forModel = (): ChatMessage[] =>
      withAttachmentNotes(
        stripDirectTurns([...masquerAtelier(withoutForgotten(enLigne ? withoutPhotoTurns(messages) : messages))]).map((message) =>
          // Demande rejouée ou corrigée : le modèle et ses règles voient le texte du tour, pas « oui ». La note
          // d'une photo jointe vient après, sinon elle partait avec les mots remplacés.
          message.id === userMessage.id && input.text !== said ? { ...message, content: input.text } : message,
        ),
      );
    let modelMessages = forModel();

    this.said(emit, conversation, userMessage, device);
    if (!step && activeOrchestra(settings)) {
      looking = new Looking(emit, {
        text: input.text,
        voice: input.source === 'voice',
        startedAt: how.heardAt ?? Date.now(),
        signal: controller.signal,
        afterMs: this.deps.waitingClock?.lookingMs,
      });
    }

    if (direct) {
      looking?.chosen('images');
      await this.directImageTurn(emit, conversation, messages, direct, controller, superseded, device);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }
    if (daily) {
      await this.pensebeteTurn(emit, conversation, messages, daily, controller, superseded, device);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }

    // Dans le doute, Jarvis demande au lieu d'agir (règles seules, aucun modèle) : un chiffre ou une
    // unité mal transcrits, ou rien à comprendre. Le doute sur la musique (un titre dit sans verbe)
    // vient plus bas, après les règles sûres : il ne passe devant aucune d'elles.
    const clarifiable = !noRules && !attachments.length && !pourLAtelier && !pieceVersTete && !replayed;
    const question = clarifiable ? (quantity?.clarification ?? null) : null;
    if (question) this.memory.ask(conversation.id, question.pending, device);
    const clarifyText =
      answer?.action === 'drop'
        ? answer.reply
        : question
          ? question.question
          : clarifiable && looksUnintelligible(input.text)
            ? NOT_UNDERSTOOD_REPLY
            : null;

    const source = input.source ?? 'text';
    const atelierCallId = randomId();
    let atelierStarted = false;
    let atelierFailed = false;
    const atelierReply = atelier && !clarifyText
      ? await atelier({
            text: input.text,
            messages: conversation.messages,
            place: input.place?.kind ?? 'fenetre',
            confirm: (summary) =>
              this.askUser(
                sender,
                emit,
                { callId: randomId(), toolName: 'atelier', title: 'Atelier 3D', details: summary, forced: true },
                controller.signal,
              ),
            progress: (message) => {
              if (!atelierStarted) {
                atelierStarted = true;
                emit({ type: 'tool_start', callId: atelierCallId, toolName: 'atelier', summary: message });
              } else emit({ type: 'tool_progress', callId: atelierCallId, message });
            },
          })
          .catch((error: unknown): { texte: string; etat?: AtelierEtat } => {
            atelierFailed = true;
            return {
              texte: `L'atelier a eu un problème : ${error instanceof Error ? error.message : String(error)}`,
            };
          })
      : null;
    if (atelierStarted) {
      // Le résultat est dans la réponse : la bulle dit seulement que l'atelier a fini, jamais « Fait ».
      emit({
        type: 'tool_result',
        callId: atelierCallId,
        toolName: 'atelier',
        status: atelierFailed ? 'error' : 'ok',
        content: atelierFailed ? "L'atelier s'est arrêté sur un problème." : "L'atelier a terminé : le résultat est dans la réponse.",
      });
    }
    const atelierText = atelierReply?.texte ?? null;
    const healthIntent = !noRules && !atelierText && !clarifyText && looksLikeHealthIntent(input.text);
    const orchestra = activeOrchestra(settings);
    // « VX se sert de Qwen 4 » : dit une seule fois à voix haute par demande, écrit à chaque attente.
    let turnSaid = false;
    const sayTurn = (turn: string): { say?: string } => {
      if (turnSaid || source !== 'voice') return {};
      turnSaid = true;
      return { say: `${turn}.` };
    };
    // Carte 04n — ce qui est en cours, pour le tri et pour l'équipe : « coupe », « enlève-le » ne nomment rien.
    const running: EnCours =
      !orchestra || noRules
        ? {}
        : {
            ...(musicJustPlayed(conversation.messages) && !musicJustPaused(conversation.messages) ? { musique: true } : {}),
            minuteurs: (await this.deps.pensebete?.running?.().catch(() => null))?.timers ?? [],
            ...(this.deps.atelier && dernierAtelier(conversation.messages)?.etape === 'piece' ? { piece: true } : {}),
          };
    const route = !atelierText && !clarifyText && !healthIntent && orchestra
      ? await this.routeTurn(
          settings,
          orchestra,
          input.text,
          withoutForgotten(messages),
          controller.signal,
          this.memory.lastTeam.get(conversation.id) ?? null,
          // « oui » à « Tu veux que je mette de la musique ? » : l'équipe Musique, sans redemander.
          pieceVersTete ? TETE_TEAM : replayed && asked?.kind === 'musique' ? 'musique' : (precisionTeam ?? follow?.team ?? how.team ?? (step?.files ? 'fichiers' : tellsOnly ? 'conversation' : undefined)),
          input.place?.kind ?? 'fenetre',
          // Les règles n'ont pas su lire la phrase : le cerveau qui trie peut répondre « suite ».
          nextStep || follow || replayed || attachments.length ? null : lastAction(conversation.messages),
          follow?.order,
          (turn, elapsedMs) => emit({ type: 'waiting', message: `${turn}… (${waitingDuration(elapsedMs)})`, elapsedMs, ...sayTurn(turn) }),
          source === 'voice' || device?.kind === 'enceinte' || device?.kind === 'siri',
          calcKey,
          repaired || narrated,
          running,
        )
      : null;
    if (route && step) route.note = [route.note, step.note].filter(Boolean).join('\n\n');
    const listens = tellsOnly && route?.team === 'conversation' && route.reply === undefined && !route.order;
    if (route && listens) route.note = narrated ? TOLD_OF_OTHERS_NOTE : TELLING_NOTE;
    if (route && follow?.note) route.note = [route.note, follow.note].filter(Boolean).join('\n\n');
    // Carte 04n — l'équipe sait ce qui est en cours. Pas pour un récit ni une réponse fixe.
    const runningNote = route && !listens && route.reply === undefined && !route.order ? enCoursNote(running) : undefined;
    if (route && runningNote) route.note = [route.note, runningNote].filter(Boolean).join('\n\n');
    if (route?.request) {
      input = { ...input, text: route.request };
      userMessage.asked = route.request;
      modelMessages = forModel();
    }
    if (route?.clarify) this.memory.ask(conversation.id, route.clarify, device);
    // Sans chef d'orchestre : même question avant de jouer un titre dit sans verbe de musique.
    const plainDoubt =
      !orchestra && clarifiable && !clarifyText && !atelierText && !healthIntent ? musicDoubt(input.text) : null;
    if (plainDoubt) this.memory.ask(conversation.id, plainDoubt.pending, device);
    // L'atelier a pris la demande : la pièce en cours est la sienne.
    if (atelierText) this.memory.pieces3d.delete(conversation.id);
    if (route && route.team !== 'incompris') this.memory.lastTeam.set(conversation.id, route.team);

    const chatMissionHub = this.deps.getChatMissionHub?.() ?? null;
    const chatMissionsOn =
      Boolean(chatMissionHub?.enabled()) && chatMissionsEnabled(settings) && route?.team === 'code';
    // Tâche 03h : la carte doit montrer le modèle qui écrira vraiment.
    if (chatMissionsOn) await chatMissionHub?.prepareCoders();
    const wakeWord = { word: settings.voice.wakeWord, variants: settings.voice.wakeWordVariants };
    const directReq =
      chatMissionsOn && route?.team === 'code' && !repaired
        ? directMissionRequest(input.text, {
            wakeWord,
            knownProjectNames: chatMissionHub?.knownProjectNames() ?? [],
          })
        : null;
    const directMissionTake = Boolean(directReq && chatMissionHub && !chatMissionHub.missionBusy());
    const directMissionBlocked = Boolean(directReq && chatMissionHub && chatMissionHub.missionBusy());

    // Un ordre fait par les règles est fini en un instant : rien à annoncer.
    if (route?.how === 'ordre' && !route.order?.explain) looking?.over();
    else if (route && ORCHESTRA_TEAMS.includes(route.team as OrchestraTeam)) looking?.chosen(route.team as OrchestraTeam, route.heavy !== undefined);
    if (route) {
      const routeEvent: ChatEvent = {
        type: 'route',
        team: route.team,
        label: route.label,
        model: directMissionTake ? 'mission directe' : route.model,
        how: directMissionTake ? 'mission-directe' : route.how,
      };
      if (
        canOfferTeamValidation(settings) &&
        !directMissionTake &&
        route.how !== 'calcul' &&
        ORCHESTRA_TEAMS.includes(route.team as OrchestraTeam)
      ) {
        const teams = availableTeams(this.deps.tools.teamSchemas().map((tool) => tool.name));
        routeEvent.validation = {
          // « Demande à Qwen 4 de… » : l'exemple gardé est ce qui a été dit, sinon il enverrait à la tête une demande ordinaire.
          phrase: headRequest(said) === input.text ? said : input.text,
          context: routerUserPrompt(headRequest(said) === input.text ? said : input.text, messages.slice(0, -1)),
          proposedTeam: route.team,
          path: validationPathForHow(route.how),
          teams: teams.map((id) => ({ id, label: TEAM_SPECS[id].label })),
        };
      }
      emit(routeEvent);
    }

    let run: AsyncGenerator<AgentEvent>;
    let appendMissionProposal: (() => void) | null = null;
    /** Les outils du tour tels que l'équipe les voit (résumé d'une bulle d'outil regroupé). */
    let shownTools: ToolManager = this.deps.tools;
    /** Filet de sécurité : la demande passe à un modèle lent (la tête) en cours de tour. */
    /** Le long texte envoyé à la tête pour ce tour. */
    let textInSight: string | null = null;
    /** Minutes de lecture d'un long texte à dire pendant l'attente. */
    let readMinutes = readingMinutes(input.text);
    let becomeHeavy: ((slow: { model: string }) => void) | null = null;
    if (clarifyText) {
      run = fixedReply(clarifyText);
    } else if (atelierText) {
      run = fixedReply(atelierText);
    } else if (healthIntent) {
      let reply = "Je n'ai pas pu faire le bilan.";
      if (this.deps.healthReport) {
        try {
          const report = await this.deps.healthReport();
          reply = source === 'voice' ? report.voice : report.text;
        } catch {
          reply = "Je n'ai pas pu faire le bilan.";
        }
      }
      run = fixedReply(reply);
    } else if (directMissionBlocked && chatMissionHub) {
      run = fixedReply(
        'Une mission est déjà en cours. Termine-la ou annule-la avant d’en lancer une autre.',
      );
    } else if (directMissionTake && directReq && chatMissionHub) {
      run = directMissionIntroStream(CHAT_MISSION_DIRECT_INTRO);
      appendMissionProposal = () => {
        const recorded = chatMissionHub.recordProposal({
          type: directReq.type,
          objectif: directReq.objectif,
          ...(directReq.langage ? { langage: directReq.langage } : {}),
        });
        const proposalMessage = createMessage('assistant', '', {
          chatMission: { kind: 'proposal', data: recorded.payload },
          missionId: recorded.payload.proposalId,
        });
        messages.push(proposalMessage);
        chatMissionHub.setConversationContext(conversation.id);
        chatMissionHub.bindMissionMessage(proposalMessage.id);
        emit({
          type: 'mission_proposal',
          message: proposalMessage,
          voiceHint: recorded.voiceHint,
        });
      };
    } else if (plainDoubt) {
      run = fixedReply(plainDoubt.question);
    } else if (route?.reply !== undefined) {
      run = fixedReply(route.reply);
      // L'heure, un calcul : rien n'a été fait, on peut encore dire « remets-la ».
      if (['calcul', 'horloge', 'conversation', 'web'].includes(route.team)) this.deps.commandes?.bavardage(conversation.id, input.text);
    } else if (orchestra && route?.provider && route.team !== 'calcul' && route.team !== 'horloge' && route.team !== 'bourse' && route.team !== 'incompris') {
      const startTeam = route.team;
      /** Ce qui est demandé : d'un long texte collé, seulement la première phrase et la dernière ligne. */
      const asks = (): string => (pasted ? requestOfLongText(input.text) : input.text);
      const startProvider = route.provider;
      const teamsNow = route.teams ?? [];
      const afterQuestion = endsWithQuestion(conversation.messages);
      const facts = turnFacts(conversation.messages);
      /** Carte 15g — ce que les logiciels branchés ont répondu pendant ce tour, relances comprises. */
      const softwareSaid: string[] = [];
      /** Les consignes du tour (fiches, préférences, résumé), sans les phrases d'exemple du recueil. */
      let toldToModel = '';
      /** Le tour d'une équipe sur la demande : la première (choisie par le tri), ou celle à qui on l'a passée. */
      const teamRun = async (hop: SafetyNetHop): Promise<AsyncGenerator<AgentEvent>> => {
        const team = hop.team;
        const first = hop.index === 0;
        const provider = first ? startProvider : this.teamProvider(settings, orchestra, team).provider;
        const missions = chatMissionsOn && team === 'code' && !asksFormula(input.text, facts.before);
        const turn = await this.turnContext(settings, asks(), source, {
          base: orchestraBasePrompt(settings.systemPrompt),
          siteBlock: team === 'concentration',
          knowledge: team === 'memoire',
          // Carte 04m : une reprise possible, rien n'est écrit avant que le modèle ait lu la phrase.
          learn: first && !hop.retry && !repaired,
        }, afterQuestion);
        // Caractère de Jarvis : dans les consignes de l'équipe, comme l'avis franc (5.0.62).
        // Le cerveau routeur et le chat sans orchestre ne le reçoivent jamais.
        const character = teamPersonaPrompt(team, activePersona(settings), {
          now: new Date(),
          userName: userFirstName((await this.deps.personalization.get()).user),
          // Sans écran, la consigne « deux phrases, puis le détail » remplace celle de l'oral.
          source: aloud ? 'text' : source,
        });
        const { model: teamModel, place: teamPlace } = teamAssignment(orchestra, team);
        const holdsText = team === TETE_TEAM && this.numCtx(settings, teamModel, teamPlace) > OLLAMA_RECOMMENDED_NUM_CTX && longTextFrom(messages, textRoom(this.numCtx(settings, teamModel, teamPlace))) !== null;
        const spokenNote = aloud ? `\n\n${SHORT_SPEECH_PROMPT}` : '';
        const recap = recapPrompt(stored.recap);
        const missionPrompt = missions ? `\n\n${CODE_MISSION_TOOL_PROMPT}` : '';
        // Filet de sécurité (24 décembre 2026) : chaque équipe peut passer la demande à une autre
        // (une seule fois par tour) ou poser une question. La dernière étape (fin honnête) ne l'a plus.
        // Vue d'équipe : les outils regroupés (`teamFacades.ts`) à la place des outils trop proches.
        // Le catalogue enregistré (`this.deps.tools`) ne change pas ; le chat sans orchestre non plus.
        // Monté par `teamTurnSetup` (cœur), comme dans le banc du cerveau.
        const setup = teamTurnSetup(
          this.deps.tools,
          hop,
          teamsNow,
          missions && chatMissionHub ? [createProposerMissionTool(chatMissionHub)] : [],
          {
            request: asks(),
            // Pour les outils réservés aux équipes : d'où vient la phrase, et les échanges d'avant.
            turn: {
              place: input.place?.kind ?? 'fenetre',
              ...(input.place?.kind === 'enceinte' ? { speaker: input.place.name } : {}),
              ...(withoutScreen(input.place) ? { noCard: true as const } : {}),
              ...facts,
            },
            ...(team === 'logiciels' ? { lus: softwareSaid } : {}),
            // La tête qui a un long texte sous les yeux répond elle-même : aucune autre équipe ne l'a. Toujours les
            // mêmes outils d'une question à l'autre, sinon Ollama relit tout le texte.
            net: !listens && !holdsText,
          },
        );
        const turnTools = setup.tools;
        shownTools = turnTools;
        const softwareTools = team === 'logiciels' ? turnTools.schemas().filter((tool) => setup.allowed(tool.name) && tool.name.startsWith('logiciel_')) : [];
        const looks = lectureDuContenu(softwareTools, asks());
        // Il a répondu de mémoire à « et le cube ? » : on ne lui redemande pas seulement de regarder, Jarvis le fait.
        const looksAgain = team === 'logiciels' && hop.retry && hop.retryNote === MUST_LOOK_RETRY_NOTE ? lectureDOffice(softwareTools, asks(), messages) : null;
        // La tête qui a les outils 3D dessine elle-même : elle reçoit leur mode d'emploi, pas la note
        // « ce n'est pas toi qui dessines » des autres équipes.
        const nomsOutils = turnTools.schemas().map((tool) => tool.name);
        const teteDessine = team === TETE_TEAM && nomsOutils.some((name) => name.startsWith('cao_'));
        const noteAtelier = teteDessine ? `\n\n${NOTE_TETE_OUTILS_3D}` : this.deps.atelier ? `\n\n${ATELIER_NOTE_EQUIPES}` : '';
        // Mode « exemples » : des phrases proches du recueil, limitées aux outils de l'équipe.
        const blocExemples = this.deps.exemplesStyle?.(asks(), team, nomsOutils) ?? '';
        const exemples = blocExemples ? `\n\n${blocExemples}` : '';
        const note = first ? route.note : hopNote(hop, startTeam);
        const softwareNote = team !== 'logiciels' && this.software().length > 0 && (nommeUnLogiciel(asks(), this.software()) || filDuLogiciel(messages, this.software()) !== null) ? `\n\n${NOTE_AUTRE_EQUIPE}` : '';
        const net = softwareNote + (setup.safetyNetNote ? `\n\n${setup.safetyNetNote}` : '');
        toldToModel = [turn.systemPrompt, recap, character, note].filter(Boolean).join('\n');
        const clockNote = clockLinePrompt(new Date());
        const covered = new Set([...coveredByRecap(stored.messages, stored.recap), ...droppedTexts(messages)]);
        const assignment = teamAssignment(orchestra, team);
        const limit = this.numCtx(settings, assignment.model, assignment.place);
        const room = textRoom(limit);
        // La tête a un long texte sous les yeux : la consigne et tout ce qui précède restent mot pour mot les
        // mêmes d'une phrase à l'autre, sinon Ollama relit le texte entier (jusqu'à 4 minutes) à chaque question.
        const inView = team === TETE_TEAM && limit > OLLAMA_RECOMMENDED_NUM_CTX ? (modelMessages.find((message) => message.id === longTextFrom(messages, room)?.id) ?? null) : null;
        // « Compare-moi deux alimentations » : rien à voir avec le texte. La recherche se fait avant de répondre,
        // comme d'habitude, et le texte ne part pas.
        // Lecture arrêtée, ou Jarvis relancé : la tête relit le texte, et l'attente est dite.
        const unread = inView !== null && !pasted && (!this.textsRead.has(inView.id) || comesBackToText(messages, inView.id));
        const elsewhere = inView !== null && !pasted && !refersToText(input.text, textsInView(modelMessages, inView.id)) && planCurrentInfoTurn(input.text, new Date(), settings.homeLocation ?? null).action !== 'none';
        if (unread && !elsewhere) {
          readMinutes = readingMinutes(inView.content);
          lastNewsAt = 0;
        }
        const longText = elsewhere ? null : inView;
        textInSight = longText?.id ?? null;
        // Une blague ou un bonjour, au petit modèle : le morceau de texte qui tiendrait chez lui l'égare.
        const left = elsewhere ? new Set([...covered, inView.id]) : team === 'conversation' && isPlainChat(input.text) ? new Set([...covered, ...givenTextIds(messages)]) : covered;
        const tail = longText
          ? `[Consignes de Jarvis pour cette phrase ; l’utilisateur ne les a pas écrites.]\n${[textHereNote(longText, room), turn.memory, recap, character, clockNote, net, spokenNote, exemples, note]
              .map((part) => part?.trim())
              .filter(Boolean)
              .join('\n\n')}`
          : '';
        const agent = new Agent(provider, turnTools, {
          ...(repaired || narrated ? { noForced: true } : {}),
          // Atelier 3D : les équipes savent qu'il existe (elles ne dessinent rien elles-mêmes).
          systemPrompt: longText
            ? `${turn.base}\n\n${teamPrompt(team)}${noteAtelier}`
            : `${turn.systemPrompt}${recap ? `\n\n${recap}` : ''}\n\n${teamPrompt(team, character, clockNote)}${missionPrompt}${noteAtelier}${spokenNote}${net}${exemples}${note ? `\n\n${note}` : ''}`,
          temperature: settings.temperature,
          homeLocation: settings.homeLocation ?? null,
          allowedTools: setup.allowed,
          ...(setup.finishReply ? { finishReply: setup.finishReply } : {}),
          context: longText ? { limit, covered: new Set([...coveredBefore(modelMessages, covered, longText.id), ...droppedAfterText(modelMessages, longText.id, room)]), tail } : { limit, covered: left },
          // Une règle qui sait quoi faire de la demande passée (`ruleForTurn`) appelle l'outil elle-même.
          directOrder: hop.retry
            ? looksAgain && { team: 'logiciels' as const, ...looksAgain, explain: 'toujours' as const }
            : ((first ? route.order : hop.order) ??
              // Carte 15g — « qu'est-ce qu'il y a dans Dessin ? » : Jarvis regarde lui-même, le modèle répond avec ce qu'il a lu.
              (looks ? { team: 'logiciels' as const, tool: looks, arguments: {}, explain: 'toujours' as const } : null)),
          spotifyAskDevice: settings.spotifyAskDevice === true,
          spotifyVoiceSessionId: this.spotifyVoiceSessionId,
          ...(turn.learningReview ? { learningReview: turn.learningReview } : {}),
          ...(turn.learningFinalize ? { learningFinalize: turn.learningFinalize } : {}),
        });
        // Carte 15g — ce qu'un logiciel branché a écrit n'est relu que par l'équipe qui s'en sert.
        const ownMessages = team === 'logiciels' ? modelMessages : sansReponsesDeLogiciels(modelMessages);
        // La Conversation ne relit pas les détails des images quand il parle d'autre chose (tâche 04a).
        const runTeam = (): AsyncGenerator<AgentEvent> => agent.run(team === 'conversation' ? talkHistory(ownMessages, input.text) : ownMessages, {
          signal: controller.signal,
          policies: settings.toolPolicies,
          debug: settings.debugLogging,
          spotifyVoiceSessionId: this.spotifyVoiceSessionId,
          requestConfirmation: (request) => this.askUser(sender, emit, request, controller.signal),
        });
        let teamTurn = team === TETE_TEAM ? headTurn(runTeam, controller.signal) : runTeam();
        if (first && route.expressTool && !hop.retry) {
          teamTurn = expressToolRun(
            route.expressTool,
            this.deps.tools,
            controller.signal,
            (outcome) => {
              void this.deps.auditLog
                .append(buildAuditEntry(outcome))
                .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
            },
            teamTurn,
          );
        }
        // La tête prend la main : Jarvis le dit tout de suite (la voix le dit pendant que Qwen 4 se charge).
        if (!hop.retry && team === TETE_TEAM && teteIsHandoff(orchestra.brain, teamAssignment(orchestra, TETE_TEAM))) {
          teamTurn = withHandoffNotice(first && pieceVersTete ? ANNONCE_PIECE_3D : TETE_HANDOFF_NOTICE, teamTurn);
        }
        return teamTurn;
      };
      run = runWithSafetyNet(
        startTeam,
        {
          run: teamRun,
          // Une équipe passe la demande : la pastille de la discussion le montre, et la suite des
          // corrections (« non, pas ça ») vise la bonne équipe.
          onChange: (change) => {
            const next = this.teamProvider(settings, orchestra, change.to);
            this.memory.lastTeam.set(conversation.id, change.to);
            if (next.heavy) becomeHeavy?.(next.heavy);
            looking?.chosen(change.to, next.heavy !== undefined);
            emit({
              type: 'route',
              team: change.to,
              label: TEAM_SPECS[change.to].label,
              model: next.model,
              how: 'changement',
              from: TEAM_SPECS[change.from].label,
            });
            if (settings.debugLogging) {
              debugLog(true, 'orchestre', `changement → ${change.to} (depuis ${change.from}${change.final ? ', fin honnête' : ''})`);
            }
          },
          // La seconde équipe a gardé la demande : le couple est noté pour le futur trieur (sur le PC).
          // Seulement si elle a vraiment agi (un outil réussi), ou si c'est une équipe sans outil.
          onKept: ({ from, to, acted }) => {
            if (replayed || attachments.length || !(acted || TEAM_SPECS[to].tools.length === 0)) return;
            void Promise.resolve(this.deps.familyChanges?.record({ phrase: asks(), team: to, from })).catch(
              (error: unknown) => console.error('[jarvis] changement de famille non noté :', error),
            );
          },
          // Une équipe pose une question : la demande attend la réponse (deux minutes, comme les autres questions).
          onQuestion: (question) => {
            this.memory.ask(
              conversation.id,
              precisionPending({
                team: question.team,
                original: input.text,
                question: question.question,
                choices: question.choices,
                ...(question.yes ? { yes: question.yes } : {}),
              }),
              device,
            );
          },
        },
        {
          signal: controller.signal,
          // « Le modèle ne peut pas prétendre » (§ 8) : ce qu'une équipe annonce est comparé à ce que ses
          // outils ont vraiment réussi, avant l'écran et avant la voix.
          guard: {
            request: asks(),
            recent: recentTools(messages.slice(0, -1)),
            before: facts.before ?? [],
            known: [facts.lastReply, ...facts.read],
            // Un numéro, une adresse ou un chemin qui n'est nulle part là-dedans est inventé.
            sources: () => [
              toldToModel,
              ...modelMessages.flatMap((message) => [message.content, ...(message.toolCalls ?? []).map((call) => JSON.stringify(call.arguments ?? {}))]),
            ],
            // Phrase gardée par l'apprentissage de Jarvis (`turnContext`) : « c'est noté » est alors vrai.
            remembered: () =>
              learned ||
              (!repaired &&
                settings.localLearning?.enabled !== false &&
                Boolean(this.deps.knowledge.applyLearning) &&
                classifyUtterance(asks()) !== 'one-off'),
            ...(narrated || (telling && (telling.plain || telling.facts.length + telling.rest.length > 0)) ? { told: { only: listens } } : {}),
            // Carte 04n : dire arrêté ce qui tourne, sans outil, est faux quelle que soit la demande.
            running: [...(running.musique ? (['musique'] as const) : []), ...(running.minuteurs?.length && !timerJustStopped(conversation.messages) ? (['minuteur'] as const) : [])],
            handable: teamsNow,
            // Carte 15g : la phrase porte sur ce logiciel, quelle que soit l'équipe qui finit par répondre.
            ...(logicielsVises(asks(), this.software()).length > 0 ? { software: true } : {}),
            // Et tant que la discussion en parle, une autre équipe ne dit pas ce qu'il y a dedans.
            softwareDone: dernierGesteFait(messages),
            softwareGesture: dernierGeste(messages),
            softwareClaim: this.software().length > 0 ? affirmeSurLeLogiciel(messages, asks(), this.software(), annonceDansLeLogiciel, reditLeGeste) : null,
            // Carte 04m : la lecture d'office est coupée quand on se reprend ; une météo ou un cours ne sort alors jamais sans relevé.
            ...(repaired && planCurrentInfoTurn(input.text, new Date(), settings.homeLocation ?? null).action !== 'none' ? { mustRead: true } : {}),
          },
          // Une équipe veut passer la demande : si une règle connaît la bonne, le modèle ne choisit pas.
          // Une suite dans un logiciel branché ne se comprend qu'avec l'échange d'avant : la règle, elle, ne lit que la phrase.
          rule: repaired || startTeam === 'logiciels' ? undefined : ruleForTurn(asks(), {
            history: messages,
            teams: teamsNow,
            toolNames: this.deps.tools.teamSchemas().map((tool) => tool.name),
            place: input.place?.kind ?? 'fenetre',
            projectFolder: settings.developer.repoPath,
          }),
        },
      );
      // Carte 04n, troisième retour : « Voilà, plus de minuteur. » sans outil. On relit le carnet, plus seulement les
      // mots : mêmes minuteurs à la fin d'un tour sur une phrase qui ne demandait rien = c'est dit.
      // Carte 15b — une vente est dans cette discussion et aucune règle n'a pris la phrase : la réponse du modèle est relue face
      // au carnet, quelle que soit la phrase.
      // Sauf si la mémoire vient de le garder pour de bon.
      const { commandes } = this.deps;
      const touche = commandes?.touche(input.text) === true;
      const commandesIci = route.reply === undefined && (!learned || touche) && (classifyUtterance(input.text) !== 'preference' || suiteDeCommande(input.text) || touche) ? commandes?.concerne(input.text, conversation.id) : null;
      if (commandesIci) run = sansFausseCorrection(run, { ...commandesIci, retenu: learned });
      if (commandes && route.reply === undefined && !route.order) {
        // Un tour qui n'a fait que parler ou lire : on peut encore dire « remets-la ». Un geste (musique, lumière…) change de sujet.
        if (route.team === 'conversation') commandes.bavardage(conversation.id, input.text);
        else if (['web', 'memoire', 'code', TETE_TEAM].includes(route.team)) run = siRienFait(run, () => commandes.bavardage(conversation.id, input.text));
      }
      const timersBefore = running.minuteurs?.length ?? 0;
      if (timersBefore > 0 && (route.team === 'quotidien' || route.team === 'conversation') && route.reply === undefined && !route.order && !repaired && !tellsOnly && phraseSansDemande(input.text, (text) => isPlainChat(text) || isThanks(text)) && readRequest(input.text).groups.size === 0)
        run = direCeQuiTourne(run, {
          encore: async () => {
            const { named = [] } = (await this.deps.pensebete?.running?.()) ?? {};
            return named.length === timersBefore ? named : null;
          },
          demande: (timers) => {
            if (!controller.signal.aborted) this.memory.askDaily(conversation.id, { kind: 'timer-stop', timers, askedAt: this.deps.pensebete?.now?.() ?? Date.now(), after: userMessage.id }, device);
          },
          peutEtreFini: peutDireFini(input.text),
          fini: ditFini(input.text),
        });
    } else {
      const chat = this.deps.registry.createOrFallback(chatProviderConfig(settings)).provider;
      const provider = this.deps.game?.holds(null) ? this.modelLeftToGame(chat) : chat;
      const turn = await this.turnContext(settings, input.text, source, undefined, endsWithQuestion(conversation.messages));
      const agent = new Agent(provider, this.deps.tools, {
        // La note d'origine vocale ne vit que dans ce prompt système, transmis
        // au modèle pour ce tour : elle n'est jamais écrite dans `userMessage`
        // ni dans `messages`, donc jamais affichée ni persistée.
        systemPrompt: turn.systemPrompt,
        temperature: settings.temperature,
        homeLocation: settings.homeLocation ?? null,
        spotifyAskDevice: settings.spotifyAskDevice === true,
        spotifyVoiceSessionId: this.spotifyVoiceSessionId,
        ...(turn.learningReview ? { learningReview: turn.learningReview } : {}),
        ...(turn.learningFinalize ? { learningFinalize: turn.learningFinalize } : {}),
      });
      run = agent.run(sansReponsesDeLogiciels(modelMessages), {
        signal: controller.signal,
        policies: settings.toolPolicies,
        debug: settings.debugLogging,
        spotifyVoiceSessionId: this.spotifyVoiceSessionId,
        requestConfirmation: (request) => this.askUser(sender, emit, request, controller.signal),
      });
    }

    let visibleReply = false;
    /** Ce que l'enceinte ou Siri ont reçu, pour « dis-m'en plus ». */
    let told = '';
    let missionProposed = false;
    // 22 décembre 2026 — des nouvelles tant qu'aucun texte n'arrive (« Je charge Qwen 4… », « Je
    // cherche sur Internet… »), et le dire au-delà de 3 minutes. Un tour ordinaire ne dit rien avant
    // 15 secondes de silence ; un modèle lent (la tête) donne des nouvelles tout de suite.
    let heavy = clarifyText || atelierText || healthIntent ? undefined : route?.heavy;
    const turnStartedAt = Date.now();
    const clock = this.deps.waitingClock;
    const everyMs = clock?.everyMs ?? WAITING_EVERY_MS;
    let lastOutputAt = turnStartedAt;
    let lastNewsAt = 0;
    let runningTool: string | null = null;
    let toolSeen = false;
    let turnTold: string | null = null;
    let waitingStopped = false;
    let timedOut = false;
    let waitedForTurnMs = 0;
    let lastLookAt = turnStartedAt;
    let outputWhenTold = 0;
    const tellNews = async (): Promise<void> => {
      // Une carte de confirmation attend l'utilisateur : ce n'est pas Jarvis qui travaille.
      if (waitingStopped || controller.signal.aborted || this.pendingConfirmations.size > 0) return;
      const at = Date.now();
      // Une fois la réponse commencée, plus de nouvelles tant que le texte arrive : seulement s'il
      // se tait de nouveau (la tête qui repart chercher, par exemple).
      const quietMs = heavy ? 0 : (clock?.quietMs ?? WAITING_QUIET_MS);
      const quietNeeded = lastOutputAt > turnStartedAt ? Math.max(quietMs, everyMs) : quietMs;
      // Un autre programme se sert du modèle : dit dès que ça commence, puis au rythme habituel.
      const turn = heavy ? (this.deps.heavyWaiting?.() ?? null) : null;
      if (turn) waitedForTurnMs += at - lastLookAt;
      lastLookAt = at;
      const justBegan = turn !== null && turn !== turnTold;
      // L'attente est finie : sa phrase ne reste pas à l'écran, sauf si la réponse arrive déjà.
      const justEnded = turn === null && turnTold !== null && lastOutputAt === outputWhenTold;
      if (justBegan) outputWhenTold = lastOutputAt;
      turnTold = turn;
      if (!justBegan && !justEnded && (at - lastOutputAt < quietNeeded || at - lastNewsAt < everyMs)) return;
      lastNewsAt = at;
      const loaded = heavy && this.deps.isModelLoaded ? await this.deps.isModelLoaded(heavy.model).catch(() => null) : null;
      if (waitingStopped || controller.signal.aborted) return;
      const elapsedMs = Date.now() - turnStartedAt;
      emit({
        type: 'waiting',
        message: turn ? `${turn}… (${waitingDuration(elapsedMs)})` : waitingNews({ elapsedMs, heavy: heavy !== undefined, loaded, tool: runningTool, ...(lastOutputAt === turnStartedAt && !toolSeen ? { readingMinutes: readMinutes } : {}) }),
        elapsedMs,
        ...(isWaitingOverdue(elapsedMs) ? { overdue: true } : {}),
        ...(turn ? sayTurn(turn) : {}),
      });
    };
    const newsTimer = setInterval(() => void tellNews(), Math.max(20, Math.min(2_000, Math.floor(everyMs / 4))));
    if (heavy) void tellNews();
    // Plafond d'un modèle lent : il a un transport sans délai, il lui faut une fin (et le bouton Arrêter reste).
    let heavyDeadline: ReturnType<typeof setTimeout> | null = null;
    const armDeadline = (): void => {
      if (!heavy || heavyDeadline) return;
      const arm = (ms: number): void => {
        heavyDeadline = setTimeout(() => {
          // Le temps passé à attendre VX n'est pas du temps de Qwen 4.
          const owed = waitedForTurnMs;
          waitedForTurnMs = 0;
          if (owed > 0) return arm(owed);
          timedOut = true;
          controller.abort();
        }, ms);
      };
      arm(clock?.deadlineMs ?? HEAVY_TURN_DEADLINE_MS);
    };
    armDeadline();
    becomeHeavy = (slow) => {
      heavy = slow;
      armDeadline();
      void tellNews();
    };
    const stopNews = (): void => {
      waitingStopped = true;
      clearInterval(newsTimer);
      if (heavyDeadline) clearTimeout(heavyDeadline);
    };
    try {
      for await (const event of run) {
        switch (event.type) {
          case 'assistant_delta': {
            // L'annonce « Je passe la main à Qwen 4 » n'est pas encore la réponse : les nouvelles continuent.
            const handoffNotice = heavy ? (pieceVersTete ? ANNONCE_PIECE_3D : TETE_HANDOFF_NOTICE) : null;
            const notice = handoffNotice !== null && event.delta.startsWith(handoffNotice);
            if (!notice) {
              if (event.delta.trim()) visibleReply = true;
              if (textInSight) this.textsRead.add(textInSight);
              lastOutputAt = Date.now();
              told += event.delta;
            }
            emit({ type: 'delta', text: event.delta, ...(notice ? { notice: true as const } : {}) });
            // L'enceinte lit la réponse au fil de l'eau ; ailleurs, l'annonce se dirait après coup.
            if (heavy && notice && source === 'voice' && input.place?.kind !== 'enceinte') {
              emit({ type: 'waiting', message: 'Je réfléchis…', elapsedMs: Date.now() - turnStartedAt, say: handoffNotice });
            }
            break;
          }
          case 'assistant_message': {
            const proposerOnly =
              chatMissionsOn &&
              event.message.toolCalls?.length &&
              event.message.toolCalls.every((call) => call.name === PROPOSER_MISSION_TOOL_NAME) &&
              !event.message.content.trim();
            if (!proposerOnly) {
              messages.push(event.message);
              if (event.message.content.trim() && !isHandoffNotice(event.message.content)) visibleReply = true;
            }
            break;
          }
          case 'tool_start':
            if (chatMissionsOn && event.call.name === PROPOSER_MISSION_TOOL_NAME) break;
            runningTool = event.call.name;
            toolSeen = true;
            if (textInSight) this.textsRead.add(textInSight);
            emit({
              type: 'tool_start',
              callId: event.call.id,
              toolName: event.call.name,
              ...summaryOf(shownTools, event.call),
            });
            break;
          case 'tool_progress':
            emit({ type: 'tool_progress', callId: event.callId, message: event.message });
            break;
          case 'tool_result':
            runningTool = null;
            if (chatMissionsOn && event.outcome.name === PROPOSER_MISSION_TOOL_NAME) {
              const payload = event.outcome.data as ChatMissionProposalPayload | undefined;
              if (payload) {
                missionProposed = true;
                const proposalMessage = createMessage('assistant', '', {
                  chatMission: { kind: 'proposal', data: payload },
                  missionId: payload.proposalId,
                });
                messages.push(proposalMessage);
                chatMissionHub?.setConversationContext(conversation.id);
                chatMissionHub?.bindMissionMessage(proposalMessage.id);
                emit({
                  type: 'mission_proposal',
                  message: proposalMessage,
                  voiceHint: 'Je te propose une mission pour ça, elle est à l’écran.',
                });
                visibleReply = true;
              }
            } else {
              visibleReply = true;
              messages.push(event.message);
              if (event.outcome.name.startsWith('cao_') && event.outcome.status === 'ok') this.memory.pieces3d.add(conversation.id);
              emit({
                type: 'tool_result',
                callId: event.outcome.callId,
                toolName: event.outcome.name,
                status: event.outcome.status,
                content: event.outcome.content,
                // Une équipe pose la question de l'outil juste après (le chat sans équipe ne la connaît pas).
                ...(shownTools !== this.deps.tools && event.outcome.ask ? { asks: true as const } : {}),
              });
            }
            void this.deps.auditLog
              .append(buildAuditEntry(event.outcome))
              .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
            break;
          case 'error':
            visibleReply = true;
            emit({ type: 'error', message: event.message });
            break;
          case 'done':
            break;
        }
      }
    } catch (error) {
      if (!superseded()) {
        visibleReply = true;
        emit({ type: 'error', message: error instanceof Error ? error.message : String(error) });
      }
    } finally {
      stopNews();
      this.release(controller);
    }
    // Le plafond du modèle lent est passé : c'est dit, ce n'est pas un arrêt demandé par l'utilisateur.
    if (timedOut && heavy && !superseded()) {
      visibleReply = true;
      emit({
        type: 'error',
        message: `Je n’ai pas fini au bout de ${Math.round((clock?.deadlineMs ?? HEAVY_TURN_DEADLINE_MS) / 60_000)} minutes : j’ai arrêté. Redemande-le-moi, ou pose la question sans « réfléchis bien » pour une réponse rapide.`,
      });
    }

    // Carte 10c — une valeur technique que rien n'appuie est dite « de mémoire » : jamais comme un fait vérifié.
    if (route && route.reply === undefined && settings.savoir?.enabled === true && !textInSight && !attachments.length && !controller.signal.aborted && !timedOut && !superseded()) {
      const turnMessages = messages.slice(conversation.messages.length);
      const last = turnMessages.findLast((message) => message.role === 'assistant' && message.content.trim() && !isHandoffNotice(message.content));
      const support = messages
        .filter((message) => (message.role === 'user' && message !== userMessage && affirme(message.content)) || message.role === 'tool' || (message.role === 'assistant' && message.content.includes('\nSources (')))
        .map((message) => message.content);
      // « Et son courant maximum ? » : la pièce est dans la phrase d'avant.
      const asked = suiteTechnique(input.text) ? `${messages.filter((message) => message.role === 'user' && message !== userMessage).at(-1)?.content ?? ''}\n${input.text}` : input.text;
      // Question non reconnue : une valeur qu'un outil vient de lire (météo, PC, pièce 3D) peut être arrondie, elle n'est pas de mémoire.
      const piece = parleDUnePiece(asked, domaineSavoir(asked) !== null);
      // « Ça a marché », « et alors ? » après une question technique : la valeur donnée répond encore à elle (examen du 29 décembre).
      const before = last !== undefined && messages.filter((message) => message.role === 'user' && message !== userMessage).slice(-3).some((message) => parleDUnePiece(message.content, domaineSavoir(message.content) !== null) && repondEncoreA(message.content, input.text, last.content));
      if (last && (piece || ((before || demandeQuelqueChose(asked)) && !turnMessages.some((message) => message.role === 'tool'))) && valeurDeMemoire(input.text, last.content, support, piece)) {
        const note = `\n\n${DE_MEMOIRE}`;
        last.content += note;
        told += note;
        emit({ type: 'delta', text: note });
      }
    }

    if (appendMissionProposal && !controller.signal.aborted && !superseded()) {
      appendMissionProposal();
      visibleReply = true;
    }

    if (
      chatMissionsOn &&
      chatMissionHub &&
      !missionProposed &&
      !appendMissionProposal &&
      !directMissionBlocked &&
      !controller.signal.aborted &&
      !superseded()
    ) {
      const lastAssistant = [...messages]
        .reverse()
        .find((message) => message.role === 'assistant' && message.content.trim());
      if (lastAssistant && looksLikeWrittenMissionProposal(lastAssistant.content)) {
        const fromUser = missionFromUserPhrase(input.text, {
          wakeWord,
          knownProjectNames: chatMissionHub.knownProjectNames(),
        });
        if (fromUser) {
          const recorded = chatMissionHub.recordProposal(
            {
              type: fromUser.type,
              objectif: fromUser.objectif,
              ...(fromUser.langage ? { langage: fromUser.langage } : {}),
            },
            { objectifReprise: true },
          );
          const proposalMessage = createMessage('assistant', '', {
            chatMission: { kind: 'proposal', data: recorded.payload },
            missionId: recorded.payload.proposalId,
          });
          messages.push(proposalMessage);
          chatMissionHub.setConversationContext(conversation.id);
          chatMissionHub.bindMissionMessage(proposalMessage.id);
          emit({
            type: 'mission_proposal',
            message: proposalMessage,
            voiceHint: recorded.voiceHint,
          });
          visibleReply = true;
        }
      }
    }

    if (superseded()) {
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      void discussion?.note(conversation.id, 'reponse', device);
      return;
    }

    // Atelier 3D : l'état (question ou pièce) est posé sur la réponse ; une pièce s'affiche en 3D.
    const atelierEtat = atelierReply?.etat;
    if (atelierEtat && !controller.signal.aborted) {
      const reponse = [...messages].reverse().find((message) => message.role === 'assistant' && message.content.trim());
      if (reponse && reponse !== userMessage) {
        reponse.atelier = atelierEtat;
        if (atelierEtat.etape === 'piece') emit({ type: 'atelier', messageId: reponse.id, etat: atelierEtat });
      }
    }

    // Mode direct : le modèle a répondu sans Imager alors que la demande ressemblait à une image → bouton « Envoyer à Imager ».
    if (
      this.deps.images?.isEnabled() &&
      !attachments.length &&
      !controller.signal.aborted &&
      looksLikeImageIntent(input.text) &&
      !messages
        .slice(conversation.messages.length)
        .some((message) => message.toolCalls?.some((call) => isImageToolName(call.name)) || (message.role === 'tool' && message.toolName !== undefined && isImageToolName(message.toolName)))
    ) {
      emit({ type: 'imager_offer', text: input.text });
    }

    if (aloud && !step) this.memory.toldAloud(conversation.id, device, told);
    const updated = await this.saveTurn(emit, conversation, messages, device, controller.signal.aborted ? undefined : (route?.team ?? null));
    if (!step) this.learnFrom(updated, settings);
    // Le plafond de temps coupe le tour lui aussi : c'est une fin, pas un arrêt demandé.
    if (heavy && !step && (timedOut || !controller.signal.aborted)) {
      const answeredIt = messages.slice(conversation.messages.length).some((message) => message.role === 'assistant' && message.content.trim() && !isHandoffNotice(message.content));
      this.workDone(sender, conversation.id, device, { model: null, askedAt: userMessage.createdAt, failed: timedOut || !answeredIt });
    }
    // 5.0.64 : un tour interrompu par l'utilisateur (bouton Arrêter) n'est pas un échec.
    if (!visibleReply && !controller.signal.aborted) {
      emit({
        type: 'error',
        message: 'Je n’ai pas pu répondre. Réessaie dans un instant.',
      });
    }
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
    void discussion?.note(updated.id, 'reponse', device);
    } catch (error) {
      this.release(controller);
      if (superseded()) return;
      // Sans la cause, ce tour vide restait inexpliqué (carte 15g). Jamais la phrase : ni le message d'erreur, qui peut la citer.
      console.error('[jarvis] tour interrompu avant la réponse :', error instanceof Error ? `${error.name} ${(error.stack ?? '').split('\n').filter((ligne) => /^\s+at /u.test(ligne)).slice(0, 4).map((ligne) => ligne.trim()).join(' < ')}` : typeof error);
      emit({
        type: 'error',
        message: "Le message n'a pas pu être envoyé. Réessaie dans un instant.",
      });
      emit({ type: 'done', conversationId, messages: [] });
    }
  }

  /** Le tour est fini : plus rien à arrêter, sauf si un plan joue encore ses étapes. */
  /** Carte 15g — les logiciels branchés dont au moins un outil est proposé. Aucun : rien ne change. */
  private software(): string[] {
    return prisesBranchees(this.deps.tools.teamSchemas().map((tool) => tool.name));
  }

  private release(controller: AbortController): void {
    if (this.controller === controller && this.planController !== controller) this.controller = null;
  }

  /** La mémoire et l'apprentissage lisent la discussion, sans rien de privé. */
  private learnFrom(updated: Conversation, settings: Settings): void {
    const open = sansReponsesDeLogiciels(withoutHandoffNotices(withoutPrivateTurns(settledMessages(updated.messages))));
    const exchanges: ExchangeToKeep[] = toldHere(updated.messages).map((message) => ({
      text: `user: ${message.content}`,
      at: message.createdAt,
      ...(message.from && message.from.kind !== 'fenetre' ? { from: deviceLabel(message.from) } : {}),
    }));
    void this.deps.knowledge
      .indexConversation(
        `conversation:${updated.id}`,
        exchanges.map((one) => one.text).join('\n'),
        settings,
        exchanges,
      )
      .catch(() => undefined);
    void this.deps.localLearning.recordTurn(updated.id, withoutPlans(stripDirectTurns(open))).catch(() => undefined);
  }

  /**
   * La phrase est-elle une demande en plusieurs étapes, ou la réponse à un plan en pause ? `null` : un
   * tour ordinaire. Le découpage est fait par règles ; dans le doute seulement, le cerveau l'écrit, et une
   * réponse illisible laisse le chemin habituel.
   */
  /** Contexte demandé pour ce modèle ; la tête, quel que soit son modèle, lit tout ce qu'elle sait lire. */
  private numCtx(settings: Settings, model: string, place: ModelPlace): number {
    return modelNumCtx(model, place, this.ramBytes(), teteAPart(settings));
  }

  /** Combien de texte la tête peut garder sous les yeux. */
  private headRoom(settings: Settings, orchestra: OrchestraConfig): number {
    const { model, place } = teamAssignment(orchestra, TETE_TEAM);
    return textRoom(this.numCtx(settings, model, place));
  }

  /** La tête a-t-elle un grand contexte sur ce PC, et est-elle prête ? */
  private async headHoldsLongText(settings: Settings, orchestra: OrchestraConfig): Promise<boolean> {
    const { model, place } = teamAssignment(orchestra, TETE_TEAM);
    return this.numCtx(settings, model, place) > OLLAMA_RECOMMENDED_NUM_CTX && (await this.teteReady(settings, orchestra));
  }

  /**
   * Un très long texte collé dans la discussion va à la tête, seule à pouvoir le lire en entier. Sauf si le
   * début ou la fin demande clairement autre chose (« mets ça dans une note : … ») : le chemin habituel.
   */
  private async longTextForHead(settings: Settings, orchestra: OrchestraConfig, input: SendChatInput): Promise<boolean> {
    const id = input.conversationId ?? '';
    if (this.memory.questions.has(id) || this.memory.dailyQuestions.has(id)) return false;
    if (!(await this.headHoldsLongText(settings, orchestra))) return false;
    const toolNames = this.deps.tools.teamSchemas().map((tool) => tool.name);
    const available = new Set(availableTeams(toolNames));
    const request = requestOfLongText(input.text);
    if (asksToKeep(request)) return false;
    const team = expressTeam({ text: request, history: [], available, hasImageAttachment: false });
    return !team || team === 'conversation' || team === TETE_TEAM;
  }

  private async stopPaused(id: string, paused: NonNullable<ReturnType<DiscussionMemory['pausedPlan']>>): Promise<void> {
    this.memory.settlePlan(id);
    paused.run.plan.state = 'arrete';
    await this.showPlan(id, paused.messageId, paused.run);
  }

  private async readPlan(input: SendChatInput, signal: AbortSignal): Promise<PlanStart | KnownTurn | null> {
    const settings = this.deps.getSettings();
    const orchestra = activeOrchestra(settings);
    if (!orchestra || input.attachments?.length || input.video) return null;
    const text = input.text;
    // « L'intérieur en jaune et l'extérieur en rouge » : une seule demande, pour le Holo desk ouvert.
    if (this.deps.atelier?.pourHolo?.(text, input.place?.kind ?? 'fenetre')) return null;
    // Carte 09e — une idée dictée se garde entière : jamais coupée en étapes, jamais lue par le cerveau.
    // Carte 11a — une phrase pour l'équipe se lit entière : « dis au testeur de finir et de lâcher la carte ». Comme toute
    // autre phrase, elle arrête une demande en plusieurs étapes laissée en pause : un « oui » dit ensuite ne la relance pas.
    if (this.teamPhrase) {
      if (this.memory.hasPlans) {
        const { id } = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
        const paused = this.memory.askedElsewhere(id, chatDevice(input.place)) ? null : this.memory.pausedPlan(id);
        if (paused) await this.stopPaused(id, paused);
      }
      return null;
    }
    if (this.deps.idees && !isLongText(text) && (this.ideaReply ? this.ideaReply.kept !== 'non' : lireIdeeDictee(text))) return null;
    // Carte 04m — une phrase où l'on se reprend ne se coupe pas en étapes : la première moitié serait faite.
    if (!isLongText(text) && (lireReprise(text) || tellsOfOthers(text))) return null;
    // Carte 15g — « dans Blender, crée un cube et mets-le en rouge » : un seul travail, pour l'équipe Logiciels.
    if (!isLongText(text) && logicielsVises(text, this.software()).length) return null;
    if (isLongText(text)) return (await this.longTextForHead(settings, orchestra, input)) ? { kind: 'tete' } : null;
    const initiative = this.deps.initiative?.on() === true;
    const vx = this.vxOrder(input);
    const ours = (piece: string): boolean => directOrder(piece) !== null || this.readTeam({ ...input, text: piece }) !== null || this.deps.projets?.regarde(piece)?.sure === true || looksLikePenseBeteIntent(piece) || (initiative && readInitiative(piece, true) !== null);
    // « Dis à VX de raccourcir l'intro et de baisser la musique » : une seule demande, pour VX.
    // « … puis baisse le son » : pendant un montage, c'est le son de la vidéo.
    const oursOrVx = (piece: string): boolean => (ours(piece) && directOrder(piece)?.tool !== 'pc_volume') || readVx(piece) !== null;
    const cut = vx?.kind === 'demande' ? splitVx(text, oursOrVx) : null;
    const after = cut && splitRequest(cut[1], { known: oursOrVx });
    const vxSteps = cut && [cut[0], ...(after && 'steps' in after ? after.steps : [cut[1]])];
    const split = vx ? vxSteps && { steps: vxSteps } : splitRequest(text, {
      known: (piece) => ours(piece) || (this.deps.vx?.active() === true && readVx(piece) !== null),
      ...(initiative ? { aside: (piece: string) => readInitiative(piece, true)?.kind === 'mode' } : {}),
    });
    const recipe = vx ? null : await this.readRecipe(settings, orchestra, input, split !== null, signal);
    if (recipe) return recipe;
    if (!split && !this.memory.hasPlans) return null;
    const discussion = this.deps.discussion?.on() ? this.deps.discussion : null;
    const conversation = await this.loadConversation(input.conversationId, discussion);
    const id = conversation.id;
    const elsewhere = this.memory.askedElsewhere(id, chatDevice(input.place));
    const paused = this.memory.pausedPlan(id);
    if (paused) {
      // Une phrase pour VX ne répond qu'à une question de VX, jamais à « sur la Devialet ou sur le PC ? ».
      const elsewhereVx = vx !== null && (vx.kind !== 'demande' || this.vxAsked.get(id)?.plan !== paused.run.plan.id);
      const resumed = elsewhereVx ? null : this.resumedPlan(paused, id, text, split !== null && 'steps' in split);
      if (resumed) return { kind: resumed, conversation, paused };
      // Il parle d'autre chose : ce qui restait du plan n'est pas fait, et ses cases le disent.
      if (!elsewhere) await this.stopPaused(id, paused);
    }
    if (!split) return null;
    const sure = 'steps' in split;
    // La réponse à une question de Jarvis (« Qu'est-ce que je note ? ») n'est pas une suite d'ordres.
    if (!elsewhere && (this.memory.dailyQuestions.has(id) || (!sure && this.memory.questions.has(id)))) return null;
    if (callsTheHead(text) || (this.deps.powerPending?.() && stopsPowerAction(text))) return null;
    const messages = withoutPlans(settledMessages(conversation.messages));
    if (this.deps.atelier && pourAtelier(text, messages)) return null;
    if (await this.pieceVersTete(settings, text, { ...conversation, messages })) return null;
    const missions = this.deps.getChatMissionHub?.() ?? null;
    if (missions?.enabled() && chatMissionsEnabled(settings)) {
      const wakeWord = { word: settings.voice.wakeWord, variants: settings.voice.wakeWordVariants };
      if (directMissionRequest(text, { wakeWord, knownProjectNames: missions.knownProjectNames() })) return null;
    }
    let steps = sure ? split.steps : null;
    if (!steps) {
      if (await this.directImageRequest(text, messages)) return null;
      steps = parsePlan(await this.askShortly(settings, orchestra, PLAN_SYSTEM_PROMPT, `Demande : « ${text.trim()} »`, 160, signal), text);
      if (!steps) return null;
    }
    // Plus de quatre choses à lire ou à chercher : la tête sait les tenir ensemble. Des gestes : par quatre.
    if (steps.length > PLAN_MAX_STEPS && answersOnly(steps) && (await this.teteReady(settings, orchestra))) return { kind: 'tete' };
    if (settings.debugLogging) debugLog(true, 'orchestre', `plan de ${steps.length} étapes (${sure ? 'règles' : 'cerveau'})`);
    return { kind: 'neuf', conversation, run: newPlan(randomId(), steps), facts: planFacts(text) };
  }

  /** « Annule la mission » : par règles, sans modèle, d'où que vienne la phrase (tâche 03i). */
  private async missionStop(input: SendChatInput): Promise<KnownTurn | null> {
    const hub = this.deps.getChatMissionHub?.() ?? null;
    if (!hub?.enabled() || input.attachments?.length || input.video) return null;
    const clear = asksToCancelMission(input.text);
    const vague = !clear && hub.missionBusy() && maybeCancelsMission(input.text);
    if (!clear && !vague && !(hub.missionBusy() && asksToCancelIt(input.text))) return null;
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
    // Un modèle répondrait « je l'annule » sans pouvoir le faire : la règle dit ce qui est vrai.
    if (vague) return { kind: 'dit', conversation, reply: { reply: 'Je n’ai rien annulé : la mission continue. Pour l’arrêter, dis seulement « annule la mission ». Tu voulais autre chose avec ? Redis-le-moi à part.' } };
    const last = conversation.messages.findLast((message) => message.role !== 'tool');
    if (!clear && !last?.chatMission && !/annule-la/iu.test(last?.content ?? '')) return null;
    return { kind: 'dit', conversation, reply: { reply: await hub.cancelMission() } };
  }

  /**
   * « Oui » à « je la lance ? », la question d'une nouvelle (lot 6) : elle n'est pas dans la discussion.
   * Le « oui » vaut la demande entière, qui suit son chemin avec sa carte.
   */
  private async newsReply(input: SendChatInput): Promise<KnownTurn | null> {
    const port = this.deps.initiative;
    const device = chatDevice(input.place);
    if (!port?.asking(device)) return null;
    // Une photo, une vidéo : il parle d'autre chose, la question tombe.
    if (input.attachments?.length || input.video) {
      port.reply(null, device);
      return null;
    }
    // « Ok », « c'est bon » pendant qu'un minuteur sonne : pour le minuteur. La question attend toujours.
    const daily = await this.deps.pensebete?.context().catch(() => null);
    if (daily?.ringing) {
      const read = readPenseBete(input.text, { now: new Date(), lists: daily.lists, notes: daily.notes, ringing: true });
      if (read.kind === 'act' && read.action.type === 'reminder-ack') return null;
    }
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
    // Au téléphone, sans toucher les boutons de la nouvelle : son « oui » répond d'abord à ce que Jarvis y demandait.
    const last = conversation.messages.findLast((message) => message.role === 'assistant' && !message.news && message.content.trim());
    const asksHere =
      device?.kind === 'telephone' &&
      (this.teamPhrase?.sorte === 'reponse' || this.memory.questions.has(conversation.id) || this.memory.dailyQuestions.has(conversation.id) || this.memory.pausedPlan(conversation.id) !== null || /\?\s*$/.test(last?.content ?? ''));
    const said = port.reply(input.text, device, asksHere);
    if (!said) return null;
    // Une question plus ancienne n'attend plus : ce « oui » n'est pas pour elle.
    this.memory.settle(conversation.id, 'questions');
    this.memory.settle(conversation.id, 'dailyQuestions');
    return 'request' in said ? { kind: 'rendu', conversation, text: said.request } : { kind: 'dit', conversation, reply: { reply: said.text } };
  }

  private readExpense(input: SendChatInput): PhraseDepense | null {
    if (!this.deps.depenses || input.attachments?.length || input.video || !activeOrchestra(this.deps.getSettings())) return null;
    return this.deps.depenses.regarde(input.text, deviceKey(chatDevice(input.place)), input.conversationId, (said) => directOrder(said) !== null || looksLikePenseBeteIntent(said) || musicLibraryRequest(said) !== null || lireCommande(said, new Date())?.sorte === 'vente');
  }

  /** Carte 15f — la réponse à « je range cette dépense ? », une correction, un total : par règles, sans modèle. Privé. */
  private async expenseTurn(input: SendChatInput): Promise<KnownTurn | null> {
    const phrase = this.ideaReply ? null : this.readExpense(input);
    if (!phrase || (this.deps.idees && lireIdeeDictee(input.text))) return null;
    const device = chatDevice(input.place);
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
    // Une question posée depuis attend cette phrase, sauf si c'est le ticket en cours.
    if (phrase.sorte !== 'suite' && !this.memory.askedElsewhere(conversation.id, device) && (this.memory.questions.has(conversation.id) || this.memory.dailyQuestions.has(conversation.id))) return null;
    const reply = await this.deps.depenses!.repond(phrase, deviceKey(device), conversation.id);
    if (!reply) return null;
    await this.dropPaused(conversation.id, device);
    return { kind: 'dit', conversation, reply: { reply, label: 'Dépenses', private: true } };
  }

  /** Il parle d'autre chose : une demande en plusieurs étapes laissée en pause s'arrête, un « oui » ne la relance pas. */
  private async dropPaused(conversationId: string, device: ChatDevice | undefined): Promise<void> {
    const paused = this.memory.askedElsewhere(conversationId, device) ? null : this.memory.pausedPlan(conversationId);
    if (!paused) return;
    this.memory.settlePlan(conversationId);
    paused.run.plan.state = 'arrete';
    await this.showPlan(conversationId, paused.messageId, paused.run);
  }

  /** Carte 15f — une photo de ticket : montrée, lue deux fois sur ce PC, contrôlée ; rien n'est rangé sans son oui. */
  private async ticketTurn(emit: (event: ChatEvent) => void, conversation: Conversation, input: SendChatInput, controller: AbortController, superseded: () => boolean, device: ChatDevice | undefined): Promise<void> {
    const vue = this.deps.yeux?.recevoirTicket(input.attachments!) ?? null;
    const photo = vue && this.deps.yeux!.lire(vue.photoId);
    const messages = [...conversation.messages, createMessage('user', input.text, { private: true, ...(vue ? { yeux: vue } : {}), ...(device ? { from: device } : {}) })];
    this.said(emit, conversation, messages.at(-1)!, device);
    emit({ type: 'route', team: 'yeux', label: 'Dépenses', model: MODELE_VISION_PROVISOIRE, how: 'direct' });
    let reply: string;
    if (!photo) reply = this.deps.yeux?.actif() ? 'Je ne sais lire que des photos JPEG ou PNG.' : 'Pour que je lise un ticket, allume « Les yeux » dans les réglages.';
    else {
      const callId = randomId();
      emit({ type: 'tool_start', callId, toolName: 'regarder', summary: 'Je lis le ticket…' });
      let ok = true;
      try {
        if (this.deps.game?.holds(null)) throw new Error('un jeu tourne, je lui laisse la carte graphique. Redemande-le-moi après ta partie');
        reply = await this.deps.depenses!.photo(photo.octets, photo.type, { appareil: deviceKey(device), conversation: conversation.id }, (message) => emit({ type: 'tool_progress', callId, message }), controller.signal);
        if ((input.attachments?.length ?? 0) > 1) reply += '\n\nJe n’ai lu que la première photo : envoie les autres une par une.';
      } catch (error) {
        ok = false;
        reply = `Je n’ai pas pu lire le ticket : ${(error instanceof Error ? error.message : String(error)).replace(/[.\s]+$/u, '')}. Rien n’est rangé.`;
      }
      emit({ type: 'tool_result', callId, toolName: 'regarder', status: ok || controller.signal.aborted ? 'ok' : 'error', content: controller.signal.aborted ? 'Arrêté.' : ok ? 'Ticket lu.' : reply });
    }
    this.release(controller);
    const stopped = controller.signal.aborted;
    if (stopped) this.deps.depenses!.jette(deviceKey(device));
    else {
      // La question du ticket est maintenant la dernière posée.
      this.memory.settle(conversation.id, 'questions');
      this.memory.settle(conversation.id, 'dailyQuestions');
      messages.push(createMessage('assistant', reply));
    }
    if (superseded()) {
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      return;
    }
    if (!stopped) emit({ type: 'delta', text: reply, whole: true });
    const saved = await this.saveTurn(emit, conversation, messages, device);
    emit({ type: 'done', conversationId: saved.id, messages: saved.messages });
  }

  /** Carte 15b — une vente, une correction, un total : fait par règles, avant tout modèle. Privé : le tour ne va ni à la mémoire ni en ligne. */
  private async orderTurn(input: SendChatInput): Promise<KnownTurn | null> {
    const { commandes } = this.deps;
    if (!commandes || this.ideaReply || input.attachments?.length || input.video || !activeOrchestra(this.deps.getSettings())) return null;
    const key = deviceKey(chatDevice(input.place));
    await commandes.prepare();
    // La discussion commune arrive sans identifiant : une correction doit pourtant y retrouver sa commande.
    const ici = input.conversationId ?? (this.deps.discussion?.on() ? await this.deps.discussion.peek().catch(() => null) : null);
    let phrase = commandes.regarde(input.text, key, ici);
    if (!phrase || (this.deps.idees && lireIdeeDictee(input.text))) return null;
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
    // Une question posée depuis (« Qu'est-ce que je note ? ») attend cette phrase, sauf si c'est la vente en cours.
    const reponse = phrase.sorte === 'sur' || phrase.sorte === 'geste' ? phrase.reponse === true : !['ordre', 'laquelle'].includes(phrase.sorte);
    if (!reponse && !this.memory.askedElsewhere(conversation.id, chatDevice(input.place)) && (this.memory.questions.has(conversation.id) || this.memory.dailyQuestions.has(conversation.id)) && !(phrase.sorte === 'ordre' && phrase.ordre.sorte === 'vente')) return null;
    let reply: string | null = null;
    if (phrase.sorte === 'ordre' && phrase.ordre.sorte === 'vente') {
      // « Trente euros, non, quarante » : jamais la première valeur.
      const repair = lireReprise(input.text);
      if (repair?.kind === 'corrigee') phrase = commandes.regarde(repair.text, key, ici) ?? phrase;
      else if (repair) reply = REPRISE_A_REDIRE;
      // « … et mets du jazz » : l'autre ordre se perdrait dans la vente.
      const ordered = (piece: string): boolean => directOrder(piece) !== null || looksLikePenseBeteIntent(piece) || extractSpotifyPlayQuery(piece) !== null;
      if ([...input.text.matchAll(/(?:[,.;]|\bet|\bpuis|\bensuite)\s+/giu)].some((cut) => ordered(input.text.slice(cut.index + cut[0].length)))) reply = 'Une chose à la fois, pour ne rien noter de travers : redis-moi la vente seule, puis le reste.';
    }
    reply ??= await commandes.repond(phrase, key, conversation.id);
    if (reply) await this.dropPaused(conversation.id, chatDevice(input.place));
    return reply ? { kind: 'dit', conversation, reply: { reply, label: 'Commandes', private: true } } : null;
  }

  /** Lot 6 — ce que Jarvis ajoute après sa réponse. Un message à part, jamais lu par un modèle. */
  private async newsAfter(conversationId: string, turn: readonly ChatMessage[], device: ChatDevice | undefined, team: string | null, acted = false): Promise<ChatMessage | null> {
    const port = this.deps.initiative;
    const [said] = turn;
    if (!port?.on() || !said || said.step) return null;
    try {
      const text = await port.after({
        conversationId,
        text: said.content,
        reply: turn.findLast((message) => message.role === 'assistant' && message.content.trim())?.content ?? '',
        team,
        acted: acted || turn.some((message) => message.role === 'tool' && message.toolName !== undefined && !isReadOnlyTool(message.toolName)),
        speaker: device?.kind === 'enceinte' || device?.kind === 'siri',
        asks: this.memory.questions.has(conversationId) || this.memory.dailyQuestions.has(conversationId),
        ...(device ? { device } : {}),
      });
      return text ? createMessage('assistant', text, { news: true }) : null;
    } catch (error) {
      console.error('[jarvis] point du retour :', error);
      return null;
    }
  }

  private workDone(sender: WebContents, conversationId: string, device: ChatDevice | undefined, work: { model: string | null; askedAt: number; failed: boolean }): void {
    void this.deps.initiative
      ?.workDone({ ...work, conversationId, endedAt: Date.now(), gone: sender.isDestroyed(), ...(device ? { device } : {}) })
      .catch((error: unknown) => console.error('[jarvis] fin d’un long travail :', error));
  }

  /**
   * « Dis-m'en plus », à une enceinte ou par Siri : la suite de la réponse, déjà écrite dans la discussion.
   * Ni recherche ni modèle. Rien de plus à lire : la phrase suit le chemin habituel.
   */
  private async readOn(input: SendChatInput): Promise<KnownTurn | null> {
    if (!this.memory.hasReadings || !withoutScreen(input.place) || !asksForMore(input.text)) return null;
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null).catch(() => null);
    const place = conversation && this.memory.leftToRead(conversation.id, chatDevice(input.place));
    if (!place) return null;
    const { text, place: reading } = readMore(place);
    const team = this.memory.lastTeam.get(conversation.id) as OrchestraTeam | undefined;
    return { kind: 'dit', conversation, reply: { reply: text, team: team && ORCHESTRA_TEAMS.includes(team) ? team : 'conversation', reading } };
  }

  /**
   * Ce que la phrase dit des recettes (lot 5b) : la réponse à « Je garde la recette ? », une recette à
   * refaire, à voir, à renommer ou à oublier. Lu par règles. Une demande proche d'une recette, sans la
   * nommer, vaut une question d'un mot au cerveau, qui ne voit que leur nom et leur description (sauf si
   * elle en reprend chaque étape : `sameAsRecipe`) ; puis Jarvis demande : il ne relance rien de lui-même.
   */
  private async readRecipe(settings: Settings, orchestra: OrchestraConfig, input: SendChatInput, several: boolean, signal: AbortSignal): Promise<PlanStart | KnownTurn | null> {
    const book = this.deps.recipes;
    if (!book || !recipesOn(settings)) return null;
    const { text } = input;
    const kept = await book.all();
    const order = readRecipeOrder(text, kept);
    const close = order || several || directOrder(text) || looksLikePenseBeteIntent(text) ? [] : closeRecipes(text, kept);
    if (!order && !close.length && !this.memory.recipes.size) return null;
    const conversation = await this.loadConversation(input.conversationId, this.deps.discussion?.on() ? this.deps.discussion : null);
    const id = conversation.id;
    const says = (reply: string): KnownTurn => ({ kind: 'dit', conversation, reply: { reply, team: 'memoire' } });
    const failed = (error: unknown): string => `Je n’ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}.`;
    const act = (action: RecipeAction): Promise<string> => book.act(action).then((done) => done.text, failed);
    const start = (recipe: Recipe, changes: RecipeChange[]): PlanStart => {
      const replay = { recipe, changes };
      return { kind: 'neuf', conversation, run: newPlan(randomId(), filledSteps(recipe, changes)), facts: planFacts(recipe.request, replay) };
    };
    const blocked = (recipe: Recipe, changes: RecipeChange[]): string | null => recipeBlocked(recipe, { hasTool: (name) => this.hasTool(name), exists: existsSync, changes });

    const talk = this.memory.recipes.get(id);
    const waiting = talk?.askedAt != null && Date.now() - talk.askedAt <= CLARIFICATION_TTL_MS;
    if (talk?.kind === 'replay') {
      this.memory.recipes.delete(id);
      const answer = waiting ? readReplayAnswer(text) : null;
      if (answer) {
        if (!answer.go) return { kind: 'rendu', conversation, text: talk.text };
        const read = answer.asked ? recipeChanges(talk.recipe, answer.asked) : { changes: talk.changes };
        if ('unsure' in read) return says(read.unsure);
        const why = blocked(talk.recipe, read.changes);
        return why ? says(why) : start(talk.recipe, read.changes);
      }
    } else if (talk) {
      const answer = waiting || /(?<![a-z])recette(?![a-z])/u.test(foldRequest(text)) ? readRecipeAnswer(text) : null;
      if (answer) {
        this.memory.recipes.delete(id);
        if (!answer.keep) return says('D’accord, je ne la garde pas.');
        try {
          const recipe = await book.keep(talk.draft, answer.name);
          if (recipe) return says(recipeKeptReply(recipe));
        } catch (error) {
          return says(failed(error));
        }
        this.memory.recipes.set(id, { ...talk, askedAt: null });
        return says(recipesFullReply(kept));
      }
      talk.askedAt = null;
    }

    switch (order?.kind) {
      case 'list':
        return says(recipeListReply(kept, input.source === 'voice' || input.place?.kind === 'enceinte'));
      case 'show':
        return says(recipeShowReply(order.recipe));
      case 'which':
        return says(whichRecipeReply(order.recipes));
      case 'forget':
        return says(await act({ type: 'archive', id: order.recipe.id }));
      case 'rename':
        return says(await act({ type: 'rename', id: order.recipe.id, name: order.name }));
      case 'run': {
        const read = recipeChanges(order.recipe, order.asked);
        if ('unsure' in read) return says(read.unsure);
        const why = blocked(order.recipe, read.changes);
        return why ? says(why) : start(order.recipe, read.changes);
      }
      default:
    }
    if (!close.length || this.memory.questions.has(id) || this.memory.dailyQuestions.has(id) || this.memory.pausedPlan(id)) return null;
    const recipe = sameAsRecipe(text, close) ?? readRecipeChoice(await this.askShortly(settings, orchestra, RECIPE_SYSTEM_PROMPT, recipeRequest(text, close), 8, signal), close);
    const changes = recipe && impliedChanges(recipe, text);
    if (!recipe || !changes || blocked(recipe, changes)) return null;
    this.memory.recipes.set(id, { kind: 'replay', recipe, changes, text, askedAt: Date.now() });
    return says(recipeQuestion(recipe, changes));
  }

  /** Cet outil est-il là, et utilisable en ce moment ? */
  private hasTool(name: string): boolean {
    const tool = this.deps.tools.get(name);
    return tool !== undefined && tool.risk !== 'denied' && (tool.isAvailable?.() ?? true);
  }

  /**
   * Un plan vient de réussir de bout en bout : « Je garde la recette ? », une seule fois pour la même suite
   * d'étapes. La recette est écrite d'après les outils appelés, pas d'après la réponse d'un modèle.
   */
  private async recipeOffer(id: string, run: PlanRun, facts: PlanFacts): Promise<string> {
    const book = this.deps.recipes;
    if (!book || !recipesOn(this.deps.getSettings())) return '';
    try {
      if (facts.replay) {
        await book.used(facts.replay.recipe.id);
        return '';
      }
      const draft = recipeDraft(facts.request, run, { cards: facts.cards, questions: facts.questions, paths: [...facts.paths], known: (name) => this.hasTool(name) });
      if (!draft) return '';
      const asks = await book.offer(draft);
      this.memory.recipes.set(id, { kind: 'offer', draft, askedAt: asks ? Date.now() : null });
      return asks ? RECIPE_OFFER : '';
    } catch (error) {
      console.error('[jarvis] recette non proposée :', error);
      return '';
    }
  }

  /** Ce que la phrase fait d'un plan en pause ; `null` : elle parle d'autre chose. */
  private resumedPlan(paused: PausedPlan, id: string, text: string, otherPlan: boolean): 'reponse' | 'suite' | 'abandon' | null {
    if (!paused.run.plan.steps.some((step) => step.state === 'question')) {
      return saysContinue(text) ? 'suite' : saysStop(text) ? 'abandon' : null;
    }
    if (otherPlan) return null;
    const teams = new Set(availableTeams(this.deps.tools.teamSchemas().map((tool) => tool.name)));
    const asked = this.memory.questions.get(id);
    if (asked) {
      const read = resolveClarification(asked, text);
      if (read.action === 'drop') return 'abandon';
      return read.action === 'replay' && !(asked.kind === 'precision' && isFreshOrder(text, asked.team ?? '', teams)) ? 'reponse' : null;
    }
    if (saysStop(text)) return 'abandon';
    if (this.memory.dailyQuestions.has(id)) return isFreshOrder(text, 'quotidien', teams) ? null : 'reponse';
    // « Sur la Devialet ou sur le PC ? » : la question est gardée par l'équipe Musique.
    return text.trim().split(/\s+/u).length <= 8 && !isFreshOrder(text, '', teams) ? 'reponse' : null;
  }

  /** Une question courte au cerveau, dans le doute. Vide : pas de réponse, la demande suit le chemin habituel. */
  private async askShortly(settings: Settings, orchestra: OrchestraConfig, system: string, text: string, maxTokens: number, signal: AbortSignal): Promise<string> {
    if (this.gameHolds(settings, null)) return '';
    const { provider } = this.deps.registry.createOrFallback(
      this.onServer(settings, null, orchestraProviderConfig(settings, orchestra.brain, 'carte', true, this.ramBytes())),
    );
    return this.askModel(provider, system, text, { temperature: 0, maxTokens }, signal);
  }

  /** Une question sans outil ni historique. Vide : pas de réponse (erreur, délai, arrêt). */
  private async askModel(
    provider: LLMProvider,
    system: string,
    text: string,
    { temperature, maxTokens }: { temperature: number; maxTokens: number },
    signal?: AbortSignal,
  ): Promise<string> {
    const timeout = AbortSignal.timeout(BRAIN_DEADLINE_MS);
    const deadline = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system,
        messages: [createMessage('user', text)],
        temperature,
        maxTokens,
        signal: deadline,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') return '';
      }
    } catch {
      return '';
    }
    return deadline.aborted ? '' : reply;
  }

  /** Le plan coché, dans la discussion enregistrée (les autres appareils le voient avancer). */
  private async showPlan(conversationId: string, messageId: string, run: PlanRun): Promise<void> {
    const plan = structuredClone(run.plan);
    await this.deps.store
      .update(conversationId, (stored) => (stored ? patchMessage(stored, messageId, (message) => ({ ...message, plan })) : null))
      .catch((error: unknown) => console.error('[jarvis] plan non enregistré :', error));
  }

  /**
   * Une demande en plusieurs étapes : chacune est un tour ordinaire (règles, équipe, carte, garde), jugé
   * avant de passer à la suivante. Un raté ou un refus arrête tout, une question met en pause, et la
   * réponse finale dit ce qui est fait et ce qui ne l'est pas. `false` : la discussion n'a pas pu être
   * enregistrée, la demande suit le chemin habituel.
   */
  private async planTurn(sender: WebContents, input: SendChatInput, controller: AbortController, start: PlanStart): Promise<boolean> {
    const emit = (event: ChatEvent): void => {
      if (!sender.isDestroyed()) sender.send(IpcChannel.chatEvent, event);
    };
    const { conversation } = start;
    const id = conversation.id;
    const device = chatDevice(input.place);
    const discussion = this.deps.discussion?.on() ? this.deps.discussion : null;
    const { run, facts } = start.kind === 'neuf' ? start : start.paused;
    const { plan } = run;
    const { replay } = facts;
    const append = (message: ChatMessage): Promise<Conversation | null> =>
      this.deps.store.update(id, (stored) => {
        const base = stored ?? withoutPast(conversation);
        return withMessages(base, mergeTurn(base.messages, [message]));
      });
    const said = createMessage('user', input.text, {
      ...(start.kind === 'neuf' ? { plan: structuredClone(plan) } : { planTalk: plan.id }),
      // Une étape parle de VX : la demande entière reste hors de la mémoire, comme l'étape.
      ...(this.deps.vx?.active() && plan.steps.some((one) => readVx(one.text)) ? { private: true as const } : {}),
      ...(device ? { from: device } : {}),
    });
    const messageId = start.kind === 'neuf' ? said.id : start.paused.messageId;
    // La réponse à la question d'une étape est la phrase de cette étape : son tour l'enregistre.
    if (start.kind !== 'reponse') {
      try {
        await append(said);
      } catch (error) {
        console.error('[jarvis] demande en plusieurs étapes non enregistrée :', error);
        return false;
      }
      emit({ type: 'started', conversationId: id, message: said });
      void discussion?.note(id, 'message', device);
    }
    this.planController = controller;
    this.memory.settlePlan(id);
    if (start.kind === 'neuf') await this.learn(input.text, id, device);
    const settings = this.deps.getSettings();
    const show = async (): Promise<void> => {
      emit({ type: 'plan', messageId, plan: structuredClone(plan) });
      await this.showPlan(id, messageId, run);
    };
    /** Plus de quatre étapes : rien ne part avant le « oui ». */
    const proposes = start.kind === 'neuf' && plan.until === 0;
    if (start.kind === 'neuf' && !proposes) {
      const opening = replay ? recipeOpening(replay.recipe, replay.changes) : planOpening(plan.steps.length);
      emit({ type: 'waiting', message: opening, elapsedMs: 0, ...(input.source === 'voice' ? { say: opening } : {}) });
    }
    let from = 0;
    let secret = false;
    if (start.kind === 'abandon') {
      this.memory.settle(id, 'questions');
      this.memory.settle(id, 'dailyQuestions');
      for (const step of plan.steps) if (step.state === 'question') step.state = 'saute';
      plan.state = 'arrete';
      await show();
    } else {
      if (start.kind === 'suite') extendPlan(run);
      const { attachments: _photos, followUp: _heard, ...spokenOrTyped } = input;
      from = await runPlan(run, {
        ...(start.kind === 'reponse' ? { answer: input.text } : {}),
        onChange: show,
        step: async (call) => {
          if (controller.signal.aborted) return { tools: [], reply: '', question: false, cancelled: true };
          const asked = this.memory.questions.get(id);
          const askedDaily = this.memory.dailyQuestions.get(id);
          const relay = stepRelay(sender, IpcChannel.chatEvent, { answer: call.answer });
          await this.turn(relay.sender, { ...spokenOrTyped, conversationId: id, text: call.text }, controller, {
            step: { plan: plan.id, index: call.index, answer: call.answer, note: replay ? `${call.note} ${recipeHint(replay.recipe, call.index)}`.trim() : call.note, files: call.files },
          });
          const now = this.memory.questions.get(id);
          const nowDaily = this.memory.dailyQuestions.get(id);
          if (relay.secret()) secret = true;
          if (relay.carded()) facts.cards.add(call.index);
          for (const path of relay.paths()) facts.paths.add(path);
          const result = relay.result({
            question: (now !== undefined && now !== asked) || (nowDaily !== undefined && nowDaily !== askedDaily),
            cancelled: controller.signal.aborted,
          });
          if (result.question && result.reply) facts.questions.set(call.index, result.reply);
          return result;
        },
      });
    }
    if (this.planController === controller) this.planController = null;
    // Un message plus récent a pris la place : le plan montre où il s'est arrêté, sans rien ajouter.
    const replaced = controller.signal.aborted && this.controller !== null && this.controller !== controller;
    this.release(controller);
    if (replaced) {
      void discussion?.note(id, 'reponse', device);
      return true;
    }
    if (plan.state === 'pause') this.memory.askPlan(id, { run, facts, messageId, at: Date.now() }, device);
    const offer = plan.state === 'fini' && !secret ? await this.recipeOffer(id, run, facts) : '';
    const noScreen = input.place?.kind === 'enceinte' || (input.place?.kind === 'telephone' && input.place.siri === true);
    const text =
      start.kind === 'abandon'
        ? planDropped(plan)
        : proposes
          ? planTooLong(plan.steps)
          : planClosing(plan, run.turns.map((turn) => turn?.reply ?? ''), {
              from,
              // La page du téléphone montre les images de la réponse : elle garde la réponse entière.
              spoken: input.source === 'voice' && (noScreen || input.place?.kind !== 'telephone'),
              ...(noScreen ? { refusal: 'il me faut ton accord. Demande-le-moi sur le PC ou le téléphone.' } : {}),
            });
    const closing = createMessage('assistant', offer ? `${text}\n\n${offer}` : text, { planTalk: plan.id, ...(secret ? { private: true as const } : {}) });
    emit({ type: 'delta', text: closing.content, whole: true });
    const updated = await append(closing).catch((error: unknown) => {
      emit({
        type: 'error',
        message: `Conversation non enregistrée dans l'historique : ${error instanceof Error ? error.message : String(error)}`,
      });
      return null;
    });
    const news = updated && !controller.signal.aborted && plan.state !== 'pause' ? await this.newsAfter(id, [said, closing], device, null, true) : null;
    const kept = news ? ((await append(news).catch(() => null)) ?? updated) : updated;
    if (news) emit({ type: 'news', message: news });
    const messages = visibleFrom(device, kept ? upToTurn(kept.messages, news ? [closing, news] : [closing]) : [said, closing]);
    if (updated) this.learnFrom(updated, settings);
    if (!controller.signal.aborted) this.workDone(sender, id, device, { model: null, askedAt: said.createdAt, failed: plan.state !== 'fini' });
    this.deps.recaps?.after(id);
    this.deps.selfMemory?.after(id);
    emit({ type: 'done', conversationId: id, messages });
    void discussion?.note(id, 'reponse', device);
    return true;
  }

  /**
   * Mode direct de Jarvis Imager : `/image …` (commande) ou un début de phrase de `direct.declencheurs`
   * (règles, modifiables dans `imager_rules.yaml`). Module coupé ou texte sans rapport : `null`.
   */
  private async directImageRequest(
    text: string,
    history: readonly ChatMessage[],
  ): Promise<{ prompt: string; project: ImageProject; how: 'commande' | 'regle' | 'suite' } | null> {
    const images = this.deps.images;
    if (!images?.isEnabled()) return null;
    const command = parseImageCommand(text);
    if (command) return { prompt: command.prompt, project: guessProject(command.prompt), how: 'commande' };
    const { rules } = await images.loadRules().catch(() => ({ rules: null }));
    const detected = detectDirectImageRequest(text, rules?.direct.declencheurs);
    if (detected) return { prompt: detected.prompt, project: guessProject(detected.prompt), how: 'regle' };
    // Suite d'un tour direct (« pas mal mais en version anime ») : la consigne précédente plus le changement.
    const lastUser = [...history].reverse().find((message) => message.role === 'user');
    if (lastUser?.direct === 'image' && lastUser.directPrompt) {
      const followUp = directFollowUp(text, lastUser.directPrompt);
      if (followUp) return { prompt: followUp, project: guessProject(followUp), how: 'suite' };
    }
    return null;
  }

  /** Un tour direct : Imager seul, événements de la discussion comme pour un outil, journal d'audit, rien pour le modèle ni la mémoire. */
  private async directImageTurn(
    emit: (event: ChatEvent) => void,
    conversation: Conversation,
    messages: ChatMessage[],
    direct: { prompt: string; project: ImageProject; how: 'commande' | 'regle' | 'suite' },
    controller: AbortController,
    superseded: () => boolean,
    device: ChatDevice | undefined,
  ): Promise<void> {
    const images = this.deps.images!;
    emit({
      type: 'route',
      team: 'images',
      label: 'Jarvis Imager',
      model: direct.how === 'commande' ? 'commande /image, sans modèle' : direct.how === 'suite' ? 'suite de l’image précédente, sans modèle' : 'règle, sans modèle',
      how: 'direct',
    });
    let content: string;
    let status: 'ok' | 'error' = 'ok';
    const callId = randomId();
    const started = Date.now();
    if (!direct.prompt) {
      content = 'Écris ta consigne après /image, par exemple : /image un renard roux dans la neige.';
      status = 'error';
    } else {
      emit({ type: 'tool_start', callId, toolName: 'generer_image', summary: `Jarvis Imager, mode direct (projet ${direct.project}) : « ${direct.prompt.length > 80 ? `${direct.prompt.slice(0, 80)}…` : direct.prompt} ».` });
      try {
        const result = await images.generateDirect(
          { prompt: direct.prompt, negative: '', project: direct.project },
          { onProgress: (message) => emit({ type: 'tool_progress', callId, message }), signal: controller.signal },
        );
        content = describeDirectResult(result);
        const first = result.files[0];
        if (first && this.deps.openImagePath && images.settings().openAfterGeneration) await this.deps.openImagePath(first.png).catch(() => undefined);
      } catch (error) {
        status = 'error';
        content = `${error instanceof Error ? error.message : String(error)} Le modèle de langage est rechargé.`;
      }
      emit({ type: 'tool_result', callId, toolName: 'generer_image', status, content });
      void this.deps.auditLog
        .append(
          buildAuditEntry({
            callId,
            name: 'generer_image',
            status,
            content,
            arguments: { mode: 'direct', projet: direct.project, demande: direct.prompt },
            decision: 'auto',
            durationMs: Date.now() - started,
            outcome: status === 'ok' ? 'success' : controller.signal.aborted ? 'cancelled' : 'definitive',
          }),
        )
        .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
    }
    this.release(controller);
    messages.push(createMessage('assistant', content, { direct: 'image' }));
    if (superseded()) {
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      return;
    }
    emit({ type: 'delta', text: content });
    const updated = await this.saveTurn(emit, conversation, messages, device, 'images');
    // Rien pour la mémoire ni pour l'apprentissage : un tour direct ne nourrit aucun modèle.
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
  }

  /** La phrase est-elle la suite de ce qui vient d'être fait dans cette discussion ? (`suites.ts`) */
  private followUp(settings: Settings, text: string, conversation: Conversation): FollowUp | null {
    if (!activeOrchestra(settings)) return null;
    // La pièce 3D à l'écran a ses propres suites (« plus haut », « non, 80 de large »).
    if (this.deps.atelier && pourAtelier(text, conversation.messages)) return null;
    // Carte 15g — « non, plutôt jaune » dans un logiciel branché : collé à la demande d'avant, l'ordre devenait une
    // question, ou recréait l'objet. L'équipe Logiciels reçoit la phrase telle quelle, avec la discussion sous les yeux.
    const offre = offreAcceptee(text, conversation.messages, this.software());
    if (offre) return { request: offre, team: 'logiciels', by: 'logiciel' };
    if (suiteDuLogiciel(text, conversation.messages, this.software())) return null;
    return readFollowUp(text, {
      history: conversation.messages.filter((message) => !message.news),
      lastTeam: this.memory.lastTeam.get(conversation.id) ?? null,
      available: new Set(availableTeams(this.deps.tools.teamSchemas().map((tool) => tool.name))),
    });
  }

  /** « Non mais laisse tomber », juste après une action : une phrase courte, sans modèle ni outil. */
  private letGo(settings: Settings, text: string, conversation: Conversation, other: boolean): PenseBeteTurn | null {
    if (other || !activeOrchestra(settings)) return null;
    // Une pièce 3D en cours a ses propres mots pour s'arrêter.
    if (this.deps.atelier && pourAtelier(text, conversation.messages)) return null;
    const reply = letGoReply(text, conversation.messages);
    return reply ? { reply, team: 'conversation' } : null;
  }

  /**
   * Bases du quotidien : la phrase est-elle une demande claire de liste, de rappel, de minuteur, de
   * réveil ou de note (ou la réponse à une question que Jarvis vient de poser) ? Règles seules, aucun
   * modèle. L'action est faite ici : une action « douce » qui ne trouve rien (« j'ai acheté le pain »
   * sans tâche de ce nom) rend la phrase à son chemin habituel. `null` : pas pour les bases du quotidien.
   */
  private async pensebeteRequest(
    conversationId: string,
    input: SendChatInput,
    askedElsewhere: boolean,
    ready?: PenseBeteAction,
    more?: { first?: PenseBeteAction; settings: Settings; history: readonly ChatMessage[]; signal: AbortSignal },
  ): Promise<PenseBeteTurn | null> {
    const port = this.deps.pensebete;
    if (!port) return null;
    const pending = this.memory.dailyQuestions.get(conversationId);
    if (pending && !askedElsewhere) this.memory.settle(conversationId, 'dailyQuestions');
    const text = input.text;
    if (!text.trim() || text.trimStart().startsWith('/')) return null;
    const spoken = input.source === 'voice' || input.place?.kind === 'enceinte';
    try {
      const known = await port.context();
      // Parler à Jarvis pendant une sonnerie suffit à l'arrêter de se répéter.
      if (known.ringing) void port.hush?.().catch(() => undefined);
      const now = port.now?.() ?? Date.now();
      const context = { now: new Date(now), lists: known.lists, notes: known.notes, ringing: known.ringing };
      // `ready` : l'action d'une suite (« non, 20 minutes »), déjà lue.
      const answered = pending && !ready ? resolvePending(pending, text, context) : null;
      if (answered) this.memory.settle(conversationId, 'dailyQuestions');
      const read: PenseBeteDecision = ready ? { kind: 'act', action: ready } : (answered ?? readPenseBete(text, context));
      const decision = more ? await this.nameWhatToAdd(read, text, more) : read;
      if (decision.kind === 'none') return null;
      if (decision.kind === 'say') return { reply: decision.text };
      if (decision.kind === 'ask') return { reply: decision.question, pending: decision.pending };
      const started = Date.now();
      // « Pas des pâtes, du riz » : l'une part, l'autre arrive, et les deux sont dits.
      const removed = more?.first ? await port.act(more.first) : null;
      const before: PenseBeteDone | undefined =
        removed && more?.first
          ? { ...toolCallForAction(more.first), summary: summaryForAction(more.first), ok: removed.ok, content: removed.text, durationMs: Date.now() - started }
          : undefined;
      const addedAt = Date.now();
      const result = await port.act(decision.action);
      const content = result.text;
      if (removed) {
        result.text = `${removed.text} ${result.text}`;
        if (result.spoken) result.spoken = `${removed.spoken ?? removed.text} ${result.spoken}`;
      }
      if (decision.soft && (result.nothing || !result.ok)) return null;
      const call = toolCallForAction(decision.action);
      const done = {
        name: call.name,
        arguments: call.arguments,
        summary: summaryForAction(decision.action),
        ok: result.ok,
        content,
        durationMs: Date.now() - addedAt,
      };
      return {
        ...(before ? { before } : {}),
        reply: spoken ? (result.spoken ?? result.text) : result.text,
        done,
        ...(result.confirm ? { pending: { kind: 'confirm' as const, action: result.confirm, askedAt: now } } : {}),
      };
    } catch (error) {
      console.error('[jarvis] bases du quotidien :', error);
      return { reply: `Je n'ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  /** « Ajoute-la à ma liste » (tâche 04b) : le modèle nomme la chose, chaque mot est vérifié dans la discussion. */
  private async nameWhatToAdd(decision: PenseBeteDecision, text: string, more: { settings: Settings; history: readonly ChatMessage[]; signal: AbortSignal }): Promise<PenseBeteDecision> {
    const orchestra = activeOrchestra(more.settings);
    if (!orchestra || decision.kind !== 'ask' || decision.pending.kind !== 'task-text' || !addsWhatWasSaid(text)) return decision;
    const talk = lastTalk(more.history);
    if (!talk) return decision;
    const named = namedThing(await this.askShortly(more.settings, orchestra, WHAT_IS_IT_PROMPT, `${talk}\n\nL’ordre : « ${text.trim()} »`, 40, more.signal), talk);
    const list = decision.pending.list;
    return named ? { kind: 'act', action: { type: 'task-add', texts: [named], ...(list ? { list } : {}) } } : decision;
  }

  private async learn(text: string, conversationId: string, device: ChatDevice | null | undefined): Promise<boolean> {
    try {
      return (await this.deps.selfMemory?.learn(text, conversationId, device ?? undefined)) ?? false;
    } catch (error) {
      console.error('[jarvis] ce que l’utilisateur dit de lui :', error);
      return false;
    }
  }

  /** « Qu'est-ce que tu as retenu aujourd'hui ? », « oublie ça » : lu par règles, jamais à la place d'une réponse attendue. */
  private async memoryRequest(conversationId: string, input: SendChatInput, asked: boolean): Promise<PenseBeteTurn | null> {
    if (!this.deps.selfMemory || asked || this.memory.dailyQuestions.has(conversationId)) return null;
    const aloud = input.source === 'voice' || input.place?.kind === 'enceinte';
    try {
      const reply = await this.deps.selfMemory.answer(input.text, conversationId, aloud);
      const forgets = readMemoryOrder(input.text)?.kind.startsWith('forget') === true;
      return reply ? { reply, team: 'memoire', ...(forgets ? { forgotten: true as const } : {}) } : null;
    } catch (error) {
      console.error('[jarvis] ce que Jarvis a retenu :', error);
      return { reply: `Je n’ai pas pu le faire : ${error instanceof Error ? error.message : String(error)}.`, team: 'memoire' };
    }
  }

  /** Arrêt du PC annoncé, puis « annule » : l'outil est appelé ici, un modèle prendrait trop de temps. */
  private async cancelPower(text: string, input: SendChatInput): Promise<PenseBeteTurn> {
    const summary = 'Annuler l’arrêt du PC.';
    const started = Date.now();
    const outcome = await this.deps.tools.execute(
      { id: randomId(), name: CANCEL_POWER_TOOL, arguments: {} },
      { requestConfirmation: async () => false, turn: { request: text, place: input.place?.kind ?? 'fenetre', lastReply: '', read: [] } },
    );
    return {
      reply: outcome.content,
      team: 'pc',
      done: { name: CANCEL_POWER_TOOL, arguments: {}, summary, ok: outcome.status === 'ok', content: outcome.content, durationMs: Date.now() - started },
    };
  }

  /**
   * La phrase est enregistrée tout de suite : rien n'est perdu si le tour est coupé, et les autres
   * appareils la voient arriver. Le tour y ajoutera ses messages, sans toucher au reste.
   */
  private said(emit: (event: ChatEvent) => void, conversation: Conversation, message: ChatMessage, device: ChatDevice | undefined): void {
    void this.deps.store
      .update(conversation.id, (current) => {
        const base = current ?? withoutPast(conversation);
        return withMessages(base, mergeTurn(base.messages, [{ ...message, pending: true }]));
      })
      .then(() => (this.deps.discussion?.on() ? this.deps.discussion.note(conversation.id, 'message', device) : undefined))
      .catch((error: unknown) => console.error('[jarvis] phrase non enregistrée tout de suite :', error));
    emit({ type: 'started', conversationId: conversation.id, message });
  }

  /**
   * Un tour des yeux : la photo est regardée par le modèle de vision local, puis le modèle qui parle
   * écrit la réponse. Aucune équipe, aucun outil : une photo n'est jamais une raison d'agir.
   */
  private async yeuxTurn(
    emit: (event: ChatEvent) => void,
    settings: Settings,
    conversation: Conversation,
    input: SendChatInput,
    vu: PhotoDiscussion | DemandeWebcam | { photo: PhotoDiscussion; video: VideoYeux },
    controller: AbortController,
    superseded: () => boolean,
    device: ChatDevice | undefined,
    step?: StepOfTurn,
  ): Promise<void> {
    const video = 'video' in vu ? vu.video : null;
    let photo = 'photoId' in vu ? vu : 'photo' in vu ? vu.photo : null;
    const messages = [...conversation.messages, createMessage('user', input.text, {
      ...(photo ? { yeux: photo } : {}),
      ...(device ? { from: device } : {}),
      ...(step ? { step: { plan: step.plan, index: step.index, ...(step.answer ? { answer: true as const } : {}) } } : {}),
    })];
    this.said(emit, conversation, messages.at(-1)!, device);
    emit({ type: 'route', team: 'yeux', label: 'Les yeux', model: MODELE_VISION_PROVISOIRE, how: 'direct' });
    if ('dit' in vu) {
      this.release(controller);
      messages.push(createMessage('assistant', vu.dit));
      if (superseded()) {
        await this.keepTurn(conversation, messages, true).catch(() => undefined);
        return;
      }
      emit({ type: 'delta', text: vu.dit, whole: true });
      const answered = await this.saveTurn(emit, conversation, messages, device);
      emit({ type: 'done', conversationId: answered.id, messages: answered.messages });
      return;
    }
    const webcam = 'webcam' in vu ? vu : null;
    const callId = randomId();
    emit({ type: 'tool_start', callId, toolName: 'regarder', summary: webcam ? `Je prends une photo avec la webcam « ${webcam.webcam.piece} »…` : video ? 'Je regarde la vidéo…' : 'Je regarde la photo…' });
    let reply = 'Je n’ai plus cette photo. Renvoie-la.';
    let secret = false;
    let ok = false;
    try {
      if (this.deps.game?.holds(null)) throw new Error('un jeu tourne, je lui laisse la carte graphique. Redemande-le-moi après ta partie');
      if (webcam) {
        const prise = (await this.deps.yeux?.prendre(webcam.webcam, controller.signal)) ?? { raison: 'Les yeux sont coupés.' };
        if ('raison' in prise) throw new Error(prise.raison);
        photo = prise;
        messages[messages.length - 1] = { ...messages.at(-1)!, yeux: photo };
      }
      const parler = this.localVoice(settings);
      const regard = {
        question: webcam ? webcam.question : input.text,
        oral: input.source === 'voice' || withoutScreen(input.place),
        ...(parler ? { parler } : {}),
        avancement: (message: string) => emit({ type: 'tool_progress', callId, message }),
        signal: controller.signal,
      };
      const seen = video
        ? await this.deps.yeux?.regarderVideo({ ...regard, video })
        : await this.deps.yeux?.regarder(photo!.photoId, { ...regard, ...(webcam ? { sansRecherche: true } : {}) });
      if (seen) {
        reply = seen.texte;
        secret = seen.prive;
        ok = true;
        if ((input.attachments?.length ?? 0) > 1) reply += '\n\nJe n’ai regardé que la première photo : envoie les autres une par une.';
      }
    } catch (error) {
      const raison = (error instanceof Error ? error.message : String(error)).replace(/[.\s]+$/u, '');
      reply = photo ? `Je n’ai pas pu regarder la ${video ? 'vidéo' : 'photo'} : ${raison}.` : `Je n’ai pas pu prendre la photo. ${raison}.`;
    }
    const stopped = controller.signal.aborted;
    emit({ type: 'tool_result', callId, toolName: 'regarder', status: ok || stopped ? 'ok' : 'error', content: stopped ? 'Arrêté.' : ok ? (video ? 'Vidéo regardée.' : 'Photo regardée.') : reply });
    this.release(controller);
    if (!stopped) messages.push(createMessage('assistant', reply, secret ? { private: true } : {}));
    if (superseded()) {
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      return;
    }
    // Un secret lu sur la photo se lit sur le PC seulement, comme toute réponse privée.
    if (!stopped) emit({ type: 'delta', text: secret && input.place && input.place.kind !== 'fenetre' ? PRIVATE_ANSWER_ELSEWHERE : reply, whole: true });
    const updated = await this.saveTurn(emit, conversation, messages, device);
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
  }

  /** La dernière question de VX pendant un plan, par discussion : son étape, et elle seule, attend la réponse. */
  private readonly vxAsked = new Map<string, { plan: string; index: number }>();

  /** `id` : la discussion du tour, quand elle est connue (une enceinte n'en envoie pas). */
  private vxOrder(input: SendChatInput, id: string | null = input.conversationId ?? null): VxOrder | null {
    if (!this.deps.vx?.active() || input.attachments?.length || input.video) return null;
    const at = id === null ? undefined : this.memory.vxTalk.get(id)?.at;
    const after = at !== undefined && Date.now() - at < VX_TALK_MS;
    const order = readVx(input.text, after);
    // Carte 04n — « et mets un minuteur de dix minutes » juste après avoir parlé de VX : un ordre que Jarvis connaît
    // n'est pas aspiré par le montage. Le son, lui, est celui de la vidéo (comme dans `readPlan`).
    if (order?.kind === 'demande' && order.suite) {
      const piece = order.texte;
      const direct = directOrder(piece);
      if ((direct !== null && direct.tool !== 'pc_volume') || looksLikePenseBeteIntent(piece) || musicLibraryRequest(piece) !== null) return null;
    }
    return order;
  }

  /**
   * VX : son état, ou une demande passée à sa discussion. Aucun modèle, et Qwen 4 n'est jamais tenu ici :
   * VX en a besoin pour répondre. Le nom du projet et l'état du montage ne vont ni au journal, ni à la
   * mémoire, ni à un service en ligne : le tour est privé.
   */
  private async vxTurn(
    sender: WebContents,
    emit: (event: ChatEvent) => void,
    conversation: Conversation,
    input: SendChatInput,
    order: VxOrder,
    controller: AbortController,
    superseded: () => boolean,
    device: ChatDevice | undefined,
    step?: StepOfTurn,
  ): Promise<void> {
    const onPc = !device || device.kind === 'fenetre';
    const said = createMessage('user', input.text, {
      private: true,
      ...(device ? { from: device } : {}),
      ...(step ? { step: { plan: step.plan, index: step.index, ...(step.answer ? { answer: true as const } : {}) } } : {}),
    });
    const messages = [...conversation.messages, said];
    this.said(emit, conversation, said, device);
    emit({ type: 'route', team: 'vx', label: 'VX', model: 'règle, sans modèle', how: 'direct' });
    const vx = this.deps.vx!;
    let reply: string;
    if (order.kind !== 'demande') {
      reply = await vx.question(order.kind, onPc);
      if (order.kind === 'etat' && order.reste) reply += ' Le temps qu’il reste, VX ne le mesure pas.';
    } else if (!onPc) {
      reply = 'Je ne change un montage que depuis le PC. D’ici, tu peux me demander où il en est.';
    } else {
      const callId = randomId();
      const started = Date.now();
      emit({ type: 'tool_start', callId, toolName: 'vx_demande', summary: 'Je transmets ta demande à VX…' });
      const answer = await vx.demander(order.texte, {
        signal: controller.signal,
        remplace: superseded,
        avancement: (message) => emit({ type: 'tool_progress', callId, message }),
      });
      reply = answer.texte;
      const asks = answer.etat === 'question';
      // Dans un plan, « VX répond : … » à un ordre n'est pas un ordre fait : la suite ne part pas.
      const ok = answer.etat === 'fait' || asks || (answer.etat === 'reponse' && (!step || order.question === true));
      if (asks && step) this.vxAsked.set(conversation.id, { plan: step.plan, index: step.index });
      const status = ok ? ('ok' as const) : ('error' as const);
      emit({ type: 'tool_result', callId, toolName: 'vx_demande', status, content: ok ? (asks ? 'VX pose une question.' : 'VX a répondu.') : reply, ...(asks ? { asks: true as const } : {}) });
      void this.deps.auditLog
        .append(
          buildAuditEntry({
            callId,
            name: 'vx_demande',
            status,
            content: '',
            private: true,
            arguments: {},
            decision: 'auto',
            durationMs: Date.now() - started,
            outcome: ok ? 'success' : 'recoverable',
          }),
        )
        .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
      if (!step && !controller.signal.aborted) this.workDone(sender, conversation.id, device, { model: 'VX', askedAt: said.createdAt, failed: answer.etat === 'question' || answer.etat === 'rate' });
    }
    this.release(controller);
    if (superseded()) {
      if (order.kind === 'demande') messages.push(createMessage('assistant', reply, { private: true }));
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      return;
    }
    // Ailleurs que sur le PC, la réponse n'a ni nom de projet ni détail : elle se montre.
    messages.push(createMessage('assistant', reply, onPc ? { private: true } : {}));
    emit({ type: 'delta', text: reply, whole: true });
    const updated = await this.saveTurn(emit, conversation, messages, device);
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
  }

  /** Le modèle local qui parle, hors d'une équipe. `null` : la discussion est confiée à un service en ligne, une photo n'y part pas. */
  private localVoice(settings: Settings): Parler | null {
    const orchestra = activeOrchestra(settings);
    if (!orchestra && settings.provider !== 'ollama') return null;
    const { provider } = this.deps.registry.createOrFallback(
      orchestra ? this.onServer(settings, null, orchestraProviderConfig(settings, orchestra.brain, 'carte', true, this.ramBytes())) : chatProviderConfig(settings),
    );
    return (system, text, { temperature, maxTokens }, signal) =>
      this.askModel(provider, system, text, { temperature, maxTokens }, signal);
  }

  /**
   * Un tour des bases du quotidien : pastille de route, bulle d'outil, journal d'audit, réponse. La
   * discussion garde l'appel et son résultat comme si le modèle avait appelé l'outil (même raison que
   * les règles express à outil : sans trace, le modèle imite ensuite la réponse sans rien appeler).
   */
  private async pensebeteTurn(
    emit: (event: ChatEvent) => void,
    conversation: Conversation,
    messages: ChatMessage[],
    turn: PenseBeteTurn,
    controller: AbortController,
    superseded: () => boolean,
    device: ChatDevice | undefined,
  ): Promise<void> {
    const team = turn.team ?? 'quotidien';
    emit({ type: 'route', team, label: turn.label ?? TEAM_SPECS[team].label, model: 'règle, sans modèle', how: 'direct' });
    if (turn.pending) this.memory.askDaily(conversation.id, turn.pending.kind === 'timer-stop' ? { ...turn.pending, after: messages.findLast((message) => message.role === 'user')?.id } : turn.pending, device);
    for (const done of [turn.before, turn.done]) {
      if (!done) continue;
      const callId = randomId();
      const status = done.ok ? ('ok' as const) : ('error' as const);
      emit({ type: 'tool_start', callId, toolName: done.name, summary: done.summary });
      emit({ type: 'tool_result', callId, toolName: done.name, status, content: done.content });
      void this.deps.auditLog
        .append(
          buildAuditEntry({
            callId,
            name: done.name,
            status,
            content: done.content,
            arguments: done.arguments,
            decision: 'auto',
            durationMs: done.durationMs,
            outcome: done.ok ? 'success' : 'recoverable',
          }),
        )
        .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
      messages.push(createMessage('assistant', '', { toolCalls: [{ id: callId, name: done.name, arguments: done.arguments }] }));
      messages.push(createMessage('tool', done.content, { toolCallId: callId, toolName: done.name, toolStatus: status }));
    }
    this.release(controller);
    messages.push(createMessage('assistant', turn.reply));
    if (turn.forgotten) for (let at = conversation.messages.length; at < messages.length; at += 1) messages[at] = { ...messages[at]!, forgotten: true };
    if (superseded()) {
      await this.keepTurn(conversation, messages, true).catch(() => undefined);
      return;
    }
    if (turn.reading !== undefined) this.memory.toldAloud(conversation.id, device, turn.reading);
    emit({ type: 'delta', text: turn.reply, whole: true });
    const updated = await this.saveTurn(emit, conversation, messages, device, team);
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
  }

  /**
   * 5.0.62 — règles sûres d'abord (un ordre, une question en « tu », « et demain ? » = oui ;
   * une mention de Jarvis = non), puis une question d'un mot au modèle (le cerveau de l'orchestre
   * s'il est actif, sinon le modèle du chat). Tout échec ou doute = oui.
   */
  private async addressedToJarvis(settings: Settings, input: SendChatInput): Promise<boolean> {
    const wake = { word: settings.voice.wakeWord, variants: settings.voice.wakeWordVariants };
    const rule = followUpAddressee(input.text, wake);
    if (rule !== 'unsure') return rule === 'yes';
    // Jarvis attend la réponse à sa question (« Documents », « le deuxième », « 850 ») : une réponse
    // courte est pour lui, sans demander au modèle, qui jugerait mal une réponse d'un mot. Une phrase
    // plus longue ou une question (« tu as vu mes clés ? ») reste vérifiée comme d'habitude.
    const asked = input.conversationId ? this.memory.questions.get(input.conversationId) : undefined;
    const short = input.text.trim().split(/\s+/).length <= 5 && !/\?\s*$/.test(input.text);
    if (asked && short && resolveClarification(asked, input.text).action !== 'ignore') return true;
    if (asksForMore(input.text) || this.vxOrder(input, ROOM_TALK.test(input.text) ? null : undefined) || (this.deps.initiative?.on() && readInitiative(input.text))) return true;
    // « Un peu moins », « plutôt du jazz » : la suite de ce que Jarvis vient de faire.
    const current = input.conversationId ? await this.deps.store.get(input.conversationId).catch(() => null) : null;
    if (current && this.followUp(settings, input.text, current)) return true;
    // Enceinte en mode rapide : pas d'appel de modèle. Règles muettes = on répond.
    if (input.rulesOnlyAddressee || this.gameHolds(settings, null)) return true;
    const history = (current?.messages ?? []).filter((message) => !message.news && !message.private);
    const orchestra = activeOrchestra(settings);
    const { provider } = this.deps.registry.createOrFallback(
      orchestra ? this.onServer(settings, null, orchestraProviderConfig(settings, orchestra.brain, 'carte', true, this.ramBytes())) : chatProviderConfig(settings),
    );
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), ADDRESSEE_DEADLINE_MS);
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system: ADDRESSEE_SYSTEM_PROMPT,
        messages: [createMessage('user', addresseeUserPrompt(input.text, history))],
        temperature: 0,
        maxTokens: 4,
        signal: deadline.signal,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') return true;
      }
    } catch {
      return true;
    } finally {
      clearTimeout(timer);
    }
    const verdict = parseAddresseeReply(reply);
    if (settings.debugLogging) debugLog(true, 'voix', `destinataire (modèle) : ${verdict === 'yes' ? 'Jarvis' : 'autre'}`);
    return verdict === 'yes';
  }

  /** Photos jointes du message : enregistrées par le module images, 3 au plus ; refus clair sinon. */
  private async saveAttachments(input: SendChatInput): Promise<ChatAttachment[]> {
    const list = input.attachments ?? [];
    if (!list.length) return [];
    if (!this.deps.saveAttachment) {
      throw new Error('Les photos jointes demandent le module images (Réglages → Services → Images).');
    }
    if (list.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      throw new Error(`Au plus ${MAX_ATTACHMENTS_PER_MESSAGE} photos par message.`);
    }
    const saved: ChatAttachment[] = [];
    for (const item of list) {
      const data = Buffer.from(item.dataBase64, 'base64');
      saved.push(await this.deps.saveAttachment({ name: item.name, mime: item.mime, data }));
    }
    return saved;
  }

  /** Le calcul en attente d'une valeur, par appareil et par discussion ; toute autre phrase l'oublie. */
  private readonly calcs = new Map<string, { waiting: CalculEnAttente; until: number }>();

  private exactCalc(key: string, kept: { waiting: CalculEnAttente; until: number } | undefined, said: string, aloud: boolean): string | null {
    const calc = exactCalc(said, kept && kept.until > Date.now() ? kept.waiting : null);
    if (!calc) return null;
    if (calc.waiting) this.calcs.set(key, { waiting: calc.waiting, until: Date.now() + CALC_WAIT_MS });
    return aloud ? calc.spoken : calc.text;
  }

  /**
   * 5.0.60 — chef d'orchestre. Calcul exact sans modèle, horloge, cours de bourse,
   * puis règles express, puis le cerveau. `null` : le cerveau n'a pas pu choisir
   * (Ollama arrêté, réponse illisible) ; le tour suit le chemin d'avant.
   */
  private async routeTurn(
    settings: Settings,
    orchestra: OrchestraConfig,
    text: string,
    messages: ChatMessage[],
    signal: AbortSignal,
    previousTeam: string | null,
    /** Équipe déjà décidée par la session (pièce pour les outils 3D) ; ignorée si elle n'est pas proposée. */
    forced?: OrchestraTeam,
    /** D'où vient la phrase. */
    saidFrom: NonNullable<ToolTurn['place']> = 'fenetre',
    /** Ce qui vient d'être fait, si la phrase peut en être la suite. */
    past: PastAction | null = null,
    /** L'action d'avant, refaite avec ce que la phrase change (`FollowUp.order`). */
    ready?: DirectOrder,
    /** VX se sert de Qwen 4 pendant que la phrase attend d'être triée. */
    onWait?: (turn: string, elapsedMs: number) => void,
    /** La réponse sera lue à voix haute. */
    aloud = false,
    /** L'appareil et la discussion, pour la phrase d'après une recherche. */
    savoirKey = '',
    /** Carte 04m — la phrase contient peut-être une reprise (« non, plutôt… ») : aucun ordre sans modèle. */
    repaired = false,
    /** Carte 04n — ce qui est en cours : dit au tri. */
    running: EnCours = {},
  ): Promise<TurnRoute | null> {
    // Un long texte confié à la tête (`longTextForHead`) : le calcul, l'heure, la bourse et les ordres n'y cherchent rien.
    const pasted = forced === TETE_TEAM && isLongText(text);
    const fixed = (reply: string): TurnRoute => ({ team: 'conversation', label: TEAM_SPECS.conversation.label, model: 'sans modèle', how: 'express', reply });
    if (!pasted && !forced && !lastUserHasImageAttachment(messages) && dropsGivenText(text, messages.slice(0, -1))) return fixed(DROPPED_TEXT_REPLY);
    // « Merci » après un long texte : le petit modèle répondait n'importe quoi.
    if (!pasted && !forced && isThanks(text) && givenTextIds(messages).length > 0) return fixed('Avec plaisir.');
    /** Carte 04m — la même porte que dans le tour : texte collé ou reprise possible, aucune réponse sans modèle. */
    const noRules = pasted || repaired;
    const calc = noRules ? null : solveArithmetic(text);
    if (calc) {
      return { team: 'calcul', label: 'Calcul', model: 'sans modèle', how: 'calcul', reply: `${calc.reply}.` };
    }
    const clock = noRules ? null : clockReply(text, new Date());
    if (clock) return { team: 'horloge', label: 'Horloge', model: 'sans modèle', how: 'express', reply: clock };
    const stock = noRules ? null : detectStockRequest(text);
    if (stock) {
      const reply = await this.stockQuoteReply(stock.names, stock.prefer, signal);
      return { team: 'bourse', label: 'Bourse', model: 'express', how: 'express', reply };
    }
    // Avec les outils réservés aux équipes : le chat sans chef d'orchestre ne passe pas ici.
    const toolNames = this.deps.tools.teamSchemas().map((tool) => tool.name);
    // 5.0.79 : une demande simple d'affichage sur une enceinte est lue par règles et l'outil est
    // appelé ici, sans modèle (il répondait parfois « affiché » sans appeler l'outil).
    const screen = !noRules && toolNames.includes(SPEAKER_SCREEN_TOOL) ? parseSpeakerScreenRequest(text) : null;
    if (screen) {
      const reply = await this.speakerScreenReply(screen, signal);
      if (reply) return { team: 'pc', label: TEAM_SPECS.pc.label, model: 'sans modèle', how: 'express', reply };
    }
    const teteReady = await this.teteReady(settings, orchestra);
    const possible = availableTeams(toolNames).filter((id) => id !== TETE_TEAM || teteReady);
    const available = new Set(possible);
    // Pendant un jeu, aucune équipe ne passe la demande à la tête en cours de route.
    const teams = possible.filter((id) => id !== TETE_TEAM || !this.gameHolds(settings, id));
    const withPhoto = lastUserHasImageAttachment(messages);
    // « Allume le salon », « lance l'aspirateur », « chauffe le plateau » : ce que Jarvis ne peut pas faire
    // est dit franchement, sans modèle (lot 4).
    const cannot = withPhoto || forced || repaired ? null : applianceReply(text, teams);
    if (cannot) return { team: cannot.team, label: TEAM_SPECS[cannot.team].label, model: 'sans modèle', how: 'express', reply: cannot.reply };
    // « Ouvre la calculatrice », « like cette chanson » : tout est dit, l'outil est appelé sans modèle.
    const redo = ready && available.has(ready.team) && teamViewToolNames(toolNames).includes(ready.tool) ? ready : null;
    // Carte 04m — une reprise possible : pas d'ordre sans modèle, l'équipe lit la phrase entière.
    const order = withPhoto || noRules ? null : redo ?? orderForTurn(text, { history: messages, teams, toolNames, place: saidFrom, forced, projectFolder: settings.developer.repoPath });
    if (order) {
      if (order.explain && this.gameHolds(settings, order.team)) return this.heldRoute();
      const { provider, model, heavy } = this.teamProvider(settings, orchestra, order.team);
      if (settings.debugLogging) debugLog(true, 'orchestre', `ordre direct → ${order.team} · ${order.tool}`);
      return {
        team: order.team,
        label: TEAM_SPECS[order.team].label,
        // `explain` : l'outil est appelé par les règles, le modèle répond avec le résultat.
        model: order.explain ? model : 'sans modèle',
        how: 'ordre',
        provider,
        teams,
        order,
        ...(order.explain && heavy ? { heavy } : {}),
      };
    }
    let team: OrchestraTeam | null =
      forced && available.has(forced)
        ? forced
        : expressTeam({
            text: isLongText(text) ? requestOfLongText(text) : text,
            history: messages,
            available,
            hasImageAttachment: withPhoto,
            speakerScreen: toolNames.includes(SPEAKER_SCREEN_TOOL),
            speakerVoice: toolNames.includes(SPEAKER_VOLUME_TOOL),
            contacts: toolNames.includes(CONTACT_TOOL),
            logiciels: prisesBranchees(toolNames),
            fromSpeaker: saidFrom === 'enceinte',
          });
    // Un long texte encore sous les yeux de la tête ; le petit modèle ne l'a jamais eu.
    const longText = !forced && !withPhoto && available.has(TETE_TEAM) && !isLongText(text) ? longTextFrom(messages, this.headRoom(settings, orchestra)) : null;
    const textInView = longText && (await this.headHoldsLongText(settings, orchestra)) ? textsInView(messages, longText.id) : null;
    // Un long texte qu'elle n'a plus, et la phrase parle de lui : le dire, jamais répondre sans lui.
    const lost = forced || withPhoto || isLongText(text) ? null : lostText(messages, textInView ? longText!.id : null);
    if (lost === 'désigné' && (!team || team === 'conversation' || team === 'memoire' || team === TETE_TEAM)) return fixed(LOST_TEXT_REPLY);
    if (lost === 'vague' && (!team || team === 'conversation' || team === 'memoire' || team === TETE_TEAM)) {
      // Trop long pour elle, ou PC sans grand contexte : le relire ne servirait à rien.
      const again = available.has(TETE_TEAM) && (await this.headHoldsLongText(settings, orchestra)) && longTextFrom([...messages.slice(0, -1), { ...messages.at(-1)!, content: 'relis le texte' }], this.headRoom(settings, orchestra)) !== null;
      return fixed(again ? LOST_TEXT_ASK : LOST_TEXT_REPLY);
    }
    const chats = !forced && !withPhoto && isPlainChat(text) && available.has('conversation') && (!team || team === 'conversation');
    if (chats && givenTextIds(messages).length > 0) team = 'conversation';
    // « Qu'as-tu retenu sur moi ? » : la Mémoire, même si ces mots se trouvent aussi dans le long texte.
    const kept = textInView !== null && team === 'memoire' && !memoryChoiceIsForText(text, textInView);
    // Une règle qui sait à qui va la phrase (imprimante, PC, listes…) passe avant ; une pièce jointe se lit, elle ne se cherche pas.
    // Un long texte sous les yeux de la tête, et la question parle de lui : c'est lui qui répond, pas Internet.
    const knows = !forced && !noRules && !(textInView && refersToText(text, textInView)) && (!team || team === 'web' || team === 'conversation' || team === TETE_TEAM) && !messages.at(-1)?.attachments?.length;
    if (knows && this.deps.savoir && settings.savoir?.enabled === true && available.has(TETE_TEAM) && estQuestionSavoir(text, { nomsDeLaFiche: (await this.deps.savoirNotes?.names()) ?? [] })) {
      const about = (await this.deps.savoirNotes?.before(savoirKey, text)) ?? null;
      if (about && 'reply' in about) return { team: 'web', label: about.label, model: 'sans modèle', how: 'express', reply: about.reply };
      if (this.gameHolds(settings, TETE_TEAM)) return this.heldRoute();
      const reply = await this.verifiedSearch(settings, orchestra, this.deps.savoir, text, about, savoirKey, aloud, signal, onWait).catch((error: unknown) => {
        if (signal.aborted) return null;
        throw error;
      });
      // Une partie commencée pendant la recherche.
      if (reply === GAME_HOLD_REPLY) return this.heldRoute();
      return reply === null ? null : { team: 'web', label: 'Recherche vérifiée', model: this.teamProvider(settings, orchestra, TETE_TEAM).model, how: 'express', reply };
    }
    // Carte 04l — « tu te souviens du truc de… ? », « de quoi on a parlé hier ? » : dans toutes les discussions rangées.
    // « Hier » faisait partir la question sur Internet : ce qu'on s'est dit n'y est pas.
    const asksUs = !forced && !kept && !withPhoto && !noRules && available.has('conversation') ? recallAsked(text, new Date(), messages.length > 1) : null;
    // « J'avais rangé où les clés ? » : l'armoire d'abord, et la phrase ne change de chemin que si elle a de quoi répondre.
    const personal = !forced && !kept && !withPhoto && !noRules && !textInView && !asksUs ? personalAsked(text, new Date()) : null;
    const wanted = asksUs
      ? !team || team === 'memoire' || (team === 'web' && asksUs.kind === 'ours') ? asksUs : null
      : personal?.first && (!team || team === 'memoire' || team === 'web') ? personal.asked : null;
    // Un souvenir est cité par le code, jamais raconté par un modèle ; ce qui vient d'être dit ici compte aussi.
    const here = (): RecalledQuote[] => {
      const told = toldHere(messages.slice(0, -1));
      // « Bon, je prends la première » : le choix ne dit pas de quoi il parle ; il est cité avec la phrase d'avant.
      return told.map((one, i) => ({ text: told[i + 1] && PICKS.test(foldRequest(told[i + 1]!.content)) ? `${one.content} » puis « ${told[i + 1]!.content}` : one.content, at: one.createdAt }));
    };
    const recall = async (asked: RecallAsked): Promise<RecalledQuote[] | null> => (await this.deps.knowledge.recallTalk?.(text, asked, settings, here()).catch(() => null)) ?? null;
    // « Propose-moi un prénom pour mon hamster » : la réponse de Jarvis est au-dessus, le modèle l'a sous les yeux.
    const answeredHere = (asked: RecallAsked): boolean => asked.subjects.length > 0 && answeredAbove(messages.slice(0, -1), asked.subjects);
    /** Rien dans les discussions, pour une chose personnelle : une fiche citée, sinon la phrase fixe. `null` : une ligne importée en parle. */
    const notRecalled = async (asked: RecallAsked): Promise<TurnRoute | null> => {
      const known = (await this.deps.knowledge.memoryFacts?.(asked).catch(() => null)) ?? { facts: [], imported: false };
      return known.facts.length ? fixed(citeFacts(known.facts)) : known.imported ? null : fixed(NOT_RECALLED_REPLY);
    };
    // L'agenda vient d'être lu, la réponse est au-dessus : une vieille phrase ne passe pas devant.
    const justHere = wanted?.kind === 'deja' && answeredHere(wanted);
    const quotes = wanted && !justHere && !(wanted.latest && asksWhatJarvisSaid(text)) ? await recall(wanted) : null;
    if (wanted && quotes) {
      const wider = withoutMoment(wanted, text);
      const found = quotes.length || !wider ? quotes : ((await recall(wider)) ?? []);
      if (found.length) return fixed(citeRecalled(found, wanted.subjects, new Date()));
      if (!wanted.subjects.length) return fixed(nothingRecalled(wanted));
      // « Tu te souviens de Waterloo ? », « c'était quoi déjà… ? » : pas forcément une chose dite ici.
      const ours = wanted.kind === 'perso' || (wanted.kind !== 'ours' ? asksAboutMe(text) : !(messages.length > 1 && asksWhatJarvisSaid(text)));
      if (ours && !answeredHere(wanted)) {
        const reply = await notRecalled(wanted);
        if (reply) return reply;
        if (available.has('memoire')) team = 'memoire';
      }
    }
    // « Camille passe quel jour déjà ? » : dit plus haut dans cette discussion, pas à chercher en mémoire.
    const earlier = !forced && !kept && (!team || team === 'memoire') && available.has('conversation') ? earlierTalkNote(text, messages.slice(0, -1)) : null;
    // « On en était où ? » en pleine discussion : la réponse est au-dessus, jamais sur Internet.
    if (!team && !asksUs && !forced && !kept && !noRules && !withPhoto && messages.length > 1 && available.has('conversation') && recallAsked(text, new Date())?.latest) team = 'conversation';
    // « Et le plus profond du monde ? », « je pars sur celle-là » : la discussion continue (tâches 04a et 04d).
    const talk =
      !forced && !earlier && !withPhoto && (!team || team === 'tete') && !callsTheHead(text) && available.has('conversation') && TALKED_BEFORE.has(previousTeam ?? 'conversation')
        ? talkFollowUp(text, messages.slice(0, -1))
        : null;
    if (earlier || talk) team = 'conversation';
    // « Et le troisième chapitre ? » : pour la tête, qui a le long texte.
    // Ce qui parle du texte lui revient tout de suite ; le reste passe par les questions de doute et le tri.
    if (textInView && !chats && (team === 'conversation' || (team === 'web' && refersToText(text, textInView)))) team = TETE_TEAM;
    let how: TurnRoute['how'] = team ? 'express' : 'cerveau';
    // « Préviens-moi quand tu as fini » : la Conversation dit qu'elle ne le fera pas, sans promettre.
    let request: string | undefined;
    // « Demande à Qwen 4 de me préparer… » : il reçoit « Peux-tu me préparer… », sans personne à joindre.
    const toHead = team === TETE_TEAM && !forced ? headRequest(text) : null;
    if (toHead) request = toHead;
    let note: string | undefined = earlier ?? talk ?? (team === TETE_TEAM && callsTheHead(text) ? HEAD_CALLED_NOTE : undefined) ?? (team === 'conversation' && tellMeWhenDone(text) ? NO_TEAM_NOTE : undefined);
    // Règle express à outil (« les informations sur mon PC ») : l'outil de lecture sera appelé
    // sans modèle (`expressToolRun`). S'il manque ou échoue, l'équipe répond comme d'habitude.
    const matched = team && !noRules ? expressToolRule(EXPRESS_RULES, text, available) : null;
    const toolRule =
      matched && matched.team === team && matched.outil && EXPRESS_RULE_TOOLS.includes(matched.outil) && this.deps.tools.get(matched.outil)
        ? matched
        : null;
    const notice =
      !team && previousTeam && isTeamCorrection(text) ? teamMissedNotice(previousTeam) : undefined;
    // « Éteins. » tout court : la musique ou le PC ? Une question, jamais une devinette.
    const vague = !team && !forced && !noRules ? vagueOffDoubt(text) : null;
    if (vague) {
      return { team: 'conversation', label: TEAM_SPECS.conversation.label, model: 'sans modèle', how: 'express', reply: vague.question, clarify: vague.pending };
    }
    // 22 décembre 2026 — un titre dit sans verbe de musique (« On Verra de Nekfeu ») qu'aucune règle
    // n'a pris : avant, Spotify partait tout de suite (et une phrase mal transcrite aussi). Jarvis
    // demande d'abord ; « oui » lance la lecture.
    const doubt = !team && !forced && !noRules && available.has('musique') ? musicDoubt(text) : null;
    if (doubt) {
      return {
        team: 'musique',
        label: TEAM_SPECS.musique.label,
        model: 'sans modèle',
        how: 'express',
        reply: doubt.question,
        clarify: doubt.pending,
      };
    }
    if (!team) {
      if (this.gameHolds(settings, null)) return this.heldRoute();
      const router = activeRouter(settings);
      if (router) {
        team = await this.askRouter(settings, router, teams, text, messages.slice(0, -1), signal, notice);
        if (team) how = 'trieur';
      }
      if (!team) {
        const maybeFollows = past !== null && !notice && mayBeFollowUp(text, past);
        let giveBack: () => void;
        try {
          giveBack = await this.brainTurn(settings, signal, onWait);
        } catch (error) {
          if (signal.aborted) return null;
          // Dix minutes derrière VX : on le dit et on s'arrête, on ne passe jamais devant.
          const reply = error instanceof Error ? error.message : String(error);
          return { team: 'conversation', label: TEAM_SPECS.conversation.label, model: 'sans modèle', how: 'express', reply };
        }
        const choice = await this.askBrain(settings, orchestra, teams, text, messages.slice(0, -1), signal, notice, maybeFollows, enCoursPourLeTri(running)).finally(giveBack);
        // 22 décembre 2026 : une phrase sans queue ni tête n'est plus envoyée à une équipe.
        if (choice === 'incompris') {
          return { team: 'incompris', label: 'Pas compris', model: orchestra.brain, how: 'cerveau', reply: NOT_UNDERSTOOD_REPLY };
        }
        // Demande claire, mais aucune équipe n'a d'outil pour elle : la Conversation le dit, sans prétendre agir.
        if (choice === 'aucune') {
          team = available.has('conversation') ? 'conversation' : null;
          if (team) note = NO_TEAM_NOTE;
        } else if (choice === 'suite') {
          // « Celui de l'an dernier » : la demande d'avant repart, complétée, dans la même équipe.
          const suite = past ? genericFollowUp(text, past, teamOfTool(past.tool, previousTeam, available)) : null;
          if (suite?.team) {
            team = suite.team;
            note = suite.note;
            request = suite.request;
          }
        } else {
          team = choice;
        }
        if (team) how = 'cerveau';
      }
      // Le tri n'a pas vu le texte : une question sur lui peut lui sembler être pour la mémoire, les fichiers ou le web.
      const aboutText =
        textInView !== null &&
        (team === 'conversation' ||
          (team === 'memoire' && !request && memoryChoiceIsForText(text, textInView)) ||
          ((team === 'web' || team === 'fichiers') && refersToText(text, textInView)));
      if (aboutText) {
        team = TETE_TEAM;
        note = undefined;
      }
      // Le cerveau (ou le trieur) choisit la musique pour une phrase qui n'en parle pas : dans le
      // doute, Jarvis demande avant de jouer quoi que ce soit.
      if (team === 'musique' && musicChoiceIsDoubtful(text)) {
        return {
          team,
          label: TEAM_SPECS[team].label,
          model: 'sans modèle',
          how,
          reply: MUSIC_DOUBT_QUESTION,
          clarify: { kind: 'musique', original: text, replay: text, askedAt: Date.now() },
        };
      }
    }
    if (!team) {
      if (settings.debugLogging) debugLog(true, 'orchestre', 'le cerveau n’a pas choisi d’équipe : chemin habituel');
      return null;
    }
    if (!toolRule && team === TETE_TEAM && this.gameHolds(settings, team)) return this.heldRoute();
    // « C'est quoi le code de mon portail ? » : aucun outil n'a été choisi, seul l'utilisateur a pu le dire.
    if (!wanted && !forced && !kept && !earlier && !withPhoto && !noRules && !textInView && !toolRule && !request && (team === 'conversation' || team === 'memoire')) {
      // Une suite (« elle habite où ? ») peut aussi demander un souvenir : cité s'il est retrouvé, sinon la discussion continue.
      const own = !talk && asksOwnFact(text, new Date());
      const asked = personal && (own || mayBeTold(text)) ? personal.asked : team === 'memoire' ? memoryFactAsked(text) : sharedFactAsked(text);
      if (asked) {
        const found = await recall(asked);
        if (found?.length) return fixed(citeRecalled(found, asked.subjects, new Date()));
        const reply = found && (own || (!talk && !personal && asked.kind !== 'deja')) && !answeredHere(asked) ? await notRecalled(asked) : null;
        if (reply) return reply;
      }
      if (personal) note = [note, NOTHING_ABOUT_USER_NOTE].filter(Boolean).join('\n\n');
    }
    if (lost && !chats && !textInView && LOST_TEXT_TEAMS.has(team)) note = [note, LOST_TEXT_NOTE].filter(Boolean).join('\n\n');
    const { provider, model, place, heavy } = this.teamProvider(settings, orchestra, team);
    const slow = heavy ? { heavy } : {};
    if (settings.debugLogging) {
      debugLog(true, 'orchestre', `${how} → ${team} · ${model} (${place})`);
    }
    if (toolRule) {
      return { team, label: TEAM_SPECS[team].label, model: 'sans modèle', how, provider, teams, expressTool: toolRule };
    }
    return { team, label: TEAM_SPECS[team].label, model, how, provider, teams, ...slow, ...(note ? { note } : {}), ...(request ? { request } : {}) };
  }

  /** Le dernier refus du moteur de recherche déjà dit. */
  private engineRefusal: string | null = null;

  /** Carte 10 — des pages lues par la tête, chaque affirmation retrouvée dedans. Un échec se dit, jamais de mémoire. */
  private async verifiedSearch(
    settings: Settings,
    orchestra: OrchestraConfig,
    internet: NonNullable<SessionDeps['savoir']>,
    text: string,
    about: Search | null,
    key: string,
    aloud: boolean,
    signal: AbortSignal,
    onWait?: (turn: string, elapsedMs: number) => void,
  ): Promise<string> {
    const since = Date.now();
    const { provider } = this.teamProvider(settings, orchestra, TETE_TEAM);
    const found = await enqueter(
      about?.question ?? text,
      {
        ...internet,
        avancement: (message) => onWait?.(message, Date.now() - since),
        modele: async (system, request, abort) => {
          if (this.gameHolds(settings, TETE_TEAM)) throw new Error(GAME_HOLD_REPLY);
          let reply = '';
          for await (const event of provider.streamChat({ system, messages: [createMessage('user', request)], temperature: 0, maxTokens: 1500, ...(abort ? { signal: abort } : {}) })) {
            if (event.type === 'text') reply += event.delta;
            if (event.type === 'error') throw new Error(event.message);
          }
          return reply;
        },
      },
      { oral: aloud, signal, ...(about ? { pourChercher: about.pourChercher } : {}) },
    );
    debugLog(settings.debugLogging, 'savoir', `${found.issue} · ${found.pages.length} pages · ${Date.now() - since} ms${found.refus.length ? ` · refusé : ${found.refus.join(' ; ')}` : ''}`);
    if (found.refus.includes(GAME_HOLD_REPLY)) return GAME_HOLD_REPLY;
    const said = (await this.deps.savoirNotes?.after(key, text, about?.element ?? null, found, aloud)) ?? found.texte;
    // Aucune recherche faite : la panne d'une recherche d'avant ne dit rien de celle-ci.
    if (found.issue === 'quel-modele') return said;
    // Le moteur choisi refuse (quota, clé) : dit une fois, et à chaque recherche qui ne trouve rien à cause de lui.
    const refusal = internet.refusMoteur?.() ?? null;
    const tell = refusal !== null && (refusal !== this.engineRefusal || found.issue !== 'trouve');
    this.engineRefusal = refusal;
    if (refusal) debugLog(settings.debugLogging, 'savoir', refusal);
    if (!tell) return said;
    const cut = said.indexOf('\n\nSources (');
    return cut < 0 ? `${said}\n\n${refusal}` : `${said.slice(0, cut)}\n\n${refusal}${said.slice(cut)}`;
  }

  /** Le modèle d'une équipe du chef d'orchestre, sur son serveur, avec le transport des modèles lents s'il le faut. */
  private teamProvider(
    settings: Settings,
    orchestra: OrchestraConfig,
    team: OrchestraTeam,
  ): { provider: LLMProvider; model: string; place: ModelPlace; heavy?: { model: string } } {
    const assignment = teamAssignment(orchestra, team);
    const brain = assignment.model === orchestra.brain && assignment.place === 'carte';
    // Modèle lent : la tête (Qwen 4), ou toute équipe quand Qwen 4 est le cerveau. Son transport
    // n'a pas le délai de 300 s du `fetch` de Node (chargement de plus de 5 minutes le 22 décembre).
    const heavy = team === TETE_TEAM || teteRepondATout(settings.orchestra);
    const { provider } = this.deps.registry.createOrFallback({
      ...this.onServer(settings, team, orchestraProviderConfig(settings, assignment.model, assignment.place, brain, this.ramBytes())),
      ...(heavy && this.deps.heavyFetch ? { fetch: this.deps.heavyFetch } : {}),
    });
    const held = this.gameHolds(settings, team);
    return {
      provider: held ? this.modelLeftToGame(provider) : provider,
      model: assignment.model,
      place: assignment.place,
      ...(heavy && !held ? { heavy: { model: assignment.model } } : {}),
    };
  }

  /**
   * La tête (Qwen 4, travail lourd) est proposée au cerveau seulement si le réglage ne la coupe pas
   * et que son modèle est installé. Avec Qwen 4 pour cerveau, elle est toujours là (c'est lui).
   */
  /**
   * Cette phrase est-elle une pièce pour les outils 3D de la tête, plutôt que pour l'atelier ?
   * Jamais si les outils `cao_*` ne sont pas proposés (réglage coupé, FreeCAD absent) ou si la
   * tête n'est pas prête : l'atelier garde alors tout, comme avant.
   */
  private async pieceVersTete(settings: Settings, text: string, conversation: Conversation): Promise<boolean> {
    const orchestra = activeOrchestra(settings);
    if (!orchestra) return false;
    if (!this.deps.tools.schemas().some((tool) => tool.name.startsWith('cao_'))) return false;
    const suite = this.memory.pieces3d.has(conversation.id) && suiteDePiece3d(text);
    const precedent = this.deps.atelier ? dernierAtelier(conversation.messages) : null;
    // Une pièce des outils 3D est en cours : l'atelier ne reprend la main que pour une pièce neuve qu'il connaît.
    const decision = this.deps.atelier ? deciderAtelier(text, suite ? null : precedent) : null;
    const etape = decision?.kind === 'dire' ? decision.etat?.etape : undefined;
    const neuveDeLAtelier = decision !== null && decision.kind !== 'rien' && etape !== 'choix';
    const pour =
      demandeOutils3d(text) ||
      (suite && !neuveDeLAtelier) ||
      (decision !== null && atelierPasseLaMain(text, etape, precedent !== null));
    if (!pour) return false;
    return this.teteReady(settings, orchestra);
  }

  /** Les longs textes que la tête a lus jusqu'au bout depuis le lancement : elle a commencé à répondre. */
  private readonly textsRead = new Set<string>();

  /** La demande laissée de côté pour un jeu : « réponds quand même » la reprend. */
  private heldForGame: string | null = null;
  /** Carte 09e — la phrase dont Jarvis vient de demander si c'est une idée. */
  private ideaAsked: { said: string; conversation: string; until: number } | null = null;

  /** La question ne vaut que deux minutes : un « ok » dit une heure après parle d'autre chose. */
  private ideaPending(): { said: string; conversation: string } | null {
    return this.ideaAsked && Date.now() < this.ideaAsked.until ? this.ideaAsked : null;
  }

  /** Ce tour répond à cette question. */
  private ideaReply: { said: string; kept: 'oui' | 'non' | 'rien' } | null = null;

  /** Une idée dictée, gardée par règles ; dans le doute, la question est posée et la phrase attend la réponse. */
  private async ideaTurn(said: string, conversation: string): Promise<string | null> {
    const { idees } = this.deps;
    if (!idees) return null;
    const reply = this.ideaReply;
    this.ideaReply = null;
    if (reply?.kept === 'non') return null;
    if (reply?.kept === 'rien') return 'D’accord, je ne garde rien.';
    if (reply) return idees.answer(reply.said, true).catch(() => null);
    const answered = await idees.answer(said).catch(() => null);
    if (answered && lireIdeeDictee(said)?.doute) this.ideaAsked = { said, conversation, until: Date.now() + 120_000 };
    return answered;
  }

  /** Carte 11a — ce que la phrase de ce tour dit à l'équipe ; lue par `send`, utilisée une fois par `turn`. */
  private teamPhrase: PhraseEquipe | null = null;

  /** Cette phrase est-elle pour l'équipe ? Rien n'est changé. Jamais sans chef d'orchestre, ni avec une photo ou une vidéo. */
  private readTeam(input: SendChatInput): PhraseEquipe | null {
    const { equipe } = this.deps;
    if (!equipe || input.attachments?.length || input.video || !activeOrchestra(this.deps.getSettings())) return null;
    const device = chatDevice(input.place);
    return equipe.regarde(
      input.text,
      { appareil: deviceKey(device), conversation: input.conversationId, ecoute: withoutScreen(input.place) },
      (rest) => directOrder(rest) !== null || looksLikePenseBeteIntent(rest) || readVx(rest) !== null || musicLibraryRequest(rest) !== null,
    );
  }

  private async teamTurn(phrase: PhraseEquipe, said: string, conversation: string, device: ChatDevice | undefined, emit: (event: ChatEvent) => void, signal: AbortSignal): Promise<string | null> {
    const { equipe } = this.deps;
    if (!equipe) return null;
    const speaker = device?.kind === 'enceinte' || device?.kind === 'siri';
    if (['reponse', 'douteuse', 'laisse', 'suivante'].includes(phrase.sorte)) {
      // « Ok », « stop », « plus tard » pendant qu'un minuteur sonne : pour le minuteur. Rien n'est accordé.
      const daily = await this.deps.pensebete?.context().catch(() => null);
      if (daily?.ringing) {
        const read = readPenseBete(said, { now: new Date(), lists: daily.lists, notes: daily.notes, ringing: true });
        if (read.kind !== 'none') {
          equipe.oublie(deviceKey(device));
          return null;
        }
      }
    }
    // La première lecture des cartes prend quelques secondes.
    if (phrase.sorte === 'etat' || phrase.sorte === 'attente') emit({ type: 'waiting', message: 'Je lis les cartes de l’équipe…', elapsedMs: 0 });
    const reply = await equipe.repond(phrase, { appareil: deviceKey(device), conversation, ecoute: speaker }, signal);
    if (!reply?.dit) return null;
    // La question de l'équipe est maintenant la dernière posée : un « oui » n'est plus pour une question d'avant.
    if (reply.question) {
      this.memory.settle(conversation, 'questions');
      this.memory.settle(conversation, 'dailyQuestions');
    }
    // « Qu'est-ce qui m'attend ? » et rien pour l'équipe : les nouvelles de Jarvis, comme avant.
    const news = reply.rien ? await this.deps.initiative?.answer(said, device).catch(() => null) : null;
    return [reply.dit, news].filter(Boolean).join(' ');
  }

  /** Carte 15a — le point sur un projet. `null` : pas un projet connu, ou un raté : la phrase suit son chemin. */
  private async pointTurn(demande: DemandePoint, device: ChatDevice | undefined, emit: (event: ChatEvent) => void): Promise<string | null> {
    const oral = device?.kind === 'enceinte' || device?.kind === 'siri';
    try {
      return (await this.deps.projets?.repond(demande, { oral, lisCartes: () => emit({ type: 'waiting', message: 'Je relis tes projets…', elapsedMs: 0 }) })) ?? null;
    } catch (error) {
      console.error('[jarvis] où j’en étais :', error instanceof Error ? error.name : 'erreur');
      return demande.sure ? 'Je n’ai pas réussi à relire tes projets. Redemande-moi dans un instant.' : null;
    }
  }
  private askedNow: string | null = null;

  /** Cette équipe (`null` : le tri) chargerait un modèle sur la carte du jeu. */
  private gameHolds(settings: Settings, team: OrchestraTeam | null): boolean {
    return this.deps.game?.holds(modelServerRole(team, settings.orchestra)) === true;
  }

  /**
   * Le modèle laissé au jeu : ce qui se fait sans lui (« pause », « mets du jazz ») marche comme d'habitude, et là où
   * il serait appelé, Jarvis dit pourquoi il attend.
   */
  private modelLeftToGame(provider: LLMProvider): LLMProvider {
    const wait = (): void => {
      this.heldForGame = this.askedNow;
    };
    return {
      id: provider.id,
      label: provider.label,
      model: provider.model,
      requiresApiKey: provider.requiresApiKey,
      async *streamChat() {
        wait();
        yield { type: 'text' as const, delta: GAME_HOLD_REPLY };
        yield { type: 'done' as const, finishReason: 'stop' as const };
      },
    };
  }

  private heldRoute(): TurnRoute {
    this.heldForGame = this.askedNow;
    return { team: 'conversation', label: TEAM_SPECS.conversation.label, model: 'sans modèle', how: 'express', reply: GAME_HOLD_REPLY };
  }

  private async teteReady(settings: Settings, orchestra: OrchestraConfig): Promise<boolean> {
    if (!teteOn(settings.orchestra)) return false;
    if (teteRepondATout(settings.orchestra)) {
      // Elle répond de toute façon ; la liste d'Ollama dit combien elle peut lire, avant de la charger.
      await this.deps.hasModel?.(teamAssignment(orchestra, TETE_TEAM).model).catch(() => false);
      return true;
    }
    if (!this.deps.hasModel) return false;
    try {
      return await this.deps.hasModel(teamAssignment(orchestra, TETE_TEAM).model);
    } catch {
      return false;
    }
  }

  /** `afficher_sur_enceinte` appelé ici, pas par un modèle ; sa phrase est la réponse. `null` : le modèle s'en occupe. */
  private async speakerScreenReply(request: SpeakerScreenRequest, signal: AbortSignal): Promise<string | null> {
    try {
      const outcome = await this.deps.tools.execute(
        { id: randomId(), name: SPEAKER_SCREEN_TOOL, arguments: { ...request } },
        { signal, requestConfirmation: async () => false },
      );
      void this.deps.auditLog
        .append(buildAuditEntry(outcome))
        .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
      return outcome.content.trim() || null;
    } catch {
      return null;
    }
  }

  /**
   * `get_stock_quote` appelé ici, pas par un modèle. Le journal d'audit reçoit l'appel.
   * Sans prix renvoyé : une phrase d'échec, jamais un cours inventé.
   */
  private async stockQuoteReply(
    names: readonly string[],
    prefer: 'paris' | null,
    signal: AbortSignal,
  ): Promise<string> {
    if (!this.deps.tools.get('get_stock_quote')) return names.map((name) => stockNotFoundReply(name)).join(' ');
    const callId = randomId();
    try {
      const outcome = await this.deps.tools.execute(
        { id: callId, name: 'get_stock_quote', arguments: { queries: [...names] } },
        {
          signal,
          requestConfirmation: async () => false,
          ...(prefer ? { stockPrefer: prefer } : {}),
        },
      );
      void this.deps.auditLog
        .append(buildAuditEntry(outcome))
        .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
      return speakStockOutcomes(names, readStockOutcomes(outcome.data));
    } catch {
      return names.map((name) => stockNotFoundReply(name)).join(' ');
    }
  }

  private async askRouter(
    settings: Settings,
    router: { model: string; place: ModelPlace },
    teams: OrchestraTeam[],
    text: string,
    history: ChatMessage[],
    signal: AbortSignal,
    notice?: string,
  ): Promise<OrchestraTeam | null> {
    const { provider } = this.deps.registry.createOrFallback(
      this.onServer(settings, null, orchestraProviderConfig(settings, router.model, router.place, true, this.ramBytes())),
    );
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), BRAIN_DEADLINE_MS);
    const onAbort = (): void => deadline.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system: routerSystemPrompt(teams),
        messages: [createMessage('user', routerUserPrompt(text, history, notice))],
        temperature: 0,
        maxTokens: 12,
        signal: deadline.signal,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') break;
      }
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    return parseRouterReply(reply, teams);
  }

  private async askBrain(
    settings: Settings,
    orchestra: OrchestraConfig,
    teams: OrchestraTeam[],
    text: string,
    history: ChatMessage[],
    signal: AbortSignal,
    notice?: string,
    maybeFollows = false,
    running: readonly string[] = [],
  ): Promise<OrchestraTeam | 'incompris' | 'aucune' | 'suite' | null> {
    const { provider } = this.deps.registry.createOrFallback(
      this.onServer(settings, null, orchestraProviderConfig(settings, orchestra.brain, 'carte', true, this.ramBytes())),
    );
    // Premier chargement du cerveau compris (environ 20 s sur la RTX 2060).
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), BRAIN_DEADLINE_MS);
    const onAbort = (): void => deadline.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system: routerSystemPrompt(teams, { incompris: true, ...(maybeFollows ? { suite: true } : {}), ...(running.length ? { enCours: running } : {}), ...(teams.includes('logiciels') ? { logiciels: this.software() } : {}) }),
        messages: [createMessage('user', routerUserPrompt(text, history, notice))],
        temperature: 0,
        maxTokens: 12,
        signal: deadline.signal,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') break;
      }
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    if (maybeFollows && routerSaysFollowUp(reply, teams)) return 'suite';
    const team = parseRouterReply(reply, teams);
    // « Merci », « ça va ? » juste après un travail dans un logiciel : il n'y a rien à y regarder.
    if (team === 'logiciels' && (isPlainChat(text) || isThanks(text))) return 'conversation';
    if (team || !routerSaysNotUnderstood(reply, teams)) return team;
    // « incompris » : seulement si le cerveau confirme qu'on ne peut pas deviner ce qui est demandé.
    // Une demande claire que personne ne sait faire va à l'équipe Conversation, qui le dit.
    return (await this.cannotBeUnderstood(provider, text, signal)) ? 'incompris' : 'aucune';
  }

  /** Seconde question au cerveau (un mot, 10 s au plus). Vrai seulement sur un « charabia » clair. */
  private async cannotBeUnderstood(provider: LLMProvider, text: string, signal: AbortSignal): Promise<boolean> {
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), UNDERSTANDABLE_DEADLINE_MS);
    const onAbort = (): void => deadline.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    let reply = '';
    try {
      for await (const event of provider.streamChat({
        system: UNDERSTANDABLE_SYSTEM_PROMPT,
        messages: [createMessage('user', understandableUserPrompt(text))],
        temperature: 0,
        // « charabia » tient en 3 ou 4 jetons selon le modèle : un peu de marge.
        maxTokens: 8,
        signal: deadline.signal,
      })) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'error') return false;
      }
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    return saysNotUnderstandable(reply);
  }

  /**
   * Une carte graphique par modèle : la demande part au serveur de modèles de son rôle (la tête sur
   * sa carte, le cerveau qui trie et les équipes sur l'autre). Serveurs de Jarvis absents ou pas
   * prêts : la configuration ne change pas (serveur habituel).
   */
  private ramBytes(): number {
    return this.deps.ramBytes?.() ?? 0;
  }

  private onServer(settings: Settings, team: string | null, config: ProviderConfig): ProviderConfig {
    const url = this.deps.ollamaUrlFor?.(modelServerRole(team, settings.orchestra));
    return url ? { ...config, baseUrl: url } : config;
  }

  /**
   * Qwen 4 trie aussi les demandes et VX s'en sert : un seul tour pour tout le tri. Les questions d'un mot
   * posées hors du tri (« est-ce pour moi ? ») n'attendent pas : leur délai de quelques secondes n'y survivrait pas.
   */
  private async brainTurn(settings: Settings, signal: AbortSignal, onWait?: (turn: string, elapsedMs: number) => void): Promise<() => void> {
    const { heavyTurn } = this.deps;
    if (!heavyTurn || settings.vx?.enabled !== true || !teteRepondATout(settings.orchestra)) return () => undefined;
    const since = Date.now();
    let toldAt = 0;
    const news = setInterval(() => {
      const turn = this.deps.heavyWaiting?.();
      if (!turn || Date.now() - toldAt < WAITING_EVERY_MS) return;
      toldAt = Date.now();
      onWait?.(turn, toldAt - since);
    }, 200);
    try {
      return await heavyTurn(signal);
    } finally {
      clearInterval(news);
    }
  }

  private askUser(
    sender: WebContents,
    emit: (event: ChatEvent) => void,
    request: ConfirmationRequest,
    signal: AbortSignal,
  ): Promise<boolean> {
    const requestId = randomId();
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const settle = (approved: boolean): void => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        sender.removeListener?.('destroyed', onDestroyed);
        resolve(approved);
      };
      const onAbort = (): void => {
        this.pendingConfirmations.delete(requestId);
        settle(false);
      };
      const onDestroyed = (): void => {
        this.pendingConfirmations.delete(requestId);
        settle(false);
      };

      signal.addEventListener('abort', onAbort, { once: true });
      sender.once?.('destroyed', onDestroyed);
      this.pendingConfirmations.set(requestId, settle);
      emit({
        type: 'confirm',
        requestId,
        toolName: request.toolName,
        details: request.details,
        command: request.command,
        forced: request.forced,
      });
    });
  }

  /** Discussion commune : sans identifiant (ou avec celui d'une discussion disparue), celle en cours. */
  private async loadConversation(id: string | null, discussion: SharedDiscussion | null): Promise<Conversation> {
    const asked = id ? await this.deps.store.get(id) : null;
    if (asked) return asked;
    if (!discussion) return newConversation();
    const current = id && discussion.isFresh(id) ? id : await discussion.current();
    return (await this.deps.store.get(current)) ?? { ...newConversation(), id: current };
  }

  /**
   * Les messages de ce tour, ajoutés à la discussion enregistrée sans toucher au reste : un autre
   * appareil a pu y écrire entre-temps. `cut` : le tour a été remplacé par une phrase plus récente ; sans
   * aucune réponse, la phrase reste marquée « sans réponse ».
   */
  private async keepTurn(conversation: Conversation, messages: readonly ChatMessage[], cut = false): Promise<Conversation> {
    // Ce qu'un outil a lu de privé (le presse-papiers) n'est pas écrit dans l'historique.
    const turn = sealPrivateMessages(messages.slice(conversation.messages.length));
    const open = cut && !turn.some((message) => message.role === 'assistant' && message.content.trim());
    const step = turn[0]?.step;
    const block = turn.map((message, index) => ({
      ...message,
      ...(open && message.role === 'user' ? { pending: true as const } : {}),
      // Le tour d'une étape : ses réponses portent sa marque (l'écran montre le plan à la place).
      ...(step && index > 0 ? { step: { plan: step.plan, index: step.index } } : {}),
    }));
    const kept = await this.deps.store.update(conversation.id, (stored) => {
      // Discussion supprimée pendant le tour : au plus ce tour-ci, et rien s'il a été coupé.
      if (!stored && cut && conversation.messages.length) return null;
      const base = stored ?? withoutPast(conversation);
      return withMessages(base, mergeTurn(base.messages, block));
    });
    if (!step) {
      this.deps.recaps?.after(conversation.id);
      this.deps.selfMemory?.after(conversation.id);
    }
    return kept ?? withMessages(conversation, [...conversation.messages, ...block]);
  }

  /** Fin d'un tour : enregistré, et rendu tel que l'appareil qui a parlé doit le montrer (jusqu'à ce tour). */
  private async saveTurn(
    emit: (event: ChatEvent) => void,
    conversation: Conversation,
    messages: readonly ChatMessage[],
    device: ChatDevice | undefined,
    /** L'équipe qui a répondu (`null` : aucune) ; absente : le tour a été arrêté, rien ne s'y ajoute. */
    team?: string | null,
  ): Promise<Conversation> {
    const news = team === undefined ? null : await this.newsAfter(conversation.id, messages.slice(conversation.messages.length), device, team);
    const turn = news ? [...messages, news] : messages;
    let saved: Conversation;
    try {
      saved = await this.keepTurn(conversation, turn);
    } catch (error) {
      // `done` doit partir quand même : sinon l'interface reste « Jarvis réfléchit… ».
      saved = withMessages(conversation, sealPrivateMessages(turn));
      emit({
        type: 'error',
        message: `Conversation non enregistrée dans l'historique : ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    if (news) emit({ type: 'news', message: news });
    return { ...saved, messages: visibleFrom(device, upToTurn(saved.messages, turn.slice(conversation.messages.length))) };
  }
}

/** L'appareil d'où vient la phrase, écrit avec elle dans la discussion. */
/** Une enceinte ou Siri : ce qui n'est pas dit ne se voit pas là. */
function withoutScreen(place: SendChatInput['place']): boolean {
  const device = chatDevice(place)?.kind;
  return device === 'enceinte' || device === 'siri';
}

function chatDevice(place: SendChatInput['place']): ChatDevice | undefined {
  if (!place) return undefined;
  if (place.kind === 'enceinte') return { kind: 'enceinte', name: place.name };
  return { kind: place.kind === 'telephone' && place.siri ? 'siri' : place.kind };
}

/** Une réponse tirée d'un contenu privé ne se montre que sur le PC : ni au téléphone, ni à une enceinte. */
function visibleFrom(device: ChatDevice | undefined, messages: ChatMessage[]): ChatMessage[] {
  return device && device.kind !== 'fenetre' ? hidePrivateAnswers(messages) : messages;
}

/**
 * 5.0.64 — la bulle « outil » montre la phrase française de l'outil (celle de la
 * carte de confirmation) plutôt que son nom technique. Le résumé de secours
 * (JSON des arguments) et un `summarize` qui lève sont ignorés : la bulle garde
 * alors un libellé tiré du nom.
 */
function summaryOf(tools: ToolManager, shown: ToolCall): { summary?: string } {
  // Outil regroupé d'une équipe (`TeamToolView`) : le résumé est celui de l'outil réel qui s'exécute.
  let call = shown;
  try {
    call = tools.resolveCall(shown);
  } catch {
    call = shown;
  }
  const tool = tools.get(call.name);
  if (!tool) return {};
  try {
    const text = redactSecrets(tool.summarize(call.arguments)).split('\n')[0]?.trim() ?? '';
    if (!text || text.startsWith('Exécuter « ')) return {};
    return { summary: text.length > 160 ? `${text.slice(0, 157)}…` : text };
  } catch {
    return {};
  }
}
