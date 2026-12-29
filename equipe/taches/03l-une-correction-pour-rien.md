---
statut: en-cours
pour: senior
depend-de: 03k
---

# 03l — La mission corrige ce qui n'est pas en panne, et oublie la demande

Vu dans la mission 09d-3 de Qwen 4, par la fenêtre, le 29 décembre (mission `2026-12-29-829092e6`).

| Ce qui s'est passé | Ce qu'on veut |
| --- | --- |
| Un essai **sans rapport** (`learning/experienceFamilies.test.ts`) a dépassé ses 5 s. Jarvis a lancé un diagnostic, une correction et une nouvelle série : environ 6 min, et une des trois corrections permises. Le diagnostic demandait de modifier cet essai-là | Un essai rouge pour cause de délai, dans un fichier que la mission ne touche pas et vert au départ, est rejoué seul avant tout. Vert : on continue et on le dit. Rouge encore : c'est un vrai échec |
| La revue a bloqué au nom d'une contrainte « pas d'historique » que **personne n'a écrite** : ni la demande, ni l'objectif. La demande dit le contraire : « reprendre une idée écartée lui rend l'état qu'elle avait avant » | Un point bloquant qui cite une contrainte doit la trouver dans la demande, l'objectif ou les règles du projet. Sinon il ne bloque pas |
| Le diagnostic a suivi, et proposé de « simplifier la fonction pour ne pas restaurer d'état passé » | Celui qui diagnostique et celui qui corrige ont la demande d'origine sous les yeux, et elle passe avant l'avis de la revue |

**Réussi si** : un essai fait dépasser son délai à un test sans rapport, et la mission continue sans correction ; une revue qui invente une contrainte ne bloque pas ; un vrai échec et une vraie remarque bloquent toujours.

## Comment l'essayer

(rempli par le senior)

## Journal
- 29/12, 9 h 50 (testeur) : ouverte. Vérifié dans le fichier de la mission : étapes 8 à 13.
- 29/12, 9 h 58 (testeur) : la suite de la même mission. À la dernière correction, Qwen 4 a fait huit recherches et **rien écrit** ; Jarvis a relancé 2 min 30 de tests sur un code identique, puis la même revue, avec les mêmes reproches. Attendu : une correction qui ne change aucun fichier est vue tout de suite, dite au codeur, et ne relance pas les tests. À la fin, l'annonce est honnête : « Échec », copie pas touchée.
- 29/12, 10 h (senior) : commencée, sur `claude/equipe-03e-modele-qui-code`.
