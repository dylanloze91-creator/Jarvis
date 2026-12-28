import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Le premier numéro libre sur le disque, pris tout de suite (création exclusive) : la discussion et le Holo desk
 * peuvent ajouter une version à la même pièce sans jamais écraser celle de l'autre.
 */
export async function reserverNumero(chemin: string, depuis: number): Promise<number> {
  const pris = (await readdir(chemin)).map((nom) => Number(/^v(\d{1,6})[.-]/.exec(nom)?.[1] ?? 0));
  for (let numero = Math.max(depuis, ...pris.map((n) => n + 1)); ; numero += 1) {
    try {
      await writeFile(join(chemin, `v${numero}.scad`), '', { flag: 'wx' });
      return numero;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}
