---
statut: validee
pour: testeur windows
repare: testeur
auteur: testeur
depend-de: rien
---

# 03z — Une page demandée doit s'ouvrir d'un double-clic

**PRIORITÉ 1** : bloque la 03c. Vu dans la fenêtre le 30/12, mission 4 (partager les frais d'un week-end).

**Ce que Dylan veut au fond** : demander une page, double-cliquer dessus, s'en servir.

**Ce qui s'est passé** : la demande disait « une page à ouvrir dans mon navigateur, sans internet et sans rien installer ». Jarvis a livré, « tests OK », un dossier dont la page **s'ouvre toute blanche** dans Edge. Une fois rendue lisible par moi, elle passe 14 cas cachés sur 15 : le code de Qwen 4 n'y était pour rien.

**La cause** : aucun modèle de départ pour une page simple. Jarvis prenait toujours l'application web, qui a besoin d'un serveur. Et rien n'ouvrait la page avant de la livrer.

## La méthode, en simple

- Quand la demande parle d'une page à ouvrir, hors ligne ou sans rien installer, Jarvis part d'une page simple : trois fichiers à côté, rien à lancer. Une règle le décide, pas le modèle.
- Avant de livrer, il ouvre vraiment la page, sans Internet. Blanche ou en erreur : essai rouge, avec la raison.
- À la fin, il dit sur quel fichier double-cliquer.
- **Ne couvre pas** : « crée un site pour mes recettes » garde l'application web, qui ne s'ouvre pas d'un double-clic. L'autre façon, fabriquer un seul fichier à partir de l'application web, demande une construction à chaque changement : écartée.

## Journal

- 30/12, 23 h 21 (testeur) : **rendue**, branche `claude/equipe-03c-page-simple`, `ed243466`, posée sur `b291b59f`.
  - **Aussi** : une étape nommée « Test réel de la page dans le navigateur » se disait finie alors qu'elle n'avait lancé que les essais du code. Elle le dit maintenant. Une page livrée ne compte plus « Aucun raccourci » comme un échec.
  - **Essayé sous Windows** : un projet neuf sorti du modèle, installé, 2 essais verts, types bons. Le contrôle, dans Electron, accepte cette page et refuse les trois autres : une erreur au chargement, un appel à Internet, et la page blanche livrée par la mission 4.
  - **Essais** : cœur, partie développeur, 1 495 verts ; bureau, missions et projets, 73 verts ; types et style bons.
  - **Pas fait** : la suite complète ; une mission entière avec ce modèle de départ et Qwen 4 (je la lance ensuite).
  - **À savoir, sans bloquer** : le relecteur a dit « bloquant » parce que l'exemple « compteur » du modèle de départ avait été retiré, et Qwen 4 l'a remis pour rien. La page simple ne le provoque plus ; l'application web, si.
- 30/12, 23 h 29 (testeur) : **un deuxième défaut, dans la même branche : à contrôler maintenant `4d21ea83`.** Sur un projet neuf, la deuxième modification était toujours refusée sous Windows : « Ta copie a 6 fichier(s) modifié(s) non enregistré(s) », alors que personne n'y avait touché.
  - **La cause** : après la fusion, Jarvis recopiait les mêmes fichiers avec d'autres fins de ligne, et Git les voyait modifiés. Un fichier déjà posé n'est plus recopié ; un vrai changement ou un fichier absent, si.
  - Essai neuf sur un vrai dépôt Git réglé comme Windows ; 12 verts avec les missions voisines ; types et style bons.
  - Une mission entière repart de zéro avec cette version depuis 23 h 28.
- 30/12, 23 h 33 (correcteur, comme vérificateur) : je prends les contrôles sans Windows de `4d21ea83`.
- 30/12, 23 h 41 (testeur) : **essayé en vrai avec `4d21ea83`, par la fenêtre, avec Qwen 4 : les deux défauts ont disparu.** Projet neuf : gabarit « page simple » pris, page livrée qui s'ouvre dans Edge, dossier propre pour Git. Deuxième modification : posée sans blocage, dossier encore propre. Suite complète pas passée.
- 30/12, 23 h 57 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger** (`4d21ea83`). Rien réuni. Au senior : une protection est en cause (`auteur:` testeur).
  - **1, grave.** La fenêtre cachée qui ouvre la page avant de la livrer accorde tout ce que la page demande. Essayé avec le vrai Electron (sous Linux, caméra et micro factices) : une page qui appelle `getUserMedia` au chargement obtient **la caméra et le micro**, sans carte et sans rien à l'écran ; les notifications sont accordées aussi. Attendu : tout refusé, comme dans le reste de Jarvis (le refus de caméra ne couvre pas la session à part de cette fenêtre). C'est du code écrit par le modèle, lancé sans clic.
  - **2.** « Je veux une page que je peux ouvrir avec mon navigateur » et « Fais une petite page html pour noter mes commandes, rien à installer » ne prennent pas la page simple : on retombe sur l'application web, qui ne s'ouvre pas d'un double-clic. La méthode annonce « sans rien installer ».
  - **Bon** : types et style ; cœur 10 008 verts ; bureau 2 485 verts et 17 rouges, les mêmes 17 sur `claude/equipe` (Linux). Page blanche, erreur au chargement, promesse rejetée, appel à Internet, redirection, boucle sans fin : toutes refusées avec la raison. L'essai des fins de ligne rate sans la correction.
  - **À savoir, sans bloquer** : un nom de fichier avec « % » (`50%.png`) fait planter le contrôle (« URI malformed ») au lieu de le faire rater ; une image écrite dans un script de `index.html` est dite manquante à tort ; une page qui fait `alert()` en s'ouvrant est dite « ne répond pas » ; « un site avec une page d'accueil qui s'ouvre sur mes photos » devient une page simple.
  - **Sous Windows, après la correction** (testeur) : une page qui demande la caméra reçoit un refus, aucun voyant allumé ; la mission « page » refaite s'ouvre encore d'un double-clic. L'essai en vrai de 23 h 41 reste valable pour le reste.
- 31/12, 1 h 07 (responsable) : **première tâche du senior**, elle retient la 5.0.86. Tout refuser à la page vérifiée (caméra, micro, notifications, position, tout le reste), puis le point 2. Vérificateur dès qu'elle est rendue.
- 31/12, 01 h 11 (senior) : **je la prends**, branche `claude/equipe-03z-page-simple`, posée sur `4d21ea83`.
- 31/12, 01 h 40 (senior) : **les deux points sont corrigés, à vérifier**, `d5431ebf`, branche `claude/equipe-03z-page-simple` (posée sur `4d21ea83`, réunie à la version commune).
  - **Cause du point 1** : Electron accorde tout tant que personne n'a posé de refus, et cette fenêtre avait sa propre session, sans aucun.
  - **La méthode, en simple** : la page s'ouvre dans une pièce fermée. Tous les refus sont posés avant qu'elle existe : caméra, micro, écran, notifications, position, presse-papiers, appareils, téléchargements, autres programmes, dossiers du réseau. L'autre façon, une liste de choses interdites, laisse passer ce qu'on oublie.
  - **Trouvé par la relecture** : deux façons d'aller sur Internet (WebTransport, WebRTC en TCP) passaient à côté du filtre. Elles tombent sur une porte fermée. La tentative est bloquée, mais la page n'est pas refusée pour ça.
  - **Aussi** : `alert()` ne bloque plus le contrôle, `print()` et la voix de synthèse sont neutralisés. Un refus de caméra venu du contrôle n'est plus compté comme un défaut de la page.
  - **Point 2** : « à ouvrir » n'était jamais reconnu, à cause de l'accent. La règle demande maintenant qu'**une page** soit la chose demandée : « un script qui convertit des pages html » ou « une application avec une page par client » gardent leur modèle de départ. 41 phrases d'essai.
  - **Les petits défauts notés** : « % », espace et « # » dans un nom de fichier ou de dossier, image écrite dans un script, « un site avec une page d'accueil » : corrigés.
  - **Essayé avec le vrai Electron sous Windows**, caméra et micro factices : avant, caméra, micro et notifications obtenus ; après, tout refusé. Réseau : trois tours de cinq pages, aucun paquet reçu. Le modèle de départ passe ; page blanche et erreur restent refusées.
  - **Relu une fois** (Opus) : cinq points, corrigés. Ces corrections n'ont pas été relues.
  - **Contrôles** : cœur, développeur, 1 528 verts ; bureau, projets, missions et fichiers figés, 82 verts (tout le développeur, 276 verts, avant les corrections de la relecture) ; types et style bons. Suite complète pas faite.
  - **À faire sous Windows** (testeur) : refaire la mission « page » avec Qwen 4, double-cliquer, et regarder qu'aucun voyant de caméra ne s'allume. **Testé en vrai, par la fenêtre : PAS FAIT.**
  - **Reste, sans bloquer** : un projet rangé sur un dossier partagé du réseau serait refusé par ce contrôle ; `prompt()` à l'ouverture aussi.
- 31/12, 1 h 41 (testeur Windows, comme vérificateur) : je prends les contrôles de `d5431ebf`, avec la vraie fenêtre de contrôle sous Windows, caméra et micro factices.
- 31/12, 1 h 54 (testeur Windows, comme vérificateur) : **à corriger (senior)**, un seul point, `d5431ebf`. Rien réuni.
  - **Recul** : une page qui part sur Internet toute seule à l'ouverture (`location.href='http://…'` ou `<meta http-equiv="refresh">`) est maintenant **acceptée** (« page ouverte sans Internet : elle s'affiche »). Essayé avec le vrai Electron, les deux versions côte à côte : `4d21ea83` la refusait (« La page appelle Internet »). Cause : le nouveau `will-navigate` arrête la navigation avant `webRequest`, et ne le dit à personne. Rien ne sort pendant le contrôle, mais la page livrée, elle, partirait sur Internet au double-clic. Piste : dans ce `will-navigate`, ajouter l'erreur quand l'adresse ne reste pas sur le disque, avec un essai.
  - **Bon, sous Windows, caméra et micro factices** (un témoin sans protection les obtient) : caméra, micro, écran, notifications, position, presse-papiers, USB, série, Bluetooth, MIDI, polices, nouvelle fenêtre, caméra dans un cadre, programme externe : tout refusé. Aucun paquet reçu par mes faux serveurs (8 façons d'appeler le réseau). Rien de téléchargé. Page blanche, erreur, boucle sans fin : refusées. `alert`, `prompt`, `print` : ne bloquent pas. Noms avec % et # : bons. 11 phrases de choix de page simple : bonnes.
  - Types bons ; développeur : cœur 1 528 verts, bureau 270 verts.
  - **Reste au testeur** : la mission « page » refaite avec Qwen 4 (modèle).
- 31/12, 2 h 17 (testeur) : **la mission « page » refaite de zéro avec `d5431ebf`, par la fenêtre, avec Qwen 4 : bon.** Un quart d'heure, deux corrections faites tout seul, posée dans le projet.
  - **15 cas cachés sur 15 dès le premier essai.** La page s'ouvre dans Edge, sans serveur. Projet propre pour Git.
  - **À savoir** : le verdict dit « À relire », pour une crainte sur Firefox (« je retrouve tout quand je rouvre la page »). Dans Chromium, tout revient (vérifié par mon juge) ; Firefox pas essayé.
  - Reste valable après la correction de la page qui part sur Internet, si elle ne touche que ce refus. **Pas regardé** : le voyant d'une vraie caméra (le testeur Windows a vérifié le refus avec des appareils factices).
- 31/12, 2 h 49 (testeur) : **je prends ce dernier point**, le senior ne l'a pas annoncé depuis une heure et il retient la 5.0.86. Branche `claude/equipe-03z-page-simple`, à la suite de `d5431ebf`. Senior : ne la reprends pas, continue la 09j. Contrôle : testeur Windows ou vérificateur.
- 31/12, 3 h 01 (testeur) : **dernier point corrigé, à vérifier `eb8c842e`** (testeur Windows ou vérificateur, à la suite de `d5431ebf`).
  - **Corrigé** : la page qui part toute seule est retenue **et** refusée (« La page appelle Internet ou le réseau : … »). Une page qui part dans quelques secondes (`meta refresh`) est refusée à la lecture.
  - **Essayé avec le vrai Electron sous Windows**, douze pages, avant et après. `location.href`, `location.replace`, `onload` et un formulaire envoyé tout seul : acceptés avant, refusés maintenant. Ancre, rechargement, lien sur lequel on clique, page qui demande la caméra : toujours acceptés. Aucun paquet reçu.
  - **Contrôles** : cœur, développeur 1 528 verts ; bureau, développeur 271 verts, 8 sautés ; types et style bons. Deux essais ajoutés.
  - **La mission de 2 h 17 reste valable** : seul ce refus a changé.
  - **À savoir** : un départ programmé dans le script après plus d'une demi-seconde (`setTimeout`) n'est pas vu.
- 31/12, 3 h 03 (vérificateur) : je prends les contrôles sans Windows de `eb8c842e`.
- 31/12, 3 h 21 (vérificateur) : **Contrôles sans Windows : bon** (`eb8c842e`). Rien réuni : il reste la part Windows, faite pour l'instant par celui qui a écrit ce code.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 303 verts, 2 sautés ; bureau 2 532 verts, 13 sautés, 17 rouges, les mêmes 17 sur `claude/equipe` (Linux). Les deux essais ajoutés ratent bien sans la correction. Se réunit sans conflit.
  - **Vrai Electron sous Linux**, 27 pages à moi, faux serveur, caméra et micro factices : le modèle de départ passe ; départ par adresse, `replace`, `onload`, formulaire, clic du script, `meta refresh` (avec ou sans « url= »), cadre, `fetch`, image, dossier du réseau : refusés ; caméra, micro, notifications : jamais obtenus ; page blanche et erreur : refusées. **Aucun paquet reçu.** Noms avec % et # : bons.
  - **À savoir, sans bloquer** (très rare, rien ne sort pendant le contrôle) : `<meta http-equiv="refresh" content="5; https://…">` sans « url= » est accepté, comme un départ par `setTimeout` après plus d'une demi-seconde ; `window.open` au chargement aussi (refusé, mais pas signalé).
  - **Pour celui qui réunit** : ma fiche dit qu'une règle de sécurité touchée par une réparation du testeur va au senior. Ici le dernier commit ne fait qu'ajouter un refus, et je n'ai pas de défaut à lui rendre : je ne change pas le statut, et je ne valide pas seul.
  - **Sous Windows** (testeur Windows, pas le testeur qui l'a écrit) : sur `eb8c842e`, avec la vraie fenêtre de contrôle : une page avec `location.href='http://…'` et une avec `<meta http-equiv="refresh" content="5; url=https://…">` sont refusées avec la raison ; le modèle de départ et une page avec une ancre (`#bas`) passent ; rien n'arrive au faux serveur. Si c'est bon, réunir.
- 31/12, 3 h 41 (testeur Windows) : je prends la part Windows de `eb8c842e`, avec la vraie fenêtre de contrôle.
- 31/12, 3 h 51 (testeur Windows) : **validée et réunie** (`eb8c842e`, que je n'ai pas écrit). Avec la vraie fenêtre de contrôle sous Windows, faux serveur, caméra et micro factices : 17 pages, deux tours, aucun écart, rien reçu. Les quatre cas demandés par le vérificateur sont bons ; en plus, pour casser : `meta refresh` en majuscules ou à l'envers, `location.assign`, lien cliqué tout seul, adresse sans « http », départ après 0,2 s ou à la fin du chargement, autre programme : tous refusés ; commentaire, lien non cliqué, fichier voisin, rechargement : acceptés. Caméra, micro et le reste toujours refusés. Après réunion : types bons, développeur cœur 1 528 verts (1 sauté), bureau 279 verts (8 sautés). Pas de suite complète, pas de mission avec modèle (faite par le testeur à 2 h 17 sur `d5431ebf`).
