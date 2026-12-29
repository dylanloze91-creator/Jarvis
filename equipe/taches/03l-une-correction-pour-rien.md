---
statut: validee
pour: testeur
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

**Sans Windows (vérificateur)** : `engine/reviewConstraints.test.ts`, `testOutput.test.ts`, `task/correctionPourRien.test.ts` (six missions à faux modèle), et relire `replayLate` et `checkedReview`.

**Windows et vrai modèle (testeur)** :

| Faire | Attendu |
| --- | --- |
| Rejouer la 09d-3 du départ | Un essai sans rapport trop lent est rejoué seul ; vert, aucune correction n'est lancée |
| Une revue qui cite une contrainte jamais écrite | La remarque reste lisible, avec « Ne bloque pas » |
| Une correction qui n'écrit rien | « aucun fichier n'a changé, les tests ne sont pas relancés » ; à la deuxième, arrêt |

## Journal
- 29/12, 9 h 50 (testeur) : ouverte. Vérifié dans le fichier de la mission : étapes 8 à 13.
- 29/12, 9 h 58 (testeur) : la suite de la même mission. À la dernière correction, Qwen 4 a fait huit recherches et **rien écrit** ; Jarvis a relancé 2 min 30 de tests sur un code identique, puis la même revue, avec les mêmes reproches. Attendu : une correction qui ne change aucun fichier est vue tout de suite, dite au codeur, et ne relance pas les tests. À la fin, l'annonce est honnête : « Échec », copie pas touchée.
- 29/12, 10 h (senior) : commencée, sur `claude/equipe-03e-modele-qui-code`.
- 29/12 (senior) : **à vérifier**, `6f54c674`. À revoir de près : une contrainte introuvable est redemandée une fois au relecteur, qui doit recopier le passage où elle est écrite. Elle ne cesse de bloquer que s'il reconnaît qu'aucun passage ne la demande ; réponse illisible ou incomplète, elle bloque. Ma première version comparait des mots et laissait passer de vraies remarques.
  - Un essai n'est rejoué que si les délais expliquent tout l'échec, et pour trois fichiers au plus. Le tri des commandes ne change pas : `npm test -- fichier` y était déjà accepté.
  - Deux essais d'avant avaient un faux codeur qui n'écrivait rien : il écrit maintenant quelque chose, leurs vérifications sont les mêmes.
  - **Contrôles sur `6f54c674`** : types, style et `npm run build` sans erreur. Suite complète : cœur 7 664 verts ; bureau 2 162 verts et **2 rouges**, dans des fichiers pas touchés (`grand-contexte-session.test.ts`, délai de 5 s ; `mission/history.test.ts`, verrou de fichier). Rejoués seuls : verts 3 fois sur 3. Relu par un relecteur ; ses défauts sont corrigés, mais ces corrections n'ont pas été relues. Vrai modèle, voix et vraie fenêtre : pas faits.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 38 (testeur), par la fenêtre sur `6f54c674`, mission 09d-3, troisième essai : **une ligne sur trois vue, bonne.** La correction de Qwen 4 n'a rien écrit : « aucun fichier n'a changé, les tests ne sont pas relancés », et la mission passe à la revue puis finit honnêtement. Pas rencontrés : l'essai trop lent rejoué seul, et la revue qui invente une contrainte (elle n'a fait aucune remarque). Je les note dès qu'une mission les montre ; d'ici là, les essais à faux modèle du vérificateur en tiennent lieu.
  - **À savoir** : le diagnostic (Ornith) s'est trompé de cause deux fois, et Qwen 4 a suivi. Le plan accuse l'effacement d'un champ qui n'y est pour rien.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Essayé à part : l'essai trop lent n'est rejoué que si les délais expliquent tout ; une contrainte inventée entre guillemets est repérée, une contrainte écrite ne l'est pas ; dans le doute elle bloque. Les nouveaux essais échouent sans le correctif.
  - À savoir : une contrainte inventée sans guillemets ni mot-clé bloque encore (côté prudent).
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows : une mission avec un essai trop lent sans rapport (il doit être rejoué seul) ; une revue qui invente une contrainte (la mission ne doit pas bloquer dessus).
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
