/**
 * Client Moonraker, sans Electron.
 * Points d'accès (documentation officielle) :
 * - https://moonraker.readthedocs.io/en/latest/web_api/#query-printer-object-status
 * - https://moonraker.readthedocs.io/en/latest/web_api/#list-files
 * - https://moonraker.readthedocs.io/en/latest/web_api/#upload-file
 * - https://moonraker.readthedocs.io/en/latest/web_api/#printer-administration
 * - https://moonraker.readthedocs.io/en/latest/web_api/#job-queue-apis (file d'attente ; formes relues
 *   dans `moonraker/components/job_queue.py` : ajouter ne lance jamais rien ; la pièce suivante ne part
 *   seule que si `automatic_transition` est vrai et la file « ready », ou au démarrage de Klipper si
 *   `load_on_startup` est vrai)
 */
import { checkRoverBaseUrl } from '../rover/url.js';

export interface PrintStatus {
  state: string;
  filename: string;
  progress: number;
  printDuration: number;
  totalDuration: number;
  bed: number;
  bedTarget: number;
  extruder: number;
  extruderTarget: number;
}

export interface PrinterFile {
  path: string;
  size: number;
  /** Date d'envoi du fichier (ms). Absente si Moonraker ne la donne pas. */
  modified?: number;
}

/**
 * L'état de Klipper lui-même (`webhooks.state`). `disconnected` : Moonraker répond, Klipper non (HTTP 503).
 * Carte de l'imprimante coupée, `print_stats.state` vaut quand même `standby` : seul ce champ dit la vérité.
 */
export type KlippyState = 'ready' | 'startup' | 'shutdown' | 'error' | 'disconnected' | 'unknown';

export interface PrinterReport {
  klippy: KlippyState;
  status: PrintStatus;
}

/** Une caméra déclarée dans Moonraker (`/server/webcams/list`). */
export interface PrinterWebcam {
  name: string;
  snapshotUrl: string;
}

/** Une image de la caméra : 5 Mo au plus. */
export const PRINTER_SNAPSHOT_MAX_BYTES = 5 * 1024 * 1024;

/** Un travail de la file d'attente de Moonraker. */
export interface QueuedJob {
  filename: string;
  jobId: string;
}

/** File d'attente : `state` vaut `paused`, `ready`, `loading` ou `starting`. */
export interface QueueStatus {
  state: string;
  jobs: QueuedJob[];
}

/**
 * Réglages de `[job_queue]` dans moonraker.conf. `active` faux : la section manque, la file n'existe pas.
 * `passageAuto` = `automatic_transition`, `chargeAuDemarrage` = `load_on_startup` (faux par défaut).
 */
export interface QueueSettings {
  active: boolean;
  passageAuto: boolean;
  chargeAuDemarrage: boolean;
}

export class MoonrakerError extends Error {
  constructor(
    message: string,
    /** Le code HTTP, quand Moonraker a répondu. Absent : il n'a pas répondu. */
    readonly status?: number,
  ) {
    super(message);
    this.name = 'MoonrakerError';
  }
}

export class MoonrakerClient {
  readonly origin: string;

  constructor(
    baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    const check = checkRoverBaseUrl(baseUrl);
    if (!check.ok) throw new MoonrakerError(`Adresse Moonraker refusée. ${check.reason}`);
    this.origin = check.origin;
  }

  async status(): Promise<PrintStatus> {
    const body = await this.json<{ result?: { status?: StatusTree } }>(
      '/printer/objects/query?print_stats&heater_bed&extruder&virtual_sdcard',
    );
    return readStatus(body.result?.status ?? {});
  }

  /** L'état de l'impression et celui de Klipper, lus ensemble. Lève seulement si Moonraker ne répond pas. */
  async report(): Promise<PrinterReport> {
    try {
      const body = await this.json<{ result?: { status?: StatusTree } }>(
        '/printer/objects/query?webhooks&print_stats&heater_bed&extruder&virtual_sdcard',
      );
      const tree = body.result?.status ?? {};
      return { klippy: readKlippy(tree.webhooks?.state), status: readStatus(tree) };
    } catch (error) {
      if (error instanceof MoonrakerError && error.status === 503) return { klippy: 'disconnected', status: readStatus({}) };
      throw error;
    }
  }

