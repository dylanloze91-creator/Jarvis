import {
  CodeModelFormatError,
  SCAN_LABELS,
  approvalFromPlan,
  compareRuns,
  withoutFailures,
  createCodeAIProvider,
  editPrompt,
  editSystemPrompt,
  findingKey,
  consigneBoucle,
  demandeBoucle,
  echecsRestants,
  lireLancement,
  programmeHorsCage,
  essaisAffaiblis,
  estConsole,
  essaisDAvantChanges,
  paquetNatif,
  relireAjouts,
  SANS_ESSAI,
  LIMITE_BOUCLE,
  MEME_ECHEC_MAX,
  RIEN_ECRIT,
  RIEN_ECRIT_MAX,
  suiteSetOf,
  TOURS_BOUCLE,
  VERIFICATIONS_MAX,
  type ScanFinding,
  type TestSuiteId,
  fixPrompt,
  fixSystemPrompt,
  maxTestSeriesFor,
  parsePlanReply,
  parseUnifiedDiff,
  tokensPerSecond,
  planPrompt,
  planScopeWarnings,
  planSystemPrompt,
  randomId,
  nomLisible,
  reviewPlan,
  scanDiff,
  formatTaskVerificationSummary,
  modelRunCategory,
  suiteCommandFor,
  extractFileContent,
  isNeutralPlatformerLevel,
  fileWritePrompt,
  fileWriteSystem,
  addUsage,
  type ChatUsage,
  STEP_LIMITS,
  limitFor,
  limitText,
  retryLimit,
  withDeadline,
  type StepLimit,
  type ToolLoopInput,
  normalizeRepoRelative,
  toolView,
  trimDiffFiles,
  type CodeAIProvider,
  type ProjectProfile,
  type TaskPlan,
  type TestRunSummary,
  type ToolManager,
  type ConfirmationRequest,
  type CommandSafetyContext,
  type ReviewedPlan,
  buildEditSymbolContext,
  type CodeSearchMatch,
  type EditSymbolContextResult,
  cachedCodeSearch,
  getStoredSymbolContext,
  invalidateSymbolResolutionCache,
  setStoredSymbolContext,
  symbolPlanCacheKey,
  classifyCommand,
  SAFETY_LABELS,
  applyExperienceToSource,
  applySkill,
  codeSymptomQuery,
  selectInjection,
  languageOfPath,
  enforceConstraints,
  checkConstraints,
  type LearningRecord,
  WRITE_NOW,
} from '@jarvis/core';
import {
  CASES_PLAN_RULE,
  CASES_TOKENS,
  fixCasesRule,
  casesEditRule,
  casesWithoutTest,
  changedSince,
  FIX_METHOD,
  missingTestsNudge,
  quickResultNudge,
  redResults,
  diffCode,
  withoutProbes,
  breakSource,
  keepsAValue,
  emptyTest,
  sameFailure,
  checksForTests,
  onlyTheseTests,
  type Breakage,
  survived,
  testsOfCase,
  emptyTestsNudge,
  weakTest,
  weakTestsAdvice,
  readCases,
  sameFailureRule,
  uncoveredParts,
  fixProofFailure,
  FIX_UNPROVEN_VERDICT,
  UNSURE_VERDICT,
  reviewContradictsVerdict,
  isSourceFile,
  isTestFile,
  judgeFixProof,
  type FixProof,
  provenByBaseline,
  testsNotRun,
  suiteExpectsTestCounts,
} from '@jarvis/core';
import { invalidateProjectInventory } from './projectInventoryCache.js';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import type { CodeTaskRun, CodeTaskState } from '../../../shared/developerIpc.js';
import { BOUCLE_MODEL_TOOLS, PROJECT_MODEL_TOOLS, TASK_MODEL_TOOLS } from '../tools/taskTools.js';
import { headContext } from '../../headContext.js';
import { liensQuiSortent } from './cage.js';
import { SandboxNotRestored } from './sandbox.js';
import { buildTaskReport } from './report.js';
import type { StyleCheck } from './style.js';
import { SANDBOX_NPM_CI_ARGS } from './suites.js';
import {
  TaskRunBase,
  type AddStepFn,
  type StepFn,
  type TaskDeps,
  type TaskHooks,
  type TaskHost,
} from './taskRun.js';

export const TASK_STEPS = [
  { id: 'model', label: 'Modèle de code' },
  { id: 'plan', label: 'Plan (lecture du dépôt, rien n’est modifié)' },
  { id: 'approval', label: 'Ta validation du plan' },
  { id: 'sandbox', label: 'Copie isolée (branche jarvis-dev/*)' },
  { id: 'install', label: 'Dépendances de la copie isolée' },
  { id: 'baseline', label: 'Tests de référence (avant modification)' },
  { id: 'edit', label: 'Modification' },
  { id: 'scan', label: 'Revue du diff avant les tests' },
  { id: 'test', label: 'Tests' },
  { id: 'launch', label: 'Lancement réel du projet' },
  { id: 'report', label: 'Rapport' },
] as const;

function speed(usage: { outputTokens: number; outputMs: number }): number | null {
  return usage.outputMs > 0
    ? Math.round(tokensPerSecond(usage.outputTokens, usage.outputMs) * 10) / 10
    : null;
}

const WRITE_TOOLS = new Set(['dev_create_file', 'dev_edit_file', 'dev_write_file']);
const SANDBOX_MUTATION_TOOLS = new Set([...WRITE_TOOLS, 'dev_delete_file']);

/** Échecs d'une série de tests, sans ordre : deux séries au même ensemble ont la même signature. */
export function failureSignature(failures: readonly string[]): string {
  return [...new Set(failures)].sort().join('\n');
}

/** Un détail de mission : le nom du modèle y a sa place. */
function modelSaid(model: string): string {
  return `Le modèle ${nomLisible(model)}`;
}

/** Relance d'un plan illisible : deux tours pour relire, un pour répondre. */
const PLAN_RETRY_ROUNDS = 3;

export class TaskStopped extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskStopped';
  }
}

export interface TaskRepo {
  root: string;
  worktreeRoot: string;
  folder: string;
  /** Fichiers suivis au dernier commit (la copie isolée part de là). */
  tracked: Set<string>;
  /** Fichiers modifiés et non enregistrés dans la copie de l'utilisateur. */
  dirty: Set<string>;
}

/** Carte 12 — ce que la boucle libre fait sans carte, dans sa copie. Installer, revenir et jeter gardent la leur. */
const LIBRE_DANS_LA_COPIE = new Set(['dev_create_file', 'dev_edit_file', 'dev_write_file', 'dev_delete_file', 'dev_run_tests', 'dev_lancer', 'dev_create_branch']);

const FILE_TOOL_NAMES = new Set([
  'dev_create_file',
  'dev_edit_file',
  'dev_write_file',
  'dev_delete_file',
]);

export class TaskRun extends TaskRunBase {
  private approvalWaiter: ((ok: boolean) => void) | null = null;
  private readonly acknowledged = new Set<string>();
  private pendingWrite: string | null = null;
  private readonly adoptedWrites = new Set<string>();
  private readonly injectionBackup = new Map<string, string>();
  private injectionBlocked = false;
  private ruleRecords: LearningRecord[] | null = null;
  private pendingSkills: string[] = [];

  constructor(
    host: TaskHost,
    deps: TaskDeps,
    state: CodeTaskState,
    manager: ToolManager,
    private readonly repo: TaskRepo,
    protected readonly hooks: TaskHooks = {},
    profile?: ProjectProfile,
  ) {
    super(host, deps, state, manager, profile);
    if (hooks.graphicsEngineGranted) {
      this.extraSafetyContext = { graphicsEngineGranted: true };
    }
  }

  private async safetyCtx(): Promise<CommandSafetyContext> {
    return this.commandContext();
  }

  /** Recherche git des symboles cités avant la modification (évite les chemins devinés). */
  private async resolveEditSymbolContext(
    plan: ReviewedPlan,
    request: string,
    signal: AbortSignal,
  ): Promise<{ plan: ReviewedPlan; block: string; resolutions: EditSymbolContextResult['resolutions'] }> {
    const root = this.sandbox?.path;
    if (!root) return { plan, block: '', resolutions: [] };
    const planKey = symbolPlanCacheKey(request, plan);
    const cached = getStoredSymbolContext(root, planKey);
    if (cached) {
      return {
        plan: cached.plan,
        block: cached.block,
        resolutions: cached.resolutions,
      };
    }
    const search = async (pattern: string): Promise<readonly CodeSearchMatch[]> =>
      cachedCodeSearch(root, pattern, async () => {
        const outcome = await this.call(
          'dev_search_code',
          { pattern, maxResults: 24, ignoreCase: false },
          signal,
        );
        if (outcome.status !== 'ok') return [];
        const data = outcome.data as { matches?: CodeSearchMatch[] } | undefined;
        return data?.matches ?? [];
      });
    const exists = (rel: string) => existsSync(join(root, rel));
    const ctx = await buildEditSymbolContext({ request, plan, exists, search });
    setStoredSymbolContext(root, planKey, {
      block: ctx.block,
      resolutions: ctx.resolutions,
      plan: ctx.plan,
    });
    if (ctx.block) this.host.log(`Symboles localisés : ${ctx.resolutions.length} correction(s) de chemin.`);
    return { plan: ctx.plan, block: ctx.block, resolutions: ctx.resolutions };
  }

  private applySymbolPlan(
    plan: ReviewedPlan,
    symbolCtx: { plan: ReviewedPlan; resolutions: EditSymbolContextResult['resolutions'] },
  ): ReviewedPlan {
    if (!this.hooks.fileByFile && symbolCtx.resolutions.length) return symbolCtx.plan;
    return plan;
  }

  protected override async decide(
    request: ConfirmationRequest,
    signal?: AbortSignal,
  ): Promise<boolean> {
    if (this.hooks.libre && this.sandbox) {
      const asked = this.calls.get(request.callId);
      if (asked && LIBRE_DANS_LA_COPIE.has(asked.name)) {
        // Dans la copie, pas de carte ; un fichier protégé garde la sienne, avec son diff, suppression comprise.
        const rel = normalizeRepoRelative(String(asked.arguments.path ?? ''));
        const guarded = rel ? this.profile.protectedFileReason(rel) : null;
        if (guarded) return super.decide(request, signal);
        this.directNote = 'Boucle libre, dans la copie isolée : sans carte';
        return true;
      }
    }
    if (!this.hooks.directRun) return super.decide(request, signal);
    const call = this.calls.get(request.callId) ?? {
      name: request.toolName,
      arguments: {} as Record<string, unknown>,
    };
    const path = typeof call.arguments.path === 'string' ? call.arguments.path : '';
    const rel = path ? normalizeRepoRelative(path) : null;
    const core = rel ? this.profile.protectedFileReason(rel) : null;
    if (core) {
      return this.host.ask(
        request,
        {
          safety: {
            command: path,
            level: 'always-confirm',
            label: SAFETY_LABELS['always-confirm'],
            reasons: [core],
            runsWithoutAsking: false,
          },
          reason: core,
          ...(await this.showChange(call)),
        },
        signal,
      );
    }
    const cmd = `${request.command ?? ''} ${request.details ?? ''}`.toLowerCase();
    if (/\b(git\s+push|push\s+origin|npm\s+publish|package:win:publish)\b/.test(cmd)) {
      const firstLine = (request.command ?? '').split('\n')[0] ?? '';
      const safety = classifyCommand(firstLine, await this.safetyCtx());
      return this.host.ask(request, { safety, reason: 'publication ou push : toujours confirmé' }, signal);
    }
    if (call.name === 'dev_delete_file') {
      const firstLine = (request.command ?? '').split('\n')[0] ?? '';
      const safety = classifyCommand(firstLine, await this.safetyCtx());
      return this.host.ask(
        request,
        { safety, reason: 'suppression de fichier : confirmation requise', ...(await this.showChange(call)) },
        signal,
      );
    }
    if (request.toolName === 'dev_review_diff') return true;
    // 5.0.78 : un fichier n’est écrit sans carte que si le plan validé le couvre
    // (décision 9), en mode direct comme ailleurs. Hors plan (src/rules.ts, mission
    // d’essai du 12 novembre 2026) ou protégé : carte avec le diff, et « Validé par
    // le plan » n’est inscrit au journal que si le plan couvre vraiment le fichier.
    if (FILE_TOOL_NAMES.has(call.name)) return super.decide(request, signal);
    // Dépendances et tests de la copie isolée : sans carte en mode direct (5.0.6),
    // mais le journal le dit tel quel, pas « validé par le plan ».
    if (call.name === 'dev_install_sandbox' || call.name === 'dev_run_tests') {
      this.directNote = 'Mode direct : sans carte';
      return true;
    }
    const firstLine = (request.command ?? '').split('\n')[0] ?? '';
    const safety = classifyCommand(firstLine, await this.safetyCtx());
    if (safety.level === 'denied') return false;
    if (safety.level === 'always-confirm') {
      const outside =
        !this.sandbox &&
        (FILE_TOOL_NAMES.has(call.name) ||
          /\b(rm\s+-rf|del\s+\/|format\s+|diskpart|reg\s+add)\b/i.test(cmd));
      if (outside) {
        return this.host.ask(
          request,
          { safety, reason: 'action sensible hors copie isolée' },
          signal,
        );
      }
      if (safety.reasons.some((r) => /secret|mot de passe|token|api.?key/i.test(r))) {
        return this.host.ask(request, { safety, reason: 'secrets : toujours confirmé' }, signal);
      }
    }
    if (safety.level === 'auto' || safety.level === 'confirm') return true;
    return this.host.ask(request, { safety, reason: 'confirmation requise en mode direct' }, signal);
  }

  /** Copie de l'utilisateur d'où part la tâche (Jarvis ou le projet). */
  get repoRoot(): string {
    return this.repo.root;
  }

  get tasksRoot(): string {
    return this.repo.worktreeRoot;
  }

  private manualText(): string | undefined {
    return this.state.manualBlock?.trim() || undefined;
  }

  private planRequest(withCases = this.byMethod): string {
    const prompt = planPrompt(this.state.request);
    // La consigne générale dit de ne pas prévoir d'essai : sans lui, une correction ne se prouve pas (tâche 03k).
    const proof = this.hooks.proveFix
      ? 'C’est la correction d’un bug : prévois aussi le fichier de tests (existant, ou nouveau s’il n’y en a pas) où un essai montrera la panne, rouge avec le code actuel et vert après. Dans « tests », mets la suite qui le lance.'
      : null;
    return [prompt, proof, withCases ? CASES_PLAN_RULE : null, this.hooks.planContext].filter(Boolean).join('\n\n');
  }

  /** La méthode n'a de sens que si le projet a des essais, et si le modèle ne rend pas des fichiers entiers d'un gabarit. */
  private get byMethod(): boolean {
    return this.hooks.method === true && !this.hooks.fileByFile && Object.keys(this.profile.testSuites).some(suiteExpectsTestCounts);
  }

  /** Les cas du plan, gardés avec la tâche. Rien de lisible : la mission continue comme avant. */
  private keepCases(raw: unknown): void {
    if (!this.byMethod) return;
    const { cases, invented } = readCases(raw, this.state.request);
    for (const asked of invented) this.host.log(`Cas écarté, ses mots ne viennent pas de la demande : ${asked}`);
    if (!cases.length) {
      this.host.log('La demande n’a pas été découpée en cas par le modèle : la mission continue sans.');
      return;
    }
    this.state.cases = cases.map((item) => ({ ...item, tested: item.check ? false : null }));
  }

  private get testFiles(): string[] {
    const planned = (this.reviewed?.files ?? []).filter((file) => file.action !== 'delete' && !file.problem).map((file) => file.path);
    return [...new Set([...planned, ...this.state.diff.map((file) => file.path)])].filter(isTestFile);
  }

  /** Quels cas ont leur essai, et lesquels sont vides, relus dans la copie isolée. Rend ceux qui posent problème. */
  private checkCases(): NonNullable<CodeTaskState['cases']> {
    const cases = this.state.cases ?? [];
    if (!cases.length || !this.sandbox) return [];
    const sources = this.caseSources().map(({ source }) => source);
    const missing = new Set(casesWithoutTest(cases, sources).map((item) => item.asked));
    for (const item of cases) {
      if (!item.check) continue;
      item.tested = !missing.has(item.asked);
      // Un essai changé depuis son contrôle n'est plus contrôlé.
      const seen = item.tested ? this.controlled.get(item.asked) : undefined;
      delete item.weak;
      delete item.usesCode;
      if (seen) item.weak = seen;
      else if (seen === null) item.usesCode = true;
    }
    return cases.filter((item) => item.tested === false || item.weak);
  }

  /** Par cas : pourquoi son essai est vide, ou `null` s'il se sert du code. Absent : pas contrôlé. */
  private controlled = new Map<string, string | null>();

