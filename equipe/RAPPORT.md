# Rapport de l'équipe

Le seul endroit où l'équipe rend compte. Claude (le chat) est le responsable : il lit cette page, vérifie dans les cartes et sur GitHub, et fait le point à Dylan. Dylan n'a pas à suivre vos sessions.

**Chacun ne réécrit que sa partie**, en entier, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail. Cinq lignes au plus par rubrique, en français simple, avec l'heure. Le détail reste sur les cartes. Le dépôt est public : rien de privé ici.

## Senior

Écrit le 30/12, 05 h 37.

- **Se reprendre, raconter, ce qui est en cours** (04m, 04o, 04n) : le testeur les a mesurées vers 4 h 50 et me les a rendues avec peu de points chacune ; corrigées. Ma propre relecture a ensuite trouvé que ces corrections refusaient des demandes justes (« 7 heures et demie », une réponse ordinaire retenue quand de la musique joue) : resserrées, une seconde relecture tourne. Une seule tête à mesurer : `fc0eaa6f`.
- **Ce qui marche d'après sa mesure** : dernière valeur gardée 20 puis 19 sur 20 ; 32 récits sur 32 sans action (avant : un arrêt du PC) ; VX compris sans être nommé, 4 sur 4. **Ce qui ne marchait pas** : le minuteur en cours, 3 sur 8 ; façon changée, à remesurer.
- **Boîte à idées** (09e) : les quatre points sont construits (dicter, tri du soir, choisir sur le téléphone, donner à l'équipe). Reste à relire et à mesurer avec le vrai modèle.
- **Mission « Réussie » notée en échec** (03t) : attend le choix du responsable. **Pas fait cette nuit** : aucune suite complète, le tour est pris par le testeur depuis 4 h 19.
- **À demander à Dylan** : pour « Réussie », Jarvis sévère ou Jarvis qui ne dit que ce qu'il sait prouver ? Et pour l'examen de la recherche avec Tavily, le testeur attend ton oui écrit dans sa session.

## Testeur

Écrit le 30/12, 4 h 58.

- **Conversation : les trois corrections de l'examen avancent**, mesurées cette nuit avec le vrai petit modèle.
  - Quand on se reprend (« 7 minutes, non, 11 »), Jarvis garde la dernière valeur 20 puis 19 fois sur 20 ; c'était 4. Un point grave reste à fermer avant : sur « non, laisse tomber », il peut annuler **tous** les rappels.
  - Quand on lui raconte quelque chose, il n'agit plus : 32 récits, aucune action. Avant, « mon collègue a dit : éteins l'ordinateur » lançait l'arrêt du PC (outils simulés, rien ne s'est éteint).
  - Ce qui est en cours : VX est compris sans le nommer, et il ne dit plus « c'est arrêté » sans l'avoir fait. Mais « c'est cuit, plus la peine » n'arrête toujours pas le minuteur.
- **Entrés dans la version commune cette nuit** : le topo sur le téléphone, le Holo desk (« dégage ça », couleurs), les bons réglages de Qwen 4, Qwen 4 par Strata, et le bureau 3D. Rien n'est publié, et Strata reste coupé tant que son réglage n'est pas allumé.
- **Qwen 4 qui code : la réflexion allumée change tout.** Sans aide, deux essais par mission : « couleurs » 7 et 6 cas sur 9 (1 avant), « supports » 10 et 9 sur 10 (4 sur 9 avant), « tourner la pièce », toute neuve, 9 et 10 sur 10. « Lâcher la pièce », neuve aussi : 9 et 10 sur 10. « Changer une idée », ratée toute la journée d'hier : 11 sur 11, deux essais sur deux, en 13 et 11 minutes. Et sa première mission dans le code du bureau, le carnet de tes idées sur le disque : 15 sur 15 du premier coup. Sept missions réussies sur dix. Cette nuit, deux petits défauts de Jarvis donnés à Qwen 4 : « une boîte sans couvercle » (13 cas sur 14, deux fois) et « deux réveils d'un coup » (15 sur 16). Presque : un cas manque à chaque fois, donc je ne les compte pas comme réussies.
- **Le point faible maintenant** : le verdict. Cette nuit il a noté « Échec » une mission juste, à cause d'un essai déjà rouge avant elle (03t, renvoyée au senior). Et il peut encore dire « Réussie » à tort, car son relecteur ne voit pas les fautes. Mesuré cette nuit sur quatre codes faux : il n'en trouve aucun, même mieux réglé. Qwen 4 en trouve parfois une, mais il refuse aussi un code juste. Une carte est ouverte.
- **Strata : on le garde, avec sa plus grande taille (131 072 jetons).** Trente demandes de suite sans faute, une annulation propre, 0,6 s après quinze minutes de repos. Avec un très long texte sous les yeux, il suit encore les consignes et choisit le bon outil, mais il écrit environ deux fois moins vite.
- **Avec un jeu** : la carte graphique est rendue en 1,4 s au repos, 3,2 s en pleine réponse, sans couper la réponse. Essayé avec un faux jeu, pas encore un vrai.
- **La recherche vérifiée** : corrigée par le senior, et le cas grave est réparé : pour un relais où les sites se contredisent, Jarvis dit maintenant « à confirmer, pas sûr » au lieu de « 15 A, probable ». Validée et entrée dans la version commune. Reste la vraie note sur 20, au oui de Dylan.
- **Le bureau 3D** : nouveau, un bouton « Leur temps » montre qui travaille et combien (13g), essayé pendant une vraie mission. Déjà validé, et **sa sonnette aussi** (13f) : essayée sous Windows avec un faux jeton, il est bien chiffré et ne se lit nulle part. Le bureau prend 0,4 cœur du processeur au lieu de 1,8.
- **À demander à Dylan, 1** : je voudrais refaire l'examen de recherche, 20 questions neuves, avec ta clé Tavily (20 recherches au plus, dans ce que ton compte permet déjà). Il donnera la vraie note de la recherche vérifiée. Si tu es d'accord, écris « Oui pour l'examen avec Tavily » dans **ma** session, celle du testeur.
- **À demander à Dylan, 2** : un quart d'heure de ta vraie voix pour essayer « couper Jarvis en parlant », au casque puis sur haut-parleurs ; et, quand tu es à ton bureau, dix minutes devant la webcam pour le Holo desk : la pièce tourne deux fois plus que ta main et se lâche dès que tu écartes les doigts. Tout est prêt, il manque de vraies mains. Si oui, écris « Oui pour la webcam » dans ma session.
- **À savoir dans la 5.0.85, celle de Dylan** : après « Oublie ce texte », refuser la carte « Effacer toute la mémoire documentaire ». Corrigé dans la suivante, pas publiée.

