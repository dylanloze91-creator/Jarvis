/**
 * Qui réveiller. Pur : ni réseau, ni horloge. Seul l'état des cartes compte (`statut`, `pour`), jamais les mots. Ce qui
 * réveille chacun est dans les réglages : `sonnette: { statut, pour? }`.
 */
import { sansAccent } from './lecture.js';

/** Plus vieux que ça, le réveil de l'heure est déjà passé : le changement est retenu, sans sonner. */
export const TROP_LOIN = 60 * 60_000;

export class Guetteur {
  constructor(equipe, stockage, cle) {
    this.regles = equipe.filter((p) => p.sonnette?.statut).map((p) => [p.cle, p.sonnette]);
    this.stockage = stockage;
    this.cle = `sonnettes:${cle}`;
    this.vu = null; // { t, cartes: { poste: [cartes qui l'attendent] } }
    this.attendent = new Map();
    try {
      const garde = JSON.parse(stockage?.getItem(this.cle) ?? 'null');
      if (Number.isFinite(garde?.t) && garde.cartes && typeof garde.cartes === 'object') this.vu = garde;
    } catch {
      // Mémoire illisible : on repart de maintenant, sans sonner.
    }
  }

  /** Après chaque lecture réussie. `t` : son heure. */
  suivre(cartes, t) {
    const recent = this.vu && t - this.vu.t <= TROP_LOIN;
    const vues = {};
    for (const [poste, regle] of this.regles) {
      const la = cartes.filter((c) => c.statut === regle.statut && !c.quand && (!regle.pour || sansAccent(c.pour) === sansAccent(regle.pour))).map((c) => c.id);
      const avant = this.vu?.cartes[poste];
      const neuves = recent && Array.isArray(avant) ? la.filter((id) => !avant.includes(id)) : [];
      // Une carte reprise entre-temps n'attend plus.
      const reste = new Set([...(this.attendent.get(poste) ?? []), ...neuves].filter((id) => la.includes(id)));
      if (reste.size) this.attendent.set(poste, reste);
      else this.attendent.delete(poste);
      vues[poste] = la;
    }
    this.vu = { t, cartes: vues };
    try {
      this.stockage?.setItem(this.cle, JSON.stringify(this.vu));
    } catch {
      // Plus de place : retenu jusqu'à la fermeture.
    }
  }

  /** Ceux à réveiller maintenant. Chacun n'est rendu qu'une fois : il prendra tout ce qui l'attend. `etats` : voir sonnettes.mjs. */
  aReveiller(etats, maintenant) {
    const qui = [];
    for (const poste of [...this.attendent.keys()]) {
      const s = etats?.[poste];
      const prete = s?.branchee && !s.aRebrancher;
      if (prete && maintenant < (s.pasAvant ?? 0)) continue;
      this.attendent.delete(poste);
      if (prete) qui.push(poste);
    }
    return qui;
  }
}
