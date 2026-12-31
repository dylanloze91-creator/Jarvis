import { sceneDeveloppement } from './developpementSample';
import {
  JARVIS_DEFAULT_MEMORY,
  SUGGESTED_REPO_PATH,
  buildArchitectureReport,
  classifyCommand,
  createMission,
  type DevCheck,
  type MissionState,
} from '@jarvis/core';
import type {
  AskView,
  DevStep,
  DeveloperApi,
  DeveloperState,
  ProjectView,
} from '../../../shared/developerIpc';
import { previewModelState } from './developerModelSample';
import { applyTaskScene, previewTaskState } from './developerTaskSample';
import { previewArchitectureFacts, previewLineTotal } from './developerSample';

const REPO_CHECKS: DevCheck[] = [
  { id: 'folder', label: 'Dossier', status: 'ok', detail: SUGGESTED_REPO_PATH },
  { id: 'git', label: 'Dépôt Git', status: 'ok', detail: 'Branche main, commit 9596179' },
  {
    id: 'package',
    label: 'Code de Jarvis',
    status: 'ok',
    detail: 'package.json « jarvis » et « @jarvis/desktop » trouvés.',
  },
  { id: 'version', label: 'Version', status: 'ok', detail: '0.4.23 (Jarvis installé : 0.4.23)' },
  {
    id: 'remote',
    label: 'Dépôt d’origine',
    status: 'ok',
    detail: 'github.com/dylanloze91-creator/Jarvis',
  },
  {
    id: 'dependencies',
    label: 'Dépendances',
    status: 'warn',
    detail:
      'Pas encore installées : « Installer les dépendances » lance npm ci, avec ta confirmation.',
  },
];
const ENV_CHECKS: DevCheck[] = [
  { id: 'git', label: 'Git', status: 'ok', detail: 'Git 2.47.1' },
  { id: 'node', label: 'Node.js', status: 'ok', detail: 'Node 22.14.0' },
  { id: 'npm', label: 'npm', status: 'ok', detail: 'npm 10.9.2' },
  { id: 'disk', label: 'Disque', status: 'ok', detail: '412 Go libres sur C:\\.' },
];
const ANALYSIS: Array<[string, string, string]> = [
  ['status', 'État de la copie (git status)', 'branche main, 0 fichier(s) modifié(s)'],
  ['files', 'Fichiers suivis par git', `${previewArchitectureFacts.files.length} fichiers`],
  ['lines', 'Taille du code', `${previewLineTotal} lignes de texte`],
  ['packages', 'Paquets npm', '@jarvis/desktop, jarvis, @jarvis/core'],
  ['tools', 'Outils du chat', 'registre : apps/desktop/src/main/tools/index.ts'],
  ['core', 'Agent, confirmations, réglages, IPC', 'agent : packages/core/src/agent/agent.ts'],
  ['report', 'Rapport', 'prêt'],
];

/** Exemple de question pour les captures (scène `developer-ask`) : pas une vraie réponse de modèle. */
const PREVIEW_ASK: AskView = {
  question: 'Où sont enregistrés les outils proposés au modèle du chat ?',
  model: 'exemple:modele',
  at: Date.now() - 20_000,
  durationMs: 41_000,
  rounds: 3,
  calls: 2,
  retried: false,
  checked: {
    answer:
      'Dans `apps/desktop/src/main/tools/index.ts` : `createToolManager()` enregistre chaque outil du chat.',
    files: [{ path: 'apps/desktop/src/main/tools/index.ts', exists: true }],
    citations: [
      {
        path: 'apps/desktop/src/main/tools/index.ts',
        excerpt: 'export function createToolManager(deps: ToolManagerDeps): ToolManager {',
        status: 'verified',
      },
    ],
    verified: 1,
  },
};

