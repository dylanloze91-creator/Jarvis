---
statut: en-cours
pour: senior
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
