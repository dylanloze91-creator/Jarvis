/**
 * L'aperçu d'un bandeau (carte 15e), écrit dans Documents. Le nom et le dossier sont choisis ici, jamais par la fenêtre ;
 * seule une vraie image JPEG est écrite, et un fichier déjà là n'est jamais remplacé.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const DOSSIER_APERCUS = 'Aperçus de bandeaux';
const OCTETS_MAX = 60_000_000;

export async function enregistrerApercu(documents: string, octets: unknown, publier: unknown, now = new Date()): Promise<{ ok: boolean; text: string }> {
  const image = octets instanceof ArrayBuffer ? Buffer.from(octets) : octets instanceof Uint8Array ? Buffer.from(octets.buffer, octets.byteOffset, octets.byteLength) : null;
  if (!image || image.length < 100 || image.length > OCTETS_MAX || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) return { ok: false, text: 'Cet aperçu n’est pas une image : rien n’est enregistré.' };
  const deux = (value: number): string => String(value).padStart(2, '0');
  const base = `bandeau-${now.getFullYear()}-${deux(now.getMonth() + 1)}-${deux(now.getDate())}-${deux(now.getHours())}h${deux(now.getMinutes())}${publier === true ? '-a-publier' : ''}`;
  const dossier = join(documents, DOSSIER_APERCUS);
  try {
    await mkdir(dossier, { recursive: true });
    for (let essai = 1; essai <= 50; essai += 1) {
      const nom = `${base}${essai > 1 ? `-${essai}` : ''}.jpg`;
      try {
        await writeFile(join(dossier, nom), image, { flag: 'wx' });
        return { ok: true, text: `Enregistré : « ${nom} », dans Documents, dossier « ${DOSSIER_APERCUS} ».` };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
    }
  } catch {
    // Dit juste après.
  }
  return { ok: false, text: 'L’aperçu n’a pas pu être écrit dans Documents.' };
}
