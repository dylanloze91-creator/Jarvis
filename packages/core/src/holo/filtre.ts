/**
 * Holo desk — le filtre « 1 € » (Casiez, Roussel et Vogel, 2012) contre le tremblement des mains.
 *
 * Main lente : le filtre lisse fort (la pièce ne tremble pas). Main rapide : il lisse peu (la pièce
 * suit sans retard). Pur : le temps est donné par l'appelant, en millisecondes.
 */

export interface ReglageFiltre {
  /** Fréquence de coupure au repos (Hz). Plus bas : plus lisse, plus de retard. */
  coupureMin: number;
  /** Ce que la vitesse ajoute à la coupure. Plus haut : moins de retard quand la main va vite. */
  beta: number;
  /** Coupure du lissage de la vitesse (Hz). */
  coupureVitesse: number;
}

export const FILTRE_MAIN: ReglageFiltre = { coupureMin: 1.4, beta: 0.35, coupureVitesse: 1 };

function alpha(coupure: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * coupure);
  return 1 / (1 + tau / dt);
}

/** Un nombre lissé. */
export class FiltreUnEuro {
  private valeur: number | null = null;
  private vitesse = 0;
  private dernier = 0;

  constructor(private readonly reglage: ReglageFiltre = FILTRE_MAIN) {}

  filtrer(x: number, tMs: number): number {
    if (this.valeur === null || tMs <= this.dernier) {
      // Première valeur, ou horloge qui n'avance pas : rien à lisser.
      if (this.valeur === null) this.valeur = x;
      this.dernier = Math.max(this.dernier, tMs);
      return this.valeur;
    }
    const dt = (tMs - this.dernier) / 1000;
    this.dernier = tMs;
    const brute = (x - this.valeur) / dt;
    this.vitesse += alpha(this.reglage.coupureVitesse, dt) * (brute - this.vitesse);
    const coupure = this.reglage.coupureMin + this.reglage.beta * Math.abs(this.vitesse);
    this.valeur += alpha(coupure, dt) * (x - this.valeur);
    return this.valeur;
  }

  /** Repart de zéro (la main est revenue ailleurs après avoir disparu). */
  oublier(): void {
    this.valeur = null;
    this.vitesse = 0;
  }
}

/** Plusieurs nombres lissés ensemble (un point, les axes d'une main). */
export class FiltreVecteur {
  private readonly filtres: FiltreUnEuro[];

  constructor(taille: number, reglage: ReglageFiltre = FILTRE_MAIN) {
    this.filtres = Array.from({ length: taille }, () => new FiltreUnEuro(reglage));
  }

  filtrer<T extends number[]>(valeurs: T, tMs: number): T {
    return valeurs.map((v, i) => this.filtres[i]!.filtrer(v, tMs)) as T;
  }

  oublier(): void {
    for (const f of this.filtres) f.oublier();
  }
}
