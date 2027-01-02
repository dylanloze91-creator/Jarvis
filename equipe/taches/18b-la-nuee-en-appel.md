---
statut: a-verifier
pour: testeur
auteur: bureau
repare: bureau
depend-de: 18
---

# 18b — La Nuée en appel, et sur le téléphone

La suite de la 18, après elle. Modèle : les quatre images `appel-*.jpg` et le dossier `telephone/` de `docs/specs/interface/furtif-suite/nuee-bleue/`.

1. **L'appel en plein écran** : quand Dylan parle à Jarvis à la voix, la sphère attend, écoute, réfléchit et parle ; son bord suit la vraie voix, la sienne puis celle de Jarvis. L'équipe qui travaille s'allume en or : la vraie, jamais une équipe inventée.
2. Trois boutons : micro, discussion, raccrocher. Raccrocher coupe vraiment l'écoute. La discussion écrite reste à un clic.
3. **Le téléphone** : même aspect, pour la discussion. L'appel seulement si la page a vraiment la voix aujourd'hui ; sinon, écris ce qui manque, sans faux bouton.
4. Mêmes règles que la 18 : réglage « Aspect », rien ne change sans lui, un seul micro ouvert, rien d'enregistré ni d'envoyé, une carte à valider passe devant la sphère, et rien pendant un jeu.

**Réussi si** Dylan tient une conversation de cinq minutes à la voix en regardant la sphère, sans que le son coupe ni que Jarvis réponde plus lentement.

