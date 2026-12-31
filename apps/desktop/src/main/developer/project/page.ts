import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { serveStaticDir } from './localStaticServer.js';

/** Le dossier qui s'affiche tel quel : la version construite, sinon une page sans code à traduire. Null : rien à montrer. */
export async function dossierDeLaPage(racine: string): Promise<string | null> {
  if (existsSync(join(racine, 'dist', 'index.html'))) return join(racine, 'dist');
  const page = await readFile(join(racine, 'index.html'), 'utf8').catch(() => null);
  return page !== null && !/<script[^>]+src=["'][^"']+\.(?:tsx?|jsx)["']/i.test(page) ? racine : null;
}

/** Construite avant le dernier changement du code : ce qui s'affiche n'est pas à jour. */
export async function pageVieille(racine: string): Promise<boolean> {
  const construite = await stat(join(racine, 'dist', 'index.html')).catch(() => null);
  if (!construite) return false;
  const aVoir = [join(racine, 'src')];
  for (let vus = 0; aVoir.length && vus < 2_000; ) {
    const dir = aVoir.pop()!;
    for (const un of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      vus += 1;
      const chemin = join(dir, un.name);
      if (un.isDirectory()) aVoir.push(chemin);
      else if (((await stat(chemin).catch(() => null))?.mtimeMs ?? 0) > construite.mtimeMs) return true;
    }
  }
  return false;
}

/** La page d'un projet, servie au seul PC, pour l'afficher à côté de la discussion (carte 18c). Une à la fois. */
export class PageProjet {
  private servie: { projetId: string; url: string; travail: boolean; fermer(): Promise<void> } | null = null;

  view(): { projetId: string; url: string; travail: boolean } | null {
    return this.servie ? { projetId: this.servie.projetId, url: this.servie.url, travail: this.servie.travail } : null;
  }

  async montrer(projetId: string, dossier: string, travail: boolean): Promise<void> {
    await this.fermer();
    const { url, close } = await serveStaticDir(dossier);
    this.servie = { projetId, url, travail, fermer: close };
  }

  async fermer(): Promise<void> {
    const avant = this.servie;
    this.servie = null;
    await avant?.fermer().catch(() => undefined);
  }
}
