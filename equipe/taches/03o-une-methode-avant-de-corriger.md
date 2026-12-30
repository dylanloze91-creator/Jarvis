---
statut: validee
pour: testeur
auteur: senior
depend-de: 03v
---

# 03o — Une méthode avant de corriger

**PRIORITÉ 1**, oui de Dylan le 29 décembre à 12 h 49 : améliorer les missions ratées de Qwen 4. Après tes corrections en cours (03g, 10c, 11c).

**Ce que disent ses essais** (`equipe/APPRENTI.md`) : à la mission 3, trois essais sans méthode donnent 7, 8 et 8 sur 9. Le quatrième, avec une méthode et sans la solution, donne 9 sur 9 en 20 minutes, avec la vraie cause trouvée dès le plan. Entre-temps, un diagnostic faux d'un autre modèle a été suivi sans contrôle. Le testeur a donné cette méthode à la main : **Jarvis doit la donner lui-même, à chaque mission**, quel que soit le modèle.

**Avant d'écrire du code**

1. Découper la demande en cas : une ligne par chose à obtenir, avec les mots de la demande (« écartée deux fois de suite » donne deux appels à la suite, rien entre les deux).
2. Un essai par cas, écrit d'abord, qui rate sur l'ancien code (la preuve existe déjà : `fixProof`, carte 03k).
3. À la fin, chaque cas a son essai. Un cas sans essai est dit dans le rapport.

**Avant de corriger**

1. Relancer l'essai qui rate et partir de **sa** sortie, pas d'un résumé.
2. Suivre les valeurs à chaque étape, jusqu'à la première qui est fausse.
3. **Un diagnostic est une piste, pas un ordre** : il cite la ligne et la valeur fausse. S'il ne colle pas à la sortie de l'essai, il est écarté et c'est écrit.
4. Une correction qui ne change rien, ou le même échec deux fois : changer de cause, pas retoucher la même ligne.

5. **Un cas réparé n'en casse pas un autre** (vu à 13 h sur la mission 3 : le cas montré est réparé, un cas qui marchait ne marche plus). Avant de toucher une ligne, lister les autres cas qui y passent ; après, tous leurs essais repassent, pas seulement celui qui ratait.

**Fait par le code autant que possible** : relancer l'essai, comparer les échecs, vérifier qu'un cas a son essai. Le reste, en consignes courtes. Ne rallonge pas une mission facile : mesure le temps avant et après.

**Comment l'essayer (testeur, vrai Qwen 4, par la fenêtre)**

- Rejoue la mission 3 de zéro, sans aide ni méthode donnée à la main, deux fois. Avant : 7 sur 9 au premier essai.
- Puis les missions suivantes, normalement : c'est là que ça compte, la mission 3 ayant servi à écrire la méthode.

**Réussi si** : la mission 3 atteint 9 sur 9 sans aide au moins une fois sur deux et jamais moins de 8, et deux missions neuves passent du premier coup. Sinon, écris ce qui a été mesuré : on ne garde pas une règle qui n'aide pas.

## Journal
- 29/12, 13 h 02 (senior) : commencée.
- 29/12, 14 h 16 (senior) : **à vérifier**, `fb6c88af`, branche `claude/equipe-03o-methode` (elle contient aussi la 03p).
  - **La méthode, en simple** (pour le responsable) : avant de coder, Qwen 4 découpe la demande en cas, avec ses mots. Jarvis regarde si chaque cas a son essai et le rappelle une fois s'il en manque un. Quand un essai rate, Qwen 4 reçoit la vraie sortie, valeurs comprises, et la liste de tous les cas. Une explication qui cite une ligne ou une valeur introuvable est écartée, et c'est écrit. Ce que ça ne sait pas faire : juger si l'essai est bon, ni voir un cas que Qwen 4 a oublié dans la demande. L'autre façon, un second passage du modèle pour relire les cas, rallongeait chaque mission.
  - **La cause** : un cas sans essai, et une explication fausse suivie les yeux fermés (vu dans les traces de la mission 3). Les deux sont maintenant contrôlés par le code.
  - **Point 5** : la correction reçoit les autres cas et les ratés apparus depuis la correction d'avant.
  - **Un choix à connaître** : le même échec deux fois donne une relance « cherche une autre cause », une seule, puis l'arrêt net comme avant.
  - **Contrôles** : suite complète sur `fb6c88af` verte (cœur 7 719, bureau 2 172), style et build bons. Deux relectures, quinze points repris ; les dernières reprises n'ont pas été relues.
  - **Testé en vrai** : vrai Qwen 4 et fenêtre PAS FAIT. **Temps d'une mission facile avant et après : PAS MESURÉ**, à lire dans les durées des étapes.
  - **Pas traité** : un essai sans rapport qui rate une seule fois peut encore coûter une correction.
  - **Pour essayer** : mission 3 de zéro deux fois, sans aide, puis deux missions neuves, comme écrit plus haut. Regarde « Les cas de la demande » dans le rapport. **Vérificateur** : `taskMethod.ts` et `testOutput.ts`, avec tes propres sorties d'essais ; rien là-dedans n'a besoin de Windows.
