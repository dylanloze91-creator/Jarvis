---
statut: a-faire
pour: senior
auteur: testeur
depend-de: rien
---

# 03y — Une mission ne vérifie pas le style

Une mission lance les types et les essais, jamais le contrôle du style (`npm run lint`). Deux missions justes de Qwen 4 (09d-4 et 16) sont donc sorties « Réussie » avec deux fautes de style chacune, toujours dans son fichier d'essai. Quelqu'un doit repasser derrière.

**Attendu** : après la modification, le style des **fichiers modifiés seulement** est contrôlé. Une faute revient à Qwen 4 comme une correction, avec la ligne et la règle. Quelques secondes, pas toute la suite. Un projet sans contrôle de style ne change pas.

**Réussi si** : une mission qui écrit une faute de style la corrige elle-même avant la fin, ou la dit dans le rapport.

## Journal
- 30/12, 6 h 53 (testeur) : écrite. Pour le senior : ça touche au choix des commandes qu'une mission a le droit de lancer.