  /**
   * Casse le code exprès, le temps de relancer les essais de chaque cas (tâche 03o). Un essai resté vert ne se sert pas du
   * code. Dans le doute, rien n'est reproché : le rapport dit « pas contrôlé ».
   */
  private async breakOnPurpose(signal: AbortSignal): Promise<void> {
    this.controlled.clear();
    const cases = (this.state.cases ?? []).filter((item) => item.check);
    if (!cases.length || !this.sandbox || signal.aborted) return;
    // La revue du diff passe avant tout essai.
    if (scanDiff(await this.refreshDiff(signal)).some((finding) => !this.acknowledged.has(findingKey(finding)))) return;
    const suites = (this.state.baseline ?? []).map((run) => run.suite).filter(suiteExpectsTestCounts);
    const files = this.caseSources();
    const changed = this.state.diff.map(({ path }) => path).filter((path) => !isTestFile(path) && !path.endsWith('.md'));
    const code = changed
      .filter((path) => /\.[cm]?[jt]sx?$/.test(path))
      .flatMap((path) => {
        try {
          return [{ path, source: readFileSync(join(this.sandbox!.path, path), 'utf8') }];
        } catch {
          return [];
        }
      });
    const sources = files.map(({ source }) => source);
    for (const item of cases) {
      const own = testsOfCase(item, sources, cases);
      const at = own[0]?.file;
      // Sans essai : dit ailleurs (« sans essai »). Python, .NET : pas lu.
      if (at === undefined) continue;
      const { path, source } = files[at]!;
      const place = /^(packages\/core|apps\/desktop)\/(.+)$/.exec(path);
      const wanted = place ? ['test', place[1] === 'packages/core' ? 'test-core' : 'test-desktop'] : suites;
      const suite = suites.find((one) => wanted.includes(one));
      const tests = own.map(({ test }) => test);
      const bareName = (one: string): string => one.replace(/\.[cm]?[jt]sx?$/, '');
      const comesFromChange = (from: string): boolean | 'verifie' => {
        if (!from.startsWith('.')) return false;
        const target = bareName(posix.join(posix.dirname(path), from));
        const hit = changed.find((one) => [bareName(one), bareName(one).replace(/\/index$/, '')].includes(target));
        if (!hit) return false;
        const text = code.find((file) => file.path === hit)?.source;
        return text === undefined || checksForTests(text) ? 'verifie' : true;
      };
      const run = async (how: Breakage): Promise<boolean | null> => {
        if (!suite || own.some(({ file }) => file !== at) || signal.aborted) return null;
        // L'application lit le cœur construit : le casser ici ne se verrait pas dans ses essais.
        const seen = code.filter((file) => !place || file.path.startsWith(`${place[1]}/`));
        const broken = seen.flatMap((file) => {
          const text = breakSource(file.source, how);
          return text ? [{ path: file.path, text }] : [];
        });
        if (!broken.length) return null;
        // Une chose changée que Jarvis ne sait pas casser : l'essai peut la viser, et rester vert à raison.
        const partial = broken.length !== changed.length || broken.some(({ text }) => keepsAValue(text));
        try {
          for (const file of broken) writeFileSync(join(this.sandbox!.path, file.path), file.text);
          writeFileSync(join(this.sandbox!.path, path), onlyTheseTests(source, tests));
          const outcome = await this.call('dev_run_tests', { suite, file: place ? place[2]! : path }, signal);
          const stayed = outcome.status === 'ok' && !signal.aborted ? survived(outcome.data as TestRunSummary, tests) : null;
          return stayed && partial ? null : stayed;
        } finally {
          await this.putBack([...code, { path, source }]);
        }
      };
      const why = await emptyTest(tests, run, comesFromChange);
      if (signal.aborted) return;
      if (why === undefined) continue;
      this.controlled.set(item.asked, why);
      if (why) this.host.log(`Essai vide pour « ${item.asked.slice(0, 80)} » : ${why}.`);
    }
  }

  /** Remet le vrai code, un fichier après l'autre, même si l'un résiste un moment (antivirus). */
  private async putBack(files: readonly { path: string; source: string }[]): Promise<void> {
    const stuck: string[] = [];
    for (const { path, source } of files) {
      for (let attempt = 1; ; attempt++) {
        try {
          writeFileSync(join(this.sandbox!.path, path), source);
          break;
        } catch {
          if (attempt === 5) {
            stuck.push(path);
            break;
          }
          await new Promise((done) => setTimeout(done, 200 * attempt));
        }
      }
    }
    if (stuck.length) throw new SandboxNotRestored(`Le vrai code n’a pas pu être remis dans ${stuck.join(', ')}.`);
  }

  /** Les essais de la mission, relus dans la copie isolée. */
  private caseSources(): { path: string; source: string }[] {
    // Un essai qui existait déjà à côté du code changé compte aussi, même si le plan ne le cite pas.
    const beside = this.state.diff.map((file) => file.path).filter((path) => !isTestFile(path)).flatMap((path) => ['test', 'spec'].map((kind) => path.replace(/(\.[cm]?[jt]sx?)$/, `.${kind}$1`))).filter(isTestFile);
    return [...new Set([...this.testFiles, ...beside])].flatMap((path) => {
      try {
        return [{ path, source: readFileSync(join(this.sandbox!.path, path), 'utf8') }];
      } catch {
        return [];
      }
    });
  }

  /** Le modèle dit avoir fini : un cas sans essai lui est rappelé une fois, avant de lancer les tests. */
  private caseNudge(before: ToolLoopInput['nudge'], signal: AbortSignal): ToolLoopInput['nudge'] {
    if (!this.state.cases?.length) return before;
    let asked = false;
    return async (answer, calls) => {
      const first = await before?.(answer, calls);
      if (first) return first;
      if (asked || !calls.some((call) => call.status === 'ok' && WRITE_TOOLS.has(call.name))) return null;
      asked = true;
      await this.breakOnPurpose(signal);
      const doubts = this.checkCases();
      // Le code va encore changer : ce résultat ne vaut que pour le rappel.
      this.controlled.clear();
      // Sans fichier d'essai au plan, le lui demander ne ferait que buter sur « hors du plan ».
      if (!this.testFiles.length) return null;
      const sources = this.caseSources().map(({ source }) => source);
      const missing = doubts.filter((item) => item.tested === false);
      const empty = doubts.flatMap((item) => (item.weak ? [{ asked: item.asked, why: item.weak }] : []));
      // La lecture de l'essai peut se tromper : elle ne donne qu'un conseil, une fois, jamais un verdict.
      const weak = this.state.cases!.filter((item) => item.tested && !item.weak).flatMap((item) => {
        const why = weakTest(item, sources, this.state.cases);
        return why ? [{ asked: item.asked, why }] : [];
      });
      return [missing.length ? missingTestsNudge(missing, this.testFiles) : '', empty.length ? emptyTestsNudge(empty, this.testFiles) : '', weak.length ? weakTestsAdvice(weak, this.testFiles) : ''].filter(Boolean).join('\n\n') || null;
    };
  }

  /** Les essais du plan déjà rouges avant toute modification, avec leur sortie. */
  private redBefore(): string {
    if (!this.byMethod) return '';
    const names = this.testFiles.map((path) => path.split('/').at(-1)!);
    const red = (this.state.baseline ?? []).filter((run) => suiteExpectsTestCounts(run.suite) && run.failures.some((failure) => names.some((name) => failure.includes(name))));
    return red.length ? `Déjà rouge avant ta modification, sortie de l’essai :\n${red.map((run) => run.excerpt).join('\n').slice(0, 3_000)}` : '';
  }

  get awaitingApproval(): boolean {
    return this.approvalWaiter !== null;
  }

  /** Plan validé (comparaison de modèles). */
  get reviewedPlan(): ReviewedPlan | null {
    return this.reviewed;
  }

  approve(approved: boolean): boolean {
    const waiter = this.approvalWaiter;
    if (!waiter) return false;
    this.approvalWaiter = null;
    waiter(approved);
    return true;
  }

