---
statut: en-cours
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

## Ce que j'ai compris

Au deuxième essai, le relecteur ne reçoit que les nouveaux changements, sans savoir que le reste est déjà dans le projet. Il faut lui montrer aussi le travail des essais gardés. C'est réussi quand un relecteur qui bloque faute de voir le calcul ne bloque plus au deuxième essai, sans rien changer au premier essai ni aux missions de la fenêtre. Un outil rangé sous `tests/` et nommé dans la demande ne compte plus comme un essai modifié.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, senior. Commencée, branche `claude/equipe-03a-relecteur`, qui part de `claude/equipe`.
