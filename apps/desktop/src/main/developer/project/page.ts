import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { serveStaticDir } from './localStaticServer.js';
import { compter } from './suppression.js';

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

/** Un programme construit avant le dernier changement du code. Une minute de marge : la construction touche ses propres fichiers. */
export async function programmeVieux(racine: string, programme: string): Promise<boolean> {
  const fait = await stat(programme).catch(() => null);
  const { modifieLe } = await compter(racine).catch(() => ({ modifieLe: null }));
  return fait !== null && modifieLe !== null && modifieLe > fait.mtimeMs + 60_000;
}

/** La page d'un projet, servie au seul PC, pour l'afficher à côté de la discussion (carte 18c). Une à la fois. */
export class PageProjet {
  private servie: { projetId: string; url: string; travail: boolean; fermer(): Promise<void> } | null = null;

  private demande = 0;
  private file: Promise<void> = Promise.resolve();

  view(): { projetId: string; url: string; travail: boolean } | null {
    return this.servie ? { projetId: this.servie.projetId, url: this.servie.url, travail: this.servie.travail } : null;
  }

  montrer(projetId: string, dossier: string, travail: boolean): Promise<void> {
    return this.suivante({ projetId, dossier, travail });
  }

  fermer(): Promise<void> {
    return this.suivante(null);
  }

  /** Une demande après l'autre, et seule la dernière compte : jamais deux serveurs, jamais la page d'un projet quitté. */
  private suivante(page: { projetId: string; dossier: string; travail: boolean } | null): Promise<void> {
    const numero = ++this.demande;
    const faite = this.file.then(async () => {
      if (numero !== this.demande) return;
      const avant = this.servie;
      this.servie = null;
      await avant?.fermer().catch(() => undefined);
      if (!page) return;
      const { url, close } = await serveStaticDir(page.dossier);
      this.servie = { projetId: page.projetId, url, travail: page.travail, fermer: close };
    });
    this.file = faite.catch(() => undefined);
    return faite;
  }
}
