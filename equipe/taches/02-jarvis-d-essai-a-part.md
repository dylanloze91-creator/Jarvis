---
statut: en-cours
pour: senior
depend-de: 01
---

# 02 — Un Jarvis d'essai qui ne touche pas à la Live

Le testeur doit pouvoir ouvrir Jarvis depuis le code pendant que la Live tourne. Sur `claude/equipe`, rien ne sépare les deux. `claude/dev` a déjà une édition Test (`package:win:test`) : reprends-en l'idée, sans fusionner la branche (plus de 60 conflits).

- Un dossier de données à part, des ports à part, ni mot de réveil, ni enceintes, ni téléphone, ni raccourci de la Live.
- Une façon de lui envoyer une phrase et de lire la réponse, les outils appelés et la durée, **sans fenêtre et sans modèle simulé**.
- L'installateur de Jarvis Test, installé à côté de la Live.

**Réussi si** : les deux tournent ensemble, et aucun fichier de la Live n'a changé après une série d'essais (à comparer avant et après).

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, senior. Commencée sans attendre la 01 : il n'y manque que l'accord de Dylan pour la tâche Windows, et rien ici n'en dépend.