  private waitApproval(signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      const abort = (): void => {
        this.approvalWaiter = null;
        resolve(false);
      };
      if (signal.aborted) return abort();
      signal.addEventListener('abort', abort, { once: true });
      this.approvalWaiter = (ok) => {
        signal.removeEventListener('abort', abort);
        resolve(ok);
      };
    });
  }

  /** Un tour du modèle de code sous plafond (jetons par réponse, durée) ; `expired` : délai atteint. */
  private async limitedRun(
    code: CodeAIProvider,
    input: Omit<Parameters<CodeAIProvider['runTools']>[0], 'signal' | 'maxTokens'>,
    limit: StepLimit,
    signal: AbortSignal,
  ): Promise<Awaited<ReturnType<CodeAIProvider['runTools']>> & { expired: boolean }> {
    const deadline = withDeadline(signal, limitFor(limit, code).timeoutMs);
    try {
      const result = await code.runTools({
        ...input,
        maxTokens: limit.maxTokens,
        signal: deadline.signal,
      });
      return { ...result, expired: deadline.expired() };
    } finally {
      deadline.dispose();
    }
  }

  /** Une correction dont la demande nomme un fichier d'essai le met au plan, même si le modèle l'oublie (tâche 03k). */
  private withAskedTest(plan: TaskPlan): TaskPlan {
    if (!this.hooks.proveFix || plan.files.length >= 12 || plan.files.some((file) => isTestFile(file.path))) return plan;
    // « Ne touche pas à idees.test.ts », « les essais ne changent pas » : rien n'entre au plan.
    if (this.state.request.split(/[\n;]|[.!?](?=\s|$)/).some((line) => /(?:^|[\s,(])(?:ne|n['’]\S*|sans|jamais|pas|interdit\S*|garde\S*|laisse\S*)(?=[\s,)]|$)/iu.test(line) && /touch|modif|chang|r[ée][ée]cri|tel(?:s|le|les)? quel|intact|\.(?:test|spec)\./iu.test(line) && !/autre/iu.test(line)))
      return plan;
    const near = plan.files.flatMap((file) => siblingTestPaths(file.path));
    for (const [name] of this.state.request.matchAll(/[\w@.-]+(?:[\\/][\w@.-]+)*\.(?:test|spec)\.[cm]?[jt]sx?/g)) {
      const said = normalizeRepoRelative(name);
      if (!said) continue;
      const path = this.repo.tracked.has(said) ? said : near.find((item) => item === said || item.endsWith(`/${said}`));
      if (!path) continue;
      this.host.log(`${path} ajouté au plan : la demande le nomme, et un essai doit montrer la panne.`);
      return { ...plan, files: [...plan.files, { path, action: this.repo.tracked.has(path) ? 'edit' : 'create', reason: 'essai qui montre la panne' }] };
    }
    return plan;
  }

  /** Ce que le modèle a fait à chaque passage de l'écriture : gardé quand il n'écrit rien (tâche 03p). */
  private editTrace: string[] = [];
  /** Une écriture proposée n'a pas été acceptée : le modèle a bien écrit, pas de seconde chance contre un refus. */
  private writeRefused = false;

  /** Rien d'écrit : une seconde chance, une seule, avant de perdre le plan et les tests déjà faits (tâche 03p). */
  private async writeTwice(
    write: (prompt: string) => Promise<Awaited<ReturnType<CodeAIProvider['runTools']>> & { expired: boolean }>,
    prompt: string,
    signal: AbortSignal,
  ): Promise<Awaited<ReturnType<CodeAIProvider['runTools']>> & { expired: boolean }> {
    this.editTrace = [];
    this.writeRefused = false;
    for (let pass = 1; ; pass += 1) {
      this.pendingWrite = null;
      const run = await write(pass === 1 ? prompt : `${prompt}\n\n${this.nothingYet()}`);
      const names = run.calls.map((call) => call.name.replace(/^dev_/, ''));
      const counts = [...new Set(names)].map((name) => `${name} × ${names.filter((one) => one === name).length}`).join(', ');
      const why = run.expired ? `délai atteint (${limitText(STEP_LIMITS.edit)})` : run.stoppedBy === 'max-rounds' && run.calls.at(-1)?.content === WRITE_NOW ? 'arrêté : il refaisait la même demande sans écrire' : run.stoppedBy === 'max-rounds' ? 'nombre de tours atteint' : run.stoppedBy === 'error' ? `erreur : ${run.error ?? 'inconnue'}` : 'il s’est arrêté de lui-même';
      this.writeRefused ||= run.calls.some((call) => call.status === 'denied');
      const end = run.finalText.trim().slice(-400);
      this.editTrace.push(`Passage ${pass} : ${run.calls.length} action(s)${counts ? ` (${counts})` : ''}, ${why}. ${end ? `Fin de sa réponse : « ${end} »` : 'Pas de réponse finale.'}`);
      if (pass === 2 || this.writeRefused || signal.aborted || (run.stoppedBy === 'error' && !run.expired) || (await this.sandbox!.diff(signal)).trim()) return run;
      this.host.log(`Aucun fichier écrit : une seconde chance. ${this.editTrace[0]}`);
      this.hooks.onPhase?.('edit', 'running', 'rien d’écrit au premier passage, une seconde chance');
    }
  }

  private nothingYet(): string {
    const files = this.reviewed!.files.filter((file) => file.action !== 'delete' && !file.problem);
    const list = files.map((file) => `- ${file.path}${file.action === 'create' ? ' (n’existe pas encore)' : ' (pas encore modifié)'}`).join('\n');
    return `Tu as déjà eu un passage et tu n’as écrit aucun fichier :\n${list}\nLis au plus un ou deux fichiers, puis écris avec un outil : dev_create_file pour un fichier neuf, dev_edit_file pour un fichier qui existe. Expliquer sans écrire ne compte pas.`;
  }

  private async makePlan(
    code: CodeAIProvider,
    signal: AbortSignal,
    pause: () => Promise<void>,
  ): Promise<TaskPlan> {
    const tools = this.host.readTools(this.repo.root);
    let first: Awaited<ReturnType<CodeAIProvider['runTools']>> & { expired: boolean };
    try {
      first = await this.limitedRun(
        code,
        {
          tools,
          system: planSystemPrompt(this.profile, this.manualText()),
          prompt: this.planRequest(),
          maxRounds: 10,
          conclude: true,
          beforeRound: pause,
        },
        this.byMethod ? { ...STEP_LIMITS.plan, maxTokens: STEP_LIMITS.plan.maxTokens + CASES_TOKENS } : STEP_LIMITS.plan,
        signal,
      );
    } catch (error) {
      if (!this.hooks.fallbackPlan || signal.aborted) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      this.state.planFallback =
        `plan de secours (gabarit du projet) : le modèle a rendu un appel d’outil inutilisable ou a échoué (${reason.slice(0, 180)})`;
      this.host.log(
        `Plan du modèle inutilisable ; plan local du gabarit utilisé. Raison réelle : ${reason}`,
      );
      return this.hooks.fallbackPlan;
    }
    if (signal.aborted) throw new Error('Annulé.');
    if (first.stoppedBy === 'error' && !first.expired) {
      if (this.hooks.fallbackPlan) {
        const reason = first.error ?? 'erreur du modèle';
        this.state.planFallback =
          `plan de secours (gabarit du projet) : le modèle a rendu un appel d’outil inutilisable ou a échoué (${reason.slice(0, 180)})`;
        this.host.log(
          `Plan du modèle inutilisable ; plan local du gabarit utilisé. Raison réelle : ${reason}`,
        );
        return this.hooks.fallbackPlan;
      }
      throw new Error(`Le modèle de code n’a pas répondu : ${first.error}`);
    }
    let problem = first.expired ? `délai dépassé (${limitText(limitFor(STEP_LIMITS.plan, code))})` : '';
    if (!first.expired) {
      try {
        return parsePlanReply(first.finalText, this.profile);
      } catch (error) {
        if (!(error instanceof CodeModelFormatError)) throw error;
        problem = error.message;
      }
    }
    const read = first.calls
      .filter((c) => c.status === 'ok')
      .map((c) => `${c.name} ${JSON.stringify(c.arguments)}`)
      .slice(0, 12)
      .join('\n');
    const retry = await this.limitedRun(
      code,
      {
        // Il ne garde rien de ses lectures : sans outil, il annonce qu'il va relire et n'écrit aucun plan (03p).
        // `conclude` : le dernier tour se fait sans outil, avec ce qu'il vient de relire sous les yeux.
        tools,
        system: planSystemPrompt(this.profile, this.manualText()),
        // La relance est courte : le plan d'abord, sans les cas.
        prompt: `${this.planRequest(false)}\n\nDéjà consulté :\n${read || '—'}\n\nTa réponse précédente n’était pas un plan valide (${problem}). Relis au plus les fichiers qu’il te faut, puis réponds seulement par le bloc JSON du plan, court.`,
        maxRounds: PLAN_RETRY_ROUNDS,
        conclude: true,
        beforeRound: pause,
      },
      retryLimit(STEP_LIMITS.plan),
      signal,
    );
    if (signal.aborted) throw new Error('Annulé.');
    if (retry.stoppedBy === 'error' && !retry.expired && !this.hooks.fallbackPlan)
      throw new Error(`Le modèle de code n’a pas répondu : ${retry.error}`);
    try {
      if (retry.stoppedBy !== 'error') return parsePlanReply(retry.finalText, this.profile);
      problem = retry.expired ? `délai dépassé` : (retry.error ?? 'erreur du modèle');
    } catch (error) {
      if (!(error instanceof CodeModelFormatError) || !this.hooks.fallbackPlan) throw error;
      problem = error.message;
    }
    if (!this.hooks.fallbackPlan) throw new Error(`Plan impossible : ${problem}`);
    this.state.planFallback = `plan de secours (gabarit du projet) : le modèle n’a pas rendu de plan valide (${problem.slice(0, 160)})`;
    return this.hooks.fallbackPlan;
  }

  /**
   * Projets (5.0.1) : un petit modèle annonce souvent « je vais écrire… » sans
   * appeler d'outil. Relance (3 fois au plus) en nommant le fichier du plan à
   * écrire. Absent pour Jarvis : son déroulé ne change pas.
   */
  private writeNudge(kind: 'edit' | 'fix'): ToolLoopInput['nudge'] {
    if (!this.profile.editHints) return undefined;
    let left = 3;
    const skipped = new Set<string>();
    const planned = (this.reviewed?.files ?? []).filter(
      (f) => f.action !== 'delete' && !f.problem && !f.core,
    );
    if (kind === 'edit') left = Math.max(left, planned.length);
    return (_answer, calls) => {
      if (left <= 0) return null;
      const written = new Set([
        ...calls
          .filter((c) => c.status === 'ok' && WRITE_TOOLS.has(c.name))
          .map((c) => (normalizeRepoRelative(String(c.arguments.path ?? '')) ?? '').toLowerCase()),
        ...this.adoptedWrites,
      ]);
      if (
        kind === 'edit' &&
        this.pendingWrite &&
        !written.has(this.pendingWrite.toLowerCase())
      ) {
        skipped.add(this.pendingWrite.toLowerCase());
      }
      if (kind === 'fix') {
        if (written.size > 0) return null;
        left -= 1;
        return 'Tu n’as encore rien corrigé. Corrige maintenant le fichier en cause : appelle dev_write_file avec son contenu complet corrigé, sans explication.';
      }
      const next = planned.find(
        (f) => !written.has(f.path.toLowerCase()) && !skipped.has(f.path.toLowerCase()),
      );
      if (!next) return null;
      left -= 1;
      this.pendingWrite = next.path;
      return `Écris maintenant le contenu complet de ${next.path}, dans un seul bloc de code.`;
    };
  }

  /** Bloc de code renvoyé sans outil : l’écrire, puis laisser la boucle continuer. */
  private async adoptPlainAnswer(
    tools: Pick<ToolManager, 'execute'>,
    answer: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const path = this.pendingWrite;
    if (!path) return false;
    const content = extractFileContent(answer);
    if (!content) return false;
    const planned = this.reviewed?.files.find((file) => file.path === path);
    const name = planned && !planned.exists ? 'dev_create_file' : 'dev_write_file';
    let outcome = await tools.execute(
      { id: randomId(), name, arguments: { path, content } },
      { requestConfirmation: async () => true, signal },
    );
    if (outcome.status !== 'ok' && /dev_create_file/.test(outcome.content)) {
      outcome = await tools.execute(
        { id: randomId(), name: 'dev_create_file', arguments: { path, content } },
        { requestConfirmation: async () => true, signal },
      );
    }
    if (outcome.status !== 'ok') return false;
    this.adoptedWrites.add(path.toLowerCase());
    this.pendingWrite = null;
    return true;
  }

  /**
   * Projets (5.0.1) : un échec d'outil du modèle porte un conseil (réécrire le
   * fichier entier), et un appel qui échoue à l'identique est signalé, au lieu
   * de tourner en rond jusqu'au plafond de tours.
   */
  /** Invalide le cache symboles après toute mutation de fichier dans la sandbox. */
  private instrumentSandboxWrites(
    tools: Pick<ToolManager, 'schemas' | 'execute'>,
  ): Pick<ToolManager, 'schemas' | 'execute'> {
    return {
      schemas: () => tools.schemas(),
      execute: async (call, context, events) => {
        const outcome = await tools.execute(call, context, events);
        if (
          outcome.status === 'ok' &&
          SANDBOX_MUTATION_TOOLS.has(call.name) &&
          this.sandbox?.path
        ) {
          invalidateSymbolResolutionCache(this.sandbox.path);
        }
        return outcome;
      },
    };
  }

  private coached(
    tools: Pick<ToolManager, 'schemas' | 'execute'>,
  ): Pick<ToolManager, 'schemas' | 'execute'> {
    if (!this.profile.editHints) return tools;
    const failures = new Map<string, number>();
    return {
      schemas: () => tools.schemas(),
      execute: async (call, context, events) => {
        const outcome = await tools.execute(call, context, events);
        if (outcome.status === 'ok') {
          if (WRITE_TOOLS.has(call.name)) {
            invalidateProjectInventory(this.repo.root);
            if (this.sandbox?.path) invalidateProjectInventory(this.sandbox.path);
          }
          return outcome;
        }
        const key = `${call.name}|${JSON.stringify(call.arguments)}`;
        const count = (failures.get(key) ?? 0) + 1;
        failures.set(key, count);
        const path = String(call.arguments.path ?? 'le fichier');
        const hints: string[] = [];
        if (call.name === 'dev_edit_file' || /existe déjà/.test(outcome.content))
          hints.push(
            `Pour changer ${path}, réécris-le en entier : dev_write_file avec path "${path}" et le contenu complet.`,
          );
        if (count >= 2) hints.push('Cet appel a déjà échoué de la même façon : change d’approche.');
        return hints.length
          ? { ...outcome, content: `${outcome.content}\n${hints.join(' ')}` }
          : outcome;
      },
    };
  }

  private async readSandbox(path: string): Promise<string | null> {
    try {
      return await readFile(join(this.sandbox!.path, path), 'utf8');
    } catch {
      return null;
    }
  }

  /** Contenu du fichier au commit de référence de la copie isolée (gabarit neutre). */
  private async readSandboxAtBase(path: string): Promise<string | null> {
    if (!this.sandbox) return null;
    const outcome = await this.deps.run({
      program: 'git',
      args: ['show', `${this.sandbox.baseCommit}:${path}`],
      cwd: this.sandbox.path,
      display: `git show ${this.sandbox.baseCommit}:${path}`,
      timeoutMs: 15_000,
    });
    return outcome.code === 0 ? outcome.stdout : null;
  }

  /**
   * Écriture fichier par fichier (projets nés d'un gabarit, 5.0.1) : un appel
   * du modèle par fichier du plan (hors fichiers protégés), contenu complet,
   * écrit par l'outil de la tâche, donc couvert par le plan et inscrit au journal.
   */
  private async writeFiles(
    code: CodeAIProvider,
    mode: 'edit' | 'fix',
    signal: AbortSignal,
    pause: () => Promise<void>,
    failure?: { failures: string[]; excerpts: string[]; diagnosis: string },
  ): Promise<{ written: string[]; usage: ChatUsage; expired: boolean }> {
    const perCallTokens = 2_500;
    const perCallMs = limitFor({ maxTokens: perCallTokens, timeoutMs: 8 * 60_000 }, code).timeoutMs;
    let expired = false;
    const planned = this.reviewed!.files.filter(
      (f) => f.action !== 'delete' && !f.problem && !f.core,
    );
    let targets = planned;
    if (failure) {
      const named = planned.filter((f) => failure.failures.some((x) => x.includes(f.path)));
      if (named.length) targets = named;
    }
    const isTest = (path: string) => /\.(test|spec)\.|Tests?\.cs$/.test(path);
    targets = [...targets].sort((a, b) => Number(isTest(a.path)) - Number(isTest(b.path)));
    const fixedFiles = failure
      ? [
          ...new Set(
            failure.failures.flatMap((x) =>
              [...x.matchAll(/[\w./-]+\.(?:test|spec)\.[cm]?[jt]sx?/g)].map((m) => m[0]),
            ),
          ),
        ].filter((path) => this.profile.protectedFileReason(path) !== null)
      : [];
    const written: string[] = [];
    let usage: ChatUsage = {
      promptTokens: 0,
      promptMs: 0,
      outputTokens: 0,
      outputMs: 0,
      loadMs: 0,
      totalMs: 0,
    };
    for (const file of targets) {
      if (signal.aborted || expired) break;
      const deadline = withDeadline(signal, perCallMs);
      try {
        if (deadline.signal.aborted) {
          expired = deadline.expired();
          break;
        }
        await pause();
        if (failure && file.path === 'src/game.ts' && this.hooks.fileByFile) {
          const baseline = await this.readSandboxAtBase(file.path);
          if (baseline) {
            await this.call('dev_write_file', { path: file.path, content: baseline }, signal);
            this.host.log(`${file.path} : retour au gabarit neutre avant correction.`);
          }
        }
        const current = await this.readSandbox(file.path);
        const related: Array<{ path: string; content: string }> = [];
        for (const path of [
          ...(this.hooks.fileByFile?.references ?? []),
          ...fixedFiles,
          ...planned.map((f) => f.path),
        ]) {
          if (path === file.path || related.some((r) => r.path === path)) continue;
          const content = await this.readSandbox(path);
          if (content !== null) related.push({ path, content });
        }
        this.host.log(`Écriture de ${file.path}…`);
        let text: string;
        try {
          const reply = await code.complete({
            system: fileWriteSystem(this.reviewed!, this.profile, this.manualText()),
            prompt: fileWritePrompt({
              request: this.state.request,
              path: file.path,
              current,
              context: this.hooks.fileByFile?.guide ?? this.hooks.planContext,
              related,
              ...(failure ?? {}),
              ...(fixedFiles.length ? { fixedFiles } : {}),
            }),
            maxTokens: perCallTokens,
            signal: deadline.signal,
          });
          text = reply.text;
          usage = addUsage(usage, reply.usage);
        } catch (error) {
          if (signal.aborted) throw error;
          if (deadline.expired()) {
            expired = true;
            break;
          }
          throw new TaskStopped(
            `Le modèle de code a échoué : ${error instanceof Error ? error.message : String(error)}`,
          );
        }
        let content = extractFileContent(text);
        const levelPath = file.path.replace(/\\/g, '/').endsWith('src/level.ts');
        const levelProblem = (body: string | null): string | null => {
          if (!levelPath) return null;
          if (!body || !/export const PLAY_LEVEL/.test(body)) return 'PLAY_LEVEL manquant';
          if (isNeutralPlatformerLevel(body)) return 'niveau encore identique au tutoriel';
          return null;
        };
        if (levelProblem(content) && !deadline.signal.aborted) {
          this.host.log(`${file.path} : ${levelProblem(content)}. Nouvel essai.`);
          try {
            const again = await code.complete({
              system: fileWriteSystem(this.reviewed!, this.profile, this.manualText()),
              prompt: `${fileWritePrompt({
                request: this.state.request,
                path: file.path,
                current,
                context: this.hooks.fileByFile?.guide ?? this.hooks.planContext,
                related,
                ...(failure ?? {}),
                ...(fixedFiles.length ? { fixedFiles } : {}),
              })}\n\nLe fichier précédent est refusé (${levelProblem(content)}). Écris un PLAY_LEVEL nouveau, avec d’autres nombres.`,
              maxTokens: perCallTokens,
              signal: deadline.signal,
            });
            text = again.text;
            usage = addUsage(usage, again.usage);
            content = extractFileContent(text);
          } catch (error) {
            if (signal.aborted) throw error;
            if (deadline.expired()) {
              expired = true;
              break;
            }
            throw new TaskStopped(
              `Le modèle de code a échoué : ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
        if (!content) {
          this.host.log(`${file.path} : la réponse ne contient pas de code.`);
          continue;
        }
        const rejected = levelProblem(content);
        if (rejected) {
          this.host.log(`${file.path} : ${rejected}. Fichier non écrit.`);
          continue;
        }
        if (
          file.path === 'src/game.ts' &&
          this.hooks.fileByFile &&
          (!/export function createGame/.test(content) ||
            !/export function update/.test(content) ||
            !/export function render/.test(content))
        ) {
          this.host.log(`${file.path} : réponse rejetée (exports createGame/update/render requis).`);
          const baseline = await this.readSandboxAtBase(file.path);
          if (baseline) {
            const outcome = await this.call('dev_write_file', { path: file.path, content: baseline }, signal);
            if (outcome.status === 'ok') written.push(file.path);
          }
          continue;
        }
        const outcome = await this.call(
          current === null ? 'dev_create_file' : 'dev_write_file',
          { path: file.path, content },
          signal,
        );
        if (outcome.status === 'ok') written.push(file.path);
      } finally {
        if (deadline.expired()) expired = true;
        deadline.dispose();
      }
    }
    if (expired)
      this.host.log(
        `${mode === 'edit' ? 'Modification' : 'Correction'} : délai atteint (8 min pour cet appel).`,
      );
    return { written, usage, expired };
  }

  /**
   * Remplace, dans les sources de ce projet seulement, la ligne d’une expérience
   * validée. Un magasin vide, ou une fiche non validée, ne change aucun fichier.
   */
  private async applyRecalledExperience(notes: readonly string[]): Promise<string[]> {
    const recall = this.hooks.recallExperiences;
    const root = this.sandbox?.path;
    const memory = this.hooks.injectionMemory === true;
    const skills = this.hooks.injectionSkills === true;
    if (!recall || !root || this.injectionBlocked || (!memory && !skills)) return [];
    const paths = this.experienceSourcePaths(notes, root);
    const snippets: string[] = [];
    const testsBySource = new Map<string, string>();
    for (const rel of paths) {
      const abs = join(root, rel);
      if (!existsSync(abs)) continue;
      let source = '';
      try {
        source = await readFile(abs, 'utf8');
      } catch {
        continue;
      }
      let tests = '';
      for (const testRel of siblingTestPaths(rel)) {
        const testAbs = join(root, testRel);
        if (!existsSync(testAbs)) continue;
        try {
          tests = await readFile(testAbs, 'utf8');
          break;
        } catch {
          /* un test illisible n’empêche pas les autres fichiers */
        }
      }
      testsBySource.set(rel, tests);
      snippets.push(codeSymptomQuery(source, tests));
    }
    const query = [this.state.request, ...notes, ...snippets].join('\n').slice(0, 4_000);
    let records: LearningRecord[] = [];
    try {
      records = await recall(query);
    } catch {
      return [];
    }
    const written: string[] = [];
    for (const rel of paths) {
      const abs = join(root, rel);
      if (!existsSync(abs)) continue;
      let source = '';
      try {
        source = await readFile(abs, 'utf8');
      } catch {
        continue;
      }
      const tests = testsBySource.get(rel) ?? '';
      const language = languageOfPath(rel);
      const decision = selectInjection(records, {
        query: this.state.request,
        source,
        tests,
        language,
        version: process.version,
        memory,
        skills,
      });
      if (!decision.experience && !decision.skill) continue;
      let next = source;
      let skillId: string | null = null;
      let skillName = '';
      if (decision.skill) {
        const skilled = applySkill(source, tests, [decision.skill], {
          language,
          version: process.version,
          query: this.state.request,
          validatedOnly: true,
        });
        if (skilled.used) {
          next = skilled.source;
          skillId = skilled.recordId ?? null;
          skillName = skilled.selectedName ?? decision.skill.skill?.name ?? '';
        }
      }
      if (next === source && decision.experience) {
        const card = applyExperienceToSource(source, [decision.experience], {
          language,
          version: process.version,
          role: 'source',
        });
        if (card.applied) next = card.source;
      }
      if (next === source) continue;
      if (!this.injectionBackup.has(rel)) this.injectionBackup.set(rel, source);
      await writeFile(abs, next, 'utf8');
      written.push(rel);
      if (skillId) this.pendingSkills.push(skillId);
      this.host.log(
        skillId
          ? `Compétence « ${skillName} » essayée dans ${rel}. Elle n’est retenue que si les tests de ce projet passent.`
          : `Indice essayé dans ${rel}. Il est retiré si les tests de ce projet échouent.`,
      );
    }
    return written;
  }

  /** Tests rouges : on retire l’indice et on n’en fait pas une compétence validée. */
  private async rejectInjectionIfRed(ok: boolean): Promise<boolean> {
    if (!this.injectionBackup.size) {
      if (ok) this.commitPendingSkills();
      return false;
    }
    if (ok) {
      this.injectionBackup.clear();
      this.commitPendingSkills();
      return false;
    }
    const root = this.sandbox?.path;
    if (root) {
      for (const [rel, content] of this.injectionBackup) {
        await writeFile(join(root, rel), content, 'utf8');
      }
    }
    this.injectionBackup.clear();
    for (const id of this.pendingSkills) this.hooks.onSkillFailed?.(id);
    this.pendingSkills = [];
    this.injectionBlocked = true;
    const cause = 'l’indice appliqué a échoué aux tests de ce projet';
    this.host.log('Indice retiré : les tests de ce projet ont échoué. Ce n’est pas une compétence validée.');
    this.hooks.onInjectionRejected?.(cause);
    return true;
  }

  private commitPendingSkills(): void {
    for (const id of this.pendingSkills) this.hooks.onMethodApplied?.(id);
    this.pendingSkills = [];
  }

  private async loadRules(): Promise<LearningRecord[]> {
    if (this.ruleRecords) return this.ruleRecords;
    const recall = this.hooks.recallRules;
    if (!recall) {
      this.ruleRecords = [];
      return this.ruleRecords;
    }
    try {
      this.ruleRecords = await recall(this.state.request);
    } catch {
      this.ruleRecords = [];
    }
    return this.ruleRecords;
  }

  private constraintPaths(): string[] {
    if (!this.sandbox?.path) return [];
    return this.state.diff
      .map((file) => file.path)
      .filter((rel) => /\.(?:[cm]?js|jsx|ts|tsx)$/.test(rel) && !/\.(?:test|spec)\.[cm]?[jt]sx?$/.test(rel));
  }

  /** Édite seulement un fichier dont une contrainte de code est encore rouge. */
  private async applyRetrievedConstraints(): Promise<void> {
    const root = this.sandbox?.path;
    const records = await this.loadRules();
    if (!root || !records.length) return;
    for (const rel of this.constraintPaths()) {
      const abs = join(root, rel);
      if (!existsSync(abs)) continue;
      let source = '';
      try {
        source = await readFile(abs, 'utf8');
      } catch {
        continue;
      }
      const checked = enforceConstraints(source, records, { limit: this.state.maxAttempts, path: rel });
      const retrieved = checked.trace.some((line) => line.stage === 'retrieve' && line.ok);
      if (!retrieved) continue;
      for (const line of checked.trace) this.host.log(`${line.stage} : ${line.detail}`);
      if (!checked.changed || checked.source === source) continue;
      await writeFile(abs, checked.source, 'utf8');
      this.host.log(
        checked.ok
          ? `Contrainte tenue dans ${rel}.`
          : `Contrainte encore rouge dans ${rel}. La mission ne sera pas marquée réussie.`,
      );
    }
  }

  private async unmetConstraints(): Promise<string[]> {
    const root = this.sandbox?.path;
    const records = await this.loadRules();
    if (!root || !records.length) return [];
    const unmet: string[] = [];
    for (const rel of this.constraintPaths()) {
      const abs = join(root, rel);
      if (!existsSync(abs)) continue;
      let source = '';
      try {
        source = await readFile(abs, 'utf8');
      } catch {
        continue;
      }
      for (const failure of checkConstraints(source, records, { path: rel })) {
        if (failure.verify === 'name-prefix' || failure.verify === 'return-wrapper') unmet.push(`${rel} : ${failure.message}`);
      }
    }
    return unmet;
  }

  private experienceSourcePaths(notes: readonly string[], root: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    const rootNorm = root.replace(/\\/g, '/').replace(/\/$/, '');
    const add = (raw: string) => {
      let rel = raw.replace(/\\/g, '/').trim();
      const at = rel.toLowerCase().indexOf(`${rootNorm.toLowerCase()}/`);
      if (at >= 0) rel = rel.slice(at + rootNorm.length + 1);
      rel = rel.replace(/^\.\//, '');
      if (!rel || rel.startsWith('/') || /^[A-Za-z]:\//.test(rel) || rel.split('/').includes('..')) return;
      if (/\.test\.|\.spec\.|__tests__\//.test(rel)) {
        rel = rel.replace(/\.test\./, '.').replace(/\.spec\./, '.');
      }
      if (/\.test\.|\.spec\.|__tests__\//.test(rel)) return;
      if (!/\.(ts|tsx|js|mjs|cjs|py)$/.test(rel)) return;
      if (seen.has(rel)) return;
      seen.add(rel);
      out.push(rel);
    };
    for (const file of this.reviewed?.files ?? []) add(file.path);
    for (const file of this.state.diff) add(file.path);
    const pathRe = /([A-Za-z0-9_./\\-]+\.(?:test|spec)\.[cm]?[jt]sx?)/g;
    for (const note of notes) {
      for (const match of note.matchAll(pathRe)) {
        if (match[1]) add(match[1]);
      }
    }
    return out.slice(0, 12);
  }

  private async refreshDiff(signal: AbortSignal): Promise<string> {
    const diff = await this.sandbox!.diff(signal);
    this.state.diff = trimDiffFiles(parseUnifiedDiff(diff));
    return diff;
  }

  private async checkpoint(label: string, signal: AbortSignal): Promise<void> {
    const checkpoint = await this.sandbox!.checkpoint(label, signal);
    if (checkpoint) this.state.checkpoints.push(checkpoint);
    await this.refreshDiff(signal);
  }

  /** Revue du diff avant chaque série de tests : un code sensible nouveau demande ton accord. */
  private async scanGate(step: StepFn, signal: AbortSignal): Promise<void> {
    if (this.hooks.directRun && !this.hooks.libre) {
      const diff = await this.refreshDiff(signal);
      const fresh = scanDiff(diff).filter((f) => !this.acknowledged.has(findingKey(f)));
      for (const finding of fresh) {
        this.acknowledged.add(findingKey(finding));
        this.state.findings.push(finding);
      }
      step(
        'scan',
        'done',
        fresh.length ? `${fresh.length} point(s) sensible(s) enregistré(s)` : 'contrôle automatique',
      );
      return;
    }
    const diff = await this.refreshDiff(signal);
    const fresh = scanDiff(diff).filter((f) => !this.acknowledged.has(findingKey(f)));
    if (fresh.length === 0) {
      step('scan', 'done', this.state.findings.length ? 'rien de nouveau' : 'rien de sensible');
      return;
    }
    if (!(await this.askFindings(fresh, step, signal))) {
      step('scan', 'failed', 'tests refusés');
      throw new TaskStopped('Tests non lancés : tu as refusé le code sensible du diff.');
    }
  }

  /** La carte d'un code sensible, avant de le lancer. Vrai : accepté, et plus redemandé. */
  private async askFindings(fresh: ScanFinding[], step: StepFn, signal: AbortSignal): Promise<boolean> {
    step('scan', 'running', `${fresh.length} point(s) sensible(s) : ta confirmation`);
    this.state.asked += 1;
    const labels = [...new Set(fresh.map((f) => SCAN_LABELS[f.category]))];
    const request = {
      callId: randomId(),
      toolName: 'dev_review_diff',
      title: 'Revue du diff',
      details: `Le diff contient : ${labels.join(', ')}. Lancer les tests exécutera ce code avec tes droits Windows.`,
      command: fresh.map((f) => `${f.file}:${f.line}  ${f.text}`).join('\n'),
      forced: true,
    };
    const approved = await this.host.ask(
      request,
      {
        safety: {
          command: 'tests après revue du diff',
          level: 'always-confirm',
          label: 'Toujours à confirmer',
          reasons: labels,
          runsWithoutAsking: false,
        },
        reason: 'revue du diff avant les tests (décision 9)',
        findings: fresh,
      },
      signal,
    );
    this.host.audit({
      callId: request.callId,
      name: 'dev_review_diff',
      status: approved ? 'ok' : 'denied',
      content: `${approved ? 'Tests autorisés' : 'Tests refusés'} malgré : ${labels.join(', ')}.`,
      arguments: { points: fresh.length },
      decision: approved ? 'approved' : 'refused',
      durationMs: 0,
      outcome: approved ? 'success' : 'cancelled',
    });
    if (!approved) return false;
    for (const finding of fresh) this.acknowledged.add(findingKey(finding));
    this.state.findings.push(...fresh);
    step('scan', 'done', 'autorisé par toi');
    return true;
  }

  private async testSeries(
    stepId: string,
    step: StepFn,
    signal: AbortSignal,
    pause: () => Promise<void>,
  ): Promise<TestRunSummary[]> {
    this.series += 1;
    this.state.testSeriesUsed = this.series;
    const results: TestRunSummary[] = [];
    this.hooks.onPhase?.(
      'test',
      'running',
      this.reviewed!.tests.map((s) => suiteCommandFor(this.profile, s)).join(' · '),
    );
    for (const suite of this.reviewed!.tests) {
      await pause();
      step(stepId, 'running', `${suiteCommandFor(this.profile, suite)}…`);
      const outcome = await this.call('dev_run_tests', { suite }, signal);
      if (outcome.status !== 'ok') {
        this.hooks.onPhase?.('test', 'failed', outcome.content.split('\n')[0]);
        throw new TaskStopped(outcome.content);
      }
      results.push(outcome.data as TestRunSummary);
    }
    const failing = results.reduce((n, r) => n + r.failures.length, 0);
    const summary = formatTaskVerificationSummary(
      results.map((r) => ({ suite: r.suite, summary: r.summary })),
      { profile: this.profile },
    );
    this.hooks.onPhase?.(
      'test',
      'done',
      `${summary}${failing ? ` (${failing} échec(s) au total)` : ''}`,
    );
    return results;
  }

  /** Les lignes « VOIR » ont servi pendant la correction : elles ne restent jamais dans le code rendu. */
  private async removeProbes(signal: AbortSignal): Promise<void> {
    if (!this.byMethod) return;
    await this.refreshDiff(signal);
    for (const { path } of this.state.diff) {
      const content = await this.readSandbox(path);
      const clean = content === null ? null : withoutProbes(content);
      if (clean !== null && clean !== content) await this.call('dev_write_file', { path, content: clean }, signal);
    }
  }

  /** Le code essayé seul qui n'a changé aucun résultat ; `null` : pas essayé, ou autre chose est sorti. */
  private quickSame: string | null = null;

  /**
   * La correction est essayée tout de suite, sur le seul fichier rouge, et le codeur reçoit ses vraies valeurs dans la même
   * discussion (tâche 03s). Avant, il fallait une série complète pour apprendre que rien n'avait changé.
   */
  private quickCheck(red: CodeTaskRun, before: ToolLoopInput['nudge'], signal: AbortSignal): ToolLoopInput['nudge'] {
    if (!this.byMethod) return before;
    // Plusieurs fichiers, ou un seul échec d'ailleurs (types, revue, preuve) : la série complète décide.
    const files = new Set(red.newFailures.map((failure) => /^[\w-]+: test (\S+\.test\.[cm]?[jt]sx?) > /.exec(failure)?.[1] ?? null));
    const [file] = files;
    const known = file ? red.results.find((result) => result.failures.some((failure) => failure.startsWith(`test ${file} > `))) : undefined;
    if (files.size !== 1 || !file || !known || !this.state.diff.some(({ path }) => path === file || path.endsWith(`/${file}`))) return before;
    const { suite } = known;
    const start = redResults(known.failures.filter((failure) => failure.includes(file)), known.excerpt);
    let last = start;
    let left = 5;
    let tried: string | null = null;
    return async (answer, calls) => {
      const first = await before?.(answer, calls);
      if (first) return first;
      if (left <= 0 || signal.aborted || !calls.some((call) => call.status === 'ok' && WRITE_TOOLS.has(call.name))) return null;
      const code = await this.sandbox!.diff(signal);
      // Rien d'écrit depuis le dernier passage : le résultat serait le même.
      if (code === tried) return null;
      tried = code;
      // La revue du diff passe avant tout essai : un point sensible, et c'est la série complète, après la carte.
      if (scanDiff(await this.refreshDiff(signal)).some((finding) => !this.acknowledged.has(findingKey(finding)))) return null;
      left -= 1;
      const outcome = await this.call('dev_run_tests', { suite, file }, signal);
      if (outcome.status !== 'ok') return null;
      const alone = outcome.data as TestRunSummary;
      const failures = alone.failures.filter((failure) => failure.includes(file));
      this.quickSame = null;
      if (!failures.length) return null;
      const results = redResults(failures, alone.excerpt);
      // La sortie ne montre que les quatre premiers essais rouges : au-delà, on ne peut pas dire que rien n'a changé.
      const readable = failures.length <= 4;
      const same = readable && results === last;
      last = results;
      if (readable && results === start) this.quickSame = diffCode(code);
      this.host.log(`Essai relancé seul après la correction : ${failures.length} échec(s)${same ? ', aucun résultat n’a changé' : ''}.`);
      return quickResultNudge(file, failures, alone.excerpt, same, alone.seen);
    };
  }

  /**
   * Un essai arrêté par son délai, vert au départ, dans un fichier que la tâche ne touche pas : le PC était
   * peut-être chargé (tâche 03l). Tant qu'un autre échec est là, il attend : le codeur l'étudierait au lieu de réparer
   * son code (tâche 03t). Ensuite il est rejoué seul, puis avec l'ancien code : rouge aussi sans la mission, elle n'y
   * est pour rien. Rend ce qui est mis à part, comme on le dit.
   */
  private async replayLate(results: TestRunSummary[], stepId: string, step: StepFn, signal: AbortSignal): Promise<string[]> {
    // Trop lent au départ aussi : il est rejoué comme les autres, son délai ne dit pas d'où il vient.
    const before = new Set((this.state.baseline ?? []).flatMap((run) => run.failures.filter((f) => !run.timeouts?.includes(f)).map((f) => `${run.suite}: ${f}`)));
    const late = results.flatMap((result) => {
      const files = new Map<string, string[]>();
      for (const failure of result.timeouts ?? []) {
        const file = /^test (\S+\.test\.[cm]?[jt]sx?)(?= > )/.exec(failure)?.[1];
        if (!file || before.has(`${result.suite}: ${failure}`)) continue;
        if (this.state.diff.some(({ path }) => path === file || path.endsWith(`/${file}`))) continue;
        files.set(file, [...(files.get(file) ?? []), failure]);
      }
      return [...files].map(([file, failures]) => ({ result, file, failures }));
    });
    if (!late.length) return [];
    const drop = ({ result, failures }: (typeof late)[number], as?: 'setAside' | 'waiting'): void => {
      if (as) result[as] = [...(result[as] ?? []), ...failures];
      result.failures = result.failures.filter((failure) => !failures.includes(failure));
      result.timeouts = result.timeouts?.filter((failure) => !failures.includes(failure));
      result.excerpt = withoutFailures(result.excerpt, failures);
    };
    const lateOnes = new Set(late.flatMap(({ result, failures }) => failures.map((failure) => `${result.suite}: ${failure}`)));
    if (results.some((result) => result.timedOut || result.failures.some((failure) => !before.has(`${result.suite}: ${failure}`) && !lateOnes.has(`${result.suite}: ${failure}`)))) {
      late.forEach((one) => drop(one, 'waiting'));
      this.host.log(`Trop lent, dans un fichier que la tâche ne touche pas, regardé quand le reste sera vert : ${late.map(({ file }) => file).join(', ')}.`);
      return late.map(({ file }) => `${file} : délai dépassé, pas rejoué, les autres échecs passaient avant ; rien ne dit encore s’il vient de la mission`);
    }
    // Autant de fichiers en retard : ce n'est plus un hasard, et les rejouer un par un serait trop long.
    if (late.length > 8) return [];
    const replay = async (suite: string, file: string): Promise<TestRunSummary | null> => {
      const outcome = await this.call('dev_run_tests', { suite, file }, signal);
      if (signal.aborted) throw new Error('Annulé.');
      return outcome.status === 'ok' ? (outcome.data as TestRunSummary) : null;
    };
    /** Ce qui y rate et ne ratait pas à la référence : un essai déjà rouge au départ n'est ni un tort, ni une réparation. */
    const fresh = (run: TestRunSummary, suite: string): string[] => run.failures.filter((failure) => !before.has(`${suite}: ${failure}`));
    const green = (run: TestRunSummary | null, suite: string): boolean => run !== null && !run.timedOut && (run.failures.length ? !fresh(run, suite).length : run.exitCode === 0);
    /** Encore rouge, et tout ce qui ne ratait pas à la référence ne rate que par le délai. */
    const onlyLate = (run: TestRunSummary | null, suite: string): boolean => run !== null && !run.timedOut && fresh(run, suite).length > 0 && fresh(run, suite).every((failure) => run.timeouts?.includes(failure));
    const stillLate: ((typeof late)[number] & { needed: string[] })[] = [];
    for (const one of late) {
      const { result, file } = one;
      step(stepId, 'running', `${file} a dépassé son délai : rejoué seul`);
      const alone = await replay(result.suite, file);
      if (green(alone, result.suite)) {
        drop(one);
        result.summary += `, ${file} rejoué seul après un délai dépassé : vert`;
        this.host.log(`${file} a dépassé son délai, sans rapport avec la tâche : rejoué seul, il est vert.`);
      } else if (onlyLate(alone, result.suite)) stillLate.push({ ...one, failures: [...new Set([...one.failures, ...fresh(alone!, result.suite)])], needed: fresh(alone!, result.suite) });
      else this.host.log(`${file} a dépassé son délai, et rate encore rejoué seul : c’est un vrai échec.`);
    }
    const aside: string[] = [];
    if (stillLate.length && this.sandbox) {
      step(stepId, 'running', `${stillLate.map(({ file }) => file).join(', ')} : rejoué avec l’ancien code`);
      // Les tests de l'application lisent le cœur construit : sans lui refait avec l'ancien code, ils ne disent rien.
      const coreChanged = this.state.diff.some(({ path }) => /^packages\//.test(path));
      const readsCore = ({ result }: (typeof stillLate)[number]): boolean => coreChanged && (result.suite === 'test' || result.suite === 'test-desktop');
      const rebuild = this.reviewed!.tests.includes('typecheck') && stillLate.some(readsCore);
      const old = new Map<(typeof stillLate)[number], TestRunSummary | null>();
      try {
        await this.sandbox.withOldCode(
          () => false,
          async () => {
            const built = rebuild ? await this.call('dev_run_tests', { suite: 'typecheck' }, signal) : null;
            const rebuilt = built?.status === 'ok' && (built.data as TestRunSummary).exitCode === 0;
            for (const one of stillLate.filter((item) => rebuilt || !readsCore(item))) old.set(one, await replay(one.result.suite, one.file));
          },
          signal,
        );
      } catch (error) {
        if (signal.aborted || error instanceof SandboxNotRestored) throw error;
        this.host.log(`Ancien code impossible à essayer : ${error instanceof Error ? error.message : String(error)}`);
      }
      if (rebuild) await this.call('dev_run_tests', { suite: 'typecheck' }, signal);
      if (signal.aborted) throw new Error('Annulé.');
      for (const one of stillLate) {
        const { result, file } = one;
        const without = old.get(one)?.timeouts ?? [];
        // Essai par essai : un autre, lent dans le même fichier, n'excuse pas celui que la mission a bloqué.
        if (one.needed.every((failure) => without.includes(failure))) {
          drop(one, 'setAside');
          result.summary += `, ${file} trop lent aussi avec l’ancien code`;
          aside.push(`${file} : toujours rouge, il dépasse son délai avec ou sans le code de la mission`);
          this.host.log(`${file} dépasse son délai aussi avec l’ancien code : la tâche n’y est pour rien, il reste rouge.`);
        } else this.host.log(`${file} a dépassé son délai, et encore une fois rejoué seul${green(old.get(one) ?? null, result.suite) ? ', mais pas avec l’ancien code' : ''} : c’est un vrai échec.`);
      }
    }
    for (const result of new Set(late.map((one) => one.result))) if (!result.failures.length && !result.timedOut && !result.setAside?.length) result.exitCode = 0;
    return aside;
  }

  /**
   * Tâche 03t — un essai déjà rouge à la mesure de départ, dans un fichier que la mission n'a pas touché : elle n'y
   * est pour rien. Il est mis à part comme un essai trop lent (`setAside`), et nommé au rapport. Sans ça, le rapport
   * disait « Réussie : aucun nouvel échec » pendant que la mission était enregistrée en échec pour cet essai.
   * Il faut le **même échec** avant et après (`sameFailure`) ; au moindre doute, il reste rouge (choix du 30 décembre).
   * Le code de sortie reste le vrai. Un essai de la mission, ou dans un fichier qu'elle a changé, reste rouge.
   */
  private alreadyRed(results: TestRunSummary[]): { aside: string[]; unsure: string[] } {
    const aside: string[] = [];
    const doubts: string[] = [];
    for (const result of results) {
      if (result.timedOut) continue;
      const start = (this.state.baseline ?? []).find((run) => run.suite === result.suite);
      const before = new Set(start?.failures);
      const same = result.failures.filter((failure) => {
        if (!before.has(failure) || sameFailure(start, result, failure) !== true) return false;
        const file = /^test (\S+\.(?:test|spec)\.[cm]?[jt]sx?)(?= > )/.exec(failure)?.[1];
        return file !== undefined && !this.state.diff.some(({ path }) => path === file || path.endsWith(`/${file}`));
      });
      // Déjà rouge, sans preuve que ce soit le même échec : la mission n'est pas « Réussie », et on dit pourquoi.
      const unsure = result.failures.filter((failure) => before.has(failure) && !same.includes(failure));
      if (unsure.length && unsure.length + same.length === result.failures.length) {
        const why = (failure: string): string => (sameFailure(start, result, failure) === false ? 'mais son échec a changé' : 'rien ne prouve que la mission n’y est pour rien');
        doubts.push(...unsure.slice(0, 5).map((failure) => `${failure.replace(/^test /, '')} : déjà rouge avant la mission, ${why(failure)}`));
        if (unsure.length > 5) doubts.push(`et ${unsure.length - 5} autre(s)`);
      }
      // Avec un échec de la mission dans la même suite, rien n'est mis à part : la suite est rouge de toute façon.
      if (!same.length || same.length !== result.failures.length) continue;
      result.setAside = [...(result.setAside ?? []), ...same];
      result.failures = [];
      result.excerpt = withoutFailures(result.excerpt, same);
      result.summary += `, ${same.length} essai(s) déjà rouge(s) avant la mission`;
      aside.push(...same.map((failure) => `${failure.replace(/^test /, '')} : déjà rouge avant la mission, qui n’y a pas touché`));
      this.host.log(`${same.length} essai(s) déjà rouge(s) à la mesure de départ : la tâche n’y est pour rien, ils restent rouges.`);
    }
    return { aside, unsure: doubts };
  }

  private async testRun(
    label: string,
    stepId: string,
    step: StepFn,
    signal: AbortSignal,
    pause: () => Promise<void>,
  ): Promise<CodeTaskRun> {
    const results = await this.testSeries(stepId, step, signal, pause);
    const aside = await this.replayLate(results, stepId, step, signal);
    const comparison = compareRuns(this.state.baseline ?? [], results);
    // Après la comparaison : un essai mis à part ne doit pas passer pour « corrigé ».
    const red = this.alreadyRed(results);
    aside.push(...red.aside);
    const unmet = await this.unmetConstraints();
    const run: CodeTaskRun = {
      label,
      at: Date.now(),
      results,
      newFailures: [...comparison.newFailures, ...unmet],
      ...(aside.length ? { aside } : {}),
      ...(red.unsure.length ? { unsure: red.unsure } : {}),
      fixed: comparison.fixed,
      ok: comparison.ok && unmet.length === 0,
    };
    this.state.runs.push(run);
    step(
      stepId,
      run.ok ? 'done' : 'failed',
      run.ok
        ? results.map((r) => `${r.suite} : ${r.summary}`).join(' · ')
        : `${run.newFailures.length} nouvel(s) échec(s)`,
    );
    return run;
  }

  /** Restaure les fichiers du plan depuis le commit de base et reteste (gabarit neutre). */
  private async templateRescue(
    step: StepFn,
    signal: AbortSignal,
    pause: () => Promise<void>,
    run: CodeTaskRun,
  ): Promise<CodeTaskRun> {
    if (!this.hooks.fileByFile || !this.reviewed || run.ok) return run;
    for (const file of this.reviewed.files) {
      if (file.problem || file.action === 'delete') continue;
      const baseline = await this.readSandboxAtBase(file.path);
      if (baseline) await this.call('dev_write_file', { path: file.path, content: baseline }, signal);
    }
    await this.checkpoint('Repli gabarit neutre', signal);
    const rescue = await this.testRun('Repli gabarit neutre', 'template-rescue', step, signal, pause);
    if (!rescue.ok) return run;
    const reviewed = await this.reviewGate(rescue, signal);
    await this.refreshDiff(signal);
    if (this.state.diff.length === 0) {
      this.host.log(
        'Repli gabarit refusé : il effacerait tout le travail demandé et produirait un faux succès.',
      );
      return run;
    }
    if (reviewed.ok) {
      this.state.planFallback = [this.state.planFallback, 'repli gabarit neutre (tests verts)']
        .filter(Boolean)
        .join(' · ');
    }
    return reviewed;
  }

  /** Demandé une seule fois au codeur : ensuite, la correction est rendue « non prouvée ». */
  private proofAsked = false;
  private styleNote = '';
  /** Les essais pour lesquels `state.proof` a été mesuré : l'ancien code, lui, ne change pas. */
  private proofFor: string | null = null;
  /** L'état vert d'où part la demande de preuve : le codeur ne peut pas y perdre une correction qui marchait. */
  private green: { asked: CodeTaskRun; sha: string; run: CodeTaskRun; proof: CodeTaskState['proof']; proofFor: string | null } | null = null;

  /** La reprise demandée pour la preuve a tout cassé : retour à la correction verte, relue comme une autre. */
  private async backToGreen(step: StepFn, signal: AbortSignal): Promise<CodeTaskRun> {
    const green = this.green!;
    this.green = null;
    const back = await this.sandbox!.bringBack(green.sha, 'Retour à la correction verte', signal);
    if (back) this.state.checkpoints.push(back);
    await this.refreshDiff(signal);
    this.state.proof = green.proof;
    this.proofFor = green.proofFor;
    const run = { ...green.run, label: 'Retour à la correction verte' };
    this.state.runs.push(run);
    this.host.log('La reprise demandée pour prouver la correction a échoué : retour à la correction dont les tests étaient verts.');
    return this.runtimeGate(await this.reviewGate(run, signal), step, signal);
  }

  /**
   * « Corriger un bug » : relance les essais avec l'ancien code (tâche 03k). S'ils y sont tous verts, aucun
   * ne montre la panne. Cette série ne compte ni dans les essais de la tâche, ni dans ses échecs.
   */
  private async proofGate(run: CodeTaskRun, signal: AbortSignal): Promise<CodeTaskRun> {
    const { state } = this;
    if (!run.ok || !this.hooks.proveFix || !this.sandbox) return run;
    this.green = null;
    const suites = this.reviewed!.tests;
    const files = state.diff.map((file) => file.path);
    const tests = files.filter(isTestFile);
    const unmeasured = (note: string): CodeTaskRun => {
      state.proof = { proven: null, note };
      return run;
    };
    if (!suites.some(suiteExpectsTestCounts)) return unmeasured('aucune suite de tests n’était prévue au plan');
    // La panne était peut-être dans l'essai lui-même : le codeur n'est pas poussé à changer du code sain.
    if (!files.some(isSourceFile))
      return unmeasured(tests.length ? 'elle ne touche que des essais, aucun ne peut la prouver' : 'elle ne touche aucun fichier de code, les essais ne la voient pas');
    // Aucun essai touché : un essai rouge au départ et vert maintenant suffit, sans rien relancer.
    if (!tests.length && provenByBaseline(state.baseline ?? [], run.results)) {
      state.proof = { proven: true, note: 'un essai rouge au départ est vert maintenant.' };
      return run;
    }
    if (!tests.length) {
      state.proof = { proven: false, note: 'aucun essai n’a été ajouté ni changé pour montrer la panne' };
    } else if (testsNotRun(tests, suites).length === tests.length) {
      state.proof = { proven: null, note: `aucune suite de tests prévue ne lance ${tests.slice(0, 4).join(', ')}` };
    } else {
      const seen = JSON.stringify(state.diff.filter((file) => tests.includes(file.path)));
      if (seen !== this.proofFor || !state.proof) {
        this.hooks.onPhase?.('test', 'running', 'les essais sont relancés avec l’ancien code');
        // Les tests de l'application lisent le cœur construit : il se reconstruit avec la vérification des types.
        const rebuild = suites.includes('typecheck') && suites.some((s) => s === 'test' || s === 'test-desktop') && files.some((f) => /^packages\//.test(f));
        const measure = async (keep: (path: string) => boolean): Promise<TestRunSummary[] | null> => {
          try {
            return await this.sandbox!.withOldCode(
              keep,
              async () => {
                const results: TestRunSummary[] = [];
                for (const suite of suites) {
                  if (!suiteExpectsTestCounts(suite) && !(rebuild && suite === 'typecheck')) continue;
                  const outcome = await this.call('dev_run_tests', { suite }, signal);
                  if (outcome.status !== 'ok') throw new TaskStopped(outcome.content);
                  results.push(outcome.data as TestRunSummary);
                }
                return results;
              },
              signal,
            );
          } catch (error) {
            // La preuve est un plus : si elle ne se mesure pas ici, la correction n'est pas perdue pour autant.
            if (signal.aborted || error instanceof SandboxNotRestored) throw error;
            this.host.log(`Preuve de la correction impossible à mesurer : ${error instanceof Error ? error.message : String(error)}`);
            return null;
          }
        };
        const judge = (oldCode: TestRunSummary[] | null): FixProof =>
          oldCode ? judgeFixProof({ current: run.results, oldCode: oldCode.map((one) => ({ ...one, failures: one.failures.filter((failure) => !run.results.some((now) => now.suite === one.suite && now.setAside?.includes(failure))) })), baseline: state.baseline ?? [], changedTests: tests, addedLines: addedTo(state.diff, tests) }) : { proven: null, note: 'les essais n’ont pas pu être relancés avec l’ancien code' };
        state.proof = judge(await measure(isTestFile));
        // Boucle libre : l'essai importe un fichier créé par la correction, l'ancien code ne le connaît pas. On ne remet
        // alors que les fichiers changés, les nouveaux restent : c'est bien l'ancien comportement qui est mesuré.
        const created = new Set(state.diff.filter((file) => file.status === 'added' && isSourceFile(file.path)).map((file) => file.path));
        if (this.hooks.libre && state.proof.proven === null && created.size && state.diff.some((file) => file.status === 'modified' && isSourceFile(file.path) && !isTestFile(file.path))) {
          const again = judge(await measure((path) => isTestFile(path) || created.has(path)));
          // « Passent aussi avec l'ancien code » n'est pas sûr ici : une partie du nouveau code était là.
          if (again.proven) state.proof = again;
        }
        if (rebuild) await this.call('dev_run_tests', { suite: 'typecheck' }, signal);
        this.proofFor = seen;
        this.hooks.onPhase?.('test', 'done', `avec l’ancien code : ${state.proof.note}`);
      }
    }
    if (state.proof.proven !== false) return run;
    this.host.log(`Correction non prouvée : ${state.proof.note}.`);
    // Sans essai prévu au plan, le lui demander ne ferait que buter sur la carte « hors du plan ». La boucle libre n'a pas de plan.
    const canTest = this.hooks.libre === true || tests.length > 0 || this.reviewed!.files.some((file) => isTestFile(file.path));
    if (this.proofAsked || !canTest || state.attempts >= state.maxAttempts) return run;
    this.proofAsked = true;
    await this.checkpoint('Correction verte, preuve demandée', signal);
    this.green = { asked: run, sha: await this.sandbox!.head(signal), run: { ...run }, proof: state.proof, proofFor: this.proofFor };
    run.ok = false;
    run.newFailures = [fixProofFailure(state.proof)];
    return run;
  }

  /**
   * Carte 03y — le style des fichiers modifiés, une fois les essais verts. Une faute revient au codeur comme un
   * essai rouge, avec le fichier, la ligne et la règle. Contrôle impossible : écrit au journal, jamais pris pour propre.
   */
  private async styleGate(run: CodeTaskRun, signal: AbortSignal): Promise<CodeTaskRun> {
    if (!run.ok || !this.hooks.styleCheck || !this.sandbox) return run;
    await this.refreshDiff(signal);
    const files = this.state.diff.map((file) => file.path);
    let style: StyleCheck;
    try {
      style = await this.hooks.styleCheck(this.sandbox.path, files, await this.sandbox.context(), signal);
    } catch (error) {
      if (signal.aborted) throw error;
      style = { checked: false, failures: [], note: error instanceof Error ? error.message : String(error) };
    }
    // Un fichier sauté est toujours dit, que le reste soit propre, fautif ou pas contrôlé (vérificateur, 30/12).
    if (style.note && style.note !== this.styleNote) this.host.log(`Style non contrôlé : ${style.note}.`);
    this.styleNote = style.note ?? '';
    if (!style.checked) return run;
    if (style.failures.length === 0) return run;
    this.host.log(`Style : ${style.failures.length} faute(s) dans les fichiers modifiés.`);
    run.ok = false;
    run.newFailures = style.failures;
    return run;
  }

  /** REVIEWER d'une mission, une fois les tests verts : un point bloquant compte comme un échec. */
  private async reviewGate(run: CodeTaskRun, signal: AbortSignal): Promise<CodeTaskRun> {
    // Le style d'abord : l'état que la preuve garde comme « vert » (carte 03k) a déjà un style propre.
    await this.styleGate(run, signal);
    await this.proofGate(run, signal);
    if (!run.ok || !this.hooks.review) return run;
    this.hooks.onPhase?.('review', 'running', 'revue du diff testé');
    const result = await this.hooks.review(await this.sandbox!.diff(signal), signal);
    let blocking = result.blocking;
    if (
      blocking.length > 0 &&
      this.hooks.fileByFile &&
      !blocking.some((b) => /secret|mot de passe|administrateur|hosts|injection|réseau|credential/i.test(b))
    ) {
      this.host.log(
        `Revue : ${blocking.length} remarque(s) sur le gabarit, non bloquantes (tests déjà verts).`,
      );
      blocking = [];
    }
    this.state.review = { ...result.structured, blocking };
    if (blocking.length === 0) {
      this.hooks.onPhase?.('review', 'done', result.summary);
      return run;
    }
    this.hooks.onPhase?.('review', 'failed', `${blocking.length} point(s) bloquant(s)`);
    run.ok = false;
    run.newFailures = result.blocking.map((issue) => `revue : ${issue}`);
    return run;
  }

  /**
   * Un jeu web n'est vert que si son build s'ouvre réellement dans Electron.
   * L'échec rejoint la boucle de correction au lieu de restaurer silencieusement
   * le gabarit neutre.
   */
  private async runtimeGate(
    run: CodeTaskRun,
    step: StepFn,
    signal: AbortSignal,
  ): Promise<CodeTaskRun> {
    if (!run.ok || !this.hooks.runtimeLaunchCheck) return run;
    step('launch', 'running', 'build et aperçu local (Electron)');
    const launch = await this.hooks.runtimeLaunchCheck(this.sandbox!.path, signal);
    if (launch.ok) {
      step('launch', 'done', launch.detail);
      return run;
    }
    run.ok = false;
    run.newFailures.push(`Lancement réel du projet : ${launch.detail}`);
    step('launch', 'failed', launch.detail);
    this.hooks.onPhase?.('test', 'failed', launch.detail);
    return run;
  }

  /** Retour à un point de reprise : toujours confirmé (carte avec les commandes exactes). */
  async rollbackTo(checkpoint: string, signal: AbortSignal): Promise<string> {
    if (!this.sandbox) throw new Error('La copie isolée n’existe plus.');
    const index = this.state.checkpoints.findIndex((c) => c.sha === checkpoint);
    const target =
      index >= 0 ? checkpoint : checkpoint === this.state.baseCommit ? checkpoint : null;
    if (!target) throw new Error('Point de reprise inconnu.');
    const outcome = await this.call('dev_rollback', { checkpoint: target }, signal);
    if (outcome.status !== 'ok') throw new Error(outcome.content);
    this.state.checkpoints = index >= 0 ? this.state.checkpoints.slice(0, index + 1) : [];
    await this.refreshDiff(signal);
    return outcome.content;
  }

  /** Jeter la copie isolée et sa branche : toujours confirmé. */
  async discardSandbox(signal: AbortSignal): Promise<string> {
    if (!this.sandbox) throw new Error('La copie isolée n’existe plus.');
    const outcome = await this.call(
      'dev_discard_sandbox',
      { path: this.sandbox.path, branch: this.sandbox.branch },
      signal,
    );
    if (outcome.status !== 'ok') throw new Error(outcome.content);
    this.state.closed = 'discarded';
    return outcome.content;
  }

  private finish(step: StepFn, verdict: 'success' | 'failed' | 'stopped', reason?: string): string {
    // Toutes les fins passent ici : un arrêt net ou une annulation ne doit pas dire « sans essai » d'un essai écrit.
    const doubts = this.checkCases();
    // Tests verts, mais un cas sans essai ou un essai vide : ce n'est pas « Réussie » (mission 3, 29 décembre).
    if (verdict === 'success' && doubts.length && !(this.state.proof && !this.state.proof.proven)) {
      const said = doubts.slice(0, 3).map((item) => `« ${item.asked} » (${item.weak ?? 'sans essai'})`).join(' ; ');
      // Ce qui a été mesuré avec l'ancien code reste dit.
      const measured = this.state.proof?.proven ? ` (mesuré par ailleurs : ${this.state.proof.note.replace(/\.$/, '')})` : '';
      this.state.proof = { proven: null, note: `${doubts.length === 1 ? 'un cas de la demande n’est pas vérifié' : `${doubts.length} cas de la demande ne sont pas vérifiés`} : ${said}${doubts.length > 3 ? ' ; et d’autres, dans le rapport' : ''}${measured}` };
    }
    this.state.finishedAt = Date.now();
    if (this.state.status !== 'cancelled' && this.state.status !== 'refused')
      this.state.status = verdict === 'success' ? 'finished' : 'failed';
    this.state.report = { markdown: buildTaskReport(this.state, verdict, reason), verdict };
    const { proof } = this.state;
    const unproven = verdict === 'success' && proof && !proof.proven ? proof : null;
    const contradicts = verdict === 'success' ? this.state.review?.contradicts : undefined;
    // Preuve non mesurée, code à relire, ou question posée : ni une réussite, ni un échec du modèle.
    if (!contradicts && !this.state.needsYou && (!unproven || unproven.proven === false)) {
      this.deps
        .recordModelRun?.({
          model: this.state.model,
          category: modelRunCategory('CODER', 'code-task'),
          success: verdict === 'success' && !unproven,
        })
        ?.catch(() => undefined);
    }
    step('report', 'done');
    this.host.emit();
    const aside = verdict === 'success' ? (this.state.runs.at(-1)?.aside ?? []) : [];
    const said = aside.length ? ` À savoir : ${aside.join(' ; ')}.` : '';
    if (contradicts) return `${reviewContradictsVerdict(contradicts)}.${said} Vois le rapport. Ta copie de travail n’a pas été touchée.`;
    if (unproven) return `${FIX_UNPROVEN_VERDICT} (${unproven.note}).${said} Vois le rapport. Ta copie de travail n’a pas été touchée.`;
    const unsure = this.state.runs.at(-1)?.unsure;
    if (verdict === 'success' && unsure) return `${UNSURE_VERDICT} : ${unsure.join(' ; ')}.${said} Vois le rapport. Ta copie de travail n’a pas été touchée.`;
    if (verdict === 'success')
      return `Tâche réussie : vois le rapport.${said} Ta copie de travail n’a pas été touchée.`;
    if (verdict === 'failed' && reason)
      return `${reason} Vois le rapport. Ta copie de travail n’a pas été touchée.`;
    if (verdict === 'failed')
      return `Des tests échouent encore après ${this.state.attempts} correction(s) : vois le rapport. Ta copie de travail n’a pas été touchée.`;
    return `Tâche arrêtée${reason ? ` : ${reason}` : ''}.`;
  }

  /** Déroulé complet. Toute écriture a lieu dans la copie isolée ; la copie de l'utilisateur n'est pas modifiée. */
  async run(step: StepFn, signal: AbortSignal, addStep: AddStepFn): Promise<string> {
    try {
      return await this.flow(step, signal, addStep);
    } catch (error) {
      const cancelled = signal.aborted;
      if (cancelled) this.state.status = 'cancelled';
      const reason = cancelled
        ? 'Annulée.'
        : error instanceof Error
          ? error.message
          : String(error);
      this.state.failureReason = reason;
      if (this.state.report) throw error;
      if (this.state.approvedAt !== null || cancelled) this.finish(step, 'stopped', reason);
      else this.state.status = 'failed';
      throw error;
    }
  }

  /** Fichiers protégés que l'utilisateur a laissé écrire, par une carte : ce contenu-là, pas un autre (`null` : supprimé). */
  private readonly protectedAllowed = new Map<string, { path: string; content: Buffer | null }>();
  /** Fichiers écrits par le modèle, à retrouver dans le diff avant de lancer quoi que ce soit. */
  private readonly written = new Set<string>();
  /** Points sensibles refusés : pas redemandés tant qu'ils sont là. */
  private readonly refusedFindings = new Set<string>();

  /**
   * Avant tout lancement : ce que le modèle vient d'écrire est relu. Code sensible, ou qui vise un endroit hors de la
   * copie : une carte. Refusé : la phrase rendue au modèle, et rien n'est lancé.
   */
  private async relireAvantDeLancer(step: StepFn, signal: AbortSignal): Promise<string | null> {
    await this.refreshDiff(signal);
    const hidden = await this.sandbox!.ignored([...this.written].filter((path) => existsSync(join(this.sandbox!.path, path))), signal);
    if (hidden.length) return `Rien n’est lancé : Git ignore ${hidden.slice(0, 5).join(', ')}, personne ne pourrait le relire ni le livrer. Supprime-le et écris-le ailleurs.`;
    const text = await this.sandbox!.textDiff(signal);
    if (text === null) {
      const big = (await this.sandbox!.changedSince(this.sandbox!.baseCommit, signal)).slice(0, 3);
      return `Rien n’est lancé : il y a trop de changements pour être relus. Supprime les gros fichiers (${big.join(', ')}), ou écris-les dans un dossier temporaire.`;
    }
    const natif = (name: string): boolean => {
      const { root, folders } = this.packageFolders();
      return [root, ...folders].some((folder) => paquetNatif(readJson(join(folder, 'node_modules', name, 'package.json'))));
    };
    const fresh = relireAjouts(text, natif).filter((one) => !this.acknowledged.has(findingKey(one)));
    const refuse = (found: readonly ScanFinding[]): string =>
      `Rien n’est lancé : ce code n’a pas été accepté. Retire-le ou fais autrement :\n${found.slice(0, 10).map((one) => `- ${one.file}:${one.line} ${one.reason} : ${one.text}`).join('\n')}`;
    const again = fresh.filter((one) => this.refusedFindings.has(findingKey(one)));
    if (again.length) return refuse(again);
    if (!fresh.length) {
      step('scan', 'done', this.state.findings.length ? 'rien de nouveau' : 'rien de sensible');
      return null;
    }
    if (await this.askFindings(fresh, step, signal)) {
      // Il a accepté un code qui lance des programmes : le garde les laisse partir.
      if (fresh.some((one) => one.category === 'process')) this.deps.cages?.regler(this.sandbox!.path, { mode: 'tout' });
      return null;
    }
    for (const one of fresh) this.refusedFindings.add(findingKey(one));
    step('scan', 'failed', 'code sensible refusé');
    return refuse(fresh);
  }

  /** Un fichier protégé changé sans sa carte (par un programme lancé, par exemple) reprend son état d'avant. */
  private async rendreLesProteges(signal: AbortSignal): Promise<string[]> {
    const touched = parseUnifiedDiff(await this.sandbox!.diff(signal)).flatMap((file) => [
      { path: file.path, added: file.status === 'added' || file.status === 'renamed' },
      ...(file.oldPath && file.oldPath !== file.path ? [{ path: file.oldPath, added: false }] : []),
    ]);
    const back: string[] = [];
    for (const { path, content } of this.protectedAllowed.values()) {
      const target = join(this.sandbox!.path, path);
      const now = await readFile(target).catch(() => null);
      // Git de Windows change les fins de ligne : ce n'est pas un autre contenu.
      const read = (one: Buffer): string => one.toString('latin1').replace(/\r\n/g, '\n');
      if (content === null ? now === null : now && read(now) === read(content)) continue;
      // Effacé d'abord : un lien posé à cette place ne mène pas l'écriture ailleurs.
      await rm(target, { recursive: true, force: true });
      if (content) {
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, content);
      }
      this.host.log(`${path} : fichier protégé rechangé sans accord, remis comme accepté.`);
      back.push(path);
    }
    const wrong = touched.filter((file) => this.profile.protectedFileReason(file.path) && !this.protectedAllowed.has(file.path.toLowerCase()));
    for (const file of wrong) {
      const base = this.sandbox!.baseCommit;
      const args = file.added ? ['rm', '-q', '-f', '--', file.path] : ['checkout', base, '--', file.path];
      const shown = /\s/.test(file.path) ? `"${file.path}"` : file.path;
      const done = await this.sandbox!.git(args, file.added ? `git rm -q -f -- ${shown}` : `git checkout ${base.slice(0, 12)} -- ${shown}`, signal);
      if (done.code !== 0) throw new TaskStopped(`Le fichier protégé ${file.path} a été changé sans accord et n’a pas pu être remis comme avant.`);
      this.host.log(`${file.path} : fichier protégé changé sans accord, remis comme avant.`);
    }
    return [...back, ...wrong.map((file) => file.path)];
  }

  /**
   * Des essais lancés sans laisser de trace : la copie revient exactement à ce qui a été relu. Ce qu'ils ont écrit
   * (rapport, fichier changé) n'est jamais livré. Rend les fichiers écrits par le modèle, ou protégés, qu'ils avaient changés.
   */
  private async withoutTrace<T>(work: () => Promise<T>, signal: AbortSignal): Promise<{ result: T; touched: string[]; sha: string }> {
    await this.checkpoint('Avant les essais', signal);
    const sha = await this.sandbox!.head(signal);
    const mine = new Set([...this.written].map((path) => path.toLowerCase()));
    const result = await work();
    const moved = await this.sandbox!.changedSince(sha, signal);
    if (moved.length) {
      const back = await this.sandbox!.bringBack(sha, 'Retour à ce qui a été relu', signal);
      if (back) this.state.checkpoints.push(back);
      await this.refreshDiff(signal);
      this.host.log(`Écrit par les essais, retiré : ${moved.slice(0, 5).join(', ')}.`);
    }
    return { result, touched: moved.filter((path) => mine.has(path.toLowerCase()) || this.profile.protectedFileReason(path)), sha };
  }

  /** Les outils de la boucle libre : une relecture avant tout lancement, et la sortie des essais rendue en entier. */
  private outilsLibres(step: StepFn, signal: AbortSignal): Pick<ToolManager, 'schemas' | 'execute'> {
    const tools = this.instrumentSandboxWrites(this.coached(this.modelTools(toolView(this.manager, BOUCLE_MODEL_TOOLS), signal)));
    return {
      schemas: () => tools.schemas(),
      execute: async (call, context, events) => {
        const runs = call.name === 'dev_lancer' || call.name === 'dev_run_tests';
        if (runs) {
          const refused = await this.relireAvantDeLancer(step, signal);
          if (!refused) await this.sansCage(call, step, signal);
          if (refused) return { callId: call.id, name: call.name, status: 'error', content: refused, arguments: call.arguments, decision: 'blocked', durationMs: 0, outcome: 'definitive' };
        }
        const outcome = call.name === 'dev_run_tests' ? (await this.withoutTrace(() => tools.execute(call, context, events), signal)).result : await tools.execute(call, context, events);
        if (outcome.status !== 'ok') return outcome;
        const path = SANDBOX_MUTATION_TOOLS.has(call.name) ? normalizeRepoRelative(String(call.arguments.path ?? '')) : null;
        if (path) this.written.add(path);
        if (path && this.profile.protectedFileReason(path)) this.protectedAllowed.set(path.toLowerCase(), { path, content: await readFile(join(this.sandbox!.path, path)).catch(() => null) });
        if (call.name === 'dev_question') {
          this.state.needsYou = true;
          this.state.question = String((outcome.data as { question?: string } | undefined)?.question ?? outcome.content);
          await this.checkpoint('Question posée', signal);
          throw new TaskStopped(this.finish(step, 'stopped', `Il me faut ton choix pour continuer : ${this.state.question} Réponds en relançant la demande complétée. Ce qui est écrit reste dans la copie isolée`));
        }
        const back = call.name === 'dev_lancer' ? await this.rendreLesProteges(signal) : [];
        const note = back.length ? `\nRemis comme avant, ce sont des fichiers protégés : ${back.join(', ')}. Change-les avec un outil d’écriture, l’utilisateur décidera.` : '';
        const result = call.name === 'dev_run_tests' ? (outcome.data as TestRunSummary | undefined) : undefined;
        if (!result) return note ? { ...outcome, content: `${outcome.content}${note}` } : outcome;
        return { ...outcome, content: [outcome.content, ...result.failures.slice(0, 30).map((one) => `- ${one}`), result.failures.length ? result.excerpt.slice(-4_000) : ''].filter(Boolean).join('\n') + note };
      },
    };
  }

  /**
   * Carte 12, étape 1 — la boucle libre. Une seule conversation : le modèle lit, écrit, lance, regarde et recommence ;
   * quand il dit avoir fini, Jarvis vérifie et lui rend ce qui manque. Elle s'arrête quand c'est prouvé, quand le même
   * échec revient, quand il manque un choix, ou au bout du temps.
   */
  private async boucleLibre(code: CodeAIProvider, step: StepFn, signal: AbortSignal, pause: () => Promise<void>): Promise<string> {
    try {
      return await this.travailLibre(code, step, signal, pause);
    } finally {
      if (this.sandbox) this.deps.cages?.retirer(this.sandbox.path);
    }
  }

  private caged = false;
  private uncagedAllowed = false;

  /** La copie et ses sous-projets (`workspaces`). */
  private packageFolders(): { root: string; folders: string[] } {
    const root = this.sandbox!.path;
    const { workspaces } = readJson(join(root, 'package.json')) as { workspaces?: unknown };
    const patterns = Array.isArray(workspaces) ? workspaces.filter((one): one is string => typeof one === 'string') : [];
    const folders = patterns.flatMap((one) => (one.endsWith('/*') && existsSync(join(root, one.slice(0, -2))) ? readdirSync(join(root, one.slice(0, -2))).map((name) => join(root, one.slice(0, -2), name)) : [join(root, one)]));
    return { root, folders };
  }

  /** Les scripts du projet et de ses sous-projets, et ses outils installés. */
  private horsCage(scripts: readonly string[]): string | null {
    const { root, folders } = this.packageFolders();
    const installed = (name: string): boolean => [root, ...folders].some((folder) => ['', '.cmd'].some((end) => existsSync(join(folder, 'node_modules', '.bin', `${name}${end}`))));
    return programmeHorsCage(scripts, [root, ...folders].map((folder) => (readJson(join(folder, 'package.json')) as { scripts?: Record<string, string> }).scripts ?? {}), installed);
  }

  /**
   * Un programme que la cage n'enferme pas (.NET, Python, un Node trop ancien) : un accord, une fois par mission.
   * Refusé : le travail s'arrête là, rien n'a été lancé.
   */
  private async sansCage(call: { name: string; arguments: Record<string, unknown> } | null, step: StepFn, signal: AbortSignal): Promise<void> {
    if (this.uncagedAllowed) return;
    const asked = call?.name === 'dev_lancer' ? lireLancement(String(call.arguments.commande ?? ''), this.scriptsNow()) : null;
    if (asked && 'refus' in asked) return;
    const what = !this.caged
      ? 'node'
      : asked
        ? asked.sorte === 'dotnet'
          ? 'dotnet'
          : asked.sorte === 'script'
            ? this.horsCage([asked.script])
            : null
        : this.profile.install
          ? 'dotnet'
          : this.horsCage(['test', 'typecheck', 'lint', 'build']);
    if (!what) return;
    const approved = await this.accordHorsCage(what, `Pour essayer son travail, Jarvis doit lancer le code écrit par le modèle avec « ${what} ». Il ne sait pas l’enfermer : ce code pourrait changer des fichiers hors de la copie. Ton accord vaut pour toute cette mission.`, signal);
    if (!approved) {
      await this.checkpoint('Lancement refusé', signal);
      this.state.needsYou = true;
      throw new TaskStopped(this.finish(step, 'stopped', `Arrêt : sans ton accord pour lancer « ${what} », je ne peux pas vérifier ce travail`));
    }
    this.uncagedAllowed = true;
  }

  private async accordHorsCage(what: string, details: string, signal: AbortSignal): Promise<boolean> {
    this.state.asked += 1;
    const request = { callId: randomId(), toolName: 'dev_sans_cage', title: 'Lancer sans protection', details, command: `${what}\n(dans ${this.sandbox!.path})`, forced: true };
    const safety = { command: what, level: 'always-confirm' as const, label: 'Toujours à confirmer', reasons: ['programme sans protection'], runsWithoutAsking: false };
    const approved = await this.host.ask(request, { safety, reason: 'programme que Jarvis ne sait pas enfermer' }, signal);
    this.host.audit({ callId: request.callId, name: request.toolName, status: approved ? 'ok' : 'denied', content: approved ? 'Accepté pour cette mission.' : 'Refusé.', arguments: { programme: what }, decision: approved ? 'approved' : 'refused', durationMs: 0, outcome: approved ? 'success' : 'cancelled' });
    if (signal.aborted) throw new Error('Annulé.');
    return approved;
  }

  /**
   * Des essais d'avant ont été changés : ceux d'origine sont rejoués avec le nouveau code. Rend ce qui échoue alors, ou `[]`.
   * Un fichier changé avec l'accord de l'utilisateur n'est pas remis.
   */
  private async essaisDAvant(run: CodeTaskRun, signal: AbortSignal): Promise<{ files: string[]; failures: string[] }> {
    const files = essaisDAvantChanges(parseUnifiedDiff(await this.sandbox!.diff(signal))).filter((path) => !this.protectedAllowed.has(path.toLowerCase()));
    if (!files.length) return { files, failures: [] };
    this.hooks.onPhase?.('test', 'running', 'les essais d’avant sont rejoués avec le nouveau code');
    const back = new Set(files);
    const suites = this.reviewed!.tests.filter(suiteExpectsTestCounts);
    const results = await this.sandbox!.withOldCode((path) => !back.has(path), async () => {
      const all: TestRunSummary[] = [];
      for (const suite of suites) {
        const outcome = await this.call('dev_run_tests', { suite }, signal);
        if (outcome.status !== 'ok') throw new TaskStopped(outcome.content);
        all.push(outcome.data as TestRunSummary);
      }
      return all;
    }, signal);
    const known = new Set([...(this.state.baseline ?? []), ...run.results].flatMap((one) => one.failures.map((failure) => `${one.suite}: ${failure}`)));
    return { files, failures: results.flatMap((one) => one.failures.filter((failure) => !known.has(`${one.suite}: ${failure}`))) };
  }

  private scriptsNow(): Record<string, string> {
    return (readJson(join(this.sandbox!.path, 'package.json')) as { scripts?: Record<string, string> }).scripts ?? {};
  }

  private async travailLibre(code: CodeAIProvider, step: StepFn, signal: AbortSignal, pause: () => Promise<void>): Promise<string> {
    const { state } = this;
    const { ids, defaults } = suiteSetOf(this.profile);
    const tests: TestSuiteId[] = [...(defaults.length ? defaults : ids)];
    state.maxAttempts = VERIFICATIONS_MAX;
    this.reviewed = { summary: 'Boucle libre : le modèle choisit ce qu’il change, Jarvis vérifie.', criteria: [], files: [], tests };
    state.plan = {
      summary: this.reviewed.summary,
      criteria: [],
      files: [],
      tests,
      testCommands: tests.map((suite) => suiteCommandFor(this.profile, suite)),
      maxTestSeries: maxTestSeriesFor(VERIFICATIONS_MAX),
      dirtyFiles: [...this.repo.dirty].slice(0, 20),
      branchCommand: `git worktree add -b ${state.branch} "${join(this.repo.worktreeRoot, this.repo.folder)}" HEAD`,
      installCommand: this.profile.install ? `dotnet ${this.profile.install.args.join(' ')}` : `npm ${SANDBOX_NPM_CI_ARGS.join(' ')}`,
    };
    step('plan', 'skipped', 'boucle libre : pas de plan, le modèle avance pas à pas');
    step('approval', 'skipped', 'ta copie ne change qu’avec « Appliquer »');
    state.approvedAt = Date.now();
    state.status = 'running';
    this.approval = approvalFromPlan(this.reviewed, state.branch, VERIFICATIONS_MAX);
    await this.preparerLaCopie(step, signal);
    const node = await this.host.node();
    this.caged = node && this.deps.cages ? await this.deps.cages.poser(this.deps.run, node, this.sandbox!.path, signal) : false;
    this.host.log(this.caged ? 'Cage posée : un programme node n’écrit que dans la copie.' : 'Pas de cage avec ce Node : un accord sera demandé avant de lancer.');
    const links = liensQuiSortent(this.sandbox!.path);
    if (links.length && !(await this.accordHorsCage(links.slice(0, 10).join('\n'), `Ce projet contient ${links.length > 1 ? 'des liens qui mènent' : 'un lien qui mène'} hors de la copie : ${links.slice(0, 5).join(', ')}. Le code écrit par le modèle pourrait changer des fichiers en passant par là. Ton accord vaut pour toute cette mission.`, signal))) {
      state.needsYou = true;
      throw new TaskStopped(this.finish(step, 'stopped', 'Arrêt : ce projet contient un lien qui mène hors de la copie, et tu n’as pas donné ton accord. Rien n’a été écrit'));
    }
    // Les essais du projet, avant tout changement : c'est le code de l'utilisateur. On retient ce qu'ils lancent d'autre que node.
    this.deps.cages?.regler(this.sandbox!.path, { mode: 'note' });
    state.baseline = await this.testSeries('baseline', step, signal, pause);
    const notes = this.deps.cages?.notes(this.sandbox!.path) ?? [];
    const programs = notes.filter((one) => !one.includes(' > '));
    const byTools = notes.filter((one) => one.includes(' > '));
    this.deps.cages?.regler(this.sandbox!.path, { mode: 'garde', programmes: byTools });
    if (programs.length) {
      if (await this.accordHorsCage(programs.join(', '), `Les essais de ce projet lancent aussi : ${programs.join(', ')}. Jarvis ne sait pas enfermer ces programmes : le code écrit par le modèle pourrait s’en servir pour changer des fichiers hors de la copie. ${programs.some(estConsole) ? 'La console en fait partie : par elle, il pourrait lancer n’importe quelle commande. ' : ''}Ton accord vaut pour toute cette mission. Sans lui, les essais qui en ont besoin sont mis à part.`, signal)) {
        this.deps.cages?.regler(this.sandbox!.path, { mode: 'garde', programmes: notes });
      } else {
        // Refusé : le point de départ est repris avec les mêmes limites, sinon ces essais passeraient pour cassés par le modèle.
        await this.sandbox!.rollback(state.baseCommit!, signal);
        state.baseline = await this.testSeries('baseline', step, signal, pause);
      }
    }
    // Un rapport écrit par ces essais n'est pas un changement de la mission.
    await this.sandbox!.rollback(state.baseCommit!, signal);
    step('baseline', 'done', state.baseline.map((one) => `${one.suite} : ${one.summary}`).join(' · '));

    step('edit', 'running', 'le modèle travaille dans la copie isolée');
    this.hooks.onPhase?.('edit', 'running', 'lit, écrit, lance et corrige dans la copie isolée');
    const seen = new Map<string, number>();
    let nothing = 0;
    let last: CodeTaskRun | null = null;
    /** Le diff de la dernière vérification : le même n'est pas revérifié. */
    let checkedDiff: string | null = null;
    let why: string | null = null;

    /** Une modification du code sans aucun essai touché, dans un projet qui en a. « Corriger » a sa propre preuve. */
    const missingTest = (): boolean =>
      !this.hooks.proveFix && tests.some(suiteExpectsTestCounts) && state.diff.some((file) => isSourceFile(file.path)) && !state.diff.some((file) => isTestFile(file.path));
    let testAsked = false;
    let weakened = false;

    /** Vérifie ce qui est écrit. `null` : c'est bon, ou il faut s'arrêter (`why`). Sinon, ce qu'il reste à faire. */
    const verifier = async (): Promise<string | null> => {
      await pause();
      const back = await this.rendreLesProteges(signal);
      await this.checkpoint('Boucle libre', signal);
      if (state.diff.length === 0) {
        nothing += 1;
        if (nothing < RIEN_ECRIT_MAX) return back.length ? `${RIEN_ECRIT}\nTu n’avais changé que des fichiers protégés (${back.join(', ')}) : ils ont été remis comme avant.` : RIEN_ECRIT;
        why = 'rien';
        return null;
      }
      const refused = await this.relireAvantDeLancer(step, signal);
      if (refused) {
        const times = (seen.get(refused) ?? 0) + 1;
        seen.set(refused, times);
        if (times < MEME_ECHEC_MAX) return refused;
        why = `Arrêt après ${times} refus. ${refused}`;
        return null;
      }
      await this.sansCage(null, step, signal);
      await this.essaisDeLApplication(step, signal, pause);
      // Les gardes de la fin lisent les fichiers du plan : ici, ce sont ceux qui ont changé.
      this.reviewed!.files = state.diff.map((file) => ({ path: file.path, action: file.status === 'added' ? 'create' : file.status === 'deleted' ? 'delete' : 'edit', reason: '', core: this.profile.protectedFileReason(file.path), exists: file.status !== 'added', problem: null }));
      const before = await this.sandbox!.diff(signal);
      // Un essai manquait, il a été demandé, et rien n'a changé depuis : c'est dit, la vérification n'est pas refaite.
      if (last?.ok && before === checkedDiff) return null;
      checkedDiff = before;
      const label = state.attempts ? `Vérification ${state.attempts + 1}` : 'Vérification';
      const greenBefore = this.green;
      if (!this.hooks.proveFix) delete state.proof;
      const checked = await this.withoutTrace(async () => this.runtimeGate(await this.reviewGate(await this.testRun(label, 'test', step, signal, pause), signal), step, signal), signal);
      last = checked.result;
      // Le retour à la correction verte vise ce qui a été relu, sans ce que les essais y ont laissé.
      if (this.green && this.green !== greenBefore) this.green.sha = checked.sha;
      if (last.ok && checked.touched.length) {
        last.ok = false;
        last.newFailures = [`Lancer les essais change des fichiers du projet : ${checked.touched.slice(0, 5).join(', ')}. Ils ont été remis. Un essai travaille dans un dossier temporaire et ne touche pas au projet.`];
      }
      if (last.ok) {
        const { files, failures } = await this.essaisDAvant(last, signal);
        if (failures.length) {
          // Noté tout de suite : s'il ne change plus rien, c'est ce que l'utilisateur lira.
          state.proof = { proven: null, note: `des essais d’avant ont été changés (${files.slice(0, 3).join(', ')}) et le nouveau code échoue à ceux d’origine : ${failures.slice(0, 2).join(' ; ')}` };
          // Mesuré à nouveau s'il corrige : cette note ne survit pas à la réparation.
          this.proofFor = null;
          if (!weakened) {
            weakened = true;
            return essaisAffaiblis(files, failures);
          }
        }
        state.noTest = missingTest() || undefined;
        if (!state.noTest || testAsked) return null;
        testAsked = true;
        return SANS_ESSAI;
      }
      state.attempts += 1;
      const signature = failureSignature(last.newFailures);
      const times = (seen.get(signature) ?? 0) + 1;
      seen.set(signature, times);
      if (times >= MEME_ECHEC_MAX || state.attempts >= VERIFICATIONS_MAX) {
        state.repeatedFailure = { attempt: state.attempts, failures: last.newFailures.slice(0, 20), unused: VERIFICATIONS_MAX - state.attempts };
        why = times >= MEME_ECHEC_MAX ? `Arrêt : le même échec est revenu ${times} fois, le modèle tourne en rond` : `Arrêt après ${state.attempts} vérifications`;
        why += `. Reste à corriger : ${last.newFailures.slice(0, 2).join(' ; ')}.`;
        return null;
      }
      this.hooks.onPhase?.('fix', 'running', `${last.newFailures.length} échec(s) rendus au modèle`);
      return echecsRestants(last.newFailures, last.results.filter((one) => one.failures.length).map((one) => one.excerpt), times);
    };

    const worked = await this.limitedRun(
      code,
      {
        tools: this.outilsLibres(step, signal),
        system: consigneBoucle(this.profile, state.plan.testCommands),
        prompt: demandeBoucle(state.request, [this.hooks.planContext, this.manualText(), this.redBefore()].filter(Boolean).join('\n\n')),
        maxRounds: TOURS_BOUCLE,
        writeTools: SANDBOX_MUTATION_TOOLS,
        requestConfirmation: (request) => this.decide(request, signal),
        beforeRound: pause,
        nudge: verifier,
      },
      LIMITE_BOUCLE,
      signal,
    );
    if (signal.aborted) throw new Error('Annulé.');
    // Coupé avant de dire « fini » (temps, tours, demande répétée) : ce qui est écrit est vérifié une fois, sans le modèle.
    const cut = worked.expired ? `temps atteint (${limitText(limitFor(LIMITE_BOUCLE, code))})` : worked.stoppedBy === 'max-rounds' ? 'arrêté : trop de tours, ou la même demande sans rien écrire' : null;
    const passed = (): boolean => (last as CodeTaskRun | null)?.ok === true;
    if (worked.stoppedBy === 'error' && !worked.expired) why = `Le modèle de code a échoué : ${worked.error}`;
    else if (cut && !why && checkedDiff !== (await this.sandbox!.diff(signal))) {
      nothing = RIEN_ECRIT_MAX;
      why = null;
      await verifier();
    }
    this.hooks.onPhase?.('edit', passed() ? 'done' : 'failed', `${state.diff.length} fichier(s) modifié(s), ${worked.calls.length} action(s)`, { files: state.diff.map((file) => file.path), tokPerSec: speed(worked.usage), rounds: worked.rounds });
    if (state.attempts) this.hooks.onPhase?.('fix', passed() ? 'done' : 'failed', passed() ? 'plus d’échec' : (why ?? 'des échecs restent'));
    if (state.diff.length === 0) {
      const said = `${modelSaid(state.model)} n’a écrit aucun fichier, même relancé. Ta copie n’a pas changé.`;
      state.nothingWritten = { said, done: `${worked.calls.length} action(s), ${cut ?? 'il s’est arrêté de lui-même'}. ${worked.finalText.trim().slice(-400)}`.trim() };
      step('edit', 'failed', said);
      throw new TaskStopped(this.finish(step, 'failed', said));
    }
    step('edit', 'done', `${state.diff.length} fichier(s) modifié(s), ${worked.calls.length} action(s)`);
    // Correction verte dont la preuve a été demandée en vain : elle reste proposée, « non prouvée ».
    if (last && !passed() && this.green) last = await this.backToGreen(step, signal);
    if (!passed()) throw new TaskStopped(this.finish(step, 'failed', why ?? (cut ? `Pas fini : ${cut}.` : 'Des essais échouent encore.')));
    await this.checkpoint('Livraison', signal);
    return this.finish(step, 'success');
  }

  /** Jarvis seulement : ses essais de l'application ne servent que si elle a changé, et leur état d'avant est mesuré alors. */
  private async essaisDeLApplication(step: StepFn, signal: AbortSignal, pause: () => Promise<void>): Promise<void> {
    const suite: TestSuiteId = 'test-desktop';
    const { tests } = this.reviewed!;
    if (tests.includes(suite) || !suiteSetOf(this.profile).ids.includes(suite) || !this.state.diff.some((file) => file.path.startsWith('apps/desktop/'))) return;
    await pause();
    step('test', 'running', 'essais de l’application, avant tes changements');
    const before = await this.sandbox!.withOldCode(() => false, () => this.call('dev_run_tests', { suite }, signal), signal);
    if (before.status !== 'ok') throw new TaskStopped(before.content);
    this.state.baseline = [...(this.state.baseline ?? []), before.data as TestRunSummary];
    tests.push(suite);
  }

  /** La copie isolée et ses dépendances. */
  private async preparerLaCopie(step: StepFn, signal: AbortSignal): Promise<void> {
    const { state } = this;
    step('sandbox', 'running');
    const created = await this.call('dev_create_branch', { branch: state.branch, folder: this.repo.folder }, signal);
    if (created.status !== 'ok' || !this.sandbox) throw new TaskStopped(created.content);
    state.worktreePath = this.sandbox.path;
    state.baseCommit = this.sandbox.baseCommit;
    step('sandbox', 'done', this.sandbox.path);
    step(
      'install',
      'running',
      // En mode direct, aucune carte : l'installation est déjà en cours. Une vraie carte s'annonce elle-même.
      this.hooks.directRun
        ? `installation en cours, quelques minutes (${this.profile.install ? 'NuGet' : 'npm'})`
        : this.profile.install
          ? 'ta confirmation (réseau : NuGet)'
          : 'ta confirmation (réseau : registre npm)',
    );
    const installed = await this.call('dev_install_sandbox', {}, signal);
    if (installed.status !== 'ok') throw new TaskStopped(`Dépendances non installées : ${installed.content}`);
    step('install', 'done', this.profile.install ? state.plan!.installCommand : 'npm ci --ignore-scripts');
  }

  private async flow(step: StepFn, signal: AbortSignal, addStep: AddStepFn): Promise<string> {
    const state = this.state;
    const ollama = this.deps.ollama();
    const code = createCodeAIProvider(this.deps.registry, {
      model: state.model,
      baseUrl: ollama.baseUrl,
      options: this.deps.modelOptions(state.model),
      fetch: headContext.fetch,
    });
    const pause = () => this.yieldToChat(signal, addStep, step);
    step('model', 'done', state.model);

    if (this.hooks.libre) return this.boucleLibre(code, step, signal, pause);

    step('plan', 'running', 'lecture du dépôt');
    this.hooks.onPhase?.('plan', 'running', 'lecture du dépôt, plan de modification');
    const review = (p: TaskPlan) =>
      reviewPlan(p, (path) => this.repo.tracked.has(path), this.profile.protectedFileReason);
    let checked: ReviewedPlan;
    if (this.hooks.presetPlan) {
      checked = this.hooks.presetPlan;
    } else {
      const plan = this.withAskedTest(await this.makePlan(code, signal, pause));
      this.keepCases(plan.cases);
      checked = review(plan);
    }
    const entry = this.hooks.fallbackPlan;
    if (
      !this.hooks.presetPlan &&
      entry &&
      !checked.files.some((f) => !f.problem && entry.files.some((e) => e.path === f.path))
    ) {
      state.planFallback = `plan de secours (gabarit du projet) : le plan du modèle ne touchait aucun fichier d’entrée du gabarit (${entry.files.map((f) => f.path).join(', ')})`;
      checked = review(entry);
    }
    let reviewed: ReviewedPlan = this.hooks.docsOnly
      ? {
          ...checked,
          files: checked.files.map((f) =>
            /\.md$/i.test(f.path) || f.problem
              ? f
              : {
                  ...f,
                  problem: 'mission de documentation : seulement des fichiers Markdown (.md)',
                },
          ),
        }
      : checked;
    this.reviewed = reviewed;
    this.hooks.onPhase?.('plan', 'done', reviewed.summary, {
      files: reviewed.files.map((f) => f.path),
    });
    state.plan = {
      summary: reviewed.summary,
      criteria: reviewed.criteria,
      files: reviewed.files,
      tests: reviewed.tests,
      testCommands: reviewed.tests.map((s) => suiteCommandFor(this.profile, s)),
      maxTestSeries: maxTestSeriesFor(state.maxAttempts),
      dirtyFiles: reviewed.files.map((f) => f.path).filter((p) => this.repo.dirty.has(p)),
      branchCommand: `git worktree add -b ${state.branch} "${join(this.repo.worktreeRoot, this.repo.folder)}" HEAD`,
      installCommand: this.profile.install
        ? `dotnet ${this.profile.install.args.join(' ')}`
        : `npm ${SANDBOX_NPM_CI_ARGS.join(' ')}`,
    };
    state.planScopeWarnings = planScopeWarnings(state.request, {
      summary: reviewed.summary,
      criteria: reviewed.criteria,
    });
    step('plan', 'done', `${reviewed.files.length} fichier(s)`);

    // Personne n'est attendu : ne pas le laisser croire (tâche 03j).
    const auto = this.hooks.autoApprovePlan === true;
    if (!auto) state.status = 'awaiting-approval';
    step('approval', 'running', auto ? 'donnée d’office, ta copie ne change qu’avec « Appliquer »' : 'en attente de ta validation');
    const approved = auto ? true : await this.waitApproval(signal);
    if (signal.aborted) throw new Error('Annulé.');
    if (!approved) {
      state.status = 'refused';
      state.finishedAt = Date.now();
      step('approval', 'failed', 'plan refusé : rien n’a été écrit');
      for (const id of TASK_STEPS.slice(3).map((s) => s.id)) step(id, 'skipped');
      return 'Plan refusé : rien n’a été écrit.';
    }
    state.approvedAt = Date.now();
    state.status = 'running';
    this.approval = approvalFromPlan(reviewed, state.branch, state.maxAttempts);
    step('approval', 'done', auto ? 'validé d’office' : 'validé');

    await this.preparerLaCopie(step, signal);

    state.baseline = await this.testSeries('baseline', step, signal, pause);
    step('baseline', 'done', state.baseline.map((r) => `${r.suite} : ${r.summary}`).join(' · '));

    step('edit', 'running', 'le modèle modifie la copie isolée');
    this.hooks.onPhase?.('edit', 'running', 'modification dans la copie isolée');
    let symbolCtx = await this.resolveEditSymbolContext(reviewed, state.request, signal);
    reviewed = this.applySymbolPlan(reviewed, symbolCtx);
    this.reviewed = reviewed;
    let symbolManual = symbolCtx.block;
    const editManual = [this.manualText(), symbolManual].filter(Boolean).join('\n\n');
    const tools = this.instrumentSandboxWrites(
      this.coached(
        this.modelTools(
          toolView(this.manager, this.profile.editHints ? PROJECT_MODEL_TOOLS : TASK_MODEL_TOOLS),
          signal,
        ),
      ),
    );
    this.adoptedWrites.clear();
    this.pendingWrite = null;
    const byFile = this.hooks.fileByFile
      ? await this.writeFiles(code, 'edit', signal, pause)
      : null;
    const editPromptText = [editPrompt(state.request), casesEditRule(state.cases ?? [], state.cases?.length ? uncoveredParts(state.request, state.cases) : []), this.redBefore()].filter(Boolean).join('\n\n');
    const writeOnce = (prompt: string) =>
      this.limitedRun(
        code,
        {
          tools,
          system: editSystemPrompt(reviewed, this.profile, editManual),
          prompt,
          maxRounds: 24,
          writeTools: SANDBOX_MUTATION_TOOLS,
          requestConfirmation: (request) => this.decide(request, signal),
          beforeRound: pause,
          nudge: this.caseNudge(this.writeNudge('edit'), signal),
          adoptPlainAnswer: (answer) => this.adoptPlainAnswer(tools, answer, signal),
        },
        STEP_LIMITS.edit,
        signal,
      );
    const edit = byFile
      ? {
          stoppedBy: 'answer' as const,
          expired: byFile.expired,
          error: null,
          usage: byFile.usage,
          rounds: byFile.written.length,
        }
      : await this.writeTwice(writeOnce, editPromptText, signal);
    if (signal.aborted) throw new Error('Annulé.');
    if (edit.stoppedBy === 'error' && !edit.expired)
      throw new TaskStopped(`Le modèle de code a échoué : ${edit.error}`);
    if (edit.expired)
      this.host.log(
        `Modification : délai atteint (${limitText(limitFor(STEP_LIMITS.edit, code))}), on teste ce qui est écrit.`,
      );
    await this.checkpoint('Modification (plan validé)', signal);
    const baselineNotes = (state.baseline ?? []).flatMap((item) => [...item.failures, item.excerpt]);
    const hintedOnEdit = await this.applyRecalledExperience(baselineNotes);
    if (hintedOnEdit.length) await this.checkpoint('Indice d’expérience', signal);
    await this.applyRetrievedConstraints();
    if (state.diff.length === 0) {
      if (this.hooks.fileByFile) {
        const reason =
          'Le modèle n’a produit aucune modification : le gabarit seul ne prouve pas que la demande est livrée.';
        this.host.log(reason);
        step('edit', 'failed', reason);
        this.hooks.onPhase?.('edit', 'failed', reason);
        throw new TaskStopped(this.finish(step, 'failed', `Échec : ${reason}`));
      } else {
        const said = this.writeRefused
          ? `rien n’est écrit, la carte de confirmation n’a pas été acceptée. Ta copie n’a pas changé.`
          : `${modelSaid(state.model)} n’a écrit aucun fichier, même relancé. Ta copie n’a pas changé.`;
        const done = this.editTrace.join('\n') || 'aucune trace de son travail';
        state.nothingWritten = { said, done };
        step('edit', 'failed', said);
        this.hooks.onPhase?.('edit', 'failed', `${said}\n${done}`);
        throw new TaskStopped(this.finish(step, 'failed', said));
      }
    } else {
      step('edit', 'done', `${state.diff.length} fichier(s) modifié(s)`);
    }
    this.hooks.onPhase?.('edit', 'done', `${state.diff.length} fichier(s) modifié(s)`, {
      files: state.diff.map((f) => f.path),
      tokPerSec: speed(edit.usage),
      rounds: edit.rounds,
    });

    await this.scanGate(step, signal);
    let run = await this.runtimeGate(
      await this.reviewGate(
        await this.testRun('Après modification', 'test', step, signal, pause),
        signal,
      ),
      step,
      signal,
    );
    // Une preuve demandée n'est pas un test rouge : l'indice appliqué n'y est pour rien.
    if (await this.rejectInjectionIfRed(run.ok || this.green?.asked === run)) {
      run = await this.runtimeGate(
        await this.reviewGate(
          await this.testRun('Après retrait de l’indice', 'test', step, signal, pause),
          signal,
        ),
        step,
        signal,
      );
    }
    let previous = failureSignature(run.newFailures);
    let wroteNothing = false;
    /** Ce que la dernière correction a changé, et si une autre cause a déjà été demandée pour le même échec (tâche 03o). */
    let lastFix: { failures: string[]; late: string[]; changed: string[] } | null = null;
    /** Déjà trop lents avant la correction : elle ne les a pas cassés. */
    const lateIn = (one: CodeTaskRun): string[] => one.results.flatMap((result) => [...(result.setAside ?? []), ...(result.waiting ?? [])].map((failure) => `${result.suite}: ${failure}`));
    let otherCauseAsked = false;
    try {
      while (!run.ok && state.attempts < state.maxAttempts) {
        const n = (state.attempts += 1);
        addStep(`fix-${n}`, `Correction ${n}/${state.maxAttempts} : analyse des erreurs`, 'report');
        addStep(`retest-${n}`, `Tests après la correction ${n}`, 'report');
        step(`fix-${n}`, 'running', `${run.newFailures.length} échec(s) à corriger`);
        const excerpts = run.results.filter((r) => r.failures.length).map((r) => r.excerpt);
        if (this.hooks.refreshManual) {
          await this.hooks.refreshManual(run.newFailures);
        }
        const resisted = this.byMethod && lastFix ? run.newFailures.filter((failure) => lastFix!.failures.includes(failure)) : [];
        const broken = lastFix ? run.newFailures.filter((failure) => !lastFix!.failures.includes(failure) && !lastFix!.late.includes(failure) && !failure.startsWith('revue') && !failure.startsWith('Preuve')) : [];
        const tried = sameFailureRule(resisted, lastFix?.changed ?? []);
        let diagnosis = '';
        if (this.hooks.diagnose) {
          this.hooks.onPhase?.('diagnose', 'running', `${run.newFailures.length} échec(s)`);
          try {
            diagnosis = await this.hooks.diagnose(
              run.newFailures,
              excerpts,
              signal,
              this.modelTools(
                toolView(this.manager, ['dev_read_file', 'dev_search_code', 'dev_search_files', 'dev_calcul']),
                signal,
              ),
              tried,
            );
            const rejected = diagnosis.split('\n').filter((line) => line.startsWith('Piste écartée'));
            for (const line of rejected) this.host.log(line);
            this.hooks.onPhase?.('diagnose', 'done', [diagnosis.split('\n')[0], ...rejected].join(' · '));
          } catch (error) {
            if (signal.aborted) throw error;
            this.hooks.onPhase?.(
              'diagnose',
              'failed',
              error instanceof Error ? error.message : String(error),
            );
          }
        }
        this.hooks.onPhase?.('fix', 'running', `correction ${n} sur ${state.maxAttempts}`);
        const beforeFix = await this.sandbox!.diff(signal);
        this.quickSame = null;
        symbolCtx = await this.resolveEditSymbolContext(reviewed, state.request, signal);
        reviewed = this.applySymbolPlan(reviewed, symbolCtx);
        this.reviewed = reviewed;
        symbolManual = symbolCtx.block;
        const fixManual = [this.manualText(), symbolManual].filter(Boolean).join('\n\n');
        const fixByFile = this.hooks.fileByFile
          ? await this.writeFiles(code, 'fix', signal, pause, {
              failures: run.newFailures,
              excerpts,
              diagnosis,
            })
          : null;
        const fix = fixByFile
          ? {
              stoppedBy: 'answer' as const,
              expired: fixByFile.expired,
              error: null,
              usage: fixByFile.usage,
              rounds: fixByFile.written.length,
              calls: fixByFile.written.map((path) => ({
                name: 'dev_write_file',
                arguments: { path },
              })),
            }
          : await this.limitedRun(
              code,
              {
                tools,
                system: fixSystemPrompt(reviewed, n, state.maxAttempts, this.profile, fixManual),
                prompt: `Demande d’origine, qui passe avant l’avis de la revue :\n${state.request.trim()}\n\n${wroteNothing ? 'À la correction d’avant, tu n’as modifié aucun fichier. Lis ce qu’il faut en peu d’appels, puis écris la correction avec un outil d’écriture.\n\n' : ''}${fixPrompt(run.newFailures, excerpts, fixManual)}${diagnosis ? `\n\nPiste du débogueur (à vérifier, elle peut se tromper) :\n${diagnosis}` : ''}${tried ? `\n\n${tried}` : ''}${this.byMethod ? `\n\n${[fixCasesRule(state.cases ?? [], broken), FIX_METHOD].filter(Boolean).join('\n\n')}` : ''}`,
                // Les essais immédiats et les calculs prennent des tours de plus.
                maxRounds: this.byMethod ? 24 : 16,
                writeTools: SANDBOX_MUTATION_TOOLS,
                requestConfirmation: (request) => this.decide(request, signal),
                beforeRound: pause,
                nudge: this.quickCheck(run, this.writeNudge('fix'), signal),
                adoptPlainAnswer: (answer) => this.adoptPlainAnswer(tools, answer, signal),
              },
              STEP_LIMITS.fix,
              signal,
            );
        if (signal.aborted) throw new Error('Annulé.');
        await this.removeProbes(signal);
        if (fix.stoppedBy === 'error' && !fix.expired) {
          this.hooks.onPhase?.('fix', 'failed', fix.error ?? 'erreur du modèle');
          if (this.green) break;
          throw new TaskStopped(`Le modèle de code a échoué : ${fix.error}`);
        }
        await this.checkpoint(`Correction ${n}`, signal);
        const hinted = await this.applyRecalledExperience([...run.newFailures, ...excerpts]);
        if (hinted.length) await this.checkpoint('Indice d’expérience', signal);
        await this.applyRetrievedConstraints();
        // Rien d'écrit : les tests et la revue rediraient la même chose (tâche 03l). Un gabarit garde son repli.
        if (!this.hooks.fileByFile && (await this.sandbox!.diff(signal)) === beforeFix) {
          const nothing = 'aucun fichier n’a changé, les tests ne sont pas relancés';
          this.hooks.onPhase?.('fix', 'failed', nothing);
          step(`fix-${n}`, 'failed', nothing);
          step(`retest-${n}`, 'skipped');
          this.host.log(`Correction ${n} : ${nothing}.`);
          if (this.green) break;
          if (wroteNothing || n >= state.maxAttempts) {
            state.repeatedFailure = { attempt: n, failures: run.newFailures.slice(0, 20), unused: state.maxAttempts - n };
            throw new TaskStopped(
              this.finish(step, 'failed', `Arrêt net : la correction ${n} n’a changé aucun fichier. Reste à corriger : ${run.newFailures.slice(0, 2).join(' ; ')}.`),
            );
          }
          wroteNothing = true;
          continue;
        }
        wroteNothing = false;
        // L'essai relancé seul donne les mêmes valeurs qu'avant : ce n'est pas une correction, la série complète le redirait (tâche 03s).
        if (this.quickSame !== null && this.quickSame === diffCode(await this.sandbox!.diff(signal))) {
          const nothing = 'aucun résultat n’a changé, vu en relançant l’essai seul';
          this.hooks.onPhase?.('fix', 'failed', nothing);
          step(`fix-${n}`, 'failed', nothing);
          step(`retest-${n}`, 'skipped');
          this.host.log(`Correction ${n} : ${nothing}.`);
          if (otherCauseAsked || n >= state.maxAttempts) {
            state.repeatedFailure = { attempt: n, failures: run.newFailures.slice(0, 20), unused: state.maxAttempts - n };
            throw new TaskStopped(this.finish(step, 'failed', `Arrêt net : la correction ${n} n’a changé aucun résultat. Reste à corriger : ${run.newFailures.slice(0, 2).join(' ; ')}.`));
          }
          otherCauseAsked = true;
          lastFix = { failures: run.newFailures, late: lateIn(run), changed: changedSince(beforeFix, await this.sandbox!.diff(signal)) };
          continue;
        }
        lastFix = { failures: run.newFailures, late: lateIn(run), changed: changedSince(beforeFix, await this.sandbox!.diff(signal)) };
        this.hooks.onPhase?.('fix', 'done', `${fix.calls.length} action(s)`, {
          files: state.diff.map((f) => f.path),
          tokPerSec: speed(fix.usage),
          rounds: fix.rounds,
        });
        step(
          `fix-${n}`,
          'done',
          fix.calls.length ? `${fix.calls.length} action(s)` : 'aucune action',
        );
        await this.scanGate(step, signal);
        run = await this.runtimeGate(
          await this.reviewGate(
            await this.testRun(`Correction ${n}`, `retest-${n}`, step, signal, pause),
            signal,
          ),
          step,
          signal,
        );
        if (await this.rejectInjectionIfRed(run.ok || this.green?.asked === run)) {
          run = await this.runtimeGate(
            await this.reviewGate(
              await this.testRun(`Correction ${n}, indice retiré`, `retest-${n}`, step, signal, pause),
              signal,
            ),
            step,
            signal,
          );
        }
        const current = failureSignature(run.newFailures);
        if (!run.ok && current === previous && n < state.maxAttempts) {
          if (this.green) break;
          // Le même échec deux fois : une seule fois, on demande une autre cause. Ensuite, arrêt net comme avant.
          if (this.byMethod && !otherCauseAsked) {
            otherCauseAsked = true;
            this.host.log(`Correction ${n} : même échec qu’avant, une autre cause est demandée.`);
            continue;
          }
          const launchFailure = run.newFailures.some((failure) =>
            failure.startsWith('Lancement réel du projet :'),
          );
          const rescued = launchFailure
            ? run
            : await this.templateRescue(step, signal, pause, run);
          if (!rescued.ok) {
            state.repeatedFailure = {
              attempt: n,
              failures: run.newFailures.slice(0, 20),
              unused: state.maxAttempts - n,
            };
            this.hooks.onPhase?.('fix', 'failed', 'même échec qu’avant la correction : arrêt');
            const reason = `Arrêt net : la correction ${n} reproduit exactement le même échec que la série précédente (${run.newFailures.length} échec(s) identique(s) : ${run.newFailures.slice(0, 2).join(' ; ')}). ${state.repeatedFailure.unused ? `Les ${state.repeatedFailure.unused} correction(s) restante(s) ne sont pas tentées : le modèle tourne en rond.` : 'Le modèle tourne en rond.'}`;
            throw new TaskStopped(this.finish(step, 'failed', reason));
          }
          run = rescued;
          previous = failureSignature(run.newFailures);
          continue;
        }
        previous = current;
      }
    } catch (error) {
      // La reprise s'arrête en route (accord refusé, écriture impossible) : la correction verte reste proposée.
      if (!this.green || signal.aborted || error instanceof SandboxNotRestored) throw error;
      this.host.log(`Reprise arrêtée : ${error instanceof Error ? error.message : String(error)}`);
      run.ok = false;
    }
    if (!run.ok && this.green) run = await this.backToGreen(step, signal);
    if (run.ok) await this.checkpoint('Livraison', signal);
    this.controlled.clear();
    if (run.ok) {
      try {
        await this.breakOnPurpose(signal);
      } catch (error) {
        // Un contrôle de plus qui rate ne change pas une série verte ; du code cassé resté en place, si.
        if (error instanceof SandboxNotRestored) throw error;
        this.host.log(`Contrôle des essais non fait : ${error instanceof Error ? error.message : String(error)}`);
      }
      if (signal.aborted) throw new Error('Annulé.');
    }
    const message = this.finish(step, run.ok ? 'success' : 'failed');
    if (!run.ok) throw new TaskStopped(message);
    return message;
  }
}

function readJson(path: string): object {
  try {
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** Les lignes ajoutées à ces fichiers, d'après le diff. */
function addedTo(diff: CodeTaskState['diff'], paths: readonly string[]): string {
  return diff
    .filter((file) => paths.includes(file.path))
    .flatMap((file) => file.hunks.flatMap((hunk) => hunk.lines.filter((line) => line.kind === 'add').map((line) => line.text)))
    .join('\n');
}

function siblingTestPaths(rel: string): string[] {
  const slash = rel.lastIndexOf('/');
  const dot = rel.lastIndexOf('.');
  if (dot <= slash) return [];
  const stem = rel.slice(0, dot);
  const ext = rel.slice(dot);
  return [`${stem}.test${ext}`, `${stem}.spec${ext}`];
}
