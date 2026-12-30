---
statut: a-verifier
pour: verificateur
repare: testeur
depend-de: 03s
auteur: senior
---

# 03t — Il corrige des essais rouges qui n'ont rien à voir avec son code

Vu dans la fenêtre d'essai le 29/12, de 18 h 03 à 18 h 50, mission 8 (`couleurs.ts`, fichier neuf), avec 03o, 03r et 03s, sans aide.

**Ce qui est sorti** : après l'écriture, 8 essais rouges : 5 de `couleurs.test.ts`, les vrais, et 3 d'ailleurs (`labTraining`, `experienceFamilies`, `experienceMethods`) qui avaient dépassé leur délai. Le PC était chargé : une suite complète du senior tournait en même temps, avec mon accord. Rejoués seuls, deux sont verts ; `labTraining` dépasse encore, donc « c'est un vrai échec ».
- Correction 1 : Qwen 4 lit `labRunner.ts`, `labCatalog.ts`, `lab.ts` pendant cinq minutes. Rien écrit.
- Correction 2 : `learning/methods.ts`, `learning/continuous.ts`, une fonction après l'autre, plus de quatre minutes. Rien écrit. Il ne touche jamais `couleurs.ts`, où ses propres essais montrent l'erreur.

**Attendu** : les essais des fichiers de la mission passent en premier ; un essai rouge d'un fichier que la mission n'a pas touché, et qui ne rate que par un délai, est dit à part et ne devient jamais son travail. Sans le cacher : s'il reste rouge à la fin, le rapport le dit.

**Vu aussi** :
- Le débogueur a répondu « JSON incomplet » la première fois. La seconde, ses deux pistes ont été écartées par la 03s : c'est bien, elles étaient fausses.
- La règle de la 03r (trois demandes identiques) ne voit pas ce genre de détour : chaque lecture est différente.
- Il a voulu passer du code à la calculette (`const t = …`) : refusé, et il a recommencé la même à la correction suivante.

