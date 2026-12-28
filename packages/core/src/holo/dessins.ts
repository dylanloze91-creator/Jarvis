/**
 * Holo desk — les pièces lâchées pendant que l'atelier dessine encore. La dernière taille voulue n'est jamais
 * perdue : elle part quand le dessin d'avant est fini. Et rien ne change dans la main : la réponse attend
 * que la pièce soit lâchée. Pur : l'envoi et l'affichage sont donnés.
 */
import type { Vec3 } from '../atelier/stl.js';

/** Une taille voulue, pour une pièce précise (`cle`). */
export interface DemandeDessin {
  cle: number;
  mm: Vec3;
}

export interface SuiteDessinsDeps<R extends { ok: boolean }> {
  envoyer: (demande: DemandeDessin) => Promise<R>;
  /** Tant qu'une main tient la pièce, la réponse attend. */
  mainLibre: () => Promise<void>;
  /** La réponse à montrer. `avant` : le dernier dessin réussi quand le suivant a raté. */
  montrer: (reponse: R, avant: R | null, demande: DemandeDessin) => void;
}

const pareille = (a: DemandeDessin | null, b: DemandeDessin): boolean => a !== null && a.cle === b.cle && a.mm.every((x, i) => x === b.mm[i]);

export class SuiteDessins<R extends { ok: boolean }> {
  private courante: DemandeDessin | null = null;
  private suivante: DemandeDessin | null = null;

  constructor(private readonly deps: SuiteDessinsDeps<R>) {}

  enCours(): boolean {
    return this.courante !== null;
  }

  /** `parti` ; `attend` son tour ; `pareil` : déjà demandé (la pièce a seulement été déplacée). */
  demander(demande: DemandeDessin): 'parti' | 'attend' | 'pareil' {
    if (!this.courante) {
      this.courante = demande;
      void this.derouler(demande);
      return 'parti';
    }
    if (pareille(this.courante, demande)) {
      this.suivante = null;
      return 'pareil';
    }
    if (pareille(this.suivante, demande)) return 'pareil';
    this.suivante = demande;
    return 'attend';
  }

  private async derouler(premiere: DemandeDessin): Promise<void> {
    let bon: R | null = null;
    let demande = premiere;
    try {
      for (;;) {
        this.courante = demande;
        const reponse = await this.deps.envoyer(demande);
        await this.deps.mainLibre();
        const suivante: DemandeDessin | null = this.suivante;
        this.suivante = null;
        if (!suivante) {
          this.deps.montrer(reponse, reponse.ok ? null : bon, demande);
          return;
        }
        // Une autre pièce est venue entre-temps : le dessin de la première n'a plus à revenir ici.
        bon = suivante.cle !== demande.cle ? null : reponse.ok ? reponse : bon;
        demande = suivante;
      }
    } finally {
      this.courante = null;
    }
  }
}