  async files(): Promise<PrinterFile[]> {
    const body = await this.json<{ result?: { path?: string; size?: number; modified?: number }[] }>('/server/files/list?root=gcodes');
    return (body.result ?? [])
      .map((file) => ({
        path: file.path ?? '',
        size: file.size ?? 0,
        ...(typeof file.modified === 'number' && file.modified > 0 ? { modified: Math.round(file.modified * 1000) } : {}),
      }))
      .filter((file) => file.path);
  }

  /** La durée prévue par le trancheur (secondes), écrite dans le fichier ; `null` si elle n'y est pas. */
  async slicerSeconds(filename: string): Promise<number | null> {
    const body = await this.json<{ result?: { estimated_time?: number | null } }>(
      `/server/files/metadata?filename=${encodeURIComponent(filename)}`,
    );
    const seconds = body.result?.estimated_time;
    return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  }

  async webcams(): Promise<PrinterWebcam[]> {
    const body = await this.json<{ result?: { webcams?: { name?: string; enabled?: boolean; snapshot_url?: string }[] } }>('/server/webcams/list');
    return (body.result?.webcams ?? [])
      .filter((cam) => cam.enabled !== false && typeof cam.snapshot_url === 'string' && cam.snapshot_url.trim() !== '')
      .map((cam) => ({ name: cam.name?.trim() || 'caméra', snapshotUrl: cam.snapshot_url!.trim() }));
  }

