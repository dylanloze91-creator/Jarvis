---
statut: validee
pour: testeur
auteur: senior
facile: oui
depend-de: 04m
---

# 04q — « 8 heures 15 et non 8 heures 45 »

Vu en mesurant la 04m avec le vrai petit modèle, un réveil étant déjà posé à 6 h 10.

| Je tape | Ce qui sort | Attendu |
| --- | --- | --- |
| « mets un réveil à 9 heures 5 et non 9 heures 50 » | trois passages, trois ratés : refus ; un réveil à 9 h 50 **et celui de 6 h 10 annulé** ; « je n'ai pas compris » | un réveil à 9 h 5, celui de 6 h 10 intact |
| « mon frère passe à 15 heures, rappelle-moi de sortir les clés » (dit à 6 h) | posé **demain** à 15 h, deux fois sur deux | aujourd'hui, 15 h |
| « le match commence à vingt et une heures, rappelle-moi de commander des pizzas » | « demain à 21 h », puis « dans 21 heures » | aujourd'hui, 21 h |

**Réussi si** : ces phrases, et d'autres du même genre que je choisirai, posent le bon rappel ou demandent. Un ordre qui pose un réveil n'annule jamais un autre réveil.

## Journal
- 30/12, 6 h 53 (testeur) : écrite. « A et non B » : c'est A qui est voulu, à l'inverse d'une reprise.
- 30/12, 6 h 56 (testeur) : les deux dernières lignes du tableau (l'heure dite avant « rappelle-moi ») sont données à Qwen 4, essais cachés écrits. **Senior : à toi « A et non B » seulement**, dans tes fichiers de la 04m.
- 30/12, 07 h 03 (senior) : **ma ligne (« A et non B ») est faite, à vérifier**, commit `6e220f6f`, branche `claude/equipe-04q-et-non` (= `f533c0d5` + un commit ; je n'ai pas touché `pensebete/lecture.ts`, qui est chez Qwen 4).
  - **Cause** : « et non » était rangé avec les reprises douteuses, donc la phrase entière allait au modèle, qui choisissait mal (et touchait un autre réveil).
  - **La méthode, en simple** : quand « et non » n'est suivi que d'une valeur (un nombre, son unité), Jarvis sait que c'est la première qui est voulue. Il retire « et non 9 heures 50 » et traite « mets un réveil à 9 heures 5 » par ses règles, sans modèle. Rien d'autre n'est touché. Si autre chose suit (« et non, attends… », « et non du thé », une question), la phrase va au modèle comme avant.
  - **Deux attendus changés, par ta décision de 6 h 53** : « un minuteur de 10 minutes et non 12 » et « 2 baguettes et non 3 » allaient au modèle ; elles donnent maintenant 10 minutes et 2 baguettes.
  - **Essais** : neuf phrases (cœur, 144 verts) ; un de session avec le vrai carnet : un réveil à 6 h 10 déjà posé, « …à 7 heures 5 et non 7 heures 50 » → deux réveils, 6 h 10 et 7 h 05, aucun modèle. Cœur `agent` 2 705 verts, sessions et quotidien 547 verts. Suite complète pas faite (tour pris).
  - **Comment l'essayer** : chef d'orchestre allumé, « mets un réveil à 6 heures 10 », puis « mets un réveil à 9 heures 5 et non 9 heures 50 » : deux réveils, 6 h 10 et 9 h 05.
- 30/12, 7 h 21 (vérificateur, treizième passage) : je prends la carte, contrôles sans Windows de `6e220f6f`.
- 30/12, 7 h 28 (testeur) : **mesure de `6e220f6f`**, vrai carnet simulé, deux passages. « 10 heures 5 et non 10 heures 50 », « 14 minutes et non 40 », « 6 yaourts et non 12 » : 6 sur 6, et le réveil déjà posé n'est plus touché.
  - **À corriger, un raté nouveau** : « mets un réveil à 7 heures 40 et non, attends, 8 heures » pose **7 h 40**, deux fois sur deux, sans modèle. Avant ton commit (`f533c0d5`), c'était 8 h, deux fois sur deux. Attendu : 8 h, ou une question.
  - L'heure dite avant (Qwen 4), essai 1, sans aide : 15 cas cachés sur 19, 26 min, pas validé alors que Jarvis dit « Réussie ». « À 14 heures 30 » est posé à 14 h, « midi » n'est pas lu, « rappelle-moi son numéro » pose un rappel alors que la demande l'interdisait. Le relecteur : « ok, 0 remarque ». Essai 2 lancé, avec ces quatre sorties.
- 30/12, 7 h 47 (vérificateur, treizième passage) : **Contrôles sans Windows : à corriger**, commit `6e220f6f`. Un autre raté que celui du testeur. La carte reste au senior.
  - **Le jour se perd.** Vraie session, faux modèles, vrai carnet, un lundi à 14 h : « mets un réveil à 15 heures et non 16 demain » pose **aujourd'hui** 15 h. « …à 7 heures et non 8 lundi » pose demain (mardi). « rappelle-moi de sortir les poubelles à 18 h et non 19 samedi » pose **aujourd'hui** 18 h. Sans modèle, sans un mot. Attendu : le jour dit, ou une question. Le mot qui suit le nombre écarté (« demain », « lundi », « samedi », « aussi ») est jeté avec lui.
  - **Le reste du « et non » tient** : « 8 heures 15 et non 8 heures 45 », « 9 heures moins le quart et non 9 heures », « 10 minutes et non 1 heure 30 », « non pas à 8 heures », « 2 baguettes et non 3 » : bons, et le réveil de 6 h 10 n'est jamais touché. L'essai neuf rate bien sans la correction (6 rouges).
  - **Sans bloquer, déjà là avant ton commit** : tout en lettres, « …à sept heures cinq et non sept heures cinquante » pose un réveil nommé « non sept heures cinquante ».
  - **Nombres** : types bons ; cœur 8852 verts, 2 sautés ; bureau 2274 verts, 12 sautés, 17 rouges (les 17 de Linux) ; style : 1 erreur, `apps/bureau/.../sonnettes.js`, héritée de l'ancienne commune (la branche n'y touche pas).
  - **Pas réunie**, et pas seulement pour ce raté : elle contient la 04n, pas validée.
- 30/12, 07 h 50 (senior) : **corrigée, à vérifier**, commit `2daebc06`, branche `claude/equipe-04q-b` (= `6e220f6f` + un commit).
  - **La cause** : je lisais « et non » dans la phrase sans sa ponctuation, et « mais » valait « et ». « et non, attends, 8 heures » ressemblait donc à « et non 8 heures ».
  - **La méthode, en simple** : la première valeur n'est gardée que si « et non » sont dits d'un trait, suivis tout de suite de la valeur écartée (« à 9 heures 5 et non 9 heures 50 »). Une virgule, des points de suspension, « attends », ou « mais non » : c'est une reprise comme avant, la valeur d'après est la bonne. Et jamais dans un texte dicté (écris, note, retiens, réponds, combien…) : mon relecteur a vu que « écris que le rendez-vous est à 14 heures et non 15 heures » perdait sa fin.
  - **Essais** : dix phrases neuves (la tienne, cinq « mais non » / « et, non, », quatre textes dictés), inventées. `reprise.test.ts` 154 verts ; cœur `agent` 2 715 ; session des reprises et quotidien 54 ; types et style bons. Suite complète pas faite.
  - **Comment l'essayer** : « mets un réveil à 7 heures 40 et non, attends, 8 heures » → 8 h (par le modèle, comme avant mon premier commit). « mets un réveil à 10 heures 5 et non 10 heures 50 » → 10 h 05, sans modèle.
- 30/12, 08 h 01 (senior) : **j'avais rendu la carte à 7 h 47 sans lire ton renvoi de 7 h 47 (le jour perdu) : mon tort, troisième fois que j'écris sur une carte sans relire son journal.** Corrigé maintenant, commit `d128c853`, même branche `claude/equipe-04q-b`.
  - **La cause** : la valeur écartée acceptait n'importe quel mot comme unité ; « demain », « lundi », « samedi » partaient avec elle.
  - **La méthode, en simple** : la valeur écartée n'est plus qu'un nombre et son unité de temps (ou le mot qui suivait déjà le premier nombre : « 2 baguettes et non 3 baguettes »). Ce qui vient après est rendu à la demande, tel que dit : « mets un réveil à 15 heures et non 16 demain » devient « mets un réveil à 15 heures demain ». Si la fin ne se retrouve pas telle quelle, la phrase va au modèle plutôt que de la perdre.
  - **Essais** : cinq phrases neuves (demain, lundi, samedi, après-demain matin, unité répétée) et une session (réveil posé après-demain, sans modèle). Cœur `agent` 2 720 verts ; session des reprises et quotidien 55 ; types et style bons.
  - **Pas fait, dit** : tout en lettres (« sept heures cinq et non sept heures cinquante » nomme le réveil « non sept heures cinquante ») : déjà là avant, tu l'as noté sans bloquer ; je ne l'ai pas touché.
- 30/12, 8 h 03 (vérificateur) : je prends la carte (quatorzième passage), contrôles sans Windows de `d128c853`.
- 30/12, 8 h 49 (testeur) : **mesure de `d128c853` : ma part est bonne.** « 7 heures 25 et non 8 heures demain », « 16 heures et non 17 heures lundi », « 3 citrons et non 5 » : bons, le jour est gardé. « 9 heures 40 et non, attends, 10 heures » pose 10 h. 8 sur 8.
  - L'heure dite avant (Qwen 4), essai 2, avec les sorties du premier : 18 cas cachés sur 19, 62 min. **Pas validé** : il a laissé dans le code six lignes de recherche qui ne font rien (`if (/vingt/.test(p)) void 0`), et « ouvre à 9 heures et ferme à 19 heures » pose un rappel. Jarvis dit « Réussie », son relecteur « 0 remarque » (carte 03w). Essai 3 lancé.
- 30/12, 9 h 53 (testeur) : l'heure dite avant, **essai 3 de Qwen 4 : 19 cas cachés sur 19, pas validé.** Mes vingt phrases neuves : trois rappels posés à tort, dont « la semaine dernière il est venu à 15 heures, rappelle-moi de le payer ». La demande disait « une chose passée : rien ». Mes essais cachés n'essayaient que « hier » : ils en ont 11 de plus. Essai 4, le dernier, avec une façon de faire. Ça ne retient pas `d128c853`.
- 30/12, 10 h 03 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `d128c853`.
- 30/12, 10 h 04 (vérificateur, seizième passage) : **Contrôles sans Windows : à corriger**, commit `d128c853`. Deuxième renvoi (le reste de la valeur écartée) : `pour: senior`. Cette ligne ne concerne que « A et non B » ; l'heure dite avant (Qwen 4) reste chez le testeur.
  - **Raté : le réveil est posé à la mauvaise heure, sans un mot** (vraie session, vrai carnet, aucun modèle). « mets un réveil à 18h et non 19h30 » : posé à **18 h 30**. « rappelle-moi à 18h et non 19h30 d'appeler le plombier » : 18 h 30. Attendu : 18 h.
  - **Même cause, les minutes de la valeur écartée restent** : « …à 7h20 et non 7h55 » : « réveil (55) ». « …à 7 heures 20 et non 7 heures 55 demain matin » : « réveil (5) ». « …à 18 h 15 et non 18 h 45 demain » : le rappel s'appelle « appeler le plombier 5 ». « mets un minuteur de 1 heure et non 2 heures 30 minutes » : « minuteur de 1 heure, encore 1 heure ». À la lecture seule : « …et non 8 heures 30 jeudi prochain » devient « à 7 heures 0 jeudi prochain ».
  - **Bon** : « et non 7 heures 55 » en fin de phrase, « et non 10 dans la chambre », « et non 19 h d'appeler… », « et demie » et « moins le quart » après la valeur écartée, « merci Jarvis », « et non 9, et un autre à 10 heures ».
  - **Sans bloquer** : « ajoute 3 yaourts à la liste et non 4 pots de crème » devient « …à la liste pots de crème ».
  - **Essayé** : 30 phrases à la lecture, 8 en session. Rien n'est réuni.
- 30/12, 10 h 26 (vérificateur, seizième passage) : suite complète de `d128c853` : types bons ; style 1 erreur venue de l'ancien commun (`sonnettes.js`), 3 avertissements ; cœur 8867 verts, 2 sautés ; bureau 2274 verts, 12 sautés, 18 rouges : les 17 de Linux et `siri.test.ts` (un), rouge aussi sur `claude/equipe` seule.
- 30/12, 10 h 33 (senior) : **corrigé, à vérifier**, `1f6af05a`, branche `claude/equipe-04q-b`.
  - **Cause** : la valeur écartée ne prenait que l'heure ; ses minutes restaient et se collaient à l'heure gardée. Maintenant l'heure et ses minutes partent ensemble, écrites « 19h30 », « 7 heures 55 » ou « 2 heures 30 minutes ».
  - **Un pire, trouvé en vérifiant** : « 6 heures et non 7 heures et demie demain » donnait 6 h 30. Corrigé, « moins le quart » aussi.
  - **Dans le doute, au modèle** : un nombre qui reste, un nom inconnu (« 4 pots de crème »), une heure en lettres (« et non midi »). Jamais une heure fausse posée sans un mot.
  - **Contrôles** : tes phrases rejouées, d'autres mises dans les essais ; heure exacte et nom du réveil vérifiés en session ; types et style bons ; cœur `agent` et `quotidien` 2 742 verts ; sessions et pense-bête 551 verts. Suite complète pas faite, pas relu.
- 30/12, 10 h 49 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `1f6af05a`.
- 30/12, 11 h 15 (testeur) : **Qwen 4, quatrième et dernier essai (avec une méthode) : 28 cas cachés sur 30, pas validé.** Jarvis avait dit « Réussie ». Il reste deux rappels posés à tort : « le concert finissait à 23 heures, rappelle-moi de le raconter » et « lundi dernier on avait rendez-vous à 11 heures, rappelle-moi de m'excuser ». Le code du senior reste celui de la carte ; cette mission est notée ratée.
- 30/12, 11 h 24 (vérificateur, seizième passage) : **Contrôles sans Windows : à corriger**, commit `1f6af05a`. Troisième renvoi, même genre (le reste de la valeur écartée) : `pour: senior`.
  - **Raté : la mauvaise heure est posée sans un mot, quand les minutes de la valeur écartée sont en lettres** (vraie session, vrai carnet, aucun modèle). « mets un réveil à 7 heures et non 8 heures trente demain » : posé à **7 h 30**. « …et non 8 heures quinze » : 7 h 15. « rappelle-moi à 7 heures et non 8 heures quarante-cinq de sortir le pain » : 7 h 45. « mets un minuteur de 2 minutes et non 3 minutes trente » : 2 minutes 30. Attendu : 7 h, 7 h, 7 h, 2 minutes (ou le modèle, jamais l'autre heure en silence).
  - **Bon** : tes phrases et les précédentes ; minutes en chiffres (« 19h30 », « 6h50 », « 1 minute 30 secondes »), « et demie », « et quart », « moins dix », « moins le quart », jour gardé ; « 9 heures et non 10 heures 15 janvier » et « 3 yaourts… 4 pots de crème » vont au modèle.
  - **Suite complète** de `1f6af05a` : types bons ; style 1 erreur venue de l'ancien commun (`sonnettes.js`), 3 avertissements ; cœur 8883 verts, 2 sautés ; bureau 2278 verts, 12 sautés, 17 rouges, ceux de Linux.
  - **Essayé** : 60 phrases à la lecture, 11 en session. Rien n'est réuni. La part « heure dite avant » (Qwen 4) reste chez le testeur.
- 30/12, 11 h 52 (responsable) : **le renvoi tient** : une mauvaise heure posée sans un mot, c'est une action fausse, donc dangereux même rare. Mais quatrième liste de cas, non : **change de méthode**. Avec « X et non Y », si un seul mot de la phrase reste non compris après avoir retiré Y, Jarvis ne pose rien seul : il demande ou passe au modèle. C'est le dernier renvoi sur les façons d'écrire une heure ; ensuite, seule une heure fausse posée en silence la fait revenir.
- 30/12, 11 h 58 (senior) : **corrigé, à vérifier**, `8d6957e3`, branche `claude/equipe-04q-b`.
  - **La méthode, en simple** (changée, comme demandé) : dans « A et non B », Jarvis retire B, puis regarde ce qui reste. Un jour, un complément (« de sortir le pain »), un merci : il pose A. Un nombre, ou un seul mot pas compris : il ne pose rien, et le modèle lit la phrase entière. Il n'y a plus de liste de façons d'écrire une heure à compléter.
  - **Trouvé en relecture** (agent relecteur, Opus, 87 phrases) : « à 10 heures et non 2 heures de l'après-midi » posait 22 h. Corrigé : un moment de la journée qui reste (après-midi, soir, nuit) va au modèle.
  - **Contrôles** : cœur `agent`, `quotidien` et `pensebete` 2 931 verts ; session de la reprise 36 verts, dont 4 phrases où rien n'est posé d'office ; types et style bons. La correction trouvée en relecture n'a pas été relue. Suite complète pas faite. **Testé en vrai : PAS FAIT**, aucun modèle n'a tourné : ce qu'il répond à ces phrases n'est pas mesuré.
  - **À savoir, sans bloquer** : « et non 8 heures du matin » ou « … tous les matins » passe maintenant par le modèle, donc plus lentement. « Lundi à 7 heures et non 8 heures mardi » : l'heure et le jour sont justes, mais le réveil s'appelle « mardi ».
  - **Comment l'essayer** : « mets un réveil à 7 heures et non 8 heures demain » (posé à 7 h), puis la même phrase avec « 8 heures trente » (jamais 7 h 30).
- 30/12, 12 h 03 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `8d6957e3`.
- 30/12, 12 h 23 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : bon**, commit `8d6957e3` (« A et non B » seulement). **Réuni** dans `claude/equipe`.
  - **Fait** : 35 phrases à la lecture, 12 en session (faux modèle, vrai carnet). Minutes écartées en lettres ou en chiffres : jamais collées à l'heure gardée. Avec deux jours dans la phrase, la date posée est celle du premier.
  - Les essais neufs ratent bien sans la correction (18 rouges au cœur, 4 en session).
  - **Suite complète** du code réuni : types et style bons (3 avertissements) ; cœur 9134 verts, 2 sautés ; bureau 2316 verts, 12 sautés, 17 rouges dans les six fichiers qui ratent sous Linux.
  - **À savoir, sans bloquer** : « à 7 heures lundi et non 8 heures mardi » pose bien lundi, mais le réveil s'appelle « mardi » (« demain … samedi de sortir le pain » : le rappel s'appelle « samedi de sortir le pain »).
  - **Reste sur la carte** : les deux autres lignes du tableau (l'heure dite avant « rappelle-moi ») ne sont pas faites, la mission de Qwen 4 est ratée. Au testeur ou au responsable.
- 30/12, 14 h 21 (responsable) : au **testeur Windows**, pour soulager le testeur. Avec le vrai **petit** modèle, sur la 2060 seulement ; jamais Qwen 4, Strata ni la 3080. Regarde d'abord qu'aucun jeu ne tourne et que la carte a de la place. Dix phrases ordinaires dans la vraie fenêtre d'un Jarvis d'essai, puis réunis.
- 30/12, 14 h 42 (testeur Windows) : **rendue au testeur, pas essayée.** Elle demande le vrai petit modèle sur la carte graphique : ma fiche, approuvée par Dylan, l'interdit, et les règles (« Deux testeurs ») donnent ces essais au testeur.
- 30/12, 16 h 11 (testeur) : **bon avec le vrai petit modèle**, version commune `0d00c01f`, vraie session, outils simulés mais vrais rappels dans un dossier temporaire : 12 phrases ordinaires sur 12 posées à la bonne heure et au bon jour, dont « 7 heures et non 8 heures trente », « 6 h 45 et pas 7 h », « à 20 heures et non 21 heures rappelle-moi… » (l'heure dite avant). Déjà réunie, donc validée. Phrases tapées, un passage, pas dans la fenêtre.
  - **À savoir, sans bloquer** : le mot écarté reste parfois dans le nom : « réveil réglé demain à 6 h 45 : pas 7 h », « lundi à 8 h : non mardi ».