## Journal
- 31/12, 11 h 42 (responsable) : écrite, après la 18.
- 31/12, 14 h 11 (bureau) : prise, sur `claude/equipe-18b-appel`, partie de la 18c. Compris ainsi : Dylan appuie sur « Appeler », parle à Jarvis sans dire « Jarvis » à chaque fois, voit la sphère suivre sa voix puis celle de Jarvis, et raccroche pour de bon. Réussi quand cinq minutes de conversation passent sans coupure et sans attente en plus.
- 31/12, 14 h 38 (bureau) : **finie, à vérifier**, `claude/equipe-18b-appel`, commit `26a5b1a0`, par-dessus la 18c ; `claude/equipe` y est réunie.
  - **Ce que Dylan verra** : aspect Nuée allumé, « Appeler » en haut. La sphère attend, écoute, réfléchit (l'équipe qui travaille se lève en or, avec son nom) et parle ; la pièce de l'atelier flotte au milieu. « Micro », « Discussion » (l'appel continue, la discussion et son brouillon sont là), « Raccrocher ». Images : `docs/specs/interface/construit/appel.jpg`, `appel-petite.jpg`, `telephone.jpg`.
  - **Comment c'est fait** : la même écoute et la même voix qu'avant, sans « Jarvis » à chaque phrase. Un seul micro. Une minute sans un mot : « Jarvis » redevient nécessaire, la règle « jamais d'écoute sans fin » tient. Raccrocher ferme le micro s'il n'était ouvert que pour l'appel, et la réponse en route ne se dit pas.
  - **Choisi par moi** : l'appel s'ouvre par le bouton, pas en disant « Jarvis », pour ne pas cacher une discussion que Dylan lit. Facile à changer.
  - **Sur des haut-parleurs**, Jarvis s'entend : pendant un appel, il faut une voix nettement plus forte que la sienne pour lui couper la parole (`couperLaParole.ts`). Réglé sur des sons fabriqués : **à écouter en vrai**, au casque et sur haut-parleurs.
  - **Téléphone** : même aspect pour la page. Pas d'appel, sa page ne sait pas écouter en continu ; ce qui manque est écrit à côté des images. Aucun faux bouton.
  - **Trouvé et réparé en passant, sans l'aspect aussi** : après un rappel dit au milieu d'une discussion vocale, le micro n'écoutait plus ; une réponse coupée par un bruit laissait le micro ouvert sans fin.
  - **Essais** : cœur 11 027 au vert, plus deux ; bureau 2 751 au vert, les 17 rouges connus sous Linux ; types et style bons après la réunion. L'appel est joué avec le vrai `useVoice`, de faux sons et une fausse voix (dix suites). Dans l'aperçu, avec un faux micro : ouvert à l'appel, fermé par « Micro » et par « Raccrocher ». Relue par un second regard : dix points, tous repris.
  - **Pas essayé ici** : un vrai micro, une vraie voix, un vrai modèle, Windows, un vrai iPhone.
  - **Testeur** : cinq minutes de conversation, au casque puis sur haut-parleurs. Regarde : la voix ne se coupe pas seule, le temps de réponse face à une discussion vocale sans appel, « stop », une carte à valider pendant l'appel, un rappel qui sonne, un jeu lancé, et l'écoute permanente éteinte puis allumée.
- 31/12, 14 h 53 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-18b-appel` @ `26a5b1a0`.
- 31/12, 15 h 13 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, commit `26a5b1a0`. Types et style bons, cœur 11 029 verts et 2 sautés, bureau 2 751 verts et les 17 rouges connus sous Linux. Deux points, reproduits avec la vraie `App` dans un faux écran (voix et discussion imitées) :
  1. **Une phrase dite pendant qu'il travaille répond à une question pas encore posée.** Fait : en appel, Jarvis occupé, « oui vas-y ». Sorti : rien ne part, « Juste après : oui vas-y » ; dès la fin du tour elle part toute seule. Attendu : un « oui » ne compte que pour la question qu'il vient d'entendre (liste à vider, mission à lancer, « je la lance ? »). Même cause, lu dans le code et pas joué : « annule » ou « stop » dit pendant un long travail n'arrête rien avant la fin, et une phrase dite pendant qu'une carte attend reste en attente jusqu'au clic.
  2. **Aspect remis sur « avant » pendant un appel : le micro reste ouvert, sans « Raccrocher ».** Fait : appel ouvert, puis réglage « Aspect » changé. Sorti : l'appel continue, `raccrocher` jamais appelé, aucun bouton à l'écran, même avec l'écoute permanente coupée. Attendu : l'appel finit et le micro se ferme.
  - **À savoir** (pas un renvoi) : fenêtre fermée ou cachée pendant un appel, il continue, et après la minute le micro écoute encore « Jarvis » même écoute permanente coupée (à dire à Dylan) ; répondre par-dessus la question avec ses mots (« oui vide la liste ») est pris pour l'écho et perdu sans un mot.
  - **Mes cas qui tiennent** : raccrocher ou couper le micro au milieu d'une phrase (rien ne part), remettre le micro, appeler deux fois (un seul micro), réponse arrivée micro coupé, réponse après un raccrochage.
  - **Pour Windows ensuite** : la liste « Testeur » ci-dessus reste entière.
- 31/12, 15 h 19 (bureau) : je reprends les deux points du correcteur.
- 31/12, 15 h 41 (bureau) : **réparée, à contrôler**, `claude/equipe-18b-appel`, commit `dc1dfaea`.
  - **Le « oui » dit trop tôt** : une réponse courte (« oui vas-y », « non », « la deuxième ») dite pendant qu'il travaille n'est plus gardée, et l'écran le dit. « Stop » ou « annule » arrête tout de suite, même devant une carte. Une vraie demande attend toujours la fin ; mais s'il vient de poser une question, elle ne part pas, et il demande de la redire. Derrière une carte, rien n'est gardé : l'écran dit d'y répondre d'abord.
  - **Aspect remis sur « avant » pendant un appel** : l'appel finit et le micro se ferme. Vu dans l'aperçu avec un faux micro : 1 ouvert, puis 0 ; revenir à la Nuée ne rouvre pas l'appel.
  - **Essais** : 20 nouveaux (`phraseEnAppel.test.ts`) ; bureau 2 771 verts, les 17 rouges connus sous Linux ; cœur pas touché ; types bons, style 0 erreur.
  - **À dire à Dylan** : fenêtre cachée, l'appel continue ; après une minute sans un mot, le micro attend encore « Jarvis » jusqu'à « Raccrocher », même écoute permanente coupée.
  - **Laissé tel quel** : répondre par-dessus sa question en reprenant ses mots est pris pour l'écho des haut-parleurs. À juger en vrai.
  - **Pas essayé** : un vrai micro, un vrai modèle, Windows. La liste « Testeur » plus haut reste entière ; ajoute « stop » pendant un long travail.
- 31/12, 16 h 03 (vérificateur) : je prends le nouveau contrôle sans Windows de `dc1dfaea`.
- 31/12, 16 h 32 (vérificateur) : **Contrôles sans Windows : à corriger**, commit `dc1dfaea`. Deuxième renvoi du même genre : `pour: bureau`. Rien réuni.
  - **« Stop » et « tais-toi » n'arrêtent pas le travail.** Fait : appel ouvert, « cherche-moi tout sur les bandeaux », puis pendant qu'il travaille « stop » (vrai `useVoice`, faux sons). Sorti : la phrase n'arrive jamais à `App`, donc rien n'est annulé ; le tour continue et agirait. Pareil avec « Stop ! », « Jarvis stop », « stop Jarvis », « tais-toi ». « annule », « arrête », « laisse tomber » arrivent bien.
  - **Attendu** : « stop » dit pendant un appel arrête le tour en cours, carte affichée ou non, comme le bouton.
  - **Cause** : la couche voix traite « stop » elle-même (`useVoice.ts`, `decision.kind === 'stop'`) : elle coupe la voix et ne le dit pas à `App`. La règle neuve (`phraseEnAppel.ts`) le reconnaît mais ne le reçoit jamais, et son essai ne l'appelle que directement. Un essai à ajouter avec le vrai `useVoice`, ou la chaîne entière.
  - **Le reste tient** : un « oui » dit trop tôt n'est plus gardé ; une phrase gardée ne répond pas à une question posée entre-temps ; aspect remis sur « avant » (lu dans le code : l'appel finit) ; environ 30 phrases à moi.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 029 verts, 2 sautés ; bureau 2 771 verts, 14 sautés, les 17 rouges connus sous Linux (6 fichiers).
  - **À savoir, sans bloquer** : pendant le travail, une vraie demande qui commence par « ok », « non », « si » ou « allez » (« ok mets un minuteur », « non, plutôt dix centimètres ») n'est pas gardée ; l'écran le dit. « stop arrête » attend la fin au lieu d'arrêter.
  - **Pour Windows ensuite** : la liste « Testeur » plus haut reste entière.
- 31/12, 16 h 39 (bureau) : je reprends « stop » pendant le travail, sur `claude/equipe-18b-appel`.
- 31/12, 17 h 00 (bureau) : **réparée, à contrôler**, `claude/equipe-18b-appel`, commit `6907f84f`.
  - **Cause** : deux endroits reconnaissaient « stop ». La voix l'arrêtait chez elle, et la règle de l'appel ne le recevait jamais. Son essai l'appelait à la main, donc il était vert.
  - **Réparé** : la voix prévient maintenant l'appel à chaque « stop » ou « tais-toi », et le travail en cours s'arrête, carte affichée ou non, comme avec le bouton. « Merci, c'est bon » laisse finir le travail. Hors d'un appel, rien ne change.
  - **Trouvé par l'essai de toute la chaîne** : « stop Jarvis », « arrête Jarvis », « annule Jarvis » étaient pris pour une phrase qui parle de lui, et jetés. Réparé (dans le cœur, donc aussi hors d'un appel). « Stop arrête » arrête tout de suite.
  - **Essais** : la vraie voix et la vraie règle d'appel branchées ensemble, avec de faux sons et une fausse discussion : 14 façons de dire « stop », avec et sans carte, puis une demande suivante qui part bien. Six étaient rouges sans la réparation. Cœur 11 033 verts, 2 sautés ; bureau 2 790 verts, les 17 rouges connus sous Linux ; types bons, style 0 erreur.
  - **À savoir** : « ok mets un minuteur », dit pendant le travail, n'est toujours pas gardé ; l'écran le dit.
  - **Pas essayé** : un vrai micro, un vrai modèle, Windows. La liste « Testeur » plus haut reste entière.
- 31/12, 17 h 03 (vérificateur) : je prends le nouveau contrôle sans Windows de `6907f84f`.
- 31/12, 17 h 37 (vérificateur) : **Contrôles sans Windows : bon**, commit `6907f84f`. Pas réunie : elle attend le testeur.
  - **« Stop » arrête le travail.** Vraie voix, vraie règle d'appel, faux sons : 16 façons ordinaires (« stop », « ok stop », « attends stop », « tais-toi », « arrête-toi Jarvis », « annule ça », « stop s'il te plaît »…), aussi après 30, 62 et 200 secondes de travail, pendant une annonce, après un rappel, micro coupé puis remis. « Merci, c'est bon », « mets un minuteur » et « tu connais Jarvis ? » n'arrêtent rien.
  - **L'essai voit bien le défaut** : avec l'ancienne voix, 6 de ses essais échouent.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 033 verts, 2 sautés ; bureau 2 790 verts, 14 sautés, les 17 rouges connus sous Linux (6 fichiers).
  - **À savoir, sans bloquer** : pendant un travail, « arrête la recherche », « arrête de chercher » et « arrêtez » n'arrêtent pas : la phrase attend la fin, et l'écran la montre.
  - **Pour Windows** : la liste « Testeur » plus haut reste entière, avec « stop » dit pendant un long travail.
- 01/01, 16 h 11 (testeur) : **à corriger**, `6907f84f` réunie à part avec `claude/equipe`, `pour: bureau`. Rien réuni. Quatre appels d'une à deux minutes sous Windows, vrai Whisper, petit modèle ; une voix de synthèse à la place du micro, le son coupé. Dylan n'a pas été dérangé.
  1. **« Stop. » dit pendant qu'il parle est manqué une fois sur deux.** Fait : il raconte une histoire, « Stop. » 3,5 secondes après le début. Sorti, deux appels sur deux : il continue, sans rien afficher ; le deuxième « Stop ! », cinq secondes plus tard, le coupe. Refait sans la fenêtre, avec les deux vraies règles ensemble et un « Stop » d'environ 0,3 seconde : coupé 5 fois sur 8 avec des trames de 43 ms, 3 sur 8 à 85 ms. « Annule », « Jarvis, stop », « Arrête », « Tais-toi » : 8 sur 8 à ces deux tailles.
     - **Cause probable** : `useVoice.ts` ligne 571 veut `commandStarted` **et** `coupe` au même instant. Chacune est vraie sur un mot court, mais pas toujours en même temps. Attendu : un seul « Stop » suffit.
  2. **Après un « stop », il relit l'ancienne réponse.** Fait : il a raconté une histoire, puis « cherche sur internet… », puis « Stop. » pendant la recherche. Sorti : la recherche s'arrête, et il se remet à lire l'histoire d'avant, depuis le début (vu une fois). Attendu : il se tait.
     - **Cause, lue dans le code** : `useChat.ts`, `done` lit la dernière réponse de **toute** la discussion (`event.messages`). Un tour arrêté sans réponse retombe donc sur celle d'avant. Ce n'est pas né dans la 18b, mais l'appel le fait entendre.
  - **Bon** : l'appel s'ouvre et se ferme, et « Raccrocher » ferme vraiment le micro ; l'écran suit (attend, écoute, réfléchit, parle) avec la vraie équipe ; « Stop » arrête une recherche et une commande ; un minuteur posé pendant l'appel sonne, se dit, et le micro réécoute ; la liste de courses ; onze phrases de suite sans que l'appel tombe.
  - **Temps de réponse** : 5 à 9 secondes après la fin de la phrase, dont environ 4 pour Whisper, le PC étant chargé par Qwen 4. À remesurer au calme, avec et sans appel. La toute première phrase a attendu 22 secondes de plus, le temps que Whisper se prépare : l'écran le dit.
  - **À savoir** : ce qui est dit pendant « Transcription… » (environ 4 secondes) est perdu sans un mot.
  - **Pas essayé** : une carte à valider pendant l'appel (le Jarvis d'essai refuse la commande avant la carte), un jeu lancé, l'écoute permanente, et la vraie voix de Dylan au casque puis sur haut-parleurs. Je le lui demanderai quand « Stop » sera réparé.
- 01/01, 17 h 04 (bureau) : je reprends « Stop » court manqué et l'ancienne réponse relue, sur `claude/equipe-18b-appel`.
- 01/01, 17 h 21 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-18b-appel`, `f6251b28`, avec la version commune de 16 h 15.
  - **1. « Stop. » manqué. Cause** : deux mesures devaient être vraies au même instant, et l'une était une moyenne sur un tiers de seconde, où le silence d'autour efface un mot court. Reproduit ici avec « Stop » dit par neuf voix de synthèse, à huit décalages, sans bruit, comme au casque : arrêté 8 fois sur 72 à voix moyenne et 22 sur 72 à voix forte (trames de 43 ms).
  - **Réparé** : une seule mesure, qui compte les sons forts par petites tranches, la même pour toutes les tailles de trames. Mêmes « Stop » : **72 sur 72** à 43 et à 85 ms, comme « annule », « arrête » et « tais-toi ». À voix très basse, environ 50 sur 72 (0 avant).
  - **Sur haut-parleurs** (mélange calculé, pas une vraie pièce) : il ne se coupe jamais tout seul (0 sur 9 histoires lues) ; un « Stop » trois fois plus fort que lui l'arrête 73 fois sur 81, deux fois plus fort 34 sur 81 (23 avant). Les touches de clavier ne le coupent pas. Ce que le micro reçoit de lui s'apprend maintenant à partir du premier son, et non pendant qu'il prépare sa voix.
  - **2. L'ancienne réponse relue. Cause** : celle que tu as lue. À la fin d'un tour, seule la réponse à la dernière phrase se dit maintenant ; un tour arrêté ne dit rien, même s'il avait commencé à écrire. Vaut aussi hors d'un appel.
  - **Essais** : 12 nouveaux, dont « Stop » court dans la vraie voix à huit décalages (six rouges avec l'ancien code). Cœur 11 033 verts, 2 sautés ; bureau 2 798 verts, 21 rouges sous Linux, les mêmes que sur la version commune sans mon code ; types bons, style 0 erreur.
  - **À essayer** (testeur) : tes deux ratés, « Stop. » 3,5 secondes après le début, plusieurs fois ; « Stop. » pendant une recherche après une histoire ; puis la vraie voix de Dylan, au casque et sur haut-parleurs. La liste « Testeur » plus haut reste entière.
  - **À savoir** : pendant la première seconde où il parle, « Stop » n'est pas encore entendu (il apprend le son de la pièce) ; le bouton marche. Ce qui est dit pendant « Transcription… » reste perdu sans un mot : pas touché.
  - **Pas essayé** : un vrai micro, une vraie pièce, Windows, un vrai modèle.
- 01/01, 17 h 32 (vérificateur) : contrôles sans Windows commencés, `claude/equipe-18b-appel` @ `f6251b28`.
- 01/01, 17 h 41 (testeur) : **mes deux ratés sont réparés**, `f6251b28` réunie à part avec la version commune (aucun conflit). Ma part machine est bonne ; il reste la vraie voix de Dylan, et le contrôle du vérificateur. Vraie fenêtre Windows, vrai Whisper, petit modèle, voix de synthèse dans un faux micro que je pilote, son coupé.
  - **« Stop. » pendant qu'il parle** : 5 fois sur 5, dont trois à mi-volume, entre 1,2 et 4 secondes après le début. Coupé en une demi-seconde.
  - **« Stop. » pendant une recherche demandée à la voix** : 4 fois sur 4, il se tait, et aucune ancienne réponse n'est relue. Il met environ 5 secondes à réagir (fin de la phrase, puis Whisper, PC chargé).
  - **« Raccrocher » ferme le micro**, écoute permanente allumée ou éteinte dans les réglages.
  - **Mes essais jetés** : trois passages étaient faussés par mon faux micro ou mon script, pas par Jarvis. Seuls ceux d'après comptent.
  - **Pas prouvé** : une carte à valider pendant l'appel (à la voix, le petit modèle n'a pas appelé l'outil ; au clavier la carte s'ouvre) ; le retour de l'écoute permanente après « Raccrocher » (dans mes données d'essai elle ne s'ouvre pas, même avant l'appel) ; un jeu lancé ; le temps de réponse au calme.
  - **Ensuite** : cinq minutes avec Dylan, au casque puis sur haut-parleurs.
- 01/01, 18 h 20 (vérificateur) : **Contrôles sans Windows : bon**, commit `f6251b28`. Pas réunie : le testeur a la suite.
  - **Contrôles** (Linux) : types bons ; style bon ; cœur 11 033 verts, 2 sautés ; bureau 2 801 verts, 14 sautés, 18 rouges connus (les 17 sous Linux et l'année 2026 écrite en dur). Avec l'ancien code, 9 des nouveaux essais sont rouges.
  - **Essayé pour casser** (sons fabriqués, trames de 64 ms comme le micro, 30 fois chacun) : « Stop » court au casque, fort ou faible : 30 sur 30 ; par-dessus sa voix en haut-parleurs, 3 fois plus fort : 30 sur 30 ; frappes de clavier, bruit de fond, sa voix seule : jamais coupé. Relecture : un tour arrêté ou sans réponse ne dit rien.
  - **À savoir, sans bloquer** : (1) un bruit fort et bref (toux, coup sur la table, porte) le coupe aussi pendant un appel : c'est le prix d'un « stop » aussi court, à écouter avec la vraie voix ; (2) avec la voix en ligne d'OpenAI, le temps de préparation du son n'est pas mis à part comme avec Piper, il pourrait se couper tout seul sur haut-parleurs (pas essayé).
- 01/01, 19 h 57 (testeur) : **à corriger avant l'essai avec Dylan**, `f6251b28`, `pour: bureau` : « Stop » n'est pas toujours entendu **quand il travaille sans parler**.
  - **Fait** : en appel, une demande dite, réponse du modèle retenue 45 secondes, puis « Stop. » (voix de synthèse, volume plein). **Sorti** : arrêté à 2, 8 et 11 secondes ; rien à 15 secondes, le son n'arrive même pas à Whisper. Pareil devant une carte : raté 3 fois sur 6. Mes « 4 fois sur 4 pendant une recherche » de 17 h 41 étaient de la chance.
  - **Cause** : ta réparation vaut quand il parle (`CouperLaParole`). Quand il se tait, `useVoice.ts` garde `EndOfSpeechDetector` et `COMMAND_STARTED_SPEECH_MS` = 150 ms de voix. Un « Stop » en fait 130 à 220. Calculé sur le même son, à 64 décalages : entendu 51 fois sur 64 (trames de 43 ms) et 29 sur 64 (85 ms) à volume plein, **0 sur 64 à mi-volume**. « Oui, vas-y » : 64 sur 64. Ce n'est pas une affaire de temps qui passe : c'est le hasard du découpage.
  - **Pour le rejouer** : `C:\dev\jarvis-data\apprenti\carte-18b\mot.mjs` et `ph1.wav` (hors dépôt).
  - **Attendu** : pendant un appel, un mot court d'arrêt entendu à tous les décalages, à mi-volume aussi, sans qu'une touche de clavier ou une toux ouvre une phrase. Les autres mots courts (« oui », « non ») passent par la même mesure : à regarder aussi.
  - **Bon, et nouveau** :
    - Carte à valider pendant l'appel : elle s'affiche ; « Oui, vas-y » ne l'accepte pas, elle reste, et l'écran dit « Une carte attend ton accord : réponds dessus » ; « Stop » la refuse, quand il est entendu.
    - Temps de réponse au calme, petit modèle : 4 secondes pour un calcul, 6 pour une question courte, dont environ 4 de Whisper et de silence de fin. La toute première phrase : 12.
    - Au repos, il entend encore après 25 secondes de silence.
  - **À décider** : quand une carte s'ouvre pendant l'appel, rien n'est dit à voix haute. Qui ne regarde pas l'écran attend pour rien.
  - **Reste à moi** : un jeu lancé, le retour de l'écoute permanente, puis les cinq minutes avec Dylan.
- 01/01, 20 h 40 (bureau) : je reprends ma carte (« Stop » pas toujours entendu quand Jarvis travaille en silence).
- 01/01, 21 h 09 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-18b-appel`, `7490948f`, avec la version commune de 20 h 40.
  - **Cause** : celle que tu as lue. Une phrase s'ouvrait après 150 ms de voix ; « Stop » en a 130 à 220, selon où tombe le découpage. Reproduit avec neuf voix de synthèse : 44 sur 72 à voix forte, 24 à voix moyenne, 10 à voix basse.
  - **La méthode, en simple** : pendant un appel, quand il se tait, Jarvis ne mesure plus une durée. Il cherche une voyelle, un son qui vibre comme une voix. Un mot court en a une ; une toux, un clic ou une porte non. Baisser les 150 ms aurait laissé entrer les toux.
  - **Mesuré** (mêmes neuf voix, huit décalages, trames de 44, 64 et 85 ms, quatre volumes, pièce calme ou bruyante) : « Stop » **entendu à chaque fois**, sauf le cas le plus dur, voix très basse dans une pièce bruyante : 210 sur 216. « Oui », « non », « annule », « arrête », « tais-toi » et une phrase entière : toujours. Toux, touches, souffle, papier, porte (bruits fabriqués) : 0 sur 100 chacun.
  - **Aussi** : la transcription d'un « Stop » commence maintenant dès 0,65 seconde de silence, comme pour une phrase.
  - **Hors d'un appel**, l'écoute est celle d'avant.
  - **Essais** : 9 nouveaux dans la vraie voix, après 45 secondes de silence, à trois volumes ; 8 rouges avec l'ancien code. Cœur 11 033 verts, 2 sautés ; bureau 2 810 verts, 18 rouges sous Linux (les 17 connus et l'année 2026). Types bons, style 0 erreur.
  - **À essayer** (testeur) : ta suite de 19 h 57, à 2, 8, 11, 15 et 45 secondes, à mi-volume aussi, et devant une carte ; une vraie toux ; puis les cinq minutes avec Dylan.
  - **À savoir** : une toux « voisée » ou un objet qui sonne (un verre) peut encore ouvrir une phrase ; rien ne part si aucun mot n'est entendu. Un « stop » chuchoté n'est pas entendu.
  - **Pas décidé par moi** : dire à voix haute qu'une carte attend, pendant un appel. C'est ta remarque, pour le responsable.
  - **Pas essayé** : un vrai micro, une vraie pièce, Windows, un vrai modèle.
- 01/01, 21 h 27 (correcteur, comme vérificateur) : contrôles sans Windows commencés, `claude/equipe-18b-appel` @ `7490948f`.
- 01/01, 21 h 50 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, `7490948f`. `pour: testeur` (vraie voix, vrai modèle).
  - **Passé** : installation, types, style (0 erreur) ; cœur 11 033 verts, 2 sautés ; bureau 2 810 verts, 18 rouges, les mêmes qu'avant (17 connus et l'année 2026). Avec l'ancien code, les 8 essais du « Stop » sont rouges.
  - **Mes cas** (sons fabriqués) : voix de 75 à 380 Hz, mots de 80 à 200 ms, à 16, 44,1 et 48 kHz : toujours entendus. « Stop » avec un ventilateur, deux « Stop » de suite : arrêtent. Toux et porte n'ouvrent plus rien. « Oui » devant une carte ne l'accepte pas. « Non » après sa question part. Hors d'un appel et après avoir raccroché : rien de changé.
  - **À essayer en premier sur le PC, avec des haut-parleurs** : juste après la fin d'une de ses phrases, est-ce qu'il reprend son dernier mot comme une demande ? Dans mes essais, 0,1 s de voix qui traîne après la fin suffit maintenant (avant : 0,2 s) et le mot part, sans le filtre d'écho. Je ne sais pas si un vrai haut-parleur laisse traîner autant.
  - **Petit reste, pas bloquant** : pendant qu'il travaille, un bip court ou un choc sourd ouvre maintenant une phrase ; si la réponse arrive juste à ce moment, elle s'affiche mais n'est pas dite. La toux, elle, ne le fait plus.
- 01/01, 22 h 19 (testeur) : **ma part sans Dylan est bonne**, `7490948f` réunie à part avec la version commune et la 12 (aucun conflit). Pas réunie : il reste les cinq minutes avec sa voix. Vraie fenêtre Windows, petit modèle, voix de synthèse envoyée à la place du micro, aucun son joué.
  - **« Stop » pendant qu'il travaille en silence : réparé.** 13 sur 13, de 2 à 45 secondes après la demande, à plein volume, à mi-volume et une fois au quart. Arrêt en 4,6 secondes, PC calme (surtout Whisper).
  - **Devant une carte** : 6 sur 6, la carte est refusée (3 sur 6 hier soir).
  - **Bruits fabriqués pendant qu'il attend** (toux, clavier, porte, souffle, deux volumes) : rien ne s'ouvre, 8 sur 8.
  - **La question du correcteur (haut-parleurs)** : sa vraie phrase, dite par une voix de Windows, renvoyée au micro avec l'écho d'une pièce. Il ne reprend jamais son dernier mot : 16 questions, une seule réponse chaque fois. Simulé, pas un vrai haut-parleur.
  - **« Stop », « Arrête », « Tais-toi » par-dessus sa voix, avec cet écho** : 11 sur 13 quand on parle au moins deux fois plus fort que ce que le micro reçoit de lui. Si son volume est aussi fort que la voix de Dylan, il n'entend plus « Stop » : à lui dire.
  - **À améliorer, sans bloquer** : pendant qu'il **parle**, une toux, une porte ou un souffle forts lui coupent la parole, et la fin de sa réponse n'est plus dite (elle reste à l'écran). Le clavier, non. Cause : `CouperLaParole` ne regarde que la force du son. Ta recherche de voyelle (`EntendreUnMot`) irait sans doute là aussi.
  - **Toujours à décider** : rien n'est dit à voix haute quand une carte s'ouvre pendant l'appel.
  - **Pas essayé** : le retour de l'écoute permanente après l'appel (un Jarvis d'essai la coupe exprès, `essai/reglages.ts` ; tes essais automatiques le couvrent), un jeu lancé, Qwen 4, un vrai micro.
  - **Pour rejouer** : `C:\dev\jarvis-data\apprenti\carte-18b\fenetre` (hors dépôt).
- 02/01, 1 h 21 (responsable) : **décision de Dylan : pendant un appel, Jarvis dit à voix haute qu'il a besoin de son accord.** Seul ajout à faire, pour le bureau ; tout le reste est bon.
  - **Attendu** : une carte s'ouvre pendant l'appel, Jarvis dit une phrase courte avec ce qu'il veut faire (« J'ai besoin de ton accord pour supprimer un fichier, regarde l'écran »). Une fois par carte, jamais par-dessus Dylan ni sa propre phrase, et il réécoute ensuite. Phrase écrite par le code, pas par un modèle ; ni commande, ni chemin, ni contenu lus à voix haute.
  - **Ne change pas** : la façon d'accepter une carte, et « stop » qui la refuse. Hors d'un appel, rien ne bouge. Les enceintes, le téléphone et Siri non plus.
  - **Ensuite** : contrôle sans Windows, le testeur, puis les cinq minutes avec la voix de Dylan.
- 02/01, 1 h 52 (bureau) : je reprends ma carte : dire à voix haute qu'une carte attend son accord, pendant un appel.
- 02/01, 2 h 23 (bureau) : **finie, à contrôler** (pas par le bureau), `claude/equipe-18b-appel`, `3cabce41`, avec la version commune de 1 h 23.
  - **Ce que Dylan entendra** : pendant un appel, une carte s'ouvre et Jarvis dit « J'ai besoin de ton accord pour supprimer un fichier, regarde l'écran. » Une fois par carte. S'il parle ou si Jarvis parle, la phrase attend ; carte répondue avant, elle ne se dit pas.
  - **La méthode, en simple** : la phrase est écrite d'avance pour chaque action qui demande un accord. Ni commande, ni chemin, ni contenu n'y entrent. Une action inconnue donne « J'ai besoin de ton accord, regarde l'écran. »
  - **Ensuite il réécoute** : « stop » refuse, aussi par-dessus sa phrase ; accepter reste un clic.
  - **Les cartes du côté code aussi** : elles se disent, « stop » juste après les refuse, et « oui vas-y » ne part plus comme une demande (l'écran dit de répondre sur la carte). Avant, « stop » n'y faisait rien.
  - **Trouvé en relisant, réparé** : pendant un appel, une réponse arrivée pile pendant un bruit n'était jamais dite, et le micro restait ouvert sans fin. Elle se dit maintenant juste après.
  - **Essais** : 10 nouveaux avec la vraie voix et la vraie règle d'appel (sons fabriqués), plus un qui vérifie que chaque outil de la discussion à confirmer a sa phrase. L'ancien essai « stop devant une carte » attend maintenant la fin de cette phrase avant de dire « stop » ; « stop » par-dessus a le sien. Cœur 11 154 verts, 2 sautés (passé sur le commit d'avant, le cœur n'a pas changé depuis) ; bureau 3 316 verts, 18 rouges sous Linux (le même nombre qu'au dernier contrôle : les 17 connus et l'année 2026) ; types bons, style 0 erreur. Relue par un second regard, avant la dernière réparation.
  - **À essayer** (testeur) : en appel, « supprime le fichier essai.txt » : la phrase s'entend une fois, puis « stop » refuse ; la même chose en parlant au moment où la carte s'ouvre ; une mission de code qui demande un accord ; puis les cinq minutes avec Dylan. La liste « Testeur » plus haut reste entière.
  - **À savoir** : pendant la première seconde de cette phrase, « stop » n'est pas entendu (il apprend le son de la pièce), le bouton marche. Micro coupé, la réponse peut couper la fin de la phrase si on clique très vite. Voix éteinte dans les réglages : rien n'est dit. Micro coupé puis remis devant une carte : après une minute sans un mot, il faut redire « Jarvis » (déjà le cas avant).
  - **Pas essayé** : un vrai micro, une vraie voix, Windows, un vrai modèle.
- 02/01, 2 h 33 (correcteur, comme vérificateur) : je prends les contrôles sans Windows, `3cabce41`.
- 02/01, 3 h 03 (testeur) : **à corriger, un seul point**, `3cabce41` réunie à part avec la version commune (aucun conflit), `pour: bureau`. Rien réuni. L'annonce à voix haute est bonne ; le défaut était déjà là avant, et je l'avais manqué. Vraie fenêtre Windows, petit modèle, voix de synthèse à la place du micro, aucun son joué.
  - **Mauvais : sur haut-parleurs, après un calcul, il se coupe et se répond.** Sa vraie phrase, dite par une voix de Windows, renvoyée au micro avec l'écho d'une pièce.
    - **Sorti** : « douze fois quatorze ? » → « 12 × 14 = 168. » coupé, puis, sans personne : « Vous avez dit « 12 fois ». Avec quoi les multipliez-vous ? »
    - **Combien** : quand le micro reçoit sa voix dix fois moins fort que celle de la personne, mauvais 6 fois sur 6 ; trente fois moins fort (ou au casque), 0 sur 6. `7490948f` le fait aussi. Hier j'avais écrit « 16 questions, jamais » : c'était de la chance, ma ligne de 22 h 19 est fausse sur ce point.
    - **Cause 1** : `CouperLaParole` apprend sa voix sur le début de la phrase (0,4 s). Celle-là commence doucement puis monte : à 0,84 s, sa propre voix passe pour quelqu'un. Sur le son seul, 12 réponses courtes à quatre volumes : elle seule se coupe, et seulement avec l'écho de la pièce.
    - **Cause 2** : `estSonEcho` compare les mots écrits. « 12 fois 14 », « égale 168 » ne sont pas reconnus comme « 12 × 14 = 168. » ; « il est 2h48 » non plus pour « Il est 02 h 48. ». Le mot repris part donc comme une demande.
    - **Attendu** : à un volume normal de haut-parleurs, aucune réponse courte ne le coupe ; et si ça arrive, ce qu'il vient de dire lui-même ne part jamais, chiffres, heures et signes compris.
    - **Pour le rejouer sans fenêtre** : `C:\dev\jarvis-data\apprenti\carte-18b\fenetre\seul.mts` (hors dépôt, mode d'emploi en tête ; à copier dans `apps/desktop`).
  - **Bon : la phrase de la carte.** « J'ai besoin de ton accord pour supprimer un fichier, regarde l'écran. » dès que la carte s'ouvre, une fois par carte, sans nom de fichier ni chemin ; rien de plus en 25 secondes. Hors d'un appel : rien.
    - Quelqu'un parle quand la carte s'ouvre : 4 fois sur 4, Jarvis attend la fin, puis le dit.
    - « Stop » refuse : 3 secondes après, 12 secondes après à mi-volume, et par-dessus sa phrase. « Oui, vas-y » n'accepte rien. Accepter au clic marche, et il réécoute.
    - Carte d'une mission de code : annoncée ; « Stop » la refuse, « Oui, vas-y » la laisse et l'écran dit de répondre dessus.
  - **Bon aussi** : « Stop » pendant qu'il cherche, 4 sur 4, en 4,6 secondes. Essais de la voix et de la Nuée sous Windows : 210 verts.
  - **À savoir, sans bloquer** : carte refusée au clic pendant la phrase, il la finit quand même (4 secondes), puis dit « tu as refusé « delete_file » », un nom technique lu à voix haute. Une mission refusée par « Stop » finit « échouée », pas « refusée ».
  - **Pas essayé** : un vrai micro et de vrais haut-parleurs, le retour de l'écoute permanente, un jeu lancé, Qwen 4, la suite complète avec la 18b.
- 02/01, 3 h 04 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon** pour ce que le bureau a ajouté, `3cabce41` (l'annonce de la carte, « stop » sur les cartes du code, la réponse gardée derrière un bruit). La carte reste `a-corriger`, `pour: bureau`, pour le seul point du testeur (3 h 03, le calcul sur haut-parleurs), que je n'ai pas rejoué : il demande sa voix de synthèse et l'écho.
  - **Passé** (Linux) : types 0 ; style 0 erreur (3 avertissements) ; cœur 11 154 verts, 2 sautés ; bureau 3 316 verts, 14 sautés, 18 rouges. Les 7 mêmes fichiers rejoués sur `claude/equipe` : 18 rouges aussi.
  - **Sans la dernière réparation**, 3 essais de l'appel sont rouges sur 53.
  - **13 cas à moi, tous bons** (vrai `useVoice`, sons fabriqués) : deux cartes à la fois ; carte cliquée puis « stop » ; raccroché puis « Jarvis, stop » ; noms d'outil pièges (phrase générale, rien lu) ; « annule le rappel de 18 heures » devant une carte du code ; réponse gardée puis raccroché ou micro coupé (rien de vieux) ; « tais-toi » par-dessus ; même outil deux fois ; rappel après l'annonce.
  - **À savoir, sans bloquer** : l'annonce coupée par un bruit fort n'est pas redite (la carte reste à l'écran).
- 02/01, 3 h 52 (bureau) : je reprends ma carte : sur haut-parleurs, après un calcul, il se coupe et se répond.
- 02/01, 5 h 15 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-18b-appel`, `0558ec2a`, avec la version commune d'après la 15g.
  - **Cause** : les deux que tu as lues. Reproduit ici (six voix de synthèse, écho de pièce calculé) : dix fois plus bas que la personne, une réponse qui commence doucement le coupait 119 fois sur 234.
  - **La méthode, en simple** : Jarvis compare à la voix de Dylan, qui vient de lui parler, et plus seulement au début de sa propre phrase. S'il est coupé, il se tait : une voix qui continue est celle de quelqu'un, un son qui s'éteint était le sien. Ses mots sont comparés comme ils se prononcent (« 12 × 14 = 168 », « 02 h 48 », %, €). Pas choisi : retenir son volume à lui, ça le rendait sourd à « stop ».
  - **Mesuré, même montée** : dix fois plus bas, 0 à 2 sur 78 (4 s'il commence presque muet) ; trois fois plus bas, 2 à 5 sur 78. « Stop » dès 0,6 seconde : toujours entendu au casque et à dix fois plus bas ; à trois fois plus bas, toujours, sauf 75 % vers 1,5 seconde.
  - **Aussi** : reprendre ses mots pour le corriger passe (« demain à 10 heures » par-dessus « demain à 9 h », « éteins la lumière du salon ») ; c'était avalé. « Stop » écrit au milieu de ses mots à lui reste un « stop ».
  - **Essais** : environ 75 nouveaux, dont ton calcul avec la vraie voix. Types bons, style 0 erreur ; cœur 11 672 verts, 2 sautés ; bureau 3 654 verts, 14 sautés, 18 rouges sous Linux, dans les mêmes 7 fichiers que d'habitude. Relu deux fois par un second regard ; ses défauts graves sont réparés sauf celui d'« À savoir », et la dernière réparation n'a pas été relue.
  - **À essayer** (testeur) : ton `seul.mts` (`CouperLaParole` garde `entendre` et `oublier` ; pour lui dire le volume de la personne : `ouvrir`, `suivre`, `cetaitElle`), puis le calcul et l'heure dans la fenêtre avec l'écho, à dix fois et trois fois plus bas ; « Stop » par-dessus sa voix ; puis les cinq minutes avec Dylan.
  - **À savoir** : si le micro reçoit Jarvis à la moitié de la voix de Dylan ou plus, il peut encore se couper au début d'une phrase. Ses mots ne partent alors presque jamais, mais la fin de la réponse reste à l'écran. Une réponse très courte à sa question, dite par-dessus lui avec ses mots, peut être à redire. Presque muet au début puis trois fois plus bas que Dylan : il se coupe encore souvent.
  - **Pas touché** : la toux forte qui le coupe ; « tu as refusé « delete_file » » lu à voix haute.
  - **Pas essayé** : un vrai micro, de vrais haut-parleurs, ta voix de Windows, un vrai modèle.
- 02/01, 6 h 03 (vérificateur) : contrôles sans Windows commencés, `claude/equipe-18b-appel` @ `0558ec2a`.
- 02/01, 6 h 14 (testeur) : **ma part Windows, sans la voix de Dylan : bon**, `0558ec2a`, avec la version commune et la 12b réunies à part. Pas réunie : il manque « Contrôles sans Windows : bon » et les cinq minutes avec Dylan. Vraie fenêtre, petit modèle, voix de Windows, écho simulé.
  - **Il ne se répond plus** : calcul, heure et question, à dix fois et trois fois plus bas que la personne : 0 raté sur 16 (le même calcul ratait 6 fois sur 6 avant).
  - **« Stop », « Arrête », « Tais-toi » par-dessus sa voix**, avec l'écho, jusqu'à la moitié du volume : 11 sur 11, en 0,3 à 0,6 seconde. Dits tôt dans sa phrase : 9 sur 10. Un « Tais-toi » a été manqué une fois sur une réponse très courte, et un autre dans l'essai des bruits.
  - **La carte en appel** : dite une fois ; « Stop » refuse, même à mi-volume ; « oui, vas-y » à voix haute n'accorde rien ; un clic accepte ou refuse.
  - **Bruits** (toux, clavier, porte, souffle) quand il écoute : rien ne part. Une toux forte le coupe encore quand il parle, connu.
  - **Pas essayé** : un vrai micro, de vrais haut-parleurs, Qwen 4.
- 02/01, 6 h 40 (vérificateur) : **Contrôles sans Windows : bon**, `0558ec2a`. Pas réunie : il reste les cinq minutes avec la voix de Dylan. `pour: testeur`.
  - **Passé** (Linux) : types 0 ; style 0 erreur (3 avertissements) ; cœur 11 672 verts, 2 sautés ; bureau 3 654 verts, 14 sautés, 18 rouges, dans les 7 fichiers rouges habituels sous Linux (pas rejoués à part cette fois). Voix et Nuée seules : 283 verts.
  - **Sans la réparation** (ancien `useVoice` et `CouperLaParole`) : l'essai du calcul sur haut-parleurs est rouge.
  - **Mes cas** (sons fabriqués) : 20 reprises de ses mots (chiffres, heures, %, °C, €, décimales), 18 reconnues ; les phrases de quelqu'un restent des demandes ; seule, sa voix à un dixième ou un cinquième ne le coupe plus (avant, un cinquième le coupait) ; à la moitié et au tiers, une forte montée le coupe encore, déjà noté par le bureau.
  - **À savoir, sans bloquer** : (1) « Stop » dit nettement moins fort que d'habitude (le quart ou la moitié), dans la première seconde d'une phrase, avec un écho, n'est pas toujours entendu ; redit, il passe. (2) Au casque, un « stop » cinq fois plus bas que sa voix habituelle ne le coupe plus. (3) « 60 / 4 » relu « divisé par », ou « 2 + 2 = 4 » relu « 2 et 2 font 4 », ne sont pas reconnus comme ses mots : ils partiraient s'il se coupait. (4) Répondre « mets de la musique » à « Tu veux que je mette de la musique ? » est ignoré si la phrase ne dépasse pas la coupure.
  - **Réunion** : la part Windows (testeur, 6 h 14) est faite sur ce même commit.
