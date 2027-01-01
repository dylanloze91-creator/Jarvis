import {
  assessMission,
  chosenCodeModel,
  CODE_MODEL_PLACE,
  JARVIS_PROJECT_ID,
  chatMissionsEnabled,
  isJarvisSupportedLanguage,
  missionKindFromProposerType,
  modelCapability,
  NEW_PROJECT_SCOPE,
  objectifForMissionLaunch,
  randomId,
  unsupportedLanguageNotice,
  type ChatMissionEnvelope,
  type ChatMissionProposalPayload,
  type ProposerMissionInput,
  type RealBenchResult,
  type Settings,
} from '@jarvis/core';
import type { DeveloperController } from '../developer/controller.js';

export const CHAT_MISSION_VOICE_HINT =
  'Je te propose une mission pour ça, elle est à l’écran.';

export interface ChatMissionHubDeps {
  getSettings: () => Settings;
  developer: () => DeveloperController | null;
  realBenches?: () => RealBenchResult[];
  ollamaModels?: () => Array<{ name: string; parameterSize?: string }>;
}

export interface ProposerMissionInputWithLang extends ProposerMissionInput {
  langage?: string;
}

export interface RecordedProposal {
  payload: ChatMissionProposalPayload;
  envelope: ChatMissionEnvelope;
  voiceHint: string;
}

export interface RecordProposalOptions {
  objectifReprise?: boolean;
}

/**
 * Pont entre le chat et Jarvis Développeur pour les missions lancées depuis la discussion (5.0.68).
 */
export class ChatMissionHub {
  private readonly proposals = new Map<string, ChatMissionProposalPayload>();
  private readonly coders = new Map<string, { model: string; reason: string }>();
  private activeConversationId: string | null = null;
  /** Où est chaque carte : message → discussion. */
  private readonly cards = new Map<string, string>();
  /** La carte de chaque mission (tâche 03j) : une mission n'écrit jamais dans la carte d'une autre. */
  private readonly links = new Map<string, string>();
  private launching: { before: string | null; messageId: string; cancelled?: boolean } | null = null;

  constructor(private readonly deps: ChatMissionHubDeps) {}

  enabled(): boolean {
    return chatMissionsEnabled(this.deps.getSettings());
  }

  setConversationContext(conversationId: string): void {
    this.activeConversationId = conversationId;
  }

  /** Une mission se lance, travaille, attend une réponse ou écrit sa fin. */
  missionBusy(): boolean {
    const dev = this.deps.developer();
    if (!dev) return false;
    if (this.launching || dev.missionWorking?.()) return true;
    const mission = dev.state().mission;
    if (!mission) return false;
    return mission.status === 'running' || mission.status === 'task' || mission.status === 'waiting-answers';
  }

  knownProjectNames(): string[] {
    const dev = this.deps.developer();
    if (!dev) return [];
    const projects = dev.state().projects ?? [];
    return projects.map((project) => project.name).filter(Boolean);
  }

  /** Demande au Développeur qui écrira, avant de montrer une carte. Sans réponse, la carte montre le choix. */
  async prepareCoders(): Promise<void> {
    this.coders.clear();
    const dev = this.deps.developer();
    if (!dev?.plannedCoder) return;
    const slow = new Promise<null>((done) => setTimeout(() => done(null), 3_000));
    await Promise.all(
      (['modify', 'fix', 'document', 'new-project'] as const).map(async (kind) => {
        const planned = await Promise.race([dev.plannedCoder(kind).catch(() => null), slow]);
        if (planned) this.coders.set(kind, planned);
      }),
    );
  }

  /** Annule la mission en cours et rend la phrase à dire. */
  async cancelMission(): Promise<string> {
    const dev = this.deps.developer();
    if (!dev || !this.missionBusy()) return 'Aucune mission n’est en cours.';
    const done = 'C’est fait : la mission est annulée. Tu peux en lancer une autre.';
    // Le clic sur « Lancer » n'a pas encore atteint le Développeur.
    if (this.launching) {
      this.launching.cancelled = true;
      if (!dev.missionWorking?.()) return done;
    }
    const state = await dev.cancelMission();
    return state.notice === 'Mission annulée.'
      ? done
      : (state.notice ?? 'J’arrête la mission : l’étape en cours se termine.');
  }

