# Mission : les outils qui manquent à chaque famille (décidée par Dylan le 23 décembre)

À faire **après** MISSIONS-BASES-QUOTIDIEN.md (mêmes règles : branche `bases-quotidien` ou une branche qui en part, pull request, Dylan valide, rapport en français simple, banc d'essai complété dans le style de Dylan).
Base : AUDIT-OUTILS-23-DEC.md (lecture du code, rien testé). Dylan confirme que l'atelier 3D, Google et Spotify marchent bien : on n'y touche que pour les ajouts listés ici.

## 1. Le filet de sécurité, commun à toutes les familles (priorité)
- **changer_de_famille** : quand le cerveau voit qu'il n'a pas les bons outils pour la demande, il appelle cet outil au lieu de bricoler ; la phrase repart vers la bonne famille, et le couple (phrase, bonne famille) est noté pour le futur trieur.
- **demander_precision** : le cerveau pose une question courte à Dylan au lieu de deviner (avec, si possible, 2 ou 3 choix). La phrase de départ est gardée et complétée par la réponse.
- Ces deux outils sont présents dans **toutes** les familles.

## 2. Les pièges à corriger
- **« commande » (run_command)** : seulement quand aucun outil dédié n'existe, toujours avec confirmation de Dylan, et jamais pour ce qu'un outil dédié sait faire. Le banc doit vérifier qu'il n'est plus choisi à la place d'un bon outil.
- **Mémoire** : regrouper les outils de mémoire et de personnalisation en 2 ou 3 outils clairs (par ex. « retenir / oublier », « chercher dans ce que je sais », « mes préférences »), sans perdre de fonction.
- **Recherche** : les 4 outils proches (chercher des fichiers, chercher dans les documents, indexer un dossier, indexer pour la mémoire) avec des noms et des descriptions très distincts, ou fusionnés s'ils font la même chose.

## 3. Ce qui manque, famille par famille
- **Fichiers** : écrire / créer un fichier texte (dans les dossiers autorisés), renommer, compresser en zip, ouvrir un fichier dans son application, envoyer un fichier au téléphone.
- **PC** : régler le volume du PC (monter, baisser, couper), mettre en veille, redémarrer, éteindre (avec confirmation), presse-papiers (lire / écrire).
- **Enceintes** : volume de chaque enceinte, choisir quelle enceinte parle, annonce sur toutes les enceintes.
- **Images** : montrer l'image sur le téléphone, retrouver les dernières images, refaire / modifier la dernière image.
- **Internet** : ouvrir une page dans le navigateur, actualités ; vérifier que la météo a un vrai outil (sinon en ajouter un, gratuit, sans clé si possible).
- **Musique** : ajouter à la file d'attente, aimer un titre, ajouter à une playlist, chercher sans lancer.
- **Google** : contacts (chercher un numéro, une adresse e-mail), pièces jointes Gmail (lire / enregistrer).
- **Imprimante 3D (nouvelle famille)** : Klipper / Moonraker : état, lancer une impression (fichier tranché), pause, reprise, annulation (avec confirmation), températures, temps restant ; brancher la surveillance par caméra si elle existe déjà dans le dépôt.
- **Maison (nouvelle famille)** : lumières **AwoX** (pièce à vivre) et **Elgato** (bureau) : allumer, éteindre, intensité, couleur si possible. Cherche d'abord comment les piloter en local (Elgato Key Light a une interface locale ; pour AwoX, vérifier le protocole) ; si un appareil ne se pilote pas sans service tiers, dis-le dans le rapport au lieu de bricoler.
  - **Aspirateur Roomba** (Roomba Plus série 500, logiciel 9.4.9) : ce modèle récent ne se pilote pas en local ; décision de Dylan : **passer par le cloud d'iRobot** (son compte iRobot), avec une bibliothèque libre qui le fait déjà. Lancer, mettre en pause, renvoyer à la base, état et batterie. Identifiants dans le fichier de secrets local (jamais sur GitHub). Pas de solution bricolée qui imite le cloud d'iRobot. **Lancements par Dylan lui-même** (depuis l'appli iRobot ou le bouton du robot) : Jarvis les accepte, ne les contredit pas, et se contente de suivre l'état et de le tenir au courant (début, fin, robot bloqué, bac plein, retour à la base), exactement comme il surveille déjà toute impression 3D, qu'elle soit lancée par Jarvis ou par Dylan depuis Mainsail. Même principe pour tous les appareils de la maison : Jarvis suit ce qui se passe, quel que soit celui qui a lancé l'action.

## 4. Pour chaque nouvel outil
- Une description courte et sans ambiguïté (le cerveau est un 4B).
- Rangé dans sa famille (liste des familles dans l'audit, pour le futur trieur CamemBERT).
- Au moins 3 phrases de test dans le style de Dylan (dont une mal dictée).
- Les actions qui ne se défont pas (éteindre, supprimer, annuler une impression, envoyer) demandent confirmation.

## 5. Test réel
À la fin, tester chaque outil (anciens et nouveaux) pour de vrai sur le PC, une phrase par outil, et compléter AUDIT-OUTILS-23-DEC.md : marche / marche mal / ne marche pas, avec la raison.

## 6. Savoir travailler avec ses outils (ajouté le 23 décembre, 23 h 55)
- **Les suites et corrections** : exemple réel, « une photo d'un chat qui marche sur un toit », puis « non, le toit je le veux jaune » → Jarvis répond à côté. Correction : le cerveau (et plus tard le trieur) reçoit aussi le dernier échange de la discussion. Quand la nouvelle phrase corrige ou complète la demande précédente, elle **reste dans la même famille** et Jarvis refait l'action précédente avec la modification (même demande à Forge, toit jaune ; même recherche avec un autre critère ; etc.). Ce n'est **pas** une nouvelle famille : c'est un repère « c'est la suite » (garder peu de familles, le cerveau est un 4B).
- **Les demandes en plusieurs étapes** : le cerveau écrit d'abord un petit plan (2 à 4 lignes), fait une étape, vérifie le résultat, coche, puis passe à la suivante. Au-delà de 3 ou 4 étapes, il passe la main à Qwen 4.
- **Mémoire commune automatique** : après chaque échange, en arrière-plan (sans ralentir la réponse), le cerveau se demande « y a-t-il ici quelque chose de durable sur Dylan ou ses projets : un choix, une décision, une préférence, un fait qui sera encore vrai dans un mois ? ». Si oui, il le range dans la mémoire commune de Jarvis (une seule mémoire pour le PC, le téléphone et les enceintes). Ce qui passe vite (la météo du jour, une demande ponctuelle) n'est pas gardé. Dylan peut voir, corriger et effacer ce qui a été retenu.
- Banc d'essai : ajouter des enchaînements de 2 à 3 phrases (demande puis correction), et des demandes en 3 étapes.

## 7. Mémoire de la conversation et parole plus naturelle (ajouté le 24 décembre, minuit)
- **Mémoire de la conversation** : Dylan veut pouvoir parler plusieurs jours dans la même discussion sans tout réexpliquer. Le cerveau garde les derniers échanges mot pour mot, et tout ce qui est plus ancien est résumé au fur et à mesure (décisions, sujets en cours) dans un résumé qui grossit doucement. Même discussion sur le PC, le téléphone et les enceintes.
- **« Je regarde »** : quand Jarvis cherche ou travaille, il le dit tout de suite (« je regarde », « je cherche », « je lance ça ») au lieu de rester muet, à l'oral comme à l'écrit.
- **Réponses courtes à l'oral** : sur les enceintes, des réponses brèves ; le détail reste disponible à l'écran ou si Dylan le demande.
- **Le micro qui ne se coupe pas** : détecteur de silence plus fiable (coupe après environ 1,5 s sans voix), filtre « c'est pour moi ? » (si la phrase ne s'adresse visiblement pas à Jarvis, par exemple Dylan parle à un ami, il l'ignore et se rendort au lieu de répondre), et coupure de sécurité au bout de 30 s quoi qu'il arrive.
- **On garde Whisper.** Ne pas changer de moteur de transcription (Kyutai éventuellement plus tard, au banc, avec Whisper en secours). Rien à flasher sur les enceintes pour ces changements ; si un changement côté enceinte devient nécessaire, le dire au lieu de le faire.

## 8. Vérifier avant de dire « c'est fait » (ajouté le 24 décembre)
- Après chaque action, Jarvis **contrôle le résultat réel** avant d'annoncer qu'elle est faite : l'application est-elle vraiment ouverte (processus présent, fenêtre visible) ? la note est-elle dans le fichier ? le rappel est-il programmé ? le morceau joue-t-il ? la lumière a-t-elle changé d'état ? le fichier existe-t-il ?
- Si l'action a raté, il le **dit franchement**, explique en une phrase, et réessaie une fois ou propose une autre solution. Il ne prétend **jamais** avoir fait ce qu'il n'a pas fait (aucun « c'est fait » sans vérification).
- Chaque outil qui agit renvoie un résultat vérifiable (succès confirmé / échec avec raison), et le cerveau s'appuie dessus.
- Banc d'essai : des cas où l'action échoue exprès (application introuvable, fichier verrouillé, Spotify déconnecté), pour vérifier qu'il le dit.

## 9. Prendre les devants : un assistant qui se débrouille (après le point 8)
Dylan veut un assistant qui prend l'initiative. Une fois la vérification en place :
- **Ce qui reste à faire** : quand Dylan revient (premier message de la journée, ou présence détectée plus tard par le hub), Jarvis lui dit brièvement les tâches du jour, les rappels proches et ce qui attend une décision.
- **Prévenir de lui-même** : fin d'une impression 3D (quand la famille imprimante existe), fin d'un montage VX, fin d'un long travail de Qwen 4, rappel qui approche, tâche qui traîne depuis plusieurs jours.
- **Proposer, pas imposer** : il propose la suite logique (« l'impression est finie, je lance la suivante ? ») et attend un oui pour toute action qui ne se défait pas.
- **Ne pas déranger pour rien** : pas d'annonce la nuit (plage réglable), regroupement des petites nouvelles, réglage simple du niveau d'initiative (discret / normal / bavard).
- Ces messages arrivent sur l'enceinte de la pièce où il est, et sur le téléphone s'il n'est pas à la maison.

### Précision de Dylan (24 décembre, minuit) : mode maison / mode extérieur
- **À la maison** : Jarvis parle sur l'enceinte (Dylan adore ce côté-là).
- **Mode extérieur** (Dylan n'est pas chez lui) : les annonces deviennent des **notifications sur son téléphone**, en passant par **l'application de notification déjà installée** chez Dylan, celle qui sert déjà pour l'impression 3D (avec les questionnaires de fin d'impression). C'est **ntfy** (application « ntfy » sur l'iPhone de Dylan). Retrouve le serveur et le sujet (« topic ») déjà utilisés pour l'imprimante (côté Klipper / Moonraker, le Raspberry de l'imprimante ou le PC) et réutilise-les, au lieu d'ajouter un nouveau service. Utilise les boutons d'action de ntfy pour les réponses (oui / non), et un sujet dédié à Jarvis si c'est plus clair. Les questions de Jarvis (« je lance la suivante ? ») doivent pouvoir avoir une réponse depuis la notification, comme les questionnaires.
- Passage d'un mode à l'autre : à la voix (« je sors », « je suis rentré »), depuis le téléphone, et automatiquement si c'est fiable (par exemple, le téléphone n'est plus sur le réseau de la maison). Le mode actuel se voit dans les réglages.

## 10. Idées à reprendre de l'agent Hermès (Nous Research) (ajouté le 24 décembre)
Dylan a décidé de s'inspirer de Hermès, un agent libre qui se branche sur un modèle local et s'améliore avec le temps. On ne l'installe pas (sa consigne de départ est très lourde pour Qwen 4) : on lui **reprend des idées**.
- Étudie son fonctionnement (dépôt officiel de Nous Research ; vérifie sa licence avant de reprendre la moindre ligne de code, sinon seulement les idées).
- **Compétences apprises** : quand Jarvis réussit une tâche en plusieurs étapes (et que Dylan confirme que c'est bien), il l'enregistre comme une « recette » réutilisable (les étapes, les outils, les pièges), qu'il retrouve la fois suivante au lieu de tout réinventer. Dylan peut voir, renommer et supprimer ces recettes.
- **Mémoire** : comparer la façon dont Hermès range et retrouve ses souvenirs avec la mémoire commune prévue aux points 6 et 7, et reprendre ce qui est mieux.
- Garder tout ça léger pour le cerveau 4B : les recettes et souvenirs ne sont donnés au cerveau que quand ils sont proches de la demande (même principe que le mode « exemples »).
