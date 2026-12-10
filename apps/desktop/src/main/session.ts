import type { WebContents } from 'electron';
import {
  Agent,
  buildAuditEntry,
  buildPersonalizationPrompt,
  createMessage,
  newConversation,
  randomId,
  withMessages,
  withSiteBlockPrompt,
  withKnowledgePrompt,
  classifyUtterance,
  detectCreationRequest,
  FACILE_BUSY_REPLY,
  FACILE_IMMEDIATE_REPLY,
  FACILE_SPEAKER_REPLY,
  EXPRESS_RULES,
  EXPRESS_RULE_TOOLS,
  expressToolReply,
  expressToolRule,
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
  resolveChatModel,
  activeOrchestra,
  activeRouter,
  addresseeCheckEnabled,
  addresseeUserPrompt,
  ADDRESSEE_SYSTEM_PROMPT,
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
  parseRouterReply,
  routerSystemPrompt,
  routerUserPrompt,
  solveArithmetic,
  teamMissedNotice,
  teamAssignment,
  teamHasTool,
  teamPrompt,
  TEAM_SPECS,
  ORCHESTRA_TEAMS,
  CHAT_MISSION_DIRECT_INTRO,
  CODE_MISSION_TOOL_PROMPT,
  directMissionRequest,
  looksLikeHealthIntent,
  looksLikeWrittenMissionProposal,
  missionFromUserPhrase,
  PROPOSER_MISSION_TOOL_NAME,
  redactSecrets,
  withAttachmentNotes,
  lastUserHasImageAttachment,
  SPEAKER_SCREEN_TOOL,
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
  ATELIER_NOTE_EQUIPES,
  masquerAtelier,
  type AtelierEtat,
  pourAtelier,
  type PhotoDiscussion,
  type ChatMessage,
  type ConfirmationRequest,
  type Conversation,
  type ConversationStore,
  type ProviderRegistry,
  type HealthReport,
  type Settings,
  type ToolCall,
  type ToolManager,
  parseImageCommand,
  imageStatusReply,
  isImageStatusQuestion,
  detectDirectImageRequest,
  guessProject,
  directFollowUp,
  stripDirectTurns,
  isDirectImageMessage,
  sansReponsesDeClaude,
  type SavoirMessage,
  looksLikeImageIntent,
  photoPourLesYeux,
  isImageToolName,
  type ImageProject,
  type CarnetHow,
  type CarnetPlace,
  type ToolLine,
  TurnClock,
} from '@jarvis/core';
import { describeDirectResult, type ImagesService } from './images/ImagesService.js';
import type { ChatEvent, RuntimeStatus, SendChatInput } from '../shared/ipc.js';
import { IpcChannel, VIDEO_JOINTE_MIME } from '../shared/ipc.js';
import { canOfferTeamValidation, validationPathForHow } from './orchestra/teamValidation.js';
import { journaliserTour, type RouteNotee } from './turnJournal.js';
import type { PersonalizationStore } from './personalization.js';
import type { KnowledgeStore } from './knowledge.js';
import type { VoiceBridge } from './voice.js';
import type { LocalLearningController } from './learning/controller.js';
import type { ChatMissionHub } from './chatMission/hub.js';
import type { FacileCoordinator } from './chatMission/facile.js';
import { createProposerMissionTool } from './chatMission/proposerMissionTool.js';
import { createTurnWatch } from './carnet/watch.js';
import { voicePlaceKey, type VoiceTurn } from './vitesse/voix.js';

/** Délai du cerveau pour choisir une équipe, chargement compris. */
const BRAIN_DEADLINE_MS = 90_000;
/**
 * 5.0.62 — délai de la question « est-ce pour Jarvis ? ». Au-delà, la phrase est traitée comme
 * une demande : mieux vaut répondre pour rien que perdre une vraie question.
 */
const ADDRESSEE_DEADLINE_MS = 10_000;

interface TurnRoute {
  team: OrchestraTeam | 'calcul' | 'horloge' | 'bourse';
  label: string;
  model: string;
  how: 'calcul' | 'express' | 'cerveau' | 'trieur';
  /** Réponse déjà prête (calcul) : aucun modèle n'est appelé. */
  reply?: string;
  provider?: LLMProvider;
  /**
   * Règle express à outil : l'outil est appelé sans modèle. `provider` reste celui de l'équipe,
   * qui ne sert que si l'outil échoue.
   */
  expressTool?: ExpressRule;
}

/** Ce que le journal retient du chemin choisi. N'appelle aucun modèle. */
function routeNotee(route: TurnRoute | null, orchestra: OrchestraConfig | null): RouteNotee | null {
  if (!route) return null;
  const equipe = ORCHESTRA_TEAMS.includes(route.team as OrchestraTeam);
  return {
    team: route.team,
    how: route.how,
    providerId: route.expressTool ? null : (route.provider?.id ?? null),
    model: route.expressTool ? null : (route.provider?.model ?? null),
    place:
      route.provider && !route.expressTool && orchestra && equipe
        ? teamAssignment(orchestra, route.team as OrchestraTeam).place
        : null,
    sansModele: !route.provider || Boolean(route.expressTool),
  };
}

/** Chemin du tri, pour le chronomètre : le même mot que le journal du tour. */
function cheminDuTri(route: TurnRoute | null): string | null {
  if (!route) return null;
  if (route.team === 'horloge' || route.team === 'bourse') return route.team;
  return route.how;
}

