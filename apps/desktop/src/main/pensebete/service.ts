/**
 * Bases du quotidien — le service du processus principal : listes de choses à faire, rappels /
 * minuteurs / réveils, carnet de notes. Une seule porte d'entrée, `act(action)`, pour la voix
 * (règles ou outils du modèle), la fenêtre du PC et la page du téléphone.
 *
 * Données hors de `settings.json` : `userData/pensebete/taches.json` et `rappels.json` (écriture
 * sûre), et de vrais fichiers texte dans le dossier « Notes de Jarvis ». Rien n'est supprimé pour
 * de bon : une tâche cochée ou retirée se reprend, une note supprimée va dans « Corbeille ».
 */
import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  DEFAULT_LIST_ID,
  MAX_NOTES,
  MAX_NOTE_BYTES,
  NOTES_TRASH_NAME,
  QUICK_NOTE_NAME,
  SNAPSHOT_PAST_REMINDERS,
  SNAPSHOT_PAST_TASKS,
  acknowledgeReminders,
  addTasks,
  cancelReminders,
  changeTask,
  createList,
  createReminder,
  describeReminder,
  emptyReminderBook,
  emptyTaskBook,
  findNote,
  findWhen,
  fireDue,
  hushRinging,
  isRingingNow,
  listRemovalQuestion,
  liveLists,
  nextWakeAt,
  normalizeTaskBook,
  noteEntry,
  noteFileName,
  noteLines,
  noteReadReply,
  noteTitleOf,
  noteWrittenReply,
  notesListReply,
  notesSearchReply,
  postponeReminder,
  pruneReminders,
  readLists,
  readDuration,
  readReminders,
  readTasks,
  reminderBookSchema,
  removeList,
  restoreList,
  searchNotes,
  settleRung,
  stateOf,
  taskBookSchema,
  tidyNoteName,
  toPhrase,
  type Announcement,
  type DayFacts,
  type PenseBeteAction,
  type PenseBeteReply,
  type PenseBeteSnapshot,
  type ReminderBook,
  type RunningTimer,
  type TaskBook,
  type TaskList,
} from '@jarvis/core';
import { jsonParser, readStateFile, writeStateFile } from '../safeFile.js';

/**
 * Une sortie pour les annonces (rappel, fin de minuteur, réveil) : la fenêtre du PC, les enceintes,
 * le téléphone. Le service appelle chaque canal ; un canal en échec ne gêne pas les autres.
 */
export interface AnnounceChannel {
  /** `fenetre`, `enceintes`, `telephone`… */
  id: string;
  announce(announcement: Announcement): void | Promise<void>;
  /** Tout ce qui sonnait a reçu une réponse (« stop », « c'est bon », décalé, annulé) : se taire. */
  quiet?(): void;
}

