import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  JARVIS_PROJECT_ID,
  JARVIS_PROJECT_PROFILE,
  LOOP_ACTORS,
  NEW_PROJECT_SCOPE,
  PROJECT_TEMPLATES,
  MISSION_LABELS,
  MAX_GOAL_QUESTIONS,
  ROLE_LABELS,
  architectSchema,
  briefBlock,
  createCodeAIProvider,
  createMission,
  debuggerSchema,
  designContext,
  designPrompt,
  designSystem,
  diagnosePrompt,
  diagnoseSystem,
  checkDiagnosis,
  normalizeRepoRelative,
  documentationSchema,
  factoryPrompt,
  factorySchema,
  factorySystem,
  computeMetrics,
  improvePrompt,
  improveSchema,
  improveSystem,
  metricIds,
  proposalMissionKind,
  proposalRequest,
  researchSystem,
  researcherSchema,
  skillPrompt,
  skillSchema,
  skillSystem,
  skillTaskContext,
  verifyProposals,
  SKILL_TEMPLATE_ID,
  STEP_LIMITS,
  SpecialistError,
  TEMPLATE_GUIDES,
  DESKTOP_WINDOWS_EXE,
  isDotnetWindowsDesktopTemplate,
  developerAgentStarted,
  developerStepSentence,
  developerMissionFailureLine,
  summarizeRepoTree,
  fallbackFactory,
  fallbackGoal,
  fallbackSkill,
  steerFactory,
  webResearchQueryForRequest,
  templatePlan,
  type FactoryOutput,
  type GoalOutput,
  type ReviewerOutput,
  type ResearcherOutput,
  type SkillDesign,
  goalPrompt,
  goalSchema,
  goalSystem,
  NEW_PROJECT_CONTEXT,
  memoryBlock,
  canResume,
  keptWork,
  wasInterrupted,
  type KeptWork,
  patchStep,
  randomId,
  evidenceFromTask,
  experienceFromMission,
  experienceAttempt,
  judgeMissionEvidence,
  missionVerdictFromEvidence,
  EVIDENCE_STATUS_LABELS,
  FIX_UNPROVEN_VERDICT,
  UNSURE_VERDICT,
  REVIEW_SKIPPED_VERDICT,
  reviewContradictsVerdict,
  memoryRetrievalEnabled,
  skillLibraryEnabled,
  experienceReplacement,
  proposeSkillFromMission,
  type LearningRecord,
  resolveRoleModel,
  buildMissionModelPlan,
  modelRunCategory,
  type RoleModelRoute,
  type ModelRunRecord,
  GATED_MISSION_KINDS,
  assessMission,
  formatProjectDecisions,
  modelCapability,
  type MissionGate,
  type RealBenchResult,
  reviewPrompt,
  constraintCheckPrompt,
  constraintCheckSchema,
  constraintSources,
  doubtfulConstraints,
  withoutInventedConstraints,
  reviewSystem,
  reviewerSchema,
  structureReviewerOutput,
  runSpecialist,
  tokensPerSecond,
  upsertStep,
  type AuditScope,
  type ChatUsage,
  type MissionBrief,
  type MissionKind,
  type MissionState,
  type MissionStatus,
  type MissionStep,
  type MissionSummary,
  type OllamaCodeOptions,
  type ProviderRegistry,
  type Settings,
  type SpecialistCall,
  type SpecialistRole,
  type SpecialistRun,
  type ToolManager,
  type ArchitectOutput,
  type DebuggerOutput,
  type DocumentationOutput,
  type ProjectProfile,
  type ProjectTemplateId,
  parseNvidiaSmi,
  briefWithoutTrademark,
  isPlatformerRequest,
  isWeakProjectName,
  chooseCreationCoder,
  projectNameFromRequest,
  projectNameNeedsQuestion,
  fallbackSupervisorPlan,
  supervisorPlanSchema,
  supervisorPrompt,
  supervisorSystem,
  type MissionAgentState,
  type MissionAgentStatus,
  type SupervisorAgentRole,
  type SupervisorPlan,
} from '@jarvis/core';
import type {
  CodeTaskState,
  DevStepStatus,
  DevTaskKind,
  DeveloperState,
} from '../../../shared/developerIpc.js';
import { repoReader, runAsk } from '../ask/askFlow.js';
import { gatherCodeFiles } from '../improve/measure.js';
import { readGpuMemory } from '../models/hardwareProbe.js';
import { headContext } from '../../headContext.js';
import type { OllamaApi } from '../models/ollamaApi.js';
import type { Runner } from '../runner.js';
import type { ResolvedProject } from '../project/projectsWorkflow.js';
import type { CommandSafetyContext } from '@jarvis/core';
import type { StyleCheck } from '../task/style.js';
import type { TaskHooks, TaskPhase } from '../task/taskRun.js';
import type { TaskProject } from '../task/workflow.js';
import type { DeveloperManualStore } from '../knowledge/manualStore.js';
import { deliverFile } from './deliverFile.js';
import { claimAgent, haltDependents } from './agentLifecycle.js';
import {
  TEMPLATE_STILL_LINE,
  gameFolderWritten,
  isJournalLock,
  journalOutcomeLine,
  levelDelivered,
  type MissionStore,
} from './history.js';
import { ModelSwitchError, createModelSwitch } from './modelSwitch.js';

type Step = (id: string, status: DevStepStatus, detail?: string) => void;

export interface MissionStartExtras {
  discussionContext?: string;
  /** Essai suivant de l'apprenti : ce qui est déjà écrit, montré au relecteur. */
  earlierDiff?: string;
  coderOverride?: { model: string; reason: string };
  projectDecisions?: string[];
  /** Mission arrêtée en route que celle-ci reprend. */
  resume?: { from: MissionState; kept: KeptWork };
}

export interface MissionHost {
  runTask(
    kind: DevTaskKind,
    title: string,
    steps: ReadonlyArray<{ id: string; label: string }>,
    work: (step: Step, signal: AbortSignal) => Promise<string>,
  ): Promise<DeveloperState>;
  emit(): DeveloperState;
  notice(message: string): DeveloperState;
  /** Outils de lecture de la copie (ou de celle du projet `root`), inscrits au journal. */
  readTools(root?: string): Pick<ToolManager, 'schemas' | 'execute'>;
  pause(model: string, signal: AbortSignal): Promise<void>;
  /** Boucle de modification existante (plan → validation → copie isolée → tests → corrections). */
  startTask(
    request: string,
    options: {
      model: string;
      hooks: TaskHooks;
      project?: TaskProject;
      templateId?: ProjectTemplateId;
    },
  ): Promise<DeveloperState>;
  currentTask(): CodeTaskState | null;
  /**
   * Après une mission « nouveau projet » bureau (.exe) réussie : appliquer la tâche
   * puis lancer « Construire » (dotnet publish win-x64) dans le projet.
   */
  deliverWindowsExe?(projectId: string): Promise<DeveloperState>;
  deliverDesktopShortcut?(
    project: ResolvedProject,
    request: string,
  ): Promise<string | null>;
  /** Fusionne la copie isolée dans le dossier projet (5.0.30). */
  applyTaskToProject?(): Promise<DeveloperState>;
  /** Ouvre l’aperçu du jeu dès que le niveau est vraiment écrit. */
  openProjectPreview?(project: ResolvedProject): Promise<boolean>;
}

/** Projets (0.5.3) : copie et profil d'un projet, sa mémoire, la Project Factory. */
export interface MissionProjects {
  resolve(id: string): Promise<ResolvedProject | string>;
  memoryNotes(id: string): Promise<string>;
  /** Décisions gardées dans la discussion du projet. */
  decisions(id: string): Promise<string[]>;
  create(
    input: {
      template: ProjectTemplateId;
      name: string;
      description: string;
      skillTools?: Array<{ name: string; description: string }>;
    },
    step: Step,
    signal: AbortSignal,
    options?: { reuseEntryId?: string; trustedMissionCreate?: boolean },
  ): Promise<ResolvedProject | null>;
  scaffoldMissionFolder(
    request: string,
    reuseEntryId?: string,
  ): Promise<{ projectId: string; path: string; alreadyThere?: boolean } | string>;
}

export interface MissionDeps {
  registry: ProviderRegistry;
  ollama(): OllamaApi;
  run: Runner;
  settings(): Settings;
  modelOptions(model: string): OllamaCodeOptions;
  store: MissionStore;
  projects: MissionProjects;
  now?(): number;
  /** Résultats du banc réel (5.0.1) : le score Codeur règle le contrôle de difficulté. */
  realBenches?(): readonly RealBenchResult[];
  manualStore?: DeveloperManualStore;
  log?: (line: string) => void;
  modelRuns?(): Promise<readonly ModelRunRecord[]>;
  recordModelRun?: (record: Omit<ModelRunRecord, 'at'>) => Promise<void>;
  onMissionChatLine?: (line: string) => void;
  onMissionFocusProject?: (projectId: string) => void;
  webResearch?: (
    query: string,
    request: string,
  ) => Promise<{ chatLine: string; coderBlock: string } | null>;
  /** Fiches validées déjà en mémoire, seulement celles qui recoupent la demande. */
  learningRecall?: (query: string) => Promise<string>;
  /** Mêmes fiches, pour appliquer un indice dans les fichiers de CE projet. */
  learningRecords?: (query: string) => Promise<LearningRecord[]>;
  /** Préférences et corrections explicites, pour les vérifier après génération. */
  ruleLearning?: (query: string) => Promise<LearningRecord[]>;
  rememberLearning?: (record: LearningRecord) => Promise<void>;
  /** Met à jour une méthode déjà enregistrée, par identifiant. */
  settleLearning?: (
    id: string,
    outcome: { ok: boolean; uncertain?: boolean; context: string; cause?: string; now: number },
  ) => Promise<void>;
  verifyWebGameRuntime?: (projectRoot: string) => Promise<{ ok: boolean; detail: string }>;
  /** Page simple : ouverte pour de vrai depuis le disque, comme un double-clic. */
  verifySimplePage?: (projectRoot: string) => Promise<{ ok: boolean; detail: string }>;
  /** Carte 03y — le style des fichiers modifiés par la mission (`task/style.ts`). */
  checkStyle?: (root: string, files: readonly string[], context: CommandSafetyContext, signal: AbortSignal) => Promise<StyleCheck>;
  /** Personne devant l'écran (apprenti) : pas de mode direct, chaque geste hors du plan redemande. */
  unattended?: boolean;
}

export const MISSION_PROJECT_ID = JARVIS_PROJECT_PROFILE.id;

function createsProject(kind: MissionKind): boolean {
  return kind === 'new-project' || kind === 'skill';
}

function missionIsProven(mission: MissionState): boolean {
  return (
    mission.evidence?.status === 'success_verified' ||
    (mission.verdict === 'success' && mission.evidence == null)
  );
}

function evidenceDiff(
  files: readonly { path: string; hunks: readonly { lines: readonly { kind: string; text: string }[] }[] }[],
): string {
  const header = files.map((file) => file.path).join('\n');
  const body = files
    .map((file) =>
      file.hunks
        .map((hunk) =>
          hunk.lines
            .map((line) => `${line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}${line.text}`)
            .join('\n'),
        )
        .join('\n'),
    )
    .join('\n');
  return `${header}\n${body}`;
}

function speed(usage: ChatUsage): number | null {
  return usage.outputMs > 0
    ? Math.round(tokensPerSecond(usage.outputTokens, usage.outputMs) * 10) / 10
    : null;
}

const PHASE_LABELS: Record<TaskPhase, string> = {
  plan: 'Plan de modification',
  edit: 'Modification dans la copie isolée',
  test: 'Série de tests (liste fixe, sans modèle)',
  review: 'Revue du diff testé',
  diagnose: 'Diagnostic des échecs',
  fix: 'Correction',
};

/**
 * Missions sur Jarvis ou sur un projet : objectif et questions (REASONER),
 * conception (ARCHITECT, DEBUGGER ou DOCUMENTATION) ou création du projet,
 * puis la boucle de modification existante, avec REVIEWER et DEBUGGER
 * branchés dessus. Le routeur est fait de règles fixes ; chaque rôle prend
 * le modèle choisi par l'utilisateur.
 */
const STOPPED_SUMMARY = 'Annulée à ta demande.';
const BUSY: readonly MissionStatus[] = ['running', 'waiting-answers', 'task'];

export const LAUNCH_STOPPED = 'Mission annulée avant de commencer.';

export class MissionWorkflow {
  private current: MissionState | null = null;
  /** Mission de la dernière tâche de code finie : c'est elle qu'« Appliquer » concerne. */
  private taskMission: MissionState | null = null;
  /** Dernier contrôle de difficulté (5.0.1). */
  private gate: MissionGate | null = null;
  private history: MissionSummary[] | null = null;
  private historyProject: string = MISSION_PROJECT_ID;
  private decisions: string[] = [];
  /** Projet de la mission en cours (null pour « Nouveau projet » avant sa création). */
  private project: ResolvedProject | null = null;
  private memory = '';
  /** Mission que l'utilisateur vient d'annuler. */
  private stopAsked: string | null = null;
  private readonly bornAt = Date.now();
  private flow = 0;
  /** Un lancement qui n'a pas encore créé sa mission (Ollama répond, copie vérifiée). */
  private starting = false;
  private launchStop = false;
  /** Conception gardée d'une mission reprise, consommée une fois. */
  private keptDesign: KeptWork['design'] = null;
  private lastModel: string | null = null;
  private modelPlan: Map<SpecialistRole, RoleModelRoute> | null = null;
  private activeRole: SpecialistRole | null = null;
  private counters = new Map<TaskPhase, number>();
  private open = new Map<TaskPhase, string>();
  /** Un seul nouvel essai d’écriture si le gabarit est encore intact. */
  private levelRetried = false;
  /** Méthodes appliquées pendant la tâche, à régler après les tests. */
  private appliedMethodIds: string[] = [];
  private uncertainMethodIds: string[] = [];
  private failedSkillIds: string[] = [];
  /** Lignes écrites par cette mission, pas un journal externe. */
  private auditLines: string[] = [];
  /** Déchargements en série : un modèle à la fois, même après un délai. */
  private readonly modelSwitch = createModelSwitch();

  constructor(
    private readonly host: MissionHost,
    private readonly deps: MissionDeps,
  ) {}

  private get now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  view(): Pick<DeveloperState, 'mission' | 'missions' | 'missionsProject' | 'missionDecisions' | 'missionGate'> {
    return {
      mission: this.current,
      missions: this.history,
      missionsProject: this.historyProject,
      ...(this.decisions.length ? { missionDecisions: this.decisions } : {}),
      missionGate: this.gate && !this.gate.ok ? this.gate : null,
    };
  }

