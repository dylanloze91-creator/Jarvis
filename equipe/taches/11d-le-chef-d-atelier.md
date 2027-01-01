---
statut: validee
code: pret
controle: bon
repare: correcteur
pour: testeur
auteur: bureau
depend-de: 11b, 11c, 13
---

# 11d — Le chef d'atelier : voir quand l'équipe est bloquée

Oui de Dylan le 29 décembre, à faire **à son tour, dans la suite des tâches** : après le bureau (13), VX (09j), 11a, 11b et 11c, avant la 14. Ne rien désorganiser maintenant.

Personne ne remarque aujourd'hui qu'un agent s'est arrêté ou qu'une tâche traîne. Ce rôle le fait, en s'appuyant sur la lecture de la 11c.

- **Repérer, sans modèle** : un agent sans envoi depuis plus d'une heure et demie alors qu'une tâche l'attend ; une carte `en-cours` ou `a-verifier` depuis trop longtemps ; une carte renvoyée trois fois ; deux cartes qui s'attendent l'une l'autre ; l'apprenti sans mission alors que la carte graphique est libre ; une question pour Dylan sans réponse.
- **Dire, avec Jarvis** : une phrase, qui est bloqué et ce qui l'attend. Dans le topo d'abord ; en notification seulement si toute l'équipe est arrêtée. Une fois par blocage.
- **Agir, très peu** : relancer un agent **arrêté** par le lanceur de la carte 01, qui ne touche jamais à un agent en route. Changer l'ordre, les rôles ou une carte reste au chat, avec Dylan.
- **Son personnage** : il apparaît dans le bureau de l'équipe (carte 13) et va se placer devant l'agent bloqué ; ce qu'on voit est toujours un vrai blocage.
- **Léger** : une lecture du dépôt public aux heures du topo, et une entre deux. Pas de programme qui surveille le PC : Dylan n'en veut pas.

**Réussi si** : dix situations inventées (agent arrêté, quota vide, tâche longue mais normale, attente croisée…) sont bien reconnues, sans fausse alerte sur un travail long.

## Comment l'essayer

**Le bureau 3D** (`apps/bureau/logiciel`, `npm run ouvrir`) :
1. Le chef d'atelier est à son bureau : « Rien n'est bloqué ». S'il y a un vrai blocage, il se lève, va devant la personne et y reste.
2. Clique sur lui : la liste de ce qui bloque, en phrases.
3. Pendant une réunion à la table, il attend qu'elle finisse avant de traverser la pièce.

