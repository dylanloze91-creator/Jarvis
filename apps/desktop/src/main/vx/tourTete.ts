/**
 * Jarvis et VX (le montage) se servent du même Qwen 4 : un seul à la fois, l'autre attend et le dit
 * (`docs/specs/jarvis-et-vx.md`). Le tour est un petit fichier, `qwen4.json`, créé en refusant s'il existe
 * déjà, renouvelé pendant la réponse et effacé à sa fin. VX suit les mêmes règles de son côté.
 *
 * Un programme arrêté d'un coup ne bloque personne plus d'une minute. Un dossier en panne non plus : ce
 * partage évite d'attendre sans savoir, il ne protège rien de vital.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FICHIER_TOUR_TETE, ProviderError } from '@jarvis/core';

export const FICHIER_TOUR = FICHIER_TOUR_TETE;
/** Au-delà, un tour qui n'est plus renouvelé est libre. */
export const TOUR_VALABLE_MS = 60_000;
export const TOUR_RENOUVELE_MS = 20_000;
/** On attend au plus ce temps, puis on le dit. On ne passe jamais devant. */
export const TOUR_ATTENTE_MAX_MS = 10 * 60_000;
/** Celui qui attend écrit depuis quand dans `attend-<qui>` : le premier arrivé passe. Sans nouvelles pendant ce temps, on ne l'attend plus. */
export const TOUR_CEDE_MS = 3_000;
/** Une réponse oubliée ne garde pas le tour pour toujours. */
export const TOUR_MAX_MS = 25 * 60_000;

interface Billet {
  version: 1;
  id: string;
  qui: string;
  pid: number;
  jusqua: string;
}

export interface TourDeps {
  dossier: () => string;
  qui?: 'jarvis' | 'vx';
  pid?: number;
  /** Ce programme tourne-t-il encore ? */
  vivant?: (pid: number) => boolean;
  essaiMs?: number;
  attenteMaxMs?: number;
  renouvelerMs?: number;
}

export function programmeVivant(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // Pas le droit de le toucher : il existe.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function lireBillet(texte: string): Billet | null {
  try {
    const b = JSON.parse(texte) as Partial<Billet> | null;
    const ok = b?.version === 1 && typeof b.id === 'string' && typeof b.qui === 'string' && Number.isInteger(b.pid) && b.pid! > 0 && Number.isFinite(Date.parse(b.jusqua ?? ''));
    return ok ? (b as Billet) : null;
  } catch {
    return null;
  }
}

export class TourTete {
  private tenu: { id: string; compte: number; minuterie: NodeJS.Timeout } | null = null;
  private renouvelle = false;
  private efface: Promise<void> = Promise.resolve();
  private attendent = 0;
  private devant: string | null = null;

  constructor(private readonly deps: TourDeps) {}

  /** « VX se sert de Qwen 4 : j'attends mon tour. », ou `null` si personne n'attend. */
  attente(): string | null {
    return this.attendent > 0 && this.devant ? `${this.devant} se sert de mon grand modèle : j’attends mon tour` : null;
  }

  /** Attend son tour. Rend de quoi le rendre. Rejette si on arrête, ou au bout de dix minutes. */
  async prendre(signal?: AbortSignal | null): Promise<() => void> {
    const debut = Date.now();
    let attend = false;
    try {
      for (;;) {
        signal?.throwIfAborted();
        const rendre = await this.essayer(debut);
        if (rendre) return rendre;
        if (!attend) {
          attend = true;
          this.attendent += 1;
        }
        if (Date.now() - debut >= (this.deps.attenteMaxMs ?? TOUR_ATTENTE_MAX_MS)) {
          throw new ProviderError(`${this.devant ?? 'Un autre programme'} se sert encore de mon grand modèle : j’ai attendu dix minutes, j’arrête. Redemande-le-moi quand il aura fini.`);
        }
        await writeFile(this.fichierAttente(this.qui), String(debut)).catch(() => undefined);
        await new Promise((r) => setTimeout(r, this.deps.essaiMs ?? 500));
      }
    } finally {
      if (attend) {
        this.attendent -= 1;
        if (this.attendent === 0) await rm(this.fichierAttente(this.qui), { force: true }).catch(() => undefined);
      }
    }
  }

  private get qui(): 'jarvis' | 'vx' {
    return this.deps.qui ?? 'jarvis';
  }

  private fichierAttente(qui: string): string {
    return join(this.deps.dossier(), `attend-${qui}`);
  }

  /** L'autre attendait avant cette demande : à lui, même si le tour est libre à l'instant. */
  private async autreDabord(depuis: number): Promise<boolean> {
    const autre = this.qui === 'jarvis' ? 'vx' : 'jarvis';
    try {
      const [vu, texte] = await Promise.all([stat(this.fichierAttente(autre)), readFile(this.fichierAttente(autre), 'utf8')]);
      if (Date.now() - vu.mtimeMs > TOUR_CEDE_MS || !/^\d+$/.test(texte) || Number(texte) >= depuis) return false;
    } catch {
      return false; // Personne n'attend.
    }
    this.devant = autre === 'vx' ? 'VX' : 'Un autre Jarvis';
    return true;
  }

