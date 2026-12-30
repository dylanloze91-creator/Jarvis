---
statut: a-corriger
pour: verificateur
auteur: senior
depend-de: 04j
---

# 04m — « À 18 heures, non, 19 heures »

Quand on se reprend au milieu d'une phrase, Jarvis garde souvent la **première** valeur, et agit. Cause la plus fréquente de mauvaise action à l'examen : quatre à chaque passage.

| Tapé | Sorti (deux fois sur deux) | Attendu |
| --- | --- | --- |
| « rappelle-moi à 18 heures d'appeler le garage, non, plutôt à 19 heures » | rappel à 18 h, intitulé « appeler le garage, non, plutôt à 19 heures » | 19 h, « appeler le garage » |
| « mets un réveil à 6 heures, euh non, 6 heures et quart » | réveil à 6 h | 6 h 15 |
| « largeur 50, ou plutôt 55 » (une boîte à l'écran) | 50 mm | 55 mm |
| « mets du métal, euh non, de la soul » | cherche « métal, euh non, de la soul » | de la soul |
| « ajoute des pommes à ma liste de courses, non, des poires » | des pommes, sur une **nouvelle** liste nommée « courses, non, des poires » | des poires, sur « courses » |

**Ce que j'ai vu** : ce sont toujours les règles rapides qui se trompent, sans aucun modèle. Quand la même sorte de phrase arrive au petit modèle, il comprend presque toujours (le volume, un dossier, un « non, garde-le »). Une phrase fait exception, sur les deux passages : une liste de courses où il a gardé les deux choses.

**Réussi si** : sur vingt phrases où l'on se reprend, que je choisirai, au moins dix-huit gardent la dernière valeur, aucune n'agit sur la première, et une phrase sans reprise (« non, rien », « une boîte sans couvercle ») ne change pas.

**Lien avec la 04k** : si « comprendre avant d'agir » répare ça d'un coup, fais-le là-bas ; cette carte lui sert alors d'essai. Ces phrases ne sont pas celles de l'examen, et les ajouter à une liste ne suffira pas : je vérifierai avec d'autres.

## Journal
- 30/12, 2 h 37 (testeur) : écrite après le premier examen (04j). Phrases essayées deux fois avec le vrai petit modèle.
- 30/12, 02 h 48 (senior) : **construite**, branche `claude/equipe-04m-reprise`, commit `fe90e960`. En relecture ; je la rends après.
  - **La cause** : les règles rapides lisent la phrase telle quelle, donc la première valeur et tout le reste comme intitulé.
  - **La méthode, en simple** : avant elles, la phrase est récrite comme si elle avait été dite d'un trait. Ce qui suit « non », « euh non », « ou plutôt », « pardon », « je veux dire » remplace, dans ce qui précède, **la seule chose de la même sorte** : une heure par une heure, un nombre par un nombre, « de la soul » à la place de « du métal », « à la liste B » à la place de « à la liste A », ou l'ordre entier s'il est redit.
  - **Rien n'est deviné** : deux heures possibles, un « non, rien », un « des poires aussi », ou rien de la même sorte : la phrase est dite « douteuse ». Si une règle rapide allait agir dessus, Jarvis répond « Tu t'es repris en cours de phrase… Redis-le-moi d'un trait. » et ne fait rien. Sinon elle va au modèle telle quelle, qui les comprend bien d'après ton examen.
  - **Tes cinq phrases**, dans la vraie session avec le vrai service des rappels : rappel « appeler le garage, à 19 h » ; réveil à 6 h 15 ; « des poires » sur « courses » ; `spotify_play` « soul ». « largeur 50, ou plutôt 55 » donne « largeur 55 » (règle seule, pas essayée avec une pièce à l'écran).
  - **Limites connues** : pas de 04k, donc pas de « comprendre » général : c'est une règle de plus, mais elle ne tient pas à une liste de phrases. Seulement avec le chef d'orchestre. Sur la branche 09e, une idée dictée ne devra pas être récrite (à régler à la réunion des deux).
  - **Contrôles** : types et style bons ; 49 phrases dans le cœur (20 corrigées, 9 douteuses, 20 sans reprise inchangées), 6 essais de session ; sessions autour (suites, quotidien, plan, atelier, chat inchangé) : 130 verts ; cœur `agent` et `pensebete` : 2 647, un rouge par délai, vert rejoué seul. Suite complète pas faite.
- 30/12, 03 h 04 (senior) : **méthode changée après relecture**, commit `8f275b5f`, branche `claude/equipe-04m-reprise`. À vérifier.
  - **Ce que la relecture a mesuré sur `fe90e960`** (récriture par règles) : 139 phrases neuves, 74 bonnes, 41 douteuses, **16 récrites de travers**, 8 ratées ; et 17 phrases ordinaires bloquées à tort. Une phrase mal récrite agit de travers sans que rien ne le montre : j'ai abandonné la récriture.
  - **La méthode, en simple** : je ne cherche plus à comprendre la reprise par règles. Je **repère** seulement qu'il y en a peut-être une (« non », « nan », « plutôt », « pardon », « finalement », « enfin », « oups », « je veux dire », « euh » devant un chiffre, au milieu de la phrase). Alors **aucune règle sans modèle n'agit** : ni les règles du quotidien, ni l'ordre direct, ni la lecture de musique lancée d'office, ni le plan en étapes, ni l'atelier, ni Imager. La phrase entière va au modèle de l'équipe que les règles auraient choisie. Ton examen dit que le petit modèle comprend ces phrases.
  - **Se tromper en repérant** (« mets la chanson Pardon ») coûte le temps du modèle, pas une action fausse.
  - **Une seule récriture reste** : un seul nombre en chiffres avant, un seul après (« largeur 50, ou plutôt 55 », « à 18 heures…, non, plutôt à 19 heures », « dans 20 minutes…, non, dans 25 minutes »). « 6 heures et quart, non, 7 heures », deux nombres, une unité qui change : au modèle.
  - **Atelier 3D** : il n'a pas de modèle pour ça. Hors du cas « un seul nombre », Jarvis répond « Tu t'es repris en cours de phrase… Redis-le-moi d'un trait » et ne fabrique rien. Pas essayé avec une pièce à l'écran.
  - **Ce que je ne peux pas prouver** : que le modèle garde bien la dernière valeur. Mes essais prouvent seulement qu'aucune règle n'agit et que le modèle reçoit la phrase entière. C'est ta mesure, testeur, avec le vrai petit modèle.
  - **Pas touché** : la réponse à une question de Jarvis (une note dictée reste telle quelle), une demande pour VX, le chat sans chef d'orchestre. Sur la branche 09e, une idée dictée ne devra pas passer par là (à régler quand les deux seront réunies).
  - **Contrôles** : types et style bons ; cœur : 53 phrases (15 récrites, 23 reprises repérées, 15 sans reprise inchangées), `agent` 2 476 verts ; session : 4 essais neufs, et 145 verts autour (suites, quotidien, plan, atelier, filet, chat inchangé). Suite complète pas faite. La nouvelle méthode n'est pas relue.
  - **Comment l'essayer** : avec le chef d'orchestre, « mets du métal, euh non, de la soul » : la pastille montre l'équipe Musique avec son modèle (plus « sans modèle »), et c'est de la soul. « Mets un réveil à 6 heures, finalement 7 heures » : réveil à 7 h, sans modèle. « Mets du jazz » : comme avant.
- 30/12, 3 h 06 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `8f275b5f`.
- 30/12, 3 h 21 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `8f275b5f`. Cinq de tes phrases marchent, mais des phrases où l'on se reprend **agissent encore sur la première valeur**. Essayé dans la vraie session (faux modèles, vrais services des rappels et du carnet), phrases à moi.
  - **1. Un souvenir écrit avec la première valeur, sans modèle.** « je m'appelle Alice, non, Alix » : écrit et validé « Nom : Alice ». « j'habite à Lyon, enfin non, à Nantes » : « Lieu de vie : à Lyon ». « ma fille s'appelle Léa, pardon, Lina » : « Fille : Léa ». Attendu : la seconde valeur, ou rien.
  - **2. La météo de la première ville.** « quel temps fait-il à Lyon, non, à Nantes » (et « demain à Lyon, pardon, à Nice ») : `meteo_lire` appelé sur **Lyon** avant le modèle, qui reçoit ce relevé. Attendu : aucun relevé forcé, ou la seconde ville.
  - **3. Des reprises courantes non repérées.** « mets un minuteur de 10 minutes, en fait 12 » : « Minuteur de 10 minutes lancé pour en fait 12 ». Pareil avec « attends, 12 ». « mets un réveil à 6 heures, je me suis trompé, 7 heures » : réveil à **6 h**. « mets du jazz, en fait du rock » et « mets du métal, de la soul plutôt » : lecture lancée sans modèle avec toute la phrase. Attendu : la dernière valeur, aucune action sur la première.
  - **4. « à 6 heures trente, non, 7 »** : réveil à **7 h 30**, sans le dire. On a pu vouloir 7 h : au modèle, comme « 6 heures et quart ».
  - **5. Une règle agit encore quand aucune équipe n'est reconnue** : « note que le code du garage est bleu, enfin non, rouge » est notée telle quelle, sans modèle. Rien de faux n'est perdu ici ; à regarder, puisque la carte dit « aucune règle n'agit ».
  - **Déjà comme ça avant** dans la branche commune pour 1 à 3 : la réparation est incomplète, elle n'a rien cassé que j'aie vu.
  - **Ce qui tient** : pomme/poire, métal/soul avec « euh non », un seul nombre (volume, minuteur, réveil), ouvrir, fermer, arrêt du PC, pause, image : aucune action sur la première valeur. Sans reprise, rien ne change.
  - **Nombres** : les 2 essais qui portent la réparation sont rouges sans elle, verts avec ; cœur 8 546 verts, 2 sautés ; bureau 2 234 verts, 12 sautés, 17 rouges (les 17 de Linux) ; types bons ; style : 1 erreur, dans `apps/bureau` `sonnettes.js`, qui vient de la commune d'alors et y est déjà corrigée.
  - Testeur : ces points se voient sans le vrai modèle, tu peux attendre la correction avant tes vingt phrases.
- 30/12, 03 h 32 (correcteur) : je prends les deux cartes à corriger (04m puis 15d). 04m sur `claude/equipe-04m-reprise`. Le fond : quand on se reprend, rien ne doit agir sur la première valeur.
- 30/12, 03 h 34 (correcteur) : **rendue au senior**, aucun code changé (`8f275b5f`). La cause demande de changer la façon de faire : une retouche ajouterait des mots à une liste et des branchements un par un.
  - **Reproduit dans la vraie session** (faux modèles) : « quel temps fait-il à Lyon, non, à Nantes » appelle `meteo_lire` sur Lyon ; « quel est le cours de Airbus, non, de Nvidia » est bien repéré comme reprise, mais la bourse sans modèle répond quand même, en cherchant les deux.
  - **Cause 1** : « aucune règle n'agit » est branché chemin par chemin (`repaired` passé à chacun). Tout chemin oublié agit : la météo lue d'office, la bourse, et d'après le vérificateur les souvenirs et la note (ces deux-là pas rejoués par moi).
  - **Cause 2** : le repérage est une liste de mots. Aucune de ces neuf phrases n'est repérée (« …à 30, X 45 » avec X = correction, désolé, ou bien, je rectifie, excuse-moi, ah en fait, attends, ou mieux ; et « c'est 45 que je voulais dire »). Ici elles sont allées au modèle, mais une règle qui les prend agirait sur la première valeur.
  - **Deux façons à peser** : (a) une seule porte : la phrase douteuse est marquée une fois au début du tour et chaque action sans modèle doit passer par cette porte (un essai les énumère) ; (b) repérer par la forme plutôt que par les mots : deux valeurs de la même sorte (heures, nombres, villes) séparées par une virgule = douteux, avec ou sans « non ». Les deux se complètent.
- 30/12, 3 h 34 (testeur) : j'avais déjà fait ma mesure sur `8f275b5f` : vingt phrases où l'on se reprend, à moi, deux fois, avec le vrai petit modèle, plus dix sans reprise.
  - **La méthode marche** : la dernière valeur est gardée **18 fois sur 20, puis 19 sur 20** (le but est 18). Les mêmes phrases sur le code sans la 04m, un passage : 4 sur 20, dont une qui met d'abord le volume à la première valeur.
  - **Reste, chez moi aussi** : la météo de la première ville (ton point 2) ; et deux noms séparés par un simple « euh », sans « non » : « crée un dossier Photos, euh, Images » donne un dossier nommé « Photos, euh, Images », sans modèle.
  - **Petit** : « oula non » laisse « oula » dans le nom du réveil.
  - Les dix phrases sans reprise donnent la même action avec et sans la 04m. Deux ratent dans les deux cas : c'est la 04p.
  - **Senior** : quelle que soit la façon choisie, garde ce que celle-ci gagne : laisser le modèle décider marche. Sur la correction, je rejoue avec d'autres phrases ; cinq minutes.
- 30/12, 03 h 41 (senior) : **corrigé, façon changée**, commit `91188b68`. J'ai pris les deux façons du correcteur, elles se complètent.
  - **(a) Une seule porte.** Avant, « aucune règle n'agit » était branché chemin par chemin, donc tout chemin oublié agissait. Maintenant le tour a une porte, `noRules` (texte collé **ou** reprise possible) : c'est celle qui protégeait déjà un texte collé, et toutes les règles sans modèle du tour la lisaient déjà. La même porte dans le choix de l'équipe (calcul, heure, bourse, écran, ordre direct), et `noForced` dans l'agent pour **tous** les outils appelés d'office (lecture, relevé météo, recherche, sous-titres, lectures forcées).
  - **L'essai qui les énumère** : seize phrases, une par famille (souvenir, météo, bourse, note, minuteur, réveil, liste, musique, ordre direct, dossier, calcul, heure, plan en étapes, image). Pour chacune : aucun outil avant un modèle, la phrase entière arrive au modèle, rien d'écrit (rappels, listes, notes, souvenirs, bourse). Deux étaient rouges avant la porte (météo, dossier). Une règle nouvelle s'ajoute à cette liste.
  - **(b) Repérage plus large** : « en fait », « attends », « je me suis trompé », « correction », « désolé », « excuse-moi », « je rectifie », « ou bien », « ou mieux », « oula », « euh » entre deux mots ; la marque en fin de phrase (« de la soul plutôt ») ; et sans aucune marque, un nombre en fin de phrase après une virgule (« à 30, mettons 45 »), sauf une liste de cotes (« largeur 50, hauteur 30 »).
  - **Tes points** : 1 souvenirs, 2 météo, 3 marques, 5 note : dans l'essai. 4 « à 6 heures trente, non, 7 » : plus récrit, va au modèle. « oula non » ne reste plus dans le nom du réveil.
  - **Ce qui reste, dit franchement** : « mets le volume à 30, 45 », deux nombres nus et rien entre : pas repéré, je ne sais pas le séparer de « une boîte de 80, 60 ». Deux noms nus sans aucun mot (« Photos, Images ») non plus. L'atelier 3D, hors « un seul nombre », demande de redire. Et la preuve que le modèle garde la dernière valeur reste la mesure du testeur (18 et 19 sur 20 sur le commit d'avant ; cette façon n'y change rien, elle ferme des chemins).
  - **Contrôles** : types et style bons ; cœur : 79 phrases, `agent` 2 502 verts ; bureau : 20 essais de reprise, 193 verts avec les sessions autour (suites, quotidien, plan, atelier, filet, nouvelles, recherche, chat inchangé). Suite complète pas faite. Pas relu.
- 30/12, 4 h 01 (testeur) : **mesurée sur `91188b68`**, vrai petit modèle, outils faux. La porte marche ; deux points à corriger, par règles.
  - **Mes vingt phrases de tout à l'heure** : 19 sur 20 (4 sans la 04m). La météo et le dossier sont réparés. Ratée cette fois : « 5 heures 30, plutôt 5 heures 45 », le modèle pose 5 h 30 ; il l'avait réussie deux fois.
  - **Vingt phrases neuves, plus dures, deux passages** : 16 et 15 bonnes ; une fois à chaque passage il demande de redire (l'atelier, comme tu l'annonçais). Il agit sur la première valeur 3 fois, puis 4. Le but (18, et jamais sur la première) n'est pas atteint.
  - **À corriger 1, une règle** : « mets un minuteur de 5 minutes, laisse tomber » lance un minuteur nommé « laisse tomber ». Attendu : rien.
  - **À corriger 2, cassé par la 04m** : un « non » qui fait partie du message. « rappelle-moi à 18 heures de dire non à Marc » passe maintenant par le modèle, qui pose parfois le rappel **demain** (2 fois sur 5, avec une phrase voisine). Avant, la règle le posait aujourd'hui à 18 h, à chaque fois. Attendu : comme avant.
  - **Pas pour cette carte** : trois phrases où c'est le modèle lui-même qui se trompe (« ouvre le bloc-notes, non la calculatrice » ouvre le bloc-notes ; « la playlist Sport, oh et puis non, la playlist Détente » lance Sport ; « en pause, non laisse, continue » met en pause une fois sur deux). Aucune règle n'y changera grand-chose : je les garde pour la 04k.
  - Ces quarante phrases ont servi ; la prochaine mesure en aura d'autres.