/** Exemple de mission pour les captures (scène `developer-mission`) : pas une vraie exécution. */
function previewMission(): MissionState {
  const now = Date.now();
  const mission = createMission({
    id: 'apercu-mission',
    projectId: 'jarvis',
    kind: 'modify',
    request: 'Ajoute un outil qui donne la version de Jarvis, avec son test.',
    skipQuestions: false,
    now: now - 600_000,
  });
  mission.status = 'task';
  mission.goal = {
    goal: 'Un outil get_jarvis_version enregistré, avec un test qui passe.',
    questions: [],
    criteria: ['aucun nouvel échec de test'],
    constraints: ['ne pas toucher au catalogue figé du chat'],
  };
  const model = 'exemple:modele';
  mission.steps = [
    {
      id: 'goal',
      actor: 'REASONER',
      label: 'Objectif, critères et questions',
      status: 'done',
      model,
      rounds: 1,
      tokPerSec: 14.2,
      startedAt: now - 590_000,
      finishedAt: now - 560_000,
      output: mission.goal,
    },
    {
      id: 'design',
      actor: 'ARCHITECT',
      label: 'Conception (lecture seule)',
      status: 'done',
      model,
      rounds: 4,
      tokPerSec: 12.8,
      files: ['apps/desktop/src/main/tools/index.ts'],
      resources: { vramBytes: 3.1e9, ramBytes: 20e9, gpuUsedMiB: 4800 },
      startedAt: now - 560_000,
      finishedAt: now - 420_000,
    },
    {
      id: 'plan-1',
      actor: 'CODER',
      label: 'Plan de modification',
      status: 'done',
      model,
      detail: '3 fichier(s)',
      startedAt: now - 420_000,
      finishedAt: now - 300_000,
    },
    {
      id: 'test-1',
      actor: 'TESTER',
      label: 'Série de tests (liste fixe, sans modèle)',
      status: 'done',
      detail: 'typecheck : OK · test-desktop : 425 réussis',
      startedAt: now - 280_000,
      finishedAt: now - 240_000,
    },
    {
      id: 'edit-1',
      actor: 'CODER',
      label: 'Modification dans la copie isolée',
      status: 'running',
      model,
      detail: 'modification dans la copie isolée',
      startedAt: now - 240_000,
    },
  ];
  return mission;
}

function previewProjects(): ProjectView[] {
  return [
    {
      id: 'jarvis',
      name: 'Jarvis',
      path: SUGGESTED_REPO_PATH,
      kind: 'jarvis',
      origin: 'jarvis',
      template: null,
      description: 'Jarvis lui-même (copie de travail des réglages).',
      ok: true,
      checks: [],
      branch: 'main',
      memory: JARVIS_DEFAULT_MEMORY,
      memoryDefault: true,
      build: {
        command: 'npm run package:win',
        artifact: 'apps\\desktop\\release\\Jarvis-Setup-0.5.3.exe',
      },
    },
    {
      id: 'photos-par-date',
      name: 'Photos par date',
      path: 'C:\\dev\\Projets\\photos-par-date',
      kind: 'node',
      origin: 'created',
      template: 'node-cli',
      description: 'Renomme les photos d’un dossier selon leur date de prise de vue.',
      ok: true,
      checks: [],
      branch: 'main',
      memory: '',
      memoryDefault: true,
      build: { command: 'npm run build', artifact: null },
    },
  ];
}

