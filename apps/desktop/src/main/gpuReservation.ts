/**
 * Carte graphique réservée pendant une mission (29 novembre 2026).
 *
 * Constat : la veille des impressions (`scripts/observer-impressions.mjs`, agent Yeux) charge
 * gemma3:4b toutes les 10 minutes pour regarder une photo. Sur la carte de 6 Go, Ollama décharge
 * alors le modèle du Codeur au milieu d'une mission de Jarvis Développeur (ou de Développeur facile).
 *
 * La veille sait déjà attendre : avant chaque analyse, elle lit la table partagée
 * `C:\dev\jarvis-data\coordination\gpu.json` et ne charge rien tant que quelqu'un d'autre l'a
 * réservée. Il manquait que Jarvis s'y inscrive : c'est ce module. Tant qu'une mission travaille,
 * Jarvis tient la réservation (même format que la veille et le banc de l'atelier : création
 * exclusive, `jusqua` renouvelé, `pid` et `machine` pour qu'un Jarvis arrêté net ne la garde pas) ;
 * dès qu'elle s'arrête, il la rend. Il ne retire jamais la réservation d'un autre, sauf si elle est
 * périmée (heure passée, ou programme de ce PC disparu), comme les autres.
 *
 * Depuis le 3 décembre 2026, la veille ne charge plus de modèle (détecteur d'Obico sur le processeur,
 * en observation) : elle ne lit plus cette table. La réservation reste, pour les bancs des agents.
 *
 * Rien n'est jamais déchargé ici : Jarvis ne fait que s'inscrire. Sans dossier `jarvis-data`
 * (un PC où la veille n'existe pas), rien n'est écrit.
 */
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { hostname } from 'node:os';
import { dirname } from 'node:path';

export const GPU_RESERVATION_FILE = 'C:\\dev\\jarvis-data\\coordination\\gpu.json';
/** Signature écrite dans la table ; la veille la montre telle quelle dans son journal. */
export const GPU_RESERVATION_WHO = 'Jarvis (mission de Jarvis Développeur)';
/** Une réservation vaut 10 minutes ; elle est renouvelée bien avant tant que la mission tourne. */
export const GPU_RESERVATION_SPAN_MS = 10 * 60_000;
const RENEW_EVERY_MS = 2 * 60_000;
const TICK_MS = 5_000;

export interface GpuReservationRecord {
  etat: string;
  qui?: string;
  pourQuoi?: string;
  depuis?: string;
  jusqua?: string;
  pid?: number;
  machine?: string;
}

export interface GpuReservationDeps {
  /** Vrai tant qu'une mission (ou un travail du moteur) calcule. */
  busy: () => boolean;
  /** Ce qui tourne, en une phrase (journal de la veille). */
  what?: () => string;
  file?: string;
  now?: () => number;
  pid?: number;
  machine?: string;
  /** Le programme `pid` de ce PC tourne-t-il encore ? */
  alive?: (pid: number) => boolean;
  log?: (line: string) => void;
}

function defaultAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export class GpuReservation {
  private readonly file: string;
  private readonly now: () => number;
  private readonly pid: number;
  private readonly machine: string;
  private readonly alive: (pid: number) => boolean;
  private held = false;
  private renewedAt = 0;
  private waitingSaid = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private running: Promise<void> | null = null;

  constructor(private readonly deps: GpuReservationDeps) {
    this.file = deps.file ?? GPU_RESERVATION_FILE;
    this.now = deps.now ?? Date.now;
    this.pid = deps.pid ?? process.pid;
    this.machine = deps.machine ?? hostname();
    this.alive = deps.alive ?? defaultAlive;
  }

  /** Jarvis tient-il la carte en ce moment ? */
  get holding(): boolean {
    return this.held;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref?.();
  }

  /** Arrêt de Jarvis : la réservation est rendue. */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.running;
    await this.release();
  }

  /** Un pas : prendre, renouveler ou rendre la réservation selon l'état de la mission. */
  tick(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.step().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async step(): Promise<void> {
    try {
      if (!this.deps.busy()) {
        await this.release();
        return;
      }
      if (this.held) {
        if (this.now() - this.renewedAt >= RENEW_EVERY_MS) await this.renew();
        return;
      }
      await this.take();
    } catch (error) {
      this.deps.log?.(`[jarvis] réservation de la carte graphique : ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private record(): GpuReservationRecord {
    const now = this.now();
    return {
      etat: 'occupée',
      qui: GPU_RESERVATION_WHO,
      pourQuoi: this.deps.what?.() ?? 'mission en cours : le modèle du Codeur est chargé',
      depuis: new Date(now).toISOString(),
      jusqua: new Date(now + GPU_RESERVATION_SPAN_MS).toISOString(),
      pid: this.pid,
      machine: this.machine,
    };
  }

  private async read(): Promise<GpuReservationRecord | null | 'unreadable'> {
    let raw: string;
    try {
      raw = await readFile(this.file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    try {
      return JSON.parse(raw) as GpuReservationRecord;
    } catch {
      // En cours d'écriture par l'autre programme : on repassera.
      return 'unreadable';
    }
  }

  private mine(r: GpuReservationRecord): boolean {
    return r.qui === GPU_RESERVATION_WHO && r.pid === this.pid && r.machine === this.machine;
  }

  private stale(r: GpuReservationRecord): boolean {
    if (r.etat !== 'occupée') return true;
    if (r.jusqua && Date.parse(r.jusqua) < this.now()) return true;
    return r.machine === this.machine && typeof r.pid === 'number' && !this.alive(r.pid);
  }

  private async take(): Promise<void> {
    // Sans dossier `jarvis-data` sur ce PC, aucune veille ne lit la table : rien n'est créé.
    try {
      await stat(dirname(dirname(this.file)));
    } catch {
      return;
    }
    await mkdir(dirname(this.file), { recursive: true });
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await writeFile(this.file, JSON.stringify(this.record(), null, 2), { flag: 'wx' });
        this.held = true;
        this.renewedAt = this.now();
        this.waitingSaid = false;
        this.deps.log?.('[jarvis] carte graphique réservée pour la mission (gpu.json) : la veille des impressions attendra');
        return;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
        const current = await this.read();
        if (current === 'unreadable') return;
        if (current && this.mine(current)) {
          this.held = true;
          this.renewedAt = 0;
          return;
        }
        if (current && !this.stale(current)) {
          // La veille regarde une photo (quelques secondes) : on reprend au pas suivant.
          if (!this.waitingSaid) this.deps.log?.(`[jarvis] carte graphique tenue par ${current.qui ?? 'un autre programme'} : réservation au prochain essai`);
          this.waitingSaid = true;
          return;
        }
        await rm(this.file, { force: true });
      }
    }
  }

  private async renew(): Promise<void> {
    const current = await this.read();
    if (current === 'unreadable') return;
    if (current && !this.mine(current)) {
      // Quelqu'un l'a retirée et reprise : on ne l'écrase pas, on repassera par `take`.
      this.held = false;
      return;
    }
    const tmp = `${this.file}.${this.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(this.record(), null, 2));
    await rename(tmp, this.file);
    this.renewedAt = this.now();
  }

  private async release(): Promise<void> {
    if (!this.held) return;
    this.held = false;
    const current = await this.read().catch(() => null);
    if (current && current !== 'unreadable' && this.mine(current)) {
      await rm(this.file, { force: true });
      this.deps.log?.('[jarvis] carte graphique rendue (fin de la mission)');
    }
  }
}
