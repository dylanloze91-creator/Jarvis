import { ecrire, lire } from './src/donnees.mjs';
import { enEuros } from './src/prix.mjs';
import { chercher, retirerDuStock, trouver } from './src/produits.mjs';
import { ticket } from './src/ticket.mjs';
import { nouvelleVente, ventesDuJour } from './src/ventes.mjs';

const ligneProduit = (produit) => `${produit.id} : ${produit.nom}, ${enEuros(produit.prix)}, reste ${produit.stock}`;

/** « dragon 2 chat 1 » : deux dragons et un chat. */
function lirePanier(mots, produits) {
  const panier = [];
  for (let i = 0; i < mots.length; i += 2) {
    const quantite = Number(mots[i + 1]);
    if (!Number.isInteger(quantite) || quantite < 1) throw new Error(`Combien de « ${mots[i]} » ?`);
    panier.push({ ...trouver(produits, mots[i]), quantite });
  }
  if (!panier.length) throw new Error('Le panier est vide.');
  return panier;
}

const commandes = {
  produits: () => lire('produits').map(ligneProduit).join('\n'),
  cherche: (...mots) => chercher(lire('produits'), mots.join(' ')).map(ligneProduit).join('\n') || 'Rien trouvé.',
  vends: (...mots) => {
    const produits = lire('produits');
    const panier = lirePanier(mots, produits);
    ecrire('produits', retirerDuStock(produits, panier));
    ecrire('ventes', [...lire('ventes'), nouvelleVente(panier)]);
    return ticket(panier);
  },
  jour: (jour) => {
    const ventes = ventesDuJour(lire('ventes'), jour);
    if (!ventes.length) return `Aucune vente le ${jour}.`;
    const somme = ventes.reduce((somme, vente) => somme + vente.total, 0);
    return [...ventes.map((vente) => `${vente.heure} : ${enEuros(vente.total)}`), `Total : ${enEuros(somme)}`].join('\n');
  },
};

const [nom = 'produits', ...mots] = process.argv.slice(2);
try {
  if (!Object.hasOwn(commandes, nom)) throw new Error(`Je ne connais pas « ${nom} ». Essaie : ${Object.keys(commandes).join(', ')}.`);
  console.log(commandes[nom](...mots));
} catch (erreur) {
  console.error(erreur.message);
  process.exitCode = 1;
}
