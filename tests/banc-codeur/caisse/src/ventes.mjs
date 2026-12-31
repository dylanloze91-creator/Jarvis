import { total } from './prix.mjs';

/** La vente à garder, faite maintenant. */
export function nouvelleVente(panier, maintenant = new Date()) {
  const [jour, heure] = maintenant.toISOString().split('T');
  return {
    jour,
    heure: heure.slice(0, 5),
    lignes: panier.map(({ id, nom, prix, quantite }) => ({ id, nom, prix, quantite })),
    total: total(panier),
  };
}

export function ventesDuJour(ventes, jour) {
  return ventes.filter((vente) => vente.jour === jour);
}
