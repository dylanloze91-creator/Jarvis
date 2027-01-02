import {
  ASK_TOOLS,
  SAFETY_LABELS,
  JARVIS_PROJECT_ID,
  JARVIS_PROJECT_PROFILE,
  NEW_PROJECT_SCOPE,
  buildAuditEntry,
  candidateRepoPaths,
  createCodeAIProvider,
  classifyCommand,
  missionRequestFromProjectChat,
  chosenCodeModel,
  CODE_MODEL_PLACE,
  changeMissionKind,
  launchesTheOffer,
  offerAnswer,
  speaksOfMission,
  isCodeChangeRequest,
  asksToCancelMission,
  isSeparateProduct,
  codeModelsOffered,
  briefWithoutTrademark,
  announcedFolderPath,
  carryOutMissionRequest,
  developerStepSentence,
  isCarryOutOrder,
  isRetryOrder,
  routeProjectChatOrder,
  sameFolderPath,
  MISSION_LABELS,
  GRAPHICS_ENGINE_GRANT_DECISION,
  graphicsEngineChatPromptLine,
  hasGraphicsEngineGrant,
  userGrantsGraphicsEngineInMessage,
  randomId,
  redactSecrets,
  resolveLocalOllamaBase,
  toolView,
  validateRepo,
  ToolManager as DevToolManager,
  type AuditLogStore,
  type MissionKind,
  type ProviderRegistry,
  type ConfirmationRequest,
  type RepoFacts,
  type SearchProviderRegistry,
  type Settings,
  type ToolCallOutcome,
  type ToolManager,
  type LearningRecord,
  pauseDeadlines,
  asksWhereFileIs,
  dropOrAgree,
  dropsTheSubject,
  repoNotReady,
  filesNamed,
  namedFiles,
  onlyItsReply,
  unusableReply,
  whereFileReply,
  type ThoughtTrace,
  STRATA_SERT,
  teteAPart,
} from '@jarvis/core';
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

function creationChatLines(folder: string | null, ok: boolean): string {
  if (!ok) return 'La création n’a pas abouti.';
  const lines: string[] = [];
  if (folder && existsSync(folder)) lines.push('Dossier créé.');
  if (folder && existsSync(join(folder, 'package.json'))) lines.push('package.json écrit.');
  if (
    folder &&
    (existsSync(join(folder, 'package-lock.json')) || existsSync(join(folder, 'node_modules')))
  ) {
    lines.push('Dépendances installées.');
  }
  if (folder && existsSync(join(folder, '.git'))) lines.push('Dépôt git local prêt.');
  lines.push('Fichiers du jeu écrits.');
  return lines.join('\n');
}
import { runProjectChatTurn, type ProjectChatSideEffects } from './project/projectChatFlow.js';
import { ProjectPreviewWindow } from './project/projectPreview.js';
import { verifySimplePage } from './project/simplePageCheck.js';
import { Cages } from './task/cage.js';
import { verifyWebGameRuntime } from './project/webGameRuntimeCheck.js';
import { app, dialog, shell } from 'electron';
import type { ProjectChatPersisted } from './project/projectChatStore.js';
import { createProjectChatTools } from './tools/projectChatTools.js';
import type {
  AskView,
  DevConfirmation,
  ProjectChatView,
  ProjectSimpleRun,
  DevStep,
  DevStepStatus,
  DevTask,
  DevTaskKind,
  DeveloperState,
} from '../../shared/developerIpc.js';
import { ANALYSIS_STEPS, analyzeArchitecture } from './analysis.js';
import { repoReader, runAsk } from './ask/askFlow.js';
import {
  MissionStore,
  creationJournalBanner,
  gameFolderWritten,
  levelDelivered,
  presentWrittenGame,
  type JournalIo,
} from './mission/history.js';
import { MissionWorkflow } from './mission/missionWorkflow.js';
import { ProjectStore } from './project/projectStore.js';
import { PageProjet, dossierDeLaPage, pageVieille, programmeVieux } from './project/page.js';
import { dossiersProteges } from './platform/proteges.js';
import { lireCorbeille, refusCorbeille } from './platform/corbeille.js';
import { devPlatform } from './platform/index.js';
import { waitUntilGone } from '../tools/platform/fileCheck.js';
import { ProjectsWorkflow, type ResolvedProject } from './project/projectsWorkflow.js';
import { measureFree, probeEnvironment, type EnvironmentProbe } from './environment.js';
import { detectRepo, gatherRepoFacts } from './repo.js';
import { runProcess, type Runner } from './runner.js';
import { createDeveloperToolManager } from './tools/index.js';
import { createReadTools } from './tools/readTools.js';
import { samePath } from './task/sandbox.js';
import { checkStyle } from './task/style.js';
import { ollamaModelsDir } from './models/hardwareProbe.js';
import { createOllamaApi, type OllamaApi } from './models/ollamaApi.js';
import { headContext } from '../headContext.js';
import { strata } from '../strata/strataService.js';
import { CodeModelStore } from './models/store.js';
import { CodeModelWorkflow, type WorkflowDeps } from './models/workflow.js';
import { ChatActivity } from './task/chatActivity.js';
import type { AskExtra, TaskHooks, TaskPhase, TaskPhaseStatus } from './task/taskRun.js';
import { DeveloperManualStore } from './knowledge/manualStore.js';
import { CodeTaskWorkflow } from './task/workflow.js';
import { developerMissionWebResearch } from './project/developerWebResearch.js';
import { createProjectDesktopShortcut } from './platform/projectDesktopShortcut.js';

export interface ControllerDeps {
  /** Jarvis d'essai : la copie de la Live, où il ne travaille jamais (tâche 03f). */
  reservedRepo?: (path: string) => boolean;
  getSettings(): Settings;
  appVersion(): string;
  platform: NodeJS.Platform;
  home: string;
  logsDir(): string;
  oneDriveRoots(): string[];
  auditLog: AuditLogStore;
  emit(state: DeveloperState): void;
  run?: Runner;
  repoUrl?: string;
  now?(): Date;
  freeBytes?(path: string): Promise<number | null>;
  /** Registre des fournisseurs du chat, réutilisé pour le modèle de code (aucun nouveau client réseau). */
  registry: ProviderRegistry;
  /** Recherche web (discussion projet : une fois, avec confirmation). */
  searchRegistry: SearchProviderRegistry;
  userDataPath(): string;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  system?: WorkflowDeps['system'];
  /** Tours de chat en cours (décision 5) : la tâche de code cède la place. */
  chat?: ChatActivity;
  chatGraceMs?: number;
  /** Injection de test du lancement réel ; production utilise Electron. */
  verifyWebGameRuntime?: (root: string) => Promise<{ ok: boolean; detail: string }>;
  learningRecall?: (query: string) => Promise<string>;
  learningRecords?: (query: string) => Promise<LearningRecord[]>;
  /** Règles explicites (préférences et corrections), séparées des expériences. */
  ruleLearning?: (query: string) => Promise<LearningRecord[]>;
  rememberLearning?: (record: LearningRecord) => Promise<void>;
  settleLearning?: (
    id: string,
    outcome: { ok: boolean; uncertain?: boolean; context: string; cause?: string; now: number },
  ) => Promise<void>;
  /** Disque du journal de mission. Les tests injectent un rename ou un rm qui ne revient pas. */
  journalIo?: JournalIo;
  /** Explorateur et corbeille de Windows. Les tests mettent les leurs : aucun essai ne touche un vrai dossier. */
  bureau?: { ouvrir(chemin: string): Promise<string>; jeter(chemin: string): Promise<void>; corbeille?(chemin: string, octets: number): Promise<string | null> };
  /** Personne devant l'écran (apprenti) : les missions redemandent tout ce que le plan ne couvre pas. */
  unattended?: boolean;
}

export const DEVELOPER_DISABLED_NOTICE =
  'Le mode Développeur est coupé : active-le dans Réglages → Services → « Jarvis développeur ».';
const MAX_LOG_LINES = 40;
/** Longueur d'une demande de mission (même limite que `MissionWorkflow.start`). */
const MISSION_REQUEST_MAX = 2_000;

const PAGE_VIEILLE = 'Ce que tu vois date d’avant le dernier changement : « Essayer » la reconstruit.';

function directRunIntent(phase: TaskPhase, status: TaskPhaseStatus, detail?: string): string {
  if (status === 'failed') return 'Un problème est survenu ; je m’arrête.';
  const labels: Record<TaskPhase, string> = {
    plan: 'Je lis le projet et je prépare les changements…',
    edit: 'J’écris le code…',
    test: 'Je vérifie que tout fonctionne…',
    review: 'Je relis le résultat…',
    diagnose: 'Je cherche la cause d’un souci…',
    fix: 'Je corrige…',
  };
  if (status === 'running' && detail?.trim()) return detail.trim();
  return labels[phase] ?? 'Je travaille sur ta demande…';
}

/**
 * Session de Jarvis Développeur, séparée du chat : son propre gestionnaire
 * d'outils, ses propres confirmations, son propre arrêt. Le chat n'en sait rien.
 */
export class DeveloperController {
  private readonly run: Runner;
  /** Carte 12 — les copies où un programme node ne peut écrire que chez lui. */
  private readonly cages = new Cages();
  private readonly manager: ToolManager;
  private repoPath = '';
  /** Mission proposée après une demande dans la discussion de Jarvis ; un clic (ou « vas-y ») la lance. */
  private missionOffer: DeveloperState['missionOffer'] = null;
  private repoFacts: RepoFacts | null = null;
  private repo: DeveloperState['repo'] = null;
  private environment: EnvironmentProbe | null = null;
  private task: DevTask | null = null;
  private confirmation: DevConfirmation | null = null;
  private report: DeveloperState['report'] = null;
  private askView: AskView | null = null;
  private projectChat: ProjectChatView | null = null;
  private readonly projectPreview = new ProjectPreviewWindow();
  private readonly page = new PageProjet();
  private notice: string | null = null;
  private focusProjectId: string | null = null;
  private developerBulletin: string | null = null;
  /** Fil chat pendant une mission « nouveau projet » (espace ou projet cible). */
  private missionChatTarget: string | null = null;
  private chatLineTail: Promise<void> = Promise.resolve();
  private controller: AbortController | null = null;
  private readonly pending = new Map<string, (approved: boolean) => void>();
  private readonly missionStore: MissionStore;
  private readonly models: CodeModelWorkflow;
  private readonly tasks: CodeTaskWorkflow;
  private readonly manualStore: DeveloperManualStore;
  private readonly missions: MissionWorkflow;
  private readonly projects: ProjectsWorkflow;
  /** Outils de lecture d'un projet autre que Jarvis (0.5.3), un gestionnaire par dossier. */
  private readonly projectReaders = new Map<string, ToolManager>();
  private readonly env: Record<string, string | undefined>;

  private ollama(): OllamaApi {
    const api = createOllamaApi(resolveLocalOllamaBase(this.deps.getSettings()), this.deps.fetch);
    // Tâche 05d : Qwen 4 peut être chez Strata. Un seul modèle chargé à la fois, où qu'il soit.
    return {
      ...api,
      prepareFor: async (model) => {
        if (!STRATA_SERT(model) && !(await strata.release())) throw new Error('Strata n’a pas rendu la carte graphique : la tête y est encore chargée.');
      },
      unload: async (model, signal) => {
        const freed = await api.unload(model, signal);
        return STRATA_SERT(model) ? (await strata.release()) && freed : freed;
      },
    };
  }

  /** Où cloner Jarvis ; un Jarvis d'essai prend un dossier à lui, jamais celui de la Live. */
  private suggestedRepo(): string {
    const places = candidateRepoPaths({ platform: this.deps.platform, home: this.deps.home });
    return places.find((path) => !this.deps.reservedRepo?.(path)) ?? `${places[0]!}-essai`;
  }

  workInProgress(): boolean {
    return this.task !== null || this.controller !== null;
  }

