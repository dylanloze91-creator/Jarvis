import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const sameButLineEndings = (a: Buffer, b: Buffer): boolean =>
  a.equals(b) ||
  a.toString('latin1').replace(/\r\n/g, '\n') === b.toString('latin1').replace(/\r\n/g, '\n');

/**
 * Recopie un fichier de la copie isolée dans le projet, sauf si la fusion l'y a déjà mis.
 * Le recopier avec d'autres fins de ligne le montrerait « modifié » à Git sous Windows :
 * la modification suivante du projet serait refusée (carte 03z).
 */
export async function deliverFile(src: string, dst: string): Promise<void> {
  if (existsSync(dst) && sameButLineEndings(await readFile(src), await readFile(dst))) return;
  await mkdir(dirname(dst), { recursive: true });
  await copyFile(src, dst);
}