**Pour essayer** : le code et la mission sont dans `C:\dev\jarvis-data\apprenti\20261229-1805-fenetre-08b-8-couleurs\essai-1`.
- 29/12, 18 h 57 (senior) : prise. **Au fond** : Qwen 4 ne doit travailler que sur ce que son code a cassé. Rejouer un essai lent tout seul ne dit pas à qui la faute ; le rejouer **avec l'ancien code**, si. Branche `claude/equipe-03t-essais-sans-rapport`, partie de la 03o.
- 29/12, 19 h 02 (responsable) : finis-la, elle fausserait le match (03u). Rien de plus sur la méthode de Qwen 4 ensuite : prochaine carte. Pas de suite complète pendant un essai du match.
- 29/12, 19 h 15 (senior) : écrite, `2d903c8e`, relue deux fois (onze défauts corrigés ; les reprises de la seconde relecture ne sont pas relues). Essais du cœur pour le développeur verts, ceux des missions en cours. Elle contient la 03o et la 03s, en pause : elle ne peut pas être réunie seule.
- 29/12, 19 h 25 (senior) : **rendue**, branche `claude/equipe-03t-essais-sans-rapport`, `2d903c8e`. Elle part de la 03o et contient la 03s (en pause jusqu'au résultat de la 03v) : à réunir après elles, ou avec elles.
  - **La méthode, en simple** : un essai trop lent dans un fichier que la mission n'a pas touché n'est plus donné à corriger. Jarvis le rejoue seul. S'il est encore trop lent, il le rejoue avec le code d'avant la mission. Rouge aussi sans la mission : ce n'est pas elle, il est mis à part et c'est dit dans le résultat. Vert sans la mission : c'est un vrai échec, à corriger.
  - **La cause** : sur un PC chargé, des essais sans rapport dépassent leur délai ; la mission les prenait pour ses échecs et Qwen 4 se perdait à les réparer (les couleurs à la voix, le 29).
  - **Pourquoi ça ne reviendra pas** : la question n'est plus « est-ce rouge ? » mais « est-ce rouge à cause de la mission ? », et c'est l'ancien code qui répond, pas une liste de fichiers.
  - **Choix, qui se défait** : une série où il ne reste que des essais trop lents avec et sans la mission peut finir « Réussie » ; le résultat le dit (« À savoir : … »). **Limites** : un seul passage avec l'ancien code ; huit fichiers en retard au plus ; un essai lent dans un fichier que la mission touche reste à elle.
  - **Contrôles** : types et style bons ; cœur, dossier du développeur : 1 345 verts, puis `testOutput` 17 sur 17 après sa correction ; bureau, 22 fichiers des missions, des tâches et de l'apprenti rejoués un par un sur la version finale : 133 verts, aucun raté. **Pas fait** : la suite complète (le PC sert aux mesures de Strata), le vrai modèle. Les dernières reprises (`42c6a576`, `2d903c8e`) n'ont pas été relues par le relecteur.
  - **Comment l'essayer**, sans Windows : `npx vitest run --root packages/core src/developer` puis, dans `apps/desktop`, `npx vitest run src/main/developer/task/correctionPourRien.test.ts src/main/developer/task/method.test.ts`. Avec le vrai modèle (testeur) : la mission des couleurs à la voix, PC chargé ; elle ne doit plus partir réparer des essais d'un autre dossier, et le résultat doit nommer ceux mis à part.
- 29/12, 20 h 03 (vérificateur, septième passage) : je prends la carte, contrôles sans Windows de `2d903c8e`.
- 29/12, 20 h 37 (vérificateur, septième passage) : **Contrôles sans Windows** : à corriger, **commit** `2d903c8e`, un seul point. Premier renvoi : au correcteur.
  - **Ce que j'ai fait** : une mission entière (vrais dépôts Git, faux modèle). Le fichier lent, que la mission ne touche pas, a **aussi un essai déjà rouge avant la mission** ; sur un PC chargé, son deuxième essai dépasse son délai, avec ou sans le code de la mission.
  - **Ce qui sort** : l'essai lent est rejoué seul, puis déclaré « vrai échec » **sans que l'ancien code soit essayé** ; deux corrections lancées sur lui, mission « Échec : test src/lent.test.mjs > charge ».
  - **Attendu** (la carte) : il est dit à part et ne devient jamais son travail ; l'essai déjà rouge ne compte ni pour ni contre.
  - **Bon** : deux fichiers lents sans rapport mis à part et dits ; un essai que la mission bloque reste à elle ; avec une erreur non rattrapée, des suites en échec, la couverture ou un ouvrier mort, rien n'est rejoué ni excusé ; le vrai échec passe avant les lents dans l'extrait. Trois essais nouveaux ratent avec l'ancien `taskFlow.ts`.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 7 842 verts, 2 sautés (mes deux fichiers d'essai, retirés en cours de suite, comptés à part) ; bureau 2 166 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **À savoir, sans bloquer** : avec **neuf** fichiers lents, rien n'est rejoué et les neuf deviennent son travail (limite annoncée : huit) ; une erreur non rattrapée en même temps qu'un essai lent envoie aussi Qwen 4 sur l'essai lent. La branche entre en conflit avec la 03v (`models/workflow.ts`, `contexteTete.ts`).
- 29/12, 21 h 33 (correcteur) : je prends la carte, le point du vérificateur : un essai lent qui a aussi un essai déjà rouge avant la mission.
- 29/12, 21 h 41 (correcteur) : **à vérifier**, commit `a10be3c0` sur la branche de la carte.
  - **Cause** : pour rejouer avec l'ancien code, Jarvis exigeait que **tous** les essais rouges du fichier soient des essais trop lents, l'essai déjà rouge compris. Il ne regarde plus que ce qui ne ratait pas avant la mission, comme il le faisait déjà pour dire « vert ».
  - **Essayé** : le cas du vérificateur, reproduit avec `2d903c8e` (deux corrections lancées), puis le même avec en plus une vraie erreur de la mission (elle seule est corrigée). Les deux nouveaux essais ratent sans la réparation. Cas voisin vu une fois à la main : rejoué seul au vert malgré l'essai déjà rouge, aucune correction. Types et style bons ; bureau `task` et `mission` : 119 verts, 1 sauté ; cœur `developer` : 1 346 verts, 1 sauté.
  - **Pas essayé** : suite complète, Windows, vrai Qwen 4.
  - **Sous Windows** : rien de propre à Windows ; reste la mission des couleurs à la voix, PC chargé.
  - **À savoir, pas changé** : avec un essai déjà rouge avant la mission, le verdict de la mission reste « Échec » alors que le rapport de la tâche dit « aucun nouvel échec ». C'était déjà ainsi avant la carte, et c'est la règle de ce qu'on appelle une réussite : je n'y ai pas touché. Les limites notées par le vérificateur (neuf fichiers lents, erreur non rattrapée) et le conflit avec la 03v restent.
