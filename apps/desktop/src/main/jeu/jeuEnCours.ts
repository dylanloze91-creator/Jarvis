/**
 * Dire aux autres programmes de Dylan qu'un jeu tourne (carte 09h) : VX et les essais de l'équipe ne chargent alors
 * aucun modèle. Un petit fichier dans le dossier partagé avec VX (`docs/specs/jarvis-et-vx.md`) : qui l'a écrit et
 * jusqu'à quand il vaut, jamais le nom du jeu. Renouvelé pendant la partie, effacé à la fin ; trop vieux, ou écrit
 * par un programme fermé, il ne compte pas : un Jarvis arrêté d'un coup ne bloque personne plus d'une minute.
 */
import { readFileSync, rmSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const FICHIER_JEU = 'jeu.json';
export const JEU_VALABLE_MS = 60_000;
export const JEU_RENOUVELE_MS = 20_000;

export interface JeuEnCoursDeps {
  dossier: () => string;
  pid?: number;
  renouvelerMs?: number;
}

export class JeuEnCours {
  private minuterie: NodeJS.Timeout | null = null;
  /** Une écriture à la fois : un renouvellement en retard ne fait pas revenir un fichier effacé. */
  private suite: Promise<void> = Promise.resolve();

  constructor(private readonly deps: JeuEnCoursDeps) {}

  commence(): void {
    if (this.minuterie) return;
    this.minuterie = setInterval(() => this.renouveler(), this.deps.renouvelerMs ?? JEU_RENOUVELE_MS);
    this.minuterie.unref?.();
    this.renouveler();
  }

  /** La partie est finie. */
  finie(): void {
    if (!this.minuterie) return;
    clearInterval(this.minuterie);
    this.minuterie = null;
    this.suite = this.suite.then(() => this.effacer());
  }

  /** Jarvis se ferme : il ne saurait plus dire la fin de la partie. */
  quitter(): void {
    if (!this.minuterie) return;
    clearInterval(this.minuterie);
    this.minuterie = null;
    try {
      if (this.estLeMien(readFileSync(this.chemin, 'utf8'))) rmSync(this.chemin, { force: true });
    } catch {
      // Il ne comptera plus dans une minute.
    }
  }

  /** Essais. */
  pret(): Promise<void> {
    return this.suite;
  }

  private get chemin(): string {
    return join(this.deps.dossier(), FICHIER_JEU);
  }

  private get pid(): number {
    return this.deps.pid ?? process.pid;
  }

  private renouveler(): void {
    this.suite = this.suite.then(async () => {
      if (!this.minuterie) return;
      const brouillon = `${this.chemin}.${this.pid}`;
      try {
        await mkdir(this.deps.dossier(), { recursive: true });
        await writeFile(brouillon, JSON.stringify({ version: 1, pid: this.pid, jusqua: new Date(Date.now() + JEU_VALABLE_MS).toISOString() }));
        // Fermé pendant l'écriture : le fichier ne doit pas revenir.
        if (this.minuterie) await rename(brouillon, this.chemin);
        else await rm(brouillon, { force: true });
      } catch {
        // Dossier en panne ou fichier tenu un instant : refait dans vingt secondes.
        await rm(brouillon, { force: true }).catch(() => undefined);
      }
    });
  }

  /** Seulement le sien : un autre Jarvis (celui d'essai) voit la même partie. */
  private estLeMien(texte: string): boolean {
    return (JSON.parse(texte) as { pid?: number }).pid === this.pid;
  }

  private async effacer(): Promise<void> {
    try {
      if (this.estLeMien(await readFile(this.chemin, 'utf8'))) await rm(this.chemin, { force: true });
    } catch {
      // Déjà effacé, ou illisible : il ne comptera plus dans une minute.
    }
  }
}
