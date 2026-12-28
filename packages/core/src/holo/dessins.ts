/**
 * Holo desk — les pièces lâchées pendant que l'atelier dessine encore. La dernière taille voulue n'est jamais
 * perdue : elle part quand le dessin d'avant est fini. Et rien ne change dans la main : la réponse attend
 * que la pièce soit lâchée. Pur : l'envoi et l'affichage sont donnés.
 */
import type { Vec3 } from '../atelier/stl.js';

export interface SuiteDessinsDeps<R extends { ok: boolean }> {
  envoyer: (cotesMm: Vec3) => Promise<R>;
  /** Tenue par une main ? Tant que c'est vrai, la réponse attend. */
  mainLibre: () => Promise<void>;
  /** La réponse à montrer. `avant` : le dernier dessin réussi quand le suivant a raté. */
  montrer: (reponse: R, avant: R | null) => void;
}

export class SuiteDessins<R extends { ok: boolean }> {
  private suivant: Vec3 | null = null;
  private occupe = false;

  constructor(private readonly deps: SuiteDessinsDeps<R>) {}

  enCours(): boolean {
    return this.occupe;
  }

  /** Rend `false` si la demande attend son tour. */
  demander(cotesMm: Vec3): boolean {
    if (this.occupe) {
      this.suivant = cotesMm;
      return false;
    }
    this.occupe = true;
    void this.derouler(cotesMm);
    return true;
  }

  private async derouler(premiere: Vec3): Promise<void> {
    let bon: R | null = null;
    let cotes = premiere;
    try {
      for (;;) {
        const reponse = await this.deps.envoyer(cotes);
        await this.deps.mainLibre();
        const suivant = this.suivant;
        this.suivant = null;
        if (!suivant) {
          this.deps.montrer(reponse, reponse.ok ? null : bon);
          return;
        }
        if (reponse.ok) bon = reponse;
        cotes = suivant;
      }
    } finally {
      this.occupe = false;
    }
  }
}