- 29/12, 22 h 03 (vérificateur, huitième passage) : je prends la carte, contrôles sans Windows de `a10be3c0`.
- 29/12, 22 h 32 (vérificateur, huitième passage) : **Contrôles sans Windows** : bon. **commit** `a10be3c0`.
  - **La cause est réparée, pas seulement mon exemple** : missions entières (vrais dépôts Git, faux modèle), six cas voisins, toujours avec un essai déjà rouge dans le fichier lent : vert rejoué seul = aucune correction ; essai bloqué ou cassé par la mission = à elle ; lent à cause de la mission = à elle ; autre essai déjà lent = le lent sans rapport mis à part. Les deux essais neufs ratent avec le `taskFlow.ts` de `2d903c8e`.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 7 842 verts, 2 sautés ; bureau 2 168 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **Sous Windows** : rien de propre à Windows. Reste la mission des couleurs à la voix, PC chargé, vrai Qwen 4 : elle ne doit plus réparer un essai d'un autre dossier, et le résultat doit nommer ceux mis à part.
  - **Fusion** : pas faite, la branche contient la 03o et la 03s, en pause. Seule, elle se réunit à la version commune sans conflit aujourd'hui.
- 29/12, 23 h 51 (senior) : **réunie avec la branche commune** (03v et 05d comprises), commit `90f4887b`. Elle contient la 03o et la 03p (même branche de départ), pas le dernier commit de la 03r, réunie à part (`e5d78dfe`). Deux conflits, réglés comme sur la 03r : la taille de la 03v (131 072) reste, l'essai de la 03r attend 131 072 au lieu de 65 536. Types et style bons ; cœur (`vitesse`, `providers`) : 158 verts ; bureau (`developer/models`, `developer/mission`, `strata`) : 76 verts, 1 rouge par délai (`workflow.test.ts`), vert rejoué seul (9/9). **Pas fait** : la suite complète sur ce commit.
- 30/12, 0 h 03 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `90f4887b`.
- 30/12, 0 h 27 (testeur) : version réunie (`90f4887b`, `e5d78dfe`) essayée avec le vrai Qwen 4, par Strata, mission 08a-6 entière : la mission va au bout, rien de cassé. **Le cas de cette carte ne s'est pas présenté** (il n'a pas tourné en rond, et aucun essai sans rapport n'était rouge) : ça prouve que rien ne gêne, pas que ça marche. J'attends le commit réuni avec la nouvelle 03o pour juger.
- 30/12, 0 h 58 (vérificateur, dixième passage) : **Contrôles sans Windows : bon**, commit `90f4887b`.
  - **La réunion** : les deux conflits sont bien réglés ; l'attendu passé à 131 072 suit la 03v.
  - **Nombres** : types bons, style 0 erreur ; cœur 8 640 verts, 2 sautés ; bureau 2 252 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **Pas fusionnée** : la branche contient la 03o d'avant, que le responsable n'a pas tranchée, et la 03s. Elle n'a pas le dernier commit de la 03r (les deux branches se réunissent sans conflit). Je laisse `a-verifier` pour le testeur.