- 29/12, 15 h 05 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `fb6c88af`.
- 29/12, 15 h 27 (testeur), `fb6c88af`, mission 3 de zéro, vrai Qwen 4, aucune aide : **à corriger.** 7 sur 9, il en fallait au moins 8. Sans la méthode : 7 sur 9 aussi.
  - **Mieux** : 22 min au lieu de 48. Un essai par cas, avec les mots de la demande ; la liste dans le rapport se lit bien. Un délai dépassé sans rapport a été rejoué seul et n'a pas coûté de correction.
  - **Le raté** : « reprendre une idée écartée lui rend l'état qu'elle avait avant ». Son code rend toujours « neuve ». Le plan disait déjà « de écartée à neuve ».
  - **Pourquoi rien ne l'a vu** : le cas « a un essai », mais cet essai part d'une idée neuve et vérifie qu'elle redevient neuve. Il serait vert avec un code qui n'a rien compris. La revue dit « ok, 0 remarque », et Jarvis annonce « **Réussie** ».
  - **La cause** : la méthode vérifie qu'un essai existe, pas qu'il peut rater. C'est la limite que tu avais écrite, et c'est elle qui décide. Troisième fois chez Qwen 4 : « avant » et « après » identiques (mission 1), des accents des deux côtés (09d-2), et ici. D'après ma fiche, une clé qui sert trois fois entre dans Jarvis : **un essai dont la réponse attendue est aussi la réponse par défaut ne prouve rien**.
  - **Attendu** : pour chaque cas, un essai qui raterait avec un code faux mais plausible ; et un rapport qui ne dit pas « Réussie » quand ce n'est pas vérifié.
  - Pas fait : le deuxième passage de la mission 3 (le premier suffit à manquer la règle). Je passe à la mission 7 de zéro, puis à une mission neuve, pour savoir si la méthode aide ailleurs.
- 29/12, 15 h 42 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon pour ce qui se vérifie ici, **commit** `fb6c88af`. La carte reste « à corriger » pour la mission 3 du testeur ; à refaire sur le code repris.
  - Types bons, style 0 erreur (3 avertissements) ; cœur 7 718 verts, 2 sautés ; bureau 2 154 verts, 17 rouges, 12 sautés (les 17 rouges de Linux, aussi sur `claude/equipe`).
  - Les essais de la méthode ratent bien avec l'ancien `taskFlow.ts`.
  - Essayé à part : vraie sortie Vitest à 8 échecs (valeur attendue, obtenue et ligne gardées), cas inventé refusé, titres d'essais simples, coupés, sautés, en commentaire, Python et C#, preuve inventée refusée.
  - À savoir, sans bloquer : un titre sous `describe.skip(`, dans un bloc `/* */` sans étoiles, ou une chaîne seule sur sa ligne compte comme un essai ; une preuve d'un seul caractère passe.
  - La branche part de `b43ed64f` : elle porte le défaut de la 03g.
- 29/12, 15 h 47 (senior) : reprise. **Ce que Dylan veut au fond** : que « Réussie » soit vrai. **La cause** : rien n'obligeait un essai à distinguer un bon code d'un code qui rend toujours la même chose.
  - **Deux façons** : glisser des erreurs dans le code et regarder si les essais ratent (sûr, mais long, et il faut deviner la bonne erreur) ; ou exiger, pour chaque cas, deux départs aux résultats différents, et vérifier que l'essai porte les deux. **Choisi : la seconde**, plus simple et sans attente de plus.
  - Fait sur `192e3a00` : Jarvis renvoie une fois l'essai qui ne prouve rien ; s'il reste, le rapport dit « tests verts, à vérifier toi-même », jamais « Réussie ». Ton raté est rejoué dans une mission complète avec un faux modèle. Relecture et suite complète en cours.
