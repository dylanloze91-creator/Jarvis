/**
 * Les mots laissés à l'équipe (carte 11a) : un fichier par mot, dans un dossier du PC, jamais dans le dépôt.
 *
 * `mot-<id>.json` est écrit par Jarvis et ne change plus ; `recu-<id>-<poste>.json` par l'agent qui l'a lu
 * (`equipe/messages.mjs`). Personne n'écrit dans le fichier d'un autre : rien à verrouiller.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { motSchema, recuSchema, type MotEquipe, type RecuEquipe } from '@jarvis/core';

export const DOSSIER_MOTS = 'equipe-messages';
const MOT = /^mot-[\w-]+\.json$/;
const RECU = /^recu-[\w-]+\.json$/;

/** Heure universelle, au millième : le dernier mot est le dernier nom, même au changement d'heure. */
const nouvelId = (at: number): string => `${new Date(at).toISOString().replace(/[-:.Z]/g, '').replace('T', '-')}-${randomBytes(3).toString('hex')}`;

export class BoiteEquipe {
  private dernier = 0;

  constructor(private readonly dossier: () => string | null) {}

  /** Écrit le mot, puis le relit. Lève si rien n'est gardé : « c'est noté » est vrai ou n'est pas dit. */
  async laisser(mot: Omit<MotEquipe, 'version' | 'id' | 'le'>, now: number): Promise<MotEquipe> {
    const base = this.dossier();
    if (!base) throw new Error('pas de dossier de l’équipe');
    const dossier = join(base, DOSSIER_MOTS);
    await mkdir(dossier, { recursive: true });
    // Deux mots dans le même millième gardent leur ordre : « pause », puis « reprenez ».
    this.dernier = Math.max(now, this.dernier + 1);
    const entier = motSchema.parse({ version: 1, id: nouvelId(this.dernier), le: new Date(now).toISOString(), ...mot });
    const fichier = join(dossier, `mot-${entier.id}.json`);
    // Entier ou absent : un agent ne lit jamais une moitié de mot.
    await writeFile(`${fichier}.tmp`, `${JSON.stringify(entier, null, 2)}\n`, 'utf8');
    await rename(`${fichier}.tmp`, fichier);
    return motSchema.parse(JSON.parse(await readFile(fichier, 'utf8')));
  }

  /** Les mots et les reçus, du plus ancien au plus récent. Un fichier illisible est ignoré. */
  async lire(): Promise<{ mots: MotEquipe[]; recus: RecuEquipe[] }> {
    const base = this.dossier();
    const dossier = base && join(base, DOSSIER_MOTS);
    const noms = dossier ? (await readdir(dossier).catch(() => [])).sort() : [];
    const tous = async <T>(forme: RegExp, schema: { safeParse(data: unknown): { success: true; data: T } | { success: false } }): Promise<T[]> => {
      const lus = await Promise.all(
        noms.filter((nom) => forme.test(nom)).map(async (nom) => {
          try {
            const lu = schema.safeParse(JSON.parse((await readFile(join(dossier!, nom), 'utf8')).replace(/^\uFEFF/, '')));
            return lu.success ? lu.data : null;
          } catch {
            return null;
          }
        }),
      );
      return lus.filter((one): one is Awaited<T> & T => one !== null);
    };
    const [mots, recus] = await Promise.all([tous<MotEquipe>(MOT, motSchema), tous<RecuEquipe>(RECU, recuSchema)]);
    return { mots, recus };
  }
}
