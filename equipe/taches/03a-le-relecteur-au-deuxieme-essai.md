---
statut: a-faire
pour: senior
depend-de: rien
---

# 03a — Au deuxième essai, le relecteur croit que le travail manque

Vu avec le vrai Qwen 4 (28 décembre), mission 1, `--suite` avec la sortie des tests.

- **Sorti** : la relecture bloque : « Le diff ne modifie que la garde `medA > 0`. La logique principale de `comparer` n'est pas visible dans ce diff. » La correction 1 donne le même refus, puis « Arrêt net : le modèle tourne en rond ». L'essai est noté raté.
- **En vrai** : cette logique est là, écrite à l'essai 1 et gardée dans le projet.
- **Attendu** : au deuxième essai et aux suivants, un travail déjà fait à l'essai d'avant n'est jamais compté comme manquant.

Moins gênant : « l'apprenti a changé ce qui décide des tests » cite aussi `tests/banc-cerveau/avant-apres.mjs`, qui est le fichier à corriger, pas un essai. Tout ce qui est sous `tests/` déclenche l'alerte, donc une mission sur un outil du banc finit toujours « à vérifier ».

**Réussi si** : un faux modèle rejoue ce cas et la relecture ne bloque plus. Je le refais ensuite avec le vrai Qwen 4.

## Comment l'essayer

(rempli par le senior)

## Journal
