/** Les autocollants dont le nom contient ce qui est cherché. */
export function chercher(produits, texte) {
  const voulu = texte.trim().toLowerCase();
  if (!voulu) return [];
  return produits.filter((produit) => produit.nom.toLowerCase().includes(voulu));
}

export function trouver(produits, id) {
  const produit = produits.find((un) => un.id === id);
  if (!produit) throw new Error(`Je ne connais pas l'autocollant « ${id} ».`);
  return produit;
}

/** Enlève du stock ce qui vient d'être vendu. Rend une nouvelle liste. */
export function retirerDuStock(produits, panier) {
  return produits.map((produit) => {
    const vendu = panier.filter((ligne) => ligne.id === produit.id).reduce((somme, ligne) => somme + ligne.quantite, 0);
    if (vendu > produit.stock) throw new Error(`Il ne reste que ${produit.stock} « ${produit.nom} ».`);
    return { ...produit, stock: produit.stock - vendu };
  });
}
