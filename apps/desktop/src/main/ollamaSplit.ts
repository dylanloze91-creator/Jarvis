/**
 * Une carte graphique par modèle (22 décembre 2026, réglage `orchestra.cartes: 'separees'`, absent =
 * comme avant). Jarvis lance **ses** deux serveurs Ollama, en boucle locale : le cerveau qui parle
 * sur une carte (port 11435), Qwen 4 seul sur l'autre (port 11436). Le serveur Ollama de
 * l'utilisateur (11434) n'est ni modifié, ni arrêté, ni redémarré, et ses variables ne changent pas :
 * les variables ci-dessous ne sont données qu'aux deux processus lancés ici.
 *
 * Tant que les deux serveurs ne répondent pas (ou si l'un s'arrête), `urlFor` rend `null` : la
 * discussion passe par le serveur habituel, comme avant. Les deux serveurs sont arrêtés (toute leur
 * arborescence) quand le réglage est coupé et à la fermeture de Jarvis.
 *
 * Qui va où : `planGpuSplit` (cœur). Le cerveau qui parle (et les équipes : le plus gros de leurs
 * modèles, `talkingModels`) prend la petite carte s'il y tient en entier (taille du fichier lue
 * dans la liste des modèles d'Ollama), sinon la grande. Changer de cerveau ou le modèle d'une
 * équipe dans les réglages peut donc changer le partage : les deux serveurs sont alors relancés.
 *
 * Jarvis tué brutalement : ses deux serveurs lui survivent. Leurs numéros de processus sont notés
 * dans un petit fichier (`stateFile`) ; au lancement suivant, un processus noté qui existe encore et
 * qui est bien un `ollama` est arrêté avant de repartir. Un serveur que Jarvis n'a pas noté n'est
 * jamais arrêté (un autre Jarvis ouvert, un essai de l'utilisateur) : le port est dit « déjà pris ».
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  GPU_LIST_ARGS,
  describeGpuSplit,
  gpuSplitWanted,
  parseGpuCards,
  planGpuSplit,
  splitServerEnv,
  splitServerUrl,
  talkingModels,
  type GpuSplitPlan,
  type ModelServerRole,
  type Settings,
} from '@jarvis/core';
import { run } from './tools/platform/exec.js';

export type OllamaSplitState = 'coupe' | 'demarrage' | 'pret' | 'indisponible';

export interface OllamaSplitStatus {
  /** Le réglage le demande. */
  wanted: boolean;
  state: OllamaSplitState;
  /** Phrase française pour les réglages. */
  detail: string;
}

export interface OllamaSplitDeps {
  getSettings: () => Pick<Settings, 'provider' | 'orchestra'>;
  /** Sortie de `nvidia-smi` (liste des cartes). Essais : remplacée. */
  listGpus?: () => Promise<string>;
  /**
   * Taille du fichier d'un modèle installé (octets), `null` si inconnue. Absent : lue dans la liste
   * des modèles du serveur habituel (`mainUrl`, lecture seule).
   */
  modelBytes?: (model: string) => Promise<number | null>;
  /** Adresse du serveur Ollama habituel (celui de l'utilisateur). Absent : `http://127.0.0.1:11434`. */
  mainUrl?: () => string;
  /** Lance `ollama serve` avec ces variables en plus. Essais : remplacé. */
  spawnServer?: (env: Record<string, string>) => ChildProcess;
  killTree?: (pid: number) => Promise<void>;
  /** Nom du programme d'un processus encore en vie (`ollama.exe`), sinon `null`. Essais : remplacé. */
  processName?: (pid: number) => Promise<string | null>;
  /** Où noter les numéros de processus des serveurs lancés. Absent : rien n'est noté. */
  stateFile?: () => string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
  /** Ports des deux serveurs. Absent : ceux de la Live (`SPLIT_SERVER_PORTS`). */
  ports?: Readonly<Record<ModelServerRole, number>>;
  /**
   * Jarvis d'essai : si les deux serveurs de la Live répondent déjà, s'en servir au lieu d'en lancer
   * deux autres (les mêmes modèles chargés deux fois ne tiendraient pas). Ils ne sont jamais arrêtés d'ici.
   */
  shareLive?: boolean;
  /** Temps laissé aux deux serveurs pour répondre. Absent : 30 s. */
  startTimeoutMs?: number;
}

