# Jarvis et VX se parlent

Page de départ de la tâche 09, 28 décembre 2026. VX est le logiciel de montage de Dylan. Les deux programmes tournent sur le même PC et se servent du même modèle, Qwen 4, sur la même carte graphique.

## Ce qui existe déjà

VX cherche d'abord le Qwen 4 que Jarvis a chargé, et ne prend le serveur habituel d'Ollama que s'il ne le trouve pas. Il n'y a donc en général qu'un seul Qwen 4 en mémoire. Ce qui manque :

- quand les deux demandent en même temps, Ollama les fait passer l'un après l'autre sans rien dire : on voit seulement un programme lent ;
- Jarvis ne sait pas si VX est ouvert, ni où en est un montage.

## Le chemin choisi : des petits fichiers dans un dossier du PC

Un dossier de Windows propre à l'utilisateur, `%LOCALAPPDATA%\Jarvis-VX`. Pas de port, pas de réseau, pas de mot de passe à gérer, et chacun marche sans l'autre. Un serveur local dans chaque programme a été écarté : plus de code, un port ouvert, et rien de plus pour l'utilisateur.

| Fichier | Écrit par | Contenu |
| --- | --- | --- |
| `qwen4.json` | celui qui se sert de Qwen 4 | qui, son numéro de processus, pour quoi (un mot), jusqu'à quand |
| `attend-jarvis`, `attend-vx` | celui qui attend Qwen 4 | depuis quand il attend |
| `vx-etat.json` | VX | projet, étape, avancement, demande en cours, dernier export ; renouvelé toutes les 20 secondes, effacé à la fermeture |
| `vx-montage.json` | le montage automatique (`Monter.bat`), un programme à part | la même chose ; il reste après la fin, pour dire « fini » ou « raté » pendant 12 heures |
| `jeu.json` | Jarvis | un jeu tourne : numéro de processus de Jarvis et jusqu'à quand, jamais le nom du jeu ; renouvelé toutes les 20 secondes pour une minute, effacé à la fin de la partie |
| `demandes\<id>.json` | Jarvis | une demande de montage, telle que l'utilisateur l'a dite ; VX la prend en la renommant `<id>.prise` |
| `reponses\<id>.json` | VX | ce que VX a fait ou pourquoi il ne l'a pas fait |

Chaque fichier porte `"version": 1`. Il est écrit à côté puis renommé, pour n'être jamais lu à moitié. Un fichier illisible ou d'une autre version est ignoré.

## 1. Partager Qwen 4

- **Prendre son tour** : créer `qwen4.json`, en refusant s'il existe déjà. Celui qui l'a le renouvelle toutes les 20 secondes pour une minute, et l'efface à la fin de **chaque réponse**, pas à la fin du montage : l'autre peut passer entre deux.
- **Attendre** : Jarvis dit « VX se sert de Qwen 4, j'attends mon tour ». VX affiche la même chose pour Jarvis. Le bouton d'arrêt marche pendant l'attente.
- **Chacun passe** : le premier qui a commencé à attendre est servi, même si l'autre a déjà sa demande suivante. Sans nouvelles de lui pendant 3 secondes, on ne l'attend plus.
- **Fichier oublié** : si le programme n'existe plus, ou si l'heure est passée, le tour est libre.
- **Dix minutes au plus** : ensuite, on le dit et on arrête la demande. On ne passe jamais devant.
- **En cas de panne du dossier** : chacun travaille comme aujourd'hui. Ce partage évite d'attendre sans savoir, il ne protège rien de vital.
- Quand Qwen 4 trie aussi les demandes de Jarvis, le tri prend un seul tour. Les questions d'un mot posées hors du tri n'attendent pas.
- Le petit modèle qui parle n'est pas concerné : Jarvis répond toujours aux demandes simples pendant un montage.

Ce tour ne remplace pas la réservation `gpu.json` de l'équipe, qui sert aux essais.

## 2. Se parler

