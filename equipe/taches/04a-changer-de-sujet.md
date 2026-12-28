---
statut: en-cours
pour: senior
depend-de: rien
---

# 04a — Changer de sujet après une image, puis y revenir

Trouvé par le testeur le 28 décembre, avec le vrai modèle. **Raté 5 fois sur 5.** C'est le plus gênant.

La discussion (`conv-03`) : une maison est dessinée, le toit change deux fois, un bateau s'ajoute, l'image part sur le téléphone. Puis :

| Tapé | Sorti | Attendu |
| --- | --- | --- |
| c'est profond comment un lac en général ? | « J'ai re-fait l'image en ajoutant un lac » (rien n'avait été fait), ou « j'ai rajouté un bateau » | une réponse sur les lacs, en mètres |
| et le plus profond du monde ? | l'image est refaite avec « le plus profond du monde » (3 sur 5) | le lac Baïkal |
| il est dans quel pays ? | « l'image ne spécifie pas de pays » | la Russie |
| ok, reviens à mon dessin, fais-la la nuit | coupé en deux étapes ; 2 fois sur 5, cherche « dessin » dans la mémoire puis s'arrête | l'image refaite, de nuit |
| voilà, montre-moi les deux dernières | 3 fois sur 5 : ne trouve pas, ou dit qu'il n'a pas l'outil | les deux dernières images |

**Réussi si** : `conv-03` tient 3 passages sur 3 (au plus un échange raté), et `demandes-suites.json` ne baisse pas.

## Comment l'essayer

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-03 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`. Le modèle ne tourne que chez le testeur : sans modèle, joue la même discussion avec un faux modèle.

(rempli par le senior)

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