const ROLES: readonly ModelServerRole[] = ['parole', 'tete'];
const START_TIMEOUT_MS = 30_000;
const FALLBACK = 'un seul serveur de modèles, comme avant';

export class OllamaSplit {
  private children: Partial<Record<ModelServerRole, ChildProcess>> = {};
  private state: OllamaSplitState = 'coupe';
  private detail = '';
  /** Partage en place (identifiants des deux cartes), pour voir qu'un changement de cerveau le déplace. */
  private planKey = '';
  /** Le modèle qui parle tient seul sur la petite carte : il ne gêne pas un jeu. */
  private talkOnSmall = false;
  private stopping = false;
  /** Les serveurs utilisés sont ceux de la Live (`shareLive`). */
  private shared = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly deps: OllamaSplitDeps) {}

  private url(role: ModelServerRole): string {
    return splitServerUrl(role, this.shared ? undefined : this.deps.ports);
  }

  /** Les serveurs utilisés appartiennent à la Live : leurs modèles ne sont pas à libérer d'ici. */
  borrowed(): boolean {
    return this.shared;
  }

  /** Adresse du serveur de ce rôle, seulement quand les deux serveurs sont prêts. */
  urlFor(role: ModelServerRole): string | null {
    return this.state === 'pret' ? this.url(role) : null;
  }

  /** Vrai si le modèle qui parle est, en entier, sur la petite carte. */
  talkOnSmallCard(): boolean {
    return this.state === 'pret' && this.talkOnSmall;
  }

  /** Les deux serveurs de Jarvis quand ils sont prêts (décharger avant une image, libérer au repos). */
  servers(): { parole: string; tete: string } | null {
    return this.state === 'pret' ? { parole: this.url('parole'), tete: this.url('tete') } : null;
  }

  status(): OllamaSplitStatus {
    const wanted = gpuSplitWanted(this.deps.getSettings());
    const detail =
      this.state === 'coupe'
        ? 'Un seul serveur de modèles, comme avant.'
        : this.state === 'demarrage'
          ? 'Je démarre les deux serveurs de modèles…'
          : this.detail;
    return { wanted, state: this.state, detail };
  }

  /**
   * Met les serveurs en accord avec le réglage : appelé au démarrage et après chaque enregistrement
   * des réglages. Un appel à la fois ; un échec précédent est réessayé.
   */
  sync(): Promise<void> {
    const next = this.queue.then(() => this.apply());
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Fermeture de Jarvis : arrête les deux serveurs. */
  stop(): Promise<void> {
    const next = this.queue.then(() => this.shutdown('coupe', ''));
    this.queue = next.catch(() => undefined);
    return next;
  }

  private log(line: string): void {
    this.deps.log?.(`[cartes] ${line}`);
  }

  private async apply(): Promise<void> {
    if (!gpuSplitWanted(this.deps.getSettings())) {
      if (this.state !== 'coupe') await this.shutdown('coupe', '');
      return;
    }
    if (this.deps.shareLive && (this.state !== 'pret' || this.shared)) {
      const doFetch = this.deps.fetchImpl ?? fetch;
      const live = await Promise.all(ROLES.map((role) => answers(doFetch, splitServerUrl(role))));
      if (live.every(Boolean)) {
        this.shared = true;
        this.state = 'pret';
        this.detail = 'Les deux serveurs de modèles de la Live sont utilisés.';
        const live = await this.wantedPlan(this.url('parole'));
        this.talkOnSmall = !('error' in live) && live.plan.brainOnSmall;
        return;
      }
      if (this.shared) await this.shutdown('coupe', '');
    }
    // Serveurs déjà lancés : la taille du cerveau se lit chez eux (l'Ollama habituel peut être éteint).
    const wanted = await this.wantedPlan(this.state === 'pret' ? this.url('parole') : undefined);
    if (this.state === 'pret') {
      // Même partage, ou taille illisible à l'instant : rien ne bouge. Le cerveau a changé de taille :
      // les serveurs changent de carte.
      if ('error' in wanted || wanted.sizeUnknown || keyOf(wanted.plan) === this.planKey) return;
      this.log('le cerveau qui parle a changé : les deux serveurs de modèles changent de carte.');
      await this.shutdown('coupe', '');
    }
    if ('error' in wanted) return this.fail(wanted.error);
    await this.start(wanted.plan);
    // Taille du cerveau inconnue au lancement (l'Ollama habituel pas encore démarré) : elle se lit
    // maintenant sur un des serveurs de Jarvis. Si elle change le partage, on relance une fois.
    if (wanted.sizeUnknown && this.state === 'pret') {
      const again = await this.wantedPlan(this.url('parole'));
      if (!('error' in again) && !again.sizeUnknown && keyOf(again.plan) !== this.planKey) {
        this.log('taille du cerveau qui parle connue : les deux serveurs de modèles changent de carte.');
        await this.shutdown('coupe', '');
        await this.start(again.plan);
      }
    }
  }

  /** Le partage voulu avec les cartes et le cerveau du moment, ou la raison pour laquelle il est impossible. */
  private async wantedPlan(sizesFrom?: string): Promise<{ plan: GpuSplitPlan; sizeUnknown: boolean } | { error: string }> {
    let listed = '';
    try {
      listed = await (this.deps.listGpus ?? defaultListGpus)();
    } catch {
      return { error: `Je n’ai pas pu lire la liste des cartes graphiques (nvidia-smi) : ${FALLBACK}.` };
    }
    const cards = parseGpuCards(listed);
    // Taille du cerveau qui parle : 0 = aucun (Qwen 4 cerveau de tout), null = inconnue (la grande carte pour lui).
    const talking = talkingModels(this.deps.getSettings().orchestra);
    let brainBytes: number | null = 0;
    if (talking.length) {
      const read =
        this.deps.modelBytes ??
        ((model: string) => defaultModelBytes(sizesFrom ?? this.deps.mainUrl?.() ?? '', model, this.deps.fetchImpl ?? fetch));
      const sizes = await Promise.all(talking.map((model) => read(model).catch(() => null)));
      brainBytes = sizes.some((size) => size === null) ? null : Math.max(...(sizes as number[]));
    }
    const plan = planGpuSplit(cards, brainBytes);
    if (!plan) return { error: `Il faut deux cartes graphiques NVIDIA, j’en vois ${cards.length} : ${FALLBACK}.` };
    return { plan, sizeUnknown: brainBytes === null };
  }

  private async start(plan: GpuSplitPlan): Promise<void> {
    this.state = 'demarrage';
    this.detail = '';
    const doFetch = this.deps.fetchImpl ?? fetch;
    const sleep = this.deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

    // Des serveurs restés d'un Jarvis tué brutalement : arrêtés s'ils sont bien les nôtres.
    if (await this.stopLeftovers()) await sleep(500);

    // Un port encore pris : on ne sait pas par quoi (un autre Jarvis ouvert ?). On n'y touche pas.
    for (const role of ROLES) {
      if (await answers(doFetch, this.url(role))) {
        const port = new URL(this.url(role)).port;
        return this.fail(`Le port ${port} est déjà pris par un autre programme (un autre Jarvis ouvert ?) : ${FALLBACK}.`);
      }
    }

    const stderr: Partial<Record<ModelServerRole, string>> = {};
    // Programme introuvable : Node le dit par un événement « error », après coup, sans rien lever.
    let notLaunched = false;
    try {
      for (const role of ROLES) {
        const child = (this.deps.spawnServer ?? defaultSpawnServer)(splitServerEnv(plan[role], role, this.deps.ports));
        this.children[role] = child;
        child.stderr?.on('data', (chunk: Buffer) => {
          stderr[role] = `${stderr[role] ?? ''}${chunk.toString('utf8')}`.slice(-600);
        });
        child.on('error', () => {
          notLaunched = true;
          if (this.children[role] === child) delete this.children[role];
        });
        child.on('exit', (code) => {
          if (this.children[role] !== child) return;
          delete this.children[role];
          // Pendant le démarrage, la boucle d'attente ci-dessous le voit ; ensuite, retour au serveur habituel.
          if (this.stopping || this.state !== 'pret') return;
          this.log(`le serveur de modèles « ${role} » s’est arrêté (code ${code ?? '?'}) : retour au serveur habituel.`);
          const detail = `Un des deux serveurs de modèles s’est arrêté : ${FALLBACK}. Enregistre les réglages pour réessayer.`;
          this.state = 'indisponible';
          this.detail = detail;
          this.queue = this.queue
            .then(() => (this.state === 'indisponible' ? this.shutdown('indisponible', detail) : undefined))
            .catch(() => undefined);
        });
      }
    } catch {
      return this.fail(`Je n’ai pas pu lancer Ollama (programme introuvable ?) : ${FALLBACK}.`);
    }
    await this.noteServers();

    const deadline = Date.now() + (this.deps.startTimeoutMs ?? START_TIMEOUT_MS);
    for (;;) {
      const gone = ROLES.find((role) => !this.children[role] || this.children[role]?.exitCode !== null);
      if (gone && notLaunched) return this.fail(`Je n’ai pas pu lancer Ollama (programme introuvable ?) : ${FALLBACK}.`);
      if (gone) {
        const why = (stderr[gone] ?? '').trim().split(/\r?\n/).at(-1) ?? '';
        this.log(`le serveur « ${gone} » n’a pas démarré. ${why}`);
        return this.fail(`Un des deux serveurs de modèles n’a pas démarré : ${FALLBACK}.`);
      }
      const ready = await Promise.all(ROLES.map((role) => answers(doFetch, this.url(role))));
      if (ready.every(Boolean)) break;
      if (Date.now() > deadline) return this.fail(`Les deux serveurs de modèles n’ont pas répondu à temps : ${FALLBACK}.`);
      await sleep(300);
    }
    this.state = 'pret';
    this.planKey = keyOf(plan);
    this.talkOnSmall = plan.brainOnSmall;
    this.detail = describeGpuSplit(plan);
    this.log(`deux serveurs de modèles prêts. ${this.detail}`);
  }

  private async fail(detail: string): Promise<void> {
    this.log(detail);
    await this.shutdown('indisponible', detail);
  }

  /** Arrête les serveurs lancés ici (toute leur arborescence : le serveur et ses moteurs). */
  private async shutdown(state: OllamaSplitState, detail: string): Promise<void> {
    this.stopping = true;
    const children = Object.values(this.children).filter((child): child is ChildProcess => Boolean(child));
    this.children = {};
    try {
      for (const child of children) {
        if (child.exitCode !== null || !child.pid) continue;
        try {
          await (this.deps.killTree ?? defaultKillTree)(child.pid);
        } catch {
          try {
            child.kill('SIGKILL');
          } catch {
            // déjà parti
          }
        }
      }
      if (children.length) await this.forgetServers();
    } finally {
      this.stopping = false;
      this.shared = false;
      this.state = state;
      this.detail = detail;
    }
  }

  private async noteServers(): Promise<void> {
    const file = this.deps.stateFile?.();
    if (!file) return;
    const pids = Object.values(this.children).flatMap((child) => (child?.pid ? [child.pid] : []));
    try {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify({ pids }), 'utf8');
    } catch {
      // Sans ce fichier, un serveur resté après un arrêt brutal ne sera pas reconnu : le port sera dit « pris ».
    }
  }

  private async forgetServers(): Promise<void> {
    const file = this.deps.stateFile?.();
    if (!file) return;
    await rm(file, { force: true }).catch(() => undefined);
  }

  /** Arrête les serveurs notés par un lancement précédent, s'ils existent encore et sont bien des `ollama`. */
  private async stopLeftovers(): Promise<boolean> {
    const file = this.deps.stateFile?.();
    if (!file) return false;
    let pids: number[] = [];
    try {
      const parsed = JSON.parse(await readFile(file, 'utf8')) as { pids?: unknown };
      if (Array.isArray(parsed.pids)) pids = parsed.pids.filter((pid): pid is number => Number.isInteger(pid) && pid > 0);
    } catch {
      return false;
    }
    let stopped = false;
    for (const pid of pids.slice(0, 4)) {
      const name = await (this.deps.processName ?? defaultProcessName)(pid).catch(() => null);
      if (!name || !/^ollama(\.exe)?$/i.test(name)) continue;
      try {
        await (this.deps.killTree ?? defaultKillTree)(pid);
        stopped = true;
        this.log(`un serveur de modèles resté d’un lancement précédent (processus ${pid}) est arrêté.`);
      } catch {
        // Il restera sur son port : dit « déjà pris » juste après.
      }
    }
    await this.forgetServers();
    return stopped;
  }
}