  /** Une image de la caméra, à l'instant. La clé de Moonraker ne part pas vers la caméra. */
  async snapshot(webcam: PrinterWebcam): Promise<Uint8Array> {
    const address = printerSnapshotAddress(this.origin, webcam.snapshotUrl);
    if (!address) throw new MoonrakerError('Adresse de la caméra refusée : elle doit être sur le réseau de la maison.');
    const response = await this.fetchImpl(address, { method: 'GET', redirect: 'error' });
    if (!response.ok) throw new MoonrakerError(`La caméra a répondu ${response.status}.`, response.status);
    if (Number(response.headers.get('content-length') ?? '0') > PRINTER_SNAPSHOT_MAX_BYTES) throw new MoonrakerError('Image de la caméra trop grande.');
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > PRINTER_SNAPSHOT_MAX_BYTES) throw new MoonrakerError('Image de la caméra trop grande.');
    return bytes;
  }

  /** Envoie un ordre sans relire l'état : `imprimante/` relit lui-même, plusieurs fois. */
  async order(action: 'pause' | 'resume' | 'cancel' | { start: string }): Promise<void> {
    if (typeof action === 'string') await this.request(`/printer/print/${action}`, { method: 'POST', json: {} });
    else await this.request('/printer/print/start', { method: 'POST', json: { filename: action.start } });
  }

  /** Envoie un gcode. `print` vrai demande à Moonraker de lancer (`print=true`). */
  async upload(name: string, bytes: Uint8Array, print: boolean): Promise<void> {
    const data = new FormData();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    data.set('file', new Blob([copy]), name);
    data.set('root', 'gcodes');
    data.set('print', print ? 'true' : 'false');
    await this.request('/server/files/upload', { method: 'POST', body: data });
  }

  /** Réglages de la file, lus dans la configuration chargée par Moonraker (`GET /server/config`). */
  async queueSettings(): Promise<QueueSettings> {
    const body = await this.json<{ result?: { config?: Record<string, Record<string, unknown> | undefined> } }>('/server/config');
    const section = body.result?.config?.job_queue;
    if (!section || typeof section !== 'object') return { active: false, passageAuto: false, chargeAuDemarrage: false };
    return {
      active: true,
      passageAuto: vrai(section.automatic_transition),
      chargeAuDemarrage: vrai(section.load_on_startup),
    };
  }

  async queueStatus(): Promise<QueueStatus> {
    return readQueue(await this.json<QueueBody>('/server/job_queue/status'));
  }

  /** Met la file en pause : la pièce suivante ne part plus seule. L'impression en cours continue. */
  async queuePause(): Promise<QueueStatus> {
    const response = await this.request('/server/job_queue/pause', { method: 'POST', json: {} });
    return readQueue((await response.json()) as QueueBody);
  }

  /** Ajoute un fichier déjà envoyé en fin de file. Moonraker ne lance rien à l'ajout. */
  async queueAdd(filename: string): Promise<QueueStatus> {
    const response = await this.request('/server/job_queue/job', { method: 'POST', json: { filenames: [filename], reset: false } });
    return readQueue((await response.json()) as QueueBody);
  }

  async queueRemove(jobId: string): Promise<QueueStatus> {
    const response = await this.request(`/server/job_queue/job?job_ids=${encodeURIComponent(jobId)}`, { method: 'DELETE' });
    return readQueue((await response.json()) as QueueBody);
  }

  async start(filename: string): Promise<PrintStatus> {
    await this.request('/printer/print/start', { method: 'POST', json: { filename } });
    return this.status();
  }

  async pause(): Promise<PrintStatus> {
    await this.request('/printer/print/pause', { method: 'POST', json: {} });
    return this.status();
  }

  async resume(): Promise<PrintStatus> {
    await this.request('/printer/print/resume', { method: 'POST', json: {} });
    return this.status();
  }

  async cancel(): Promise<PrintStatus> {
    await this.request('/printer/print/cancel', { method: 'POST', json: {} });
    return this.status();
  }

  private async json<T>(path: string): Promise<T> {
    const response = await this.request(path, { method: 'GET' });
    return (await response.json()) as T;
  }

  private async request(path: string, init: { method: string; json?: unknown; body?: FormData }): Promise<Response> {
    const headers: Record<string, string> = {};
    if (this.apiKey) headers['X-Api-Key'] = this.apiKey;
    if (init.json !== undefined) headers['Content-Type'] = 'application/json';
    const response = await this.fetchImpl(`${this.origin}${path}`, {
      method: init.method,
      headers,
      body: init.body ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
    if (!response.ok) throw new MoonrakerError(`Moonraker a répondu ${response.status}.`, response.status);
    return response;
  }
}

interface QueueBody {
  result?: { queued_jobs?: { filename?: string; job_id?: string }[]; queue_state?: string };
}

function readQueue(body: QueueBody): QueueStatus {
  return {
    state: body.result?.queue_state ?? 'unknown',
    jobs: (body.result?.queued_jobs ?? [])
      .map((job) => ({ filename: job.filename ?? '', jobId: job.job_id ?? '' }))
      .filter((job) => job.filename && job.jobId),
  };
}

/** Valeur de configuration lue comme Moonraker (`getboolean`) : booléen ou texte. */
function vrai(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return /^(?:true|yes|on|1)$/i.test(value.trim());
  return false;
}

interface StatusTree {
  webhooks?: { state?: string };
  print_stats?: { state?: string; filename?: string; print_duration?: number; total_duration?: number };
  virtual_sdcard?: { progress?: number };
  heater_bed?: { temperature?: number; target?: number };
  extruder?: { temperature?: number; target?: number };
}

const KLIPPY: readonly KlippyState[] = ['ready', 'startup', 'shutdown', 'error'];

function readKlippy(state: string | undefined): KlippyState {
  return KLIPPY.find((known) => known === state) ?? 'unknown';
}

/**
 * L'adresse de l'image d'une caméra. Relative : la machine de l'imprimante, en HTTP sur le port 80 (règle
 * de Moonraker). Absolue : réseau de la maison seulement. `null` : refusée.
 */
export function printerSnapshotAddress(origin: string, snapshotUrl: string): string | null {
  const raw = snapshotUrl.trim();
  if (!raw || raw.startsWith('//')) return null;
  if (/^[a-z][a-z0-9+.-]*:/iu.test(raw)) return checkRoverBaseUrl(raw).ok ? new URL(raw).toString() : null;
  const { hostname } = new URL(origin);
  return new URL(raw.startsWith('/') ? raw : `/${raw}`, `http://${hostname}`).toString();
}

function readStatus(tree: StatusTree): PrintStatus {
  return {
    state: tree.print_stats?.state ?? 'unknown',
    filename: tree.print_stats?.filename ?? '',
    progress: tree.virtual_sdcard?.progress ?? 0,
    printDuration: tree.print_stats?.print_duration ?? 0,
    totalDuration: tree.print_stats?.total_duration ?? 0,
    bed: Math.round(tree.heater_bed?.temperature ?? 0),
    bedTarget: Math.round(tree.heater_bed?.target ?? 0),
    extruder: Math.round(tree.extruder?.temperature ?? 0),
    extruderTarget: Math.round(tree.extruder?.target ?? 0),
  };
}

export function formatPrintStatus(status: PrintStatus): string {
  const percent = Math.round(status.progress * 100);
  const left = remaining(status);
  const file = status.filename || 'aucun fichier';
  return `Impression ${status.state}, fichier ${file}, ${percent} %.${left} Buse ${status.extruder}° (consigne ${status.extruderTarget}°), plateau ${status.bed}° (consigne ${status.bedTarget}°).`;
}

function remaining(status: PrintStatus): string {
  if (status.progress <= 0 || status.progress >= 1 || status.printDuration <= 0) return '';
  const seconds = status.printDuration * ((1 - status.progress) / status.progress);
  return ` Reste environ ${formatPrintDuration(seconds)}.`;
}

export function formatPrintDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} h ${minutes}`;
  return `${minutes} min`;
}

export function printFinishedSentence(filename: string, seconds: number): string {
  return `L'impression de ${filename} est terminée (${formatPrintDuration(seconds)}).`;
}

