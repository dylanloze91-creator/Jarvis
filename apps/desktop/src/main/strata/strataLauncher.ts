/**
 * Second temps de la tâche 05d : Jarvis lance Strata, le surveille et l'arrête lui-même.
 *
 * Strata est un **enfant** de Jarvis : son serveur est lancé directement (l'exécutable Python de Strata, des arguments
 * fixes, aucun interpréteur de commandes), relié à Jarvis par un tuyau (`--owner-fd 0`). Jarvis sait donc exactement
 * lequel est le sien, l'arrête tout de suite, et un Jarvis tué brutalement n'en laisse pas derrière lui : Strata
 * s'arrête quand le tuyau se ferme. Il démarre sans charger le modèle (`--lazy`) : la carte n'est prise qu'à la première
 * demande. Rien n'est installé ni téléchargé.
 *
 * Le fichier de configuration (`config`) est celui que `strata launch` a écrit une fois : taille du contexte, carte,
 * rien gardé sur le disque. Jarvis ne le modifie pas.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

// Strata ne tourne que sous Windows : ses chemins se composent à la façon de Windows, où que tourne l'essai.
const { join } = win32;
import type { Settings } from '@jarvis/core';

type StrataSettings = NonNullable<Settings['strata']>;

/** Mémoire vive que Strata prend une fois Qwen 4 chargé (mesuré le 28 décembre : 23,6 Go), arrondie au-dessus. */
export const STRATA_RAM_BYTES = 24 * 1024 ** 3;
/** Ce qui doit rester libre une fois Strata chargé (carte 05d). */
export const FREE_RAM_BYTES = 8 * 1024 ** 3;