/** Réponse fixe, au même format que les événements de l'agent. */
async function* fixedReply(text: string): AsyncGenerator<AgentEvent> {
  yield { type: 'assistant_delta', delta: text };
  yield { type: 'assistant_message', message: createMessage('assistant', text) };
  yield { type: 'done' };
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

async function* directMissionIntroStream(intro: string): AsyncGenerator<AgentEvent> {
  yield { type: 'assistant_delta', delta: intro };
  yield { type: 'assistant_message', message: createMessage('assistant', intro) };
  yield { type: 'done' };
}

interface SessionDeps {
  registry: ProviderRegistry;
  /** Mode direct de Jarvis Imager (`/image`, demandes repérées par règles) : sans lui, pas de chemin direct. */
  images?: ImagesService;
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
  /** Développeur facile (Jarvis Test seulement). Absent : une demande de création suit le chemin d'avant. */
  getFacile?: () => FacileCoordinator | null;
  /**
   * Module images : enregistre une photo jointe (dossier des images) et rend la pièce jointe
   * du message. Absent : les photos jointes sont refusées avec un message clair.
   */
  saveAttachment?: (input: { name: string; mime: string; data: Buffer }) => Promise<ChatAttachment>;
  /** Bilan de santé, sans modèle. Absent : la phrase suit le chat habituel. */
  healthReport?: () => Promise<HealthReport>;
  /**
   * Briefing du matin, gabarits seulement. Absent, ou réglage coupé : le tour
   * suit le chemin d'avant. Ne renvoie un texte que pour une phrase de briefing.
   */
  briefing?: (input: { text: string; voice: boolean }) => Promise<string | null>;
  /**
   * « Arrête tout » (appendices, Jarvis Test seulement) : règles seulement, avant tout le reste.
   * `null` : la phrase n'est pas un arrêt général, ou il n'y a rien à arrêter ; le tour suit le
   * chemin d'avant. Absent (Jarvis Live) : rien ne change.
   */
  stopAll?: (input: { text: string }) => Promise<string | null>;
  /**
   * Notes et liste, règles seulement. Absent ou réglage coupé : le tour suit
   * le chemin d'avant. `null` : la phrase n'est pas une note express.
   */
  notes?: (input: { text: string; place: 'fenetre' | 'telephone' | 'enceinte' }) => Promise<string | null>;
  /**
   * Routines. Absent ou réglage coupé : le tour suit le chemin d'avant.
   * La carte de résumé passe par `confirm`. Chaque étape passe par `execute`.
   */
  routines?: (input: {
    text: string;
    voice: boolean;
    confirm: (summary: string) => Promise<boolean>;
    execute: (name: string, args: Record<string, string | number>) => Promise<{ ok: boolean; content: string }>;
  }) => Promise<string | null>;
  /**
   * Atelier 3D (Jarvis Test seulement) : « fais-moi une boîte », questions, versions, « imprime-la ».
   * Règles seules, avant l'imprimante du lot B et tout modèle. `null` : la phrase n'est pas pour
   * l'atelier. Absent (Jarvis Live) : rien ne change.
   */
  atelier?: (input: {
    text: string;
    messages: readonly ChatMessage[];
    place: 'fenetre' | 'telephone' | 'enceinte';
    confirm: (summary: string) => Promise<boolean>;
    progress: (message: string) => void;
  }) => Promise<{ texte: string; etat?: AtelierEtat } | null>;
  /**
   * Les yeux de Jarvis (Jarvis Test) : « montre-moi l'impression » = photo de la caméra de
   * l'imprimante + phrase d'état, lecture seule, sans modèle. Absent ou `null` : chemin d'avant.
   */
  yeux?: (input: {
    text: string;
    place: 'fenetre' | 'telephone' | 'enceinte';
  }) => Promise<{ texte: string; photo: PhotoDiscussion | null } | null>;
  /**
   * Les yeux, étape 2 (Jarvis Test) : une photo et une question sur n'importe quel sujet. La photo
   * jointe reste en mémoire (jamais sur le disque, jamais envoyée au modèle du chat) ; sur le
   * téléphone, la dernière photo de « Montrer à Jarvis ». Absent : chemin d'avant.
   */
  regarder?: {
    garderPhotoJointe(photo: { octets: Uint8Array; type: 'image/jpeg' | 'image/png' }): PhotoDiscussion | null;
    /** Point 4 : une vidéo jointe (images clés et son tirés par la fenêtre), en mémoire seulement. */
    garderVideoJointe?(video: unknown): { photo: PhotoDiscussion; videoId: string } | { erreur: string } | null;
    regarder(input: {
      text: string;
      place: 'fenetre' | 'telephone' | 'enceinte';
      photoId: string | null;
      videoId?: string | null;
      avancement?: (message: string) => void;
      signal?: AbortSignal;
    }): Promise<{ texte: string; photo: PhotoDiscussion } | null>;
  };
  /**
   * « L'assistant qui sait » (Jarvis Test, réglage `savoir`, avec le chef d'orchestre) : calcul exact,
   * question de savoir cherchée et vérifiée, carnet de réponses. Règles avant tout modèle d'équipe.
   * `null` : la phrase n'est pas pour le savoir. Absent (Jarvis Live) : rien ne change.
   */
  savoir?: (input: {
    text: string;
    conversationId: string;
    place: 'fenetre' | 'telephone' | 'enceinte';
    voice: boolean;
    confirm: (summary: string) => Promise<boolean>;
    progress: (message: string) => void;
    signal: AbortSignal;
  }) => Promise<{ texte: string; savoir?: SavoirMessage } | null>;
  /** Imprimante. Absent ou coupée : le tour suit le chemin d'avant. */
  printer?: (input: {
    text: string;
    place: 'fenetre' | 'telephone' | 'enceinte';
    confirm: (summary: string) => Promise<boolean>;
  }) => Promise<string | null>;
  /**
   * Carnet des ratés. Absent ou coupé : le tour est celui d'avant.
   * La règle express répond avant tout modèle ; le reste observe seulement.
   */
  carnet?: {
    enabled(): boolean;
    expressReply(text: string): string | null;
    noteExpress(ctx: {
      text: string;
      conversationId: string;
      before: readonly ChatMessage[];
      place: CarnetPlace;
      at: number;
    }): void;
    observeTurn(input: {
      at: number;
      conversationId: string;
      before: readonly ChatMessage[];
      userText: string;
      replyText: string;
      place: CarnetPlace;
      team: string | null;
      model: string | null;
      how: CarnetHow | null;
      brainUnreadable: boolean;
      tools: ToolLine[];
      firstWordMs: number | null;
      speakerFirstSoundMs: number | null;
      cut: { afterMs: number; button?: boolean; speech?: boolean; text?: string } | null;
    }): void;
    takeSpeakerSound(name: string): number | null;
    markReply(conversationId: string, at: number | null): void;
    speechCut(input: {
      conversationId: string;
      at: number;
      source?: 'voice' | 'text';
      text: string;
    }): { afterMs: number; button?: boolean; speech?: boolean; text?: string } | null;
  };
  /**
   * Chronomètre « voix » (Jarvis Test). Absent : le premier son n'est pas noté.
   */
  voiceStarts?: {
    turnStarted(place: string, turn: VoiceTurn): void;
    journalised(place: string, userMessageId: string): number | null;
  };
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

/** Refus écrit pour l'utilisateur : le message d'erreur de la discussion le dit tel quel. */
class MessageRefuse extends Error {}

export class ChatSession {
  private readonly pendingConfirmations = new Map<string, (approved: boolean) => void>();
  private controller: AbortController | null = null;
  /** 5.0.62 : un envoi plus récent rend caduque une vérification de destinataire en cours. */
  private sendSeq = 0;
  /** Fenêtre, téléphone et chaque enceinte ont leur question Spotify. */
  private readonly spotifyVoiceSessionId = randomId();
  /** Dernière équipe d'un tour d'orchestre, pour une correction (« non », « passe par »). */
  private readonly lastTeamByConversation = new Map<string, string>();

  constructor(private readonly deps: SessionDeps) {}

  private async turnContext(
    settings: Settings,
    text: string,
    source: 'text' | 'voice',
    /** 5.0.60 (orchestre) : consigne de base et fragments à ajouter. Absent : le prompt d'avant. */
    orchestra?: { base: string; siteBlock: boolean; knowledge: boolean },
    /** Jarvis venait de poser une question : « non… » y répond, ce n'est pas une correction à retenir. */
    afterQuestion = false,
  ): Promise<{
    systemPrompt: string;
    learningReview?: (reply: string) => string | null;
    learningFinalize?: (reply: string) => string;
  }> {
    const personal =
      withVoiceOriginNotice(orchestra?.base ?? settings.systemPrompt, source) +
      buildPersonalizationPrompt(await this.deps.personalization.get());
    const base = orchestra
      ? [personal, orchestra.siteBlock ? withSiteBlockPrompt('') : '', orchestra.knowledge ? withKnowledgePrompt('') : '']
          .map((part) => part.trim())
          .filter(Boolean)
          .join(' ')
      : withKnowledgePrompt(withSiteBlockPrompt(personal));
    const learningOn = settings.localLearning?.enabled !== false;
    if (!learningOn) return { systemPrompt: base };
    const kind = classifyUtterance(text);
    const knowledge = this.deps.knowledge;
    if (kind !== 'one-off' && knowledge.applyLearning) {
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
    const turnStartedAt = Date.now();
    const watch = this.deps.carnet?.enabled() ? createTurnWatch(turnStartedAt) : null;
    const emit = (event: ChatEvent): void => {
      watch?.see(event, Date.now());
      if (!sender.isDestroyed()) sender.send(IpcChannel.chatEvent, event);
    };

    // 5.0.62 — une phrase dite sans « Jarvis » pendant la discussion : lui est-elle adressée ?
    // Vérifié avant d'annuler quoi que ce soit : une conversation dans la pièce ne coupe rien.
    const seq = (this.sendSeq += 1);
    // « Ça n'a pas marché » : avant le modèle du destinataire, avant le cerveau, avant la réponse.
    const noted = this.deps.carnet?.expressReply(input.text) ?? null;
    if (noted) {
      this.cancel();
      await this.notedFailure(sender, emit, input, seq, noted);
      return;
    }
    if (input.source === 'voice' && input.followUp) {
      const checkSettings = this.deps.getSettings();
      if (addresseeCheckEnabled(checkSettings.voice)) {
        const addressed = await this.addressedToJarvis(checkSettings, input).catch(() => true);
        if (seq !== this.sendSeq) return;
        if (!addressed) {
          if (checkSettings.debugLogging) debugLog(true, 'voix', 'phrase de suivi pas pour Jarvis : ignorée');
          emit({ type: 'not_addressed', text: input.text });
          return;
        }
      }
    }

    this.cancel();
    const controller = new AbortController();
    this.controller = controller;

    let conversationId = input.conversationId ?? '';
    const superseded = (): boolean =>
      controller.signal.aborted && this.controller !== null && this.controller !== controller;
    try {
    const settings = this.deps.getSettings();
    const conversation = await this.loadConversation(input.conversationId);
    conversationId = conversation.id;
    // Les yeux (étape 2) : une photo jointe avec une question passe aux yeux, en mémoire seulement.
    const photoJointe = this.photoPourLesYeux(input);
    // Photos jointes : enregistrées sur le disque avant le tour ; seul leur chemin ira au modèle.
    const attachments = photoJointe ? [] : await this.saveAttachments(input);
    this.deps.noteUserTurn?.({ text: input.text, attachments });
    // Mode direct de Jarvis Imager : `/image …` ou une demande repérée par règles part à Imager sans
    // aucun modèle de langage ; le tour est marqué `direct` et jamais renvoyé au modèle ensuite.
    // Atelier 3D (Jarvis Test) : une demande de pièce passe avant (« dessine-moi un boîtier… »).
    const pourLAtelier = Boolean(this.deps.atelier) && pourAtelier(input.text, conversation.messages);
    const direct = attachments.length || pourLAtelier ? null : await this.directImageRequest(input.text, conversation.messages);
    const userMessage = createMessage('user', input.text, {
      ...(attachments.length ? { attachments } : {}),
      ...(photoJointe ? { yeux: photoJointe.photo } : {}),
      ...(direct ? { direct: 'image' as const, directPrompt: direct.prompt } : {}),
    });
    const messages: ChatMessage[] = [...conversation.messages, userMessage];
    /** Copie pour le modèle : sans les tours directs, les photos devenues des notes ; `messages` (affiché, enregistré) ne change pas. */
    // Les réponses de l'atelier 3D sont masquées : un modèle qui les lisait les imitait.
    const modelMessages = withAttachmentNotes(stripDirectTurns([...masquerAtelier(messages)]));

    emit({ type: 'started', conversationId: conversation.id, message: userMessage });

    if (direct) {
      await this.directImageTurn(emit, conversation, messages, direct, controller, superseded);
      return;
    }

    const source = input.source ?? 'text';
    const turnStartedAt = Date.now();
    // Chronomètre par étape : il mesure, il ne change ni la requête ni la réponse.
    const clock = new TurnClock();
    const voiceKey = voicePlaceKey(input.place);
    if (voiceKey) {
      this.deps.voiceStarts?.turnStarted(voiceKey, {
        conversationId: conversation.id,
        userMessageId: userMessage.id,
        startedAt: turnStartedAt,
      });
    }
    // « Arrête tout » passe avant le briefing, les notes, le chef d'orchestre et tout modèle.
    // Sa phrase suit ensuite le chemin des réponses fixes (celui du briefing).
    const stopAllText = this.deps.stopAll ? await this.deps.stopAll({ text: input.text }).catch(() => null) : null;
    // 24 novembre 2026 : « elle en est où, l'image ? » se répond d'après l'état réel du service des
    // images, sans modèle (il répondait « en cours » sans rien savoir). Sans état, Jarvis le dit.
    const imageStatusText =
      !stopAllText && isImageStatusQuestion(input.text)
        ? imageStatusReply(
            this.deps.images?.isEnabled() ? this.deps.images.jobReport() : null,
            Date.now(),
            Boolean(this.deps.images?.isEnabled()),
          )
        : null;
    // Les yeux (étape 2) : la photo jointe, ou sur le téléphone celle de « Montrer à Jarvis », et la
    // question. Sa réponse suit ensuite le chemin des réponses fixes (celui du briefing).
    const regardText =
      stopAllText || imageStatusText ? null : await this.regarderTour(input, photoJointe, userMessage, emit, controller.signal);
    const briefingText =
      stopAllText ??
      imageStatusText ??
      regardText ??
      (settings.briefing?.enabled === true && this.deps.briefing
        ? await this.deps.briefing({ text: input.text, voice: input.place?.kind === 'enceinte' }).catch(() => null)
        : null);
    const notePlace = input.place?.kind ?? 'fenetre';
    const notesText =
      !briefingText && settings.notes?.enabled === true && this.deps.notes
        ? await this.deps.notes({ text: input.text, place: notePlace }).catch(() => null)
        : null;
    const routineText =
      !briefingText && !notesText && settings.routines?.enabled === true && this.deps.routines
        ? await this.deps.routines({
            text: input.text,
            voice: input.place?.kind === 'enceinte',
            confirm: (summary) =>
              this.askUser(
                sender,
                emit,
                { callId: randomId(), toolName: 'routine', title: 'Routine', details: summary },
                controller.signal,
              ),
            execute: async (name, args) => {
              const outcome = await this.deps.tools.execute(
                { id: randomId(), name, arguments: args },
                {
                  requestConfirmation: (request) => this.askUser(sender, emit, request, controller.signal),
                  fromSpeaker: input.place?.kind === 'enceinte',
                  fromPhone: input.place?.kind === 'telephone',
                  signal: controller.signal,
                },
              );
              return { ok: outcome.status === 'ok', content: outcome.content };
            },
          }).catch(() => null)
        : null;
    // Développeur facile : une demande de création (« fais-moi une appli… ») est reconnue par règles,
    // avant l'atelier 3D : « une appli qui dessine des boîtes » n'est pas une pièce à dessiner.
    const facile = this.deps.getFacile?.() ?? null;
    const creationHub = facile ? (this.deps.getChatMissionHub?.() ?? null) : null;
    const creationAsked =
      facile && creationHub?.enabled() && !attachments.length && !briefingText && !notesText && !routineText
        ? detectCreationRequest(input.text)
        : null;
    // Étape 3 : « où en est mon appli ? », « mes applis », « passe à Claude pour cette étape » :
    // règles sans modèle, lues dans l'état réel de la création. `null` : la phrase suit son chemin.
    const suiviReply =
      facile && creationHub?.enabled() && !creationAsked && !attachments.length && !briefingText && !notesText && !routineText
        ? await Promise.resolve()
            .then(() => facile.suivi(input.text, { voice: source === 'voice', speaker: input.place?.kind === 'enceinte' }))
            .catch(() => null)
        : null;
    const atelierCallId = randomId();
    let atelierStarted = false;
    const atelierReply =
      !creationAsked && !suiviReply && !briefingText && !notesText && !routineText && this.deps.atelier
        ? await this.deps.atelier({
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
          }).catch((error: unknown): { texte: string; etat?: AtelierEtat } => ({
            texte: `L'atelier a eu un problème : ${error instanceof Error ? error.message : String(error)}`,
          }))
        : null;
    if (atelierStarted) {
      emit({ type: 'tool_result', callId: atelierCallId, toolName: 'atelier', status: 'ok', content: 'Fait.' });
    }
    const atelierText = atelierReply?.texte ?? null;
    const yeuxReply =
      !atelierText && !briefingText && !notesText && !routineText && this.deps.yeux
        ? await this.deps.yeux({ text: input.text, place: input.place?.kind ?? 'fenetre' }).catch(() => null)
        : null;
    const printerOnlyText = yeuxReply
      ? yeuxReply.texte
      : !atelierText && !briefingText && !notesText && !routineText && settings.printer?.enabled === true && this.deps.printer
        ? await this.deps.printer({
            text: input.text,
            place: input.place?.kind ?? 'fenetre',
            confirm: (summary) =>
              this.askUser(
                sender,
                emit,
                { callId: randomId(), toolName: 'imprimante', title: 'Imprimante', details: summary, forced: true },
                controller.signal,
              ),
          }).catch(() => null)
        : null;
    // L'assistant qui sait : après tout ce qui précède, avant le bilan de santé, le tri du chef
    // d'orchestre et tout modèle. Seulement avec le chef d'orchestre (sans lui, le chat ne change pas).
    // Sa réponse suit ensuite le chemin des réponses fixes (celui de l'imprimante).
    const savoirCallId = randomId();
    let savoirStarted = false;
    const savoirReply =
      this.deps.savoir &&
      settings.savoir?.enabled === true &&
      activeOrchestra(settings) &&
      !creationAsked && !suiviReply && !briefingText && !notesText && !routineText && !atelierText && !printerOnlyText &&
      !attachments.length &&
      !looksLikeHealthIntent(input.text)
        ? await this.deps
            .savoir({
              text: input.text,
              conversationId: conversation.id,
              place: input.place?.kind ?? 'fenetre',
              voice: source === 'voice',
              confirm: (summary) =>
                this.askUser(sender, emit, { callId: randomId(), toolName: 'savoir', title: 'Demander à Claude', details: summary, forced: true }, controller.signal),
              progress: (message) => {
                if (!savoirStarted) {
                  savoirStarted = true;
                  emit({ type: 'tool_start', callId: savoirCallId, toolName: 'savoir', summary: message });
                } else emit({ type: 'tool_progress', callId: savoirCallId, message });
              },
              signal: controller.signal,
            })
            .catch(() => null)
        : null;
    if (savoirStarted) emit({ type: 'tool_result', callId: savoirCallId, toolName: 'savoir', status: 'ok', content: 'Fait.' });
    const printerText = printerOnlyText ?? savoirReply?.texte ?? null;
    const healthIntent = !briefingText && !notesText && !routineText && !atelierText && !printerText && looksLikeHealthIntent(input.text);
    const orchestra = activeOrchestra(settings);
    const creation = !atelierText && !printerText && !healthIntent ? creationAsked : null;
    const routeGap: { kind: 'illisible' | 'silence' | null } = { kind: null };
    const routed = !creation && !suiviReply && !briefingText && !notesText && !routineText && !atelierText && !printerText && !healthIntent && Boolean(orchestra);
    if (routed) clock.startRouting();
    const route = !creation && !suiviReply && !briefingText && !notesText && !routineText && !atelierText && !printerText && !healthIntent && orchestra
      ? await this.routeTurn(
          settings,
          orchestra,
          input.text,
          messages,
          controller.signal,
          this.lastTeamByConversation.get(conversation.id) ?? null,
          routeGap,
          clock,
        )
      : null;
    if (routed) clock.endRouting(cheminDuTri(route));
    if (route) this.lastTeamByConversation.set(conversation.id, route.team);

    const chatMissionHub = this.deps.getChatMissionHub?.() ?? null;
    const chatMissionsOn =
      Boolean(chatMissionHub?.enabled()) && route?.team === 'code';
    const wakeWord = { word: settings.voice.wakeWord, variants: settings.voice.wakeWordVariants };
    const directReq =
      chatMissionsOn && route?.team === 'code'
        ? directMissionRequest(input.text, {
            wakeWord,
            knownProjectNames: chatMissionHub?.knownProjectNames() ?? [],
          })
        : null;
    const directMissionTake = Boolean(directReq && chatMissionHub && !chatMissionHub.missionBusy());
    const directMissionBlocked = Boolean(directReq && chatMissionHub && chatMissionHub.missionBusy());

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
        const teams = availableTeams(this.deps.tools.schemas().map((tool) => tool.name));
        routeEvent.validation = {
          phrase: input.text,
          context: routerUserPrompt(input.text, messages.slice(0, -1)),
          proposedTeam: route.team,
          path: validationPathForHow(route.how),
          teams: teams.map((id) => ({ id, label: TEAM_SPECS[id].label })),
        };
      }
      emit(routeEvent);
    }

    if (creation || suiviReply) {
      emit({ type: 'route', team: 'code', label: TEAM_SPECS.code.label, model: 'sans modèle', how: 'mission-directe' });
    }
    if (savoirReply) {
      emit({ type: 'route', team: 'savoir', label: 'Savoir', model: savoirReply.savoir?.calcul ? 'calcul exact' : savoirReply.savoir?.carnet ? 'carnet' : 'recherche vérifiée', how: savoirReply.savoir?.calcul ? 'calcul' : 'express' });
    }

    let run: AsyncGenerator<AgentEvent>;
    let appendMissionProposal: (() => void) | null = null;
    /** À faire une fois la discussion enregistrée (la création écrit dans son message). */
    const afterSave: Array<() => void> = [];
    if (creation && facile) {
      if (input.place?.kind === 'enceinte') {
        // Depuis une enceinte : Jarvis répond, mais ne lance jamais une création.
        run = fixedReply(FACILE_SPEAKER_REPLY);
      } else if (facile.busy() || creationHub?.missionBusy()) {
        run = fixedReply(FACILE_BUSY_REPLY);
      } else {
        // Phrase fixe, sans attendre un modèle ; la mission et la recherche partent juste après.
        run = fixedReply(FACILE_IMMEDIATE_REPLY);
        appendMissionProposal = () => {
          const payload = facile.prepare(creation, source === 'voice');
          const card = createMessage('assistant', '', { chatMission: { kind: 'facile', data: payload } });
          messages.push(card);
          creationHub?.setConversationContext(conversation.id);
          creationHub?.unbindMissionMessage();
          emit({ type: 'mission_card', message: card });
          afterSave.push(() => facile.start(conversation.id, card.id, payload, creation));
        };
      }
    } else if (suiviReply) {
      run = fixedReply(suiviReply.text);
      const envelope = suiviReply.envelope;
      if (envelope) {
        // « Mes applis » : la liste, sous la phrase, avec ses boutons.
        appendMissionProposal = () => {
          const card = createMessage('assistant', '', { chatMission: envelope });
          messages.push(card);
          emit({ type: 'mission_card', message: card });
        };
      }
    } else if (briefingText) {
      run = fixedReply(briefingText);
    } else if (notesText) {
      run = fixedReply(notesText);
    } else if (routineText) {
      run = fixedReply(routineText);
    } else if (atelierText) {
      run = fixedReply(atelierText);
    } else if (printerText) {
      run = fixedReply(printerText);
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
    } else if (route?.reply !== undefined) {
      run = fixedReply(route.reply);
    } else if (route?.provider && route.team !== 'calcul' && route.team !== 'horloge' && route.team !== 'bourse') {
      const team = route.team;
      const turn = await this.turnContext(settings, input.text, source, {
        base: orchestraBasePrompt(settings.systemPrompt),
        siteBlock: team === 'concentration',
        knowledge: team === 'memoire',
      }, endsWithQuestion(conversation.messages));
      // Caractère de Jarvis : dans les consignes de l'équipe, comme l'avis franc (5.0.62).
      // Le cerveau routeur et le chat sans orchestre ne le reçoivent jamais.
      const character = teamPersonaPrompt(team, activePersona(settings), {
        now: new Date(),
        userName: userFirstName((await this.deps.personalization.get()).user),
        source,
      });
      const missionPrompt = chatMissionsOn ? `\n\n${CODE_MISSION_TOOL_PROMPT}` : '';
      const turnTools =
        chatMissionsOn && chatMissionHub
          ? this.deps.tools.compose(createProposerMissionTool(chatMissionHub))
          : this.deps.tools;
      // Ligne d'heure : dans le message système, pour toutes les équipes et toutes les éditions.
      // Du 17 au 19 novembre, Jarvis Test la plaçait en tête de la demande pour qu'Ollama ne relise
      // pas le début du prompt à chaque minute : avec la personnalisation de l'utilisateur, le modèle
      // répondait alors à la note au lieu d'appeler l'outil (2 sur 10 contre 10 sur 10 au banc,
      // `rapports/2026-11-19-correction-outils-pc.md`). La fiabilité passe avant la vitesse : ne pas
      // la déplacer de nouveau sans la décision de l'utilisateur.
      const clockLine = clockLinePrompt(new Date());
      const agent = new Agent(clock.wrap(route.provider, 'reponse'), turnTools, {
        // Atelier 3D : les équipes savent qu'il existe (elles ne dessinent rien elles-mêmes).
        systemPrompt: `${turn.systemPrompt}\n\n${teamPrompt(team, character, clockLine)}${missionPrompt}${this.deps.atelier ? `\n\n${ATELIER_NOTE_EQUIPES}` : ''}`,
        temperature: settings.temperature,
        homeLocation: settings.homeLocation ?? null,
        allowedTools: (name) =>
          teamHasTool(team, name) || (chatMissionsOn && name === PROPOSER_MISSION_TOOL_NAME),
        spotifyAskDevice: settings.spotifyAskDevice === true,
        spotifyVoiceSessionId: this.spotifyVoiceSessionId,
        ...(turn.learningReview ? { learningReview: turn.learningReview } : {}),
        ...(turn.learningFinalize ? { learningFinalize: turn.learningFinalize } : {}),
      });
      run = agent.run(modelMessages, {
        signal: controller.signal,
        policies: settings.toolPolicies,
        debug: settings.debugLogging,
        spotifyVoiceSessionId: this.spotifyVoiceSessionId,
        fromSpeaker: input.place?.kind === 'enceinte',
        fromPhone: input.place?.kind === 'telephone',
        requestConfirmation: (request) => this.askUser(sender, emit, request, controller.signal),
      });
      if (route.expressTool) {
        run = expressToolRun(
          route.expressTool,
          this.deps.tools,
          controller.signal,
          (outcome) => {
            void this.deps.auditLog
              .append(buildAuditEntry(outcome))
              .catch((error: unknown) => console.error('[jarvis] journal d’audit non écrit :', error));
          },
          run,
        );
      }
    } else {
      const { provider } = this.deps.registry.createOrFallback(chatProviderConfig(settings));
      const turn = await this.turnContext(settings, input.text, source, undefined, endsWithQuestion(conversation.messages));
      const agent = new Agent(clock.wrap(provider, 'reponse'), this.deps.tools, {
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
      run = agent.run(modelMessages, {
        signal: controller.signal,
        policies: settings.toolPolicies,
        debug: settings.debugLogging,
        spotifyVoiceSessionId: this.spotifyVoiceSessionId,
        fromSpeaker: input.place?.kind === 'enceinte',
        fromPhone: input.place?.kind === 'telephone',
        requestConfirmation: (request) => this.askUser(sender, emit, request, controller.signal),
      });
    }

    let visibleReply = false;
    let missionProposed = false;
    try {
      for await (const event of run) {
        switch (event.type) {
          case 'assistant_delta':
            if (event.delta.trim()) {
              visibleReply = true;
              clock.firstWord();
            }
            emit({ type: 'delta', text: event.delta });
            break;
          case 'assistant_message': {
            const proposerOnly =
              chatMissionsOn &&
              event.message.toolCalls?.length &&
              event.message.toolCalls.every((call) => call.name === PROPOSER_MISSION_TOOL_NAME) &&
              !event.message.content.trim();
            if (!proposerOnly) {
              messages.push(event.message);
              if (event.message.content.trim()) visibleReply = true;
            }
            break;
          }
          case 'tool_start':
            if (chatMissionsOn && event.call.name === PROPOSER_MISSION_TOOL_NAME) break;
            emit({
              type: 'tool_start',
              callId: event.call.id,
              toolName: event.call.name,
              ...summaryOf(this.deps.tools, event.call),
            });
            break;
          case 'tool_progress':
            emit({ type: 'tool_progress', callId: event.callId, message: event.message });
            break;
          case 'tool_result':
            clock.tool(event.outcome.name, event.outcome.durationMs, event.outcome.kept !== undefined);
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
              emit({
                type: 'tool_result',
                callId: event.outcome.callId,
                toolName: event.outcome.name,
                status: event.outcome.status,
                content: event.outcome.content,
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
      if (this.controller === controller) this.controller = null;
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

    if (superseded()) return;

    // Atelier 3D : l'état (question ou pièce) est posé sur la réponse ; une pièce s'affiche en 3D.
    const atelierEtat = atelierReply?.etat;
    if (atelierEtat && !controller.signal.aborted) {
      const reponse = [...messages].reverse().find((message) => message.role === 'assistant' && message.content.trim());
      if (reponse && reponse !== userMessage) {
        reponse.atelier = atelierEtat;
        if (atelierEtat.etape === 'piece') emit({ type: 'atelier', messageId: reponse.id, etat: atelierEtat });
      }
    }

    // L'assistant qui sait : l'entrée du carnet (boutons « Ça a marché » / « C'était faux ») sur la réponse.
    if (savoirReply?.savoir && !controller.signal.aborted) {
      const reponse = [...messages].reverse().find((message) => message.role === 'assistant' && message.content.trim());
      if (reponse && reponse !== userMessage) reponse.savoir = savoirReply.savoir;
    }

    // Les yeux : la photo (sa référence seulement) est posée sur la réponse et s'affiche dessous.
    const yeuxPhoto = yeuxReply?.photo;
    if (yeuxPhoto && !controller.signal.aborted) {
      const reponse = [...messages].reverse().find((message) => message.role === 'assistant' && message.content.trim());
      if (reponse && reponse !== userMessage) {
        reponse.yeux = yeuxPhoto;
        emit({ type: 'yeux', messageId: reponse.id, photo: yeuxPhoto });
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

    const updated = journaliserTour(withMessages(conversation, messages), {
      startedAt: turnStartedAt,
      previousCount: conversation.messages.length,
      source: input.source,
      place: input.place,
      route: routeNotee(route, orchestra),
      health: healthIntent,
      fixedReply: Boolean(briefingText || notesText || routineText || atelierText || printerText || creation || suiviReply),
      directMission: directMissionTake,
      chatProviderId: settings.provider,
      chatModel: resolveChatModel(settings),
      etapes: (() => {
        const sound = voiceKey ? (this.deps.voiceStarts?.journalised(voiceKey, userMessage.id) ?? null) : null;
        if (sound !== null) clock.voice(sound);
        return clock.steps();
      })(),
    });
    try {
      await this.deps.store.save(updated);
    } catch (error) {
      // `done` doit partir quand même : sinon l'interface reste « Jarvis réfléchit… ».
      emit({
        type: 'error',
        message: `Conversation non enregistrée dans l'historique : ${error instanceof Error ? error.message : String(error)}`,
      });
    }
    for (const task of afterSave) task();
    void this.deps.knowledge
      .indexConversation(
        `conversation:${updated.id}`,
        messages
          .filter((message) => (message.role === 'user' || message.role === 'assistant') && !isDirectImageMessage(message))
          .map((message) => `${message.role}: ${message.content}`)
          .join('\n'),
        settings,
      )
      .catch(() => undefined);
    void this.deps.localLearning.recordTurn(updated.id, sansReponsesDeClaude(stripDirectTurns(updated.messages))).catch(() => undefined);
    // 5.0.64 : un tour interrompu par l'utilisateur (bouton Arrêter) n'est pas un échec.
    if (!visibleReply && !controller.signal.aborted) {
      emit({
        type: 'error',
        message: 'Je n’ai pas pu répondre. Réessaie dans un instant.',
      });
    }
    if (watch && !superseded()) {
      try {
        const place = input.place ?? { kind: 'fenetre' as const };
        const sound = place.kind === 'enceinte' ? this.deps.carnet?.takeSpeakerSound(place.name) ?? null : null;
        this.deps.carnet?.observeTurn({
          at: turnStartedAt,
          conversationId: updated.id,
          before: conversation.messages,
          userText: input.text,
          replyText: watch.reply(),
          place,
          team: watch.team(),
          model: watch.model(),
          how: watch.how(),
          brainUnreadable: routeGap.kind === 'illisible',
          tools: watch.tools(),
          firstWordMs: watch.firstWordMs(),
          speakerFirstSoundMs: sound,
          cut: controller.signal.aborted
            ? watch.buttonCut(Date.now())
            : (this.deps.carnet?.speechCut({
                conversationId: updated.id,
                at: turnStartedAt,
                source: input.source,
                text: input.text,
              }) ?? null),
        });
        this.deps.carnet?.markReply(updated.id, watch.responseStartedAt());
      } catch (error) {
        console.error('[jarvis] carnet non noté :', error);
      }
    }
    emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
    } catch (error) {
      if (this.controller === controller) this.controller = null;
      if (superseded()) return;
      emit({
        type: 'error',
        // Un refus écrit pour l'utilisateur (vidéo refusée et pourquoi) est dit tel quel.
        message: error instanceof MessageRefuse ? error.message : "Le message n'a pas pu être envoyé. Réessaie dans un instant.",
      });
      emit({ type: 'done', conversationId, messages: [] });
    }
  }

  /**
   * Règle express du carnet. Aucun fournisseur n'est créé : le faux modèle des tests
   * échoue s'il est appelé. La réponse est exactement le texte rendu par le carnet.
   */
  private async notedFailure(
    sender: WebContents,
    emit: (event: ChatEvent) => void,
    input: SendChatInput,
    seq: number,
    replyText: string,
  ): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;
    let conversationId = input.conversationId ?? '';
    try {
      const conversation = await this.loadConversation(input.conversationId);
      if (seq !== this.sendSeq || this.controller !== controller) return;
      conversationId = conversation.id;
      const userMessage = createMessage('user', input.text);
      const reply = createMessage('assistant', replyText);
      const messages = [...conversation.messages, userMessage, reply];
      emit({ type: 'started', conversationId, message: userMessage });
      emit({ type: 'delta', text: replyText });
      const updated = withMessages(conversation, messages);
      try {
        await this.deps.store.save(updated);
      } catch (error) {
        emit({
          type: 'error',
          message: `Conversation non enregistrée dans l'historique : ${error instanceof Error ? error.message : String(error)}`,
        });
      }
      try {
        this.deps.carnet?.noteExpress({
          text: input.text,
          conversationId: updated.id,
          before: conversation.messages,
          place: input.place ?? { kind: 'fenetre' },
          at: userMessage.createdAt,
        });
      } catch (error) {
        console.error('[jarvis] carnet non noté :', error);
      }
      emit({ type: 'done', conversationId: updated.id, messages: updated.messages });
    } catch {
      if (seq !== this.sendSeq) return;
      emit({
        type: 'error',
        message: "Le message n'a pas pu être envoyé. Réessaie dans un instant.",
      });
      emit({ type: 'done', conversationId, messages: [] });
    } finally {
      if (this.controller === controller) this.controller = null;
    }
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
    if (this.controller === controller) this.controller = null;
    if (superseded()) return;
    emit({ type: 'delta', text: content });
    messages.push(createMessage('assistant', content, { direct: 'image' }));
    const updated = withMessages(conversation, messages);
    try {
      await this.deps.store.save(updated);
    } catch (error) {
      emit({ type: 'error', message: `Conversation non enregistrée dans l'historique : ${error instanceof Error ? error.message : String(error)}` });
    }
    // Rien pour la mémoire ni pour l'apprentissage : un tour direct ne nourrit aucun modèle.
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
    // Enceinte en mode rapide : pas d'appel de modèle. Règles muettes = on répond.
    if (input.rulesOnlyAddressee) return true;
    const history = input.conversationId
      ? ((await this.deps.store.get(input.conversationId).catch(() => null))?.messages ?? [])
      : [];
    const orchestra = activeOrchestra(settings);
    const { provider } = this.deps.registry.createOrFallback(
      orchestra ? orchestraProviderConfig(settings, orchestra.brain, 'carte', true) : chatProviderConfig(settings),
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

  /**
   * Les yeux, étape 2 : la première photo jointe (JPEG ou PNG) d'un message qui n'est pas une demande
   * d'image est gardée en mémoire pour les yeux. `null` : yeux absents ou coupés, pas de photo, ou une
   * demande pour Jarvis Imager (le chemin d'avant).
   */
  private photoPourLesYeux(input: SendChatInput): { photo: PhotoDiscussion; videoId?: string } | null {
    const list = input.attachments ?? [];
    // Point 4 : une vidéo jointe ne va qu'aux yeux (jamais enregistrée, jamais à Imager).
    const video = list.find((item) => item.mime === VIDEO_JOINTE_MIME);
    if (video) {
      const r = this.deps.regarder?.garderVideoJointe?.(video.video) ?? null;
      if (!r) throw new MessageRefuse('Les vidéos jointes demandent les yeux de Jarvis Test (écran « Yeux »).');
      if ('erreur' in r) throw new MessageRefuse(`Vidéo refusée : ${r.erreur}.`);
      return r;
    }
    if (!list.length || !this.deps.regarder || !photoPourLesYeux(input.text)) return null;
    if (list.length > MAX_ATTACHMENTS_PER_MESSAGE) return null;
    const premiere = list.find((item) => item.mime === 'image/jpeg' || item.mime === 'image/png');
    if (!premiere) return null;
    const octets = Buffer.from(premiere.dataBase64, 'base64');
    const photo = this.deps.regarder.garderPhotoJointe({ octets: new Uint8Array(octets), type: premiere.mime as 'image/jpeg' | 'image/png' });
    return photo ? { photo } : null;
  }

  /** Regarde la photo et répond (étape 2 des yeux) ; `null` : pas de photo pour cette question. */
  private async regarderTour(
    input: SendChatInput,
    photoJointe: { photo: PhotoDiscussion; videoId?: string } | null,
    userMessage: ChatMessage,
    emit: (event: ChatEvent) => void,
    signal: AbortSignal,
  ): Promise<string | null> {
    if (!this.deps.regarder) return null;
    const place = input.place?.kind ?? 'fenetre';
    if (!photoJointe && place !== 'telephone') return null;
    const callId = randomId();
    let commence = false;
    const avancement = (message: string) => {
      if (!commence) {
        commence = true;
        emit({ type: 'tool_start', callId, toolName: 'regarder', summary: message });
      } else emit({ type: 'tool_progress', callId, message });
    };
    try {
      const r = await this.deps.regarder.regarder({
        text: input.text,
        place,
        photoId: photoJointe?.photo.photoId ?? null,
        ...(photoJointe?.videoId ? { videoId: photoJointe.videoId } : {}),
        avancement,
        signal,
      });
      if (!r) return null;
      if (!userMessage.yeux) userMessage.yeux = r.photo;
      else if (r.photo.parClaude) userMessage.yeux = { ...userMessage.yeux, parClaude: true };
      if (commence) emit({ type: 'tool_result', callId, toolName: 'regarder', status: 'ok', content: 'Fait.' });
      return r.texte;
    } catch (error) {
      if (commence) emit({ type: 'tool_result', callId, toolName: 'regarder', status: 'error', content: 'Échec.' });
      if (signal.aborted) throw error;
      const raison = error instanceof Error ? error.message : String(error);
      return `Je n'ai pas pu regarder ${photoJointe?.videoId ? 'la vidéo' : 'la photo'} : ${raison}. Vérifie qu'Ollama tourne et que le modèle de vision est installé.`;
    }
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
    gap?: { kind: 'illisible' | 'silence' | null },
    chrono?: TurnClock,
  ): Promise<TurnRoute | null> {
    const calc = solveArithmetic(text);
    if (calc) {
      return { team: 'calcul', label: 'Calcul', model: 'sans modèle', how: 'calcul', reply: `${calc.reply}.` };
    }
    const clock = clockReply(text, new Date());
    if (clock) return { team: 'horloge', label: 'Horloge', model: 'sans modèle', how: 'express', reply: clock };
    const stock = detectStockRequest(text);
    if (stock) {
      const reply = await this.stockQuoteReply(stock.names, stock.prefer, signal, chrono);
      return { team: 'bourse', label: 'Bourse', model: 'express', how: 'express', reply };
    }
    const toolNames = this.deps.tools.schemas().map((tool) => tool.name);
    // 5.0.79 : une demande simple d'affichage sur une enceinte est lue par règles et l'outil est
    // appelé ici, sans modèle (il répondait parfois « affiché » sans appeler l'outil).
    const screen = toolNames.includes(SPEAKER_SCREEN_TOOL) ? parseSpeakerScreenRequest(text) : null;
    if (screen) {
      const reply = await this.speakerScreenReply(screen, signal);
      if (reply) return { team: 'pc', label: TEAM_SPECS.pc.label, model: 'sans modèle', how: 'express', reply };
    }
    const teams = availableTeams(toolNames);
    const available = new Set(teams);
    let team: OrchestraTeam | null = expressTeam({
      text,
      history: messages,
      available,
      hasImageAttachment: lastUserHasImageAttachment(messages),
      speakerScreen: toolNames.includes(SPEAKER_SCREEN_TOOL),
    });
    let how: TurnRoute['how'] = team ? 'express' : 'cerveau';
    // Règle express à outil (« les informations sur mon PC ») : l'outil de lecture sera appelé
    // sans modèle (`expressToolRun`). S'il manque ou échoue, l'équipe répond comme d'habitude.
    const matched = team ? expressToolRule(EXPRESS_RULES, text, available) : null;
    const toolRule =
      matched && matched.team === team && matched.outil && EXPRESS_RULE_TOOLS.includes(matched.outil) && this.deps.tools.get(matched.outil)
        ? matched
        : null;
    const notice =
      !team && previousTeam && isTeamCorrection(text) ? teamMissedNotice(previousTeam) : undefined;
    let brainText = '';
    if (!team) {
      const router = activeRouter(settings);
      if (router) {
        const routed = await this.askRouter(settings, router, teams, text, messages.slice(0, -1), signal, notice, chrono);
        team = routed.team;
        if (team) how = 'trieur';
        else {
          const brained = await this.askBrain(settings, orchestra, teams, text, messages.slice(0, -1), signal, notice, chrono);
          team = brained.team;
          brainText = brained.text;
          if (team) how = 'cerveau';
        }
      } else {
        const brained = await this.askBrain(settings, orchestra, teams, text, messages.slice(0, -1), signal, notice, chrono);
        team = brained.team;
        brainText = brained.text;
        if (team) how = 'cerveau';
      }
    }
    if (!team) {
      if (gap) gap.kind = brainText.trim() ? 'illisible' : 'silence';
      if (settings.debugLogging) debugLog(true, 'orchestre', 'le cerveau n’a pas choisi d’équipe : chemin habituel');
      return null;
    }
    const assignment = teamAssignment(orchestra, team);
    const brain = assignment.model === orchestra.brain && assignment.place === 'carte';
    const { provider } = this.deps.registry.createOrFallback(
      orchestraProviderConfig(settings, assignment.model, assignment.place, brain),
    );
    if (settings.debugLogging) {
      debugLog(true, 'orchestre', `${how} → ${team} · ${assignment.model} (${assignment.place})`);
    }
    if (toolRule) {
      return { team, label: TEAM_SPECS[team].label, model: 'sans modèle', how, provider, expressTool: toolRule };
    }
    return { team, label: TEAM_SPECS[team].label, model: assignment.model, how, provider };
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
    clock?: TurnClock,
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
      clock?.tool(outcome.name, outcome.durationMs, outcome.kept !== undefined);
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
    clock?: TurnClock,
  ): Promise<{ team: OrchestraTeam | null; text: string }> {
    const { provider: bare } = this.deps.registry.createOrFallback(
      orchestraProviderConfig(settings, router.model, router.place, true),
    );
    const provider = clock ? clock.wrap(bare, 'tri') : bare;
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
      return { team: null, text: reply };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    return { team: parseRouterReply(reply, teams), text: reply };
  }

  private async askBrain(
    settings: Settings,
    orchestra: OrchestraConfig,
    teams: OrchestraTeam[],
    text: string,
    history: ChatMessage[],
    signal: AbortSignal,
    notice?: string,
    clock?: TurnClock,
  ): Promise<{ team: OrchestraTeam | null; text: string }> {
    const { provider: bare } = this.deps.registry.createOrFallback(
      orchestraProviderConfig(settings, orchestra.brain, 'carte', true),
    );
    const provider = clock ? clock.wrap(bare, 'tri') : bare;
    // Premier chargement du cerveau compris (environ 20 s sur la RTX 2060).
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
      return { team: null, text: reply };
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    }
    return { team: parseRouterReply(reply, teams), text: reply };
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

  private async loadConversation(id: string | null): Promise<Conversation> {
    if (!id) return newConversation();
    return (await this.deps.store.get(id)) ?? newConversation();
  }
}

/**
 * 5.0.64 — la bulle « outil » montre la phrase française de l'outil (celle de la
 * carte de confirmation) plutôt que son nom technique. Le résumé de secours
 * (JSON des arguments) et un `summarize` qui lève sont ignorés : la bulle garde
 * alors un libellé tiré du nom.
 */
function summaryOf(tools: ToolManager, call: ToolCall): { summary?: string } {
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
