/**
 * Le texte déposé pour le testeur, et sa réponse (carte 11c). La réponse est liée au texte exact : son
 * empreinte est dans le nom du fichier et dedans.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

export const TOPO_FOLDER = 'C:/dev/jarvis-data/topo';
const KEEP_MS = 14 * 86_400_000;
const OURS = /^(?:topo|reponse)-[0-9a-f]{12}\.json$/;

export interface TopoDeposit {
  /** « 2026-12-29T10 » : le même texte un autre jour demande une autre réponse. */
  horaire: string;
  titre: string;
  texte: string;
  /** Commit de `claude/equipe` lu par Jarvis. */
  commit: string;
  /** 0 : premier jet ; 1 ou 2 : après une correction. */
  correction: number;
  /** `true` : déjà parti, le testeur le relit après coup. */
  envoye: boolean;
  /** Ce que le testeur doit savoir pour le relire ; ne change pas l'empreinte. */
  note?: string;
}

export interface TopoAnswer {
  confirme: boolean;
  erreurs: string[];
}

const answerSchema = z.object({ empreinte: z.string(), confirme: z.boolean(), erreurs: z.array(z.string().transform((one) => one.slice(0, 500))).default([]) });

export function topoDigest({ horaire, titre, texte, correction }: TopoDeposit): string {
  return createHash('sha256').update(`${horaire}\n${correction}\n${titre}\n${texte}`, 'utf8').digest('hex').slice(0, 12);
}

export class TopoFolder {
  constructor(private readonly folder: () => string = () => TOPO_FOLDER) {}

  async deposit(paper: TopoDeposit, now = Date.now()): Promise<string> {
    const digest = topoDigest(paper);
    await mkdir(this.folder(), { recursive: true });
    await this.clean(now);
    // Entier ou absent : le testeur ne lit jamais une moitié de fichier.
    const file = join(this.folder(), `topo-${digest}.json`);
    await writeFile(`${file}.tmp`, JSON.stringify({ empreinte: digest, ...paper }, null, 2), 'utf8');
    await rename(`${file}.tmp`, file);
    return digest;
  }

  /** `null` : pas encore de réponse, ou elle ne vise pas ce texte. */
  async answer(digest: string): Promise<TopoAnswer | null> {
    try {
      const raw = (await readFile(join(this.folder(), `reponse-${digest}.json`), 'utf8')).replace(/^\uFEFF/, '');
      const read = answerSchema.parse(JSON.parse(raw));
      if (read.empreinte !== digest) return null;
      // « Confirmé » avec une erreur notée : ce n'est pas confirmé.
      return { confirme: read.confirme && !read.erreurs.length, erreurs: read.erreurs };
    } catch {
      return null;
    }
  }

  private async clean(now: number): Promise<void> {
    for (const name of await readdir(this.folder()).catch(() => [])) {
      if (!OURS.test(name)) continue;
      const file = join(this.folder(), name);
      const seen = await stat(file).catch(() => null);
      if (seen && now - seen.mtimeMs > KEEP_MS) await rm(file, { force: true }).catch(() => undefined);
    }
  }
}
