/**
 * Porte d'entrée CAO, côté PC : lance le moteur Python (FreeCAD sans fenêtre) comme un programme
 * à part et lui parle en JSON, une commande par ligne (`cao/jarvis_cao/serveur.py`).
 *
 * Le moteur reste chargé entre deux commandes : un changement de dimension revient avec son aperçu
 * en moins d'une seconde. Une commande à la fois (file d'attente). Rien n'est lié à Electron : le
 * dossier du moteur et le Python de FreeCAD sont donnés ou cherchés.
 */
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { PorteCao, ReponseCao } from '@jarvis/core';
import { dossierDe } from '../essai/edition.js';

const DELAI_COURT_MS = 30_000;
const DELAI_LONG_MS = 900_000;
const DELAI_DEMARRAGE_MS = 60_000;

/** Le Python livré avec FreeCAD (le seul qui sait faire `import FreeCAD`), ou `null`. */
export function trouverPythonFreecad(donne?: string): string | null {
  if (donne && existsSync(donne)) return donne;
  const bases = [join(process.env.LOCALAPPDATA ?? '', 'Programs'), process.env.ProgramFiles ?? 'C:\\Program Files'];
  for (const base of bases) {
    let noms: string[] = [];
    try {
      noms = readdirSync(base)
        .filter((n) => /^FreeCAD/i.test(n))
        .sort()
        .reverse();
    } catch {
      continue;
    }
    for (const n of noms) {
      const p = join(base, n, 'bin', 'python.exe');
      if (existsSync(p)) return p;
    }
  }
  return null;
}

/**
 * Dossier où le moteur range les pièces quand `dossierPieces` n'est pas donné : la même valeur que
 * `RACINE_PAR_DEFAUT` de `cao/jarvis_cao/interface.py`. Sert à la liste fermée des dossiers dont un
 * fichier peut partir vers le téléphone.
 */
export const DOSSIER_PIECES_CAO = dossierDe('cao', 'C:\\dev\\jarvis-data\\cao');

export interface ServiceCaoOptions {
  /** Dossier `cao/` du dépôt (celui qui contient `jarvis_cao/`). */
  dossierMoteur: string;
  python?: string;
  /** Où ranger les pièces. Absent : le dossier habituel du moteur (`C:\dev\jarvis-data\cao`). */
  dossierPieces?: string;
  fichierTolerances?: string;
}

interface Attente {
  resoudre: (r: ReponseCao) => void;
  rejeter: (e: Error) => void;
  minuterie: NodeJS.Timeout;
}

export class ServiceCao implements PorteCao {
  private processus: ChildProcessWithoutNullStreams | null = null;
  private pret: Promise<void> | null = null;
  private attente: Attente | null = null;
  private tampon = '';
  private file: Promise<unknown> = Promise.resolve();

  constructor(private readonly options: ServiceCaoOptions) {}

  disponible(): boolean {
    return trouverPythonFreecad(this.options.python) !== null && existsSync(join(this.options.dossierMoteur, 'jarvis_cao'));
  }

  private demarrer(): Promise<void> {
    if (this.pret) return this.pret;
    this.pret = new Promise<void>((resoudre, rejeter) => {
      const python = trouverPythonFreecad(this.options.python);
      if (!python) return rejeter(new Error('FreeCAD introuvable.'));
      const env: NodeJS.ProcessEnv = { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' };
      if (this.options.dossierPieces) env.JARVIS_CAO_DOSSIER = this.options.dossierPieces;
      if (this.options.fichierTolerances) env.JARVIS_TOLERANCES = this.options.fichierTolerances;
      const p = spawn(python, ['-m', 'jarvis_cao.serveur'], { cwd: this.options.dossierMoteur, env, windowsHide: true });
      this.processus = p;
      const minuterie = setTimeout(() => {
        rejeter(new Error('Le moteur de dessin 3D ne démarre pas (délai dépassé).'));
        this.arreter();
      }, DELAI_DEMARRAGE_MS);
      let demarre = false;
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (morceau: string) => {
        this.tampon += morceau;
        let fin: number;
        while ((fin = this.tampon.indexOf('\n')) >= 0) {
          const ligne = this.tampon.slice(0, fin).trim();
          this.tampon = this.tampon.slice(fin + 1);
          if (!ligne) continue;
          let reponse: ReponseCao;
          try {
            reponse = JSON.parse(ligne) as ReponseCao;
          } catch {
            continue; // une ligne qui n'est pas du JSON (bavardage d'une bibliothèque) : ignorée
          }
          if (!demarre) {
            demarre = true;
            clearTimeout(minuterie);
            resoudre();
            continue;
          }
          const a = this.attente;
          if (a) {
            this.attente = null;
            clearTimeout(a.minuterie);
            a.resoudre(reponse);
          }
        }
      });
      p.stderr.resume();
      const fini = (raison: string) => {
        clearTimeout(minuterie);
        if (!demarre) rejeter(new Error(raison));
        const a = this.attente;
        this.attente = null;
        if (a) {
          clearTimeout(a.minuterie);
          a.rejeter(new Error(raison));
        }
        this.processus = null;
        this.pret = null;
        this.tampon = '';
      };
      p.on('error', (e) => fini(`Le moteur de dessin 3D ne se lance pas : ${e.message}`));
      p.on('exit', () => fini('Le moteur de dessin 3D s’est arrêté.'));
    });
    return this.pret;
  }

  appeler(commande: Record<string, unknown>, options: { signal?: AbortSignal; long?: boolean } = {}): Promise<ReponseCao> {
    const tour = this.file.then(async () => {
      if (options.signal?.aborted) throw new Error('Annulé.');
      await this.demarrer();
      return new Promise<ReponseCao>((resoudre, rejeter) => {
        const p = this.processus;
        if (!p) return rejeter(new Error('Le moteur de dessin 3D s’est arrêté.'));
        const minuterie = setTimeout(
          () => {
            this.attente = null;
            rejeter(new Error('Le moteur de dessin 3D ne répond pas (délai dépassé).'));
            this.arreter(); // un moteur bloqué est relancé à la commande suivante
          },
          options.long ? DELAI_LONG_MS : DELAI_COURT_MS,
        );
        this.attente = { resoudre, rejeter, minuterie };
        p.stdin.write(`${JSON.stringify(commande)}\n`, 'utf8');
      });
    });
    this.file = tour.catch(() => undefined);
    return tour;
  }

  arreter(): void {
    const p = this.processus;
    this.processus = null;
    this.pret = null;
    if (!p) return;
    try {
      p.stdin.end(`${JSON.stringify({ commande: 'quitter' })}\n`);
    } catch {
      // déjà fermé
    }
    setTimeout(() => p.kill(), 2_000).unref();
  }
}
