---
statut: a-verifier
pour: senior
depend-de: 09
---

# 09b — Jarvis sait où en est un montage, et transmet une demande à VX

Suite de la 09, points 2 et 3 de `docs/specs/jarvis-et-vx.md`. À faire après la 06.

1. « VX est ouvert ? », « où en est mon montage ? » : répondu par règles, jamais deviné. VX fermé, Jarvis le dit.
2. « Dis à VX de raccourcir l'intro » : la phrase arrive dans la discussion de VX, s'annule avec Ctrl+Z, et Jarvis rapporte la réponse de VX.

## Comment l'essayer

**Préparer.** Jarvis : `claude/equipe-09b-montage`. VX : `jarvis/etat-et-demandes`, avec un **projet d'essai, jamais un vrai**. Cocher les deux cases : dans Jarvis, le partage avec VX ; dans VX, « Travailler avec Jarvis ».

| Dire à Jarvis, sur le PC | Attendu |
|---|---|
| « VX est ouvert ? », VX fermé | « VX est fermé », tout de suite |
| « où en est mon montage ? », projet ouvert | le nom du projet et où il en est |
| la même, pendant `Monter.bat` | l'étape en cours ; s'il rate tôt, c'est dit raté |
| « dis à VX de raccourcir l'intro » | la phrase arrive dans la discussion de VX, le montage change, Jarvis rapporte la réponse |
| Ctrl+Z dans VX | le changement est défait |
| « dis à VX : écris « Merci » » | VX reçoit `écris « Merci »` en entier |
| une demande où VX demande une précision, puis « … puis où en est mon montage ? » | Jarvis pose la question de VX et attend ; ta réponse va à VX, puis la suite part |
| « dis à VX de raccourcir l'intro puis mets du jazz » | VX reçoit seulement l'intro, le jazz part sur Spotify |
| fermer VX pendant une demande | « Je ne sais pas si c'est fait », jamais « c'est fait » |
| une demande de changement depuis le téléphone | refusée ; l'état se dit, sans le nom du projet |
| « dis à VX de couper le début puis baisse le son » | tout va à VX : c'est le son de la vidéo |
| case de Jarvis décochée | tout est comme avant |

**Limites.** Une demande qui fait plusieurs modifications demande plusieurs Ctrl+Z, ou « Annuler » dans la discussion de VX. « … puis mets [un artiste] » reste dans la demande à VX : Jarvis ne sépare que les genres de musique courants, « Spotify », et les ordres qu'il connaît.

**Essayé** (code final `eaca145`, VX `5b57897`) : types et style sans erreur. Cœur 7 012 bons, banc 756 bons, bureau 2 028 bons et **2 ratés** (`store`, `phone/pensebete`) : délai de 5 s dépassé, PC chargé, fichiers que la 09b ne touche pas ; rejoués seuls, bons 3 fois sur 3. VX : 958 bons, construction bonne. Avant la seconde relecture, le vrai code de Jarvis contre le vrai code de VX, avec un faux modèle et un projet inventé : fermé, ouvert, pendant une demande, VX tué en route.

**Pas essayé** : le vrai Qwen 4, les vraies fenêtres, un vrai montage changé puis annulé, Spotify après une demande à VX, la voix, l'enceinte, le téléphone. Rien n'est fusionné dans la branche `dev` de VX.

## Journal
- 28/12, senior. Carte tirée de la 09, pour livrer le partage de Qwen 4 sans attendre.
- 28/12, senior. Commencée, branche `claude/equipe-09b-montage`, partie de `claude/equipe-05a-avec-06-09` (05a, 06 et 09 réunies, pour ne pas refaire les mêmes conflits) ; dans VX, branche `jarvis/etat-et-demandes`.
  - **Compris** : Jarvis dit où en est un montage à partir de ce que VX écrit, jamais au hasard ; « dis à VX de… » arrive dans la discussion de VX, et Jarvis rapporte sa réponse.
  - **Chemin** : les petits fichiers du dossier partagé, lus par règles, sans modèle. VX écrit son état ; Jarvis dépose la demande et attend, dix minutes au plus.
  - **Trouvé** : le montage automatique (`Monter.bat`) est un programme à part de l'application : il écrit son propre état.
  - **Réussi si** : la réponse est juste VX ouvert, et dit « fermé » VX fermé ; une demande change le montage et s'annule d'un Ctrl+Z ; « c'est fait » seulement si VX l'a dit.
- 28/12, senior. Finie. Relue deux fois : huit défauts, puis quatre de plus dans mes corrections, tous corrigés. Les plus sérieux : la demande arrivait amputée à VX, et la réponse à une question de Jarvis pouvait partir à VX. Les dernières corrections (`eaca145`) n'ont pas été relues, seulement essayées. Coupée par défaut.