  recordProposal(
    input: ProposerMissionInput & { langage?: string },
    options: RecordProposalOptions = {},
  ): RecordedProposal {
    const settings = this.deps.getSettings();
    const dev = settings.developer;
    const kind = missionKindFromProposerType(input.type);
    const chosen = chosenCodeModel(dev) || null;
    // Tâche 03h : le nom affiché est celui qui écrira. S'il n'est pas celui choisi, la carte dit pourquoi.
    const planned = chosen ? this.coders.get(kind) : undefined;
    const codeModel = planned?.model ?? chosen;
    const coderNotice = planned && planned.model !== chosen ? planned.reason || `« ${chosen} » ne peut pas écrire : « ${planned.model} » le remplace.` : undefined;
    const models = this.deps.ollamaModels?.() ?? [];
    const capability = codeModel
      ? modelCapability(
          codeModel,
          this.deps.realBenches?.().find((b) => b.model === codeModel),
          models.find((m) => m.name === codeModel)?.parameterSize,
        )
      : {
          level: 0 as const,
          model: 'aucun modèle qui code',
          source: 'inconnue' as const,
          coder: null,
          paramsB: null,
          detail: 'modèle non configuré',
        };
    const gate = assessMission(kind, input.objectif, capability);
    const proposalId = randomId();
    const blockedMessage = this.missionBusy()
      ? 'Une mission est déjà en cours. Termine-la ou annule-la avant d’en lancer une autre.'
      : undefined;
    const requestedLanguage = input.langage?.trim() || undefined;
    const languageNotice =
      requestedLanguage && !isJarvisSupportedLanguage(requestedLanguage)
        ? unsupportedLanguageNotice(requestedLanguage)
        : undefined;
    const launchObjectif = objectifForMissionLaunch(input.objectif, requestedLanguage ?? null);
    const payload: ChatMissionProposalPayload = {
      proposalId,
      missionType: input.type,
      objectif: input.objectif.trim(),
      launchObjectif,
      ...(input.projet ? { projetHint: input.projet.trim() } : {}),
      projectId: null,
      kind,
      codeModel,
      codeModelMissing: !codeModel,
      gate,
      ...(coderNotice ? { coderNotice } : {}),
      status: 'pending',
      ...(blockedMessage ? { blockedMessage } : {}),
      ...(requestedLanguage ? { requestedLanguage } : {}),
      ...(languageNotice ? { languageNotice } : {}),
      ...(options.objectifReprise ? { objectifReprise: true } : {}),
    };
    this.proposals.set(proposalId, payload);
    const envelope: ChatMissionEnvelope = { kind: 'proposal', data: payload };
    return { payload, envelope, voiceHint: CHAT_MISSION_VOICE_HINT };
  }

  getProposal(proposalId: string): ChatMissionProposalPayload | undefined {
    return this.proposals.get(proposalId);
  }

  patchProposal(proposalId: string, patch: Partial<ChatMissionProposalPayload>): ChatMissionProposalPayload | null {
    const current = this.proposals.get(proposalId);
    if (!current) return null;
    const next = { ...current, ...patch };
    this.proposals.set(proposalId, next);
    return next;
  }

  /** Une carte vient d'être écrite dans la discussion en cours. */
  bindMissionMessage(messageId: string): void {
    if (messageId && this.activeConversationId) this.cards.set(messageId, this.activeConversationId);
  }

  conversationOf(messageId: string): string | null {
    return this.cards.get(messageId) ?? null;
  }

  /** La carte qui suit cette mission, ou null : une mission lancée ailleurs n'en a pas. */
  cardOf(missionId: string): { conversationId: string; messageId: string } | null {
    if (!this.links.has(missionId) && this.launching?.messageId && this.launching.before !== missionId)
      this.links.set(missionId, this.launching.messageId);
    const messageId = this.links.get(missionId);
    const conversationId = messageId ? this.cards.get(messageId) : undefined;
    return messageId && conversationId ? { conversationId, messageId } : null;
  }