function keyOf(plan: GpuSplitPlan): string {
  return `${plan.parole.uuid}|${plan.tete.uuid}`;
}

/** Taille du fichier d'un modèle, lue dans la liste des modèles installés (`/api/tags`). */
async function defaultModelBytes(baseUrl: string, model: string, doFetch: typeof fetch): Promise<number | null> {
  const root = (baseUrl.trim() || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  try {
    const response = await doFetch(`${root}/api/tags`, { signal: AbortSignal.timeout(3_000) });
    if (!response.ok) return null;
    const body = (await response.json()) as { models?: Array<{ name?: string; model?: string; size?: number }> };
    const wanted = model.includes(':') ? model : `${model}:latest`;
    const found = (body.models ?? []).find((entry) => entry.name === wanted || entry.model === wanted || entry.name === model);
    return typeof found?.size === 'number' && found.size > 0 ? found.size : null;
  } catch {
    return null;
  }
}

async function answers(doFetch: typeof fetch, url: string): Promise<boolean> {
  try {
    const response = await doFetch(`${url}/api/version`, { signal: AbortSignal.timeout(1_500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function defaultListGpus(): Promise<string> {
  const result = await run('nvidia-smi', [...GPU_LIST_ARGS], { timeoutMs: 5_000 });
  if (result.code !== 0) throw new Error(result.stderr || `nvidia-smi code ${result.code}`);
  return result.stdout;
}

function defaultSpawnServer(env: Record<string, string>): ChildProcess {
  // Sans shell, arguments fixes ; l'environnement de Jarvis plus les trois variables du serveur.
  return spawn('ollama', ['serve'], { env: { ...process.env, ...env }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
}

async function defaultKillTree(pid: number): Promise<void> {
  if (process.platform === 'win32') {
    const result = await run('taskkill', ['/PID', String(pid), '/T', '/F'], { timeoutMs: 15_000 });
    if (result.code !== 0) throw new Error(result.stderr || result.stdout || `taskkill code ${result.code}`);
    return;
  }
  process.kill(pid, 'SIGTERM');
}

/** Nom du programme d'un processus en vie (Windows : `tasklist`, arguments fixes et un numéro). */
async function defaultProcessName(pid: number): Promise<string | null> {
  if (process.platform !== 'win32') return null;
  const result = await run('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { timeoutMs: 5_000 });
  if (result.code !== 0) return null;
  const match = /^"([^"]+)"/.exec(result.stdout.trim());
  return match?.[1] ?? null;
}
