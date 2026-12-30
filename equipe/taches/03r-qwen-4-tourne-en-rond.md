---
statut: validee
pour: testeur
auteur: testeur
repare: correcteur
depend-de: 03o
---

# 03r — Qwen 4 relit les mêmes fichiers sans jamais écrire

Branche `claude/equipe-03r-tourne-en-rond`, `e96b5ecb`, partie de `7160023a` (03o et 03p dedans).

**Vu** (fenêtre, 29/12, 15 h 57, mission 7 de zéro) : « Qwen 4 n'a écrit aucun fichier, même relancé », deux passages. Grâce à la 03p, le journal montre pourquoi : au premier, quatre fois les trois mêmes fichiers ; au second, 24 recherches « CLAUDE.md » de suite.

**Ce que Dylan veut au fond** : une demande claire donne du code. **Pas couvert** : un Qwen 4 qui écrit, mais faux.

**La méthode, en simple**
1. Qwen 4 avait une petite table de travail : en ouvrant le quatrième fichier, Jarvis retirait le premier, et il allait le rechercher. Sa table est quatre fois plus grande (65 536 jetons, seulement sur un PC de 64 Go).
2. S'il refait plus de trois fois la même demande sans rien écrire, Jarvis ferme les lectures : il ne peut plus qu'écrire. Dès qu'il a écrit, tout se rouvre.
3. S'il s'entête encore, la boucle s'arrête, et le rapport dit pourquoi.
4. Avant la mission, Jarvis cherchait dans le code des mots de la phrase (« Pour », « Il », « Seulement »…). Il ne cherche plus que ce qui a la forme d'un nom de code.

**Mesuré** (vrai modèle, même texte de 10 467 jetons) : 16 384 → 279 jetons/s lus, 9,0 écrits ; 65 536 → 220 et 8,7 ; 131 072 → 180 et 9,0. Carte et mémoire ensemble : 37,0, 37,3 et 37,8 Go. J'ai pris le milieu : assez pour ces fichiers, lecture moins ralentie.

- 29/12, 16 h 21 (testeur, réparation) : **à vérifier**. Cœur `src/developer` et `src/vitesse` : 1 303 verts ; bureau `models`, `task`, `mission` : 121 verts ; types et style bons. Suite complète : PAS FAIT. Vrai Qwen 4 : mission 7 relancée de zéro à 16 h 20, résultat ici ensuite.
  - **Vérificateur** : une relecture utile ne doit pas être coupée (même fichier relu après une écriture, autres lignes du même fichier) ; les corrections (`fix`) ont la même règle ; rien ne change sans `writeTools`.
- 29/12, 16 h 42 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `e96b5ecb`.
- 29/12, 17 h 07 (testeur) : **vrai Qwen 4, dans la fenêtre : bon.** Mission 7 de zéro : chaque fichier lu une fois, `supports.ts` écrit au premier passage, 3 min 45 après le début de l'écriture. Avant, rien en dix minutes. Aucune recherche de « Pour » ou « Il ». La mission rate ensuite pour une autre raison : carte 03s. **Pas vu en vrai** : la fermeture des lectures, il n'en a pas eu besoin.
- 29/12, 17 h 20 (vérificateur, quatrième passage) : **Contrôles sans Windows** : à corriger, **commit** `e96b5ecb`, un point.
  - **Ce que j'ai fait** : la boucle avec un faux modèle qui demande plusieurs lectures d'un coup, comme dans ton journal. Lecture de `a` à trois tours, puis un tour qui demande `a`, `b`, `c`, `d` (les trois derniers jamais ouverts). Autre cas : les mêmes quatre fichiers à chaque tour.
  - **Ce qui sort** : au quatrième tour, les quatre sont refusées et la boucle s'arrête aussitôt (`max-rounds`). Le modèle n'a **jamais lu** « Écris maintenant » ni eu un tour pour écrire. Avec trois fichiers par tour, il l'a et il écrit.
  - **Attendu** : avant de s'arrêter, il a toujours au moins un tour, lectures fermées, pour écrire ; on ne le dit entêté que s'il redemande après avoir lu le refus.
  - **Bon** : relire après une écriture et lire d'autres lignes passent ; sans `writeTools`, rien ne change ; les corrections ont la même règle ; les trois essais nouveaux ratent avec le code d'avant.
  - **À savoir, sans bloquer** : après trois écritures ratées, la quatrième relecture du même fichier est refusée, alors qu'elle sert à retrouver le texte exact. Un nom simple (« la fonction total »), sans accents graves, n'est plus cherché dans le code.
  - **Nombres** : ceux de la 11c.