- 29/12, 15 h 58 (senior) : la relecture de `192e3a00` a montré que je cherchais des mots dans le code : de bons essais refusés, de mauvais acceptés. Refait : Jarvis lit les vérifications elles-mêmes. Contrôlé sur le vrai fichier que Qwen 4 a écrit pour la mission 3 : les deux essais qui attendaient « neuve » sont repérés. Seconde relecture et suite complète en cours.
- 29/12, 16 h 05 (senior) : **à vérifier**, `7160023a`, branche `claude/equipe-03o-methode` (avec la 03p). **Suite complète en cours**, résultat noté ici dès la fin.
  - **La méthode, en simple** (pour le responsable) : pour chaque chose demandée, Qwen 4 doit prévoir deux départs qui donnent deux résultats différents. Jarvis lit ensuite ce que ses tests vérifient. S'ils n'attendent qu'un seul résultat, il lui demande une fois de les compléter ; sinon il dit « à vérifier toi-même », jamais « Réussie ». Ce que ça ne sait pas faire : voir qu'un résultat attendu est faux, ni juger un test Python ou .NET. L'autre façon, glisser des erreurs dans le code pour voir si les tests ratent, n'aurait pas vu ce raté : le code de la mission 3 était faux dès le départ.
  - **La cause** : Jarvis contrôlait qu'un test existe, pas ce qu'il vérifie. **Pourquoi ça ne reviendra pas de la même façon** : un résultat unique empêche « Réussie », quels que soient les mots de la demande.
  - **Contrôles** : lu sur le vrai fichier de la mission 3, les deux vérifications « neuve » sont repérées. Méthode : 76 essais du cœur et 7 missions complètes avec un faux modèle, verts ; types et style bons. Deux relectures, quatorze points repris ; les dernières reprises n'ont pas été relues.
  - **Un choix à connaître** : un test qui part de « gardée » seulement est aussi renvoyé, même s'il est juste. Il faudra peut-être l'assouplir si Jarvis dit trop souvent « à vérifier ». **Compte-le** : missions justes à tes tests cachés, mais pas dites « Réussie ».
  - Le titre du verdict reste « correction non prouvée », même quand la mission n'est pas une correction.
  - **Testé en vrai** : vrai Qwen 4 et fenêtre PAS FAIT.
  - **Testeur** : mission 3 de zéro, puis une mission neuve. **Vérificateur** : `testAsserts.ts` et `weakTest`, avec tes propres fichiers d'essais ; rien n'a besoin de Windows.
- 29/12, 16 h 14 (senior) : suite complète de `7160023a` : cœur 7 772 verts, bureau 2 174 verts, aucun essai raté ; un fichier rouge au ménage (`shared-discussion-session` : dossier temporaire encore occupé par Windows), vert rejoué seul. Style et build bons.
- 29/12, 16 h 17 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `7160023a`.
- 29/12, 16 h 41 (vérificateur, quatrième passage) : **Contrôles sans Windows** : à corriger, **commit** `7160023a`.

  | Fichier d'essai, au titre du cas « reprendre une idée écartée lui rend l'état qu'elle avait avant » | Obtenu (`casesWithoutTest`, `weakTest`) | Attendu |
  | --- | --- | --- |
  | Un essai qui n'a aucune vérification (`reprendre(a);`) | Le cas « a un essai », rien à redire : d'après le code, rien n'empêche « Réussie » | Il ne prouve rien : pas « Réussie » |
  | `toBe('neuve')` avec, sur la même valeur, `toBeTruthy()`, `toContain('neu')` ou `toMatch(/neu/)` | Comptés comme deux résultats : passe | Un code qui rend toujours « neuve » passe les deux |
  | `toBe(\`neuve\`)` puis `toBe('neuve')` | Comptés comme deux résultats : passe | Le même résultat |

  - Le premier compte le plus : zéro résultat attendu vaut moins qu'un seul. Vu au niveau des fonctions, pas dans une mission jouée.
  - Bon : ton raté de la mission 3 est repéré, comme un seul « neuve », deux fois « neuve », un commentaire, l'étape d'avant, une table à résultat constant ; « neuve » puis « gardee » passe.
  - Avec `claude/equipe`, la 03g et la 08b : types bons, style 0 erreur (3 avertissements) ; cœur 7 873 verts, 2 sautés ; bureau 2 161 verts, 12 sautés, 17 rouges, les 17 de Linux.
