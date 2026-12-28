---
statut: en-cours
pour: senior
depend-de: 09b
---

# 09k — VX : ce qui n'est pas encore compris

Trouvé en vérifiant la 09b, case VX cochée. Rien de grave : à faire après les tâches plus importantes.

| Phrase tapée | Ce qui sort | Attendu |
|---|---|---|
| « où en est la vidéo ? », VX venant de se faire questionner | Petit modèle, 19 s : « terminée et prête à l'exportation » (**inventé**) | L'état lu dans VX |
| « il reste combien de temps pour l'export ? », « t'as VX d'ouvert ? » | Pas reconnu par les règles | L'état lu dans VX |
| « dis-lui à VX de… », « VX, raccourcis l'intro » | Pas reconnu par les règles | La demande part à VX |
| « dis à VX de raccourcir l'intro puis quelle heure est-il ? » | Tout va à VX, qui répond « je n'ai pas accès à l'heure exacte » | VX reçoit l'intro, Jarvis donne l'heure |
| « dis à VX de raccourcir le premier plan d'une seconde », le plan durant une seconde | « le premier plan a été raccourci d'une seconde » ; le plan a en fait **disparu** (5 plans, puis 4) | VX dit qu'il l'a supprimé, ou demande |

À regarder aussi, côté VX : quand la mémoire manque, il passe Qwen 4 à 32 768 jetons. S'il y reste ensuite, chaque passage entre VX et Jarvis recharge le modèle. Vu une fois, PC chargé ; durée pas mesurée.

## Journal

- 28/12, senior. **Commencée**, sur `claude/equipe-09k-vx-restes` (Jarvis) et `jarvis/petits-restes` (VX). Ce que j'ai compris : les cinq lignes du tableau, par règles, sans modèle.
  - « La vidéo » seule ne parle de VX que juste après une question sur VX, dans la même discussion.
  - **Réussi si** : chaque phrase du tableau donne l'attendu ; « où en est la vidéo ? » sans VX avant garde son chemin ; un plan n'est jamais dit « raccourci » quand il a disparu.
