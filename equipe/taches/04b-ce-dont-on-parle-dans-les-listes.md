---
statut: en-cours
pour: senior
depend-de: rien
---

# 04b — « Ajoute-la à ma liste », « y a quoi dessus ? »

Trouvé par le testeur le 28 décembre, avec le vrai modèle.

| Tapé, et ce qui précède | Sorti | Attendu | Raté |
| --- | --- | --- | --- |
| « ajoute-la à ma liste de courses », après avoir choisi une table en chêne de 1,80 m | « Qu'est-ce que j'ajoute à la liste « courses » ? » | la table est ajoutée | 5 sur 5 |
| « y a quoi dessus maintenant ? », après trois ajouts à la liste de courses | une recherche sur Internet, avec la météo en source | la liste est lue | 2 sur 2 |
| « ah non pas des pâtes, du riz », juste après « et des pâtes » | le riz est ajouté, les pâtes restent, et ce n'est pas dit | le riz à la place des pâtes | 1 sur 2 |

Le dernier n'est pas compté par le banc : il se lit dans les outils appelés (`conv-05`, échange 3).

**Réussi si** : `conv-05` et `conv-08` passent ces trois échanges 3 fois sur 3.

## Comment l'essayer

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-05,conv-08 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`. Le modèle ne tourne que chez le testeur : sans modèle, joue la même discussion avec un faux modèle.

(rempli par le senior)

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