  private get profile(): ProjectProfile {
    return this.project?.profile ?? JARVIS_PROJECT_PROFILE;
  }

  /** Rattachement des entrées du journal à la mission en cours. */
  scope(): AuditScope | undefined {
    const mission = this.current;
    if (!mission || (mission.status !== 'running' && mission.status !== 'task')) return undefined;
    return {
      projectId: mission.projectId,
      missionId: mission.id,
      ...(this.activeRole ? { role: this.activeRole } : {}),
    };
  }

  private developer() {
    return this.deps.settings().developer;
  }

  private modelFor(role: SpecialistRole): string {
    if (role === 'CODER' && this.current?.coderOverride?.model)
      return this.current.coderOverride.model;
    const routed = this.modelPlan?.get(role);
    if (routed) return routed.model;
    return resolveRoleModel(role, this.developer())!;
  }

  private async repoMapOutline(root: string): Promise<string> {
    const listed = await this.deps.run({
      program: 'git',
      args: ['ls-files'],
      cwd: root,
      display: 'git ls-files',
      timeoutMs: 30_000,
      maxBytes: 400_000,
    });
    if (listed.code !== 0) return '';
    const paths = listed.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    return summarizeRepoTree(paths);
  }

  private enrichedPlanContext(base: string): string {
    const mission = this.current;
    const parts = [base];
    if (mission?.discussionContext?.trim()) parts.push(mission.discussionContext.trim());
    if (mission?.projectDecisions?.length)
      parts.push(
        `Décisions mémorisées du projet :\n${formatProjectDecisions(mission.projectDecisions)}`,
      );
    return parts.join('\n\n');
  }

  private gameFilesWritten(): boolean {
    return gameFolderWritten(this.project?.root);
  }

  /**
   * Tests verts, mais revue non faite (5.0.78) ou relecteur qui dit que le code contredit la demande (03w). La mission
   * n'est pas « réussie », mais un projet neuf est quand même livré dans son propre dossier : ce n'est pas la copie de
   * l'utilisateur. Rend la phrase de tête du verdict, ou null.
   */
  private toReview(mission: MissionState): string | null {
    const review = this.host.currentTask()?.review;
    if (mission.verdict !== null || mission.status !== 'finished') return null;
    if (review?.skipped) return REVIEW_SKIPPED_VERDICT;
    return review?.contradicts ? reviewContradictsVerdict(review.contradicts) : null;
  }

  private levelIsDelivered(): boolean {
    return levelDelivered(this.project?.root);
  }

  /** Une seule ligne de chat pour un verrou du journal. Le gabarit intact n’est pas un jeu. */
  private rememberJournal(savedInPlace: boolean): string {
    const mission = this.current!;
    const line = this.levelIsDelivered()
      ? journalOutcomeLine(true, savedInPlace)
      : this.gameFilesWritten()
        ? TEMPLATE_STILL_LINE
        : journalOutcomeLine(false, false);
    if (mission.journalNote !== line) {
      mission.journalNote = line;
      this.deps.onMissionChatLine?.(line);
    }
    return line;
  }

  private async persist(): Promise<void> {
    if (!this.current) return;
    const started = this.now;
    let announced = false;
    const announce = setTimeout(() => {
      announced = true;
      this.trace('journal-save', 'start');
      this.host.emit();
    }, 250);
    this.current.updatedAt = this.now;
    let mode: 'renamed' | 'in-place' | 'lost' = 'renamed';
    try {
      mode = await this.deps.store.save(this.current);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      clearTimeout(announce);
      if (!isJournalLock(error)) {
        this.trace('journal-save', 'error', { startedAt: started, error: message });
        this.host.emit();
        throw error;
      }
      this.trace('journal-save', 'timeout', { startedAt: started, error: message });
      this.host.emit();
      mode = 'lost';
    }
    clearTimeout(announce);
    if (mode !== 'renamed') {
      const delivered = this.levelIsDelivered();
      const line = delivered
        ? journalOutcomeLine(true, mode === 'in-place')
        : this.gameFilesWritten()
          ? TEMPLATE_STILL_LINE
          : journalOutcomeLine(false, false);
      const noteChanged = this.current.journalNote !== line;
      this.current.journalNote = line;
      if (noteChanged) this.deps.onMissionChatLine?.(line);
      if (noteChanged && mode === 'in-place') {
        try {
          await this.deps.store.save(this.current);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          if (!isJournalLock(error)) {
            this.trace('journal-save', 'error', { startedAt: started, error: message });
            this.host.emit();
            throw error;
          }
          this.trace('journal-save', 'timeout', { startedAt: started, error: message });
          this.host.emit();
        }
      }
      if (!delivered && !this.gameFilesWritten()) throw new Error(line);
    }
    if (announced && mode !== 'lost') {
      this.trace('journal-save', 'end', { startedAt: started });
      this.host.emit();
    }
    this.historyProject = this.current.projectId;
    try {
      this.history = await this.deps.store.list(this.current.projectId);
    } catch {
      /* la liste peut manquer : la mission en mémoire reste valable */
    }
    this.host.emit();
  }

  /**
   * Déplacement du journal après un changement de projet.
   * Un verrou ou un appel qui ne revient pas est tracé, puis relancé :
   * l’appelant décide si le dossier du jeu existe déjà.
   */
  private async moveJournal(mission: MissionState, from: string): Promise<void> {
    const started = this.now;
    this.trace('journal-move', 'start');
    this.host.emit();
    try {
      await this.deps.store.move(mission, from);
      this.trace('journal-move', 'end', { startedAt: started });
      this.host.emit();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.trace('journal-move', isJournalLock(error) ? 'timeout' : 'error', {
        startedAt: started,
        error: message,
      });
      this.host.emit();
      throw error;
    }
  }

  /** Écriture sans attente (ligne de mission, échec) : une erreur de disque ne casse pas la mission. */
  private persistLater(): void {
    this.persist().catch(() => undefined);
  }

  private patch(id: string, patch: Partial<MissionStep>): void {
    if (this.current) patchStep(this.current, id, patch, this.now);
    this.persistLater();
  }

  private trace(
    step: string,
    status: 'start' | 'end' | 'error' | 'wait' | 'timeout' | 'cancel',
    extra: { agentId?: string; model?: string; error?: string; startedAt?: number } = {},
  ): void {
    const at = new Date(this.now).toISOString();
    const missionId = this.current?.id ?? '-';
    const durationMs =
      extra.startedAt !== undefined ? Math.max(0, this.now - extra.startedAt) : undefined;
    const line = [
      at,
      `mission=${missionId}`,
      extra.agentId ? `agent=${extra.agentId}` : '',
      `step=${step}`,
      extra.model ? `model=${extra.model}` : '',
      `status=${status}`,
      durationMs !== undefined ? `durationMs=${durationMs}` : '',
      extra.error ? `error=${extra.error.replace(/\s+/g, ' ').slice(0, 240)}` : '',
    ]
      .filter(Boolean)
      .join(' ');
    this.auditLines.push(line);
    if (this.auditLines.length > 40) this.auditLines.shift();
    this.deps.log?.(line);
  }

  private agent(
    id: string,
    patch: Partial<MissionAgentState> & { status?: MissionAgentStatus },
  ): void {
    const mission = this.current;
    if (!mission) return;
    mission.agents ??= [];
    const found = mission.agents.find((agent) => agent.id === id);
    if (!found) return;
    if (patch.status === 'running' && !claimAgent(found)) return;
    const previous = found.status;
    Object.assign(found, patch);
    if (patch.status === 'running' && previous === 'pending') {
      found.startedAt = this.now;
      this.trace('agent', 'start', { agentId: found.id, model: found.model });
    }
    if (patch.status && patch.status !== previous) {
      const line =
        patch.status === 'running'
          ? `${found.name} : en cours.`
          : patch.status === 'done' || patch.status === 'failed' || patch.status === 'cancelled'
            ? developerStepSentence({
                name: found.name,
                status: patch.status,
                detail: found.detail,
                files: found.files,
                error: found.error,
              })
            : '';
      if (line) this.deps.onMissionChatLine?.(line);
    }
    if (
      (patch.status === 'done' || patch.status === 'failed' || patch.status === 'cancelled') &&
      found.finishedAt === undefined
    ) {
      found.finishedAt = this.now;
      this.trace(
        'agent',
        patch.status === 'cancelled' ? 'cancel' : patch.status === 'failed' ? 'error' : 'end',
        {
          agentId: found.id,
          model: found.model,
          error: found.error,
          startedAt: found.startedAt,
        },
      );
    }
    mission.updatedAt = this.now;
    this.persistLater();
  }

  /** Ferme les agents encore ouverts. `done` n’est jamais posé ici : il faut un résultat vérifiable. */
  private closeOpenAgents(message: string, mode: 'failed' | 'cancelled'): void {
    const mission = this.current;
    if (!mission?.agents?.length) return;
    const seed = mission.agents.find((agent) => agent.status === 'failed')?.id;
    let agents = mission.agents;
    if (seed) agents = haltDependents(agents, seed, message, mode);
    mission.agents = agents.map((agent) => {
      if (agent.status !== 'pending' && agent.status !== 'running') return agent;
      const label = mode === 'failed' ? 'échec' : 'annulé';
      this.deps.onMissionChatLine?.(
        `${agent.name} : ${label}. ${message.replace(/\s+/g, ' ').slice(0, 160)}`,
      );
      return {
        ...agent,
        status: mode,
        error: (agent.error ?? message).slice(0, 300),
        finishedAt: agent.finishedAt ?? this.now,
      };
    });
  }

  private installSupervisorPlan(plan: SupervisorPlan, model: string): void {
    const mission = this.current!;
    mission.supervisor = plan;
    const supervisor = mission.agents?.find((agent) => agent.id === 'supervisor');
    mission.agents = [
      supervisor ?? {
        id: 'supervisor',
        name: 'Superviseur',
        role: 'architecture',
        brief: 'Découper la demande et contrôler chaque résultat.',
        context: mission.request,
        modelRequired: true,
        dependsOn: [],
        status: 'done',
        model,
      },
      ...plan.tasks.map(
        (task): MissionAgentState => {
          const modelRequired =
            task.role === 'architecture' ||
            task.role === 'code' ||
            task.role === 'correction';
          return {
            ...task,
            modelRequired,
            status: 'pending',
            ...(modelRequired ? { model } : {}),
          };
        },
      ),
    ];
    this.persistLater();
  }

  private agentByRole(role: SupervisorAgentRole): MissionAgentState | undefined {
    return this.current?.agents?.find((agent) => agent.role === role && agent.id !== 'supervisor');
  }

  private setAgentRole(
    role: SupervisorAgentRole,
    status: MissionAgentStatus,
    detail?: string,
    extra: Partial<MissionAgentState> = {},
  ): void {
    const found = this.current?.agents?.find(
      (agent) =>
        agent.role === role &&
        agent.id !== 'supervisor' &&
        (status === 'running' ? agent.status === 'pending' : agent.status === 'running'),
    ) ?? this.agentByRole(role);
    if (!found) return;
    this.agent(found.id, { status, ...(detail ? { detail } : {}), ...extra });
  }

  private ensureFixAgent(detail: string): MissionAgentState {
    const mission = this.current!;
    const running = mission.agents?.find(
      (agent) => agent.role === 'correction' && agent.status === 'running',
    );
    if (running) return running;
    const count = (mission.agents ?? []).filter((agent) => agent.role === 'correction').length + 1;
    const coder = this.modelFor('CODER');
    const agent: MissionAgentState = {
      id: `fix-${count}`,
      name: `Correcteur ${count}`,
      role: 'correction',
      brief: 'Lire l’erreur réelle, corriger sa cause et relancer les vérifications.',
      context: detail,
      modelRequired: true,
      dependsOn: [this.agentByRole('test')?.id ?? 'code'],
      status: 'running',
      model: coder,
      detail,
      startedAt: this.now,
    };
    mission.agents ??= [];
    mission.agents.push(agent);
    this.persistLater();
    return agent;
  }

  /**
   * Un seul modèle Ollama chargé. 20 s pour la liste et chaque déchargement.
   * `lastModel` n’est posé qu’après la vérification. Un délai n’est pas retenté :
   * la requête sous-jacente peut encore tourner.
   */
  private async switchModel(model: string, signal?: AbortSignal): Promise<void> {
    const started = this.now;
    // Hors d'une étape, rien ne porte l'annulation : « annule » (`askStop`) arrête aussi l'attente.
    const stop = new AbortController();
    const watch = setInterval(() => {
      if (signal?.aborted || this.stopping()) stop.abort();
    }, 200);
    this.trace('ollama', 'start', { model, startedAt: started });
    const once = () =>
      this.modelSwitch.switchTo({
        api: this.deps.ollama(),
        model,
        log: (line) => this.deps.log?.(line),
        // Une phrase dite à Jarvis pendant le changement recharge son modèle : la mission attend, elle ne s'arrête pas.
        settle: () => this.host.pause(model, stop.signal),
        signal: stop.signal,
      });
    try {
      await once();
    } catch (error) {
      const recoverable = error instanceof ModelSwitchError && error.kind === 'call';
      const message = error instanceof Error ? error.message : String(error);
      this.trace('ollama', error instanceof ModelSwitchError && error.kind === 'timeout' ? 'timeout' : 'error', {
        model,
        error: message,
        startedAt: started,
      });
      if (!recoverable) throw error;
      this.trace('ollama', 'wait', { model, error: 'nouvel essai après une erreur de contact' });
      await once();
    } finally {
      clearInterval(watch);
    }
    this.lastModel = model;
    this.trace('ollama', 'end', { model, startedAt: started });
  }

  private async resources(model: string, cwd: string): Promise<MissionStep['resources']> {
    const loaded = (await this.deps.ollama().running()).find((m) => m.name === model);
    const gpu = await readGpuMemory(this.deps.run, cwd);
    return {
      vramBytes: loaded?.sizeVramBytes ?? null,
      ramBytes: loaded ? Math.max(0, loaded.sizeBytes - loaded.sizeVramBytes) : null,
      gpuUsedMiB: gpu.probe === 'ok' ? (parseNvidiaSmi(gpu.output)[0]?.usedMiB ?? null) : null,
    };
  }

  private code(model: string) {
    return createCodeAIProvider(this.deps.registry, {
      model,
      baseUrl: this.deps.ollama().baseUrl,
      options: this.deps.modelOptions(model),
      fetch: headContext.fetch,
    });
  }