  async launchProposal(
    proposalId: string,
    projectId: string,
    requestOverride?: string,
    messageId = '',
  ): Promise<{ ok: true; missionId: string } | { ok: false; notice: string; changed?: boolean }> {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) return { ok: false, notice: 'Proposition introuvable.' };
    // Un double clic, ou une carte déjà refusée, ne lance jamais une seconde mission.
    if (proposal.status === 'launched') return { ok: false, notice: 'Cette mission est déjà lancée.' };
    if (proposal.status === 'declined') return { ok: false, notice: 'Cette proposition a été refusée.' };
    // Une autre mission a pu démarrer entre la proposition et le clic.
    if (this.missionBusy()) {
      return {
        ok: false,
        notice: 'Une mission est déjà en cours. Termine-la ou annule-la avant d’en lancer une autre.',
      };
    }
    if (proposal.codeModelMissing) {
      return {
        ok: false,
        notice: `Aucun modèle n’est choisi pour coder : choisis-le (${CODE_MODEL_PLACE}), puis redemande la mission.`,
      };
    }
    const dev = this.deps.developer();
    if (!dev) return { ok: false, notice: 'Le mode Développeur est coupé.' };
    // Un projet neuf ne se crée pas dans Jarvis : choisi sur la carte, Jarvis est modifié.
    // « Nouveau projet » choisi sur la carte en crée un, même si Jarvis avait compris une modification.
    const creates = projectId === NEW_PROJECT_SCOPE;
    const kind = creates ? 'new-project' : proposal.kind === 'new-project' && projectId === JARVIS_PROJECT_ID ? 'modify' : proposal.kind;
    const before = dev.state().mission?.id ?? null;
    // Réservé avant toute attente : un second clic voit « déjà lancée », une autre carte « déjà en cours ».
    const launching: NonNullable<typeof this.launching> = { before, messageId };
    this.launching = launching;
    this.patchProposal(proposalId, { status: 'launched' });
    let state: Awaited<ReturnType<DeveloperController['startMission']>>;
    try {
      // Tâche 03h : le choix a pu changer depuis la carte. Un autre modèle que celui affiché ne part pas sans un second clic.
      const planned = await dev.plannedCoder?.(kind).catch(() => null);
      if (launching.cancelled) {
        this.patchProposal(proposalId, { status: 'pending' });
        return { ok: false, notice: 'Mission annulée avant de commencer.' };
      }
      if (planned && planned.model !== proposal.codeModel) {
        const notice = planned.reason || `C’est « ${planned.model} » qui écrira le code.`;
        this.patchProposal(proposalId, { status: 'pending', codeModel: planned.model, coderNotice: notice });
        return { ok: false, notice, changed: true };
      }
      const request = (requestOverride ?? proposal.launchObjectif ?? proposal.objectif).trim();
      state = await dev.startMission(kind, request, false, creates ? undefined : projectId);
    } catch (error) {
      this.patchProposal(proposalId, { status: 'pending' });
      throw error;
    } finally {
      this.launching = null;
    }
    const missionId = state.mission?.id;
    // Refusée avant de commencer, la mission affichée est encore celle d'avant (tâche 03j).
    if (!missionId || missionId === before) {
      this.patchProposal(proposalId, { status: 'pending' });
      return { ok: false, notice: state.notice ?? 'La mission n’a pas pu démarrer.' };
    }
    this.patchProposal(proposalId, { status: 'launched', missionId, projectId });
    if (messageId) this.links.set(missionId, messageId);
    return { ok: true, missionId };
  }

  declineProposal(proposalId: string): void {
    this.patchProposal(proposalId, { status: 'declined' });
  }

  /** Discussion rouverte, après un redémarrage peut-être : sa carte suit de nouveau sa mission (tâche 03i). */
  follow(conversationId: string, messageId: string, missionId: string): void {
    this.cards.set(messageId, conversationId);
    this.links.set(missionId, messageId);
  }

  /** Discussion rouverte : une proposition pas encore lancée se lance toujours, même après un redémarrage. */
  restoreProposal(conversationId: string, messageId: string, payload: ChatMissionProposalPayload): void {
    this.cards.set(messageId, conversationId);
    if (payload.status !== 'pending' || this.proposals.has(payload.proposalId)) return;
    const { blockedMessage: _old, ...kept } = payload;
    this.proposals.set(payload.proposalId, kept);
  }
}