/** Pont de prévisualisation de Jarvis Développeur (captures d'écran, Vite seul). */
export function createPreviewDeveloperApi(
  scene: string | null,
  enabled: () => boolean,
): DeveloperApi {
  const listeners = new Set<(state: DeveloperState) => void>();
  const developerScene = scene?.startsWith('developer') ?? false;
  let state: DeveloperState = {
    enabled: enabled(),
    suggestedPath: SUGGESTED_REPO_PATH,
    repoPath: developerScene ? SUGGESTED_REPO_PATH : '',
    repo: developerScene
      ? { ok: true, checks: REPO_CHECKS, branch: 'main', version: '0.4.23' }
      : null,
    environment: developerScene ? { ok: true, checks: ENV_CHECKS } : null,
    task: null,
    confirmation: null,
    report: null,
    busy: false,
    notice: null,
    model: previewModelState(scene),
    ...previewTaskState(scene),
    ask: scene === 'developer-ask' ? PREVIEW_ASK : null,
    mission: scene === 'developer-mission' ? previewMission() : null,
    missions: [],
    missionsProject: 'jarvis',
    projects: developerScene ? previewProjects() : null,
    projectsRoot: 'C:\\dev\\Projets',
    dotnet: developerScene ? { sdks: ['10.0.112'], hint: null } : null,
    projectChat: null,
  };
  applyTaskScene(scene, state);
  const page = new URLSearchParams(window.location.search).get('page');
  Object.assign(state, sceneDeveloppement(scene, previewTaskState('developer-task-report').codeTask, page));
  if (scene === 'developer-pull') {
    const command =
      'ollama pull qwen3.6:35b-a3b-coding\n(23 Go à télécharger dans C:\\Users\\dex\\.ollama\\models)';
    state.busy = true;
    state.task = {
      id: 'apercu-pull',
      kind: 'pull',
      title: 'Télécharger Qwen3.6-35B-A3B (code)',
      steps: [
        {
          id: 'validated',
          label: 'Configuration validée',
          status: 'done',
          detail: 'validée à l’étape 3',
        },
        {
          id: 'confirm',
          label: 'Ta confirmation',
          status: 'running',
          detail: 'en attente de ta réponse',
        },
        { id: 'pull', label: 'Téléchargement (ollama pull)', status: 'pending' },
        { id: 'verify', label: 'Présent dans Ollama', status: 'pending' },
      ],
      startedAt: Date.now(),
      log: [],
    };
    state.confirmation = {
      requestId: 'apercu-pull',
      toolName: 'dev_pull_model',
      details: 'Télécharger le modèle de code Qwen3.6-35B-A3B (code) (23 Go).',
      command,
      forced: true,
      safety: classifyCommand(command.split('\n')[0]!),
    };
  }
  if (scene === 'developer-panel') {
    state.task = {
      id: 'apercu',
      kind: 'analyze',
      title: 'Analyser mon architecture',
      steps: ANALYSIS.map(([id, label, detail]): DevStep => ({
        id,
        label,
        status: 'done',
        detail,
      })),
      startedAt: Date.now() - 2_400,
      finishedAt: Date.now(),
      outcome: 'success',
      log: [],
      message: 'Rapport prêt.',
    };
    state.report = {
      markdown: buildArchitectureReport(previewArchitectureFacts, new Date(2026, 9, 2, 15, 4)),
      createdAt: Date.now(),
    };
  }
  if (scene === 'developer-confirm') {
    const command = `npm ci --no-audit --no-fund\n(dans ${SUGGESTED_REPO_PATH}, avec ONNXRUNTIME_NODE_INSTALL=skip)`;
    state.busy = true;
    state.task = {
      id: 'apercu-install',
      kind: 'install',
      title: 'Installer les dépendances (npm ci)',
      steps: [
        {
          id: 'environment',
          label: 'Node.js et npm',
          status: 'done',
          detail: 'Node 22.14.0, npm 10.9.2',
        },
        {
          id: 'confirm',
          label: 'Ta confirmation',
          status: 'running',
          detail: 'en attente de ta réponse',
        },
        { id: 'install', label: 'Installation (npm ci)', status: 'pending' },
        { id: 'validate', label: 'Vérification de node_modules', status: 'pending' },
      ],
      startedAt: Date.now(),
      log: [],
    };
    state.confirmation = {
      requestId: 'apercu-confirmation',
      toolName: 'dev_install_dependencies',
      details: 'Installer les dépendances de la copie de travail (npm ci, environ 1,1 Go, réseau).',
      command,
      forced: true,
      safety: classifyCommand(command.split('\n')[0]!),
    };
  }
  const set = (patch: Partial<DeveloperState>): DeveloperState => {
    state = { ...state, ...patch, enabled: enabled() };
    for (const listener of listeners) listener(state);
    return state;
  };
  return {
    status: async () => set({}),
    detect: async () =>
      set({
        repoPath: SUGGESTED_REPO_PATH,
        repo: { ok: true, checks: REPO_CHECKS, branch: 'main', version: '0.4.23' },
      }),
    validate: async (path) =>
      set({
        repoPath: path,
        repo: { ok: true, checks: REPO_CHECKS, branch: 'main', version: '0.4.23' },
      }),
    checkEnvironment: async () => set({ environment: { ok: true, checks: ENV_CHECKS } }),
    clone: async () => set({ notice: 'Aperçu : le clonage n’est pas simulé.' }),
    install: async () => set({ notice: 'Aperçu : l’installation n’est pas simulée.' }),
    analyze: async () =>
      set({
        report: {
          markdown: buildArchitectureReport(previewArchitectureFacts, new Date()),
          createdAt: Date.now(),
        },
        task: {
          id: 'apercu',
          kind: 'analyze',
          title: 'Analyser mon architecture',
          steps: ANALYSIS.map(([id, label, detail]) => ({ id, label, status: 'done', detail })),
          startedAt: Date.now(),
          finishedAt: Date.now(),
          outcome: 'success',
          log: [],
          message: 'Rapport prêt.',
        },
      }),
    cancel: async () => {
      set({ busy: false, confirmation: null });
    },
    respondConfirmation: async () => {
      set({ confirmation: null, busy: false, notice: 'Aperçu : rien n’est exécuté.' });
    },
    checkHardware: async () => set({}),
    calibrate: async () => set({ notice: 'Aperçu : l’étalonnage n’est pas simulé.' }),
    validateConfig: async () => set({ notice: 'Aperçu : la validation n’est pas simulée.' }),
    confirmExperts: async () => set({}),
    pull: async () => set({ notice: 'Aperçu : rien n’est téléchargé.' }),
    refreshOllamaModels: async () => set({ notice: 'Aperçu : liste Ollama non rafraîchie.' }),
    pullOllamaModel: async () => set({ notice: 'Aperçu : rien n’est téléchargé.' }),
    benchmark: async () => set({ notice: 'Aperçu : le banc n’est pas simulé.' }),
    startTask: async () => set({ notice: 'Aperçu : aucune tâche n’est lancée.' }),
    approvePlan: async () => set({ notice: 'Aperçu : rien n’est écrit.' }),
    rollbackTask: async () => set({ notice: 'Aperçu : aucun retour arrière.' }),
    discardTask: async () => set({ notice: 'Aperçu : rien n’est supprimé.' }),
    keepTask: async () => set({ notice: 'Aperçu : branche gardée (simulé).' }),
    listSandboxes: async () => set({}),
    cleanSandboxes: async () => set({ notice: 'Aperçu : rien n’est supprimé.' }),
    ask: async () => set({ notice: 'Aperçu : aucune question n’est envoyée au modèle.' }),
    realBenchmark: async () => set({ notice: 'Aperçu : le banc réel n’est pas simulé.' }),
    startMission: async () => set({ notice: 'Aperçu : aucune mission n’est lancée.' }),
    cancelMission: async () => set({ notice: 'Aperçu : aucune mission ne tourne.' }),
    declineMissionOffer: async () => set({ missionOffer: null }),
    answerMission: async () => set({ notice: 'Aperçu : rien n’est envoyé.' }),
    listMissions: async () => set({}),
    openMission: async () => set({}),
    resumeMission: async () => set({}),
    listProjects: async () => set({}),
    importProject: async () => set({ notice: 'Aperçu : aucun dossier n’est importé.' }),
    prepareWorkspace: async () =>
      set({
        developerBulletin: 'Aperçu : aucun espace vide n’est créé.',
      }),
    closeProject: async (id, closed) => set({ projects: state.projects?.map(({ fermeLe: _avant, ...one }) => ({ ...one, ...(_avant && one.id !== id ? { fermeLe: _avant } : {}), ...(one.id === id && closed ? { fermeLe: 1 } : {}) })) ?? null }),
    askProjectRemoval: async () => set({ suppression: sceneDeveloppement('developer-nuee-supprimer', null, null)!.suppression! }),
    answerProjectRemoval: async () => set({ suppression: null }),
    openProjectFolder: async () => set({ notice: 'Aperçu : aucun dossier n’est ouvert.' }),
    tryProject: async () => set({ notice: 'Aperçu : rien n’est lancé.' }),
    showProjectPage: async () => set({}),
    openProjectFromPc: async () => set({ notice: 'Aperçu : aucun dossier n’est ouvert.' }),
    forgetProject: async () => set({ notice: 'Aperçu : rien n’est retiré.' }),
    saveProjectMemory: async () => set({ notice: 'Aperçu : mémoire non enregistrée.' }),
    buildProject: async () => set({ notice: 'Aperçu : rien n’est construit.' }),
    openProjectChat: async () => set({}),
    // La carte « Mission proposée » se voit dans l'aperçu ; aucune réponse n'est inventée.
    sendProjectChat: async (projectId: string, request: string) => set({ missionOffer: { projectId, kind: 'modify', request } }),
    setProjectChatPreview: async () => set({}),
    compareProjectChatModels: async () => set({ notice: 'Aperçu : comparaison non simulée.' }),
    startMissionFromChat: async () => set({ notice: 'Aperçu : aucune mission n’est lancée.' }),
    applyTask: async () => set({ notice: 'Aperçu : ta copie n’est pas modifiée.' }),
    revertTask: async () => set({ notice: 'Aperçu : rien n’est annulé.' }),
    startProposal: async () => set({ notice: 'Aperçu : aucune mission n’est lancée.' }),
    pickProjectFolder: async () => ({ path: null, state: set({}) }),
    onEvent: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
