---
statut: en-cours
pour: senior
depend-de: 09
---

# 09b — Jarvis sait où en est un montage, et transmet une demande à VX

Suite de la 09, points 2 et 3 de `docs/specs/jarvis-et-vx.md`. À faire après la 06.

1. « VX est ouvert ? », « où en est mon montage ? » : répondu par règles, jamais deviné. VX fermé, Jarvis le dit.
2. « Dis à VX de raccourcir l'intro » : la phrase arrive dans la discussion de VX, s'annule avec Ctrl+Z, et Jarvis rapporte la réponse de VX.

## Comment l'essayer

(rempli par le senior)

## Journal
- 28/12, senior. Carte tirée de la 09, pour livrer le partage de Qwen 4 sans attendre.
- 28/12, senior. Commencée, branche `claude/equipe-09b-montage`, partie de `claude/equipe-05a-avec-06-09` (05a, 06 et 09 réunies, pour ne pas refaire les mêmes conflits) ; dans VX, branche `jarvis/etat-et-demandes`.
  - **Compris** : Jarvis dit où en est un montage à partir de ce que VX écrit, jamais au hasard ; « dis à VX de… » arrive dans la discussion de VX, et Jarvis rapporte sa réponse.
  - **Chemin** : les petits fichiers du dossier partagé, lus par règles, sans modèle. VX écrit son état ; Jarvis dépose la demande et attend, dix minutes au plus.
  - **Trouvé** : le montage automatique (`Monter.bat`) est un programme à part de l'application : il écrit son propre état.
  - **Réussi si** : la réponse est juste VX ouvert, et dit « fermé » VX fermé ; une demande change le montage et s'annule d'un Ctrl+Z ; « c'est fait » seulement si VX l'a dit.
