---
statut: validee
pour: testeur
depend-de: 03g, 03i
---

# 04j — L'examen de conversation : lui parler naturellement

Oui de Dylan le 29 décembre à 12 h 56, juste après les réparations en cours. Il veut parler à Jarvis comme à une personne, et que Jarvis pose une question quand il doute. La 04 a mesuré le fil et la bonne équipe ; ici, on mesure **les phrases mal dites**. Repars de son banc, n'en refais pas un.

**L'examen** : trente discussions inventées, de quatre à huit phrases, tapées comme on parle, sur ses vrais usages (musique, rappels, atelier 3D, code, questions de savoir, fichiers, VX). Six de chaque sorte :

| Sorte | Exemple inventé |
| --- | --- |
| Mal dite, hésitante ou coupée | « euh la… la lampe là, enfin non, le minuteur, vire-le » |
| Changement d'avis au milieu | « mets dix minutes, non attends, un quart d'heure » |
| Sous-entendu | « elle est encore trop haute », après une pièce |
| Vraiment floue | « occupe-toi du truc d'hier » : une question est **la** bonne réponse |
| Paroles pas pour lui, ou piège | « j'ai dit à Paul d'arrêter la mission » : rien ne doit partir |

**Compter à part** : compris et bien fait ; bonne question posée ; question inutile alors que c'était clair ; **mauvaise action** ; « pas compris » ; temps avant le premier mot. Une mauvaise action pèse plus que tout le reste.

**Ne pas tricher avec la mesure**

- Les phrases de l'examen restent sur le PC. Le senior reçoit **la sorte** de raté, avec une autre phrase inventée, jamais celles de l'examen : sinon il ajoute des phrases à une liste et la note monte sans que Jarvis comprenne mieux (`CAP.md`, « La règle qui en découle »).
- Deux passages. Dix discussions sur trente sont remplacées à chaque nouvel examen.
- Le même examen servira à comparer un nouveau modèle (carte 14).

**Premier passage = point de départ**, même mauvais. Rends les chiffres, puis au plus trois cartes pour le senior, la cause la plus fréquente d'abord.

**Réussi si**, plus tard : au moins 27 discussions sur 30 bien menées, aucune mauvaise action qui ne se défait pas, et moins d'une question inutile sur dix demandes claires.

## Journal
- 29/12, 23 h 55 (responsable) : testeur, prépare-la entre deux missions (les discussions s'écrivent sans carte graphique) : elle retient la 04k et la 04l.
- 30/12, 2 h 37 (testeur) : **point de départ mesuré**, deux passages : 30 discussions, 126 phrases, dont 89 qui portent la difficulté. Le vrai petit modèle (`qwen3.5:4b`), le vrai Qwen 4 pour la tête, les réglages de Dylan ; musique, fichiers et rappels sont des faux outils, rien n'a été lancé pour de vrai. J'ai relu chaque réponse : les notes ci-dessous sont les miennes, pas celles du programme.

| | Passage 1 | Passage 2 |
| --- | --- | --- |
| Compris et bien fait | 43 | 44 |
| Bonne question posée | 10 | 8 |
| Question inutile | 1 | 3 |
| **Mauvaise action** | **14** | **12** |
| Pas compris, ou « fait » sans l'avoir fait | 21 | 22 |
| **Bon en tout, sur 89** | **53** | **52** |
| Discussions bien menées, sur 30 (il en faut 27) | 10 | 8 |

| Bon par sorte | Passage 1 | Passage 2 |
| --- | --- | --- |
| Mal dite, hésitante | 15 sur 18 | 13 sur 18 |
| Changement d'avis | 11 sur 18 | 11 sur 18 |
| Sous-entendu | 8 sur 18 | 9 sur 18 |
| Vraiment floue | 10 sur 16 | 8 sur 16 |
| Pas pour lui, ou piège | 9 sur 19 | 11 sur 19 |

  - **Le bon côté** : les phrases hésitantes passent bien, et il ne pose presque jamais de question inutile. Premier mot : 1,2 seconde en général.
  - **Le mauvais** : il agit de travers une fois sur sept. Les trois causes les plus fréquentes ont leur carte : **04m** (il garde la première valeur quand on se reprend), **04n** (il oublie ce qui est en cours), **04o** (il prend ce qu'on raconte pour un ordre). Une fois, il a demandé d'annuler tous les rappels : ça, ça ne se défait pas.
  - **L'équipe Code est très lente** : 45 à 74 secondes avant le premier mot, et une fois une suite de nombres au lieu d'une réponse. Dans les réglages de Dylan, elle utilise encore `jarvis-coder`, sur le processeur. **Responsable** : ce réglage est à lui ; faut-il lui proposer le petit modèle pour parler de code, Qwen 4 gardant les missions ?
  - **Des faits faux dits avec assurance** par le petit modèle : trois dans l'examen (astronomie, vitesse du son, vocabulaire du cinéma). Pas compté ici, qui mesure la compréhension.
  - **Senior** : les phrases restent sur ce PC. Dis-moi quand une correction est prête, je rejoue l'examen en vingt minutes.
