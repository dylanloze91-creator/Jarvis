/**
 * Un jeu passe avant tout (carte 09f) : Jarvis lui rend la carte graphique dès qu'il s'ouvre, et ne recharge rien
 * dessus avant la fin de la partie. Le jeu et les programmes des autres ne sont jamais touchés.
 *
 * L'écoute ne coûte rien tant que rien ne bouge. Windows dit aussi quand le jeu se ferme : Jarvis ne demande que le
 * droit d'attendre sa fin.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { isGame, knownGame, readForegroundLine } from '@jarvis/core';
import { FOREGROUND_SCRIPT } from './foregroundScript.js';

export const GAME_CHECK_MS = 5_000;
/** Un programme d'un dossier de jeux que Windows ne connaît pas (un utilitaire vendu avec les jeux ?), laissé derrière si longtemps, n'est plus une partie. */
export const FORGOTTEN_MS = 30 * 60_000;
/** Une écoute qui a tenu ce temps marchait : ses chutes d'avant ne comptent plus. */
const STEADY_MS = 10 * 60_000;
/** Un lanceur se ferme, le vrai jeu s'ouvre : la partie n'est finie qu'après ce silence. */
export const GAME_OVER_MS = 15_000;
const RESTART_MS = 60_000;
const MAX_RESTARTS = 3;

export interface ForegroundListener {
  stdout: Readable | null;
  stdin: Writable | null;
  on(event: 'exit' | 'error', listener: () => void): unknown;
  kill(): boolean;
}

export interface GameWatchDeps {
  enabled: () => boolean;
  /** Où écrire le script de l'écoute. */
  folder: () => string;
  /** Le jeu s'ouvre : libérer la carte. */
  onStart: () => void;
  onEnd: () => void;
  listen?: () => Promise<ForegroundListener>;
  log?: (line: string) => void;
  checkMs?: number;
  forgottenMs?: number;
  overMs?: number;
  restartMs?: number;
}

export class GameWatch {
  private listener: ForegroundListener | null = null;
  private starting = false;
  private wanted = false;
  private restarts = 0;
  private restartTimer: NodeJS.Timeout | null = null;
  private openedAt = 0;
  private checkTimer: NodeJS.Timeout | null = null;
  private readonly known = new Set<string>();
  /** Les programmes du jeu : reconnus par Windows, ou seulement par leur dossier. */
  private readonly games = new Map<number, { sure: boolean; seenAt: number }>();
  private front = 0;
  private goneSince: number | null = null;
  private anyway = false;

  constructor(private readonly deps: GameWatchDeps) {}

  /** Une partie est en cours. */
  playing(): boolean {
    return this.checkTimer !== null;
  }

  /** Une partie est en cours, et l'utilisateur n'a pas dit « réponds quand même ». */
  holds(): boolean {
    return this.playing() && !this.anyway;
  }

  /** « Réponds quand même » : jusqu'à la fin de cette partie. */
  answerAnyway(): void {
    if (this.playing()) this.anyway = true;
  }

  /** Au démarrage, et après chaque enregistrement des réglages. */
  sync(): void {
    this.wanted = this.deps.enabled();
    if (this.wanted) void this.open();
    else this.stop();
  }

  /** Le réglage est coupé : la partie ne compte plus. */
  stop(): void {
    this.quit();
    this.over();
  }

  /** Jarvis se ferme : rien ne repart, le jeu tourne peut-être encore. */
  quit(): void {
    this.wanted = false;
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
    const listener = this.listener;
    this.listener = null;
    try {
      listener?.stdin?.end();
      listener?.kill();
    } catch {
      // déjà parti
    }
  }

  private async open(): Promise<void> {
    if (this.listener || this.starting || this.restartTimer) return;
    this.starting = true;
    try {
      const listener = await (this.deps.listen ?? (() => listenForeground(this.deps.folder())))();
      if (!this.wanted) {
        listener.stdin?.end();
        listener.kill();
        return;
      }
      this.listener = listener;
      this.openedAt = Date.now();
      for (const pid of this.games.keys()) this.follow(pid);
      const gone = (): void => {
        if (this.listener !== listener) return;
        this.listener = null;
        if (Date.now() - this.openedAt >= STEADY_MS) this.restarts = 0;
        this.retry();
      };
      listener.on('exit', gone);
      listener.on('error', gone);
      listener.stdin?.on('error', () => undefined);
      if (listener.stdout) createInterface({ input: listener.stdout }).on('line', (line) => this.read(line));
    } catch {
      this.retry();
    } finally {
      this.starting = false;
    }
  }

  /** L'écoute est tombée : quelques essais, puis Jarvis s'en passe (dix minutes sans usage, comme avant). */
  private retry(): void {
    if (!this.wanted || this.restartTimer) return;
    if (this.restarts >= MAX_RESTARTS) {
      this.deps.log?.('[jeu] je ne peux pas savoir quand un jeu démarre : mes modèles sont libérés après dix minutes sans usage, comme avant.');
      this.over();
      return;
    }
    this.restarts += 1;
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      void this.open();
    }, this.deps.restartMs ?? RESTART_MS);
    this.restartTimer.unref?.();
  }

  private read(text: string): void {
    const line = readForegroundLine(text);
    if (!line) return;
    if (line.kind === 'known') this.known.add(line.path);
    else if (line.kind === 'gone') this.games.delete(line.pid);
    else {
      const left = this.games.get(this.front);
      if (left) left.seenAt = Date.now();
      this.front = line.pid;
      if (isGame(line.path, this.known)) this.seen(line.pid, knownGame(line.path, this.known));
    }
  }

  private follow(pid: number): void {
    try {
      this.listener?.stdin?.write(`${pid}\n`);
    } catch {
      // L'écoute vient de tomber : elle reprendra ce programme en repartant.
    }
  }

  private seen(pid: number, sure: boolean): void {
    if (!this.games.has(pid)) this.follow(pid);
    this.games.set(pid, { sure, seenAt: Date.now() });
    this.goneSince = null;
    if (this.checkTimer) return;
    this.checkTimer = setInterval(() => this.check(), this.deps.checkMs ?? GAME_CHECK_MS);
    this.checkTimer.unref?.();
    // Jamais le nom du jeu dans un journal.
    this.deps.log?.('[jeu] un jeu s’ouvre : je lui laisse la carte graphique.');
    this.deps.onStart();
  }

  private check(): void {
    const forgotten = Date.now() - (this.deps.forgottenMs ?? FORGOTTEN_MS);
    for (const [pid, game] of this.games) if (!game.sure && pid !== this.front && game.seenAt < forgotten) this.games.delete(pid);
    if (this.games.size) return;
    this.goneSince ??= Date.now();
    if (Date.now() - this.goneSince >= (this.deps.overMs ?? GAME_OVER_MS)) this.over();
  }

  private over(): void {
    if (!this.checkTimer) return;
    clearInterval(this.checkTimer);
    this.checkTimer = null;
    this.games.clear();
    this.goneSince = null;
    this.anyway = false;
    this.deps.log?.('[jeu] partie finie : tout revient à la normale.');
    this.deps.onEnd();
  }
}

async function listenForeground(folder: string): Promise<ForegroundListener> {
  await mkdir(folder, { recursive: true });
  const file = join(folder, 'premier-plan.ps1');
  await writeFile(file, FOREGROUND_SCRIPT, 'utf8');
  return spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], {
    stdio: ['pipe', 'pipe', 'ignore'],
    windowsHide: true,
  });
}
