/**
 * Le zip fait pour l'utilisateur (24 décembre 2026, outils manquants, lot 3a). Il reprend les
 * en-têtes du zip des sauvegardes (`@jarvis/core`, `backup/zip.ts`), avec en plus la compression
 * (`node:zlib`) et les noms accentués lisibles par Windows. Aucune dépendance.
 *
 * Le zip est écrit sous un nom de passage, relu en entier (chaque fichier décompressé et comparé),
 * puis seulement mis à sa place : « compressé » n'est jamais dit d'un zip abîmé.
 */
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { link, lstat, open, readdir, rename, rm, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { createDeflateRaw, createInflateRaw } from 'node:zlib';
import { crc32Finish, crc32Update, isSecretPath, zipCentralDirectory, zipLocalHeader, type ZipCentralEntry } from '@jarvis/core';

/** Bornes d'un zip demandé à la voix : au-delà, c'est une sauvegarde, pas un zip à la demande. */
export const ZIP_MAX_BYTES = 500 * 1024 * 1024;
export const ZIP_MAX_FILES = 2_000;

export interface ZipFile {
  source: string;
  zipPath: string;
  size: number;
  modified: Date;
}

export interface ZipPlan {
  files: ZipFile[];
  bytes: number;
  /** Fichiers laissés de côté : clés et mots de passe. */
  secrets: string[];
  /** Raccourcis et liens, jamais suivis. */
  links: number;
}

export class ZipLimitError extends Error {
  constructor(readonly limit: 'taille' | 'nombre') {
    super(`zip trop grand : ${limit}`);
  }
}

/** Ce qui ira dans le zip. `excluded` : dossiers à ne jamais y mettre (données de Jarvis). */
export async function planZip(source: string, excluded: (path: string) => boolean = () => false): Promise<ZipPlan> {
  const plan: ZipPlan = { files: [], bytes: 0, secrets: [], links: 0 };
  const root = basename(source);
  const add = async (path: string, zipPath: string): Promise<void> => {
    if (excluded(path)) return;
    const info = await lstat(path);
    if (info.isSymbolicLink()) {
      plan.links += 1;
      return;
    }
    if (info.isDirectory()) {
      for (const name of (await readdir(path)).sort()) await add(join(path, name), `${zipPath}/${name}`);
      return;
    }
    if (!info.isFile()) return;
    if (isSecretPath(path)) {
      plan.secrets.push(basename(path));
      return;
    }
    plan.bytes += info.size;
    if (plan.bytes > ZIP_MAX_BYTES) throw new ZipLimitError('taille');
    if (plan.files.length + 1 > ZIP_MAX_FILES) throw new ZipLimitError('nombre');
    plan.files.push({ source: path, zipPath, size: info.size, modified: info.mtime });
  };
  await add(source, root);
  return plan;
}

/** Un zip garde l'heure locale, sans fuseau : l'heure du PC est recopiée telle qu'on la lit. */
function localClock(at: Date): Date {
  const shifted = new Date(at.getTime() - at.getTimezoneOffset() * 60_000);
  return shifted.getUTCFullYear() < 1980 ? new Date(Date.UTC(1980, 0, 1)) : shifted;
}

async function writeAt(file: FileHandle, data: Uint8Array, position: number): Promise<number> {
  let done = 0;
  while (done < data.byteLength) {
    const { bytesWritten } = await file.write(data, done, data.byteLength - done, position + done);
    done += bytesWritten;
  }
  return position + done;
}

async function compressInto(file: FileHandle, entry: ZipFile, offset: number, signal?: AbortSignal): Promise<{ central: ZipCentralEntry; end: number }> {
  const at = localClock(entry.modified);
  // L'en-tête est écrit deux fois : d'abord pour garder sa place, puis avec les vraies tailles.
  let position = await writeAt(file, zipLocalHeader(entry.zipPath, 0, 0, at, { compressed: 0 }), offset);
  let crc = 0xffffffff;
  let size = 0;
  let compressed = 0;
  const input = createReadStream(entry.source);
  const deflate = createDeflateRaw();
  input.on('data', (chunk) => {
    const block = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    crc = crc32Update(crc, block);
    size += block.byteLength;
  });
  input.on('error', (error) => deflate.destroy(error));
  const stop = (): void => void deflate.destroy(new DOMException('Annulé', 'AbortError'));
  signal?.addEventListener('abort', stop, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('Annulé', 'AbortError');
    for await (const chunk of input.pipe(deflate) as AsyncIterable<Buffer>) {
      position = await writeAt(file, chunk, position);
      compressed += chunk.byteLength;
    }
  } finally {
    signal?.removeEventListener('abort', stop);
    input.destroy();
  }
  const deflated = { compressed };
  const sum = crc32Finish(crc);
  await writeAt(file, zipLocalHeader(entry.zipPath, sum, size, at, deflated), offset);
  return { central: { path: entry.zipPath, crc: sum, size, offset, deflated, at }, end: position };
}

/** Relit le zip : chaque fichier est décompressé, sa taille et son empreinte comparées. Rend les noms abîmés. */
export async function checkZip(path: string, entries: readonly ZipCentralEntry[]): Promise<string[]> {
  const wrong: string[] = [];
  for (const entry of entries) {
    const start = entry.offset + zipLocalHeader(entry.path, 0, 0).byteLength;
    const compressed = entry.deflated?.compressed ?? entry.size;
    let crc = 0xffffffff;
    let size = 0;
    try {
      const input = createReadStream(path, { start, end: start + compressed - 1 });
      const inflate = createInflateRaw();
      input.on('error', (error) => inflate.destroy(error));
      for await (const chunk of input.pipe(inflate) as AsyncIterable<Buffer>) {
        crc = crc32Update(crc, chunk);
        size += chunk.byteLength;
      }
      if (size !== entry.size || crc32Finish(crc) !== entry.crc) wrong.push(entry.path);
    } catch {
      wrong.push(entry.path);
    }
  }
  return wrong;
}

/** Le premier nom libre : « Factures.zip », « Factures (2).zip »… Jamais un zip écrasé. */
export function freeZipPath(folder: string, stem: string): Promise<string> {
  return freePath(folder, stem, '.zip');
}

/** « devis.pdf », sinon « devis (2).pdf » : jamais par-dessus un fichier déjà là. */
export async function freePath(folder: string, stem: string, extension: string): Promise<string> {
  for (let index = 1; index < 100; index += 1) {
    const path = join(folder, index === 1 ? `${stem}${extension}` : `${stem} (${index})${extension}`);
    const taken = await lstat(path).then(
      () => true,
      () => false,
    );
    if (!taken) return path;
  }
  return join(folder, `${stem} ${randomBytes(3).toString('hex')}${extension}`);
}

/** Écrit, relit, puis met à sa place. Une erreur ou un arrêt ne laisse rien derrière. */
export async function writeZip(target: string, plan: ZipPlan, signal?: AbortSignal): Promise<{ bytes: number }> {
  const partial = join(dirname(target), `.jarvis-${randomBytes(4).toString('hex')}.zip.partiel`);
  const file = await open(partial, 'wx');
  try {
    const central: ZipCentralEntry[] = [];
    let offset = 0;
    try {
      for (const entry of plan.files) {
        const written = await compressInto(file, entry, offset, signal);
        central.push(written.central);
        offset = written.end;
      }
      offset = await writeAt(file, zipCentralDirectory(central, offset), offset);
    } finally {
      await file.close();
    }
    const wrong = await checkZip(partial, central);
    if (wrong.length) throw new Error(`zip relu avec des erreurs : ${wrong.slice(0, 3).join(', ')}`);
    await placeWithoutOverwrite(partial, target);
    return { bytes: offset };
  } finally {
    await rm(partial, { force: true }).catch(() => undefined);
  }
}

/** `rename` écrase sans prévenir sous Windows : un lien d'abord, qui échoue si le nom est pris. */
async function placeWithoutOverwrite(partial: string, target: string): Promise<void> {
  try {
    await link(partial, target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw error;
    // Disque sans liens (clé USB en exFAT) : le nom vient d'être vu libre.
    await rename(partial, target);
  }
}