  constructor(private readonly deps: ControllerDeps) {
    this.run = this.cages.runner(deps.run ?? runProcess);
    this.env = deps.env ?? process.env;
    this.repoPath = deps.getSettings().developer.repoPath;
    const freeBytes = (path: string) => (deps.freeBytes ?? measureFree)(path);
    this.missionStore = new MissionStore(() => join(deps.userDataPath(), 'developer', 'projects'), deps.journalIo);
    this.models = new CodeModelWorkflow(
      {
        runTask: (kind, title, steps, work) => this.runTask(kind, title, steps, work),
        callTool: (name, args, step, workStep) => this.callTool(name, args, step, workStep),
        emit: () => this.emit(),
        notice: (message) => {
          this.notice = message;
          return this.emit();
        },
        audit: (name, args, content) => {
          void deps.auditLog.append(
            buildAuditEntry({
              callId: randomId(),
              name,
              status: 'ok',
              content,
              arguments: args,
              decision: 'approved',
              durationMs: 0,
            }),
          );
        },
        repoRoot: () => this.jarvisRoot(),
        repoNotice: () => this.repoNotice(),
        nodePath: async () => {
          if (!this.environment) await this.probe();
          return this.environment?.nodePath ?? null;
        },
        readTools: () => this.auditedReadTools(ASK_TOOLS),
        pause: (model, signal) => this.yieldToChat(model, signal),
      },
      {
        registry: deps.registry,
        run: this.run,
        ollama: () => this.ollama(),
        store: new CodeModelStore(() => join(deps.userDataPath(), 'developer', 'code-model.json')),
        home: deps.home,
        platform: deps.platform,
        env: this.env,
        freeBytes,
        benchDir: () => join(deps.userDataPath(), 'developer', 'bench'),
        chatModel: () =>
          deps.getSettings().provider === 'ollama' ? deps.getSettings().model : null,
        machineProfile: () => deps.getSettings().machine?.profile,
        head: () => teteAPart(deps.getSettings()),
        system: deps.system,
        onThought: (trace) => this.keepThought(trace),
      },
    );
    this.manager = createDeveloperToolManager({
      models: {
        ollama: () => this.ollama(),
        modelsDir: () => ollamaModelsDir(this.env, deps.home),
        freeBytes,
        pullAllowed: (modelId) => this.models.pullAllowed(modelId),
        onPullProgress: (modelId, status, completed, total) => {
          this.models.onPullProgress(modelId, status, completed, total);
          this.scheduleEmit();
        },
      },
      getRoot: () => (this.repo?.ok ? this.repoPath : null),
      run: this.run,
      logsDir: deps.logsDir,
      repoUrl: deps.repoUrl,
      getNode: async () => {
        if (!this.environment) await this.probe();
        return {
          nodePath: this.environment?.nodePath ?? null,
          npmCli: this.environment?.npmCli ?? null,
        };
      },
      freeBytes: (path) => (deps.freeBytes ?? measureFree)(path),
    });
    this.manualStore = new DeveloperManualStore({
      userDataPath: deps.userDataPath,
      fetchImpl: deps.fetch,
    });
    this.tasks = new CodeTaskWorkflow(
      {
        runTask: (kind, title, steps, work) => this.missionTask(kind, title, steps, work),
        ask: (request, extra, signal) => this.askUser(request, signal, extra),
        emit: () => this.emit(),
        notice: (message) => {
          this.notice = message;
          return this.emit();
        },
        audit: (outcome, note) =>
          void deps.auditLog.append(
            buildAuditEntry(
              note ? { ...outcome, content: `${note}. ${outcome.content}` } : outcome,
              this.missions?.scope(),
            ),
          ),
        log: (line) => this.appendLog(line),
        node: async () => {
          if (!this.environment) await this.probe();
          const { nodePath, npmCli } = this.environment ?? { nodePath: null, npmCli: null };
          return nodePath && npmCli ? { nodePath, npmCli } : null;
        },
        readTools: (root) => this.auditedReadTools(undefined, root),
        repoRoot: () => this.jarvisRoot(),
        repoNotice: () => this.repoNotice(),
      },
      {
        registry: deps.registry,
        run: this.run,
        ollama: () => this.ollama(),
        chat: deps.chat ?? new ChatActivity(),
        cages: this.cages,
        modelOptions: (model) => this.models.optionsFor(model),
        settings: () => deps.getSettings(),
        logsDir: deps.logsDir,
        freeBytes,
        graceMs: deps.chatGraceMs,
        manualStore: this.manualStore,
        modelRuns: () => this.models.loadedModelRuns(),
        recordModelRun: (record) => this.models.recordModelRun(record),
      },
    );
    this.projects = new ProjectsWorkflow(
      {
        runTask: (kind, title, steps, work) => this.runTask(kind, title, steps, work),
        ask: (request, extra, signal) => this.askUser(request, signal, extra),
        emit: () => this.emit(),
        notice: (message) => {
          this.notice = message;
          return this.emit();
        },
        audit: (outcome) =>
          void deps.auditLog.append(buildAuditEntry(outcome, this.missions?.scope())),
        log: (line) => this.appendLog(line),
        node: async () => {
          if (!this.environment) await this.probe();
          const { nodePath, npmCli } = this.environment ?? { nodePath: null, npmCli: null };
          return nodePath && npmCli ? { nodePath, npmCli } : null;
        },
        jarvisRoot: () => this.jarvisRoot(),
        repoNotice: () => this.repoNotice(),
        jarvisChecks: () => this.repo?.checks ?? [],
        chatLine: (line) => {
          void this.appendDeveloperChatLine(line);
        },
      },
      {
        run: this.run,
        store: new ProjectStore(() => join(deps.userDataPath(), 'developer', 'projects')),
        settings: () => deps.getSettings(),
        home: deps.home,
        now: deps.now ? () => deps.now!().getTime() : undefined,
        suppression: {
          proteges: () =>
            dossiersProteges({
              home: deps.home,
              platform: deps.platform,
              env: this.env,
              settings: deps.getSettings(),
              getPath: (nom) => app.getPath(nom as Parameters<typeof app.getPath>[0]),
              appPath: typeof app?.getAppPath === 'function' ? app.getAppPath() : process.cwd(),
              userData: deps.userDataPath(),
            }),
          occupe: (id) => {
            const { mission } = this.missions.view();
            return mission?.projectId === id && ['running', 'task', 'waiting-answers'].includes(mission.status)
              ? 'Jarvis travaille sur ce projet : attends la fin, ou arrête-le d’abord.'
              : null;
          },
          estJarvis: async (chemin) => {
            const code = await gatherRepoFacts(chemin, this.run);
            return code.rootPackageName === 'jarvis' && code.desktopPackageName === '@jarvis/desktop';
          },
          corbeille: async (chemin, octets) =>
            deps.bureau?.corbeille ? deps.bureau.corbeille(chemin, octets) : devPlatform().id === 'windows' ? refusCorbeille(await lireCorbeille(chemin), octets) : null,
          jeter: async (chemin) => {
            // Un aperçu ouvert tiendrait ses fichiers.
            await this.page.fermer();
            this.projectPreview.close();
            await this.bureau.jeter(chemin);
          },
          parti: (chemin) => waitUntilGone(chemin, 4_000),
        },
      },
    );
    this.missions = new MissionWorkflow(
      {
        runTask: (kind, title, steps, work) => this.missionTask(kind, title, steps, work),
        emit: () => this.emit(),
        notice: (message) => {
          this.notice = message;
          return this.emit();
        },
        readTools: (root) => this.auditedReadTools(ASK_TOOLS, root),
        pause: (model, signal) => this.yieldToChat(model, signal),
        startTask: (request, options) => this.tasks.start(request, options),
        currentTask: () => this.tasks.view().codeTask,
        deliverWindowsExe: async (projectId) => {
          const applied = await this.noteApplied(this.tasks.applyDirectToProject());
          const task = applied.codeTask;
          if (!task?.applied || task.applied.revertedAt !== null) return applied;
          return this.projects.build(projectId, { autoConfirm: true });
        },
        deliverDesktopShortcut: async (project, _request) => {
          const node = project.template === 'web-game' ? await this.environmentNode() : null;
          const shortcut = await createProjectDesktopShortcut({
            projectId: project.id,
            projectName: project.name,
            template: project.template,
            projectRoot: project.root,
            platform: deps.platform,
            home: deps.home,
            run: this.run,
            ...(node ? { node } : {}),
            jarvisExe:
              typeof app?.getPath === 'function' ? app.getPath('exe') : process.execPath,
          });
          return shortcut?.label ?? null;
        },
        applyTaskToProject: () => this.noteApplied(this.tasks.applyDirectToProject()),
        openProjectPreview: async (project) =>
          this.projectPreview.open(project.id, project.root, project.template ?? null),
      },
      {
        registry: deps.registry,
        ollama: () => this.ollama(),
        run: this.run,
        settings: () => deps.getSettings(),
        modelOptions: (model) => this.models.optionsFor(model),
        store: this.missionStore,
        projects: this.projects,
        now: deps.now ? () => deps.now!().getTime() : undefined,
        realBenches: () => this.models.state().realBenches,
        manualStore: this.manualStore,
        log: (line) => this.appendLog(line),
        modelRuns: () => this.models.loadedModelRuns(),
        recordModelRun: (record) => this.models.recordModelRun(record),
        ...(deps.unattended ? { unattended: true } : {}),
        onMissionChatLine: (line) => {
          this.enqueueDeveloperChatLine(line, this.missionChatTarget ?? undefined);
        },
        onMissionFocusProject: (projectId) => {
          this.focusProjectId = projectId;
          if (this.missions.view().mission?.kind === 'new-project') {
            this.missionChatTarget = projectId;
          }
          // Après les phrases déjà en file : sinon l’ouverture recharge un chat vide et les efface.
          this.chatLineTail = this.chatLineTail
            .then(() => this.openProjectChat(projectId))
            .then(() => undefined)
            .catch(() => undefined);
        },
        // Carte 03y : le style des fichiers modifiés, par le Node de la machine, dans la copie isolée.
        checkStyle: async (root, files, context, signal) => {
          const node = await this.environmentNode();
          return node ? checkStyle(this.run, node.nodePath, root, files, context, signal) : { checked: false, failures: [], note: 'Node.js est introuvable' };
        },
        verifyWebGameRuntime:
          deps.verifyWebGameRuntime ??
          (process.env.VITEST === 'true' && process.env.JARVIS_WEB_GAME_RUNTIME !== '1'
            ? undefined
            : async (root) => {
                const node = await this.environmentNode();
                if (!node) return { ok: false, detail: 'Node.js introuvable pour le build de jeu.' };
                const out = await verifyWebGameRuntime(this.run, node, root);
                return { ok: out.ok, detail: out.detail };
              }),
        verifySimplePage: process.env.VITEST === 'true' ? undefined : (root) => verifySimplePage(root),
        learningRecall: deps.learningRecall,
        learningRecords: deps.learningRecords,
        ruleLearning: deps.ruleLearning,
        rememberLearning: deps.rememberLearning,
        settleLearning: deps.settleLearning,
        webResearch: async (query, request) => {
          const outcome = await developerMissionWebResearch(
            deps.searchRegistry,
            deps.getSettings(),
            query,
            request,
          );
          if (outcome?.records.length && deps.rememberLearning) {
            for (const record of outcome.records) {
              await deps.rememberLearning(record).catch(() => undefined);
            }
          }
          return outcome;
        },
      },
    );
  }

  /** Copie de Jarvis vérifiée (revérifiée après un redémarrage), ou null. */
  private async jarvisRoot(): Promise<string | null> {
    const saved = this.deps.getSettings().developer.repoPath;
    // Une copie refusée est relue : la mettre à jour suffit, sans repasser par les réglages (tâche 03f).
    const path = this.repo ? this.repoPath : saved;
    if (!this.repo?.ok && path) this.setRepo(await gatherRepoFacts(path, this.run));
    return this.repo?.ok ? this.repoPath : null;
  }

  /** `trashItem` renonce de lui-même si la corbeille ne peut pas prendre le dossier : jamais un effacement définitif. */
  private get bureau(): NonNullable<ControllerDeps['bureau']> {
    return this.deps.bureau ?? { ouvrir: (chemin) => shell.openPath(chemin), jeter: (chemin) => shell.trashItem(chemin) };
  }

  private repoNotice(): string {
    return repoNotReady(this.repoPath, this.repo?.checks ?? null);
  }

  private readerFor(root: string | undefined): ToolManager {
    if (!root || (this.repoPath && samePath(root, this.repoPath))) return this.manager;
    let reader = this.projectReaders.get(root);
    if (!reader) {
      reader = new DevToolManager().registerAll(
        createReadTools({ getRoot: () => root, run: this.run, logsDir: this.deps.logsDir }),
      );
      this.projectReaders.set(root, reader);
    }
    return reader;
  }

  /** Lecture de la copie de l'utilisateur (ou d'un projet) : outils `safe`, inscrits au journal. */
  private auditedReadTools(
    names: readonly string[] = ['dev_read_file', 'dev_search_code', 'dev_search_files'],
    root?: string,
  ): Pick<ToolManager, 'schemas' | 'execute'> {
    const view = toolView(this.readerFor(root), names);
    return {
      schemas: () => view.schemas(),
      execute: async (call, context, events) => {
        const outcome = await view.execute(call, context, events);
        void this.deps.auditLog.append(buildAuditEntry(outcome, this.missions?.scope()));
        return outcome;
      },
    };
  }

  /** Pour les tests : jamais passé au chat. */
  tools(): ToolManager {
    return this.manager;
  }

  enabled(): boolean {
    return this.deps.getSettings().developer.enabled;
  }