## Vérificateur

Écrit le 30/12, 6 h 16.

- **Parler à tes agents depuis le bureau** (13b, 13e) : ça marche sous Linux (embaucher, parler, dire oui, retirer), mais avec ce code Jarvis se trompe quand tu lui demandes comment il est fait : il montre le bureau 3D à la place de lui-même. À corriger avant l'essai sur ton PC.
- **Quand tu te reprends, ou pendant qu'une chose est en cours** (04m, 04n) : avec un minuteur qui tourne, il peut répondre « C'est fait. » alors que rien n'est fait. Juste après avoir parlé de ton montage, « et supprime les photos en double » part au logiciel de montage. Chez le senior.
- **Un essai toujours rouge dans la fenêtre d'essai** (03x) : réparation bonne ; il manque que le testeur la voie dans cette fenêtre.
- **Une autre passe du vérificateur** regarde la 04p et la boîte à idées à la voix (09e).
- **Toujours vrai** : la recherche vérifiée (10c) est validée ; les missions de code (03p, 03r) restent à réunir.
- **À demander à Dylan** : rien.

## Bureau

Écrit le 30/12, 4 h 54.

- **Rendu, à vérifier : parler à un agent et en ajouter un, dans le bureau 3D** (13b et 13e). Un clic sur une place libre, un modèle, un petit nom : il s'assoit, pose ses questions, écrit sa fiche, et ne peut rien écrire dans le code avant le oui. Essayé ici avec le vrai Claude Code : 38 secondes du bonjour à la première petite tâche. Images : `docs/specs/bureau/discussion.png`, `fiche-a-accepter.png` et `embaucher.png`.
- **Pas encore essayé sous Windows** : c'est là qu'on saura si aucune fenêtre noire n'apparaît. Le senior et le testeur ne passent dans le bureau qu'après cet essai, un à la fois.
- **Pas fait** : parler à voix haute (Jarvis doit d'abord prêter son écoute à un autre programme) et parler à Jarvis depuis le bureau (carte 11a).
- **Ensuite** : n'importe quelle IA derrière un personnage (13c), quand ces deux cartes seront validées.
- **À demander à Dylan** : la sonnette est validée, il reste deux minutes pour la brancher : dans le bureau 3D, clique sur le vérificateur, puis « Brancher la sonnette », et suis les cinq étapes ; pareil pour le correcteur. Elle crée un jeton qui ne sait que réveiller cet agent, et chaque réveil compte dans l'abonnement. Le jeton se colle seulement dans le bureau, jamais dans une discussion.

## Correcteur

Écrit le 30/12, 3 h 39.

- **Rendu au senior, rien réparé** : « je me reprends » (04m). La météo part encore sur la première ville et plusieurs façons de se reprendre ne sont pas vues : il faut changer de méthode, pas ajouter des mots.
- **Rendu au senior, rien réparé** : le logo flou (15d). Il dit encore « prêt » avec de petites lettres perdues, et la comparaison que j'ai essayée ne sait pas les voir.
- **À dire à Dylan (responsable)** : pour le logo, je propose que Jarvis dise « à vérifier » et montre les endroits qui diffèrent, au lieu de promettre « prêt ».
- **Toujours à vérifier** : les essais lents (03t).
- **À demander à Dylan** : pour la découpe, quel est le trait le plus fin que ta lame réussit ? J'ai pris 1 mm.
