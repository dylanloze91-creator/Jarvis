import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { importReply, MAX_IMPORT_BYTES, previewImport, type ImportLine, type ImportResult, type LearningRecord, type Preview, type ToldMemory } from '@jarvis/core';

export interface SouvenirImportDeps {
  /** La fenêtre de Windows « Ouvrir un fichier ». `null` : annulé. */
  pick: () => Promise<string | null>;
  knowledge: {
    listLearning(): Promise<LearningRecord[]>;
    toldMemories(): Promise<ToldMemory[]>;
    importSouvenirs(preview: Preview, picked: ReadonlySet<string>): Promise<ImportResult>;
  };
  /** Le nom de l'utilisateur, pour lire « Untel habite à… ». */
  names: () => Promise<string[]>;
  /** L'apprentissage coupé : les fiches sont gardées, mais Jarvis ne s'en sert pas. */
  used: () => boolean;
}

export type ImportOpened = { ok: true; file: string; lines: ImportLine[]; self?: string } | { ok: false; error: string | null };

/**
 * Réglages → Moi → « Ajouter depuis un fichier » (carte 09i). Le fichier est lu une fois, jamais modifié ni recopié ;
 * rien n'est écrit avant que l'utilisateur valide. La fenêtre ne rend que les numéros des lignes cochées.
 */
export class SouvenirImport {
  private preview: Preview | null = null;

  constructor(private readonly deps: SouvenirImportDeps) {}

  async open(): Promise<ImportOpened> {
    this.preview = null;
    const path = await this.deps.pick();
    if (!path) return { ok: false, error: null };
    if (!/\.(?:md|markdown|txt)$/iu.test(path)) return { ok: false, error: 'Choisis un fichier .md ou .txt.' };
    if ((await stat(path)).size > MAX_IMPORT_BYTES) return { ok: false, error: 'Ce fichier est trop gros pour une liste de souvenirs (200 Ko au plus).' };
    const [records, told, names] = await Promise.all([this.deps.knowledge.listLearning(), this.deps.knowledge.toldMemories(), this.deps.names()]);
    const preview = previewImport(decode(await readFile(path)), { records, told, names });
    if (!preview.lines.length) return { ok: false, error: 'Je n’ai trouvé aucune ligne à lire dans ce fichier.' };
    this.preview = preview;
    return { ok: true, file: basename(path), lines: preview.lines, ...(preview.self ? { self: preview.self } : {}) };
  }

  async apply(ids: readonly string[]): Promise<{ ok: boolean; text: string }> {
    const { preview } = this;
    if (!preview) return { ok: false, text: 'Rouvre le fichier : la liste n’est plus là.' };
    const result = await this.deps.knowledge.importSouvenirs(preview, new Set(ids));
    this.preview = null;
    const unused = result.added + result.replaced > 0 && !this.deps.used();
    return { ok: true, text: `${importReply(result)}${unused ? ' L’apprentissage est coupé dans « Mémoire documentaire » : Jarvis ne s’en servira pas avant que tu le rallumes.' : ''}` };
  }

  cancel(): void {
    this.preview = null;
  }
}

/** Le Bloc-notes enregistre encore parfois en UTF-16 ou dans l'ancien codage de Windows. */
function decode(bytes: Buffer): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