  state(): DeveloperState {
    return {
      enabled: this.enabled(),
      suggestedPath: this.suggestedRepo(),
      repoPath: this.repoPath,
      repo: this.repo,
      environment: this.environment
        ? { ok: this.environment.report.ok, checks: this.environment.report.checks }
        : null,
      task: this.task,
      confirmation: this.confirmation,
      report: this.report,
      model: this.models.state(),
      ...this.tasks.view(),
      busy: this.controller !== null,
      notice: this.notice,
      ask: this.askView,
      ...this.missions.view(),
      taskMission: this.missions.taskOwner(),
      ...this.projects.view(),
      projectChat: this.projectChat,
      missionOffer: this.missionOffer,
      focusProjectId: this.focusProjectId,
      developerBulletin: this.developerBulletin,
      page: this.page.view(),
    };
  }

  private enqueueDeveloperChatLine(line: string, projectId?: string): void {
    this.chatLineTail = this.chatLineTail
      .then(() => this.appendDeveloperChatLine(line, projectId))
      .catch(() => undefined);
  }

  private async environmentNode() {
    if (!this.environment) await this.probe();
    const { nodePath, npmCli } = this.environment ?? { nodePath: null, npmCli: null };
    return nodePath && npmCli ? { nodePath, npmCli } : null;
  }

  private async appendDeveloperChatLine(line: string, projectId?: string): Promise<void> {
    const text = line.trim();
    if (!text) return;
    this.developerBulletin = text;
    const target =
      projectId ??
      this.missionChatTarget ??
      this.focusProjectId ??
      (this.projectChat?.projectId !== JARVIS_PROJECT_ID ? this.projectChat?.projectId : null);
    if (!target || target === JARVIS_PROJECT_ID) {
      this.scheduleEmit();
      return;
    }
    const resolved = await this.projects.resolve(target);
    if (typeof resolved === 'string') {
      this.scheduleEmit();
      return;
    }
    const persisted =
      this.projectChat?.projectId === target
        ? {
            version: 2 as const,
            messages: this.projectChat.messages,
            decisions: this.projectChat.decisions,
            codingPick: this.projectChat.codingPick,
            webSearchUsed: this.projectChat.webSearchUsed,
            compareOffer: this.projectChat.compareOffer,
            graphicsEngineGranted: this.projectChat.graphicsEngineGranted,
          }
        : await this.projects.loadChatState(target);
    const assistant = {
      id: randomId(),
      role: 'assistant' as const,
      content: text,
      at: Date.now(),
    };
    const merged = { ...persisted, messages: [...persisted.messages, assistant].slice(-80) };
    await this.projects.saveChatState(target, merged);
    this.projectChat = this.chatView(
      target,
      resolved.name,
      merged,
      this.projectPreview.isOpen(target),
    );
    this.scheduleEmit();
  }

  /** Décision 5 : la discussion garde la priorité, le modèle de code est libéré pendant son tour. */
  private async yieldToChat(model: string, signal: AbortSignal): Promise<void> {
    const chat = this.deps.chat;
    if (!chat?.mustWait) return;
    const resume = pauseDeadlines();
    try {
      await this.ollama().unload(model);
      await chat.whenIdle(this.deps.chatGraceMs ?? 3_000, signal);
    } finally {
      resume();
    }
  }

  /** Question sur le code de la copie de travail : lecture seule, citations relues dans les fichiers. */
  async ask(question: string): Promise<DeveloperState> {
    const refused = await this.guardRepo();
    if (refused) return refused;
    const text = question.trim();
    if (text.length < 4) {
      this.notice = 'Pose une question d’au moins quelques mots.';
      return this.emit();
    }
    const model = chosenCodeModel(this.deps.getSettings().developer);
    if (!model) {
      this.notice =
        `Choisis d’abord le modèle qui code (${CODE_MODEL_PLACE}).`;
      return this.emit();
    }
    const status = await this.ollama().status();
    if (!status.models.some((m) => m.name === model)) {
      this.notice = `« ${model} », choisi pour coder, n’est pas dans Ollama. Choisis-en un autre (${CODE_MODEL_PLACE}).`;
      return this.emit();
    }
    const root = this.repoPath;
    return this.runTask(
      'ask',
      `Question : ${text.length > 60 ? `${text.slice(0, 57)}…` : text}`,
      [
        { id: 'model', label: 'Modèle de code' },
        { id: 'read', label: 'Lecture du dépôt (rien n’est modifié)' },
        { id: 'check', label: 'Citations relues dans les fichiers' },
      ],
      async (step, signal) => {
        step('model', 'done', model);
        step('read', 'running');
        const started = Date.now();
        const code = createCodeAIProvider(this.deps.registry, {
          model,
          baseUrl: this.ollama().baseUrl,
          // Une question posée dans la fenêtre : Dylan attend la réponse, le modèle ne réfléchit pas d'abord.
          options: this.models.optionsFor(model, 'parler'),
          fetch: headContext.fetch,
        });
        const result = await runAsk(
          {
            code,
            tools: this.auditedReadTools(ASK_TOOLS),
            read: repoReader(root),
            profile: JARVIS_PROJECT_PROFILE,
            signal,
            beforeRound: () => this.yieldToChat(model, signal),
          },
          text,
        );
        step('read', 'done', `${result.calls} lecture(s), ${result.rounds} tour(s)`);
        const { verified, citations } = result.checked;
        step(
          'check',
          verified > 0 ? 'done' : 'failed',
          `${verified}/${citations.length} citation(s) vérifiée(s)`,
        );
        this.askView = {
          question: text,
          model,
          at: Date.now(),
          durationMs: Date.now() - started,
          ...result,
        };
        return verified > 0
          ? 'Réponse prête, appuyée sur des extraits relus dans les fichiers.'
          : 'Réponse prête, mais aucune citation n’a pu être vérifiée : prends-la avec prudence.';
      },
    );
  }

  async startMission(
    kind: MissionKind,
    request: string,
    skipQuestions: boolean,
    projectId?: string,
    /** Contexte donné au Codeur en plus de la demande (essai suivant de l'apprenti). */
    discussionContext?: string,
    /** Ce que les essais d'avant ont déjà écrit, pour le relecteur. */
    earlierDiff?: string,
  ): Promise<DeveloperState> {
    this.preparing += 1;
    try {
      return await this.launchMission(kind, request, skipQuestions, projectId, discussionContext, earlierDiff);
    } finally {
      this.preparing -= 1;
      if (this.preparing === 0) this.missions.stopLaunch(false);
    }
  }

  /** Lancements en route, avant même que leur mission existe. */
  private preparing = 0;

  private launching(): boolean {
    return this.preparing > 0 || this.missions.isStarting();
  }

  private async launchMission(
    kind: MissionKind,
    request: string,
    skipQuestions: boolean,
    projectId?: string,
    discussionContext?: string,
    earlierDiff?: string,
  ): Promise<DeveloperState> {
    const needsJarvis = kind !== 'new-project' && (projectId ?? 'jarvis') === 'jarvis';
    // Après un redémarrage, la copie enregistrée est revérifiée ici : l'onglet n'a pas besoin d'être ouvert.
    if (needsJarvis && this.enabled() && !this.controller) await this.jarvisRoot();
    const refused = this.guard(needsJarvis);
    if (refused) return refused;
    if (this.missions.working()) {
      this.notice = 'Une mission est en cours : attends sa fin ou annule-la.';
      return this.emit();
    }
    const offer = this.missionOffer;
    if (offer?.coder && offer.request === request && offer.kind === kind) {
      // Tâche 03h : un autre modèle que celui montré sur la carte ne part pas sans un second clic.
      const coder = await this.missions.plannedCoder(kind).catch(() => null);
      if (coder && coder.model !== offer.coder.model) {
        this.missionOffer = { ...offer, coder };
        this.notice = `C’est maintenant « ${coder.model} » qui écrira le code. Clique de nouveau sur « Lancer la mission » si ça te va.`;
        return this.emit();
      }
    }
    this.missionOffer = null;
    // Les lignes de la mission d'avant (« Codeur : X à la place de Y ») ne passent pas pour celles de la nouvelle.
    this.developerBulletin = null;
    if (this.projectChat) this.projectChat = { ...this.projectChat, activity: [] };
    if (kind === 'new-project') {
      this.missionChatTarget =
        projectId && projectId !== JARVIS_PROJECT_ID && projectId !== 'jarvis' && projectId !== NEW_PROJECT_SCOPE
          ? projectId
          : null;
    } else {
      this.missionChatTarget = null;
    }
    return this.missions.start(kind, request, skipQuestions, projectId, undefined, discussionContext || earlierDiff ? { ...(discussionContext ? { discussionContext } : {}), ...(earlierDiff ? { earlierDiff } : {}) } : undefined);
  }

  async answerMission(answers: string[], missionId?: string): Promise<DeveloperState> {
    if (missionId && this.missions.view().mission?.id !== missionId) return this.otherMission();
    const own = this.missions.view().mission?.projectId === JARVIS_PROJECT_ID;
    if (own && this.enabled() && !this.controller) await this.jarvisRoot();
    return this.guard(own) ?? this.missions.answer(answers);
  }