export interface PenseBeteTimers {
  set(callback: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

export interface PenseBeteServiceOptions {
  /** Dossier des fichiers d'état (`userData/pensebete`). Une fonction : le dossier de données n'est sûr qu'après le démarrage d'Electron. */
  dir: string | (() => string);
  /** Dossier des notes (« Notes de Jarvis » dans Documents, sauf réglage). */
  notesDir: () => string;
  now?: () => number;
  makeId?: () => string;
  timers?: PenseBeteTimers;
  log?: (message: string) => void;
}

/** Réponse d'une action. `confirm` : Jarvis pose une question (oui / non) avant de le faire. */
export interface PenseBeteResult extends PenseBeteReply {
  confirm?: PenseBeteAction;
  /** Rien ne correspondait (pour les actions « douces » : la phrase suit alors son chemin habituel). */
  nothing?: boolean;
}

/** L'horloge ne dort jamais plus longtemps : une veille du PC est rattrapée au pire dans la minute. */
const MAX_SLEEP_MS = 60_000;
/** Au plus, pour une recherche dans toutes les notes. */
const SEARCH_BYTES = 4_000_000;

const parseTasks = jsonParser((data) => taskBookSchema.parse(data));
const parseReminders = jsonParser((data) => reminderBookSchema.parse(data));

interface NoteFile {
  name: string;
  path: string;
  size: number;
  updatedAt: number;
}

export class PenseBeteService {
  private tasks: TaskBook | null = null;
  private reminders: ReminderBook | null = null;
  private readonly channels: AnnounceChannel[] = [];
  private readonly listeners = new Set<() => void>();
  private timer: unknown = null;
  /** Le dernier passage de l'horloge (attendu par `idle`). */
  private ticking: Promise<unknown> = Promise.resolve();
  private started = false;
  /** Les écritures passent l'une après l'autre. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: PenseBeteServiceOptions) {}

  private dir(): string {
    const dir = this.options.dir;
    return typeof dir === 'function' ? dir() : dir;
  }

  /** L'heure du PC (remplaçable dans les essais). */
  now(): number {
    return this.options.now?.() ?? Date.now();
  }

  private id(): string {
    return this.options.makeId?.() ?? randomBytes(6).toString('hex');
  }

  private log(message: string): void {
    (this.options.log ?? ((text) => console.error(text)))(`[jarvis] bases du quotidien : ${message}`);
  }

  /* ---------------------------------------------------------------- */
  /* Fichiers d'état                                                    */
  /* ---------------------------------------------------------------- */

  private async loadTasks(): Promise<TaskBook> {
    if (this.tasks) return this.tasks;
    const read = await readStateFile(join(this.dir(), 'taches.json'), parseTasks).catch(() => null);
    const book = read && (read.status === 'ok' || read.status === 'restored') ? read.value : emptyTaskBook(this.now());
    this.tasks = normalizeTaskBook(book, this.now());
    return this.tasks;
  }

  private async loadReminders(): Promise<ReminderBook> {
    if (this.reminders) return this.reminders;
    const read = await readStateFile(join(this.dir(), 'rappels.json'), parseReminders).catch(() => null);
    this.reminders = read && (read.status === 'ok' || read.status === 'restored') ? read.value : emptyReminderBook();
    return this.reminders;
  }

  private async saveTasks(book: TaskBook): Promise<void> {
    this.tasks = book;
    await mkdir(this.dir(), { recursive: true });
    await writeStateFile(join(this.dir(), 'taches.json'), JSON.stringify(book, null, 2), { parse: parseTasks });
  }

  private async saveReminders(book: ReminderBook): Promise<void> {
    const kept = pruneReminders(book);
    this.reminders = kept;
    await mkdir(this.dir(), { recursive: true });
    await writeStateFile(join(this.dir(), 'rappels.json'), JSON.stringify(kept, null, 2), { parse: parseReminders });
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const next = this.queue.then(work, work);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /* ---------------------------------------------------------------- */
  /* Écrans et canaux                                                   */
  /* ---------------------------------------------------------------- */

  /** Prévenu à chaque changement (pour rafraîchir la fenêtre). Rend de quoi se désabonner. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Branche une sortie pour les annonces (fenêtre, enceintes, téléphone). */
  addChannel(channel: AnnounceChannel): void {
    if (!this.channels.some((other) => other.id === channel.id)) this.channels.push(channel);
  }

  private changed(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        this.log(`écran non prévenu : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  /** Fait passer une annonce par toutes les sorties. Aussi pour une nouvelle qui n'est pas un rappel (impression finie). */
  announce(announcements: readonly Announcement[]): void {
    for (const announcement of announcements) {
      for (const channel of this.channels) {
        try {
          void Promise.resolve(channel.announce(announcement)).catch((error: unknown) => {
            this.log(`annonce non faite sur « ${channel.id} » : ${error instanceof Error ? error.message : String(error)}`);
          });
        } catch (error) {
          this.log(`annonce non faite sur « ${channel.id} » : ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  private quiet(): void {
    for (const channel of this.channels) {
      try {
        channel.quiet?.();
      } catch {
        // Un canal qui ne se tait pas ne bloque rien.
      }
    }
  }

  /* ---------------------------------------------------------------- */
  /* L'horloge des rappels                                              */
  /* ---------------------------------------------------------------- */

  /**
   * Charge les rappels, annonce ce qui a été manqué pendant que le PC était éteint, puis arme
   * l'horloge. `firstTickMs` laisse à la fenêtre et aux enceintes le temps d'être prêtes.
   */
  async start(firstTickMs = 0): Promise<void> {
    if (this.started) return;
    this.started = true;
    await this.loadReminders().catch(() => undefined);
    if (firstTickMs > 0) this.sleep(firstTickMs);
    else await this.tick();
  }

  stop(): void {
    this.started = false;
    if (this.timer !== null) this.clearTimer();
  }

  /** Rend la main quand l'horloge et les écritures en cours ont fini (essais). */
  async idle(): Promise<void> {
    await this.ticking;
    await this.queue;
  }

  /** Sortie de veille du PC : regarder tout de suite ce qui devait sonner. */
  async resync(): Promise<void> {
    if (this.started) await this.tick();
  }

  private clearTimer(): void {
    const timers = this.options.timers;
    if (timers) timers.clear(this.timer);
    else clearTimeout(this.timer as NodeJS.Timeout);
    this.timer = null;
  }

  private sleep(ms: number): void {
    if (this.timer !== null) this.clearTimer();
    if (!this.started) return;
    const run = (): void => {
      this.timer = null;
      this.ticking = this.tick();
    };
    const timers = this.options.timers;
    if (timers) this.timer = timers.set(run, ms);
    else {
      const handle = setTimeout(run, ms);
      // L'horloge des rappels ne retient pas la fermeture de Jarvis.
      handle.unref?.();
      this.timer = handle;
    }
  }

  private arm(): void {
    if (!this.started || !this.reminders) return;
    const next = nextWakeAt(this.reminders);
    if (next === null) {
      if (this.timer !== null) this.clearTimer();
      return;
    }
    this.sleep(Math.min(Math.max(next - this.now(), 0) + 20, MAX_SLEEP_MS));
  }

  /** Fait sonner ce qui est dû. Public pour les essais. */
  async tick(): Promise<Announcement[]> {
    const announcements = await this.serial(async () => {
      const now = this.now();
      const before = await this.loadReminders();
      const settled = settleRung(before, now);
      const fired = fireDue(settled, now);
      if (fired.book !== before) await this.saveReminders(fired.book).catch((error: unknown) => this.log(`rappels non enregistrés : ${String(error)}`));
      return fired.announcements;
    }).catch((error: unknown) => {
      this.log(`horloge des rappels : ${error instanceof Error ? error.message : String(error)}`);
      return [] as Announcement[];
    });
    if (announcements.length > 0) {
      this.announce(announcements);
      this.changed();
    }
    this.arm();
    return announcements;
  }

  /** Quelque chose sonne en ce moment (« stop » et « c'est bon » lui répondent). */
  async isRinging(): Promise<boolean> {
    return isRingingNow(await this.loadReminders(), this.now());
  }

  /** L'utilisateur parle à Jarvis : les répétitions s'arrêtent. */
  async hush(): Promise<void> {
    await this.serial(async () => {
      const before = await this.loadReminders();
      const after = hushRinging(before);
      if (after === before) return;
      await this.saveReminders(after);
      this.quiet();
      this.arm();
    }).catch(() => undefined);
  }

  /* ---------------------------------------------------------------- */
  /* Notes : de vrais fichiers texte                                    */
  /* ---------------------------------------------------------------- */

  notesFolder(): string {
    return resolve(this.options.notesDir());
  }

  /** Crée le dossier des notes s'il manque (pour l'ouvrir dans l'explorateur) et rend son chemin. */
  async ensureNotesFolder(): Promise<string> {
    const folder = this.notesFolder();
    await mkdir(folder, { recursive: true });
    return folder;
  }

  /** Chemin d'une note, construit par Jarvis : jamais un chemin venu de la phrase. */
  private notePath(title: string, folder = this.notesFolder()): string | null {
    const file = noteFileName(title);
    if (!file) return null;
    const target = resolve(folder, file);
    return dirname(target) === folder ? target : null;
  }

  private async listNotes(folder = this.notesFolder()): Promise<NoteFile[]> {
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    const notes: NoteFile[] = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const name = noteTitleOf(entry.name);
      if (!name) continue;
      const path = join(folder, entry.name);
      const info = await stat(path).catch(() => null);
      if (!info) continue;
      notes.push({ name, path, size: info.size, updatedAt: info.mtimeMs });
      if (notes.length >= MAX_NOTES) break;
    }
    return notes.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  private async noteContent(note: NoteFile): Promise<string> {
    if (note.size > MAX_NOTE_BYTES * 2) return '';
    return (await readFile(note.path, 'utf8')).replace(/^\uFEFF/, '');
  }

  /** Le texte d'une note, pour les écrans. `null` : elle n'existe pas. */
  async readNote(name: string): Promise<{ name: string; content: string; updatedAt: number } | null> {
    const notes = await this.listNotes();
    const title = findNote(notes.map((note) => note.name), name);
    const note = notes.find((other) => other.name === title);
    if (!note) return null;
    return { name: note.name, content: await this.noteContent(note), updatedAt: note.updatedAt };
  }

  private async writeNote(text: string, wanted: string | undefined): Promise<PenseBeteResult> {
    const folder = this.notesFolder();
    const notes = await this.listNotes(folder);
    const titles = notes.map((note) => note.name);
    const title = wanted ? (findNote(titles, wanted) ?? tidyNoteName(wanted)) : QUICK_NOTE_NAME;
    const target = this.notePath(title, folder);
    if (!target) return { ok: false, text: 'Il me faut un nom de note avec des lettres ou des chiffres.' };
    const existing = notes.find((note) => note.name === title);
    if (!existing && notes.length >= MAX_NOTES) return { ok: false, text: `Tu as déjà ${MAX_NOTES} notes : supprimes-en avant d'en créer une autre.` };
    const body = text.trim();
    if (!body && existing) return { ok: true, text: `La note « ${title} » existe déjà. Dis « ajoute à ma note ${title} … » pour la compléter.` };
    await mkdir(folder, { recursive: true });
    // Un lien posé à la place de la note mènerait ailleurs : refusé.
    const link = await lstat(target).catch(() => null);
    if (link && !link.isFile()) return { ok: false, text: `Je ne peux pas écrire dans « ${title} » : ce n'est pas un fichier texte ordinaire.` };
    const before = existing ? await this.noteContent(existing) : '';
    const line = body ? noteEntry(body, new Date(this.now())) : '';
    const content = `${before}${before && !before.endsWith('\n') ? '\n' : ''}${line ? `${line}\n` : ''}`;
    if (Buffer.byteLength(content, 'utf8') > MAX_NOTE_BYTES) {
      return { ok: false, text: `La note « ${title} » est pleine. Commence une autre note, par exemple « ${title} 2 ».` };
    }
    const temporary = `${target}.${this.id()}.tmp`;
    await writeFile(temporary, content, 'utf8');
    await rename(temporary, target);
    // « C'est noté » seulement si le fichier relu porte bien le texte.
    const written = await readFile(target, 'utf8').catch(() => null);
    if (written !== content) return { ok: false, text: `Je n'ai pas pu écrire dans la note « ${title} » : le fichier n'a pas gardé le texte.` };
    return noteWrittenReply(title, body, !existing && title !== QUICK_NOTE_NAME);
  }

  private async readNoteAction(wanted: string | undefined): Promise<PenseBeteResult> {
    const notes = await this.listNotes();
    if (!wanted) {
      const quick = notes.find((note) => note.name === QUICK_NOTE_NAME);
      if (quick) return noteReadReply(QUICK_NOTE_NAME, await this.noteContent(quick), true);
      const latest = notes[0];
      if (latest) return noteReadReply(latest.name, await this.noteContent(latest), true);
      return notesListReply([], []);
    }
    const title = findNote(notes.map((note) => note.name), wanted);
    const note = notes.find((other) => other.name === title);
    if (note) return noteReadReply(note.name, await this.noteContent(note));
    // Pas de note à ce nom : ce qui en parle dans les autres.
    return this.searchNotesAction(wanted);
  }

  private async searchNotesAction(query: string): Promise<PenseBeteResult> {
    const notes = await this.listNotes();
    const loaded: Array<{ name: string; content: string }> = [];
    let bytes = 0;
    for (const note of notes) {
      if (bytes + note.size > SEARCH_BYTES) break;
      bytes += note.size;
      loaded.push({ name: note.name, content: await this.noteContent(note).catch(() => '') });
    }
    return notesSearchReply(query, searchNotes(loaded, query));
  }

  private async listNotesAction(): Promise<PenseBeteResult> {
    const notes = await this.listNotes();
    const quick = notes.find((note) => note.name === QUICK_NOTE_NAME);
    return notesListReply(notes.map((note) => note.name), quick ? noteLines(await this.noteContent(quick)) : []);
  }

  private async deleteNote(wanted: string): Promise<PenseBeteResult> {
    const folder = this.notesFolder();
    const notes = await this.listNotes(folder);
    const title = findNote(notes.map((note) => note.name), wanted);
    const note = notes.find((other) => other.name === title);
    if (!note) return { ok: false, nothing: true, text: `Je ne trouve pas de note « ${tidyNoteName(wanted) || wanted} ».` };
    const trash = join(folder, NOTES_TRASH_NAME);
    await mkdir(trash, { recursive: true });
    let target = this.notePath(note.name, trash);
    for (let copy = 2; target && (await stat(target).catch(() => null)) && copy < 100; copy += 1) {
      target = this.notePath(`${note.name} ${copy}`, trash);
    }
    if (!target) return { ok: false, text: `Je n'ai pas pu mettre « ${note.name} » de côté.` };
    await rename(note.path, target);
    return {
      ok: true,
      changed: true,
      text: `J'ai mis la note « ${note.name} » dans la corbeille des notes. Rien n'est perdu : dis « restaure la note ${note.name} » pour la reprendre.`,
      spoken: `J'ai mis la note « ${note.name} » à la corbeille.`,
    };
  }

  private async restoreNote(wanted: string): Promise<PenseBeteResult> {
    const folder = this.notesFolder();
    const trash = join(folder, NOTES_TRASH_NAME);
    const gone = await this.listNotes(trash);
    const title = findNote(gone.map((note) => note.name), wanted);
    const note = gone.find((other) => other.name === title);
    if (!note) return { ok: false, nothing: true, text: `Je ne trouve pas de note « ${tidyNoteName(wanted) || wanted} » dans la corbeille des notes.` };
    const name = note.name.replace(/ \d{1,2}$/, '') || note.name;
    const target = this.notePath(name, folder);
    if (!target) return { ok: false, text: `Je n'ai pas pu reprendre « ${note.name} ».` };
    if (await stat(target).catch(() => null)) return { ok: false, text: `Une note « ${name} » existe déjà : je laisse l'ancienne dans la corbeille.` };
    await rename(note.path, target);
    return { ok: true, changed: true, text: `J'ai repris la note « ${name} ».` };
  }

  /* ---------------------------------------------------------------- */
  /* La porte d'entrée                                                  */
  /* ---------------------------------------------------------------- */

  /** Le moment d'un rappel : donné en clair (`dueAt`) ou dit en français (`when`). */
  private moment(input: { when?: string; dueAt?: number; durationMs?: number; byMs?: number }, bare: 'duree' | 'heure'): { dueAt?: number; durationMs?: number; defaultedTime?: boolean; error?: string } {
    if (input.dueAt !== undefined) return { dueAt: input.dueAt, ...(input.durationMs ? { durationMs: input.durationMs } : {}) };
    if (input.durationMs !== undefined) return { dueAt: this.now() + input.durationMs, durationMs: input.durationMs };
    if (!input.when) return {};
    const plain = toPhrase(input.when).plain;
    const current = new Date(this.now());
    // Le modèle dit parfois « 10 minutes » sans « dans », ou « 8 h » sans « à » : les deux lectures sont essayées.
    const found = findWhen(plain, current, { bare }) ?? findWhen(plain, current, { bare: bare === 'duree' ? 'heure' : 'duree' });
    if (!found) return { error: `Je n'ai pas compris le moment « ${input.when} ». Dis par exemple « dans une heure » ou « demain à 8 h ».` };
    if (found.past) return { error: 'Ce moment est déjà passé. Donne-moi un autre moment.' };
    return { dueAt: found.at.getTime(), ...(found.durationMs ? { durationMs: found.durationMs } : {}), ...(found.defaultedTime ? { defaultedTime: true } : {}) };
  }

  /**
   * Fait une action. Rien n'est jamais supprimé pour de bon. Supprimer ou vider une liste demande
   * d'abord un oui (`confirm` rendu avec la question), sauf si l'action porte déjà `confirmed`.
   */
  async act(action: PenseBeteAction): Promise<PenseBeteResult> {
    const result = await this.serial(() => this.run(action));
    if (result.changed) {
      this.changed();
      if (action.type.startsWith('reminder')) {
        this.arm();
        if (action.type !== 'reminder-create' && !(await this.isRinging())) this.quiet();
      }
    }
    return result;
  }

  /** Un rappel posé par Jarvis pour autre chose (une livraison, carte 15b) : son identifiant, pour le déplacer ensuite. `null` : pas posé. */
  poserRappel(dueAt: number, text: string): Promise<string | null> {
    return this.serial(async () => {
      const outcome = createReminder(await this.loadReminders(), { kind: 'rappel', dueAt, text }, this.now(), () => this.id());
      if (!outcome.reminder) return null;
      await this.saveReminders(outcome.book);
      this.changed();
      this.arm();
      return outcome.reminder.id;
    }).catch(() => null);
  }

  private async run(action: PenseBeteAction): Promise<PenseBeteResult> {
    const now = this.now();
    const makeId = (): string => this.id();
    switch (action.type) {
      case 'task-add': {
        const outcome = addTasks(await this.loadTasks(), { texts: action.texts, list: action.list }, now, makeId);
        if (outcome.reply.changed) await this.saveTasks(outcome.book);
        return outcome.reply;
      }
      case 'task-check':
      case 'task-uncheck':
      case 'task-delete': {
        const change = action.type === 'task-check' ? 'check' : action.type === 'task-uncheck' ? 'uncheck' : 'delete';
        const outcome = changeTask(await this.loadTasks(), { change, query: action.query, list: action.list }, now);
        if (outcome.reply.changed) await this.saveTasks(outcome.book);
        return outcome.reply.ok ? outcome.reply : { ...outcome.reply, nothing: true };
      }
      case 'tasks-read':
        return readTasks(await this.loadTasks(), action.list);
      case 'lists-read':
        return readLists(await this.loadTasks());
      case 'list-create': {
        const outcome = createList(await this.loadTasks(), action.name, now, makeId);
        if (outcome.reply.changed) await this.saveTasks(outcome.book);
        return outcome.reply;
      }
      case 'list-delete': {
        const book = await this.loadTasks();
        const clear = action.clear === true;
        if (!action.confirmed) {
          const asked = listRemovalQuestion(book, action.name, clear);
          if ('error' in asked) return { ok: false, text: asked.error };
          return { ok: true, text: asked.question, confirm: { ...action, name: asked.list.id === DEFAULT_LIST_ID ? undefined : asked.list.name } };
        }
        const outcome = removeList(book, { name: action.name, clear }, now);
        if (outcome.reply.changed) await this.saveTasks(outcome.book);
        return outcome.reply;
      }
      case 'list-restore': {
        const outcome = restoreList(await this.loadTasks(), action.name);
        if (outcome.reply.changed) await this.saveTasks(outcome.book);
        return outcome.reply;
      }
      case 'reminder-create': {
        const moment = this.moment(action, action.kind === 'minuteur' ? 'duree' : 'heure');
        if (moment.error) return { ok: false, text: moment.error };
        if (moment.dueAt === undefined) {
          return { ok: false, text: action.kind === 'minuteur' ? 'Il me faut une durée, par exemple « 10 minutes ».' : 'Il me faut un moment, par exemple « dans une heure » ou « demain à 8 h ».' };
        }
        const outcome = createReminder(
          await this.loadReminders(),
          { kind: action.kind, dueAt: moment.dueAt, text: action.text, durationMs: moment.durationMs, defaultedTime: action.defaultedTime ?? moment.defaultedTime },
          now,
          makeId,
        );
        if (outcome.reply.changed) await this.saveReminders(outcome.book);
        return outcome.reply;
      }
      case 'reminders-read':
        return readReminders(await this.loadReminders(), action.kind, now);
      case 'reminder-cancel': {
        const outcome = cancelReminders(await this.loadReminders(), action, now);
        if (outcome.reply.changed) await this.saveReminders(outcome.book);
        return outcome.reply.ok ? outcome.reply : { ...outcome.reply, nothing: true };
      }
      case 'reminder-postpone': {
        let change: { byMs?: number; dueAt?: number; durationMs?: number } = {};
        if (action.dueAt !== undefined) change = { dueAt: action.dueAt, ...(action.durationMs ? { durationMs: action.durationMs } : {}) };
        else if (action.byMs) change = { byMs: action.byMs };
        else if (action.when) {
          // « de dix minutes », « encore 10 minutes » : une durée ; « à 8 h », « demain matin » : un moment.
          const by = action.correct ? null : readDuration(toPhrase(action.when).plain.replace(/^(?:(?:de|d|dans|encore|pour) )+/, '').replace(/ (?:de plus|en plus|plus tard)$/, ''));
          if (by) change = { byMs: by };
          else {
            const moment = this.moment({ when: action.when }, 'heure');
            if (moment.error) return { ok: false, text: moment.error };
            if (moment.dueAt !== undefined) change = { dueAt: moment.dueAt };
          }
        }
        if (change.dueAt === undefined && !change.byMs) return { ok: false, text: 'De combien de temps, ou à quelle heure ?' };
        const outcome = postponeReminder(await this.loadReminders(), action, change, now);
        if (outcome.reply.changed) await this.saveReminders(outcome.book);
        return outcome.reply.ok ? outcome.reply : { ...outcome.reply, nothing: true };
      }
      case 'reminder-ack': {
        const outcome = acknowledgeReminders(await this.loadReminders(), action.id ? { id: action.id } : {}, now);
        if (outcome.reply.changed) await this.saveReminders(outcome.book);
        return outcome.reply.changed ? outcome.reply : { ...outcome.reply, nothing: true };
      }
      case 'note-write':
        return this.writeNote(action.text, action.note);
      case 'note-read':
        return this.readNoteAction(action.note);
      case 'notes-list':
        return this.listNotesAction();
      case 'notes-search':
        return this.searchNotesAction(action.query);
      case 'note-delete':
        return this.deleteNote(action.note);
      case 'note-restore':
        return this.restoreNote(action.note);
    }
  }

  /** Ce que les règles ont besoin de savoir pour lire une phrase. */
  async context(): Promise<{ lists: string[]; notes: string[]; ringing: boolean }> {
    const [tasks, notes, ringing] = await Promise.all([this.loadTasks(), this.listNotes().catch(() => []), this.isRinging().catch(() => false)]);
    return { lists: liveLists(tasks).map((list) => list.name), notes: notes.map((note) => note.name), ringing };
  }

  /** Carte 04n — les minuteurs qui tournent, tels qu'on les dit : de quoi comprendre « enlève-le ». */
  async running(): Promise<{ timers: string[]; named: RunningTimer[] }> {
    const now = this.now();
    const { reminders } = await this.loadReminders();
    const live = reminders.filter((one) => one.kind === 'minuteur' && one.state === 'attente');
    const timers = live.map((one) => describeReminder(one, now));
    return { timers, named: live.map((one, i) => ({ id: one.id, name: timers[i]!.split(', encore')[0]! })) };
  }

  /** Ce qui reste à faire et ce qui va sonner, avec leurs dates : le point du retour (lot 6). */
  async ahead(): Promise<Pick<DayFacts, 'tasks' | 'reminders'>> {
    const [tasks, reminders] = await Promise.all([this.loadTasks(), this.loadReminders()]);
    return {
      tasks: liveLists(tasks).flatMap((list) => list.items.filter((item) => stateOf(item) === 'open').map(({ id, text, createdAt }) => ({ id, text, createdAt }))),
      reminders: reminders.reminders.filter((one) => one.state === 'attente').map(({ kind, text, dueAt }) => ({ kind, text, dueAt })),
    };
  }

  /** Carte 15a — « où j'en étais ? » : les listes entières, les rappels à venir et le texte des notes. */
  async pourLePoint(): Promise<{ listes: TaskList[]; rappels: { text: string; dueAt: number }[]; notes: { name: string; content: string }[]; notesIllisibles: number }> {
    const [tasks, { reminders }, files] = await Promise.all([this.loadTasks(), this.loadReminders(), this.listNotes()]);
    const notes = await Promise.all(files.map(async (note) => ({ name: note.name, content: note.size > MAX_NOTE_BYTES * 2 ? null : await this.noteContent(note).catch(() => null) })));
    return {
      listes: liveLists(tasks),
      rappels: reminders.filter((one) => one.kind === 'rappel' && one.state === 'attente').map(({ text, dueAt }) => ({ text, dueAt })),
      notes: notes.flatMap(({ name, content }) => (content === null ? [] : [{ name, content }])),
      notesIllisibles: notes.filter((one) => one.content === null).length,
    };
  }

  /** Tout ce qu'un écran affiche. */
  async snapshot(): Promise<PenseBeteSnapshot> {
    const now = this.now();
    const [tasks, reminders, notes] = await Promise.all([this.loadTasks(), this.loadReminders(), this.listNotes().catch(() => [])]);
    const order: Record<string, number> = { sonne: 0, attente: 1, fini: 2, annule: 2 };
    const live = reminders.reminders.filter((reminder) => reminder.state === 'attente' || reminder.state === 'sonne');
    const past = reminders.reminders
      .filter((reminder) => reminder.state === 'fini' || reminder.state === 'annule')
      .sort((a, b) => (b.doneAt ?? b.dueAt) - (a.doneAt ?? a.dueAt))
      .slice(0, SNAPSHOT_PAST_REMINDERS);
    return {
      lists: liveLists(tasks).map((list) => ({
        id: list.id,
        name: list.name,
        main: list.id === DEFAULT_LIST_ID,
        open: list.items.filter((item) => stateOf(item) === 'open').map((item) => ({ id: item.id, text: item.text })),
        past: list.items
          .filter((item) => stateOf(item) !== 'open')
          .sort((a, b) => (b.deletedAt ?? b.doneAt ?? 0) - (a.deletedAt ?? a.doneAt ?? 0))
          .slice(0, SNAPSHOT_PAST_TASKS)
          .map((item) => ({ id: item.id, text: item.text, state: stateOf(item) === 'done' ? ('done' as const) : ('gone' as const) })),
      })),
      reminders: [...live.sort((a, b) => (order[a.state] ?? 3) - (order[b.state] ?? 3) || a.dueAt - b.dueAt), ...past].map((reminder) => ({
        id: reminder.id,
        kind: reminder.kind,
        text: reminder.text,
        dueAt: reminder.dueAt,
        state: reminder.state,
        missed: reminder.missed === true,
        label: describeReminder(reminder, now),
      })),
      notes: notes.map((note) => ({ name: note.name, updatedAt: note.updatedAt, size: note.size })),
      notesFolder: this.notesFolder(),
      now,
    };
  }
}