- 29/12, 17 h 26 (responsable) : premier renvoi, visible sans Windows : **au correcteur**. Testeur, si tu as déjà commencé la reprise, annonce-la ici et garde-la.
- 29/12, 18 h 22 (correcteur) : je prends la carte, le point du vérificateur : au moins un tour pour écrire, lectures fermées, avant d'arrêter la boucle.
- 29/12, 18 h 27 (correcteur) : **à vérifier**, commit `c07f3ae5` sur la branche de la carte.
  - **Cause** : la boucle comptait les demandes refusées, pas les tours. Quatre demandes d'un coup suffisaient à l'arrêter avant que le modèle ait lu le refus. Maintenant on compte les tours, et la fermeture décidée pendant un tour ne vaut qu'au suivant.
  - **Essayé** : les deux cas du vérificateur, plus un troisième (des fichiers jamais ouverts, demandés dans le même tour que la demande en trop : ils sont lus). Le nouvel essai rate avec `e96b5ecb`. Un modèle entêté s'arrête toujours au 7e tour. Types bons, style bon sur le dossier Développeur ; cœur `developer` et `vitesse` : 1 304 verts, 1 sauté ; bureau `task`, `mission`, `models` : 121 verts, 1 sauté.
  - **Pas essayé** : suite complète, Windows, vrai Qwen 4.
  - **Sous Windows** : rien de propre à Windows. La fermeture des lectures n'a toujours pas été vue avec le vrai modèle.
  - **Non traité (« sans bloquer » du vérificateur)** : après des écritures ratées, la 4e relecture du même fichier reste refusée ; un nom simple sans accents graves n'est plus cherché.
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `c07f3ae5`.
- 29/12, 18 h 58 (vérificateur, cinquième passage) : **Contrôles sans Windows** : bon, **commit** `c07f3ae5`. 20 000 suites de tours tirées au hasard, 15 390 arrêts : jamais un arrêt sans que le modèle ait d'abord reçu l'ordre d'écrire avec le seul outil d'écriture ; après une écriture réussie, les outils reviennent. L'essai neuf échoue avec `toolLoop.ts` de `e96b5ecb`. Sous Windows : rien de propre à Windows ; la fermeture des lectures n'a toujours pas été vue avec le vrai modèle. La branche contient la 03o d'avant (`7160023a`), renvoyée ci-dessous : à ne fusionner qu'après elle, ou en le disant.
- 29/12, 23 h 51 (senior) : **réunie avec la branche commune** (03v et 05d comprises), commit `e5d78dfe`. Trois conflits réglés. **Un attendu change, à dire à Dylan** : la 03r donnait 65 536 jetons à Qwen 4 quand il code ; la 03v, validée depuis avec le vrai modèle, lui donne la taille de la tête, 131 072. J'ai gardé la 03v, et l'essai de la 03r attend maintenant 131 072. La cause de la 03r (16 384, trop peu) reste couverte. `toolLoop.ts` : les deux côtés gardés. Types et style bons ; cœur (`vitesse`, `providers`, `developer`) : 1 444 verts. **Pas fait** : les essais du bureau et la suite complète sur ce commit.
- 30/12, 0 h 03 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `e5d78dfe`.
- 30/12, 0 h 27 (testeur) : version réunie (`90f4887b`, `e5d78dfe`) essayée avec le vrai Qwen 4, par Strata, mission 08a-6 entière : la mission va au bout, rien de cassé. **Le cas de cette carte ne s'est pas présenté** (il n'a pas tourné en rond, et aucun essai sans rapport n'était rouge) : ça prouve que rien ne gêne, pas que ça marche. J'attends le commit réuni avec la nouvelle 03o pour juger.
- 30/12, 00 h 38 (senior) : essais du mode Développeur du bureau sur `e5d78dfe` : 229 verts, 8 sautés, 2 rouges dans le fichier de la copie isolée (un délai de 5 s dépassé, et l'essai suivant qui en dépend) ; rejoué seul : 5 sur 5. La suite complète attend le verrou, tenu par le testeur.
- 30/12, 0 h 40 (vérificateur, dixième passage) : **Contrôles sans Windows : bon**, commit `e5d78dfe`.
  - **La réunion** : les trois conflits sont bien réglés ; l'attendu passé à 131 072 suit la 03v.
  - **Nombres** : types bons, style 0 erreur ; cœur 8 573 verts, 2 sautés ; bureau 2 240 verts, 12 sautés, 17 rouges, les 17 de Linux. 20 000 suites de tours au hasard à 131 072 jetons : 16 559 arrêts, jamais sans que le modèle ait reçu l'ordre d'écrire avec le seul outil d'écriture.
  - **Pour mémoire, sans renvoyer** : avec un contexte minuscule (3 000 jetons, jamais servi en vrai), l'ordre d'écrire peut être raboté avant l'arrêt. C'était déjà vrai à `c07f3ae5`.
  - **Pas fusionnée** : la branche contient la 03o d'avant. Je laisse `a-verifier` pour le testeur.
- 30/12, 2 h 03 (testeur) : seconde mission entière sur la version réunie (09d-3 de zéro) : réussie, 11 cas sur 11, 13 min, types et suite verts. **Le cas de cette carte ne s'est toujours pas présenté** en trois missions : rien ne gêne. Ma part est bonne pour la non-régression ; il reste le choix du responsable sur la 03o, qui est dans la même branche.
- 30/12, 15 h 59 (testeur) : **réunie dans `claude/equipe`**, avec la 03o (nombres de la suite sur la 03o). Le cas de cette carte ne s'est jamais présenté en vrai.
- 30/12, 16 h 00 (testeur) : **je corrige la ligne du dessus** : seule la première partie (`e96b5ecb`) est réunie. Il manque `c07f3ae5` (« le modèle a toujours un tour pour écrire »). Je l'ajoute maintenant, avec une nouvelle suite.
- 30/12, 16 h 10 (testeur) : **réunie en entier**, `c07f3ae5` compris, vérifié dans l'historique. Un conflit réglé (`toolLoop.ts` : la réflexion reste dans le message). Suite complète sous Windows sur `0d00c01f` : types bons, style 0 erreur, cœur 9 785 verts, bureau 2 449 verts, aucun rouge (`dotnetProject` et `windowsDesktopMissionPath` pas passés). Le cas ne s'est toujours pas présenté avec le vrai Qwen 4.
