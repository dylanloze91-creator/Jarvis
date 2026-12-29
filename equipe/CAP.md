# Le cap : ce que Jarvis doit savoir faire

Tenu par Claude (le chat) avec Dylan. À lire avant chaque tâche : un outil se construit en pensant à ceux qui viendront s'y brancher.

**En une phrase** : parler à Jarvis comme à une personne. Il comprend ce qu'on veut vraiment, même mal dit, agit avec ses outils, voit ses erreurs, les répare, et revient avec quelque chose qui marche. Tout se passe sur le PC.

**Toute l'IA s'appelle Jarvis** : une seule discussion et une seule mémoire partout. VX, l'atelier et le Holo desk sont des applications dont il se sert ; Qwen n'est que le modèle du moment.

Jarvis n'est pas un modèle : c'est l'assistant autour (tri, outils, mémoire, vérifications). Le modèle se change. **Tout passe par Jarvis** (Dylan, 29 décembre) : Dylan, VX, l'atelier et l'équipe parlent à Jarvis, et lui seul parle au modèle local. C'est lui qui apporte les outils, la mémoire et le contexte, pour que changer de modèle soit un réglage et rien d'autre. Donc : aucun nom de modèle écrit en dur hors des réglages et des essais, à l'écran on lit « Jarvis », et un nouveau modèle passe les mêmes examens que l'ancien avant de le remplacer. Un petit modèle parle et trie ; Qwen 4 est la « tête » pour le travail lourd, dans Jarvis et dans VX. Claude reste pour les gros chantiers.

## Ce qui bloque aujourd'hui

**Le dialogue.** Une demande sur deux part au mauvais endroit, et Jarvis oublie de quoi on parle. Tant que ce n'est pas réglé, le reste sert peu.

**La règle qui en découle** (Dylan redit le principe le 29 décembre : lui parler naturellement, et Jarvis pose une question quand il doute) :

- **Une liste de phrases est un raccourci, jamais la limite.** Elle sert à aller vite sur les demandes évidentes et à protéger. Une phrase qu'elle ne connaît pas va au modèle, avec la conversation en cours, pour comprendre ce qui est voulu ; jamais vers « je n'ai pas compris » ni vers une autre fonction par accident.
- **Il doute : une seule question courte**, avec ce qu'il a cru comprendre (« tu veux que j'arrête la mission ? »). Pas de question quand c'est clair, ou quand l'action se défait en un mot.
- **Le même genre de phrase rate une deuxième fois** : n'ajoute pas une phrase à la liste, change la façon de comprendre. Un accord, une suppression ou une dépense restent gardés par des règles, pas par un modèle.

Mesuré par l'examen de conversation (carte 04j).

## Ce qu'il doit savoir faire

| Domaine | Ce qu'on attend |
| --- | --- |
| Dialogue | suivre une conversation, comprendre « non, en jaune », demander une précision au lieu de deviner, ne jamais dire « c'est fait » sans avoir vérifié |
| Savoir | chercher vraiment, croiser, donner ses sources et ses doutes, expliquer un « pourquoi » (électronique, voiture, robotique, développement) |
| Quotidien | listes, rappels, notes, musique, fichiers, mails et agenda, depuis le PC, le téléphone et les enceintes |
| Yeux | regarder une photo, une vidéo, une webcam et répondre ; tout reste sur le PC |
| Holo desk | manipuler une pièce en 3D avec les mains devant deux webcams |
| Atelier 3D | dessiner une pièce aux bonnes cotes, la préparer, l'imprimer après accord |
| Surveillance | suivre une impression, prévenir, mettre en pause si elle rate |
| Développement | coder en discutant, comme avec Claude Code : on lui parle, il lit, modifie, lance, corrige en arrière-plan, sur Jarvis et sur les autres applications du PC, et livre quelque chose qui se lance |
| Initiative | prendre les devants sans déranger pour rien |
| Voix | pouvoir le couper, réponse rapide, micro qui se ferme quand on ne lui parle plus |
| VX | Jarvis et VX se parlent et partagent Qwen 4 sans se gêner |
| Plus tard | chef de projet, maison, achats, robot, Driver's Ink |

## L'ordre décidé

Mis à jour avec Dylan le 28 décembre au matin.

**En tête, demande de Dylan du 29 décembre : faire marcher Jarvis Développeur avec Qwen 4, par sa fenêtre, comme un humain** (carte 03c). Le senior répare aussitôt ce qui coince. Juste après : le bureau visuel de l'équipe (carte 13). Puis VX passe par Jarvis, avec la même mémoire (carte 09j). Changer de modèle par un simple réglage (carte 14) viendra plus tard. Puis la suite garde son ordre ; la carte 12 dit où on va plus tard.

1. **La Live 5.0.85** sur son PC (carte 09c) : le dialogue, Qwen 4 et son grand contexte, les yeux, le Holo desk.
2. Finir Qwen 4 : l'essai Strata. Finir la liaison avec VX.
3. La boîte à idées (09d, 09e), la carte graphique libérée pour un jeu (09f), le point bourse de la semaine (09g). Puis la mémoire donnée par Dylan (09i) et VX comme application de Jarvis (09j).
4. L'assistant qui sait, avec les « pourquoi ».
5. La vraie conversation à la voix : pouvoir le couper (début écrit, carte 10a, remis à plus tard par Dylan).
6. La surveillance qui agit, dès que l'imprimante remarche.
7. Après la 5.0.86 : piloter l'équipe en parlant à Jarvis (11a), puis chaque raté de Jarvis devient une tâche (11b), puis le chef d'atelier (11d). En fin de liste : « où j'en étais ? » (15a), les commandes à la voix (15b), creuser une idée la nuit (15c).
8. Ensuite : chef de projet, maison, Driver's Ink.

**L'apprenti** prend sa vraie part du travail (carte 03c) : par défaut, un morceau de tâche est pour lui, et la carte graphique ne reste pas libre. De vrais bogues, puis de petites fonctions sur plusieurs fichiers. Une mission plus dure sur cinq, et ce qu'il réussit seul compté à part.

## Ce qui ne bouge pas

Whisper reste tel quel. Rien ne part à l'imprimante sans accord. Une enceinte n'accepte jamais une carte de confirmation, une mission ni une impression. Une serrure ne s'ouvre jamais depuis une enceinte. Les caméras sont locales, rien n'est enregistré, jamais dans une chambre. Un geste ne lance jamais une impression.
