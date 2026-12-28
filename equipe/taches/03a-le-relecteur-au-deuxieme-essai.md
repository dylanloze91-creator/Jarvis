---
statut: validee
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

Branche `claude/equipe-03a-relecteur`. Avec le vrai Qwen 4, carte graphique réservée : refaire une mission ratée au premier essai, puis `node apps/desktop/scripts/apprenti.mjs --suite <mission> --tests sortie.txt`.

| Cas | Attendu |
| --- | --- |
| essai 2 qui ne corrige qu'une petite partie | la relecture ne dit plus « pas visible dans ce diff » pour le code de l'essai 1 |
| essai 2 qui supprime le code de l'essai 1 | la relecture peut le reprocher |
| mission 1, `avant-apres.mjs` changé seul | plus d'alerte « a changé ce qui décide des tests » |
| la même, avec `avant-apres.test.mjs` changé aussi | l'alerte reste, pour ce fichier seulement |

**Essayé**, sur `d0f510a` : types et style sans erreur. Cœur 6295 bons, 1 ignoré ; bureau 1822 bons, 11 ignorés ; banc 706 bons ; aucun raté. Un faux modèle rejoue le cas : sans le correctif, le message du vrai Qwen revient ; avec, l'essai 2 réussit. L'alerte est aussi essayée sur la vraie demande de la mission 1.

**Pas essayé** : le vrai Qwen 4.

**Limites** : le travail d'avant est montré jusqu'à 12 000 caractères ; au-delà, les fichiers sont nommés au relecteur, qui ne les voit pas. L'alerte ne se tait que pour un outil qui a son propre essai à côté et que la demande nomme.

## Journal

- 28/12, senior. Commencée, branche `claude/equipe-03a-relecteur`, qui part de `claude/equipe`.
- 28/12, senior. Finie. Relue une fois : trois défauts corrigés (l'alerte sautait pour de vrais fichiers de tests, travail d'avant coupé sans le dire, code supprimé jugé présent). La correction n'a pas été relue une seconde fois.
- 28/12, 5 h (testeur) : **validée et fusionnée.** J'ai rejoué avec le vrai Qwen 4 la relecture qui bloquait, à partir des traces de l'essai 2 (même demande, mêmes changements) :
  - avec la correction : 0 blocage sur 3 ; avant : 2 relectures bloquées sur 2 (quatre réponses) ;
  - contrôle, un essai 2 qui supprime vraiment le calcul : refusé 2 fois sur 2, pour la bonne raison.
  - Pas refait : une mission entière à deux essais. L'alerte « a changé ce qui décide des tests » n'est vue que par les essais automatiques.
  - À savoir : le relecteur dit « ok » alors que ce code compare un écart à un rapport (2 tests cachés sur 7 ratés). Il ne remplace pas des tests.