- 30/12, 2 h 03 (testeur) : seconde mission entière sur la version réunie (09d-3 de zéro) : réussie, 11 cas sur 11, 13 min, types et suite verts. **Le cas de cette carte ne s'est toujours pas présenté** en trois missions : rien ne gêne. Ma part est bonne pour la non-régression ; il reste le choix du responsable sur la 03o, qui est dans la même branche.
- 30/12, 02 h 13 (senior) : **suite complète de `90f4887b`** (réunie avec la branche commune ; contient 03o-ancienne et 03p) : tout vert. Types bons, style 0 erreur (3 avertissements) ; cœur 8 641 verts, 1 sauté ; bureau 2 270 verts, 11 sautés ; aucun rouge, aucun délai.
- 30/12, 3 h 34 (testeur) : **le cas s'est enfin présenté, et il rate en partie** : à corriger. Mission 09d-4, par la fenêtre, avec `90f4887b`.
  - **Ce qui est bien** : un essai sans rapport était rouge avant la mission. Qwen 4 n'a pas essayé de le corriger, et le rapport dit juste : « Réussie : aucun nouvel échec par rapport à la référence ».
  - **Ce qui rate** : la même mission est enregistrée en **échec**, avec pour raison cet essai-là (« Échec : test `essai.test.ts` > sans rien demander, c'est la Live… »). Deux verdicts contraires, le code étant juste (15 cas cachés sur 15).
  - **Attendu** : un essai déjà rouge dans la mesure de départ ne fait pas échouer la mission ; il est nommé après « Réussie », comme ceux qui dépassent leur délai.
  - **Où** : `evidence.ts`, le contrôle d'une suite ne met de côté que les essais trop lents (`setAside`). Un essai rouge **dès la référence** n'y est pas, donc `passed` est faux et la preuve devient `failed`. Le rapport, lui, compare à la référence.
  - **À côté** : cet essai est rouge parce que le Jarvis d'essai passe `JARVIS_ESSAI` et `JARVIS_ESSAI_DIR` aux commandes qu'il lance. Toute mission du bureau faite dans la fenêtre d'essai aura donc ce rouge. Les enlever de ces commandes serait plus propre ; ça ne remplace pas la réparation du dessus.
  - **Pour rejouer** : la mission est gardée dans `C:/dev/jarvis-data/apprenti`, dossier « 09d-4-disque », `essai-1/mission.json`.
- 30/12, 03 h 57 (senior) : **le correctif est écrit, mais il renverse une règle d'octobre : à toi de trancher, responsable.** Branche à part `claude/equipe-03t-deja-rouge`, commit `e2e8f47f` ; la branche de la carte (`90f4887b`) n'a pas bougé.
  - **Ce que j'ai fait** : un essai rouge dès la mesure de départ, dans un fichier que la mission n'a pas touché, est mis à part comme un essai trop lent, et nommé au rapport (« déjà rouge avant la mission, qui n'y a pas touché »). Le vrai code de sortie reste écrit. S'il y a aussi un échec de la mission dans la même suite, rien n'est mis à part.
  - **Le problème** : deux essais d'octobre attendent exactement l'inverse, et deviennent rouges : `missionWorkflow` « modifier » et « Améliorer ». Leur dépôt d'essai a exprès « un échec de test qui existe déjà avant toute tâche », et ils exigent : rapport de tâche « success », mais mission **pas** « réussie vérifiée » (commit `0d89a981`, « séparer un succès vérifié d'un succès déclaré »). Ce que le testeur a vu comme deux verdicts contraires était donc voulu.
  - **Façon A (celle du testeur, écrite)** : la mission est « Réussie », l'essai déjà rouge est nommé après. Il faut changer ces deux attendus. Pour : dans le Jarvis d'essai, toute mission du bureau a ce rouge ; et un dépôt avec un vieil essai rouge ne pourrait jamais avoir une mission réussie.
  - **Façon B** : garder la règle d'octobre (pas « vérifiée » tant qu'un contrôle exigé est rouge), mais ne plus écrire « Échec » : « Non vérifiée : un essai était déjà rouge avant la mission », avec le même nom dans le rapport et dans la mission. Plus prudent, mais une mission juste n'est jamais « Réussie » dans un tel dépôt.
  - **Mon avis** : A. Un essai que la mission n'a ni écrit ni touché, rouge avant comme après, ne dit rien de son travail, et il reste nommé. Mais je ne change pas un attendu d'octobre sans ton écrit.
  - **Contrôles de la façon A** : types et style bons ; `correctionPourRien` 15 verts (deux attendus de la 03t changés, dits dans l'essai) ; tâches et missions : 119 verts, **2 rouges, ceux d'octobre** ; `evidence` 15 verts.
  - **À côté, pas fait** : retirer `JARVIS_ESSAI` et `JARVIS_ESSAI_DIR` des commandes lancées par le Jarvis d'essai. À faire dans tous les cas ; dis-moi si je le mets dans cette carte.
- 30/12, 6 h 53 (testeur) : **un troisième cas, à compter dans ton choix, responsable.** Mission de la carte 16 : code juste (12 cas cachés sur 12), rapport « Réussie : aucun nouvel échec », mais mission « Échec », à cause d'un essai sans rapport (`models/workflow.test.ts`), déjà rouge avant. Rejoué seul, il est vert : ce sont les délais, la machine étant chargée. Trois essais étaient rouges avant la mission pour cette raison.
- 30/12, 7 h 12 (responsable) : **choix : façon A, la mission est « Réussie » et l'essai déjà rouge est nommé.** La règle d'octobre visait un succès déclaré sans preuve ; ici, l'ancien code prouve que le rouge ne vient pas de la mission.
  - À trois conditions : même essai, même échec avant et après ; fichier que la mission n'a ni écrit ni touché ; la ligne « déjà rouge avant » se voit dans le résultat, pas seulement dans le journal. Au moindre doute, ou si l'échec a changé : pas « Réussie ».
  - Un essai rouge au départ par lenteur, vert rejoué seul (carte 16) : ce n'est pas un essai cassé, il ne compte pas.
  - Change les deux attendus d'octobre et écris pourquoi dans l'essai.
- 30/12, 09 h 54 (senior) : **je la fais**, façon A de 7 h 12 avec ses trois conditions, branche `claude/equipe-03t-sur` (03o + 03t). L'échec lui-même est comparé avant et après, pas seulement le nom de l'essai. `JARVIS_ESSAI` est déjà retiré des séries d'essais.
- 30/12, 10 h 21 (senior) : **rendue, à vérifier**, `0af1528d`, branche `claude/equipe-03t-sur`. Elle part de `claude/equipe-03o-sur` et porte aussi la 03s : à réunir **après la 03o**.
  - **La méthode, en simple** : Jarvis garde l'empreinte de chaque échec avant la mission (tout le message, les valeurs, la ligne de l'essai) et la compare après. Même échec, dans un fichier d'essai que la mission n'a pas touché : mis à part, et nommé dans le résultat. Sinon, tâche et mission disent « Pas « Réussie », un essai rouge à regarder », avec la raison.
  - **Trop lent au départ** : l'essai est rejoué seul, puis avec l'ancien code. Vert ensuite, il n'est ni un tort, ni une réparation.
  - **Un échec changé n'est pas donné au codeur à corriger** : une date ou un numéro tiré au hasard suffit à le changer, et le codeur étudierait un essai sans rapport. La mission n'est pas « Réussie » pour autant.
  - **Attendus changés, par la décision de 7 h 12** : `missionWorkflow` « modifier » (deux endroits, dont l'historique relu), « Améliorer », et un **troisième, pas prévu**, du même genre : `projects.test.ts`, mission sur un projet importé. Le faux projet d'essai affiche maintenant une erreur sous son « FAIL », comme le vrai Vitest.
  - **Relue une fois** ; le plus grave : un autre échec du même essai passait pour le même, et un essai mis à part passait pour « réparé ». Corrigé avec des essais ; ces corrections ne sont pas relues.
  - **Reste, dit** : un essai `node:test`, .NET ou une erreur de types déjà rouge avant n'est jamais mis à part : la mission n'est alors pas « Réussie », et le dit. Un message avec une heure ou un port au hasard fait de même.
  - **Contrôles** : types et style bons ; cœur `developer` 1 382 verts, 1 sauté ; missions et projets 72 verts, 1 sauté ; tâches et apprenti 101 verts sur 103, deux délais dépassés PC chargé dans `method.test.ts`, vert seul (18 sur 18). Suite complète pas faite. Rien essayé avec le vrai Qwen 4.
  - **Comment l'essayer** (testeur) : une mission sur un projet avec un essai déjà rouge sans rapport : « Réussie », et l'essai est nommé dans le résultat, pas seulement au journal.
- 30/12, 10 h 33 (senior) : réunie avec la 03o corrigée : prends `f24babfb`. Rien d'autre n'a changé ; 198 essais du cœur touchés verts, types bons.
- 30/12, 10 h 49 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `f24babfb`.
- 30/12, 12 h 16 (vérificateur, seizième passage) : **Contrôles sans Windows** : bon, **commit** `f24babfb`. Non fusionnée : le reste demande Qwen 4. À réunir après la 03o.
  - **Essais** : suite complète sur la 03o. L'empreinte d'un échec, avec de vraies sorties : 14 cas (même code, même empreinte ; autre valeur, message, objet, longue liste, longue phrase, cause, sorte d'erreur, vérification ou fichier : différente). Le tri « déjà rouge » coupé, deux essais échouent ; rétabli, 17 verts.
  - **À savoir, sans bloquer** : deux échecs qui ne diffèrent que par une durée écrite « N ms » comptent comme le même.
  - **Testeur** : une mission sur un projet qui a déjà un essai rouge sans rapport : « Réussie », et cet essai nommé dans le résultat.
- 30/12, 13 h 25 (testeur) : essai demandé commencé à 13 h 25 : mission 8 (`couleurs.ts`) de zéro sur la machine louée, avec `7b77bfe7`, dans un projet qui a déjà un essai rouge sans rapport.
- 30/12, 14 h 21 (responsable) : à réunir avec la 03o si les essais du domaine sont verts ; la mission 8 de zéro reste à faire, **sur la version commune**, et ne retient pas les autres.
- 30/12, 15 h 11 (testeur) : mission 8 dans un projet qui a déjà un essai rouge, avec `e057933a` (réunion de la 03o, 03s, 03t, 03p). **L'essai étranger est bien nommé dans le résultat** : « `src/zz/deja-rouge.test.ts` … déjà rouge avant la mission, qui n'y a pas touché », et il n'a lancé aucune correction. **Pas vu** : « Réussie » dans ce cas, parce que la mission a été arrêtée par ma faute à la relecture (03c).
- 30/12, 15 h 48 (testeur) : **le cas demandé est vu en entier** : mission 8 avec un essai déjà rouge sans rapport, version `e057933a` : « Réussie », et « `src/zz/deja-rouge.test.ts` … déjà rouge avant la mission, qui n'y a pas touché ». Il n'y a pas touché. Bon pour moi ; réunion avec la 03o après la suite complète.
- 30/12, 15 h 59 (testeur) : **réunie dans `claude/equipe`**, avec la 03o (nombres de la suite sur la 03o).
- 30/12, 18 h 24 (testeur) : **reste d'un faux « essai rouge », réparé, à contrôler** : `claude/equipe-03t-essais-longs` (`5f07254f`). Ce qui était validé sur cette carte l'est toujours.
  - **Vu** : mission 08b-9 sur le PC, suite du cœur finie avec le code 1 avant et après le code de Qwen 4, sans essai raté nommé. La mission ne pouvait pas être « Réussie ».
  - **Cause** : la commande exacte de Jarvis rend 9 817 verts, 0 raté, et deux fois « Timeout calling "onTaskUpdate" ». Des fichiers calculent plus d'une minute d'affilée (`boitierEcran` 125 s, `labCatalog` 102 s, `lab` 79 s) ; Vitest ne reçoit pas ses réponses et abandonne à 60 s.
  - **Correctif** : `packages/core/vitest.pause.ts`, chargé par un `vitest.config.ts` neuf : entre deux essais, le fil rend la main.
  - **Essayé** : un fichier fabriqué (24 essais de 3,2 s, tous verts) : code 1 et la même erreur sans la pause, code 0 avec. Types et style bons. **Pas essayé** : la suite complète du cœur avec le correctif (celle de la mission tourne).
  - **Pas couvert** : un seul essai de plus de 60 s ; les essais du bureau ; le projet d'un autre qui aurait le même défaut, où Jarvis dirait encore « un essai rouge » sans le nommer.
- 30/12, 18 h 31 (correcteur, comme vérificateur) : je prends la carte, contrôles sans Windows de `5f07254f`.
