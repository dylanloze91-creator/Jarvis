import { access, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { app } from 'electron';
import {
  blankSecrets,
  RECAP_SECTIONS,
  parseSettings,
  summarize,
  type Conversation,
  type ConversationStore,
  type ConversationSummary,
  type Settings,
} from '@jarvis/core';
import { BACKUP_SUFFIX, jsonParser, readStateFile, writeStateFile } from './safeFile.js';

const SETTINGS_FILE = 'settings.json';
/** Même lecteur à la lecture et pour juger la version précédente avant d'en faire le `.bak`. */
const parseSettingsFile = jsonParser((data) => parseSettings(data));
const HISTORY_DIR = 'conversations';

function userDataPath(...segments: string[]): string {
  return join(app.getPath('userData'), ...segments);
}

export async function settingsFileExists(): Promise<boolean> {
  try {
    await access(userDataPath(SETTINGS_FILE));
    return true;
  } catch {
    return false;
  }
}

export async function readSettings(): Promise<Settings> {
  // 5.0.64 (P12) : un fichier illisible (coupure pendant l'écriture) donnait des réglages
  // vides, aussitôt réécrits par le premier enregistrement : clés et comptes perdus sans
  // un mot. 5.0.78 : il est mis de côté en `settings.json.corrompu` et la version
  // précédente (`settings.json.bak`) est reprise ; sans elle, les défauts.
  try {
    const read = await readStateFile(userDataPath(SETTINGS_FILE), parseSettingsFile, {
      asideSuffix: 'corrompu',
    });
    return read.status === 'ok' || read.status === 'restored' ? read.value : parseSettings({});
  } catch {
    return parseSettings({});
  }
}

/**
 * File d'écriture. Le JSON est figé à l'appel : deux enregistrements
 * rapprochés ne doivent pas se dépasser, sinon le disque garde l'ancien.
 */
export function createSerialQueue(): (task: () => Promise<void>) => Promise<void> {
  let tail: Promise<void> = Promise.resolve();
  return (task) => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}

const enqueueSettingsWrite = createSerialQueue();

/** Quand le coffre est disponible, `settings.json` ne garde plus les clés. */
let stripSecretsOnDisk = false;

export function setSettingsDiskStripsSecrets(value: boolean): void {
  stripSecretsOnDisk = value;
}

export function writeSettings(settings: Settings): Promise<void> {
  const stored = stripSecretsOnDisk ? blankSecrets(settings) : settings;
  const body = JSON.stringify(stored, null, 2);
  return enqueueSettingsWrite(async () => {
    // Écriture sûre (P12, 5.0.78) : temporaire forcé sur le disque, version précédente
    // gardée en `.bak`, puis renommage. Une coupure ne laisse jamais un fichier vide.
    await writeStateFile(userDataPath(SETTINGS_FILE), body, { parse: parseSettingsFile });
  });
}

/** Un fichier de discussion qui se lit : un identifiant et une liste de messages. */
const parseConversation = jsonParser((data) => {
  const conversation = data as Partial<Conversation> | null;
  if (!conversation || typeof conversation.id !== 'string' || !Array.isArray(conversation.messages)) throw new Error('discussion illisible');
  // Un résumé d'une autre forme (autre version) : la discussion se lit quand même, il sera refait.
  if (conversation.recap && !RECAP_SECTIONS.every(({ key }) => Array.isArray(conversation.recap?.[key]))) delete conversation.recap;
  return conversation as Conversation;
});

/** Fichier tenu un instant par l'antivirus ou une lecture : on réessaie avant d'abandonner. */
const LOCKED_RETRIES_MS = [40, 120, 300, 700];
async function whenUnlocked<T>(task: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? '';
      const wait = LOCKED_RETRIES_MS[attempt];
      if (wait === undefined || !['EPERM', 'EBUSY', 'EACCES'].includes(code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/**
 * Historique sur disque : un fichier JSON par conversation, ce qui évite toute
 * dépendance native et garde les données lisibles par l'utilisateur.
 *
 * 25 décembre 2026 (lot 5a) : le PC, le téléphone et les enceintes écrivent dans la même discussion.
 * Lectures et écritures d'une discussion passent l'une après l'autre (`locked`), un tour ne fait
 * qu'ajouter ses messages (`update`), et le fichier est écrit sans jamais être laissé vide ou à moitié
 * (`writeStateFile`, version d'avant gardée en `.bak`).
 */
export class FileConversationStore implements ConversationStore {
  private readonly dir = userDataPath(HISTORY_DIR);
  /** Un verrou par discussion : la suite attend la fin de ce qui précède. */
  private readonly locks = new Map<string, Promise<void>>();

  async list(): Promise<ConversationSummary[]> {
    const conversations = await this.readAll();
    return conversations.sort((a, b) => b.updatedAt - a.updatedAt).map(summarize);
  }

  /** Les discussions qui ont encore un fichier, même illisible ou mis de côté. `null` : dossier absent, on ne sait pas. */
  async ids(): Promise<string[] | null> {
    const files = await readdir(this.dir).catch(() => null);
    return files && [...new Set(files.filter((file) => file.includes('.json')).map((file) => file.slice(0, file.indexOf('.json'))))];
  }

  async get(id: string): Promise<Conversation | null> {
    return this.locked(id, () => this.read(id).catch(() => null));
  }

  async save(conversation: Conversation): Promise<void> {
    await this.locked(conversation.id, () => this.write(conversation));
  }

  async update(id: string, change: (stored: Conversation | null) => Conversation | null): Promise<Conversation | null> {
    return this.locked(id, async () => {
      const stored = await this.read(id);
      const next = change(stored);
      if (next) await this.write(next);
      return next ?? stored;
    });
  }

  async remove(id: string): Promise<void> {
    await this.locked(id, async () => {
      // Supprimée pour de bon : sa copie de secours aussi.
      await rm(`${this.pathFor(id)}${BACKUP_SUFFIX}`, { force: true });
      await rm(this.pathFor(id), { force: true });
    });
  }

  async clear(): Promise<void> {
    await rm(this.dir, { recursive: true, force: true });
  }

  private locked<T>(id: string, task: () => Promise<T>): Promise<T> {
    const key = sanitize(id);
    const run = (this.locks.get(key) ?? Promise.resolve()).then(task);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.locks.set(key, tail);
    void tail.then(() => {
      if (this.locks.get(key) === tail) this.locks.delete(key);
    });
    return run;
  }

  /**
   * `null` : pas de fichier, ou illisible sans copie de secours (il est alors mis de côté, jamais effacé).
   * Un fichier qui existe mais ne s'ouvre pas (tenu par un autre programme) lève une erreur : pris pour
   * absent, `update` écrirait une discussion presque vide par-dessus la vraie.
   */
  private async read(id: string): Promise<Conversation | null> {
    const read = await whenUnlocked(() => readStateFile(this.pathFor(id), parseConversation));
    return read.status === 'ok' || read.status === 'restored' ? read.value : null;
  }

  private write(conversation: Conversation): Promise<void> {
    const body = JSON.stringify(conversation, null, 2);
    return whenUnlocked(() => writeStateFile(this.pathFor(conversation.id), body, { parse: parseConversation }));
  }

  private pathFor(id: string): string {
    return join(this.dir, `${sanitize(id)}.json`);
  }

  private async readAll(): Promise<Conversation[]> {
    let files: string[];
    try {
      files = await readdir(this.dir);
    } catch {
      return [];
    }

    const conversations: Conversation[] = [];
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        conversations.push(parseConversation(await readFile(join(this.dir, file))));
      } catch {
        // Un fichier corrompu ne doit pas rendre tout l'historique illisible : sa copie de secours est reprise.
        const restored = await this.get(file.slice(0, -'.json'.length));
        if (restored) conversations.push(restored);
      }
    }
    return conversations;
  }
}

function sanitize(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}
