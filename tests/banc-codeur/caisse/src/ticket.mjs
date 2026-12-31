import { enEuros, prixLigne, total } from './prix.mjs';

/** Le ticket à montrer au client. */
export function ticket(panier) {
  const lignes = panier.map((ligne) => `${ligne.quantite} x ${ligne.nom} : ${enEuros(prixLigne(ligne))}`);
  return ['--- Ticket ---', ...lignes, `Total : ${enEuros(total(panier))}`, 'Merci et à bientôt !'].join('\n');
}
