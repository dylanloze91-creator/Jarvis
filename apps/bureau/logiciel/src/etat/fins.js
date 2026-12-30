/**
 * « Le testeur a terminé » : une seule fois par arrêt, et seulement après du vrai travail. Pur : ni horloge, ni fenêtre.
 *   - un réveil qui ne trouve rien, une pause entre deux étapes, un bureau relancé : rien ;
 *   - on attend une minute avant de le dire : s'il reprend, ce n'était pas fini ; si d'autres finissent, on le dit ensemble ;
 *   - pendant un jeu, la nuit, ou notifications coupées : retenu sans rien dire, et pas rattrapé après.
 */
export const PATIENCE = 60_000;

export class Fins {
  constructor(stockage, cle) {
    this.stockage = stockage;
    this.cle = `${cle}:fins`;
    this.gens = {}; // cle → { fini : le dernier arrêt connu, oeuvre : il a travaillé depuis }
    this.file = new Map(); // cle → depuis quand on hésite
    this.vus = new Set(); // ceux déjà regardés depuis l'ouverture
    try {
      const lu = JSON.parse(stockage?.getItem(this.cle) ?? 'null');
      if (lu && typeof lu === 'object' && !Array.isArray(lu)) this.gens = lu;
    } catch {
      // Mémoire illisible : on repart de maintenant, sans rien annoncer.
    }
  }

  /** `gens` : ce que dit `finDe`. `muet` : jeu, nuit, notifications coupées, ou bureau qui s'ouvre. */
  suivre(gens, maintenant, { muet = false } = {}) {
    const avant = JSON.stringify(this.gens);
    for (const { cle, fini, travaille, oeuvre } of gens) {
      const m = (this.gens[cle] ??= {});
      const premiere = !this.vus.has(cle);
      this.vus.add(cle);
      // Ce qui s'est passé bureau fermé se voit sur l'écran ; ça ne s'annonce pas.
      if (premiere) Object.assign(m, { fini: Math.max(m.fini ?? 0, fini ?? (travaille ? 0 : maintenant)), oeuvre: false });
      if (fini === null) {
        this.file.delete(cle);
        if (travaille) m.oeuvre = true;
      } else if (fini > m.fini) {
        if ((m.oeuvre || oeuvre > m.fini) && !muet && !premiere) this.file.set(cle, maintenant);
        Object.assign(m, { fini, oeuvre: false });
      }
    }
    if (muet) this.file.clear();
    if (JSON.stringify(this.gens) === avant) return;
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.gens));
    } catch {
      // Plus de place : retenu jusqu'à la fermeture.
    }
  }

  /** Ceux à annoncer maintenant, ensemble. Chacun n'est rendu qu'une fois. */
  prendre(maintenant) {
    if (![...this.file.values()].some((t) => maintenant - t >= PATIENCE)) return [];
    const qui = [...this.file.keys()];
    this.file.clear();
    return qui;
  }
}
