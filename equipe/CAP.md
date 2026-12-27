# Le cap : ce que Jarvis doit savoir faire

Tenu par Claude (le chat) avec Dylan. À lire avant chaque tâche : un outil se construit en pensant à ceux qui viendront s'y brancher.

**En une phrase** : parler à Jarvis comme à une personne. Il comprend ce qu'on veut vraiment, même mal dit, agit avec ses outils, voit ses erreurs, les répare, et revient avec quelque chose qui marche. Tout se passe sur le PC.

Jarvis n'est pas un modèle : c'est l'assistant autour (tri, outils, mémoire, vérifications). Le modèle se change. Un petit modèle parle et trie ; Qwen 4 est la « tête » pour le travail lourd, dans Jarvis et dans VX. Claude reste pour les gros chantiers.

## Ce qui bloque aujourd'hui

**Le dialogue.** Une demande sur deux part au mauvais endroit, et Jarvis oublie de quoi on parle. Tant que ce n'est pas réglé, le reste sert peu.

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
| Développement | fabriquer un petit outil ou une appli : il écrit tout, raconte ce qu'il fait, livre quelque chose qui se lance |
| Initiative | prendre les devants sans déranger pour rien |
| Voix | pouvoir le couper, réponse rapide, micro qui se ferme quand on ne lui parle plus |
| VX | Jarvis et VX se parlent et partagent Qwen 4 sans se gêner |
| Plus tard | chef de projet, maison, achats, robot, Driver's Ink |

## L'ordre décidé

1. Qwen 4 bien branché et le dialogue : outils mesurés, essai Strata, 50 000 jetons de contexte au moins, plus si la qualité tient.
2. Les yeux et le Holo desk dans la Live.
3. La liaison avec VX.
4. L'assistant qui sait.
5. La surveillance qui agit, dès que l'imprimante remarche.
6. La vraie conversation à la voix, et la carte graphique libérée quand un jeu démarre.
7. Ensuite : chef de projet, maison, Driver's Ink.

Le 1 se fait surtout chez le testeur (mesures) et le 2 chez le senior (code) : ils avancent en même temps.

## Ce qui ne bouge pas

Whisper reste tel quel. Rien ne part à l'imprimante sans accord. Une enceinte n'accepte jamais une carte de confirmation, une mission ni une impression. Une serrure ne s'ouvre jamais depuis une enceinte. Les caméras sont locales, rien n'est enregistré, jamais dans une chambre. Un geste ne lance jamais une impression.
