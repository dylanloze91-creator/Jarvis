import assert from 'node:assert/strict'; import { test } from 'node:test'; import { charger } from './commun.mjs'; import { readFileSync } from 'node:fs';
const { chercher } = await charger('src/produits.mjs'); const P = JSON.parse(readFileSync(new URL('../caisse/donnees/produits.json', import.meta.url), 'utf8'));
const cas = (dit, ...ids) => test(`« ${dit} » : ${ids.join(', ') || 'rien'}`, () => assert.deepEqual(chercher(P, dit).map((x) => x.id).sort(), [...ids].sort()));
for (const d of ['etoile', 'ETOILE', 'Étoile', 'étoile filante', 'etoile filente', 'etoil']) cas(d, 'etoile');
for (const d of ['dargon', 'dragn', 'dragom', 'draggon', 'dragon rouge', 'drag']) cas(d, 'dragon');
for (const d of ['tortu de mer', 'tortue']) cas(d, 'tortue');
for (const d of ['foret', "foret d'ete"]) cas(d, 'foret');
cas('fuse', 'fusee'); cas('chat', 'chat');
for (const d of ['licorne', 'voiture', 'camion', 'xyz', '', '   ']) cas(d);
