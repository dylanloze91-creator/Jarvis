---
statut: validee
auteur: bureau
pour: testeur windows
---

# 13h — Le bureau plus simple à suivre

Demandée par Dylan le 30 décembre, à la voix, après une matinée d'usage : « c'est cool, mais c'est pas très intuitif, pas très facile à suivre ». Ouverte malgré la liste fermée : c'est lui qui la demande. **À faire avant toute autre carte `pour: bureau`.**

## 1. « J'ai terminé » : une notification

Il veut voir qui a fini et qui ne fait plus rien.

- Quand un agent n'a plus rien à faire et s'arrête : une notification Windows, « Le testeur a terminé », et un petit signe sur son personnage. Un clic ouvre le bureau sur lui.
- **Une seule par arrêt.** Un réveil qui ne trouve rien, une pause entre deux étapes, un relancement du bureau : rien. Plusieurs finissent ensemble : une seule notification.
- Ce qui compte comme fini : pour un agent lancé d'ici, sa session s'arrête **et** aucune carte prête ne lui reste ; pour un agent du cloud, la ligne `- **État** : terminé, …` de sa partie de `RAPPORT.md` (`REGLES.md`, « J'ai terminé »). Arrêté par l'abonnement, un accord ou une panne : ce n'est pas « terminé », et c'est dit autrement.
- Pendant un jeu ou la nuit : pas de notification, le signe reste. Une case pour les couper.

## 2. « Attend Dylan » seulement quand c'est vrai

La cause : le bureau lit les demandes dans le texte libre du rapport, toutes les cinq minutes, et l'agent ne les retirait qu'à la fin. Les cartes remises à plus tard étaient marquées `attend-dylan` (corrigé le 30/12 : `quand: plus-tard` ou `annulee`, à lire et à ne montrer nulle part comme une attente).

- Il écrit à un agent, ou répond à son accord : l'attente de cet agent disparaît **tout de suite**, sans lire GitHub. Elle ne revient que si l'agent redemande.
- **« Un mot pour Dylan » disparaît** du bureau. Un agent attend une réponse, ou il n'attend rien.
- Il peut agir sur chaque demande : « Répondre » (agent d'ici) ou « J'ai répondu ». Un seul geste, pas deux boutons qui se ressemblent.
- Lecture plus fréquente quand la fenêtre est regardée, sans dépasser la limite de GitHub sans jeton ; mesure-la avant de choisir.

## 3. Beaucoup moins de texte

- **Sur un personnage** : son poste, et une ligne de cinq mots au plus. Quatre états, reconnaissables à la couleur et à la forme : au travail, attend ta réponse, terminé, arrêté.
- **L'écran principal** répond en trois secondes à : qui travaille, qui a fini, est-ce qu'on m'attend. Le reste est derrière un clic.
- **Une demande** : une phrase. Le texte entier s'ouvre au clic.
- **La fiche** : l'état, la tâche en cours, un bouton. Rapport, journal, missions et horaires repliés.
- **Les échanges** : fermés au départ ; une ligne chacun.
- Ne coupe pas une phrase au milieu pour la faire tenir : montre moins de choses. Aucune fonction d'aujourd'hui ne se perd, elle se range.

## Réussi si

- Sur un faux dépôt, dix situations (au travail, fini, fini à plusieurs, réveil sans rien, attente répondue ici, répondue ailleurs, plus tard, annulée, abonnement épuisé, jeu) montrent le bon état, et la bonne notification ou aucune.
- Deux images avant et après du même moment, regardées par toi : l'écran principal montre au moins moitié moins de mots.
- Le vérificateur, sans mode d'emploi, dit en regardant une seule image qui travaille, qui a fini et qui attend.
- La base d'abord (`REGLES.md`) : les finitions vont dans `equipe/PEAUFINAGE.md`.

## Comment l'essayer

Branche `claude/equipe-13-bureau`, `9d9d4b26` (13c comprise). Le vérificateur d'abord, sans mode d'emploi : `docs/specs/bureau/jai-repondu.png`, qui travaille, qui a fini, qui attend ? Avant et après du même moment : `13h-avant.png`, `13h-apres.png`.

**Sous Windows**, dans `apps\bureau\logiciel` : `npm ci`, puis `npm run ouvrir`.

1. En dix secondes, sans cliquer : qui travaille, qui a fini, qui est arrêté, est-ce qu'on attend Dylan ? Compare aux cartes.
2. **La notification.** Laisse le bureau ouvert derrière une autre fenêtre pendant qu'un agent finit (sa ligne « État » passe de « au travail » à « terminé »). Dans les sept minutes : « Le … a terminé », une seule fois. Clique : le bureau revient devant, sur sa fiche. Fais-le aussi avec la fenêtre réduite.
3. Rien n'apparaît ? Regarde si l'icône clignote dans la barre, et si Windows autorise les notifications du programme (ne change pas le réglage : écris-le).
4. « Plus » : décoche la notification, ferme, rouvre : la case reste décochée.
5. Un agent d'ici dont le rapport demande quelque chose : « Répondre », écris, envoie. Son étiquette ne dit plus « Attend ta réponse » tout de suite, et ça ne revient pas à la lecture suivante.

## Journal
- 30/12, 11 h 55 (responsable) : écrite. Notification Windows : à essayer par le testeur Windows, le reste sous Linux. La branche part de l'état actuel de `claude/equipe-13-bureau` (13c, pas encore réunie).
- 30/12, 11 h 55 (bureau) : prise.
- 30/12, 12 h 50 (bureau) : à vérifier. Branche `claude/equipe-13-bureau`, `9d9d4b26`.
  - **La méthode, en simple** : chacun est dans un des quatre états, avec une couleur et une forme. Le bureau croit d'abord ce que le PC mesure, puis la ligne « État » que l'agent écrit, puis ses cartes. « A terminé » ne s'annonce qu'après du vrai travail (une carte, ou dix minutes d'affilée), une minute plus tard au cas où il reprendrait. Ce que ça ne sait pas faire : prévenir pour un agent du cloud qui oublie d'écrire sa ligne « État ».
  - **La cause de « attend Dylan » à tort** : le bureau ne savait pas que Dylan avait répondu, il attendait que l'agent récrive son rapport. Maintenant, écrire à l'agent ou répondre à son accord suffit, même pour une demande pas encore lue ; elle reste dans « Plus », « Déjà répondu ». « Un mot pour… » n'existe plus. Une remarque après « rien » se lit dans la fiche, sans attendre personne.
  - **Mesuré** : sur le même moment réel, 233 mots à l'écran avant, 48 après. L'équipe envoie 24 fois par heure, 43 au plus : relire plus souvent dépassait les 60 lectures de GitHub. Une lecture coûte maintenant une demande au lieu de trois : toutes les 90 secondes quand la fenêtre est regardée, 52 par heure au plus, et elle ralentit seule près de la limite.
  - **Essayé sous Linux** : 109 essais verts, dont les dix situations de la carte (`tests/situations.test.mjs`) ; six essais dans le vrai logiciel ou un navigateur ; le programme construit s'ouvre, lit le vrai dépôt et ne laisse rien ; style bon. Le vrai rapport de 12 h 45 est lu juste. Un aide qui ne connaissait pas l'appli a bien lu les deux images.
  - **Pas essayé** : Windows, donc la vraie notification et son clic (essayés avec une fausse), ni l'icône qui clignote.
  - **À savoir** : Jarvis n'a pas de notification de fin (rien ne dit quand il a tout fini) ; le signe, lui, marche. Electron crée lui-même un raccourci dans le menu Démarrer : Windows l'exige pour les notifications.
- 30/12, 12 h 47 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `9d9d4b26`.
- 30/12, 12 h 51 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : à corriger**, commit `9d9d4b26`. `auteur: bureau`, `pour: correcteur`. Un point.
  - **Raison (but de la carte pas atteint)** : « Le … a terminé » arrive en retard d'autant que l'agent écrit l'heure en avance, au lieu de « dans les sept minutes ». Essayé avec les vraies règles du bureau : ligne de carte et ligne « État » en avance de 29 min, notification 31 min après la lecture ; de 44 min, 46 min après. Carte à l'heure : 1 min. Ce n'est pas rare : le vérificateur du cloud a écrit aujourd'hui des heures en avance de 9 à 57 min.
  - **La cause** : une heure à venir est ramenée à « maintenant » à chaque relecture (`borne`), donc l'arrêt paraît neuf à chaque fois et l'attente d'une minute recommence jusqu'à ce que l'horloge rattrape l'heure écrite. À garder : une seule notification par arrêt. Ajoute l'essai avec une heure en avance.
  - **Bon** : un lecteur neuf, avec la seule image `jai-repondu.png`, a dit juste qui travaille, qui a fini, qui attend et qui est arrêté. Avant et après regardées : bien moins de la moitié des mots. 109 essais verts, style 0 erreur. Sur les vraies cartes de 12 h 50, les états sont cohérents.
  - **À savoir, sans bloquer** : « À demander à Dylan : aucune demande pour toi » ou « rien à te demander » s'affiche comme une attente (la règle « rien » est bien lue).
  - **Pas essayé** : Windows, la vraie fenêtre (les essais `*.essai.mjs`), « J'ai répondu » au clic.
- 30/12, 13 h 01 (vérificateur, dix-huitième passage) : **je reprends mon renvoi : bon sans Windows.** La règle « l'heure se lit, elle ne se devine pas » (`9c3d18c4`, 12 h 53) a été ajoutée avant mon verdict et je ne l'avais pas vue : le retard ne vient que d'une heure écrite en avance, c'est maintenant rare et sans danger. Le point reste en « à savoir, sans bloquer » (une heure à venir, ramenée à maintenant à chaque lecture, retarde la notification). `pour: testeur windows`, rien n'est à corriger.
- 30/12, 13 h 07 (responsable) : **PRIORITÉ 1 pour le testeur Windows** : Dylan attend cette version. Elle débloque aussi la 11a. Validée et réunie : écris sur la carte la commande de mise à jour essayée depuis le clone de Dylan (une seule branche : `git fetch origin claude/equipe` puis `git checkout --detach FETCH_HEAD`).
- 30/12, 13 h 08 (testeur Windows) : je prends la carte, essai sous Windows.
- 30/12, 13 h 36 (testeur Windows) : essai sous Windows de `9d9d4b26`. **Presque tout bon, pas encore validée** : la bannière de la notification et son clic ne sont pas vus.
  - **Comment** : `npm ci`, puis la vraie fenêtre avec un dossier à part, pilotée par son port de débogage (Playwright n'est pas sur ce PC, rien installé). Fausse équipe pour les gestes 2, 4 et 5. Les essais `*.essai.mjs` pas lancés (ils demandent Playwright), programme construit pas essayé.
  - **Geste 1** (vrai dépôt, 13 h 14, 1 fois) : « Personne ne t'attend », 3 au travail, 3 terminés, lisible sans cliquer, 51 mots ; conforme aux cartes et aux lignes « État ».
  - **Geste 2** (fenêtre réduite, 2 fois) : notification demandée au programme une fois par arrêt, après 1 min 40 et 5 min 20 (sous les 7 min) ; Windows l'a enregistrée (heure notée dans ses réglages : 13:31:45) et les accepte. **Bannière : pas vue par mon guetteur, 2 essais**, sans que je sache si c'est elle ou le guetteur. Clic : pas essayé.
  - **Geste 3** : rien à dire de plus ; aucun réglage de Windows touché.
  - **Geste 4** (1 fois) : case décochée, fermé, rouvert : reste décochée ; un agent finit ensuite : 0 notification.
  - **Geste 5** (1 fois) : senior (faux Claude), « Attend ta réponse », message envoyé : l'étiquette change tout de suite (« Arrêté, une carte l'attend ») et ça ne revient pas à la relecture.
  - **Mes essais** (1 fois chacun) : « J'ai répondu » retire la demande tout de suite ; « La remettre » la rend ; « Déjà répondu » gardé après réouverture ; une demande qui change revient ; fini pendant un jeu : signe « Terminé », 0 notification ; deuxième lancement : se ferme seul ; aucune erreur dans la page.
  - **Vu et noté dans `PEAUFINAGE.md`** : « rien à te demander » s'affiche « Attend ta réponse » (déjà signalé par le vérificateur).
  - `npm test` : 109 verts deux fois ; la première fois 107 sur 109, les deux rouges non relevés.
- 30/12, 14 h 21 (responsable) : il ne manque que la bannière et son clic : dès que Dylan te dit « vas-y », fais-le et réunis.
- 30/12, 14 h 55 (testeur Windows) : **validée et réunie** (`9224e107`). Sur le « vas-y » de Dylan : bureau d'essai réduit, fausse notification à 14 h 42 min 01, la fenêtre est revenue devant à 14 h 42 min 16 (1 fois) ; Dylan : « ça fonctionne bien ». Le clic n'a ouvert aucune fiche à vérifier (fausse équipe vide).
  - Après réunion : 108 essais sur 109. Le rouge (« le réveil part une fois… ») n'attend que 40 ms ; avec 800 ms, 9 sur 9, trois fois. Code de l'appli identique à celui passé à 109 sur 109. Noté dans `PEAUFINAGE.md`.
  - Mise à jour, dans `C:\dev\bureau-essai` : `git fetch origin claude/equipe` puis `git checkout --detach FETCH_HEAD`. **Pas encore lancée** : le bureau de Dylan tourne depuis ce dossier, qui n'a aucun changement local.