  async listMissions(projectId?: string): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    return this.missions.listMissions(projectId);
  }

  async resumeMission(id: string, projectId?: string): Promise<DeveloperState> {
    return this.guard() ?? this.missions.resume(id, projectId);
  }

  async openMission(id: string, projectId?: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    await this.missions.openMission(id, projectId);
    await this.sayInterrupted();
    return this.emit();
  }

  async startProposal(missionId: string, index: number, projectId: string): Promise<DeveloperState> {
    return (
      (await this.guardRepo(projectId === 'jarvis')) ?? this.missions.startProposal(missionId, index, projectId)
    );
  }

  async listProjects(): Promise<DeveloperState> {
    await this.projects.list();
    await this.sayInterrupted();
    return this.emit();
  }

  private interruptedSaid: Promise<void> | null = null;

  /** Une fois par démarrage : la mission coupée par la fermeture de Jarvis est dite, puis une autre peut partir. */
  private sayInterrupted(): Promise<void> {
    return (this.interruptedSaid ??= (async () => {
      if (!this.projects.view().projects) await this.projects.list();
      const projects = (this.projects.view().projects ?? []).map((project) => project.id);
      const cut = await this.missions.recoverInterrupted([JARVIS_PROJECT_ID, NEW_PROJECT_SCOPE, ...projects]);
      if (cut) this.notice = `La mission « ${cut.request.replace(/\s+/g, ' ').trim().slice(0, 80)} » a été coupée quand Jarvis s’est fermé. ${cut.kind === 'modify' || cut.kind === 'fix' ? 'Rien n’a changé dans ton projet. ' : ''}Tu peux la relancer.`;
    })().catch(() => undefined));
  }

  async importProject(path: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const result = await this.projects.import(path);
    await this.appendDeveloperChatLine(result.chatLine);
    if (result.projectId) {
      this.focusProjectId = result.projectId;
      this.notice = result.ok ? null : this.notice;
      await this.openProjectChat(result.projectId);
    }
    return this.emit();
  }

  async pickProjectFolder(): Promise<{ path: string | null; state: DeveloperState }> {
    const refused = this.guard();
    if (refused) return { path: null, state: refused };
    const picked = await dialog.showOpenDialog({
      properties: ['openDirectory', 'createDirectory'],
    });
    const folder = picked.canceled ? null : picked.filePaths[0] ?? null;
    return { path: folder, state: this.emit() };
  }

  async playProject(projectId: string): Promise<DeveloperState> {
    const resolved = await this.projects.resolve(projectId);
    if (typeof resolved === 'string') {
      this.notice = resolved;
      return this.emit();
    }
    await this.projectPreview.open(projectId, resolved.root, resolved.template ?? null);
    return this.emit();
  }

  async prepareWorkspace(path?: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const outcome = await this.projects.prepareWorkspace(path);
    if (typeof outcome === 'string') {
      await this.appendDeveloperChatLine(outcome);
      return this.emit();
    }
    await this.appendDeveloperChatLine(outcome.chatLine);
    this.focusProjectId = outcome.projectId;
    await this.openProjectChat(outcome.projectId);
    return this.emit();
  }

  async forgetProject(id: string): Promise<DeveloperState> {
    return this.guard() ?? this.projects.forget(id);
  }

  async closeProject(id: string, closed: boolean): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    if (closed) {
      if (this.focusProjectId === id) this.focusProjectId = null;
      if (this.page.view()?.projetId === id) await this.page.fermer();
    }
    return this.projects.close(id, closed);
  }

  async askProjectRemoval(id: string): Promise<DeveloperState> {
    return this.enabled() ? this.projects.askRemoval(id) : (this.guard() ?? this.state());
  }

  async answerProjectRemoval(ficheId: string, choice: 'supprimer' | 'fermer' | 'annuler'): Promise<DeveloperState> {
    if (choice === 'supprimer' && (this.launching() || this.controller)) {
      this.notice = 'Jarvis travaille en ce moment : attends la fin avant de supprimer. Rien n’a bougé.';
      return this.emit();
    }
    const id = this.projects.view().suppression?.projetId;
    await this.projects.answerRemoval(ficheId, choice);
    if (id && choice === 'fermer' && this.projects.view().projects?.some((one) => one.id === id && one.fermeLe)) return this.closeProject(id, true);
    if (id && !this.projects.view().projects?.some((one) => one.id === id)) {
      if (this.projectChat?.projectId === id) this.projectChat = null;
      if (this.focusProjectId === id) this.focusProjectId = null;
      if (this.missionOffer?.projectId === id) this.missionOffer = null;
    }
    return this.emit();
  }

  private async dossierDe(id: string): Promise<string | null> {
    if (id === JARVIS_PROJECT_ID) return this.jarvisRoot();
    return (await this.projects.list()).projects?.find((one) => one.id === id)?.path ?? null;
  }

  async openProjectFolder(id: string): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    const dossier = await this.dossierDe(id);
    const la = dossier !== null && existsSync(dossier);
    if (!la || (await this.bureau.ouvrir(dossier))) this.notice = la ? 'Windows n’a pas pu ouvrir ce dossier.' : 'Ce dossier n’est plus là.';
    return this.emit();
  }

  /** La page du projet, à côté de la discussion. Un travail fini et pas encore gardé se montre d'abord : il l'essaie avant de dire oui. */
  async showProjectPage(id: string | null): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    if (this.notice === PAGE_VIEILLE) this.notice = null;
    const racine = id && id !== JARVIS_PROJECT_ID ? await this.dossierDe(id) : null;
    if (!id || !racine) {
      await this.page.fermer();
      return this.emit();
    }
    const tache = this.tasks.view().codeTask;
    const neuf = tache?.projectId === id && tache.report?.verdict === 'success' && !tache.applied && !tache.closed && tache.worktreePath ? await dossierDeLaPage(tache.worktreePath) : null;
    const dossier = neuf ?? (await dossierDeLaPage(racine));
    if (dossier) await this.page.montrer(id, dossier, neuf !== null);
    else await this.page.fermer();
    if (dossier && !neuf && (await pageVieille(racine))) this.notice = PAGE_VIEILLE;
    return this.emit();
  }

  /** « Essayer » : la page à côté, le programme après une carte, ou d'abord la construction (sa carte aussi). */
  async tryProject(id: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const racine = await this.dossierDe(id);
    const projet = this.projects.view().projects?.find((one) => one.id === id);
    if (!racine || !projet?.essai) {
      this.notice = 'Rien à lancer dans ce projet : ouvre son dossier.';
      return this.emit();
    }
    const programme = projet.build?.artifact ? join(racine, projet.build.artifact) : null;
    if (projet.essai === 'construire' || (projet.build && (projet.essai === 'programme' && programme ? await programmeVieux(racine, programme) : await pageVieille(racine)))) {
      await this.projects.build(id);
      if (this.task?.outcome !== 'success') return this.emit();
      await this.projects.list();
      if (await dossierDeLaPage(racine)) return this.showProjectPage(id);
      return this.emit();
    }
    if (projet.essai === 'page' || !programme) return this.showProjectPage(id);
    return this.runTask('project', `Essayer ${projet.name}`, [{ id: 'confirm', label: 'Ta confirmation (toujours demandée)' }, { id: 'open', label: 'Lancement' }], async (step, signal) => {
      step('confirm', 'running');
      const command = `"${programme}"`;
      const approved = await this.askUser(
        { callId: randomId(), toolName: 'dev_try_project', title: `Lancer ${projet.name} ?`, details: 'Ouvre le programme de ce projet sur ton PC.', command, forced: true },
        signal,
        { safety: { command, level: 'always-confirm', label: SAFETY_LABELS['always-confirm'], reasons: ['programme de ton projet'], runsWithoutAsking: false }, reason: 'lancer un programme : toujours confirmé' },
      );
      step('confirm', approved ? 'done' : 'failed');
      if (!approved) return 'Rien n’a été lancé.';
      step('open', 'running');
      const souci = await this.bureau.ouvrir(programme);
      if (souci) throw new Error(`Windows n’a pas pu le lancer : ${souci}`);
      return `${projet.name} est ouvert.`;
    });
  }

  /** « Ouvrir un dossier du PC ». */
  async openProjectFromPc(): Promise<DeveloperState> {
    const { path, state } = await this.pickProjectFolder();
    if (!path) return state;
    const vide = (await readdir(path).catch(() => ['?'])).length === 0;
    const fait = vide ? await this.projects.prepareWorkspace(path) : await this.projects.import(path);
    // Un refus se dit là où il regarde, jamais dans la discussion d'un autre projet.
    const id = typeof fait === 'string' ? null : fait.projectId;
    if (!id) {
      this.notice = typeof fait === 'string' ? fait : fait.chatLine;
      return this.emit();
    }
    this.focusProjectId = id;
    return this.openProjectChat(id);
  }

  async saveProjectMemory(id: string, notes: string): Promise<DeveloperState> {
    return this.guard() ?? this.projects.saveMemory(id, notes);
  }

  async buildProject(id: string): Promise<DeveloperState> {
    return this.guard() ?? this.projects.build(id);
  }

  private chatView(
    id: string,
    name: string,
    persisted: ProjectChatPersisted,
    previewOpen: boolean,
    run?: ProjectSimpleRun | null,
  ): ProjectChatView {
    const keepRun =
      run !== undefined
        ? run
        : this.projectChat?.projectId === id
          ? (this.projectChat.run ?? null)
          : null;
    const keepActivity =
      this.projectChat?.projectId === id ? (this.projectChat.activity ?? []) : [];
    return {
      projectId: id,
      projectName: name,
      messages: persisted.messages,
      decisions: persisted.decisions,
      codingPick: persisted.codingPick,
      webSearchUsed: persisted.webSearchUsed,
      compareOffer: persisted.compareOffer,
      previewOpen,
      run: keepRun,
      activity: keepActivity,
    };
  }

  /**
   * Modèle de la discussion (barre latérale). Jamais un nom absent d’Ollama,
   * et jamais le codeur de mission : celui-ci reste `developer.codeModel`.
   */
  private async ensureCodeModel(installed?: readonly string[]): Promise<string | null> {
    const names =
      installed ??
      (await this.ollama().status()).models.map((m) => m.name);
    const developer = this.deps.getSettings().developer;
    const chat = developer.chatModel?.trim() ?? '';
    if (chat && names.includes(chat)) return chat;
    const saved = developer.codeModel.trim();
    if (saved && names.includes(saved)) return saved;
    const profile = this.deps.getSettings().machine?.profile;
    for (const spec of codeModelsOffered(profile)) {
      if (names.includes(spec.id)) return spec.id;
    }
    return names.find((n) => !/embed/i.test(n)) ?? null;
  }

  /**
   * Tâche 03e : une modification demandée en discutant est écrite par le modèle qui code,
   * pas par celui qui discute. S'il est parti d'Ollama, la discussion dit qui le remplace.
   */
  private coderForDirectChange(projectId: string, installed: readonly string[], talking: string): string {
    const chosen = chosenCodeModel(this.deps.getSettings().developer);
    if (!chosen || installed.includes(chosen)) return chosen || talking;
    this.enqueueDeveloperChatLine(
      `« ${chosen} », choisi pour coder, n’est plus dans Ollama. C’est « ${talking} » qui écrit le code.`,
      projectId,
    );
    return talking;
  }

  /**
   * Discussion de Jarvis (tâche 03g) : la demande devient une mission à lancer d'un clic, rien ne part
   * tout seul. Rend la phrase à écrire dans la discussion ; elle dit toujours quoi faire ensuite.
   */
  private async offerJarvisMission(text: string, messages: ProjectChatView['messages']): Promise<string> {
    const pointsBack = (said: string): boolean => speaksOfMission(said) !== null || (!isCodeChangeRequest(said) && (isCarryOutOrder(said) || isRetryOrder(said)));
    // « Vas-y » vise la dernière chose dite, jamais une demande plus ancienne : elle lancerait le mauvais travail.
    const last = pointsBack(text) ? messages.findLast((m) => m.role === 'user' && !pointsBack(m.content.trim()))?.content.trim() : undefined;
    if (last && !isCodeChangeRequest(last) && !dropsTheSubject(last))
      return `Je ne suis pas sûr de ce que je dois changer. Tu parlais de « ${last.length > 120 ? `${last.slice(0, 120)}…` : last} » : redis-le comme une demande, par exemple « ajoute… » ou « corrige… », et je te propose la mission.`;
    const request = pointsBack(text) ? (last && isCodeChangeRequest(last) ? last : undefined) : text;
    if (!request) return 'Dis-moi en une phrase ce que je dois changer dans Jarvis, et je te propose la mission.';
    if (request.length > MISSION_REQUEST_MAX)
      return `Ta demande fait ${request.length} caractères, une mission en accepte ${MISSION_REQUEST_MAX}. Raccourcis-la, ou coupe-la en deux, puis renvoie-la.`;
    const kind = isSeparateProduct(request) ? 'new-project' : changeMissionKind(request);
    const coder = await this.missions.plannedCoder(kind).catch(() => null);
    this.missionOffer = { projectId: JARVIS_PROJECT_ID, kind, request, coder };
    return kind === 'new-project'
      ? 'Un jeu ou une appli se fait dans un projet à part, pas dans Jarvis. Je peux le créer : clique sur « Lancer la mission ».'
      : 'C’est une demande de code : clique sur « Lancer la mission » pour que je m’en occupe. Tes fichiers ne changent pas sans ton accord.';
  }

  private mergeChatEffects(
    persisted: ProjectChatPersisted,
    effects: ProjectChatSideEffects,
    messages: ProjectChatView['messages'],
  ): ProjectChatPersisted {
    const decisions = [...persisted.decisions];
    for (const d of effects.decisions) {
      const text = d.trim();
      if (text && !decisions.includes(text)) decisions.push(text);
    }
    return {
      version: 2,
      messages,
      decisions: decisions.slice(0, 40),
      codingPick: effects.codingPick
        ? { model: effects.codingPick.model, reason: effects.codingPick.reason, at: Date.now() }
        : persisted.codingPick,
      webSearchUsed: persisted.webSearchUsed || effects.webSearchUsed,
      compareOffer: effects.compareOffer ?? persisted.compareOffer,
      graphicsEngineGranted:
        persisted.graphicsEngineGranted === true || effects.graphicsEngineGranted === true,
    };
  }

  private withGraphicsEngineGrantFromUser(
    persisted: ProjectChatPersisted,
    userText: string,
  ): ProjectChatPersisted {
    if (persisted.graphicsEngineGranted) return persisted;
    const lastAssistant = [...persisted.messages]
      .reverse()
      .find((m) => m.role === 'assistant')?.content;
    if (!userGrantsGraphicsEngineInMessage(userText, lastAssistant)) return persisted;
    const decisions = persisted.decisions.includes(GRAPHICS_ENGINE_GRANT_DECISION)
      ? persisted.decisions
      : [...persisted.decisions, GRAPHICS_ENGINE_GRANT_DECISION];
    return { ...persisted, graphicsEngineGranted: true, decisions };
  }

  async openProjectChat(projectId: string): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    const id = projectId.trim();
    if (!id) {
      this.notice = 'Projet introuvable.';
      return this.emit();
    }
    const resolved = await this.projects.resolve(id);
    if (typeof resolved === 'string') {
      this.notice = resolved;
      return this.emit();
    }
    const persisted = await this.projects.loadChatState(id);
    const previewOpen = this.projectPreview.isOpen(id);
    this.projectChat = this.chatView(id, resolved.name, persisted, previewOpen);
    return this.emit();
  }

  async setProjectChatPreview(projectId: string, open: boolean): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    const id = projectId.trim();
    const resolved = await this.projects.resolve(id);
    if (typeof resolved === 'string') {
      this.notice = resolved;
      return this.emit();
    }
    if (open) {
      const ok = await this.projectPreview.open(id, resolved.root, resolved.template ?? null);
      if (!ok) {
        this.notice =
          'Aucun aperçu jouable : le projet doit avoir un index.html (gabarit jeu web ou page locale).';
      }
    } else this.projectPreview.close();
    const persisted = await this.projects.loadChatState(id);
    this.projectChat = this.chatView(id, resolved.name, persisted, this.projectPreview.isOpen(id));
    return this.emit();
  }

  async sendProjectChat(
    projectId: string,
    text: string,
    withScreenshot = false,
  ): Promise<DeveloperState> {
    // « Annule la mission » devant une proposition, sans rien qui tourne : c'est la proposition qu'il refuse.
    const running = this.launching() || ['running', 'task', 'waiting-answers'].includes(this.missions.view().mission?.status ?? '');
    if (this.enabled() && asksToCancelMission(text) && (running || this.missionOffer?.projectId !== projectId.trim())) return this.cancelMission();
    if (projectId === JARVIS_PROJECT_ID && this.enabled() && !this.controller) await this.jarvisRoot();
    const refused = await this.guardRepo(projectId === 'jarvis');
    if (refused) return refused;
    const id = projectId.trim();
    const userText = text.trim();
    const offered = this.missionOffer;
    this.missionOffer = null;
    const answer = offered?.projectId === id && !withScreenshot ? offerAnswer(userText) : null;
    if (offered?.projectId === id && (answer === 'launch' || isCarryOutOrder(userText) || launchesTheOffer(userText) || /^(?:(?:oui|ok|d['’]accord|vas[- ]y|lance(?:[- ]la)?(?: la mission)?)[\s,.!]*)+$/iu.test(userText))) {
      this.missionOffer = offered;
      return this.startMission(offered.kind, offered.request, false, offered.kind === 'new-project' ? undefined : id);
    }
    if (userText.length < 2) {
      this.notice = 'Écris au moins quelques mots.';
      return this.emit();
    }
    const status = await this.ollama().status();
    const installed = status.models.map((m) => m.name);
    const model = await this.ensureCodeModel(installed);
    if (!model) {
      this.notice =
        'Jarvis n’a pas encore de modèle prêt pour ce projet. Vérifie qu’Ollama tourne avec un modèle de code installé.';
      return this.emit();
    }
    const resolved = await this.projects.resolve(id);
    if (typeof resolved === 'string') {
      this.notice = resolved;
      return this.emit();
    }
    const priorPersisted =
      this.projectChat?.projectId === id
        ? {
            version: 2 as const,
            messages: this.projectChat.messages,
            decisions: this.projectChat.decisions,
            codingPick: this.projectChat.codingPick,
            webSearchUsed: this.projectChat.webSearchUsed,
            compareOffer: this.projectChat.compareOffer,
            graphicsEngineGranted: this.projectChat.graphicsEngineGranted,
          }
        : await this.projects.loadChatState(id);
    const now = Date.now();
    const userMsg = {
      id: randomId(),
      role: 'user' as const,
      content: userText,
      at: now,
      ...(withScreenshot ? { hasScreenshot: true } : {}),
    };
    const pendingMessages = [...priorPersisted.messages, userMsg];
    const chatPersisted = this.withGraphicsEngineGrantFromUser(
      { ...priorPersisted, messages: pendingMessages },
      userText,
    );
    this.projectChat = this.chatView(
      id,
      resolved.name,
      chatPersisted,
      this.projectPreview.isOpen(id),
    );
    await this.projects.saveChatState(id, chatPersisted);
    let focusResolved = resolved;
    let focusChatId = id;
    if (answer === 'drop' || (!withScreenshot && dropsTheSubject(userText))) {
      const mine = offered?.projectId === id;
      const unsure = mine && dropOrAgree(userText);
      if (unsure) this.missionOffer = offered;
      const line = unsure
        ? 'Je la lance, ou je la retire ? Réponds « lance » ou « laisse tomber ».'
        : mine
          ? 'D’accord, je retire la mission proposée. Rien n’est lancé.'
          : 'D’accord, on laisse ça.';
      await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, line);
      return this.emit();
    }
    // Tâche 03g : on parle de la mission sans dire de travail. La proposition reste à l'écran, et le modèle,
    // qui dirait « je la lance » sans rien lancer, n'est pas appelé. Une mission tourne : le chemin d'avant.
    const aboutMission = id === JARVIS_PROJECT_ID && !withScreenshot && !this.controller ? (answer ? 'talk' : speaksOfMission(userText)) : null;
    if (aboutMission && offered?.projectId === id) this.missionOffer = offered;
    if (aboutMission && aboutMission !== 'ask') {
      let line = '';
      if (this.missionOffer) {
        const { request } = this.missionOffer;
        line = `Rien n’est lancé pour l’instant. La mission proposée : « ${request.length > 120 ? `${request.slice(0, 120)}…` : request} ». Je la lance, ou je la retire ? Réponds « lance » ou « laisse tomber ».`;
      } else if (aboutMission === 'order') line = await this.offerJarvisMission(userText, pendingMessages);
      else if (aboutMission === 'no') line = 'D’accord, je ne lance rien.';
      else if (offerAnswer(userText) === 'drop') line = 'Aucune mission n’est proposée ni en cours : je n’ai rien à retirer.';
      if (line) {
        await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, line);
        return this.emit();
      }
    }
    const carry = isCarryOutOrder(userText);
    if (carry) {
      const announced = announcedFolderPath(pendingMessages);
      if (announced) {
        const views = await this.projects.refresh();
        const found = views.find((view) => sameFolderPath(view.path, announced));
        if (found) {
          const switched = await this.projects.resolve(found.id);
          if (typeof switched !== 'string') {
            focusResolved = switched;
            focusChatId = found.id;
          }
        }
      }
    }
    const orderRoute = carry
      ? focusResolved.id === JARVIS_PROJECT_ID
        ? 'jarvis-not-target'
        : 'supervise-open'
      : routeProjectChatOrder(
          userText,
          {
            jarvis: resolved.id === JARVIS_PROJECT_ID,
            template: resolved.template ?? null,
          },
          withScreenshot,
        );
    if (resolved.id === JARVIS_PROJECT_ID && (orderRoute === 'offer-mission' || orderRoute === 'jarvis-not-target')) {
      const line = await this.offerJarvisMission(userText, pendingMessages);
      await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, line);
      return this.emit();
    }
    const ack =
      isRetryOrder(userText)
          ? 'Je relance le Codeur sur ce projet.'
          : orderRoute === 'direct'
            ? 'Je modifie ce projet.'
            : orderRoute === 'supervise-open'
              ? 'Je le fais dans ce dossier.'
              : orderRoute === 'new-folder'
                ? 'Je crée le dossier du projet.'
                : '';
    const ackId = orderRoute === 'supervise-open' ? focusChatId : id;
    const ackName = orderRoute === 'supervise-open' ? focusResolved.name : resolved.name;
    let thread = pendingMessages;
    if (ack) {
      thread = await this.noteInProjectChat(ackId, ackName, chatPersisted, pendingMessages, ack);
    }
    if (orderRoute === 'new-folder' || orderRoute === 'supervise-open') {
      return this.runProjectChatNewProjectMission(
        focusChatId,
        focusResolved,
        carry ? carryOutMissionRequest(thread, userText) : userText,
        { ...chatPersisted, messages: thread },
        thread,
        orderRoute === 'supervise-open',
      );
    }
    if (orderRoute === 'direct') {
      return this.runProjectChatDirect(
        id,
        resolved,
        userText,
        { ...chatPersisted, messages: thread },
        thread,
        this.coderForDirectChange(id, installed, model),
      );
    }
    const where = withScreenshot ? null : asksWhereFileIs(userText);
    const foundFiles = await this.findNamedFiles(resolved.root, userText);
    if (where && foundFiles) {
      await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, whereFileReply(where, foundFiles));
      return this.emit();
    }
    let screenshotBase64: string | undefined;
    if (withScreenshot) {
      if (!this.projectPreview.isOpen(id)) {
        const line = 'Ouvre d’abord l’aperçu à côté du chat, puis envoie avec capture.';
        this.notice = line;
        await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, line);
        return this.emit();
      }
      const png = await this.projectPreview.capturePng();
      if (!png) {
        const line = 'Capture impossible : l’aperçu n’est pas prêt.';
        this.notice = line;
        await this.noteInProjectChat(id, resolved.name, chatPersisted, pendingMessages, line);
        return this.emit();
      }
      await this.projects.saveChatScreenshot(id, userMsg.id, png);
      screenshotBase64 = png.toString('base64');
    }
    const effects: ProjectChatSideEffects = {
      decisions: [],
      webSearchUsed: chatPersisted.webSearchUsed,
    };
    const chatTools = createProjectChatTools({
      getSettings: () => this.deps.getSettings(),
      searchRegistry: this.deps.searchRegistry,
      installedModels: () => this.models.state().installedModels,
      onSuggestCoder: (picked, reason) => {
        effects.codingPick = { model: picked, reason };
      },
      onRememberDecision: (decision) => {
        effects.decisions.push(decision);
      },
      onGrantGraphicsEngine: () => {
        effects.graphicsEngineGranted = true;
        effects.decisions.push(GRAPHICS_ENGINE_GRANT_DECISION);
      },
      onOfferCompare: (alternateModel, reason) => {
        effects.compareOffer = { alternateModel, reason };
      },
      webSearchUsed: () => chatPersisted.webSearchUsed || effects.webSearchUsed,
      markWebSearchUsed: () => {
        effects.webSearchUsed = true;
      },
    });
    this.pushProjectChatActivity(id, 'Je lis le projet pour te répondre.');
    this.emit();
    return this.runTask(
      'project-chat',
      `Discussion — ${resolved.name}`,
      [
        { id: 'model', label: 'Modèle de code' },
        { id: 'read', label: 'Lecture pour répondre' },
        { id: 'reply', label: 'Réponse' },
      ],
      async (step, signal) => {
        step('model', 'done', model);
        step('read', 'running');
        // Les décisions ont déjà leur place dans la consigne de la discussion.
        const memory = await this.missions.loadMemory(id, { decisions: false });
        // La question est ajoutée à part ; une réponse ratée d'avant n'apprend rien au modèle.
        const history = priorPersisted.messages
          .map((m) => ({ role: m.role, content: m.role === 'user' ? m.content : onlyItsReply(m.content) }))
          .filter((m) => m.role === 'user' || (unusableReply(m.content) === null && !m.content.startsWith('Je n’ai pas pu répondre')));
        let noAnswer = false;
        let replyText = '';
        const answer = async (talking: string): Promise<string> => {
          const code = createCodeAIProvider(this.deps.registry, {
            model: talking,
            baseUrl: this.ollama().baseUrl,
            options: this.models.optionsFor(talking, 'parler'),
            fetch: headContext.fetch,
          });
          const result = await runProjectChatTurn(
            {
              code,
              readTools: this.auditedReadTools(ASK_TOOLS, resolved.root),
              chatTools,
              profile: resolved.profile,
              memoryNotes: memory,
              decisions: chatPersisted.decisions,
              installedModels: installed,
              webSearchUsed: chatPersisted.webSearchUsed,
              graphicsEngineGranted: hasGraphicsEngineGrant(
                chatPersisted.graphicsEngineGranted === true,
                chatPersisted.decisions,
              ),
              history,
              signal,
              beforeRound: () => this.yieldToChat(talking, signal),
              requestConfirmation: (request) => this.askUser(request, signal),
              screenshotBase64,
              effects,
              foundFiles: foundFiles ?? [],
            },
            userText,
          );
          const reply = result.reply.trim();
          const wrong = unusableReply(reply, foundFiles ?? []);
          noAnswer = wrong !== null;
          if (wrong) throw new Error(`« ${talking} » n’a pas donné de vraie réponse (${wrong})`);
          step('read', 'done', `${result.calls} lecture(s), ${result.rounds} tour(s)`);
          return reply;
        };
        try {
          replyText = await answer(model);
        } catch (error) {
          signal.throwIfAborted();
          // Le modèle choisi pour coder prend la suite, et c'est dit (tâche 03g).
          const coder = chosenCodeModel(this.deps.getSettings().developer);
          const second = coder && coder !== model && installed.includes(coder) ? coder : null;
          let why = error instanceof Error ? error.message : String(error);
          if (second) {
            // Ce qu'une réponse rejetée voulait noter ne compte pas ; la recherche web, elle, a bien eu lieu.
            effects.decisions.length = 0;
            delete effects.codingPick;
            delete effects.compareOffer;
            delete effects.graphicsEngineGranted;
            step('model', 'done', second);
            this.pushProjectChatActivity(id, `« ${model} » n’a pas su répondre : je demande à « ${second} ».`);
            this.emit();
            try {
              replyText = `« ${model} » n’a pas su répondre, c’est « ${second} » qui répond.\n\n${await answer(second)}`;
            } catch (again) {
              signal.throwIfAborted();
              why = `${why} ; ${again instanceof Error ? again.message : String(again)}`;
            }
          }
          if (!replyText) {
            replyText = `Je n’ai pas pu répondre : ${why.replace(/[.\s]+$/, '')}. ${noAnswer ? 'Choisis un autre « Modèle du chat » (onglet Développeur), puis repose la question.' : 'Vérifie qu’Ollama tourne, puis repose la question.'}`;
            step('read', 'failed', why);
          }
        }
        if (!replyText) replyText = 'Je n’ai pas pu répondre : réponse vide du modèle.';
        step('reply', 'running');
        const failedReply = replyText.startsWith('Je n’ai pas pu répondre');
        const assistant = {
          id: randomId(),
          role: 'assistant' as const,
          content: replyText,
          at: Date.now(),
        };
        const nextMessages = [...pendingMessages, assistant];
        const merged = this.mergeChatEffects(chatPersisted, effects, nextMessages);
        await this.projects.saveChatState(id, merged);
        this.projectChat = this.chatView(
          id,
          resolved.name,
          merged,
          this.projectPreview.isOpen(id),
        );
        step('reply', failedReply ? 'failed' : 'done');
        if (failedReply) throw new Error(replyText);
        return 'Réponse ajoutée à la discussion du projet.';
      },
    );
  }

  /** Les fichiers nommés dans la question, cherchés pour de vrai ; `null` : aucun nom, ou la liste ne se lit pas. */
  private async findNamedFiles(root: string, text: string): Promise<string[] | null> {
    const names = namedFiles(text);
    if (!names.length) return null;
    const found: string[] = [];
    for (const name of names) {
      const outcome = await this.auditedReadTools(ASK_TOOLS, root).execute(
        { id: randomId(), name: 'dev_search_files', arguments: { query: name } },
        { requestConfirmation: async () => false },
      );
      const files = (outcome.data as { files?: string[] } | undefined)?.files;
      if (!files) return null;
      found.push(...filesNamed(name, files).slice(0, names.length === 1 ? 50 : 4));
    }
    return found;
  }

  /** Ligne visible tout de suite dans le fil, avant un travail long. */
  private async noteInProjectChat(
    id: string,
    name: string,
    persisted: ProjectChatPersisted,
    messages: ProjectChatView['messages'],
    text: string,
  ): Promise<ProjectChatView['messages']> {
    const assistant = {
      id: randomId(),
      role: 'assistant' as const,
      content: text.trim(),
      at: Date.now(),
    };
    const next = [...messages, assistant].slice(-80);
    const merged = { ...persisted, messages: next };
    await this.projects.saveChatState(id, merged);
    this.projectChat = this.chatView(id, name, merged, this.projectPreview.isOpen(id));
    this.emit();
    return next;
  }

  private pushProjectChatActivity(projectId: string, line: string): void {
    if (!this.projectChat || this.projectChat.projectId !== projectId) return;
    const prev = this.projectChat.activity ?? [];
    if (prev[prev.length - 1] === line) return;
    // « Mission … en cours… » entre deux étapes : une fois suffit.
    if (/^Mission .* en cours…$/u.test(line) && prev.includes(line)) return;
    this.projectChat = {
      ...this.projectChat,
      activity: [...prev, line].slice(-48),
    };
  }

  private syncProjectChatActivity(): void {
    if (!this.projectChat) return;
    const line = this.nextProjectChatActivityLine();
    if (line) this.pushProjectChatActivity(this.projectChat.projectId, line);
  }

  private nextProjectChatActivityLine(): string | null {
    if (this.confirmation) {
      return 'En attente de ton accord : utilise Autoriser ou Refuser (panneau jaune).';
    }
    const mission = this.missions.view().mission;
    if (mission?.status === 'waiting-answers') {
      return 'Jarvis attend tes réponses aux questions ci-dessus.';
    }
    if (mission) {
      const step = mission.steps.find((s) => s.status === 'running');
      if (step) return `${step.label}…`;
      if (mission.status === 'task') return this.runningTaskLine();
      if (mission.status === 'running') {
        const label = MISSION_LABELS[mission.kind] ?? mission.kind;
        return `Mission ${label} en cours…`;
      }
      if (mission.status === 'finished') {
        // 5.0.78 : terminée sans verdict « réussie » (tests verts, revue non faite) : le dire.
        const why = mission.verdict === null ? mission.summary?.trim() : '';
        return why ? `Mission terminée, à vérifier : ${why.split(/\s+/).slice(0, 28).join(' ')}` : 'Mission terminée.';
      }
      if (mission.status === 'failed') {
        const why = mission.summary?.trim();
        return why ? `Mission échouée : ${why.split(/\s+/).slice(0, 28).join(' ')}` : 'Mission échouée.';
      }
    }
    const running = this.runningTaskLine();
    if (running) return running;
    const codeTask = this.tasks.view().codeTask;
    if (codeTask?.status === 'awaiting-approval') {
      return 'Plan prêt : valide ou refuse le plan ci-dessus.';
    }
    return null;
  }

  /** L'étape vraiment en cours, ou rien : jamais « écriture » pendant le plan (tâche 03j). */
  private runningTaskLine(): string | null {
    const step = this.task?.steps.find((s) => s.status === 'running');
    if (!step) return null;
    const detail = step.detail?.trim();
    // « (rien n'est modifié) » vaut pour l'étape, pas pour la suite : sans la parenthèse, rien ne trompe.
    const label = step.label.replace(/ \(.*\)$/u, '');
    return detail ? `${label} : ${detail}` : `${label}…`;
  }

  /** Chat → mission « Nouveau projet » (plateforme 2D, appli, etc.). */
  private async runProjectChatNewProjectMission(
    id: string,
    resolved: ResolvedProject,
    userText: string,
    priorPersisted: ProjectChatPersisted,
    pendingMessages: ProjectChatView['messages'],
    reuseOpenProject: boolean,
  ): Promise<DeveloperState> {
    const order = briefWithoutTrademark(userText);
    const simpleRun: ProjectSimpleRun = {
      request: userText,
      phase: 'running',
      intent: reuseOpenProject
        ? 'Le Superviseur prend l’ordre. Les agents écrivent dans ce dossier.'
        : 'Je lance la mission Nouveau projet…',
      result: null,
    };
    this.projectChat = this.chatView(
      id,
      resolved.name,
      { ...priorPersisted, messages: pendingMessages },
      this.projectPreview.isOpen(id),
      simpleRun,
    );
    this.pushProjectChatActivity(
      id,
      reuseOpenProject
        ? 'Superviseur : ordre pris, les agents écrivent dans ce dossier.'
        : 'Mission démarrée : nouveau projet (gabarit adapté).',
    );
    this.emit();
    const { discussionContext } = missionRequestFromProjectChat(
      pendingMessages,
      priorPersisted.decisions,
    );
    const extras = {
      discussionContext,
      projectDecisions: priorPersisted.decisions,
    };
    this.missionChatTarget = id;
    const done = await this.missions.start(
      'new-project',
      order,
      true,
      reuseOpenProject ? id : undefined,
      undefined,
      extras,
    );
    const mission = done.mission;
    const task = done.codeTask;
    const ok = mission?.status === 'finished';
    const failed = mission?.status === 'failed' || mission?.status === 'cancelled';
    simpleRun.phase = ok ? 'success' : failed ? 'failed' : 'running';
    if (task?.diff?.length) {
      (simpleRun as ProjectSimpleRun & { diff?: typeof task.diff }).diff = task.diff;
    }
    const agentLine = (mission?.agents ?? [])
      .map((agent) => agent.name)
      .filter(Boolean)
      .join(', ');
    const focusEarly =
      mission?.projectId && mission.projectId !== NEW_PROJECT_SCOPE ? mission.projectId : id;
    const focusResolvedEarly = await this.projects.resolve(focusEarly);
    const folder =
      typeof focusResolvedEarly === 'string' ? null : focusResolvedEarly.root;
    const delivered = levelDelivered(folder);
    const banner = creationJournalBanner({
      ok,
      folderWritten: gameFolderWritten(folder),
      levelWritten: delivered,
      journalNote: mission?.journalNote,
      summary: mission?.summary,
    });
    const presented =
      ok && delivered && folder
        ? await presentWrittenGame({
            root: folder,
            openPreview: async (root) => {
              try {
                return await this.projectPreview.open(
                  focusEarly,
                  root,
                  typeof focusResolvedEarly === 'string' ? null : focusResolvedEarly.template ?? null,
                );
              } catch {
                return false;
              }
            },
            placeShortcut: async () => {
              try {
                if (/Raccourci/i.test(mission?.summary ?? '')) return 'déjà';
                const node =
                  (typeof focusResolvedEarly !== 'string' &&
                    focusResolvedEarly.template === 'web-game' &&
                    (await this.environmentNode())) ||
                  null;
                const shortcut = await createProjectDesktopShortcut({
                  projectId: focusEarly,
                  projectName:
                    typeof focusResolvedEarly === 'string' ? focusEarly : focusResolvedEarly.name,
                  template:
                    typeof focusResolvedEarly === 'string'
                      ? undefined
                      : focusResolvedEarly.template ?? undefined,
                  projectRoot: folder,
                  platform: this.deps.platform,
                  home: this.deps.home,
                  run: this.run,
                  ...(node ? { node } : {}),
                  jarvisExe:
                    typeof app?.getPath === 'function' ? app.getPath('exe') : process.execPath,
                });
                return shortcut?.label ?? null;
              } catch {
                return null;
              }
            },
          }).catch(() => null)
        : null;
    const creationReport = creationChatLines(folder, ok);
    const report =
      banner.text ??
      (presented?.delivered ? `${creationReport}\n${presented.line}` : creationReport);
    const agentSentence = agentLine ? `Agents : ${agentLine}.` : '';
    const shownOk = (ok || banner.kept || presented?.delivered === true) && !banner.retry;
    simpleRun.phase = banner.retry
      ? 'failed'
      : shownOk
        ? 'success'
        : failed || banner.failedShort
          ? 'failed'
          : 'running';
    simpleRun.intent = banner.retry
      ? banner.text!
      : banner.kept
        ? 'Jeu écrit.'
        : shownOk
          ? 'Création terminée.'
          : banner.failedShort
            ? banner.text!
            : failed
              ? 'La création n’a pas abouti.'
              : 'Création en cours.';
    simpleRun.result = banner.retry
      ? banner.text
      : shownOk
        ? report
        : banner.failedShort
          ? banner.text
          : failed
            ? 'La création n’a pas abouti.'
            : null;
    if (banner.kept || banner.failedShort || banner.retry) this.pushProjectChatActivity(id, banner.text!);
    else if (ok) this.pushProjectChatActivity(id, 'Fichiers du jeu écrits.');
    else if (failed) this.pushProjectChatActivity(id, 'La création n’a pas abouti.');
    const assistantText =
      banner.kept || banner.failedShort || banner.retry
        ? banner.text!
        : presented?.delivered
          ? [creationReport, presented.line, agentSentence].filter(Boolean).join('\n')
          : [report, agentSentence].filter(Boolean).join('\n');
    const assistant = {
      id: randomId(),
      role: 'assistant' as const,
      content: assistantText,
      at: Date.now(),
    };
    await this.chatLineTail;
    const live =
      this.projectChat?.projectId === focusEarly ? this.projectChat.messages : pendingMessages;
    const nextMessages = [...live, assistant];
    const merged = this.mergeChatEffects(
      priorPersisted,
      { decisions: [], webSearchUsed: false },
      nextMessages,
    );
    const focusId = focusEarly;
    const focusName =
      typeof focusResolvedEarly === 'string' ? resolved.name : focusResolvedEarly.name;
    await this.projects.saveChatState(focusId, merged);
    this.missionChatTarget = focusId;
    this.projectChat = this.chatView(
      focusId,
      focusName,
      merged,
      this.projectPreview.isOpen(focusId),
      simpleRun,
    );
    void this.projects.list();
    return this.emit();
  }

  /** Demande claire → plan auto, copie isolée, tests, application au projet sans cartes intermédiaires. */
  private async runProjectChatDirect(
    id: string,
    resolved: ResolvedProject,
    userText: string,
    priorPersisted: ProjectChatPersisted,
    pendingMessages: ProjectChatView['messages'],
    model: string,
  ): Promise<DeveloperState> {
    let simpleRun: ProjectSimpleRun = {
      request: userText,
      phase: 'running',
      intent: 'Je prépare la modification…',
      result: null,
    };
    this.projectChat = this.chatView(
      id,
      resolved.name,
      { ...priorPersisted, messages: pendingMessages },
      this.projectPreview.isOpen(id),
      simpleRun,
    );
    this.pushProjectChatActivity(id, 'Modification directe : plan, code et tests.');
    this.emit();
    const { summary, discussionContext } = missionRequestFromProjectChat(
      pendingMessages,
      priorPersisted.decisions,
    );
    const engineOk = hasGraphicsEngineGrant(
      priorPersisted.graphicsEngineGranted === true,
      priorPersisted.decisions,
    );
    const planContext = [
      discussionContext,
      priorPersisted.decisions.length
        ? `Décisions : ${priorPersisted.decisions.join(' · ')}`
        : '',
      graphicsEngineChatPromptLine(engineOk, priorPersisted.decisions),
    ]
      .filter(Boolean)
      .join('\n\n');
    const hooks: TaskHooks = {
      directRun: true,
      autoApprovePlan: true,
      planContext,
      graphicsEngineGranted: engineOk,
      onPhase: (phase, status, detail, extra) => {
        if (status === 'done' || status === 'failed') {
          const name =
            phase === 'test'
              ? 'Testeur'
              : phase === 'edit' || phase === 'fix'
                ? 'Codeur'
                : phase === 'plan'
                  ? 'Architecte'
                  : phase === 'review'
                    ? 'Relecteur'
                    : 'Diagnostic';
          this.enqueueDeveloperChatLine(
            developerStepSentence({
              name,
              status,
              detail,
              files: extra?.files,
              error: status === 'failed' ? detail : undefined,
            }),
            id,
          );
        }
        if (this.projectChat?.projectId !== id) return;
        simpleRun = {
          ...simpleRun,
          intent: directRunIntent(phase, status, detail),
        };
        this.projectChat = {
          ...this.projectChat,
          run: simpleRun,
        };
        this.deps.emit(this.state());
      },
    };
    const started = await this.tasks.start(summary, {
      model,
      project: {
        id: resolved.id,
        root: resolved.root,
        profile: resolved.profile,
        templateId: resolved.template ?? undefined,
      },
      hooks,
    });
    const task = this.tasks.view().codeTask;
    const verdict = task?.report?.verdict;
    let applied = false;
    if (verdict === 'success') {
      const applyState = await this.noteApplied(this.tasks.applyDirectToProject());
      applied = Boolean(applyState.notice?.includes('Modification appliquée'));
      this.notice = applyState.notice;
    } else if (this.notice === null && task?.report) {
      this.notice =
        verdict === 'failed'
          ? 'Les vérifications n’ont pas réussi : ton projet n’a pas été modifié.'
          : null;
    }
    const ok = verdict === 'success' && applied;
    simpleRun = {
      ...simpleRun,
      phase: ok ? 'success' : 'failed',
      intent: ok ? 'Terminé.' : simpleRun.intent,
      result: ok
        ? 'La modification est dans ton projet. Tu peux réessayer ou demander autre chose.'
        : task?.report?.verdict === 'success' && !applied
          ? 'Les tests ont réussi mais la fusion a échoué ; ton projet n’a pas changé.'
          : 'Échec : le programme demandé n’a pas été livré. Ton projet sur le disque n’a pas été fusionné (gabarit neutre ou version précédente intacte).',
      diff: task?.diff?.length ? task.diff : undefined,
      canRevert: ok,
    };
    const assistantText = ok
      ? `C’est fait : ${task?.plan?.summary ?? userText}\n\nTu peux tester dans l’aperçu ou me demander un autre changement.`
      : simpleRun.result!;
    const assistant = {
      id: randomId(),
      role: 'assistant' as const,
      content: assistantText || 'Je n’ai pas pu modifier ce projet.',
      at: Date.now(),
    };
    await this.chatLineTail;
    const live = this.projectChat?.projectId === id ? this.projectChat.messages : pendingMessages;
    const nextMessages = [...live, assistant];
    const merged = this.mergeChatEffects(priorPersisted, { decisions: [], webSearchUsed: false }, nextMessages);
    await this.projects.saveChatState(id, merged);
    this.projectChat = this.chatView(
      id,
      resolved.name,
      merged,
      this.projectPreview.isOpen(id),
      simpleRun,
    );
    void started;
    return this.emit();
  }

  async startMissionFromChat(projectId: string): Promise<DeveloperState> {
    const refused = await this.guardRepo(projectId === 'jarvis');
    if (refused) return refused;
    const id = projectId.trim();
    const persisted =
      this.projectChat?.projectId === id
        ? {
            version: 2 as const,
            messages: this.projectChat.messages,
            decisions: this.projectChat.decisions,
            codingPick: this.projectChat.codingPick,
            webSearchUsed: this.projectChat.webSearchUsed,
            compareOffer: this.projectChat.compareOffer,
          }
        : await this.projects.loadChatState(id);
    if (!persisted.messages.some((m) => m.role === 'user')) {
      this.notice = 'Écris au moins un message dans la discussion avant de lancer une mission.';
      return this.emit();
    }
    const { summary, discussionContext } = missionRequestFromProjectChat(
      persisted.messages,
      persisted.decisions,
    );
    const extras = {
      discussionContext,
      projectDecisions: persisted.decisions,
    };
    this.missionOffer = null;
    return this.missions.start('modify', briefWithoutTrademark(summary), false, id, undefined, extras);
  }

  async compareProjectChatModels(
    projectId: string,
    alternateModel: string,
  ): Promise<DeveloperState> {
    const refused = await this.guardRepo(projectId === 'jarvis');
    if (refused) return refused;
    const id = projectId.trim();
    const alternate = alternateModel.trim();
    const primary = chosenCodeModel(this.deps.getSettings().developer);
    if (!primary) {
      this.notice = `Choisis d’abord le modèle qui code (${CODE_MODEL_PLACE}).`;
      return this.emit();
    }
    if (alternate === primary) {
      this.notice = 'Choisis un autre modèle installé que le modèle de code actuel.';
      return this.emit();
    }
    const status = await this.ollama().status();
    const installed = new Set(status.models.map((m) => m.name));
    if (!installed.has(primary) || !installed.has(alternate)) {
      this.notice = 'Les deux modèles doivent être installés dans Ollama (pas de téléchargement ici).';
      return this.emit();
    }
    const resolved = await this.projects.resolve(id);
    if (typeof resolved === 'string') {
      this.notice = resolved;
      return this.emit();
    }
    const persisted = await this.projects.loadChatState(id);
    const { summary, discussionContext } = missionRequestFromProjectChat(
      persisted.messages,
      persisted.decisions,
    );
    const planContext = [
      discussionContext,
      persisted.decisions.length
        ? `Décisions : ${persisted.decisions.join(' · ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    return this.tasks.compareModels(
      summary,
      {
        id: resolved.id,
        root: resolved.root,
        profile: resolved.profile,
        templateId: resolved.template,
      },
      primary,
      alternate,
      planContext,
    );
  }

  async applyTask(missionId?: string): Promise<DeveloperState> {
    return this.guard() ?? this.otherReport(missionId) ?? this.noteApplied(this.tasks.apply());
  }

  async revertTask(missionId?: string): Promise<DeveloperState> {
    return this.guard() ?? this.otherReport(missionId) ?? this.noteApplied(this.tasks.revertApply());
  }

  /** La mission dont vient la tâche retient si son travail est dans le projet. */
  private async noteApplied(done: Promise<DeveloperState>): Promise<DeveloperState> {
    await done;
    await this.missions.noteApplied();
    return this.emit();
  }

  async realBenchmark(modelId: string): Promise<DeveloperState> {
    return (await this.guardRepo()) ?? this.models.realBenchmark(modelId);
  }

  private emit(): DeveloperState {
    this.syncProjectChatActivity();
    const state = this.state();
    this.deps.emit(state);
    return state;
  }

  /** Comme `guard(true)`, après avoir relu une copie refusée : l'utilisateur vient peut-être de la mettre à jour. */
  private async guardRepo(needsRepo = true): Promise<DeveloperState | null> {
    if (needsRepo && this.enabled() && !this.controller) await this.jarvisRoot();
    return this.guard(needsRepo);
  }

  private guard(needsRepo = false): DeveloperState | null {
    if (!this.enabled()) {
      this.notice = DEVELOPER_DISABLED_NOTICE;
      return this.state();
    }
    if (this.controller) {
      this.notice = 'Une tâche est déjà en cours : attends sa fin ou annule-la.';
      return this.emit();
    }
    if (needsRepo && !this.repo?.ok) {
      this.notice = this.repoNotice();
      return this.emit();
    }
    this.notice = null;
    return null;
  }

  private setRepo(facts: RepoFacts): void {
    const report = validateRepo(facts, this.deps.appVersion(), this.deps.oneDriveRoots());
    this.repoPath = facts.path;
    this.repoFacts = facts;
    this.repo = {
      ok: report.ok,
      checks: report.checks,
      branch: facts.branch ?? null,
      version: facts.desktopVersion ?? null,
    };
  }

  async detect(): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const saved = this.deps.getSettings().developer.repoPath;
    const candidates = [
      ...(saved ? [saved] : []),
      ...candidateRepoPaths({ platform: this.deps.platform, home: this.deps.home }),
    ].filter((path) => !this.deps.reservedRepo?.(path));
    const found = await detectRepo([...new Set(candidates)], this.run);
    if (found) this.setRepo(found);
    else {
      this.repoPath = this.state().suggestedPath;
      this.repo = null;
      this.notice = `Aucune copie de Jarvis trouvée. Jarvis peut cloner le code dans ${this.repoPath}, avec ta confirmation.`;
    }
    return this.emit();
  }

  async validate(path: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const trimmed = path.trim();
    if (!trimmed) {
      this.notice = 'Indique le dossier de la copie de travail.';
      return this.emit();
    }
    if (this.deps.reservedRepo?.(trimmed)) {
      this.notice = 'Cette copie est celle de Jarvis Live : un Jarvis d’essai n’y travaille pas. Choisis une autre copie.';
      return this.emit();
    }
    this.setRepo(await gatherRepoFacts(trimmed, this.run));
    return this.emit();
  }

  private async probe(): Promise<EnvironmentProbe> {
    this.environment = await probeEnvironment({
      run: this.run,
      platform: this.deps.platform,
      diskPath: this.repoPath || this.state().suggestedPath,
      cwd: this.deps.home,
      freeBytes: this.deps.freeBytes,
    });
    return this.environment;
  }

  async checkEnvironment(): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    await this.probe();
    return this.emit();
  }

  async clone(path: string): Promise<DeveloperState> {
    const refused = this.guard();
    if (refused) return refused;
    const target = path.trim() || this.state().suggestedPath;
    return this.runTask(
      'clone',
      `Cloner Jarvis dans ${target}`,
      [
        { id: 'environment', label: 'Git et place sur le disque' },
        { id: 'confirm', label: 'Ta confirmation' },
        { id: 'clone', label: 'Téléchargement du code (git clone)' },
        { id: 'validate', label: 'Vérification de la copie' },
      ],
      async (step) => {
        step('environment', 'running');
        const probe = await this.probe();
        const git = probe.report.checks.find((check) => check.id === 'git');
        if (git?.status !== 'ok') throw new Error(git?.detail ?? 'Git est introuvable.');
        const disk = probe.report.checks.find((check) => check.id === 'disk');
        if (disk?.status === 'fail') throw new Error(disk.detail);
        step('environment', 'done', [git.detail, disk?.detail].filter(Boolean).join(', '));
        const outcome = await this.callTool(
          'dev_clone_repository',
          { targetPath: target },
          step,
          'clone',
        );
        if (outcome.status !== 'ok') throw new Error(outcome.content);
        step('validate', 'running');
        this.setRepo(await gatherRepoFacts(target, this.run));
        step(
          'validate',
          this.repo?.ok ? 'done' : 'failed',
          this.repo?.ok ? `${this.repo.version} sur ${this.repo.branch}` : 'copie incomplète',
        );
        return `Code de Jarvis cloné dans ${target}.`;
      },
    );
  }

  async install(): Promise<DeveloperState> {
    const refused = await this.guardRepo();
    if (refused) return refused;
    return this.runTask(
      'install',
      'Installer les dépendances (npm ci)',
      [
        { id: 'environment', label: 'Node.js et npm' },
        { id: 'confirm', label: 'Ta confirmation' },
        { id: 'install', label: 'Installation (npm ci)' },
        { id: 'validate', label: 'Vérification de node_modules' },
      ],
      async (step) => {
        step('environment', 'running');
        const probe = await this.probe();
        if (!probe.nodePath || !probe.npmCli)
          throw new Error(
            'Node.js et npm sont introuvables : installe Node.js LTS (voir les vérifications).',
          );
        step(
          'environment',
          'done',
          probe.report.checks
            .filter((check) => check.id === 'node' || check.id === 'npm')
            .map((check) => check.detail)
            .join(', '),
        );
        const outcome = await this.callTool('dev_install_dependencies', {}, step, 'install');
        if (outcome.status !== 'ok') throw new Error(outcome.content);
        step('validate', 'running');
        this.setRepo(await gatherRepoFacts(this.repoPath, this.run));
        step(
          'validate',
          this.repoFacts?.hasNodeModules ? 'done' : 'failed',
          this.repoFacts?.hasNodeModules ? 'node_modules présent' : 'node_modules absent',
        );
        return 'Dépendances installées.';
      },
    );
  }

  async analyze(): Promise<DeveloperState> {
    const refused = await this.guardRepo();
    if (refused) return refused;
    return this.runTask(
      'analyze',
      'Analyser mon architecture',
      [...ANALYSIS_STEPS],
      async (step, signal) => {
        const markdown = await analyzeArchitecture({
          call: (name, args) => this.callTool(name, args ?? {}, step),
          step,
          signal,
          now: () => (this.deps.now ? this.deps.now() : new Date()),
        });
        this.report = { markdown, createdAt: Date.now() };
        return 'Rapport prêt.';
      },
    );
  }

  /** Une étape de mission qui commencerait après « annule » est arrêtée aussitôt. */
  private missionTask(...task: Parameters<DeveloperController['runTask']>): Promise<DeveloperState> {
    const done = this.runTask(...task);
    if (this.missions.stopping()) this.controller?.abort();
    return done;
  }

  private async runTask(
    kind: DevTaskKind,
    title: string,
    steps: ReadonlyArray<{ id: string; label: string }>,
    work: (
      step: (id: string, status: DevStepStatus, detail?: string) => void,
      signal: AbortSignal,
      addStep: (id: string, label: string, beforeId?: string) => void,
    ) => Promise<string>,
  ): Promise<DeveloperState> {
    const controller = new AbortController();
    this.controller = controller;
    const task: DevTask = {
      id: randomId(),
      kind,
      title,
      steps: steps.map((s): DevStep => ({ ...s, status: 'pending' })),
      startedAt: Date.now(),
      log: [],
    };
    this.task = task;
    this.emit();
    const taskStarted = Date.now();
    this.appendLog(`Tâche ${title} : démarrage`);
    const step = (id: string, status: DevStepStatus, detail?: string): void => {
      const target = task.steps.find((item) => item.id === id);
      if (!target) return;
      target.status = status;
      if (detail !== undefined) target.detail = detail;
      this.emit();
    };
    const addStep = (id: string, label: string, beforeId?: string): void => {
      if (task.steps.some((item) => item.id === id)) return;
      const index = beforeId ? task.steps.findIndex((item) => item.id === beforeId) : -1;
      const entry: DevStep = { id, label, status: 'pending' };
      if (index >= 0) task.steps.splice(index, 0, entry);
      else task.steps.push(entry);
      this.emit();
    };
    try {
      task.message = await work(step, controller.signal, addStep);
      task.outcome = 'success';
    } catch (error) {
      const cancelled = controller.signal.aborted;
      for (const item of task.steps) {
        if (item.status === 'running') item.status = cancelled ? 'skipped' : 'failed';
        else if (item.status === 'pending') item.status = 'skipped';
      }
      task.outcome = cancelled ? 'cancelled' : 'failed';
      task.message = cancelled ? 'Annulé.' : error instanceof Error ? error.message : String(error);
    } finally {
      const elapsed = Date.now() - taskStarted;
      this.appendLog(`Tâche ${title} : ${task.outcome ?? 'sans issue'} (${elapsed} ms)`);
      task.finishedAt = Date.now();
      this.controller = null;
      if (this.pending.size === 0) this.confirmation = null;
    }
    return this.emit();
  }

  private async callTool(
    name: string,
    args: Record<string, unknown>,
    step: (id: string, status: DevStepStatus, detail?: string) => void,
    workStep?: string,
  ): Promise<ToolCallOutcome> {
    const signal = this.controller?.signal;
    const outcome = await this.manager.execute(
      { id: randomId(), name, arguments: args },
      {
        signal,
        requestConfirmation: async (request) => {
          step('confirm', 'running', 'en attente de ta réponse');
          const approved = await this.askUser(request, signal);
          step('confirm', approved ? 'done' : 'failed', approved ? 'acceptée' : 'refusée');
          if (approved && workStep) step(workStep, 'running');
          return approved;
        },
        onProgress: (line) => this.appendLog(line),
      },
    );
    void this.deps.auditLog.append(buildAuditEntry(outcome));
    if (workStep && outcome.decision !== 'refused') {
      step(
        workStep,
        outcome.status === 'ok' ? 'done' : 'failed',
        outcome.status === 'ok' ? undefined : outcome.content.split('\n')[0],
      );
    }
    return outcome;
  }

  private askUser(
    request: ConfirmationRequest,
    signal?: AbortSignal,
    extra?: AskExtra,
  ): Promise<boolean> {
    const requestId = randomId();
    const safety =
      extra?.safety ?? classifyCommand((request.command ?? '').split('\n')[0] || request.toolName);
    if (safety.level === 'denied') {
      this.notice = `Refusé par le tri de sécurité : ${safety.reasons[0]}`;
      return Promise.resolve(false);
    }
    this.confirmation = {
      requestId,
      toolName: request.toolName,
      title: request.title,
      details: request.details,
      command: request.command,
      forced: request.forced,
      safety,
      ...(extra ? { reason: extra.reason, diff: extra.diff, findings: extra.findings } : {}),
    };
    this.emit();
    return new Promise<boolean>((resolve) => {
      const settle = (approved: boolean): void => {
        signal?.removeEventListener('abort', onAbort);
        this.pending.delete(requestId);
        this.confirmation = null;
        this.emit();
        resolve(approved);
      };
      const onAbort = (): void => settle(false);
      signal?.addEventListener('abort', onAbort, { once: true });
      this.pending.set(requestId, settle);
    });
  }

  private logTimer: ReturnType<typeof setTimeout> | null = null;

  /** Au plus quatre envois par seconde pour les sorties longues (npm, téléchargement). */
  private scheduleEmit(): void {
    if (this.logTimer) return;
    this.logTimer = setTimeout(() => {
      this.logTimer = null;
      this.emit();
    }, 250);
  }

  /** La trace d'une mission : ce qui est vraiment parti au modèle, et ce qu'il a réfléchi. Jamais dans la discussion. */
  private keepThought({ model, think, options, thinking, cut, usage }: ThoughtTrace): void {
    if (cut) this.appendLog(`${model} a réfléchi trop longtemps sans rien répondre : arrêté, la même demande repart sans réflexion.`);
    const mission = this.missions.view().mission;
    // Un banc ou une question après une mission finie ne va pas dans la trace de cette mission.
    if (!mission || (mission.status !== 'running' && mission.status !== 'task')) return;
    const sent = `think=${JSON.stringify(think)} ${JSON.stringify(options)}`;
    const count = usage ? ` · ${usage.outputTokens} jetons écrits, réflexion comprise` : '';
    this.missionStore.thought(
      mission.projectId,
      mission.id,
      `=== ${new Date().toISOString()} · ${model} · ${sent}${count}${cut ? ' · ARRÊTÉE' : ''}\n${redactSecrets(thinking.trim() || '(aucune réflexion)').slice(0, 60_000)}\n\n`,
    );
  }

  private appendLog(line: string): void {
    if (!this.task) return;
    this.task.log = [...this.task.log, redactSecrets(line).slice(0, 400)].slice(-MAX_LOG_LINES);
    this.scheduleEmit();
  }

  async checkHardware(): Promise<DeveloperState> {
    return this.guard() ?? this.models.checkHardware();
  }

  async calibrate(model?: string): Promise<DeveloperState> {
    return this.guard() ?? this.models.calibrate(model);
  }

  async validateConfig(modelId: string, expertsInRam: boolean): Promise<DeveloperState> {
    return this.guard() ?? this.models.validate(modelId, expertsInRam);
  }

  async confirmExperts(applied: boolean): Promise<DeveloperState> {
    return this.guard() ?? this.models.confirmExperts(applied);
  }

  async pull(modelId: string): Promise<DeveloperState> {
    return this.guard() ?? this.models.pull(modelId);
  }

  async refreshOllamaModels(): Promise<DeveloperState> {
    await this.models.refreshOllamaModels();
    return this.emit();
  }

  async pullOllamaModel(model: string): Promise<DeveloperState> {
    return this.guard() ?? this.models.pullOllamaModel(model);
  }

  /** Carte 14 : l'examen d'un modèle vérifie le code qu'il écrit avec le TypeScript de la copie de travail. */
  tscLocation(): ReturnType<CodeModelWorkflow['tscLocation']> {
    return this.models.tscLocation();
  }

  async benchmark(modelId: string): Promise<DeveloperState> {
    return this.guard() ?? this.models.benchmark(modelId);
  }

  async startTask(request: string): Promise<DeveloperState> {
    return this.guard() ?? this.tasks.start(request);
  }

  /** Répond au plan en attente : la tâche en cours attend justement cette réponse. */
  approvePlan(approved: boolean): DeveloperState {
    if (!this.enabled()) return this.guard() ?? this.state();
    return this.tasks.approve(approved);
  }

  async rollbackTask(checkpoint: string): Promise<DeveloperState> {
    return this.guard() ?? this.tasks.rollback(checkpoint);
  }

  async discardTask(missionId?: string): Promise<DeveloperState> {
    return this.guard() ?? this.otherReport(missionId) ?? this.tasks.discard();
  }

  async keepTask(missionId?: string): Promise<DeveloperState> {
    return this.guard() ?? this.otherReport(missionId) ?? this.tasks.keep();
  }

  async listSandboxes(): Promise<DeveloperState> {
    if (!this.enabled()) return this.guard() ?? this.state();
    return this.tasks.listSandboxes();
  }

  async cleanSandboxes(paths: string[]): Promise<DeveloperState> {
    return this.guard() ?? this.tasks.cleanSandboxes(paths);
  }

  /**
   * Annule la mission, qu'elle travaille ou qu'elle attende une réponse, et attend que ce soit vrai avant de
   * le dire : une autre peut partir juste après (tâche 03i).
   */
  async cancelMission(missionId?: string): Promise<DeveloperState> {
    const mission = this.missions.view().mission;
    if (!mission || !['running', 'task', 'waiting-answers'].includes(mission.status)) {
      // Lancée à l'instant : elle n'existe pas encore, et ne doit pas partir après ce « annule ».
      if (!missionId && this.launching()) {
        this.missions.stopLaunch(true);
        for (let i = 0; this.launching() && i < 150; i++) await new Promise((done) => setTimeout(done, 100));
        this.notice = this.launching() ? 'J’arrête la mission : elle ne commencera pas.' : 'Mission annulée.';
        return this.emit();
      }
      this.notice = 'Aucune mission n’est en cours.';
      return this.emit();
    }
    if (missionId && missionId !== mission.id) return this.otherMission();
    // Une question attend : rien ne travaille pour cette mission, un autre travail en cours n'est pas touché.
    if (this.missions.working()) {
      this.missions.askStop();
      for (let i = 0; this.missions.working() && i < 150; i++) {
        // Une étape peut commencer juste après l'annulation (modèle qui finit de charger) : arrêtée aussi.
        if (this.controller && !this.controller.signal.aborted) this.cancel();
        await new Promise((done) => setTimeout(done, 100));
      }
      if (this.missions.working()) {
        this.notice = 'J’arrête la mission : l’étape en cours se termine.';
        return this.emit();
      }
    }
    await this.missions.abandon();
    this.notice =
      this.missions.view().mission?.status === 'finished'
        ? 'Trop tard : la mission venait de se terminer.'
        : 'Mission annulée.';
    return this.emit();
  }

  /** Une vieille carte n'agit jamais sur la mission d'une autre. */
  private otherMission(): DeveloperState {
    this.notice = 'Cette carte n’est plus celle de la mission en cours : regarde l’onglet Développeur.';
    return this.emit();
  }

  /** Vrai jusqu'à ce que la mission ait écrit sa fin. */
  missionWorking(): boolean {
    return this.missions.working() || this.preparing > 0;
  }

  /** Le rapport d'une mission plus ancienne ne touche pas au travail de la dernière. */
  private otherReport(missionId?: string): DeveloperState | null {
    const owner = this.missions.taskMissionId();
    const status = this.missions.view().mission?.status;
    if (this.missions.working() && (status === 'running' || status === 'task')) {
      this.notice = 'Une mission est en cours : attends sa fin, puis réessaie.';
      return this.emit();
    }
    if (!missionId || owner === missionId) return null;
    const shown = this.missions.view().mission;
    this.notice = shown?.id === missionId && !shown.taskId
      ? 'Cette mission n’a pas écrit de code : il n’y a rien à appliquer, garder ou jeter.'
      : owner === null
      ? 'Jarvis a été relancé depuis cette mission : ce bouton ne peut plus agir. Son travail reste dans sa copie isolée (« Ouvrir le dossier »).'
      : 'Ce rapport n’est plus celui de la dernière mission : rien n’a été fait. Son travail reste dans sa copie isolée (« Ouvrir le dossier »).';
    return this.emit();
  }

  plannedCoder(kind: MissionKind): Promise<{ model: string; reason: string } | null> {
    return this.missions.plannedCoder(kind);
  }

  /** « Non merci » : la proposition est oubliée, un « ok » dit plus tard ne la lance pas. */
  declineMissionOffer(): DeveloperState {
    this.missionOffer = null;
    return this.emit();
  }

  cancel(): void {
    this.controller?.abort();
    for (const resolve of this.pending.values()) resolve(false);
    this.pending.clear();
  }

  respondConfirmation(requestId: string, approved: boolean): void {
    const resolve = this.pending.get(requestId);
    if (!resolve) return;
    this.pending.delete(requestId);
    resolve(approved);
  }
}