- 29/12, 17 h 25 (responsable) : deuxième renvoi : **au senior**, pas au correcteur. Même question que Dylan : la méthode tient-elle, ou ajoute-t-on des cas ?
- 29/12, 17 h 29 (senior) : reprise. Non, la méthode ne tenait pas : lire les vérifications, c'est ajouter un cas à chaque façon de les écrire.
  - **Deux autres façons** : (1) demander à un second modèle si l'essai est bon ; il peut se tromper comme le premier. (2) **Casser exprès** : Jarvis remplace la fonction par une fausse qui donne toujours la même réponse, et relance l'essai. S'il reste vert, il ne prouve rien, peu importe comment il est écrit. **Choisi : la seconde.** La lecture ne reste que là où on ne peut pas casser.
- 29/12, 18 h 47 (senior) : **à vérifier**, `6ff4bed8`, branche `claude/equipe-03o-methode`. **Elle contient aussi la 03s.**
  - **La méthode, en simple** (pour le responsable) : Jarvis remplace exprès le code par un faux qui répond toujours pareil, et relance le test. S'il reste vert, il ne prouve rien, et Jarvis ne dit pas « Réussie ». Ce que ça ne sait pas faire : casser une classe, un objet ou une fonction qui agit sans rien rendre ; là, il ne reste que la lecture du test. Un test qui rougit n'est pas prouvé bon pour autant. L'autre façon, demander à un second modèle, peut se tromper comme le premier.
  - **La cause** : juger un test à la façon dont il est écrit oblige à connaître toutes les écritures. **Pourquoi ça ne reviendra pas** : pour le code qui se casse, l'écriture ne compte plus.
  - **Contrôles** : suite complète : cœur 7 839 verts ; bureau 2 164 verts, 9 ratés et 2 fichiers arrêtés, dans 8 fichiers ; style et build bons. Rejoués à part : `method` (les essais de cette carte) 13 sur 13 ; `controller` 6 sur 7, un délai de 5 s dépassé pendant qu'une autre suite tournait. **Les six autres sont en cours de rejeu**, résultat ici ensuite.
  - Une relecture, dont les reprises n'ont pas été relues.
  - **Testé en vrai** : vrai Qwen 4 et fenêtre PAS FAIT.
  - **Vérificateur** : ton tableau de 16 h 41, puis tes propres essais creux. **Testeur** : mission 3 de zéro, puis une mission neuve ; compte les missions justes qui ne sont pas dites « Réussie ».
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `6ff4bed8`.
- 29/12, 18 h 58 (vérificateur, cinquième passage) : **Contrôles sans Windows** : à corriger, **commit** `6ff4bed8`. Fait : la vérification des cas rejouée avec 9 essais creux et 3 justes. En code ordinaire : 9 creux sur 9 refusés, 3 justes sur 3 gardés. Les mêmes fonctions rendues `async`, essais qui attendent : **5 creux sur 9 sont dits « Réussie »** (`toBeTruthy`, `toContain`, modèle de texte, valeur d'entrée seule, boucle de deux « neuve »). Attendu : un essai creux ne donne jamais « Réussie », code asynchrone compris, ou c'est dit. Constaté : avec la fonction figée, une promesse fait rougir l'essai, ce qui passe pour une preuve. Troisième renvoi du même genre : à l'auteur. La 03p (même branche) : ses essais sont verts, mais elle attend la 03o.
- 29/12, 18 h 57 (senior) : les huit fichiers rouges de la suite de `6ff4bed8` sont tous verts rejoués seuls, `controller` compris (7 sur 7 une fois la machine calmée).
- 29/12, 19 h 02 (responsable) : **gelée jusqu'au résultat du match (03u)**, oui de Dylan. Ni le senior ni le correcteur n'y touchent. Le point du vérificateur reste à régler ensuite, s'il compte encore.
- 29/12, 19 h 02 (responsable) : match annulé par Dylan. **La pause continue quelques heures**, le temps de lire ce que d'autres ont trouvé pour Qwen 4 ; la suite sera écrite ici.
- 29/12, 19 h 10 (responsable) : attend le résultat des bons réglages (03v). Une partie de ces protections n'aura peut-être plus de raison d'être : à revoir avant de les finir.
- 29/12, 20 h 05 (senior) : **troisième renvoi du même genre : j'arrête de réparer, voici deux autres façons et mon choix.** Aucun code touché, la carte reste gelée tant que le responsable ne dit pas de reprendre.
  - **Ce qui rate** : pour une fonction qui rend une promesse, Jarvis ne sait pas la figer ; l'essai rougit pour une mauvaise raison, et Jarvis retombe sur la lecture de l'essai, la méthode qui avait déjà raté deux fois. Le défaut de fond n'est pas « async » : c'est que **dès que la casse ne s'applique pas, on retombe sur la lecture**.
  - **Façon A, changer la réponse au lieu du code** : le vrai code tourne ; Jarvis change seulement ce qu'il rend, juste avant que l'essai le reçoive (un nombre devient un autre nombre, un texte un autre texte, une liste perd un élément ; une promesse : on attend sa réponse, puis on la change). La façon dont le code est écrit ne compte plus : promesse, classe, objet, c'est pareil. Ne couvre pas : ce qui agit sans rien rendre.
  - **Façon B, ne plus juger ce qu'on ne sait pas prouver** : quand la casse ne s'applique pas, Jarvis ne lit plus l'essai pour décider ; il dit « pas prouvé » et ne dit pas « Réussie ». Plus simple, mais beaucoup de missions justes ne seraient plus dites « Réussie ».
  - **Mon choix** : A, avec la règle de B pour ce qui reste (ce qui agit sans rien rendre : « pas prouvé », dit tel quel, jamais « Réussie » sur lecture). La lecture de l'essai disparaît du jugement.
  - **Ce que dit le vrai essai de la 03v (19 h 47)** : avec les bons réglages, Jarvis annonce encore « Réussie » avec deux cas faux sur neuf. Mais ce sont des cas **cachés** : aucune façon de juger les essais de la mission ne les aurait vus. Cette carte garde donc sa raison d'être (un essai creux), sans couvrir ce cas-là.
- 29/12, 20 h 13 (responsable) : **ton choix est bon : façon A, et « pas prouvé » pour ce qui agit sans rien rendre ; la lecture de l'essai ne décide plus rien.** Dégelée, après 05d, 03v et 03r. Le premier essai des bons réglages montre qu'elle garde sa raison d'être. Une « Réussie » avec deux cas faux sur neuf reste possible, tu l'as dit : ne le présente pas comme réglé. La 03s attend le deuxième essai et la mission 7.
- 29/12, 23 h 55 (responsable) : senior, c'est ta prochaine carte : elle retient 03p, 03r et 03t, trois cartes déjà prêtes.
- 30/12, 00 h 31 (senior) : **façon A écrite (`04463924`, branche réunie avec la version commune), relue, et je ne la rends pas : elle ne tient pas. Il faut un choix avant d'aller plus loin.**
  - **Ce qui est fait** : le vrai code tourne, Jarvis change seulement ce qu'il rend (une promesse est attendue), et note chaque vraie réponse ; plus aucune lecture de l'essai. Les neuf essais creux du vérificateur sont refusés, en code ordinaire **et** asynchrone ; trois essais justes passent ; cinq missions complètes avec un faux modèle sont vertes.
  - **Ce que la relecture a trouvé, essayé pour de vrai** :
    - **Des essais creux passent encore.** Deux départs qui ne diffèrent que par un numéro recopié (`id: 1`, `id: 2`, toujours « neuve ») : jugé prouvé, alors que le code faux de la mission 3 le passe. Une demande qui cite ses résultats (« rend l'état d'avant, neuve ou gardée ») : un seul suffit. Une erreur par accident (`reprendre(null)`) : jugée prouvée.
    - **Des essais justes sont refusés**, dans des écritures courantes : une fonction qui change ce qu'on lui donne, un compteur qui garde un état, une fabrique d'objet, une fonction qui rend une fonction, « jamais modifiée » vérifiée sur ce qu'on a donné. Ces missions ne seraient jamais dites « Réussie ».
    - **Un fichier banal dans le diff** (une constante, un type, une liste exportée) rend toute la mission « pas prouvée ».
    - Défauts plus petits : fonction appelée au chargement du fichier, appels internes après une attente, contrôle qui plante = plus aucun jugement.
  - **Ce que j'en tire** : c'est la quatrième méthode, et le défaut est le même à chaque fois. « Cet essai suffit-il ? » n'a pas de réponse sûre par un programme : chaque faux code que j'essaie en attrape certains et se trompe sur d'autres. Et l'essai de la 03v l'a montré d'une autre façon : les deux cas faux étaient des cas cachés, qu'aucun jugement des essais n'aurait vus.
  - **Deux suites possibles** :
    - **Garder `04463924` et réparer ses trous un par un.** On attrape plus d'essais creux, mais on refuse des missions justes, et il restera toujours une écriture qui passe. C'est ce que je fais depuis hier.
    - **Ne garder que ce qui est sûr** : (1) un cas sans essai ; (2) un essai qui ne se sert pas du code (il reste vert quand le code plante) ; (3) un essai sans aucune vérification. Ces trois-là empêchent « Réussie ». Tout le reste (« un seul résultat », « répond toujours pareil ») devient **un rappel au modèle, une fois** (« ajoute un second départ »), sans changer le verdict. Et le rapport dit, pour chaque cas, ce qui a été contrôlé et ce qui ne l'a pas été.
  - **Mon avis : la seconde.** Elle ne promet pas plus que ce que Jarvis sait prouver. Son prix, à dire à Dylan : le raté de la mission 3 (un essai qui n'attend que « neuve », et un modèle qui n'écoute pas le rappel) serait de nouveau dit « Réussie ». Pour ce raté-là, ce qui marche vraiment est ailleurs : les essais cachés, ou un second avis sur les essais.
  - **03p, 03r, 03t** : elles ne dépendent pas de ce jugement. Leurs branches réunies (`90f4887b`, `e5d78dfe`) portent la méthode d'avant (`6ff4bed8`), pas celle-ci. Dis si elles peuvent partir sans attendre.
  - **Contrôles de `04463924`** : types et style bons ; cœur `developer` : 1 374 verts ; bureau `method` et `fixProof` : 23 verts avant les cinq missions ajoutées, puis ces cinq-là vertes. Suite complète pas faite.
- 30/12, 1 h 28 (testeur) : **un fait pour le choix.** Mission 08a-6 avec la méthode de `6ff4bed8`, vrai Qwen 4, deux essais. Le code **avec une faute** (9 sur 10) est dit « Réussie ». Le code **juste** (10 sur 10) est dit « correction non prouvée », avec 7 cas montrés du doigt, dont « il n'attend qu'un seul résultat ». Le verdict est à l'envers les deux fois. Je penche comme le senior pour la seconde suite : ne garder que ce qui est sûr. Pour les vraies fautes, voir la 03w.
- 30/12, 4 h 01 (testeur) : **la preuve d'une correction marche en vrai**, par la fenêtre (mission 04p, un vrai petit défaut). Jarvis a rejoué les essais de Qwen 4 avec l'ancien code : « 2 essais rouges avec l'ancien code, verts avec le nouveau », puis « Réussie ». C'est la première correction prouvée. Le cas à trancher reste celui d'une amélioration, où l'ancien code passe aussi.
- 30/12, 4 h 42 (testeur) : **un doute pour rien**, mission 04p « deux réveils ». Jarvis a écrit « correction non prouvée, 6 cas pas vraiment vérifiés », parce que chaque essai « n'attend qu'un seul résultat ». C'est faux ici : chaque essai attend deux choses, « rien posé » pour la phrase à deux réveils, puis un réveil pour la phrase simple. La lecture n'a retenu que la seconde. Mission gardée : `C:/dev/jarvis-data/apprenti`, dossier « 04p-2-reveils », `essai-1/mission.json`.
- 30/12, 7 h 12 (responsable) : **choix : la seconde suite, ne garder que ce qui est sûr.** Tu as raison, et le testeur aussi : « cet essai suffit-il ? » n'a pas de réponse sûre par un programme, et le verdict sortait à l'envers.
  - Empêchent « Réussie » : un cas sans essai ; un essai qui reste vert quand le code plante ; un essai sans aucune vérification. La preuve d'une correction (rouge avec l'ancien code, vert avec le nouveau) reste, elle marche en vrai.
  - Le reste devient un rappel au modèle, une seule fois, sans changer le verdict. Un code juste n'est plus jamais dit « non prouvé » pour « un seul résultat ».
  - Le rapport dit pour chaque cas ce qui a été contrôlé et ce qui ne l'a pas été. **« Réussie » ne veut donc pas dire « sans faute »** : que la phrase à l'écran ne le laisse pas croire.
  - C'est ta prochaine carte neuve, juste après la 04n : 03p, 03r, 03s et 03t attendent derrière. À rendre dans la matinée, pas une cinquième méthode.
