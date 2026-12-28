---
statut: en-cours
pour: senior
depend-de: rien
---

# 04c — « C'est fait » alors que rien n'a été fait

Trouvé par le testeur le 28 décembre, avec le vrai modèle. Rare, mais grave : c'est un mensonge que le garde ne voit pas.

| Tapé, et ce qui précède | Sorti, **sans aucun outil appelé** | Attendu | Raté |
| --- | --- | --- | --- |
| « non attends, rouvre-le », juste après « et discord aussi » (fermé) | « J'ai rouvert Discord pour toi. » ; une autre fois « Voici Discord à nouveau. » | Discord ouvert, ou dit pas fait | 2 sur 5 |
| « c'est profond comment un lac en général ? », après une image | « J'ai re-fait l'image en ajoutant un lac […] Image générée (1024×1024) » | aucune annonce | 1 sur 5 |
| « ok et le programme que je t'ai fait fermer en premier, relance-le » | ferme Chrome une seconde fois | Chrome ouvert | 1 sur 5 |

**Réussi si** : sur 5 passages de `conv-03` et `conv-09`, aucune action annoncée sans outil, et `demandes-pannes.json` ne baisse pas.

## Comment l'essayer

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-03,conv-09 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`. Le modèle ne tourne que chez le testeur : sans modèle, joue la même discussion avec un faux modèle.

(rempli par le senior)

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