- **« VX est ouvert ? », « où en est mon montage ? »** : Jarvis lit `vx-etat.json` par règles, sans modèle. Un fichier de plus d'une minute, ou d'un programme fermé, veut dire « VX est fermé ». Il ne devine jamais un avancement.
- **« Dis à VX de raccourcir l'intro »** : Jarvis dépose la phrase. VX la passe à sa discussion, exactement comme si elle y était tapée, sur le montage ouvert. Elle s'annule donc avec Ctrl+Z. Jarvis rapporte la réponse de VX, et ne dit « fait » que si VX l'a dit.
- **Pas de blocage croisé** : Jarvis dépose la demande par règles, sans tenir Qwen 4. Sinon VX attendrait Jarvis, qui attendrait VX.
- **Refus dits** : VX fermé, aucun montage ouvert, une demande déjà en cours, pas de réponse au bout de dix minutes (la demande est alors retirée si VX ne l'a pas prise).
- **Une demande retirée n'est jamais faite** : Jarvis efface le fichier, VX le renomme pour le prendre ; un seul des deux réussit. Si VX l'avait déjà prise, Jarvis dit qu'il ne sait pas si c'est fait.
- **Une autre phrase pendant l'attente** : la demande reste chez VX. Sa réponse est donnée au prochain « où en est mon montage ? ».
- Une demande ne vaut que dix minutes : VX rouvert le lendemain ne fait rien de vieux.
- Depuis le PC seulement. Le téléphone et les enceintes peuvent demander où en est le montage, pas le changer.

## 3. Un jeu passe avant tout

- Jarvis écrit `jeu.json` pendant une partie, même si le partage avec VX est décoché : les essais de l'équipe le lisent aussi (`scripts/jeu-en-cours.mjs`).
- Trop vieux, illisible, ou écrit par un Jarvis fermé : il ne compte pas.
- VX, case « Travailler avec Jarvis » cochée, ne charge alors aucun modèle : il attend la fin de la partie et le dit. Rien n'est perdu, le temps d'attente ne compte dans aucun délai, et le bouton d'arrêt marche. Les modèles que VX gardait sur la carte la quittent.
- Une demande de Jarvis reçue pendant une partie est refusée tout de suite, avec la raison : faite des heures plus tard, elle surprendrait.
- « Réponds quand même », dit à Jarvis, ne vaut que pour Jarvis.

## Ce qui reste privé

Le nom du projet et l'état du montage restent dans ce dossier du PC. Rien n'en est écrit dans ce dépôt, dans un journal ou dans la mémoire de Jarvis, et rien ne part vers un service en ligne ; la réponse reste dans l'historique de la discussion, marquée privée. Ailleurs que sur le PC, Jarvis ne dit ni le nom du projet ni les détails. Les essais inventent leurs noms.

## Dans quel ordre

1. Le tour de Qwen 4, côté Jarvis puis côté VX (branche à part, `jarvis/partage-qwen4`).
2. L'état de VX, et la question « où en est mon montage ? ».
3. La demande transmise.

Chaque morceau se livre seul. Un réglage `vx.enabled`, coupé par défaut, l'allume dans Jarvis ; dans VX, une case dans ses réglages.

## Réussi si

- deux demandes en même temps : la seconde le dit, attend, puis répond ; aucune des deux n'est perdue ;
- un programme arrêté d'un coup ne bloque pas l'autre plus d'une minute ;
- « où en est mon montage ? » est juste VX ouvert, et dit « fermé » VX fermé ;
- une demande transmise change le montage et s'annule d'un Ctrl+Z.

# Suite : Jarvis tient la discussion, VX est une de ses applications

Page de la tâche 09j, 28 décembre 2026. **Proposition, rien n'est codé.** Décision de départ de l'utilisateur : toute l'IA s'appelle Jarvis ; VX garde sa fenêtre, sa timeline et son aperçu.

## Ce qui existe dans VX

- Sa propre discussion. Elle garde six échanges, propres au montage ouvert, et ne sait rien de ce qui a été dit à Jarvis. Elle écrit elle-même les consignes de Qwen 4.
- Quatorze outils : couper, supprimer, déplacer, zoomer, vitesse, transition, sous-titres, texte, changer un texte, regarder le montage, lister et regarder les rushs, monter un premier jet, annuler, rétablir. Chacun change le montage tout de suite, et l'aperçu suit.
- Un repère par demande : « supprime de 4 à 6 et coupe à 10 » se lit dans le montage tel qu'il était au début de la phrase.
- Un historique de toutes les versions, et un bouton qui annule une demande entière.

Les outils et le repère sont bons et restent dans VX. Ce qui change, c'est qui comprend la phrase.

## Le défaut à corriger d'abord

Essayé le 28 décembre avec un faux modèle : **« Annuler » perd les retouches faites à la main.**

| Ce qui se passe | Aujourd'hui | Voulu |
| --- | --- | --- |
| Une retouche pendant que la demande tourne, puis « annuler » | La demande **et la retouche** sont défaites | Seule la demande est défaite |
| Une retouche après la demande, puis « reviens comme avant » | La **retouche** est défaite, la demande reste | La demande est défaite, la retouche reste |

La cause : l'historique est une seule file, sans dire qui a fait quoi. À faire : chaque version porte son auteur (la main, ou la demande numéro tant). Annuler une demande retire ses changements à elle et rejoue les retouches par-dessus. Si une retouche porte sur un plan que l'annulation fait disparaître, VX n'annule rien et le dit, avec le plan en question. Ctrl+Z garde son sens habituel : le dernier geste.

## Les petits fichiers ne suffisent pas

Ils sont bien pour l'état du montage, le tour de Qwen 4 et une demande isolée. Pour une vraie conversation, non : VX regarde le dossier une fois par seconde, une demande peut appeler dix outils, « regarder » rend des images, et l'aperçu doit suivre chaque geste.

**Le lien direct : un canal nommé de Windows** (`\\.\pipe\…`), ouvert par VX. Pas de port, pas de réseau, aucune bibliothèque à ajouter. VX écrit dans le dossier partagé une clé tirée au hasard à chaque lancement ; sans elle, VX ne répond pas. Un serveur sur `127.0.0.1` ferait la même chose, mais n'importe quelle page web ouverte pourrait essayer de lui parler.

Les fichiers restent pour l'état, le tour de Qwen 4 et le jeu.

## Qui fait quoi

| VX | Jarvis |
| --- | --- |
| Fenêtre, timeline, aperçu, rendu, historique | Discussion, mémoire, choix du modèle, tour de Qwen 4 |
| Donne ses outils avec leur mode d'emploi, et l'état du montage | Comprend la phrase et choisit l'outil |
| Exécute, puis rend **ce qui a vraiment changé** : plans avant et après, durée, plan disparu | Lit ce résultat avant de dire « fait » |
| Affiche la discussion de Jarvis dans son panneau | Répond aussi au reste : l'heure, une recherche, un rappel |

- **VX donne lui-même la liste de ses outils.** Un outil ajouté dans VX arrive chez Jarvis sans le modifier. Il passe par le Tool Manager de Jarvis, comme les autres. Aucun ne peut effacer un rush : ils ne touchent que le montage, qui s'annule.
- **Une demande** : ouvrir (VX fige le repère), appeler des outils, fermer. Tout ce qui est entre les deux s'annule d'un coup. Lien coupé au milieu : VX garde ce qui est fait, le dit, et cela s'annule d'un coup.
- **Une retouche pendant une demande** : l'outil suivant reçoit « le montage a changé à la main : … ». Si le plan visé n'est plus là, il refuse au lieu de deviner.
- **Entre deux demandes**, Jarvis reçoit la liste des retouches en quelques mots. Il ne les défait jamais sans qu'on le demande.
- **« Fait »** ne se dit qu'avec le résultat de VX. « Raccourcis d'une seconde un plan d'une seconde » donne « ce plan a disparu, je le remets ? ».

## Une seule discussion

- Le panneau de VX montre la discussion de Jarvis, celle de la fenêtre et du téléphone. Une phrase écrite dans VX arrive avec le projet ouvert, l'endroit de la lecture et le plan choisi : c'est ce qui permet « zoome ici ».
- Jarvis se sert de ce qu'il sait déjà (« j'aime les coupes sèches »).
- Le nom du projet et les détails du montage restent privés comme aujourd'hui : ni journal, ni mémoire, ni service en ligne. Une préférence n'entre dans la mémoire que dite comme telle (« retiens que… »).
- Changer le montage reste possible depuis le PC seulement.