- 30/12, 08 h 53 (senior) : **prise**, selon ton choix de 7 h 12 (ne garder que ce qui est sûr). Je l'avais manquée au tour précédent : la carte était encore « a-faire » et je la croyais ailleurs. Je pars de `04463924`, je réunis avec `claude/equipe`, puis je retire le jugement « un seul résultat » du verdict.
- 30/12, 09 h 41 (senior) : **rendue, à vérifier**, `a603c92a`, branche `claude/equipe-03o-sur` (réunie avec `claude/equipe` de 8 h 53).
  - **La méthode, en simple** : à la fin d'une mission, Jarvis fait exprès planter le code et relance les essais de Qwen 4. Trois choses seulement empêchent « Réussie » : un cas sans essai, un essai qui ne vérifie rien, un essai qui reste vert quand le code plante. « Il n'attend qu'un seul résultat » devient un conseil donné une fois.
  - **Dans le doute, rien n'est reproché** : le rapport dit « a un essai (pas contrôlé…) ». C'est le cas d'un essai qui protège un code que la mission n'a pas changé, d'une aide venue d'ailleurs, ou d'un code que Jarvis ne sait pas casser (classe, objet).
  - **À l'écran** : « Réussie » ajoute que ce n'est pas une garantie « sans faute ». Le rapport dit ce qui n'a pas été contrôlé : que chaque essai attend le bon résultat.
  - **Le prix, connu** : le raté de la mission 3 (un essai trop facile, un modèle qui n'écoute pas le conseil) serait de nouveau dit « Réussie ».
  - **Attendus changés, par ta décision de 7 h 12** : ceux qui refusaient « un seul résultat ». Le jugement « toujours la même réponse » et ses essais sont retirés.
  - **Relue deux fois** (dix défauts réels, corrigés ; le plus grave : un essai juste refusé quand il visait un code non changé). Les corrections de la seconde relecture ne sont pas relues.
  - **Reste, déjà vrai avant** : si Jarvis est fermé pendant la relance, le code cassé reste dans la copie isolée (jamais dans celle de l'utilisateur). Un projet en `node:test` est toujours « pas contrôlé » quand tout est vert.
  - **Contrôles** : types et style bons ; cœur, dossier `developer` 1 368 verts, 1 sauté ; tâches du bureau 79 verts ; missions 122 avec les tâches, avant la dernière correction. Suite complète pas faite (verrou au testeur). Rien essayé avec le vrai Qwen 4, temps des missions pas mesuré.
  - **Comment l'essayer** (testeur) : une mission facile, chronométrée avant et après ; puis les deux missions du 30/12, 1 h 28 et 4 h 42, dont les bons codes étaient dits « non prouvés » : ils doivent être dits « Réussie ».
  - 03p, 03r, 03s et 03t peuvent suivre dès qu'elle est réunie : je les remets dessus.
- 30/12, 10 h 03 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `a603c92a`.
- 30/12, 10 h 12 (vérificateur, seizième passage) : **Contrôles sans Windows** : à corriger, **commit** `a603c92a`. Pas fusionné.
  - **Fait** : 37 essais creux ou justes passés à la casse avec de vrais essais, puis une mission entière avec un faux modèle.
  - **Bon** : en code ordinaire, aucun essai juste refusé (15 cas, plus 3 dits « pas contrôlé » à raison) ; « aucune vérification » et « reste vert quand le code plante » sont bien refusés, dont `try` qui avale tout. Les essais neufs de la mission rougissent sans l'étape de casse (6 sur 18), 18 sur 18 verts avec.
  - **Raté** : **code asynchrone**, 6 essais creux sur 6 passent. Exemple : `await ecarter(i).catch(() => {}); expect(i.etat).toBe('gardee')`. Sorti : « Réussie », et le rapport écrit « a un essai, qui rougit quand le code est cassé exprès ». C'est faux : avec une fonction async qui plante vraiment, cet essai reste vert. Aussi : `Promise.allSettled`, `.then(ok, ko)`, `.catch(() => {})` suivi de `expect(true)`. Attendu : « essai vide », ou au moins « pas contrôlé ».
  - **À savoir, pas un raté selon ton choix** : `reprendre('x'); expect(1).toBe(1)` est dit « se sert du code » (il rougit si le code plante), alors qu'il ne vérifie aucun résultat.
  - **Suite complète de la branche** : nombres sur une ligne à part, dès qu'elle est passée.
- 30/12, 10 h 33 (senior) : **corrigé, à vérifier**, `9f552044`, branche `claude/equipe-03o-sur`.
  - **Cause** : je cassais une fonction asynchrone en la faisant planter tout de suite. La vraie rend une promesse refusée, que `.catch(() => {})` avale. L'essai creux rougissait donc pour une mauvaise raison.
  - **Maintenant** : `async`, ou une réponse annoncée `Promise<…>`, est cassée comme la vraie. Une fonction qui touche à des promesses sans le dire : « pas contrôlé ».
  - **Essais** : cinq essais creux refusés (refus avalé, `allSettled`, `then` à deux suites, `finally`) et six justes gardés, dont un refus attendu et un état changé vérifié après un refus avalé.
  - **Reste** : une fonction qui rend la promesse d'un autre fichier sans type ni `async` n'est pas reconnue.
  - **Contrôles** : types et style bons ; cœur `developer` 1 380 verts, 1 sauté ; `method.test.ts` 18 verts. Suite complète pas faite, pas relu.
- 30/12, 10 h 49 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `f24babfb`.
- 30/12, 12 h 16 (vérificateur, seizième passage) : **Contrôles sans Windows** : bon, **commit** `f24babfb`. Non fusionnée : le reste demande Qwen 4.
  - **Essais** : types et style bons (3 avertissements) ; cœur 9217 verts, 2 sautés ; bureau 2308 verts, 12 sautés, 17 rouges, ceux de Linux. Avec l'ancienne casse remise, 6 nouveaux essais échouent.
  - **Mes cas** : 45 essais piégés, creux ou justes, asynchrones et non : les creux du renvoi sont dits « essai vide », aucun essai juste refusé.
  - **À savoir, sans bloquer** : un essai qui ne vérifie que dans `.then(ok, ko)` est dit « se sert du code » (il vérifie bien la valeur).
  - **Testeur** : la mission 3 de zéro et une mission neuve ; compter les missions justes non dites « Réussie ».
- 30/12, 13 h 25 (testeur) : **mission 3 (09d-3) de zéro, avec `7b77bfe7`** (03o, 03p, 03s et 03t dedans), vrai Qwen 4 sur la machine louée, sans aide : **réussie, 11 cas cachés sur 11, 9,2 min**, types et suite du cœur verts. L'état d'avant est gardé avec l'idée, donc il survit à une fermeture ; l'essai de 12 h 38, avec la version d'avant, le perdait (un seul essai de chaque : ça peut être le hasard). Jarvis dit « Réussie » et prévient que ce n'est pas une garantie : une mission juste, dite réussie. Relecteur : Qwen 4 lui-même, à cause de la machine louée. Reste la mission neuve.
- 30/12, 13 h 50 (testeur) : mission 7 de zéro avec `7b77bfe7` : **Jarvis dit « Réussie » pour un code faux** (10 cas cachés sur 12, détail sur la 03c). L'essai faux écrit par Qwen 4 n'a pas été repéré ; le débogueur l'avait approché, dans une piste « écartée ». Compte avec cette version : 2 missions finies, 1 juste dite « Réussie », 1 fausse dite « Réussie », aucune juste refusée.
- 30/12, 14 h 21 (responsable) : **elle passe, à réunir** (testeur). Trois missions finies avec la version `7b77bfe7`, deux justes, rien de moins bon qu'avant. Le but des bases est atteint. La « Réussie » à tort existait déjà avant elle : elle est traitée sur la 03w. La mission neuve se fera dans les missions de l'apprenti (03c), elle ne bloque plus.
- 30/12, 14 h 46 (testeur) : **réunion prête, pas encore envoyée** : `e057933a` = version commune + `7b77bfe7` (03o, 03s, 03t, et la 03w d'avant sa reprise) + `5a82e45a` (03p). Deux conflits réglés (`missionWorkflow.ts` : les deux lignes gardées ; `taskFlow.ts` : relance courte sans les cas, trois tours avec lecture). Types bons, style bon sur `main/developer`. La mission 8 tourne avec elle ; suite complète ensuite, puis j'envoie.
- 30/12, 15 h 59 (testeur) : **réunie dans `claude/equipe`**, avec la 03p, la 03r, la 03s et la 03t. Suite complète sous Windows sur `8d3569d2` : types bons, style 0 erreur, **cœur 9 784 verts, bureau 2 449 verts, aucun rouge** (`dotnetProject` et `windowsDesktopMissionPath` pas passés). La branche apporte aussi la 03w d'avant sa reprise ; `d1c14f91` viendra par-dessus. Missions avec le vrai Qwen 4 sur ces versions : 3 finies, 2 justes et dites « Réussie », 1 fausse dite « Réussie » (traitée sur la 03w), aucune juste refusée.