/** Un chemin de ce PC, sans guillemet ni signe qu'un interpréteur lirait. */
const LOCAL_PATH = /^[a-z]:\\[^"'<>|&^%`\r\n*?]{1,250}$/i;

export interface StrataLaunchPlan {
  python: string;
  cwd: string;
  args: string[];
  env: Record<string, string>;
  /** Deux plans de même clé lancent le même Strata. */
  key: string;
}

/** Jarvis lance-t-il Strata lui-même ? `null` : non (lancé à la main). Une valeur refusée : la phrase qui le dit. */
export function strataLaunchPlan(strata: StrataSettings | undefined, port: number): StrataLaunchPlan | { error: string } | null {
  if (!strata?.dossier?.trim()) return null;
  const dossier = strata.dossier.trim();
  const config = strata.config?.trim() ?? '';
  const composants = strata.composants?.trim() ?? '';
  if (composants && !LOCAL_PATH.test(composants)) return { error: 'Le dossier des composants de Strata n’est pas un chemin de ce PC : je ne lance pas Strata.' };
  if (!config) return { error: 'Il manque le fichier de configuration de Strata (réglage « config ») : je ne lance pas Strata.' };
  if (!LOCAL_PATH.test(dossier) || !LOCAL_PATH.test(config) || !/\.json$/i.test(config))
    return { error: 'Le dossier de Strata ou son fichier de configuration n’est pas un chemin de ce PC : je ne lance pas Strata.' };
  return {
    python: join(dossier, 'python', 'python.exe'),
    cwd: dossier,
    // `--host` fixé ici : quoi que dise la configuration, Strata n'écoute que sur ce PC.
    args: [join(dossier, 'serve', 'server.py'), '--engine', 'strata', '--config', config, '--host', '127.0.0.1', '--port', String(port), '--owner-fd', '0', '--lazy', '--offline'],
    env: {
      ...(composants ? { STRATA_COMPONENTS_DIR: composants } : {}),
      // Jamais de mise à jour ni de téléchargement tout seul, rien d'ajouté au PATH.
      STRATA_OFFLINE: '1',
      STRATA_UPDATE_CHECK: '0',
      STRATA_NO_AUTO_UPDATE: '1',
      STRATA_NO_PATH: '1',
      CUDA_DEVICE_ORDER: 'PCI_BUS_ID',
      PYTHONUTF8: '1',
    },
    key: JSON.stringify([dossier, config, port, composants]),
  };
}

export interface StrataProcessDeps {
  spawnServer?: (plan: StrataLaunchPlan) => ChildProcess;
  exists?: (path: string) => boolean;
  killTree?: (pid: number) => Promise<void>;
  log?: (line: string) => void;
}

function defaultSpawn(plan: StrataLaunchPlan): ChildProcess {
  // L'entrée est le tuyau qui relie Strata à Jarvis : fermé, Strata s'arrête. Sa sortie n'est pas lue (il a son journal).
  // Strata exige d'un serveur « tenu par un autre programme » une clé tirée au hasard pour ce lancement ; elle n'est écrite nulle part.
  const env = { ...process.env, ...plan.env, STRATA_OWNER_ATTEST_KEY: randomBytes(32).toString('hex') };
  return spawn(plan.python, plan.args, { cwd: plan.cwd, env, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
}

async function defaultKillTree(pid: number): Promise<void> {
  if (process.platform !== 'win32') return void process.kill(pid, 'SIGKILL');
  await new Promise<void>((resolve) => {
    const kill = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    kill.on('error', () => resolve());
    kill.on('exit', () => resolve());
  });
}

/** Le Strata de Jarvis : un processus enfant, et rien d'autre. Un Strata lancé à la main n'est jamais ici. */
export class StrataProcess {
  private child: ChildProcess | null = null;
  private key = '';
  private lastLine = '';

  constructor(private readonly deps: StrataProcessDeps = {}) {}

  /** Le Strata de Jarvis tourne, lancé avec ce plan (ou n'importe lequel). */
  running(plan?: StrataLaunchPlan): boolean {
    return this.child !== null && this.child.exitCode === null && (!plan || plan.key === this.key);
  }

  /** Dernière ligne écrite par un Strata qui s'est arrêté : pour le journal, jamais pour l'utilisateur. */
  why(): string {
    return this.lastLine;
  }

  /** Lance Strata. Rend `null`, ou la phrase qui dit pourquoi il n'est pas lancé. */
  start(plan: StrataLaunchPlan): string | null {
    if (this.running(plan)) return null;
    const exists = this.deps.exists ?? existsSync;
    if (!exists(plan.python) || !exists(plan.args[0]!) || !exists(plan.args[4]!)) return 'Strata ou son fichier de configuration n’est pas à l’endroit indiqué : je ne peux pas le lancer.';
    let child: ChildProcess;
    try {
      child = (this.deps.spawnServer ?? defaultSpawn)(plan);
    } catch {
      return 'Strata n’a pas pu être lancé.';
    }
    this.child = child;
    this.key = plan.key;
    this.lastLine = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      this.lastLine = (chunk.toString('utf8').trim().split(/\r?\n/).at(-1) ?? this.lastLine).slice(0, 200);
    });
    child.stdin?.on('error', () => undefined);
    const gone = (): void => {
      if (this.child === child) this.child = null;
    };
    child.on('error', gone);
    child.on('exit', gone);
    this.deps.log?.('[strata] je lance Strata (sans charger la tête : il le fera à la première demande).');
    return null;
  }

  /** Arrête le Strata de Jarvis, tout de suite, lui et ses moteurs. Sans effet s'il n'y en a pas. Ne lève jamais. */
  async stop(): Promise<void> {
    const child = this.child;
    this.child = null;
    if (!child || child.exitCode !== null) return;
    // La carte doit être libre tout de suite : pas d'arrêt en douceur.
    if (child.pid) await (this.deps.killTree ?? defaultKillTree)(child.pid).catch(() => undefined);
    try {
      child.stdin?.end();
      child.kill();
    } catch {
      // déjà parti
    }
    this.deps.log?.('[strata] Strata est arrêté.');
  }
}