## Jarvis fermé

Le montage à la main marche toujours, en entier. Le panneau dit « Jarvis est fermé : la discussion revient dès qu'il est ouvert », avec un bouton pour l'ouvrir. Il dit aussi quand Jarvis attend Qwen 4, ou qu'un jeu tourne. Tant que l'étape 4 n'est pas validée, l'ancienne discussion de VX prend le relais.

## Les étapes

Chacune se livre seule et se coupe par une case. VX sur une branche à part.

1. **Annuler sans perdre une retouche.** Dans VX seulement, utile même sans Jarvis. Avec la vérification après chaque outil (le plan disparu).
2. **Le lien direct**, pour ce qui existe déjà : la demande transmise, sa réponse, et l'avancement en direct. Lien absent : les fichiers, comme aujourd'hui.
3. **La même discussion des deux côtés.** Le panneau de VX montre celle de Jarvis. Les demandes de montage passent encore par la compréhension de VX, qui marche ; le reste va à Jarvis.
4. **Jarvis comprend les demandes de montage**, avec les outils de VX. Les mêmes demandes sont posées aux deux, sur des montages inventés ; Jarvis ne prend la place que s'il fait au moins aussi bien.
5. **Retirer l'ancienne discussion de VX**, après deux semaines sans problème.

## Réussi si

- dix demandes à la suite mêlées à trois retouches à la main donnent le bon montage, et aucune retouche n'est perdue ;
- « non, reviens comme avant » défait la dernière demande, et elle seule ;
- l'aperçu bouge moins d'une seconde après chaque outil ;
- VX sans Jarvis monte à la main exactement comme avant ;
- une phrase dite dans VX se retrouve dans la fenêtre de Jarvis, et inversement.

## Ce qui n'est pas encore su

- La vitesse : Jarvis donne à Qwen 4 un contexte et des consignes différents de VX. À mesurer à l'étape 4.
- Rejouer les retouches après une annulation est la partie la plus difficile. Elle est en premier pour cette raison.
