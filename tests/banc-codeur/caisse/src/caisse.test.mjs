import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enEuros, total } from './prix.mjs';
import { chercher, retirerDuStock } from './produits.mjs';
import { ticket } from './ticket.mjs';
import { nouvelleVente, ventesDuJour } from './ventes.mjs';

const produits = [
  { id: 'dragon', nom: 'Dragon rouge', prix: 350, stock: 5 },
  { id: 'chat', nom: 'Chat endormi', prix: 250, stock: 2 },
];
const panier = [
  { ...produits[0], quantite: 2 },
  { ...produits[1], quantite: 1 },
];

test('le total et son écriture', () => {
  assert.equal(total(panier), 950);
  assert.equal(enEuros(950), '9,50 €');
});

test('le ticket', () => {
  assert.equal(ticket(panier), ['--- Ticket ---', '2 x Dragon rouge : 7,00 €', '1 x Chat endormi : 2,50 €', 'Total : 9,50 €', 'Merci et à bientôt !'].join('\n'));
});

test('chercher un autocollant', () => {
  assert.deepEqual(chercher(produits, 'dragon').map((un) => un.id), ['dragon']);
  assert.deepEqual(chercher(produits, 'licorne'), []);
});

test('le stock baisse, et ne passe pas sous zéro', () => {
  assert.deepEqual(retirerDuStock(produits, panier).map((un) => un.stock), [3, 1]);
  assert.throws(() => retirerDuStock(produits, [{ ...produits[1], quantite: 3 }]), /Il ne reste que 2/);
});

test('les ventes d’un jour', () => {
  const vente = nouvelleVente(panier, new Date(2026, 6, 11, 15, 30));
  assert.equal(vente.jour, '2026-07-11');
  assert.equal(vente.total, 950);
  assert.equal(ventesDuJour([vente], '2026-07-11').length, 1);
  assert.equal(ventesDuJour([vente], '2026-07-12').length, 0);
});