  /** Lance un spécialiste et met à jour sa ligne : modèle, tours, fichiers lus, sortie, ressources. */
  private async specialist<T>(
    stepId: string,
    role: SpecialistRole,
    call: Omit<SpecialistCall<T>, 'role' | 'signal' | 'beforeRound'>,
    signal: AbortSignal,
    cwd: string,
  ): Promise<SpecialistRun<T>> {
    const model = this.modelFor(role);
    await this.switchModel(model, signal);
    this.activeRole = role;
    this.patch(stepId, { status: 'running', model, detail: `${ROLE_LABELS[role]} au travail` });
    try {
      const run = await runSpecialist(this.code(model), {
        ...call,
        role,
        signal,
        beforeRound: () => this.host.pause(model, signal),
      });
      const files = [
        ...new Set(
          run.calls
            .map((c) => c.arguments.path)
            .filter((p): p is string => typeof p === 'string' && p.length > 0),
        ),
      ];
      this.patch(stepId, {
        status: 'done',
        output: run.output,
        rounds: run.rounds,
        files,
        tokPerSec: speed(run.usage),
        detail: run.retried ? 'réponse reformulée une fois' : 'réponse au format',
        resources: await this.resources(model, cwd),
      });
      return run;
    } catch (error) {
      this.patch(stepId, signal.aborted ? { status: 'skipped', detail: 'annulée', error: undefined } : {
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      this.activeRole = null;
    }
  }

  async listMissions(projectId: string = MISSION_PROJECT_ID): Promise<DeveloperState> {
    this.historyProject = projectId;
    this.history = await this.deps.store.list(projectId);
    this.decisions = await this.deps.projects.decisions(projectId).catch(() => []);
    return this.host.emit();
  }

  async openMission(id: string, projectId: string = MISSION_PROJECT_ID): Promise<DeveloperState> {
    // `flow` : une mission finie qui n'a pas encore écrit sa fin ne se fait pas prendre la place.
    if (this.flow > 0 || (this.current && (this.current.status === 'running' || this.current.status === 'task')))
      return this.host.notice('Une mission est en cours : attends sa fin ou annule-la.');
    const mission = await this.deps.store.load(projectId, id);
    if (!mission) return this.host.notice('Mission introuvable.');
    // Restée « en cours » sur le disque alors que rien ne tourne : sans ça, elle bloquait les suivantes.
    if (wasInterrupted(mission)) await this.closeInterrupted(mission);
    this.current = mission;
    this.project = null;
    return this.host.emit();
  }

  private async closeInterrupted(
    mission: MissionState,
    summary = 'Interrompue avant la fin (Jarvis s’est arrêté pendant qu’elle travaillait).',
  ): Promise<void> {
    mission.status = 'cancelled';
    mission.verdict = 'stopped';
    mission.summary = summary;
    for (const step of mission.steps)
      if (step.status === 'running' || step.status === 'waiting') patchStep(mission, step.id, { status: 'skipped' }, this.now);
    await this.deps.store.save(mission).catch(() => undefined);
  }

  /**
   * Missions coupées par la fermeture de Jarvis : leur fichier dit encore « en cours ». La plus récente revient
   * à l'écran, avec ce qui s'est passé (tâche 03i). Une question en attente survit : elle n'est pas touchée.
   */
  async recoverInterrupted(projectIds: readonly string[]): Promise<MissionState | null> {
    let newest: MissionState | null = null;
    for (const projectId of new Set(projectIds)) {
      for (const item of await this.deps.store.list(projectId).catch(() => [])) {
        if (!wasInterrupted(item) || item.createdAt >= this.bornAt || item.id === this.current?.id) continue;
        const mission = await this.deps.store.load(projectId, item.id);
        if (!mission || !wasInterrupted(mission)) continue;
        await this.closeInterrupted(mission);
        if (!newest || mission.createdAt > newest.createdAt) newest = mission;
      }
    }
    if (!newest) return null;
    const busy = this.flow > 0 || (this.current !== null && BUSY.includes(this.current.status));
    if (!busy && (!this.current || this.current.createdAt < newest.createdAt)) {
      this.current = newest;
      this.project = null;
    }
    return newest;
  }

  /** Reprend une mission arrêtée en route : objectif, réponses et conception gardés, code refait. */
  async resume(id: string, projectId: string = MISSION_PROJECT_ID): Promise<DeveloperState> {
    if (this.current && wasInterrupted(this.current))
      return this.host.notice('Une mission est en cours : attends sa fin ou annule-la.');
    const old = await this.deps.store.load(projectId, id);
    if (!old) return this.host.notice('Mission introuvable.');
    if (!canResume(old)) return this.host.notice('Cette mission ne peut pas être reprise.');
    const kept = keptWork(old);
    const state = await this.start(old.kind, old.request, old.skipQuestions, projectId, undefined, {
      ...(old.discussionContext ? { discussionContext: old.discussionContext } : {}),
      ...(old.projectDecisions ? { projectDecisions: old.projectDecisions } : {}),
      resume: { from: old, kept },
    });
    return state;
  }

  /** Notes du projet et fiche de travail, données aux spécialistes et à la discussion du projet. */
  async loadMemory(projectId: string, options: { decisions?: boolean } = {}): Promise<string> {
    const notes = await this.deps.projects.memoryNotes(projectId);
    const history = (await this.deps.store.list(projectId)).filter(
      (m) => m.id !== this.current?.id || !BUSY.includes(m.status),
    );
    const decisions =
      options.decisions === false ? [] : await this.deps.projects.decisions(projectId);
    return memoryBlock(notes, history, decisions);
  }

  /** La mission dont vient la tâche de code affichée. */
  taskMissionId(): string | null {
    const task = this.host.currentTask();
    return task && this.taskMission?.taskId === task.id ? this.taskMission.id : null;
  }

  /** « Appliquer » ou « Annuler l'application » : la fiche dit si le travail est dans le projet. */
  async noteApplied(): Promise<void> {
    const mission = this.taskMission;
    const task = this.host.currentTask();
    if (!mission || !task?.applied || mission.taskId !== task.id) return;
    const applied = task.applied.revertedAt === null;
    if (mission.applied === applied) return;
    mission.applied = applied;
    // Le journal d'une mission ne fait jamais échouer une fusion déjà faite.
    await this.deps.store.save(mission).catch(() => undefined);
    if (this.historyProject === mission.projectId && this.history)
      this.history = await this.deps.store.list(mission.projectId);
  }

  /** Qui écrira le code d'une mission, avec la phrase à dire si ce n'est pas le modèle choisi. */
  private chooseCoder(
    kind: MissionKind,
    models: ReadonlyArray<{ name: string; parameterSize?: string; family?: string }>,
    plan: Map<SpecialistRole, RoleModelRoute>,
  ): { model: string; pull: string | null; reason: string } {
    const installed = new Set(models.map((m) => m.name));
    const developer = this.developer();
    const plannedCoder = plan.get('CODER');
    const selectedCoder = plannedCoder?.model ?? developer.codeModel.trim();
    const creationCoder =
      !this.deps.unattended && (kind === 'new-project' || kind === 'modify' || kind === 'fix' || kind === 'skill')
        ? chooseCreationCoder({
            selected: selectedCoder,
            chatModel: developer.chatModel,
            installed,
            parameterSize: (name) => models.find((model) => model.name === name)?.parameterSize,
            family: (name) => models.find((model) => model.name === name)?.family,
            // 5.0.78 : un Codeur choisi dans « Modèle par rôle » n'est pas remplacé par la règle 6 Go stricte.
            userChosen: plannedCoder?.reason === 'user-role',
          })
        : { model: selectedCoder, pull: null, reason: '' };
    const wantedCoder = developer.roleModels?.CODER?.trim() ?? '';
    if (plannedCoder && !creationCoder.reason && creationCoder.model && wantedCoder && !installed.has(wantedCoder) && creationCoder.model !== wantedCoder)
      creationCoder.reason = `Codeur : tu as choisi « ${wantedCoder} », qui n’est pas dans Ollama. C’est « ${creationCoder.model} » qui écrit le code.`;
    return creationCoder;
  }

  /** Le même choix que `start`, sans rien lancer : la carte montre le modèle qui écrira (tâche 03h). */
  async plannedCoder(kind: MissionKind): Promise<{ model: string; reason: string } | null> {
    const status = await this.deps.ollama().status();
    const installed = new Set(status.models.map((m) => m.name));
    const plan = buildMissionModelPlan(kind, this.developer(), installed, (await this.deps.modelRuns?.()) ?? [], this.deps.realBenches?.());
    if (!(plan instanceof Map)) return null;
    const { model, reason } = this.chooseCoder(kind, status.models, plan);
    return model ? { model, reason } : null;
  }

  /** À appeler avant d'arrêter le travail : la suite sait que c'est voulu. */
  askStop(): void {
    this.stopAsked = this.current?.id ?? null;
  }

  /** Abandonne la mission affichée quand rien ne tourne : question en attente, ou arrêt en route (tâche 03i). */
  async abandon(): Promise<boolean> {
    const mission = this.current;
    if (!mission || mission.status === 'finished' || mission.status === 'cancelled') return false;
    const message = STOPPED_SUMMARY;
    this.closeOpenAgents(message, 'cancelled');
    await this.closeInterrupted(mission, message);
    return true;
  }

  /** Travail des essais d'avant, pour le relecteur seulement ; vidé à chaque nouvelle mission. */
  private earlierDiff: string | undefined;

  /**
   * Un lancement ou une suite, du début à la fin, attentes comprises (modèle qui charge, git) : tant que ça
   * dure, « annulée » ne se dit pas et une autre mission ne part pas.
   */
  private async track(work: () => Promise<DeveloperState>): Promise<DeveloperState> {
    this.flow += 1;
    try {
      return await work();
    } finally {
      this.flow -= 1;
      if (this.flow === 0 && this.stopAsked !== null) {
        const mine = this.stopAsked === this.current?.id;
        this.stopAsked = null;
        if (mine && (await this.abandon())) this.host.emit();
      }
    }
  }

  working(): boolean {
    return this.flow > 0;
  }

  isStarting(): boolean {
    return this.starting;
  }

  /** « Annule » avant que la mission existe : elle ne sera pas créée. */
  stopLaunch(stop: boolean): void {
    this.launchStop = stop;
  }

  /** La mission dont vient la tâche affichée ; ce n'est pas toujours la dernière lancée. */
  taskOwner(): { id: string; projectId: string } | null {
    return this.taskMissionId() ? { id: this.taskMission!.id, projectId: this.taskMission!.projectId } : null;
  }

  /** Vrai quand l'utilisateur a annulé la mission qui travaille : rien de neuf ne doit commencer. */
  stopping(): boolean {
    return this.flow > 0 && this.stopAsked !== null && this.stopAsked === this.current?.id;
  }

  async start(
    kind: MissionKind,
    request: string,
    skipQuestions: boolean,
    projectId: string = MISSION_PROJECT_ID,
    link?: { missionId: string; index: number },
    chatExtras?: MissionStartExtras,
  ): Promise<DeveloperState> {
    if (this.flow > 0) return this.host.notice('Une mission est en cours : attends sa fin ou annule-la.');
    this.starting = true;
    return this.track(() =>
      this.launch(kind, request, skipQuestions, projectId, link, chatExtras).finally(() => {
        this.starting = false;
      }),
    );
  }

  private async launch(
    kind: MissionKind,
    request: string,
    skipQuestions: boolean,
    projectId: string = MISSION_PROJECT_ID,
    link?: { missionId: string; index: number },
    chatExtras?: MissionStartExtras,
  ): Promise<DeveloperState> {
    const text = briefWithoutTrademark(request);
    if (kind === 'new-project') skipQuestions = true;
    if (text.length < (kind === 'question' ? 4 : 8))
      return this.host.notice('Décris la mission en une phrase au moins.');
    if (text.length > 2_000)
      return this.host.notice('Demande trop longue (2 000 caractères au plus).');
    const status = await this.deps.ollama().status();
    const installed = new Set(status.models.map((m) => m.name));
    const plan = buildMissionModelPlan(
      kind,
      this.developer(),
      installed,
      (await this.deps.modelRuns?.()) ?? [],
      this.deps.realBenches?.(),
    );
    if (!(plan instanceof Map)) return this.host.notice(plan.error);
    if (this.deps.unattended) {
      // Personne ne lit la phrase d'un remplacement : le modèle demandé fait tout, ou rien ne part.
      for (const [role, route] of plan) {
        const wanted = this.developer().roleModels?.[role]?.trim();
        if (wanted && route.model !== wanted)
          return this.host.notice(
            `Le modèle demandé « ${wanted} » n’est pas dans Ollama (nom exact attendu, avec « :latest » s’il y est). La mission ne part pas avec un autre.`,
          );
      }
    }
    for (const route of plan.values()) {
      if (route.logLine) this.deps.log?.(`[modèles] ${route.logLine}`);
    }
    this.modelPlan = plan;
    const creationCoder = this.chooseCoder(kind, status.models, plan);
    const coder = creationCoder.model;
    this.gate =
      coder && GATED_MISSION_KINDS.includes(kind)
        ? assessMission(
            kind,
            text,
            modelCapability(
              coder,
              this.deps.realBenches?.().find((b) => b.model === coder),
              status.models.find((m) => m.name === coder)?.parameterSize,
            ),
          )
        : null;
    if (this.gate && !this.gate.ok) return this.host.notice(this.gate.message);
    const creates = kind === 'new-project' || kind === 'skill';
    let project: ResolvedProject | null = null;
    let missionProjectId = NEW_PROJECT_SCOPE;
    if (!creates) {
      const resolved = await this.deps.projects.resolve(projectId);
      if (typeof resolved === 'string') return this.host.notice(resolved);
      project = resolved;
      missionProjectId = project.id;
    } else if (
      kind === 'new-project' &&
      projectId &&
      projectId !== MISSION_PROJECT_ID &&
      projectId !== NEW_PROJECT_SCOPE
    ) {
      const resolved = await this.deps.projects.resolve(projectId);
      if (typeof resolved === 'string') return this.host.notice(resolved);
      missionProjectId = projectId;
    }
    this.project = project;
    this.memory =
      missionProjectId !== NEW_PROJECT_SCOPE
        ? await this.loadMemory(missionProjectId)
        : project
          ? await this.loadMemory(project.id)
          : '';
    if (this.launchStop) return this.host.notice(LAUNCH_STOPPED);
    this.starting = false;
    this.current = createMission({
      id: `${new Date(this.now).toISOString().slice(0, 10)}-${randomId().slice(0, 8)}`,
      projectId: missionProjectId,
      kind,
      request: text,
      skipQuestions,
      now: this.now,
    });
    if (link) this.current.fromProposal = link;
    if (this.gate) this.current.gate = this.gate;
    this.earlierDiff = chatExtras?.earlierDiff;
    if (chatExtras?.discussionContext)
      this.current.discussionContext = chatExtras.discussionContext.slice(0, 24_000);
    const pickedCoder = chatExtras?.coderOverride;
    const override = pickedCoder?.model.trim() ?? '';
    if (pickedCoder && override && installed.has(override)) {
      this.current.coderOverride = { model: override, reason: pickedCoder.reason };
    }
    if (chatExtras?.projectDecisions?.length)
      this.current.projectDecisions = chatExtras.projectDecisions.slice(0, 40);
    if (creationCoder.reason && creationCoder.model !== this.current.coderOverride?.model) {
      this.current.coderOverride = { model: creationCoder.model, reason: creationCoder.reason };
      this.deps.log?.(`[modèles] ${creationCoder.reason}`);
      this.deps.onMissionChatLine?.(creationCoder.reason);
    }
    this.counters.clear();
    this.open.clear();
    this.levelRetried = false;
    this.appliedMethodIds = [];
    this.uncertainMethodIds = [];
    this.failedSkillIds = [];
    this.keptDesign = null;
    const resumed = chatExtras?.resume;
    if (resumed) {
      if (wasInterrupted(resumed.from)) await this.closeInterrupted(resumed.from);
      this.current.resumedFrom = resumed.from.id;
      this.current.goal = resumed.kept.goal;
      this.current.answers = resumed.kept.answers;
      this.keptDesign = resumed.kept.design;
    }
    await this.persist();
    if (link && project) {
      const source = await this.deps.store.load(project.id, link.missionId);
      const proposal = source?.proposals?.[link.index];
      if (source && proposal) {
        proposal.missionId = this.current.id;
        await this.deps.store.save(source);
      }
    }
    const cwd = project?.root ?? homedir();
    if (kind === 'question') return this.answerQuestion(cwd);
    if (kind === 'improve') return this.improveFlow(cwd);
    if (resumed?.kept.goal) {
      const { goal, asks } = resumed.kept;
      if (asks) this.current.status = 'waiting-answers';
      this.patch('goal', {
        status: asks ? 'waiting' : 'done',
        output: goal,
        detail: asks ? `${goal.questions.length} question(s) pour toi` : 'repris de la mission arrêtée',
      });
      await this.persist();
      if (asks) return this.host.emit();
      return this.designAndTask(cwd);
    }
    const state = await this.goalPhase(cwd);
    if (this.current.status !== 'running') return state;
    return creates ? this.factoryAndTask() : this.designAndTask(cwd);
  }

  /** Réponses de l'utilisateur aux questions de l'objectif ; vides = continuer sans répondre. */
  async answer(answers: string[]): Promise<DeveloperState> {
    if (this.flow > 0) return this.host.notice('Une mission est en cours : attends sa fin ou annule-la.');
    return this.track(() => this.goOn(answers));
  }

  private async goOn(answers: string[]): Promise<DeveloperState> {
    const mission = this.current;
    if (!mission || mission.status !== 'waiting-answers')
      return this.host.notice('Aucune mission n’attend de réponse.');
    const creates = mission.kind === 'new-project' || mission.kind === 'skill';
    if (!creates && this.project?.id !== mission.projectId) {
      const resolved = await this.deps.projects.resolve(mission.projectId);
      if (typeof resolved === 'string') return this.host.notice(resolved);
      this.project = resolved;
      this.memory = await this.loadMemory(resolved.id);
    }
    mission.answers = (mission.goal?.questions ?? []).map((question, i) => ({
      question,
      answer: (answers[i] ?? '').slice(0, 1_000),
    }));
    mission.status = 'running';
    this.patch('goal', { status: 'done', detail: 'réponses reçues' });
    return creates ? this.factoryAndTask() : this.designAndTask(this.project!.root);
  }

  private fail(message: string, signal?: AbortSignal): void {
    if (!this.current) return;
    if (signal?.aborted) {
      // Arrêté exprès : l'appel coupé dit « Impossible de contacter Ollama », ce n'est pas une panne (tâche 03i).
      message = STOPPED_SUMMARY;
      this.current.evidence = judgeMissionEvidence({
        id: this.current.id,
        at: this.now,
        goal: this.current.request,
        passCriteria: this.current.goal?.criteria ?? [],
        kind: this.current.kind === 'question' || this.current.kind === 'improve' ? 'non-code' : 'programming',
        cancelled: true,
        audit: this.auditLines,
        toolVersion: process.version,
      });
      this.current.status = 'cancelled';
      this.current.verdict = 'stopped';
      this.current.summary = message;
      this.closeOpenAgents(message, 'cancelled');
      this.trace('mission', 'cancel', { error: message });
      this.persistLater();
      return;
    }
    if (isJournalLock(message)) {
      const delivered = this.levelIsDelivered();
      if (!delivered) {
        const line = this.gameFilesWritten() ? TEMPLATE_STILL_LINE : journalOutcomeLine(false, false);
        if (this.current.journalNote !== line) {
          this.current.journalNote = line;
          this.deps.onMissionChatLine?.(line);
        }
        if (!this.gameFilesWritten()) {
          this.current.status = 'failed';
          this.current.verdict = 'stopped';
          this.current.summary = line;
          this.closeOpenAgents(line, 'failed');
          this.trace('mission', 'end', { error: line });
        }
        this.persistLater();
        return;
      }
      const proven = missionIsProven(this.current);
      if (proven || this.current.verdict === 'failed' || this.current.evidence) {
        if (!this.current.journalNote?.startsWith('Jeu écrit')) this.rememberJournal(false);
        if (proven) {
          this.current.status = 'finished';
          this.current.verdict = 'success';
        }
        this.persistLater();
        return;
      }
      const told = Boolean(this.current.journalNote);
      message = this.current.journalNote?.startsWith('Le jeu')
        ? this.current.journalNote
        : journalOutcomeLine(false, false);
      this.current.journalNote = message;
      this.current.status = 'failed';
      this.current.verdict = 'stopped';
      this.current.summary = message;
      this.closeOpenAgents(message, 'failed');
      this.trace('mission', 'end', { error: message });
      if (!told) this.deps.onMissionChatLine?.(developerMissionFailureLine(message));
      this.persistLater();
      return;
    }
    this.current.status = 'failed';
    this.current.verdict = 'stopped';
    this.current.summary = message;
    this.closeOpenAgents(message, 'failed');
    this.trace('mission', 'end', { error: message });
    this.deps.onMissionChatLine?.(developerMissionFailureLine(message));
    this.persistLater();
  }

  private async answerQuestion(root: string): Promise<DeveloperState> {
    const mission = this.current!;
    const model = this.modelFor('REASONER');
    return this.host.runTask(
      'mission',
      `Mission : ${MISSION_LABELS.question}`,
      [{ id: 'answer', label: 'Raisonnement : réponse (lecture seule)' }],
      async (step, signal) => {
        step('answer', 'running', model);
        await this.switchModel(model, signal);
        this.activeRole = 'REASONER';
        this.patch('answer', { status: 'running', model });
        try {
          const result = await runAsk(
            {
              code: this.code(model),
              tools: this.host.readTools(root),
              read: repoReader(root),
              profile: this.profile,
              signal,
              limit: STEP_LIMITS.answer,
              beforeRound: () => this.host.pause(model, signal),
            },
            mission.request,
          );
          this.patch('answer', {
            status: result.checked.verified > 0 ? 'done' : 'failed',
            output: result.checked,
            rounds: result.rounds,
            files: result.checked.citations.map((c) => c.path),
            tokPerSec: speed(result.usage),
            detail: `${result.checked.verified}/${result.checked.citations.length} citation(s) vérifiée(s)`,
            resources: await this.resources(model, root),
          });
          const verified = result.checked.verified > 0;
          mission.evidence = judgeMissionEvidence({
            id: mission.id,
            at: this.now,
            goal: mission.request,
            passCriteria: ['au moins une citation relue dans le dépôt'],
            kind: 'non-code',
            declaredSuccess: verified,
            initialState: 'lecture seule, sans copie isolée',
            checks: [
              {
                name: 'citations relues',
                kind: 'criterion',
                required: true,
                ran: true,
                passed: verified,
                exitCode: null,
                testsRan: null,
                reason: `${result.checked.verified} citation(s) vérifiée(s) sur ${result.checked.citations.length}`,
              },
            ],
            finalResult: result.checked.answer,
            model,
            toolVersion: process.version,
            audit: this.auditLines,
          });
          const proven = missionVerdictFromEvidence(mission.evidence.status);
          mission.status = proven === 'success' ? 'finished' : 'failed';
          mission.verdict = proven;
          mission.summary = proven === 'success' ? result.checked.answer : mission.evidence.statusReason;
          await this.persist();
          step('answer', 'done');
          return 'Réponse prête (onglet Missions).';
        } catch (error) {
          this.patch('answer', { status: 'failed', error: String(error) });
          this.fail(error instanceof Error ? error.message : String(error), signal);
          throw error;
        } finally {
          this.activeRole = null;
        }
      },
    );
  }

  private async goalPhase(root: string): Promise<DeveloperState> {
    const mission = this.current!;
    return this.host.runTask(
      'mission',
      `Mission : ${MISSION_LABELS[mission.kind]}`,
      [{ id: 'goal', label: 'Raisonnement : objectif, critères et questions' }],
      async (step, signal) => {
        if (mission.kind === 'new-project') {
          const reuseId =
            mission.projectId !== NEW_PROJECT_SCOPE ? mission.projectId : undefined;
          const supervisorModel = this.modelFor('CODER');
          mission.agents = [
            {
              id: 'supervisor',
              name: 'Superviseur',
              role: 'architecture',
              brief: 'Lire l’ordre, créer les agents nécessaires et contrôler leurs résultats.',
              context: mission.request,
              modelRequired: true,
              dependsOn: [],
              status: 'running',
              model: supervisorModel,
              startedAt: this.now,
            },
          ];
          this.deps.onMissionChatLine?.(
            `▶ Superviseur (${supervisorModel}) — découpe la demande en agents`,
          );
          const supervisorPromise = (async (): Promise<SupervisorPlan> => {
            try {
              const run = await this.specialist(
                'supervisor',
                'CODER',
                {
                  system: supervisorSystem(),
                  prompt: supervisorPrompt(mission.request),
                  schema: supervisorPlanSchema,
                  limit: STEP_LIMITS.goal,
                },
                signal,
                homedir(),
              );
              return run.output;
            } catch (error) {
              if (!(error instanceof SpecialistError) || signal.aborted) {
                const message = error instanceof Error ? error.message : String(error);
                this.agent('supervisor', { status: 'failed', error: message.slice(0, 300) });
                throw error;
              }
              const fallback = fallbackSupervisorPlan(mission.request);
              this.patch('supervisor', {
                status: 'done',
                output: fallback,
                detail: `plan local de secours : ${error.message}`,
                error: undefined,
              });
              return fallback;
            }
          })();
          this.patch('scaffold', { status: 'running', detail: 'dossier du projet' });
          step('scaffold', 'running');
          this.deps.onMissionChatLine?.(
            developerAgentStarted('preparer', 'prépare le dossier du projet'),
          );
          const scaffoldPromise = this.deps.projects.scaffoldMissionFolder(
            mission.request,
            reuseId,
          );
          this.patch('web-research', { status: 'running', detail: 'recherche sur le web' });
          step('web-research', 'running');
          this.deps.onMissionChatLine?.(
            developerAgentStarted('web', 'cherche comment construire ce type de projet'),
          );
          const webPromise = (async () => {
            const query = webResearchQueryForRequest(mission.request);
            const summary = await this.deps.webResearch?.(query, mission.request);
            return summary ?? null;
          })();
          const [scaffoldOutcome, webSummary, supervisorPlan] = await Promise.all([
            scaffoldPromise,
            webPromise,
            supervisorPromise,
          ]);
          this.installSupervisorPlan(supervisorPlan, supervisorModel);
          this.agent('supervisor', {
            status: 'done',
            detail: `${supervisorPlan.tasks.length} agent(s) créé(s) selon la demande`,
            output: supervisorPlan,
          });
          this.deps.onMissionChatLine?.(
            developerStepSentence({
              name: 'Superviseur',
              status: 'done',
              detail: `${supervisorPlan.tasks.length} agent(s) créé(s) selon la demande`,
            }),
          );
          if (typeof scaffoldOutcome === 'string') {
            this.setAgentRole('préparation', 'failed', scaffoldOutcome, { error: scaffoldOutcome });
            this.patch('scaffold', { status: 'failed', detail: scaffoldOutcome });
            step('scaffold', 'failed', scaffoldOutcome);
            throw new Error(scaffoldOutcome);
          }
          const fromScope = mission.projectId;
          mission.projectId = scaffoldOutcome.projectId;
          // Avant le déplacement du journal : la phrase du Superviseur est déjà en file,
          // et ce déplacement rend la main. Le chat doit connaître le dossier avant ça.
          this.deps.onMissionFocusProject?.(scaffoldOutcome.projectId);
          if (fromScope !== mission.projectId) await this.moveJournal(mission, fromScope);
          this.patch('scaffold', { status: 'done', detail: scaffoldOutcome.path });
          this.trace('folder', 'end', { agentId: 'prepare' });
          this.setAgentRole(
            'préparation',
            'done',
            scaffoldOutcome.alreadyThere
              ? `déjà là ${scaffoldOutcome.path}`
              : scaffoldOutcome.path,
          );
          step('scaffold', 'done', scaffoldOutcome.path);
          if (webSummary) {
            this.patch('web-research', { status: 'done', detail: webSummary.chatLine.slice(0, 160) });
            step('web-research', 'done', webSummary.chatLine.slice(0, 80));
            mission.discussionContext = `${mission.discussionContext ?? ''}\n\n${webSummary.coderBlock}\n\n${webSummary.chatLine}`.slice(
              0,
              24_000,
            );
            this.setAgentRole('recherche', 'done', webSummary.chatLine.slice(0, 200));
            if (!this.agentByRole('recherche')) {
              this.deps.onMissionChatLine?.(
                developerStepSentence({
                  name: 'Recherche',
                  status: 'done',
                  detail: webSummary.chatLine.replace(/^Recherche web : /, '').slice(0, 140),
                }),
              );
            }
          } else {
            this.patch('web-research', { status: 'skipped', detail: 'recherche web indisponible' });
            step('web-research', 'done', 'sans résultat exploitable');
            const detail = 'aucune source exploitable, je continue avec le gabarit';
            this.setAgentRole('recherche', 'done', detail);
            if (!this.agentByRole('recherche')) {
              this.deps.onMissionChatLine?.(
                developerStepSentence({ name: 'Recherche', status: 'done', detail }),
              );
            }
          }
          await this.persist();
        }
        step('goal', 'running');
        try {
          let output: GoalOutput;
          // Carte 12 — boucle libre : les mots de la demande, rien d'autre. Un objectif écrit avant d'avoir vu le code
          // inventait des exigences, que le codeur suivait et que le relecteur réclamait (testeur, 31 décembre).
          if ((mission.kind === 'new-project' && mission.skipQuestions) || this.libre()) {
            output = fallbackGoal(mission.request, mission.kind);
            this.patch('goal', {
              status: 'done',
              output,
              detail: this.libre() ? 'boucle libre : ta demande, mot pour mot' : 'objectif direct, sans questionnaire',
            });
          } else {
            try {
              const run = await this.specialist(
                'goal',
                'REASONER',
                {
                  system: goalSystem(
                    this.project || !createsProject(mission.kind)
                      ? this.profile
                      : NEW_PROJECT_CONTEXT,
                    mission.skipQuestions ? 0 : MAX_GOAL_QUESTIONS,
                  ),
                  prompt: this.memory
                    ? `${goalPrompt(mission.request)}\n\nMémoire du projet :\n${this.memory}`
                    : goalPrompt(mission.request),
                  schema: goalSchema,
                  limit: STEP_LIMITS.goal,
                },
                signal,
                root,
              );
              output = run.output;
            } catch (error) {
              if (!(error instanceof SpecialistError) || signal.aborted) throw error;
              output = fallbackGoal(mission.request, mission.kind);
              this.patch('goal', {
                status: 'done',
                output,
                detail: `objectif de secours, tiré de ta demande : ${error.message}`,
                error: undefined,
              });
            }
          }
          const goal = {
            ...output,
            questions: mission.skipQuestions ? [] : output.questions.slice(0, MAX_GOAL_QUESTIONS),
          };
          mission.goal = goal;
          if (goal.questions.length) {
            mission.status = 'waiting-answers';
            this.patch('goal', {
              status: 'waiting',
              detail: `${goal.questions.length} question(s) pour toi`,
            });
            // Écrites avant d'être montrées : PC éteint pendant l'attente, elles se retrouvent.
            await this.persist();
            step('goal', 'done', 'questions posées');
            return 'L’objectif est prêt ; réponds aux questions (onglet Missions) pour continuer.';
          }
          await this.persist();
          step('goal', 'done', goal.goal);
          return 'Objectif prêt.';
        } catch (error) {
          this.fail(error instanceof Error ? error.message : String(error), signal);
          throw error;
        }
      },
    );
  }

  private async learningContext(query: string): Promise<string> {
    try {
      return (await this.deps.learningRecall?.(query)) ?? '';
    } catch {
      return '';
    }
  }

  private brief(): MissionBrief {
    const mission = this.current!;
    return {
      request: mission.request,
      goal: mission.goal,
      answers: mission.answers,
      ...(this.memory ? { memory: this.memory } : {}),
    };
  }

  /** Carte 12 — cette mission suit-elle la boucle libre ? */
  private libre(): boolean {
    const kind = this.current?.kind;
    return this.developer().boucleLibre === true && (kind === 'modify' || kind === 'fix');
  }

  private async designAndTask(root: string): Promise<DeveloperState> {
    const mission = this.current!;
    // La boucle libre comprend, cherche et change dans la même conversation : pas de conception à part.
    if (this.libre()) {
      this.patch('design', { status: 'skipped', detail: 'boucle libre : le codeur cherche lui-même' });
      return this.codeFromDesign(root, briefBlock(this.brief()));
    }
    const role = (
      mission.kind === 'fix'
        ? 'DEBUGGER'
        : mission.kind === 'document'
          ? 'DOCUMENTATION'
          : 'ARCHITECT'
    ) as 'ARCHITECT' | 'DEBUGGER' | 'DOCUMENTATION';
    let context = '';
    const kept = this.keptDesign;
    this.keptDesign = null;
    if (kept) {
      context = designContext(role, kept, this.brief());
      this.patch('design', { status: 'done', output: kept, detail: 'reprise de la mission arrêtée' });
      return this.codeFromDesign(root, context);
    }
    const designed = await this.host.runTask(
      'mission',
      `Mission : conception (${ROLE_LABELS[role]})`,
      [{ id: 'design', label: `${ROLE_LABELS[role]} : conception (lecture seule)` }],
      async (step, signal) => {
        step('design', 'running');
        try {
          const schema =
            role === 'ARCHITECT'
              ? architectSchema
              : role === 'DEBUGGER'
                ? debuggerSchema
                : documentationSchema;
          let run: SpecialistRun<ArchitectOutput | DebuggerOutput | DocumentationOutput>;
          try {
            run = await this.specialist<ArchitectOutput | DebuggerOutput | DocumentationOutput>(
              'design',
              role,
              {
                system: designSystem(role, this.profile),
                prompt: designPrompt(this.brief()),
                schema: schema as never,
                tools: this.host.readTools(root),
                maxRounds: 10,
                limit: STEP_LIMITS.design,
              },
              signal,
              root,
            );
          } catch (error) {
            if (!(error instanceof SpecialistError) || signal.aborted) throw error;
            context = [
              'Contexte de la mission (la conception n’a pas abouti : pars de la demande) :',
              briefBlock(this.brief()),
            ].join('\n');
            this.patch('design', {
              status: 'skipped',
              detail: `conception non rendue (${error.message}) : le plan part de la demande`,
              error: undefined,
            });
            step('design', 'done', 'sans conception');
            return 'Conception non rendue : le plan de modification part de la demande.';
          }
          context = designContext(role, run.output, this.brief());
          step('design', 'done');
          return 'Conception prête : le plan de modification suit.';
        } catch (error) {
          this.fail(error instanceof Error ? error.message : String(error), signal);
          throw error;
        }
      },
    );
    if (mission.status !== 'running' || !context) return designed;
    return this.codeFromDesign(root, context);
  }

  /** La boucle de code, à partir d'une conception neuve ou gardée. */
  private async codeFromDesign(root: string, context: string): Promise<DeveloperState> {
    const mission = this.current!;
    mission.status = 'task';
    await this.persist();
    const coder = this.modelFor('CODER');
    try {
      await this.switchModel(coder);
    } catch (error) {
      // Hors de toute étape : sans ceci, la mission restait « en cours » pour toujours et bloquait les suivantes.
      if (this.stopping()) return this.host.emit();
      this.fail(`Le codeur n’a pas démarré : ${error instanceof Error ? error.message : String(error)}`);
      await this.persist();
      return this.host.emit();
    }
    await this.writeCode(mission.request, {
      model: coder,
      hooks: this.loopHooks(root, coder, this.enrichedPlanContext(context)),
      templateId: this.project?.template,
      ...(this.project && this.project.id !== JARVIS_PROJECT_ID
        ? {
            project: {
              id: this.project.id,
              root,
              profile: this.project.profile,
              templateId: this.project.template,
            },
          }
        : {}),
    });
    await this.finishFromTask();
    return this.host.emit();
  }

  /**
   * « Nouveau projet » : l'ARCHITECTE choisit un gabarit et un nom ; « Compétence »
   * (0.5.5) : le RESEARCHER propose des technologies locales, l'ARCHITECTE conçoit
   * les outils, le gabarit est `node-skill` (hors du chat). Puis l'utilisateur
   * valide la création (carte) et la boucle de modification travaille sur le
   * projet neuf, dans sa propre copie isolée.
   */
  private async factoryAndTask(): Promise<DeveloperState> {
    const mission = this.current!;
    const skill = mission.kind === 'skill';
    const result: {
      project: ResolvedProject | null;
      template: ProjectTemplateId | null;
      research: ResearcherOutput | null;
      design: SkillDesign | null;
    } = { project: null, template: null, research: null, design: null };
    const done = await this.host.runTask(
      'mission',
      `Mission : ${MISSION_LABELS[mission.kind]}`,
      [
        ...(skill
          ? [{ id: 'research', label: 'Recherche : technologies locales (sans web)' }]
          : []),
        {
          id: 'design',
          label: skill
            ? 'Architecte : outils de la compétence'
            : 'Architecte : gabarit et nom du projet',
        },
        { id: 'create', label: 'Création du projet (ta confirmation)' },
      ],
      async (step, signal) => {
        try {
          let input: {
            template: ProjectTemplateId;
            name: string;
            description: string;
            skillTools?: Array<{ name: string; description: string }>;
          };
          if (skill) {
            step('research', 'running');
            try {
              const research = await this.specialist(
                'research',
                'RESEARCHER',
                {
                  system: researchSystem(),
                  prompt: briefBlock(this.brief()),
                  schema: researcherSchema,
                  limit: STEP_LIMITS.research,
                },
                signal,
                homedir(),
              );
              result.research = research.output;
              step('research', 'done', `${research.output.findings.length} piste(s), à vérifier`);
            } catch (error) {
              if (!(error instanceof SpecialistError) || signal.aborted) throw error;
              this.patch('research', {
                status: 'skipped',
                detail: `recherche non rendue : ${error.message}`,
                error: undefined,
              });
              step('research', 'done', 'sans recherche');
            }
            step('design', 'running');
            let designed: SkillDesign;
            try {
              const design = await this.specialist(
                'design',
                'ARCHITECT',
                {
                  system: skillSystem(),
                  prompt: skillPrompt(this.brief(), result.research),
                  schema: skillSchema,
                  limit: STEP_LIMITS.skill,
                },
                signal,
                homedir(),
              );
              designed = design.output;
            } catch (error) {
              if (!(error instanceof SpecialistError) || signal.aborted) throw error;
              designed = fallbackSkill(mission.request);
              this.patch('design', {
                status: 'done',
                output: designed,
                detail: `conception de secours (un outil tiré de ta demande) : ${error.message}`,
                error: undefined,
              });
            }
            const design = { output: designed };
            result.design = design.output;
            step(
              'design',
              'done',
              `${design.output.skill} · ${design.output.tools.length} outil(s)`,
            );
            input = {
              template: SKILL_TEMPLATE_ID,
              name: design.output.skill,
              description: design.output.description,
              skillTools: design.output.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
              })),
            };
          } else {
            step('design', 'running');
            this.setAgentRole('architecture', 'running', 'choisit le gabarit et les modules');
            let chosen: FactoryOutput;
            let note = '';
            const fastDesign = mission.kind === 'new-project' && mission.skipQuestions;
            if (fastDesign) {
              this.deps.onMissionChatLine?.(
                developerAgentStarted('architecte', 'choisit le gabarit adapté'),
              );
              chosen = steerFactory(mission.request, fallbackFactory(mission.request));
              note = ' (règles rapides, un seul modèle ensuite)';
              this.patch('design', {
                status: 'done',
                output: chosen,
                detail: `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}${note}`,
              });
              this.setAgentRole(
                'architecture',
                'done',
                `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}`,
              );
              step(
                'design',
                'done',
                `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}${note}`,
              );
            } else
            try {
              const run = await this.specialist(
                'design',
                'ARCHITECT',
                {
                  system: factorySystem(),
                  prompt: factoryPrompt(this.brief()),
                  schema: factorySchema,
                  limit: STEP_LIMITS.factory,
                },
                signal,
                homedir(),
              );
              chosen = steerFactory(mission.request, run.output);
              if (chosen.template !== run.output.template) {
                note =
                  chosen.template === 'web-game'
                    ? ` (règle fixe : un jeu part du gabarit jeu, au lieu de « ${PROJECT_TEMPLATES[run.output.template].label} »)`
                    : chosen.template === 'dotnet-winforms'
                      ? ` (règle fixe : une appli Windows .exe part du gabarit WinForms, au lieu de « ${PROJECT_TEMPLATES[run.output.template].label} »)`
                      : ` (règle fixe : gabarit « ${PROJECT_TEMPLATES[chosen.template].label} » au lieu de « ${PROJECT_TEMPLATES[run.output.template].label} »)`;
                this.patch('design', {
                  output: chosen,
                  detail: `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}${note}`,
                });
              }
            } catch (error) {
              if (!(error instanceof SpecialistError) || signal.aborted) throw error;
              chosen = fallbackFactory(mission.request);
              this.patch('design', {
                status: 'done',
                output: chosen,
                detail: `choix de secours, par règles fixes : ${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name} (${error.message})`,
                error: undefined,
              });
            }
            if (!fastDesign)
              step(
                'design',
                'done',
                `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}${note}`,
              );
            this.setAgentRole(
              'architecture',
              'done',
              `${PROJECT_TEMPLATES[chosen.template].label} · ${chosen.name}`,
              { output: chosen },
            );
            input = chosen;
          }
          const reuseEntryId =
            mission.kind === 'new-project' && mission.projectId !== NEW_PROJECT_SCOPE
              ? mission.projectId
              : undefined;
          if (!skill && isWeakProjectName(input.name)) {
            const decided = projectNameFromRequest(mission.request);
            if (!isWeakProjectName(decided)) input = { ...input, name: decided };
          }
          const nameQuestion = projectNameNeedsQuestion(mission.request);
          const asked = mission.answers.some((item) => item.question === nameQuestion);
          if (!skill && !reuseEntryId && nameQuestion && !asked && isWeakProjectName(input.name)) {
            mission.goal = {
              ...(mission.goal ?? {
                goal: mission.request,
                questions: [],
                criteria: [],
                constraints: [],
              }),
              questions: [nameQuestion],
            };
            mission.status = 'waiting-answers';
            this.trace('mission', 'wait', { error: nameQuestion });
            await this.persist();
            return nameQuestion;
          }
          const chosenName = mission.answers
            .find((item) => item.question === nameQuestion)
            ?.answer.trim();
          if (chosenName && isWeakProjectName(input.name)) {
            input = { ...input, name: chosenName.slice(0, 60) };
          }
          result.template = input.template;
          this.patch('create', mission.kind === 'new-project' ? { status: 'running', detail: 'gabarit en cours' } : { status: 'waiting', detail: 'ta confirmation' });
          const from = mission.projectId;
          try {
            if (reuseEntryId) {
              const existing = await this.deps.projects.resolve(reuseEntryId);
              if (typeof existing !== 'string' && existing.origin !== 'workspace') {
                result.project = existing;
                this.patch('create', {
                  status: 'skipped',
                  detail: 'projet déjà créé, pas de nouvelle installation',
                });
                step('create', 'skipped', existing.root);
                mission.projectId = existing.id;
                await this.persist();
              }
            }
            if (!result.project)
            result.project = await this.deps.projects.create(
              input,
              step,
              signal,
              reuseEntryId
                ? {
                    reuseEntryId,
                    trustedMissionCreate: mission.kind === 'new-project',
                  }
                : undefined,
            );
          } catch (error) {
            this.patch('create', {
              status: 'failed',
              error: error instanceof Error ? error.message : String(error),
            });
            throw error;
          }
          const project = result.project;
          if (!project) {
            this.patch('create', { status: 'failed', detail: 'refusée' });
            mission.status = 'cancelled';
            mission.verdict = 'stopped';
            mission.summary = 'Création refusée : rien n’a été écrit.';
            await this.persist();
            step('create', 'failed', 'refusée');
            return mission.summary;
          }
          this.patch('create', { status: 'done', detail: project.root, files: [project.root] });
          mission.projectId = project.id;
          this.project = project;
          step('create', 'done', 'journal : déplacement');
          try {
            await this.moveJournal(mission, from);
            await this.persist();
          } catch (error) {
            if (!isJournalLock(error) || !gameFolderWritten(project.root)) throw error;
            if (!mission.journalNote) {
              mission.journalNote = journalOutcomeLine(true, false);
              this.deps.onMissionChatLine?.(mission.journalNote);
            }
          }
          return `Projet créé : ${project.root}.`;
        } catch (error) {
          if (mission.status === 'running')
            this.fail(error instanceof Error ? error.message : String(error), signal);
          throw error;
        }
      },
    );
    const { project, template, design, research } = result;
    if (mission.status === 'waiting-answers') return done;
    if (!project || mission.status !== 'running') {
      if (mission.status === 'running' || mission.status === 'task') {
        const line = mission.summary ?? 'La mission s’est arrêtée avant le code.';
        mission.status = 'failed';
        mission.verdict = 'stopped';
        mission.summary = line;
        this.closeOpenAgents(line, 'failed');
        this.trace('mission', 'end', { error: line });
        this.persistLater();
      }
      return done;
    }
    this.project = project;
    mission.status = 'task';
    try {
      await this.persist();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!(isJournalLock(error) && this.gameFilesWritten())) {
        mission.status = 'failed';
        mission.verdict = 'stopped';
        mission.summary = message;
        this.closeOpenAgents(message, 'failed');
        this.trace('mission', 'end', { error: message });
        this.persistLater();
        return this.host.emit();
      }
    }
    try {
    const coder = this.modelFor('CODER');
    const codeAgents = (mission.agents ?? []).filter((agent) => agent.role === 'code');
    this.trace('code-prep', 'start', { model: coder, agentId: codeAgents[0]?.id });
    this.host.emit();
    const readyCodeAgents: typeof codeAgents = [];
    for (const agent of codeAgents) {
      const blocked = agent.dependsOn.some((id) => {
        const dep = mission.agents?.find((item) => item.id === id);
        return dep !== undefined && dep.status !== 'done';
      });
      if (blocked) {
        this.agent(agent.id, {
          status: 'failed',
          error: 'Une dépendance n’est pas terminée.',
          model: coder,
        });
        mission.agents = haltDependents(
          mission.agents ?? [],
          agent.id,
          'Une dépendance n’est pas terminée.',
          'failed',
        );
        continue;
      }
      this.agent(agent.id, {
        status: 'running',
        model: coder,
        detail: 'préparation du modèle',
      });
      readyCodeAgents.push(mission.agents?.find((item) => item.id === agent.id) ?? agent);
    }
    let modelReady = false;
    let modelError = '';
    for (let attempt = 0; attempt < 2 && !modelReady; attempt++) {
      try {
        await this.switchModel(coder);
        modelReady = true;
      } catch (error) {
        // Annulée pendant l'attente : ce n'est pas une panne (`track` ferme la mission).
        if (this.stopping()) return this.host.emit();
        modelError = error instanceof Error ? error.message : String(error);
        this.deps.onMissionChatLine?.(`Préparation du modèle ${coder} : échec. ${modelError}`);
        if (attempt === 0) {
          this.deps.onMissionChatLine?.('Nouvel essai de la préparation du modèle.');
          continue;
        }
      }
    }
    if (!modelReady) {
      const line = `Le codeur n’a pas démarré : ${modelError}`;
      for (const agent of readyCodeAgents) {
        this.agent(agent.id, { status: 'failed', error: modelError, model: coder });
      }
      mission.status = 'failed';
      mission.verdict = 'stopped';
      mission.summary = line;
      this.closeOpenAgents(line, 'failed');
      this.trace('mission', 'end', { model: coder, error: line });
      this.persistLater();
      return this.host.emit();
    }
    for (const agent of readyCodeAgents) {
      const current = mission.agents?.find((item) => item.id === agent.id);
      if (current && current.status === 'running') {
        current.detail = current.brief;
      }
    }
    this.trace('code-prep', 'end', { model: coder, agentId: codeAgents[0]?.id });
    this.host.emit();
    if (
      codeAgents.length > 0 &&
      codeAgents.every((agent) => agent.status === 'failed' || agent.status === 'cancelled')
    ) {
      const line = 'Le codeur n’a pas démarré : une dépendance a échoué.';
      mission.status = 'failed';
      mission.verdict = 'stopped';
      mission.summary = line;
      this.closeOpenAgents(line, 'failed');
      this.trace('mission', 'end', { error: line });
      this.persistLater();
      return this.host.emit();
    }
    this.deps.onMissionChatLine?.(developerAgentStarted('codeur', 'écrit le code et adapte les tests'));
    const repoMap = await this.repoMapOutline(project.root);
    const context = [
      'Contexte de la mission (préparé par les spécialistes, à respecter) :',
      ...(repoMap ? [repoMap] : []),
      briefBlock(this.brief()),
      `Projet neuf, créé depuis le gabarit « ${template ? PROJECT_TEMPLATES[template].label : '?'} » : lis ses fichiers, écris le programme demandé et adapte les tests (gabarit neutre pour web-game).`,
      ...(template && TEMPLATE_GUIDES[template] ? [TEMPLATE_GUIDES[template]] : []),
      ...(design ? [skillTaskContext(design, research)] : []),
      ...codeAgents.map(
        (agent) =>
          `Agent ${agent.name} — brief : ${agent.brief}\nContexte propre : ${agent.context}`,
      ),
      await this.learningContext(mission.request),
    ].join('\n');
    const fallbackPlan = template ? templatePlan(template, mission.request, project.name) : null;
    const platformer = template === 'web-game' && isPlatformerRequest(mission.request);
    const taskOptions = {
      model: coder,
      templateId: template ?? undefined,
      hooks: {
        ...this.loopHooks(project.root, coder, this.enrichedPlanContext(context)),
        ...(fallbackPlan ? { fallbackPlan } : {}),
        // Plateforme : seulement le niveau, un appel par fichier. Le reste passe par la boucle d’outils.
        ...(platformer
          ? {
              fileByFile: {
                references: ['src/level.ts'],
                guide: [
                  template ? TEMPLATE_GUIDES[template] : undefined,
                  design ? skillTaskContext(design, research) : undefined,
                ]
                  .filter(Boolean)
                  .join('\n'),
              },
            }
          : {}),
      },
      project: {
        id: project.id,
        root: project.root,
        profile: project.profile,
        templateId: template ?? undefined,
      },
    };
    let merged = false;
    for (let pass = 0; pass < (platformer ? 2 : 1); pass++) {
      if (pass === 1) {
        if (this.levelIsDelivered()) break;
        if (mission.verdict === 'failed' || mission.verdict === 'stopped') break;
        this.levelRetried = true;
        mission.status = 'task';
        mission.verdict = null;
        mission.journalNote = TEMPLATE_STILL_LINE;
        this.deps.onMissionChatLine?.(TEMPLATE_STILL_LINE);
      }
      const request =
        pass === 0
          ? mission.request
          : `${mission.request}\n\n${TEMPLATE_STILL_LINE} Remplace PLAY_LEVEL dans src/level.ts : le niveau tutoriel ne compte pas.`;
      try {
        this.trace('dev-task', 'start', { model: coder, agentId: codeAgents[0]?.id });
        await this.writeCode(request, taskOptions);
        this.trace('dev-task', 'end', { model: coder, agentId: codeAgents[0]?.id });
        await this.finishFromTask();
      } catch (error) {
        if (this.levelIsDelivered() || pass === 1 || !platformer) throw error;
        continue;
      }
      merged = false;
      const flagged = this.toReview(mission);
      const deliverable = mission.verdict === 'success' || flagged !== null;
      if (deliverable && this.host.applyTaskToProject) {
        const applied = await this.host.applyTaskToProject();
        const task = this.host.currentTask() ?? applied.codeTask;
        merged = Boolean(task?.applied && task.applied.revertedAt === null);
        if (merged && task?.worktreePath) {
          await this.syncDeliveredFiles(
            task.worktreePath,
            project.root,
            task.diff.map((f) => f.path),
          );
        }
        if (merged) {
          mission.summary = task?.review?.skipped && flagged
            ? `${flagged}. Livré : ${task?.diff.length ?? 0} fichier(s) fusionnés dans ${project.root}, tests OK, mais le relecteur n’a pas pu relire le diff (${task?.review?.skipReason ?? 'revue non faite'}).`
            : flagged
              ? `${flagged}. Livré : ${task?.diff.length ?? 0} fichier(s) fusionnés dans ${project.root}, tests OK. Relis ce point avant de t’en servir.`
              : `Livré : ${task?.diff.length ?? 0} fichier(s) fusionnés dans ${project.root}.`;
          for (const agent of codeAgents) {
            this.agent(agent.id, {
              status: 'done',
              detail: `${task?.diff.length ?? 0} fichier(s) livré(s)`,
              files: task?.diff.map((file) => file.path) ?? [],
            });
          }
        } else {
          mission.verdict = 'failed';
          mission.status = 'failed';
          mission.summary = 'Échec : la fusion dans le dossier projet a échoué.';
        }
      }
      const stopped = mission.verdict === 'failed' || mission.verdict === 'stopped';
      const levelMissing = platformer && !this.levelIsDelivered();
      if (levelMissing && !stopped && pass === 0) continue;
      if (stopped) {
        for (const agent of codeAgents.filter((agent) => agent.status !== 'done')) {
          this.agent(agent.id, {
            status: 'failed',
            error: mission.summary?.slice(0, 300) ?? 'le fichier n’a pas changé',
            files: [],
          });
        }
      }
      if (!levelMissing && deliverable && merged && project) {
        this.deps.onMissionFocusProject?.(project.id);
        this.setAgentRole('package', 'running', 'prépare le livrable et le raccourci Bureau');
        await this.deliverWindowsExeIfRequested(template ?? undefined, mission.request, mission.projectId!);
        const page = template === 'page-simple' ? join(project.root, 'index.html') : null;
        const shortcut = page ?? (await this.host.deliverDesktopShortcut?.(project, mission.request));
        const where = page ? `Pour l’ouvrir, double-clique sur ${page}` : `Raccourci Bureau : ${shortcut}`;
        if (shortcut) this.deps.onMissionChatLine?.(where);
        this.trace('deliverable', shortcut ? 'end' : 'error', {
          agentId: this.agentByRole('package')?.id,
          error: shortcut ? undefined : 'Aucun raccourci n’a pu être créé.',
        });
        this.setAgentRole(
          'package',
          shortcut ? 'done' : 'failed',
          shortcut ? where : 'Aucun raccourci n’a pu être créé.',
          shortcut ? {} : { error: 'Le raccourci Bureau n’a pas été créé.' },
        );
        const doneAgents = (mission.agents ?? []).filter((agent) => agent.status === 'done').length;
        const failedAgents = (mission.agents ?? []).filter((agent) => agent.status === 'failed').length;
        const supervisorLine = `Superviseur : ${doneAgents} agent(s) terminés${failedAgents ? `, ${failedAgents} en échec` : ''}.`;
        const previous = mission.summary ?? '';
        // « Revue non faite » (5.0.78) ou « À relire » (03w) reste en tête.
        mission.summary = flagged && previous.startsWith(`${flagged}.`)
          ? `${flagged}. ${supervisorLine} ${previous.slice(flagged.length + 1).trim()}`.trim()
          : `${supervisorLine} ${previous}`.trim();
        if (page) mission.summary = `${mission.summary} ${where}.`;
        this.deps.onMissionChatLine?.(mission.summary);
      }
      break;
    }
    const stoppedAfter = mission.verdict === 'failed' || mission.verdict === 'stopped';
    if (platformer && project && !this.levelIsDelivered() && !stoppedAfter) {
      mission.status = 'failed';
      mission.verdict = 'failed';
      mission.summary = TEMPLATE_STILL_LINE;
      mission.journalNote = TEMPLATE_STILL_LINE;
      this.closeOpenAgents(TEMPLATE_STILL_LINE, 'failed');
      this.trace('mission', 'end', { error: TEMPLATE_STILL_LINE });
    } else if (
      project &&
      this.levelIsDelivered() &&
      (mission.verdict === 'success' || this.toReview(mission) !== null)
    ) {
      try {
        await this.host.openProjectPreview?.(project);
      } catch {
        /* L’aperçu Electron peut manquer ici : le jeu écrit reste livré. */
      }
    }
    return this.host.emit();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const journal = isJournalLock(error);
      const keep =
        journal &&
        this.levelIsDelivered() &&
        this.current != null &&
        missionIsProven(this.current);
      if (!keep) {
        const text = journal
          ? this.gameFilesWritten()
            ? TEMPLATE_STILL_LINE
            : journalOutcomeLine(false, false)
          : message;
        this.setAgentRole('package', 'failed', text, { error: text });
        this.fail(text);
      } else {
        this.fail(message);
      }
      if (this.current && (this.current.status === 'running' || this.current.status === 'task')) {
        const text = this.current.summary ?? message;
        this.current.status = 'failed';
        this.current.verdict = 'stopped';
        this.current.summary = text;
        this.closeOpenAgents(text, 'failed');
        this.trace('mission', 'end', { error: text });
        this.persistLater();
      }
      return this.host.emit();
    }
  }

  /** Demande .exe : fusionne la copie isolée puis publie win-x64 (chemin utilisateur normal). */
  private async deliverWindowsExeIfRequested(
    template: ProjectTemplateId | undefined,
    request: string,
    projectId: string,
  ): Promise<void> {
    const mission = this.current;
    if (!mission || mission.verdict !== 'success' || !template) return;
    if (!isDotnetWindowsDesktopTemplate(template) || !DESKTOP_WINDOWS_EXE.test(request)) return;
    if (!this.host.deliverWindowsExe) return;
    const task = this.host.currentTask();
    if (task?.report?.verdict !== 'success') return;
    this.deps.log?.(
      `[mission] Livraison .exe : application de la tâche puis dotnet publish win-x64 sur le projet.`,
    );
    const state = await this.host.deliverWindowsExe(projectId);
    const notice = state.notice;
    if (notice) mission.summary = `${mission.summary} ${notice}`.trim();
  }

  /**
   * « Améliorer » (0.5.5) : mesures fixes par Jarvis, propositions de
   * l'ARCHITECTE en lecture seule, puis chaque preuve relue. Rien n'est modifié ;
   * une proposition retenue devient une mission sur demande de l'utilisateur.
   */
  private async improveFlow(root: string): Promise<DeveloperState> {
    const mission = this.current!;
    return this.host.runTask(
      'mission',
      `Mission : ${MISSION_LABELS.improve}`,
      [
        { id: 'measure', label: 'Mesures fixes (sans modèle)' },
        { id: 'proposals', label: 'Architecte : propositions avec preuves (lecture seule)' },
        { id: 'verify', label: 'Preuves relues dans les fichiers (sans modèle)' },
      ],
      async (step, signal) => {
        try {
          step('measure', 'running');
          this.patch('measure', { status: 'running' });
          const metrics = computeMetrics(await gatherCodeFiles(this.deps.run, root));
          this.patch('measure', {
            status: 'done',
            detail: `${metrics.files} fichiers de code, ${metrics.lines} lignes, ${metrics.tests} fichiers de test, ${metrics.todos.length} TODO, ${metrics.untested.length} sans test`,
            output: metrics,
          });
          step('measure', 'done', `${metrics.files} fichiers de code`);
          step('proposals', 'running');
          const run = await this.specialist(
            'proposals',
            'ARCHITECT',
            {
              system: improveSystem(this.profile),
              prompt: improvePrompt(this.brief(), metrics),
              schema: improveSchema,
              tools: this.host.readTools(root),
              maxRounds: 10,
              limit: STEP_LIMITS.improve,
            },
            signal,
            root,
          );
          step('proposals', 'done', `${run.output.proposals.length} proposition(s)`);
          step('verify', 'running');
          this.patch('verify', { status: 'running' });
          const checked = await verifyProposals(
            run.output.proposals,
            repoReader(root),
            metricIds(metrics),
          );
          const retained = checked.filter((p) => p.retained).length;
          mission.proposals = checked;
          this.patch('verify', {
            status: 'done',
            detail: `${retained} retenue(s) sur ${checked.length} ; sans preuve vérifiée : « avis non retenu »`,
          });
          const proved = retained > 0;
          mission.evidence = judgeMissionEvidence({
            id: mission.id,
            at: this.now,
            goal: mission.request,
            passCriteria: ['chaque proposition retenue a une preuve relue dans les fichiers'],
            kind: 'non-code',
            declaredSuccess: proved,
            initialState: 'mesures du dépôt, sans modification',
            checks: [
              {
                name: 'preuves relues',
                kind: 'criterion',
                required: true,
                ran: true,
                passed: proved,
                exitCode: null,
                testsRan: null,
                reason: `${retained} retenue(s) sur ${checked.length}`,
              },
            ],
            finalResult:
              proved
                ? `${retained} proposition(s) retenue(s) sur ${checked.length}`
                : 'Aucune proposition retenue',
            toolVersion: process.version,
            audit: this.auditLines,
          });
          const proven = missionVerdictFromEvidence(mission.evidence.status);
          mission.status = proven === 'success' ? 'finished' : 'failed';
          mission.verdict = proven;
          mission.summary =
            retained > 0
              ? `${retained} proposition(s) retenue(s) sur ${checked.length}, chacune avec une preuve relue. Choisis celles qui deviennent des missions.`
              : 'Aucune proposition n’a de preuve vérifiable : rien n’est retenu.';
          await this.persist();
          step('verify', 'done', `${retained}/${checked.length} retenue(s)`);
          return mission.summary;
        } catch (error) {
          if (mission.status === 'running')
            this.fail(error instanceof Error ? error.message : String(error), signal);
          throw error;
        }
      },
    );
  }

  /** Une proposition retenue d'une mission « Améliorer » devient une mission sur le même projet. */
  async startProposal(
    missionId: string,
    index: number,
    projectId: string,
  ): Promise<DeveloperState> {
    if (this.current && (this.current.status === 'running' || this.current.status === 'task'))
      return this.host.notice('Une mission est en cours : attends sa fin ou annule-la.');
    const source = await this.deps.store.load(projectId, missionId);
    const proposal = source?.proposals?.[index];
    if (!source || source.kind !== 'improve' || !proposal)
      return this.host.notice('Proposition introuvable.');
    if (!proposal.retained)
      return this.host.notice(
        'Avis non retenu : sans preuve vérifiée, il ne devient pas une mission.',
      );
    if (proposal.missionId) return this.host.notice('Cette proposition a déjà sa mission.');
    return this.start(proposalMissionKind(proposal), proposalRequest(proposal), false, projectId, {
      missionId,
      index,
    });
  }

  /** Copie les fichiers livrés dans le dossier projet (secours si la fusion git est déjà à jour). */
  private async syncDeliveredFiles(
    worktreePath: string,
    projectRoot: string,
    paths: string[],
  ): Promise<void> {
    let rels = paths;
    if (!rels.length) {
      const status = await this.deps.run({
        program: 'git',
        args: ['status', '--porcelain=v1'],
        cwd: worktreePath,
        display: 'git status --porcelain=v1',
        timeoutMs: 60_000,
        maxBytes: 200_000,
      });
      if (status.code === 0) {
        rels = status.stdout
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => line.slice(3).trim())
          .filter(Boolean);
      }
      if (!rels.length) {
        const listed = await this.deps.run({
          program: 'git',
          args: ['diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD'],
          cwd: worktreePath,
          display: 'git diff-tree --name-only HEAD',
          timeoutMs: 60_000,
          maxBytes: 200_000,
        });
        if (listed.code === 0) {
          rels = listed.stdout
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
        }
      }
    }
    for (const rel of rels) {
      const src = join(worktreePath, rel);
      if (!existsSync(src)) continue;
      await deliverFile(src, join(projectRoot, rel));
    }
  }

  private loopHooks(root: string, coder: string, planContext: string): TaskHooks {
    const onPhase: TaskHooks['onPhase'] = (phase, status, detail, extra) => {
      const mission = this.current;
      if (!mission) return;
      if (phase === 'test') {
        if (status === 'running') {
          this.setAgentRole('test', 'running', detail ?? 'lance les vérifications réelles');
          this.trace('tests', 'start', { agentId: this.agentByRole('test')?.id });
        } else if (status === 'done') {
          // Un agent peut s'appeler « Test de la page dans le navigateur » : dire ce qui n'a pas été fait.
          const opened = ['web-game', 'page-simple'].includes(this.project?.template ?? '');
          const claims = /navigateur|\bpage\b|ouvrir|lancement/i.test(this.agentByRole('test')?.name ?? '');
          this.setAgentRole(
            'test',
            'done',
            `${detail ?? 'essais réussis'}${!opened && claims ? ' · essais du code seulement, la page n’a pas été ouverte' : ''}`,
          );
          this.trace('tests', 'end', { agentId: this.agentByRole('test')?.id });
        } else {
          this.setAgentRole('test', 'failed', detail ?? 'vérification en échec', {
            error: detail ?? 'vérification en échec',
          });
          this.trace('tests', 'error', {
            agentId: this.agentByRole('test')?.id,
            error: detail ?? 'vérification en échec',
          });
        }
      }
      if (phase === 'edit' && status === 'done') {
        this.trace('files', 'end', { agentId: this.agentByRole('code')?.id });
      }
      if (phase === 'diagnose' && status === 'running') {
        this.ensureFixAgent(detail ?? 'lit la sortie d’échec réelle');
      }
      if (phase === 'fix' && status !== 'running') {
        const fixer = mission.agents?.find(
          (agent) => agent.role === 'correction' && agent.status === 'running',
        );
        if (fixer) {
          this.agent(fixer.id, {
            status: status === 'done' ? 'done' : 'failed',
            detail,
            ...(status === 'failed' ? { error: detail ?? 'correction en échec' } : {}),
            ...(extra?.files ? { files: extra.files } : {}),
          });
        }
      }
      const actor = LOOP_ACTORS[phase];
      if (status === 'running') {
        const n = (this.counters.get(phase) ?? 0) + 1;
        this.counters.set(phase, n);
        const id = `${phase}-${n}`;
        this.open.set(phase, id);
        this.activeRole = actor;
        upsertStep(
          mission,
          {
            id,
            actor,
            label: `${PHASE_LABELS[phase]}${n > 1 ? ` ${n}` : ''}`,
            status: 'running',
            model:
              actor === 'TESTER'
                ? undefined
                : phase === 'review' || phase === 'diagnose'
                  ? this.modelFor(actor)
                  : coder,
            detail,
            startedAt: this.now,
          },
          this.now,
        );
        this.persistLater();
        return;
      }
      const id = this.open.get(phase);
      if (!id) return;
      this.patch(id, {
        status,
        detail,
        ...(extra?.files ? { files: extra.files } : {}),
        ...(extra?.tokPerSec !== undefined ? { tokPerSec: extra.tokPerSec } : {}),
        ...(extra?.rounds !== undefined ? { rounds: extra.rounds } : {}),
        ...(status === 'failed' && detail ? { error: detail } : {}),
      });
      this.activeRole = null;
    };
    const brief = this.brief();
    const kind = this.current?.kind;
    const template = this.project?.template;
    return {
      planContext,
      recallExperiences: this.deps.learningRecords
        ? (query) => this.deps.learningRecords!(query)
        : undefined,
      recallRules: this.deps.ruleLearning ? (query) => this.deps.ruleLearning!(query) : undefined,
      injectionMemory: memoryRetrievalEnabled(this.developer()),
      injectionSkills: skillLibraryEnabled(this.developer()),
      onInjectionRejected: (cause) => {
        const mission = this.current;
        if (!mission) return;
        const attempt = experienceAttempt({
          id: randomId(),
          now: this.now,
          request: mission.request,
          expected: 'les tests de ce projet passent',
          happened: cause,
          likelyCause: cause,
          nextHypothesis: 'Ne pas réappliquer cet indice : les tests de ce fichier l’ont refusé.',
        });
        void this.deps.rememberLearning?.(attempt);
      },
      onMethodApplied: (id) => {
        if (!this.appliedMethodIds.includes(id)) this.appliedMethodIds.push(id);
      },
      onMethodUncertain: (id) => {
        if (!this.uncertainMethodIds.includes(id)) this.uncertainMethodIds.push(id);
      },
      onSkillFailed: (id) => {
        if (!this.failedSkillIds.includes(id)) this.failedSkillIds.push(id);
      },
      libre: this.libre(),
      directRun: !this.deps.unattended && (kind === 'new-project' || kind === 'modify' || kind === 'fix'),
      autoApprovePlan: kind === 'new-project' || kind === 'modify' || kind === 'fix',
      docsOnly: this.current?.kind === 'document',
      proveFix: kind === 'fix',
      // Un document n'a pas de style de code.
      styleCheck: this.current?.kind === 'document' ? undefined : this.deps.checkStyle,
      method: kind === 'fix' || kind === 'modify',
      runtimeLaunchCheck:
        template === 'web-game' && this.deps.verifyWebGameRuntime
          ? (root, signal) =>
              signal.aborted
                ? Promise.resolve({ ok: false, detail: 'Annulé.' })
                : this.deps.verifyWebGameRuntime!(root)
          : template === 'page-simple' && this.deps.verifySimplePage
            ? (root, signal) =>
                signal.aborted
                  ? Promise.resolve({ ok: false, detail: 'Annulé.' })
                  : this.deps.verifySimplePage!(root)
            : undefined,
      onPhase,
      review: async (diff, signal) => {
        const model = this.modelFor('REVIEWER');
        const id = this.open.get('review')!;
        const run = await this.specialist(
          id,
          'REVIEWER',
          {
            system: reviewSystem(this.profile),
            prompt: reviewPrompt(diff, brief, this.earlierDiff),
            schema: reviewerSchema,
            limit: STEP_LIMITS.review,
          },
          signal,
          root,
        )
          .then(async (first) => ({ ...first, output: await this.checkedReview(id, first.output, brief, signal, root) }))
          .catch((error: unknown) => {
            if (!(error instanceof SpecialistError) || signal.aborted) throw error;
            return error;
          })
          .finally(() => (model !== coder ? this.switchModel(coder, signal) : undefined));
        if (run instanceof SpecialistError) {
          // 5.0.78 : la mission ne sera pas « réussie » mais « tests verts, revue non faite :
          // à vérifier toi-même » (`finishFromTask`, preuve « non vérifiée »).
          const summary = `revue non faite (${run.message}) : à vérifier toi-même, relis le diff avant d’appliquer`;
          this.patch(id, { status: 'skipped', detail: summary, error: undefined });
          const structured = structureReviewerOutput(
            { verdict: 'à revoir', issues: [], recommendations: [] },
            model,
            Date.now(),
            { coderModel: coder },
          );
          structured.summary = summary;
          structured.skipped = true;
          structured.skipReason = run.message;
          return { blocking: [], model, summary, structured };
        }
        const structured = structureReviewerOutput(run.output, model, Date.now(), {
          coderModel: coder,
        });
        return {
          blocking: structured.blocking,
          model,
          summary: structured.summary,
          structured,
        };
      },
      diagnose: async (failures, excerpts, signal, tools, tried) => {
        const model = this.modelFor('DEBUGGER');
        const id = this.open.get('diagnose')!;
        const run = await this.specialist(
          id,
          'DEBUGGER',
          {
            system: diagnoseSystem(this.profile),
            prompt: diagnosePrompt(failures, excerpts, brief, tried),
            schema: debuggerSchema,
            tools,
            maxRounds: 6,
            limit: STEP_LIMITS.diagnose,
          },
          signal,
          root,
        ).finally(() => (model !== coder ? this.switchModel(coder, signal) : undefined));
        const copy = this.host.currentTask()?.worktreePath;
        const { text, rejected } = checkDiagnosis(run.output, excerpts.length ? [...failures, ...excerpts] : [], (path) => {
          const rel = normalizeRepoRelative(path);
          if (!copy || !rel) return null;
          try {
            return readFileSync(join(copy, rel), 'utf8');
          } catch {
            return null;
          }
          // Un projet neuf peut être corrigé fichier par fichier, sans outil : la formule de la piste y reste montrée.
        }, this.current?.kind !== 'new-project');
        // Écrit dans l'étape de la mission et donné au codeur : une piste écartée ne se retrouve pas plus loin.
        return [text || 'Aucune piste gardée : pars de la sortie de l’essai.', ...rejected.map((why) => `Piste écartée : ${why}`)].join('\n');
      },
    };
  }

  /** Une contrainte introuvable se redemande une fois au relecteur ; sans réponse sûre, le point bloque (tâche 03l). */
  private async checkedReview(id: string, output: ReviewerOutput, brief: MissionBrief, signal: AbortSignal, root: string): Promise<ReviewerOutput> {
    const sources = constraintSources(brief, [this.profile.promptContext, this.profile.editHints].filter(Boolean).join('\n'));
    const doubtful = doubtfulConstraints(output, sources);
    if (!doubtful.length) return output;
    let review = output;
    try {
      const check = await this.specialist(
        id,
        'REVIEWER',
        { system: reviewSystem(this.profile), prompt: constraintCheckPrompt(doubtful, sources), schema: constraintCheckSchema, limit: STEP_LIMITS.review },
        signal,
        root,
      );
      const checked = withoutInventedConstraints(output, doubtful, check.output);
      review = checked.review;
      if (checked.invented.length) this.deps.log?.(`Revue : contrainte que personne n’a écrite, elle ne bloque pas : « ${checked.invented.join(' », « ')} ».`);
    } catch (error) {
      if (signal.aborted) throw error;
      this.deps.log?.(`Revue : contrainte pas vérifiée, le point bloque toujours (${error instanceof Error ? error.message : String(error)}).`);
    }
    // La ligne garde la revue, pas la vérification.
    this.patch(id, { status: 'done', output: review, error: undefined });
    return review;
  }

  /** La tâche de cette mission ; null si elle n'a pas pu commencer, avec la raison. */
  private written: { task: CodeTaskState | null; refusal: string | null } = { task: null, refusal: null };

  private async writeCode(...args: Parameters<MissionHost['startTask']>): Promise<void> {
    this.written = { task: null, refusal: null };
    if (this.stopping()) return;
    const before = this.host.currentTask()?.id;
    const state = await this.host.startTask(...args);
    const task = this.host.currentTask();
    // Pas commencée : la tâche affichée est encore celle d'une autre mission (tâche 03j).
    this.written = task && task.id !== before ? { task, refusal: null } : { task: null, refusal: state.notice };
  }

  /** Verdict de la mission à partir de la tâche de code. */
  private async finishFromTask(): Promise<void> {
    const mission = this.current;
    if (!mission) return;
    const { task, refusal } = this.written;
    mission.taskId = task?.id ?? null;
    if (task) {
      this.taskMission = mission;
      mission.changed = {
        files: task.diff.map((file) => file.path).slice(0, 40),
        ...(task.plan?.summary ? { plan: task.plan.summary.slice(0, 400) } : {}),
      };
    }
    // Annulée par l'utilisateur : ni un échec, ni une mauvaise note pour le modèle.
    const stopped = this.stopAsked === mission.id;
    const declared = task?.report?.verdict ?? (task?.status === 'refused' ? 'stopped' : 'failed');
    const replacement = task ? experienceReplacement(task.diff) : null;
    const seen = (this.history ?? [])
      .filter((item) => item.id !== mission.id && item.evidenceFingerprint)
      .map((item) => item.evidenceFingerprint!);
    const evidence = task
      ? evidenceFromTask({
          id: mission.id,
          at: this.now,
          goal: mission.request,
          criteria: task.plan?.criteria ?? mission.goal?.criteria ?? [],
          model: task.model,
          runtimeVersion: process.version,
          declaredVerdict: declared === 'stopped' ? 'stopped' : declared,
          cancelled: stopped || task.status === 'cancelled' || task.status === 'refused',
          files: task.diff,
          diffText: evidenceDiff(task.diff),
          plannedChecks: task.plan?.tests ?? [],
          runs: task.runs.map((run) => ({
            label: run.label,
            ok: run.ok,
            results: run.results.map((result) => ({
              suite: result.suite,
              command: result.command,
              exitCode: result.exitCode,
              summary: result.summary,
              failures: result.failures,
              ...(result.setAside?.length ? { setAside: result.setAside } : {}),
              excerpt: result.excerpt,
            })),
          })),
          errors: task.runs.flatMap((run) => run.newFailures),
          fixes: task.runs.flatMap((run) => run.fixed),
          skillsUsed: this.appliedMethodIds,
          initialState: task.plan?.summary,
          beforeSource: replacement?.from,
          afterSource: replacement?.to,
          language: replacement?.language,
          seenFingerprints: seen,
          audit: this.auditLines,
          lastSeriesOk: task.runs.length ? task.runs.at(-1)?.ok === true : undefined,
          reviewSkipped: task.review?.skipped ? task.review.skipReason || 'revue non faite' : undefined,
          reviewContradicts: task.review?.contradicts,
          stopReason: task.failureReason,
          fixUnproven: declared === 'success' && task.proof && !task.proof.proven ? task.proof.note : undefined,
        })
      : judgeMissionEvidence({
          id: mission.id,
          at: this.now,
          goal: mission.request,
          passCriteria: mission.goal?.criteria ?? [],
          kind: 'programming',
          declaredSuccess: declared === 'success',
          cancelled: stopped,
          audit: this.auditLines,
          toolVersion: process.version,
        });
    mission.evidence = evidence;
    const verdict = missionVerdictFromEvidence(evidence.status);
    mission.verdict = verdict;
    // 5.0.78 : tests verts mais revue non faite (erreur, délai, réponse illisible).
    const reviewSkipped =
      Boolean(task?.review?.skipped) && evidence.status === 'unverified' && verdict === null;
    // 03w : tests verts, mais le relecteur dit que le code contredit la demande.
    const contradicts = evidence.status === 'unverified' && verdict === null ? task?.review?.contradicts : undefined;
    // 03k : tests verts, mais aucun essai ne montre la panne corrigée.
    const fixUnproven =
      !reviewSkipped && !contradicts && Boolean(task?.proof) && !task?.proof?.proven && evidence.status === 'unverified' && verdict === null;
    mission.status =
      stopped || task?.status === 'refused' || task?.status === 'cancelled' || evidence.status === 'cancelled'
        ? 'cancelled'
        : verdict === 'success' || evidence.status === 'success_partial' || evidence.status === 'unverified'
          ? 'finished'
          : 'failed';
    const failedNew =
      mission.kind === 'new-project' &&
      verdict !== 'success' &&
      task?.status !== 'refused';
    const lastFail =
      task?.failureReason ??
      task?.runs.at(-1)?.newFailures?.[0] ??
      task?.report?.markdown?.split('\n').find((l) => /échec|fail|error/i.test(l)) ??
      task?.repeatedFailure?.failures?.[0];
    mission.summary =
      stopped
        ? STOPPED_SUMMARY
        : !task && refusal
        ? `Pas commencée : ${refusal}`
        : task?.status === 'refused'
        ? 'Plan refusé : rien n’a été écrit.'
        : task?.nothingWritten
          ? `Échec : ${task.nothingWritten.said}`
        : this.libre() && task?.report?.verdict === 'failed' && task.failureReason
          ? `Échec : ${task.failureReason}`
        : reviewSkipped
          ? `${REVIEW_SKIPPED_VERDICT}. ${task?.diff.length ?? 0} fichier(s) modifié(s), tests OK, mais le relecteur n’a pas pu relire le diff (${task?.review?.skipReason ?? 'revue non faite'}).${task?.proof && !task.proof.proven ? ` De plus, la correction n’est pas prouvée : ${task.proof.note}.` : ''} Relis-le avant d’appliquer.`
        : contradicts
          ? `${reviewContradictsVerdict(contradicts)}. ${task?.diff.length ?? 0} fichier(s) modifié(s), tests OK, mais les essais ne voient pas tout.${task?.proof && !task.proof.proven ? ` De plus, la correction n’est pas prouvée : ${task.proof.note}.` : ''} Relis ce point avant d’appliquer.`
        : fixUnproven
          ? `${FIX_UNPROVEN_VERDICT}. ${task?.diff.length ?? 0} fichier(s) modifié(s), mais ${task?.proof?.note}. Essaie-la avant d’appliquer.`
        : verdict === 'success'
          ? `Réussie : ${task?.diff.length ?? 0} fichier(s) modifié(s), tests et aperçu OK.${task?.cases?.length || task?.review ? ' Les essais passent, ce n’est pas une garantie « sans faute » : essaie avant d’appliquer.' : ''}`
          : evidence.status === 'success_partial' || evidence.status === 'unverified' || evidence.status === 'failed' || evidence.status === 'blocked'
            ? `${EVIDENCE_STATUS_LABELS[evidence.status]} : ${evidence.statusReason}`
          : failedNew
            ? lastFail
              ? `Échec : ${lastFail}`
              : 'Échec : le programme demandé n’a pas été livré (gabarit non fusionné).'
            : lastFail
              ? `Échec : ${lastFail}`
              : 'Pas réussie : vois le rapport de la tâche.';
    // Un essai resté rouge sans rapport avec la mission ne se cache pas derrière « Réussie » (tâche 03t).
    const aside = task?.runs.at(-1)?.ok ? (task.runs.at(-1)?.aside ?? []) : [];
    const unsure = task?.runs.at(-1)?.ok && !stopped && task.status !== 'cancelled' && task.report?.verdict === 'success' ? task.runs.at(-1)?.unsure : undefined;
    if (unsure) mission.summary = `${contradicts ? `${reviewContradictsVerdict(contradicts)}. ` : ''}${UNSURE_VERDICT} : ${unsure.join(' ; ')}. ${task?.diff.length ?? 0} fichier(s) modifié(s), aucun autre échec.${task?.review?.skipped ? ' Le relecteur n’a pas pu relire le diff.' : ''} Regarde ces essais avant d’appliquer.`;
    if (task?.noTest && verdict === 'success') mission.summary += ' À savoir : aucun essai ne montre ce changement.';
    if (aside.length && !stopped) mission.summary += ` À savoir : ${aside.join(' ; ')}.`;
    // Preuve non mesurée : ni une réussite, ni un échec du modèle.
    if (task && !stopped && !task.needsYou && !contradicts && !(fixUnproven && task.proof?.proven === null)) {
      this.deps
        .recordModelRun?.({
          model: task.model,
          category: modelRunCategory('CODER', mission.kind),
          // Tests verts sans revue : la panne du relecteur n'est pas un échec du codeur.
          success: verdict === 'success' || reviewSkipped,
        })
        ?.catch(() => undefined);
    }
    if ((reviewSkipped || contradicts || fixUnproven) && mission.summary) this.deps.onMissionChatLine?.(mission.summary);
    if (task && this.deps.manualStore) {
      const installed = (await this.deps.ollama().status()).models.map((m) => m.name);
      mission.learning = await this.deps.manualStore.tryLearningFromTask({
        settings: this.deps.settings(),
        installedModels: installed,
        missionKind: mission.kind,
        request: mission.request,
        model: task.model,
        templateId: this.project?.template,
        reportVerdict: task.report?.verdict ?? (verdict === 'success' ? 'success' : 'failed'),
        evidenceStatus: evidence.status,
        repeatedFailure: Boolean(task.repeatedFailure),
        reviewBlocking: task.review?.blocking ?? [],
        planSummary: task.plan?.summary ?? mission.request,
        filesTouched: task.diff.map((f) => f.path),
        testSuites: task.plan?.tests ?? [],
        runs: task.runs,
        checkpoint: task.checkpoints.at(-1)?.sha,
        now: this.now,
      });
      const errors = task.runs.flatMap((run) => run.newFailures).join('\n');
      const firstFailure = task.runs.find((run) => run.newFailures.length)?.newFailures[0] ?? '';
      const happened = lastFail ?? mission.summary ?? 'échec';
      if (mission.learning?.saved === true && verdict === 'success') {
        const experience = experienceFromMission({
          id: randomId(),
          now: this.now,
          ok: true,
          request: mission.request,
          errorSignature: errors,
          cause: firstFailure || mission.request,
          fix: replacement
            ? 'Indice : dans le fichier de ce projet, remplacer la ligne fautive. Ne pas recopier l’ancien fichier.'
            : (task.plan?.summary ?? mission.summary ?? mission.request),
          testCommands: task.plan?.tests ?? [],
          beforeResult: firstFailure,
          afterResult: 'contrôles passés',
          files: task.diff.map((file) => file.path),
          ...(replacement ? { hint: replacement } : {}),
          trace: {
            problem: mission.request,
            context: task.diff.map((file) => file.path).slice(0, 8).join(', '),
            firstTry: firstFailure,
            observedErrors: errors,
            appliedFix: replacement
              ? 'Remplacement local dans le fichier de ce projet.'
              : (task.plan?.summary ?? mission.request),
            testsRun: task.plan?.tests ?? [],
            finalResult: 'contrôles passés',
            limits:
              'Même langage seulement. Une autre version rend l’indice périmé. Le fichier d’origine n’est pas recopié.',
            language: replacement?.language ?? 'unknown',
            problemType: 'expérience',
            runtimeVersion: process.version,
            outcome: 'passed',
          },
        });
        if (experience) await this.deps.rememberLearning?.(experience);
        const attempts = task.runs
          .map((run, index) => {
            const failure = run.newFailures[0];
            return failure ? `essai ${index + 1}: ${failure}` : `essai ${index + 1}: aucun échec nouveau`;
          })
          .filter((line) => line.trim());
        const proposal = replacement
          ? proposeSkillFromMission({
              id: randomId(),
              now: this.now,
              ok: true,
              language: replacement.language ?? 'unknown',
              request: mission.request,
              constraints: (task.plan?.criteria ?? []).join('\n') || task.plan?.summary || '',
              attempts,
              errors: errors || firstFailure || '',
              beforeSource: replacement.from,
              afterSource: replacement.to,
              testsRun: task.plan?.tests ?? [],
              finalResult: 'contrôles passés',
              originLabel: mission.projectId,
              runtimeVersion: process.version,
            })
          : null;
        if (proposal?.action === 'candidate' && proposal.record) await this.deps.rememberLearning?.(proposal.record);
      } else {
        const attempt = experienceAttempt({
          id: randomId(),
          now: this.now,
          request: mission.request,
          expected: 'les tests de ce projet passent',
          happened,
          likelyCause: firstFailure || happened,
          nextHypothesis: `Reprendre cet échec sans le valider : ${happened.slice(0, 180)}`,
          language: replacement?.language,
          testCommands: task.plan?.tests ?? [],
        });
        await this.deps.rememberLearning?.(attempt);
      }
    }
    const context = `${mission.projectId} ${mission.request}`.slice(0, 180);
    for (const id of this.uncertainMethodIds) {
      await this.deps.settleLearning?.(id, {
        ok: false,
        uncertain: true,
        context,
        cause: 'cause incertaine',
        now: this.now,
      });
    }
    for (const id of this.appliedMethodIds) {
      if (this.uncertainMethodIds.includes(id)) continue;
      await this.deps.settleLearning?.(id, {
        ok: verdict === 'success',
        context,
        ...(verdict === 'success' ? {} : { cause: lastFail ?? mission.summary ?? 'échec' }),
        now: this.now,
      });
    }
    for (const id of this.failedSkillIds) {
      await this.deps.settleLearning?.(id, {
        ok: false,
        context,
        cause: 'la compétence a échoué aux tests de ce projet',
        now: this.now,
      });
    }
    this.appliedMethodIds = [];
    this.uncertainMethodIds = [];
    this.failedSkillIds = [];
    this.activeRole = null;
    await this.persist();
  }
}
