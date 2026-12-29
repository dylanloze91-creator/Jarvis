/**
 * Second temps de la tâche 05d : Jarvis lance Strata, le surveille et l'arrête lui-même.
 *
 * Il se sert du lanceur de Strata déjà installé (`strata launch … --yes --no-tui`, qui démarre le serveur puis rend la
 * main), sans passer par un interpréteur de commandes : l'exécutable Python de Strata, des arguments fixes, et les
 * valeurs des réglages vérifiées une à une. Rien n'est installé ni téléchargé (`STRATA_OFFLINE`), Strata n'écrit pas les
 * discussions sur le disque, et Jarvis n'arrête que le Strata qu'il a lancé.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { freemem } from 'node:os';
import { dirname, join } from 'node:path';
import type { Settings } from '@jarvis/core';

type StrataSettings = NonNullable<Settings['strata']>;

/** Mémoire vive que Strata prend une fois Qwen 4 chargé (mesuré le 28 décembre : 23,6 Go), arrondie au-dessus. */
export const STRATA_RAM_BYTES = 24 * 1024 ** 3;
/** Ce qui doit rester libre une fois Strata chargé (carte 05d). */
export const FREE_RAM_BYTES = 8 * 1024 ** 3;

const FAMILY = /^[a-z0-9][a-z0-9._-]{0,60}$/i;
/** Un dossier de ce PC, sans guillemet ni signe qu'un interpréteur lirait. */
const FOLDER = /^[a-z]:\\[^"'<>|&^%`\r\n*?]{1,240}$/i;
const ENV_NAME = /^(STRATA|CUDA)_[A-Z0-9_]{1,60}$/;

export interface StrataLaunchPlan {
  python: string;
  script: string;
  cwd: string;
  start: string[];
  stop: string[];
  env: Record<string, string>;
}

/** Jarvis lance-t-il Strata lui-même ? `null` : non (lancé à la main). Une valeur refusée : la phrase qui le dit. */
export function strataLaunchPlan(strata: StrataSettings | undefined, port: number): StrataLaunchPlan | { error: string } | null {
  if (!strata?.dossier?.trim()) return null;
  const dossier = strata.dossier.trim();
  const modeles = strata.modeles?.trim() ?? '';
  const famille = strata.famille?.trim() ?? '';
  if (!FOLDER.test(dossier) || !FOLDER.test(modeles)) return { error: 'Le dossier de Strata ou celui de ses modèles n’est pas un dossier de ce PC : je ne lance pas Strata.' };
  if (!FAMILY.test(famille)) return { error: 'Le nom du modèle de Strata manque ou est mal écrit : je ne lance pas Strata.' };
  const contexte = strata.contexte ?? 131_072;
  const carte = strata.carte ?? 0;
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(strata.env ?? {})) {
    if (!ENV_NAME.test(name) || /["\r\n]/.test(value)) return { error: `Le réglage « ${name.slice(0, 40)} » de Strata est refusé : je ne lance pas Strata.` };
    env[name] = value;
  }
  const script = join(dossier, 'strata.py');
  const common = ['--port', String(port), '--no-tui'];
  return {
    python: join(dossier, 'python', 'python.exe'),
    script,
    cwd: dossier,
    start: [
      script, 'launch', '--family', famille, '--model-path', modeles, '--context', String(contexte), '--gpu', String(carte),
      '--vision', 'off', '--effort', 'high', '--parallel', '1',
      // Strata garderait sinon chaque discussion sur le disque (jusqu'à 32 Go).
      '--set', 'conversation-spill-mib=0',
      ...common, '--yes',
    ],
    stop: [script, 'launch', '--stop', ...common],
    env: {
      ...env,
      // Jamais de mise à jour ni de téléchargement tout seul, rien d'ajouté au PATH.
      STRATA_OFFLINE: '1',
      STRATA_UPDATE_CHECK: '0',
      STRATA_NO_AUTO_UPDATE: '1',
      STRATA_NO_PATH: '1',
      CUDA_DEVICE_ORDER: 'PCI_BUS_ID',
      PYTHONUTF8: '1',
    },
  };
}

export type StrataExec = (file: string, args: string[], options: { cwd: string; env: Record<string, string>; timeoutMs: number }) => Promise<{ code: number | null; tail: string }>;

const defaultExec: StrataExec = (file, args, options) =>
  new Promise((resolve) => {
    let tail = '';
    let done = false;
    const finish = (code: number | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ code, tail });
    };
    const child = spawn(file, args, { cwd: options.cwd, env: { ...process.env, ...options.env }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const keep = (chunk: Buffer): void => void (tail = `${tail}${chunk.toString('utf8')}`.slice(-600));
    child.stdout?.on('data', keep);
    child.stderr?.on('data', keep);
    child.on('error', () => finish(null));
    child.on('exit', (code) => finish(code));
    // Le lanceur ne rend pas la main : on ne l'attend plus. Le serveur qu'il a démarré se voit par `/health`.
    const timer = setTimeout(() => finish(null), options.timeoutMs);
    timer.unref?.();
  });

export interface StrataLauncherDeps {
  exec?: StrataExec;
  exists?: (path: string) => boolean;
  freeRam?: () => number;
  /** Où noter que ce Strata est celui de Jarvis : un Jarvis tué brutalement le reconnaît au lancement suivant. */
  stateFile?: () => string;
  log?: (line: string) => void;
}

export class StrataLauncher {
  /** Jarvis a lancé ce Strata : lui seul peut l'arrêter. */
  private ours = false;
  private working: Promise<string | null> | null = null;

  constructor(private readonly deps: StrataLauncherDeps = {}) {}

  owns(): boolean {
    const file = this.deps.stateFile?.();
    return this.ours || Boolean(file && existsSync(file));
  }

  private note(ours: boolean): void {
    this.ours = ours;
    const file = this.deps.stateFile?.();
    if (!file) return;
    try {
      if (ours) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify({ lance: true }), 'utf8');
      } else rmSync(file, { force: true });
    } catch {
      // Sans ce fichier, un Strata resté après un arrêt brutal ne sera pas arrêté par Jarvis : il servira quand même.
    }
  }

  /** Lance Strata. Rend `null` si le lanceur a fini sans erreur, sinon la phrase qui dit pourquoi. Un seul lancement à la fois. */
  start(plan: StrataLaunchPlan, loadedElsewhereBytes = 0): Promise<string | null> {
    this.working ??= this.launch(plan, loadedElsewhereBytes).finally(() => (this.working = null));
    return this.working;
  }

  private async launch(plan: StrataLaunchPlan, loadedElsewhereBytes: number): Promise<string | null> {
    if (!(this.deps.exists ?? existsSync)(plan.python) || !(this.deps.exists ?? existsSync)(plan.script))
      return 'Strata n’est pas dans le dossier indiqué : je ne peux pas le lancer.';
    // Qwen 4 quitte Ollama juste avant : sa mémoire compte comme libre.
    const free = (this.deps.freeRam ?? freemem)() + loadedElsewhereBytes;
    if (free < STRATA_RAM_BYTES + FREE_RAM_BYTES) {
      const go = (bytes: number): number => Math.floor(bytes / 1024 ** 3);
      return `Pas assez de mémoire pour lancer Strata : ${go(free)} Go libres, il en faut ${go(STRATA_RAM_BYTES + FREE_RAM_BYTES)} pour en garder 8.`;
    }
    this.deps.log?.('[strata] je lance Strata…');
    const result = await (this.deps.exec ?? defaultExec)(plan.python, plan.start, { cwd: plan.cwd, env: plan.env, timeoutMs: 10 * 60_000 });
    if (result.code !== 0) {
      const why = result.tail.trim().split(/\r?\n/).at(-1)?.slice(0, 200) ?? '';
      this.deps.log?.(`[strata] le lancement a échoué (code ${result.code ?? 'aucun'}). ${why}`);
      return 'Strata n’a pas démarré.';
    }
    this.note(true);
    return null;
  }

  /** Arrête Strata, seulement si Jarvis l'a lancé. Ne lève jamais. */
  async stop(plan: StrataLaunchPlan): Promise<void> {
    if (!this.owns()) return;
    await this.working?.catch(() => undefined);
    this.note(false);
    await (this.deps.exec ?? defaultExec)(plan.python, plan.stop, { cwd: plan.cwd, env: plan.env, timeoutMs: 30_000 }).catch(() => undefined);
    this.deps.log?.('[strata] Strata est arrêté.');
  }
}
