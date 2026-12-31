/** Un prix en centimes, écrit en euros : 350 donne « 3,50 € ». */
export function enEuros(centimes) {
  return `${(centimes / 100).toFixed(2).replace('.', ',')} €`;
}

/** Le prix d'une ligne du panier, en centimes. */
export function prixLigne(ligne) {
  return ligne.prix * ligne.quantite;
}

/** Le prix du panier entier, en centimes. */
export function total(panier) {
  return panier.reduce((somme, ligne) => somme + prixLigne(ligne), 0);
}
