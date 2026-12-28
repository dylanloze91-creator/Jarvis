# Le dialogue, mesuré avec le vrai modèle (28 décembre 2026)

Par le testeur, sur `claude/equipe`. Outils simulés : rien n'a été fait sur le PC. Phrases tapées, pas dites à la voix.

## En deux mots

Qwen 4 travaille mieux qu'avant : il ne tourne plus en rond. **Mais l'objectif de la carte 04 n'est pas atteint** : 6 conversations sur 10 tiennent, il en fallait 8.

## Avant / après (3 passages)

| | Avant (`bases-quotidien`) | Après (`claude/equipe`) |
| --- | --- | --- |
| Gros travaux de Qwen 4 réussis, sur 6 | 4,0 | 5,7 |
| … arrêtés par « trop d'appels d'outils », sur 18 | 6 | 0 |
| … recherches refaites à l'identique | 39 | 0 |
| … durée médiane | 39 s | 32 s |
| Demandes de tous les jours réussies, sur 126 | 123,0 | 123,7 |

- Les recherches du banc rendent toujours la météo : ces chiffres ne disent rien de la qualité d'un comparatif.
- `avant-apres.mjs` annonce « nettement plus lent » (0,8 s contre 1,1 s) pour les demandes de tous les jours. C'est une fausse alerte : demande par demande, l'écart médian est de 1 ms, et la vitesse est la même (74 jetons/s).

## Dix conversations de dix échanges (2 passages)

| | Passage 1 | Passage 2 | Visé |
| --- | --- | --- | --- |
| Bonne équipe | 86/97 (89 %) | 88/97 (91 %) | 90 % |
| Échanges qui dépendent du fil, justes | 55/69 | 56/69 | |
| Tous les échanges justes | 84/100 | 84/100 | |
| **Conversations qui tiennent** (au plus un raté de fil) | **6/10** | **6/10** | **8/10** |
| Premier mot, médiane | 1,7 s | 1,5 s | |

Sans compter l'équipe (la bonne réponse, même donnée par une autre) : 94 et 91 échanges sur 100, 9 et 8 conversations sur 10. Cette lecture a été ajoutée après la mesure ; elle ne remplace pas l'autre.

Attente corrigée après la première lecture : deux échanges de bourse étaient comptés faux à tort (l'équipe s'appelle « bourse »).

Cinq conversations (les ratées, et `conv-04`, `conv-10`) ont été rejouées 3 fois, pour la fréquence : 3, 1 et 1 sur 5 tiennent. C'est donc instable, et les 6 sur 10 ne sont pas un mauvais hasard.

## Ce qui rate, du plus gênant au moins gênant

Cartes 04a à 04f : changer de sujet après une image (5 fois sur 5) ; « ajoute-la à ma liste » (5 sur 5) ; « c'est fait » sans rien avoir fait (rare, grave) ; petites phrases à la mauvaise équipe ; Qwen 4 qui dit ne pas pouvoir joindre Qwen 4 ; une erreur sur une formule Excel (3 sur 9 après, 0 sur 9 avant : pas assez d'essais pour conclure).

## Pas mesuré

La voix, la fenêtre, de vraies recherches Internet, plus de dix échanges dans une même discussion, les dix retouches d'une pièce 3D, « Reprendre » après une coupure.

## Refaire la mesure

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --passages 2 --etiquette conversations`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`. Environ 10 minutes.

## Après les corrections 04a à 04f (28 décembre, 4 h 25)

| | Avant | Après |
| --- | --- | --- |
| Au bon endroit, dix discussions, deux passages | 89 %, 91 % | **99 %, 99 %** |
| Fil gardé (sur 69) | 55, 56 | **63, 65** |
| Réponses justes (sur 100) | 84, 84 | **92, 93** |
| Discussions tenues (sur 10) | 6, 6 | **8, 9** |
| Premier mot, médian | — | 1,6 s et 1,5 s |
| Demandes de tous les jours (sur 126) | 123,7 | 124, 123 |

Cinq discussions **nouvelles**, jamais vues par le senior : 93 % et 95 % au bon endroit, 35 et 34 réponses justes sur 40, 5 puis 4 tenues sur 5.

Pas réglé : la formule Excel (2 sur 10 ; `jarvis-coder` écrit du charabia dès qu'il reçoit des outils : 9 bonnes sur 23 avec, 20 sur 20 sans) ; Qwen 4 dit encore qu'il « ne peut pas transmettre » (3 sur 3) ; « mets un peu de jazz » cherche et ne lance rien (12 sur 12 ce matin, avant comme après).

Le banc compte « réussis » un charabia et un « je ne peux pas » : ses notes seules ne suffisent pas, il faut lire les réponses.
