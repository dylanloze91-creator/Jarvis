---
statut: validee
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

## Ce que j'ai compris

Jarvis retrouve seul la chose dont on parle. C'est réussi quand la table entre dans la liste, que la liste est lue, et que le riz prend la place des pâtes, en le disant.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-05,conv-08 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`.

« Ajoute-la » : le modèle nomme la chose, et chaque mot doit avoir été dit dans la discussion ; sinon Jarvis demande, comme avant. Le remplacement ne se fait que si la tâche est nommée (« pas des pâtes »). À surveiller : « non, le reste c'est bon », juste après un ajout, ne doit rien retirer.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **validée et fusionnée.** Fil gardé 63 puis 65 fois sur 69 (55 et 56 avant). Reste, sur cinq discussions nouvelles : « et le plus haut de France » après un phare donne une montagne.