  private get chemin(): string {
    return join(this.deps.dossier(), FICHIER_TOUR);
  }

  private billet(id: string): string {
    const billet: Billet = { version: 1, id, qui: this.qui, pid: this.deps.pid ?? process.pid, jusqua: new Date(Date.now() + TOUR_VALABLE_MS).toISOString() };
    return JSON.stringify(billet);
  }

  /** `null` : le tour est à un autre. */
  private async essayer(depuis: number): Promise<(() => void) | null> {
    if (this.tenu) return this.partager();
    // Mon propre tour, tout juste rendu, n'est pas celui d'un autre.
    await this.efface;
    if (await this.autreDabord(depuis)) return null;
    if (this.tenu) return this.partager();
    const id = randomUUID();
    try {
      await mkdir(this.deps.dossier(), { recursive: true });
      await writeFile(this.chemin, this.billet(id), { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') return () => undefined;
      if (this.tenu) return this.partager();
      await this.regarderDevant();
      return null;
    }
    const debut = Date.now();
    const minuterie = setInterval(() => {
      if (Date.now() - debut < TOUR_MAX_MS) void this.renouveler(id);
    }, this.deps.renouvelerMs ?? TOUR_RENOUVELE_MS);
    minuterie.unref();
    this.tenu = { id, compte: 0, minuterie };
    return this.partager();
  }

  /** Deux demandes de Jarvis à la fois partagent son tour : Ollama les range déjà. */
  private partager(): () => void {
    const tenu = this.tenu!;
    tenu.compte += 1;
    let rendu = false;
    return () => {
      if (rendu) return;
      rendu = true;
      tenu.compte -= 1;
      if (tenu.compte > 0) return;
      clearInterval(tenu.minuterie);
      if (this.tenu === tenu) this.tenu = null;
      this.efface = this.effacer(tenu.id);
    };
  }

  private async lire(): Promise<Billet | null> {
    return lireBillet(await readFile(this.chemin, 'utf8'));
  }

  /** Qui est devant ? Un tour oublié (programme fermé, heure passée, fichier illisible) est retiré. */
  private async regarderDevant(): Promise<void> {
    let billet: Billet | null;
    try {
      billet = await this.lire();
    } catch {
      return; // Rendu entre-temps.
    }
    if (!billet) {
      // Illisible : peut-être en train de s'écrire. On ne le retire que s'il l'est encore juste après.
      await new Promise((r) => setTimeout(r, 200));
      if ((await this.lire().catch(() => null)) === null) await rm(this.chemin, { force: true }).catch(() => undefined);
      return;
    }
    this.devant = billet.qui === 'vx' ? 'VX' : 'Un autre Jarvis';
    if (Date.parse(billet.jusqua) < Date.now() || !(this.deps.vivant ?? programmeVivant)(billet.pid)) await this.effacer(billet.id);
  }

  private async renouveler(id: string): Promise<void> {
    if (this.renouvelle) return;
    this.renouvelle = true;
    try {
      if ((await this.lire())?.id !== id || this.tenu?.id !== id) return;
      const brouillon = `${this.chemin}.${id}`;
      await writeFile(brouillon, this.billet(id));
      if (this.tenu?.id === id) await rename(brouillon, this.chemin);
      else await rm(brouillon, { force: true });
    } catch {
      // Fichier tenu un instant (antivirus, VX) : refait dans vingt secondes, ou libéré tout seul.
      await rm(`${this.chemin}.${id}`, { force: true }).catch(() => undefined);
    } finally {
      this.renouvelle = false;
    }
    // Rendu pendant l'écriture : le fichier ne doit pas revenir.
    if (this.tenu?.id !== id) await this.effacer(id);
  }

  /** Efface le tour, seulement si c'est bien celui-là. */
  private async effacer(id: string): Promise<void> {
    try {
      if ((await this.lire())?.id === id) await rm(this.chemin, { force: true });
    } catch {
      // Déjà effacé.
    }
  }
}

/** Le même transport, mais chaque demande attend son tour et le rend quand la réponse est finie. */
export function fetchAvecTour(transport: typeof fetch, tour: TourTete, actif: () => boolean): typeof fetch {
  return async (input, init) => {
    if (!actif()) return transport(input, init);
    const signal = init?.signal;
    const prendreFin = await tour.prendre(signal);
    const rendre = (): void => {
      signal?.removeEventListener('abort', rendre);
      prendreFin();
    };
    signal?.addEventListener('abort', rendre, { once: true });
    try {
      const reponse = await transport(input, init);
      if (!reponse.body) {
        rendre();
        return reponse;
      }
      const lecteur = reponse.body.getReader();
      const corps = new ReadableStream<Uint8Array>({
        async pull(sortie) {
          try {
            const { done, value } = await lecteur.read();
            if (!done) return sortie.enqueue(value);
            rendre();
            sortie.close();
          } catch (error) {
            rendre();
            sortie.error(error);
          }
        },
        async cancel(raison) {
          rendre();
          await lecteur.cancel(raison);
        },
      });
      return new Response(corps, { status: reponse.status, statusText: reponse.statusText, headers: reponse.headers });
    } catch (error) {
      rendre();
      throw error;
    }
  };
}