**Le topo** (Jarvis d'essai, topo allumé, faux ntfy ou ton téléphone) :
4. Un blocage est là : le topo porte une ligne « Bloqué : … ». Le topo d'après ne la redit pas.
5. Le fichier déposé pour le testeur porte une `note` : cette ligne vient du code, elle se compare aux cartes.
6. `userData/initiative/atelier.json` : ce qui est déjà dit.

**Relancer** reste éteint. Pour l'essayer sans risque : `"relancer": true` dans `initiative` d'un Jarvis d'essai, et un faux `%LOCALAPPDATA%\JarvisEquipe\lancer.ps1`.

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Le repérage et la phrase d'abord. **Relancer un agent** : écris-le, mais laisse-le éteint ; Dylan décidera de l'allumer.
- 30/12, 23 h 49 (bureau) : prise. Branche `claude/equipe-11d-chef-atelier`, partie de la 11b (code prêt). Le but, compris ainsi : que personne n'ait à surveiller l'équipe. Si quelqu'un est arrêté alors que du travail l'attend, Dylan l'apprend par une phrase, une fois ; un travail long ne le dérange jamais.
- 31/12, 0 h 18 (bureau) : **rangée, code prêt**. Branche `claude/equipe-11d-chef-atelier`, `f67896dd`, partie de la 11b (code prêt). Comment ça marche, en simple :
  - **Repérer**, sans modèle : tes six cas, plus « toute l'équipe est arrêtée ». Un travail long n'est jamais un blocage : du code envoyé, une ligne écrite ou « au travail » depuis moins de deux heures et quart suffisent. Si GitHub ne donne pas la liste des envois, personne n'est dit silencieux.
  - **Dire** : une phrase dans le topo, une fois par blocage, trois au plus à la fois. Une notification à part seulement si toute l'équipe est arrêtée. Une lecture aux heures du topo, une entre deux.
  - **Son personnage** : cheveux gris, haut jaune. Il va devant celui qui est vraiment bloqué, et l'étiquette de cette personne le dit aussi. Images : `docs/specs/bureau/chef.png` et `chef-fiche.png` (situation inventée).
  - **Relancer un agent** : écrit, éteint, sans aucune case pour l'allumer. Dylan décidera.
  - **Vérifié sur vos vraies cartes** : rejouées toutes les demi-heures depuis le 28 décembre, 26 phrases en deux jours et demi, dont les vraies cartes renvoyées trois fois. Aucune sur un agent en plein travail.
  - Essais : dix situations inventées et cinq pièges, les mêmes pour Jarvis et pour le bureau 3D. Cœur 10 139 bons, un raté réparé depuis (la carte des réglages) ; bureau de Jarvis 2 509 bons, plus les 17 ratés connus sous Linux ; logiciel du bureau 127 bons. Relue deux fois par un relecteur ; les trois derniers défauts (jusqu'à `f67896dd`) sont réparés, avec leurs essais, et toute la suite est repassée avec la 15c.
  - **Pas essayé** : Windows, le vrai ntfy, le lanceur, `nvidia-smi`. **Limites** : le bureau 3D ne voit pas la pause dite à Jarvis, et ne dit pas l'apprenti sans mission (le topo, si).
- 31/12, 2 h 58 (correcteur, comme vérificateur) : je prends les contrôles d’avance de `f67896dd`.
- 31/12, 3 h 18 (correcteur, comme vérificateur) : **Contrôles d'avance : à corriger**, commit `f67896dd`. Une chose. **Les renvois du testeur ne sont pas comptés** quand il les écrit comme d'habitude : « essai en vrai : à corriger », « sous Windows : à corriger », « relecture de …, à corriger », « pas validée, à corriger ». Essayé : trois renvois ainsi, avec une reprise du senior entre chaque, donnent 0 et aucun « Bloqué » ; les mêmes écrits « à corriger » donnent 3. Sur les vraies cartes d'aujourd'hui, rien ne change de côté du seuil (la 04l : 8 comptés, 10 en vrai). Même règle à corriger dans le bureau 3D (`genre`, qui ne le rattrape que par le changement de statut). Le reste tient : cœur 10 142 verts, bureau de Jarvis 2 509 plus les 17 rouges connus, bureau 3D 127, types et style sans erreur ; rejoué sur les vraies cartes à +0, 2, 4, 8, 13 et 24 h, phrases justes. Petit, sans bloquer : si la lecture de `REGLES.md` rate, l'« ARRÊT » n'est pas vu. Pas essayé : Windows, vrai ntfy, lanceur, `nvidia-smi`, l'accès à la liste des envois sans jeton.
- 31/12, 3 h 18 (correcteur) : je prends la réparation (renvois du testeur non comptés), sur la branche de la carte.
- 31/12, 3 h 25 (correcteur) : **réparé**, commit `ba78a73d` sur `claude/equipe-11d-chef-atelier`. Le verdict du testeur est maintenant compté quand il vient après ce qu'il a essayé, dans Jarvis et dans le bureau 3D ; « les cartes à corriger » ou « validée, avec un défaut à corriger » ne comptent toujours pas. Essais rouges avant, verts après : cœur 10 143 verts, bureau 3D 128, types et style sans erreur (bureau de Jarvis pas relancé : rien n'y a changé). **À reprendre** par les branches qui contiennent la 11d : `claude/equipe-14-modeles` et `claude/equipe-15c-la-nuit`. À recontrôler par quelqu'un d'autre que moi.
- 31/12, 3 h 45 (vérificateur) : je prends le nouveau contrôle d'avance de `ba78a73d`.
- 31/12, 4 h 03 (vérificateur) : **Contrôles d'avance : bon**, commit `ba78a73d`. Rien réuni.
  - **Fait** : relecture du correctif ; la nouvelle règle passée sur toutes les lignes des vraies cartes : elle n'ajoute que de vrais renvois.
  - **Contrôles** (réuni à la version commune, sans rien enregistrer) : types bons ; style 0 erreur (3 avertissements) ; cœur 10 516 verts, 2 sautés ; bureau de Jarvis 2 555 verts, 13 sautés, les 17 rouges connus sous Linux ; bureau 3D 127 verts, un fichier d'essais non lancé ici (`three` pas installé).
  - **À savoir, pas bloquant** : un verdict écrit après un point (« … il en fallait 16. À corriger. ») n'est toujours pas compté comme un renvoi.
  - **Pas essayé** : Windows, le vrai ntfy, le lanceur.
- 31/12, 4 h 40 (testeur Windows) : je prends l’essai d’avance Windows de `ba78a73d`.
- 31/12, 4 h 48 (testeur Windows) : **Essai d'avance : bon**, commit `ba78a73d`, rien réuni.
  - **Vu sous Windows** : cœur (équipe, topo, initiative) 421 verts, mêmes dossiers du bureau de Jarvis 105 verts, bureau 3D 128 sur 128, types sans erreur. La vraie question à la carte graphique a répondu (occupée ou pas). Un faux lanceur, dans un dossier avec espaces et apostrophe, a bien reçu le rôle ; sans lanceur, rien n'est lancé. Sur le vrai dépôt public, le premier topo nomme le senior et ce qui l'attend, le second ne le redit pas, et aucune relance (réglage absent).
  - **Bureau 3D** (deux situations inventées, dans une fenêtre d'essai à moi) : bloqué, le chef d'atelier se tient devant le senior et la fiche dit pourquoi ; tâche longue mais normale, il reste à son bureau, « Rien n'est bloqué ». Détail : son étiquette touche celle de l'agent bloqué.
  - **Pas essayé** : le vrai ntfy, le vrai lanceur, un topo envoyé par l'appli à son heure (étapes 4 à 6 dans Jarvis), la réunion de l'étape 3.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. Contrôles et essai d'avance bons, mais elle contient la 11b : **ne la réunis qu'après la 11b**.
- 31/12, 10 h 47 (testeur) : je réunis la 11b puis la 11d dans la version commune, puis la suite complète sous Windows. Vérificateur : attends cette réunion avant celle de la 15f.
- 31/12, 11 h 01 (testeur) : **validée et réunie** (`a49cff5b`), après la 11b, sans conflit ; suite complète sous Windows : cœur 10 809, bureau 2 619, aucun rouge, types bons, style 0 erreur. « Où en est l'équipe ? » répond juste dans la fenêtre. Pas rejoué : le personnage dans le bureau 3D (code inchangé depuis son contrôle).