export type PrinterPlace = 'fenetre' | 'telephone' | 'enceinte';

export type PrinterIntent =
  | { kind: 'status' }
  | { kind: 'pause' }
  | { kind: 'resume' }
  | { kind: 'cancel' }
  | { kind: 'start'; filename: string | null };

function fold(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/['’`]/g, ' ')
    .replace(/[?.!]+$/g, '')
    .trim();
}

/** Phrases express. `null` : le tour continue. */
export function printerIntent(text: string): PrinterIntent | null {
  const raw = text.trim().replace(/^(?:jarvis)[,.\s]+/iu, '');
  const n = fold(raw);
  if (!n) return null;
  if (n === 'ou en est l impression' || n === 'ou en est l impression en cours') return { kind: 'status' };
  if (n === 'mets l impression en pause' || n === 'met l impression en pause') return { kind: 'pause' };
  if (n === 'reprends l impression' || n === 'reprend l impression') return { kind: 'resume' };
  if (n === 'annule l impression') return { kind: 'cancel' };
  if (n === 'imprime' || n === 'lance l impression') return { kind: 'start', filename: null };
  const file = raw.match(/^(?:imprime|lance)\s+(?:le\s+fichier\s+)?(.+\.gcode)$/iu);
  if (file?.[1]) return { kind: 'start', filename: file[1].trim() };
  return null;
}

export const SPEAKER_CANNOT_START = "Le lancement d'une impression se fait sur le PC ou le téléphone.";
/** Réglage `printer.phoneStart: false` : rien ne se lance à distance ; la file d'attente reste permise. */
export const PHONE_CANNOT_START =
  "Depuis le téléphone, je ne lance aucune impression pour l'instant. Tu peux dire « mets-la dans la file » : elle attendra, file en pause, que tu sois devant l'imprimante.";

/** Le téléphone peut-il lancer (ou reprendre) une impression ? Absent : oui, comme avant. */
export function phoneMayStartPrint(printer: { phoneStart?: boolean } | undefined): boolean {
  return printer?.phoneStart !== false;
}

const PLATE = 'Vérifie que le plateau est vide.';

export function startConfirmText(filename: string): string {
  return `Lancer l'impression de ${filename}. ${PLATE}`;
}

/**
 * Suit une impression. Le message de fin part une seule fois par impression.
 * `schedule` permet aux tests de ne pas attendre 60 s.
 */
export function startPrintWatch(options: {
  intervalMs: number;
  read: () => Promise<PrintStatus | null>;
  onDone: (message: string) => void;
  schedule?: (run: () => void, ms: number) => { cancel(): void };
}): { stop(): void } {
  const schedule = options.schedule ?? ((run, ms) => {
    const id = setInterval(run, ms);
    return { cancel: () => clearInterval(id) };
  });
  let printing = false;
  let announced = false;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    void options.read().then((status) => {
      if (!status || stopped) return;
      if (status.state === 'printing') {
        printing = true;
        announced = false;
        return;
      }
      if (printing && !announced && (status.state === 'complete' || status.state === 'completed')) {
        announced = true;
        printing = false;
        options.onDone(printFinishedSentence(status.filename || 'fichier', status.printDuration || status.totalDuration));
      }
    }).catch(() => undefined);
  };
  const timer = schedule(tick, options.intervalMs);
  return { stop: () => { stopped = true; timer.cancel(); } };
}
