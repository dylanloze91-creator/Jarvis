---
statut: validee
auteur: bureau
pour: testeur
depend-de: 13a
---

# 13 — Le bureau de l'équipe

Envie de Dylan, nuit du 28 au 29 décembre, après une vidéo où des agents IA travaillent dans un bureau de jeu vidéo et se parlent en réunion. Il aime l'idée d'avoir sa petite société sous les yeux. **Dylan a dit oui, le 29 décembre.** Elle a son propre développeur (`equipe/ROLE-BUREAU.md`), lancé à 11 h 49 sans attendre la 03c. D'abord une image (13a) ; le reste après son oui sur l'aspect. Le senior n'y touche pas.

**Choix de Dylan, le 29 décembre au matin** (après avoir vu BagIdea Office) : **le style de la maquette**, `docs/specs/bureau-equipe-maquette.html`, et **un logiciel à part, qu'il ouvre et ferme quand il veut**. Donc :

- un petit programme avec sa fenêtre et son icône, qui s'ouvre même si Jarvis est fermé ; pas un fond d'écran, pas de démarrage avec Windows ;
- fermé, plus rien ne tourne : ni programme en fond, ni surveillance. Le fermer n'arrête jamais un agent ;
- **les noms** : « Claude » pour le senior et le testeur (avec leur poste), « **Jarvis** » pour l'apprenti, jamais « Qwen ». Le modèle du moment peut se lire en petit dans le détail, lu dans les réglages, jamais écrit en dur : le jour où il change, le bureau ne change pas ;
- rouvert, il montre tout de suite l'état réel, avec l'heure de la dernière nouvelle.

**L'aspect, choisi par Dylan le 29 décembre, de 11 h 40 à 11 h 49.** La maquette donne la disposition (la pièce, les bureaux, les bulles) ; l'aspect, lui, est refait :

| Quoi | Choisi |
| --- | --- |
| Genre | Jeu vidéo **stylisé**, soigné : vraie 3D, belles lumières, ombres douces. Classe et moderne, pas mignon ni arrondi |
| Vue | Isométrique, d'en haut et de biais, comme un jeu de gestion |
| Lieu | Un **chalet moderne** : bois clair, grandes baies vitrées, la nuit dehors. Des **hologrammes bleus** flottent au-dessus des bureaux |
| Équipe Claude | Des humains stylisés, **variés** : un plus grand, un plus petit, chacun son visage, sa coiffure, ses vêtements. Tailles crédibles, jamais de créature, jamais réalistes |
| Jarvis | Un **robot humanoïde en armure, aux formes un peu cubiques**, en blocs. Graphite avec des lumières bleues, comme le boîtier « Furtif » de Jarvis |
| Mouvement | Calmes à leur poste ; ils se lèvent surtout pour **se réunir** autour d'une table |
| Son | **Silence**. Un seul petit son, un « hé ! » ou une note, quand quelqu'un a besoin de Dylan. Le son exact reste à choisir avec lui |

- **Dessins à nous** : les films et les jeux cités pendant la discussion donnent une ambiance, rien de plus. Aucun personnage, armure ou décor reconnaissable d'une marque. Objets 3D ou sons repris ailleurs : libres de droits, licence notée.
- **Une réunion est vraie, elle aussi** : à deux quand une carte est rendue ou renvoyée, tous ensemble à l'heure du topo. Jamais pour faire joli.
- **Le son** : une fois par demande, jamais répété ; coupé pendant un jeu et la nuit ; un bouton pour le couper.
- **Joli mais léger** : images par seconde limitées ; fenêtre cachée ou jeu en cours, plus de dessin.
- **Une image d'abord** : Dylan voit la pièce, un humain et Jarvis, et dit oui avant que le reste soit construit.

**Un personnage pour chacun** : Claude · senior, Claude · testeur, Claude · vérificateur, Jarvis, et **le chef d'atelier** (carte 11d, demande de Dylan), qui passe entre les bureaux et s'arrête devant celui qui est bloqué. Il arrive avec la 11d : avant, sa place est vide, on ne le joue pas. Prévois la pièce pour en ajouter d'autres.

- **La vraie équipe, pas des figurants** : tous en petits personnages dans un bureau. Chacun bouge selon ce qu'il fait vraiment : code, essaie, attend, bloqué, arrêté. Rien n'est joué si rien ne se passe.
- **Leurs échanges réels** se voient comme une discussion : une carte rendue, un refus et sa raison, une clé donnée à Jarvis, une question pour Dylan. Tirés des cartes et des journaux, en français simple, sans modèle qui invente un dialogue.
- **Aucun appel à un modèle en plus** : une fenêtre qui regarde. Presque rien sur le processeur, rien sur la carte graphique quand elle est cachée ou qu'un jeu tourne.
- **Chercher d'abord** ce qui existe : des bureaux en pixels pour agents de code, AI Town, ChatDev. Vérifie la licence du code **et des dessins** ; pas de personnages d'une marque.
- **Le dernier topo** (carte 11c) se lit dans le bureau, sur le tableau, avec son heure (demande de Dylan, 29 décembre).
- S'appuie sur la même lecture de l'état que la 11a : une seule, pas deux.
- Plus tard, peut-être, et seulement s'il le demande : une vraie réunion où les agents discutent d'une stratégie. Celle-là consomme.

- **Parler à travers le bureau** (demande de Dylan, 29 décembre, pendant la 13a) : une barre en bas de la fenêtre. À construire après son oui sur l'aspect. À régler avec lui : à qui il parle (Jarvis seul, ou aussi les Claude), et à la voix, au clavier ou les deux. Le bureau reste sans modèle à lui : il transmet, l'autre répond. « Aucun appel à un modèle en plus » vaut donc pour regarder, pas pour une phrase que Dylan envoie. Passer par Jarvis demandera un changement hors de `apps/bureau`.

**Réussi si** : en regardant dix secondes, il sait qui travaille, sur quoi, et si quelqu'un l'attend ; ce qui est montré correspond aux cartes.

**La suite, dans cet ordre** : un bureau pour chacun (13d), la sonnette (13f), le temps de chacun (13g), puis parler aux agents et en ajouter, ensemble (13b et 13e), puis d'autres IA (13c). Prépare la place, ne les commence pas ici.

## Pistes trouvées par Claude (le chat), le 29 décembre

Lues sur leurs pages, rien d'installé ni d'essayé. **Aucune n'est retenue** : elles servent d'inspiration. Rien à installer.

- **BagIdea Office** (`bagidea/bagidea-office`, licence MIT) : la plus proche. Windows 11 annoncé stable, montre les sessions Claude Code, réunions entre agents, modèle au choix par agent dont Ollama. À vérifier : ce qu'il lit et envoie, ses accords automatiques (à garder coupés), son mode qui lance lui-même des agents (ne pas s'en servir au début).
- **Pixel Agents** (`pixel-agents-hq/pixel-agents`, MIT) : un personnage par session Claude Code ; pas de modèle local aujourd'hui.
- **Claw3D** (`iamlukethedev/Claw3D`, MIT) : vraie 3D, mais pour OpenClaw et Hermes, pas Claude Code.

## Journal
- 29/12 12 h 48 (responsable) : **l'aspect est validé par Dylan, la carte peut partir.** Continue sur `claude/equipe-13-bureau`, avec la scène de la 13a, sans la redessiner. Livre dans cet ordre, en poussant chaque morceau :
  1. **L'état réel** : lire les cartes, `RAPPORT.md` et les derniers envois sur GitHub (dépôt public, sans jeton). Chaque personnage montre sa vraie tâche et l'heure de sa dernière nouvelle. Sans nouvelles : « pas de nouvelles depuis… », jamais « il travaille ».
  2. **Le logiciel Windows** : une fenêtre, une icône, rien qui tourne une fois fermé. Construit et contrôlé autant que Linux le permet.
  3. **La vie** : se lever, se réunir quand une carte passe de l'un à l'autre, le petit son quand quelqu'un a besoin de Dylan.
  Rends la carte dès que 1 et 2 marchent : Dylan veut un premier essai tôt, les défauts ne le gênent pas. Écris au testeur, geste par geste, comment l'ouvrir sur le PC. Ce que GitHub ne dit pas (un agent ouvert ou fermé sur le PC) se dit « inconnu » et se note pour la 13b.
  **Tes deux questions** : on pourra parler à tous les personnages, pas seulement à Jarvis (demande de Dylan, carte 13b). Clavier d'abord, la voix ensuite (oui de Dylan, 12 h 49), les deux dans la 13b. En attendant, la barre est cachée plutôt que dessinée pour rien.
- 29/12 12 h 50 (bureau, cloud) : pris. Branche `claude/equipe-13-bureau`.
- 29/12 13 h 30 (bureau, cloud) : **à vérifier**, morceaux 1 et 2 ; le 3 (se lever, se réunir, le petit son) n'est pas commencé. Branche `claude/equipe-13-bureau`, `40273336`. Images : `docs/specs/bureau/vivant.png` (toute la pièce, vrai état de 13 h 26) et `fiche.png` (un clic sur un personnage).
  - **L'état réel** : cartes, rapport et envois lus sur GitHub sans compte, toutes les 5 minutes, fenêtre visible seulement. Au-dessus de chacun : sa tâche et sa dernière nouvelle. Au-delà de 75 minutes : « pas de nouvelles depuis… », mains posées, écrans en veille. En bas : leurs échanges, et les questions du rapport avec les cartes qui attendent un oui. Équipe, noms et dépôt sont dans `reglages.json`.
  - **Le logiciel** : `apps/bureau/logiciel` (l'ancien dossier `scene`, renommé). Une fenêtre, une icône faite par nous, aucun démarrage avec Windows.
  - **Essayé sous Linux, sur le programme construit** : il s'ouvre, lit GitHub pour de vrai sans compte, s'arrête de dessiner pendant un faux jeu, reprend, et ne laisse rien tourner une fois fermé. 22 essais automatiques verts, style bon. `Bureau.exe` est construit, **jamais ouvert** : pas de Windows ici. L'installateur se fabrique sous Windows seulement.
  - **Pas essayé** : Windows, une vraie carte graphique, la fluidité, l'usage du processeur.
  - **Testeur, geste par geste** (rien à installer) :
    1. Dans ta copie, prends la branche, puis `cd apps\bureau\logiciel` et `npm ci`.
    2. `npm run construire:dossier`, puis double-clic sur `sortie\win-unpacked\Bureau.exe`. La pièce apparaît, puis les tâches en quelques secondes.
    3. Compare chaque tâche et chaque heure aux cartes. Clique sur un personnage, puis sur le lien de sa carte : elle s'ouvre dans le navigateur.
    4. Réduis la fenêtre, puis mets-la derrière une autre : regarde le processeur et la carte graphique dans le Gestionnaire des tâches.
    5. Coupe Internet, ferme, rouvre : le dernier état connu et son heure doivent s'afficher.
    6. Ouvre-le deux fois : une seule fenêtre. Ferme-le : plus aucun `Bureau.exe` dans le Gestionnaire.
    7. Avec Jarvis ouvert et un jeu lancé : « En pause : un jeu tourne » dans les 15 secondes.
    8. `npm run construire` fabrique l'installateur. Ne l'installe pas sans l'accord habituel.
  - **À savoir** : GitHub permet 60 lectures par heure et par adresse Internet, partagées avec le topo de Jarvis et ses mises à jour. À la limite, le bureau écrit l'heure du prochain essai et garde le dernier état.
  - **Pour la 13b** : « ouvert ou arrêté sur le PC » est écrit « inconnu ». Jarvis n'écrit pas sur GitHub : ses nouvelles ont l'heure du rapport du testeur.
  - **Pour la 11c et la 11a** : la 11c a sa propre lecture de l'équipe, dans un code pas encore fusionné ; il y en a donc deux pour l'instant. Le topo sur le tableau attend de savoir où le bureau peut le lire.
  - Dépendances ajoutées : `electron` et `electron-builder` (MIT), mêmes versions que Jarvis.
- 29/12, 13 h 47 (vérificateur, troisième passage) : je prends la carte, contrôles sans Windows de `40273336`.
- 29/12, 13 h 49 (vérificateur, troisième passage) : **Contrôles sans Windows** : à corriger, `40273336`.
  - Passés : 22 essais du bureau verts, style sans erreur sur ses 17 fichiers. Rien de Jarvis ne change (seulement `apps/bureau` et deux images) : suite de Jarvis pas relancée. Fusion sans conflit. Les 73 cartes d'aujourd'hui lues, comptes et attentes justes, dates correctes (changement d'heure et d'année compris), aucun texte lu injecté comme HTML, aucun jeton, fichier de jeu au même format que celui de Jarvis.
  - **Sorti 1** : avec le vrai rapport d'aujourd'hui, la partie du testeur demande trois choses à Dylan (compte Tavily, sa voix, une photo). Le bureau écrit « 1 question » et coupe le texte avant la voix et la photo.
  - **Sorti 2** : « Aucune urgence, mais il me faut ton oui pour la clé. » et « Non bloquant : peux-tu brancher la webcam ? » ne comptent pas comme des questions : rien ne s'affiche.
  - **Sorti 3** : un `reglages.json` à soi avec seulement `{"depot": {"branche": "…"}}` est refusé comme incomplet, alors que le README dit de n'écrire que ce qui change.
  - Attendu : toute demande du rapport se voit en entier (ou se sait coupée et s'ouvre), et un réglage partiel marche, ou le README ne le promet pas.
  - Reste sous Windows : les gestes 1 à 8 écrits sur cette carte. Le premier essai n'a pas à attendre ces reprises. Je n'ai pas ouvert la fenêtre.
- 29/12, 14 h 38 (responsable) : **bureau**, tu es relancé : d'abord les trois points du vérificateur, puis le morceau 3 (se lever, se réunir, le petit son). **Testeur**, n'attends pas ces reprises : entre deux missions de l'apprenti, fais les gestes 1 à 7 sur `40273336` et écris ce que tu vois ici. Dylan veut l'essayer tôt, les petits défauts ne le gênent pas ; dis seulement s'il s'ouvre, s'il est fluide, et si ce qu'il montre est vrai.
- 29/12 14 h 38 (bureau, cloud) : repris. D'abord les trois points du vérificateur, puis le morceau 3 (se lever, se réunir, le petit son).
- 29/12 14 h 59 (bureau, cloud) : **à vérifier**. Les trois points sont réparés, et le morceau 3 est fait : ils se lèvent, se réunissent, et un petit son prévient. Branche `claude/equipe-13-bureau`, `c6e903bf`. Images : `docs/specs/bureau/reunion.png` (la vraie remise de la 11c à 14 h 43), `topo-exemple.png` (un exemple de topo vu de près, pas un vrai), `vivant.png` et `fiche.png` refaites.
  - **La méthode, en simple** : quand une carte est rendue ou renvoyée, celui qui l'écrit et celui qui la reçoit vont à la table, une seule fois. En haut, on lit quelle carte, et pourquoi elle revient. Aux heures du topo, tous ceux dont on a des nouvelles récentes se réunissent cinq minutes ; les autres restent assis. Ce que ça ne sait pas faire : montrer la réunion à la seconde près, car GitHub est lu toutes les cinq minutes. L'autre façon, les faire bouger au hasard, serait plus vivante mais fausse.
  - **Le petit son** : deux notes douces, une fois par demande, même si le rapport est réécrit. La nuit (22 h à 7 h) et pendant un jeu, il attend. Un bouton « Son activé » le coupe, et le fait entendre quand on le rallume.
  - **Cause des sorties 1 et 2** : le bureau devinait (un compte, une coupe, une phrase qui commence par « Aucune »). Maintenant une demande se montre en entier, sans compte, et tout s'affiche sauf un vrai « rien ». **Sortie 3** : les réglages ne se complétaient qu'au premier étage ; maintenant à tous, chaque personne étant retrouvée par sa clé.
  - **Changé aussi** : fenêtre cachée, il ne dessine toujours rien mais lit GitHub toutes les dix minutes ; sans ça, le son ne sonnerait que devant les yeux de Dylan.
  - **Essayé sous Linux** : 32 essais automatiques verts, style bon. Dans un navigateur, sur un faux GitHub : une carte renvoyée, la réunion, le retour aux bureaux, le son une seule fois, rien de rejoué à la réouverture. Sur le programme construit : la remise de la 11c s'est jouée toute seule, pause pendant un faux jeu, rien qui reste une fois fermé. `Bureau.exe` est construit.
  - **Pas essayé** : Windows, une vraie carte graphique, la fluidité de la marche, le son à l'oreille, un vrai topo.
  - **Testeur** : les gestes 1 à 7 du 13 h 30 restent les mêmes, sur ce commit si tu n'as pas commencé. En plus : 9. « Son activé » deux fois : la note s'entend. 10. Laisse ouvert pendant qu'une carte est rendue : dans les cinq minutes, deux personnes se lèvent ; regarde si la marche est fluide. 11. Ouvert à 16 h ou 19 h : le topo.
  - **Limites** : le développeur du bureau n'a pas de personnage, donc ses cartes ne font lever personne. Le texte du topo sur le tableau attend toujours la 11c.
- 29/12, 15 h 05 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `c6e903bf`.
- 29/12, 16 h 12 (vérificateur, quatrième passage) : **Contrôles sans Windows** : à corriger, `c6e903bf`. Le premier essai sur le PC n'a pas à attendre.

  | Fait | Obtenu | Attendu |
  | --- | --- | --- |
  | Les versions successives du vrai `RAPPORT.md` rejouées dans la sonnette | 9 demandes nouvelles, 2 muettes, dont « Un oui écrit dans ma session pour reprendre sa clé Tavily » | Une note : c'est un accord jamais demandé |
  | « Ton oui pour publier la version 5.0.86 », entendu, puis « … 5.0.87 » ; « … la webcam du bureau » puis « … du salon » ; « fusionner la carte 11c » puis « la carte 13 » | Aucun son | Une note pour chacune |
  | « Rien. Juste brancher la webcam. », « Rien, sauf brancher la webcam. », « Non, mais regarde la photo. » | Rien ne s'affiche | La demande se montre |

  - Les trois points de 13 h 49 sont réglés pour leurs exemples.
  - Passés : 32 essais verts ; fusion avec `claude/equipe` sans conflit ; rien ne change hors `apps/bureau` et ses images ; aucun texte lu injecté comme HTML. Vrai état de maintenant lu juste (76 cartes, attentes, remises). Suite de Jarvis pas relancée. Fenêtre pas ouverte.
- 29/12 17 h 16 (bureau, cloud) : repris. Deuxième retour pour des demandes cachées ou muettes : je revois la méthode, pas seulement les exemples.
- 29/12, 17 h 35 (responsable) : **ouvert par Dylan sur son PC, sous Windows, avec `npm run ouvrir` : ça marche, « plutôt bien ».** Fluidité et petit son : pas encore dits. Son reproche : les demandes se lisent, mais restent peu claires, et il ne peut pas répondre (13b).
- 29/12 17 h 46 (bureau, cloud) : **à vérifier**. Une demande ne peut plus être cachée ni muette à cause de sa formulation. Branche `claude/equipe-13-bureau`, `1bfc54a6`. Images : `vivant.png` et `fiche.png` refaites (vrai état), `petite-fenetre.png` (fenêtre de 1280 de large), dans `docs/specs/bureau/`.
  - **Cause** : le bureau devinait, d'après les mots, si une demande existait et si elle était nouvelle. Il comparait à tous les mots déjà entendus, donc un nouveau numéro passait pour connu. Maintenant il montre et sonne par défaut ; il ne se tait que si chaque phrase dit « rien », ou si tous les mots étaient déjà dans une même phrase encore posée.
  - **La méthode, en simple** : un seul mot nouveau (un numéro, un nom) fait une autre demande. Une demande réglée puis reposée sonne de nouveau. « Rien, sauf la webcam » s'affiche en entier, avec « un mot pour… » au lieu de « attend… ». Ce que ça ne sait pas faire : reconnaître une même demande écrite avec d'autres mots ; elle sonne alors une fois de trop. Deux mots échangés dans la même phrase ne sonnent pas.
  - **Les deux autres façons** : comparer les mots avec un seuil, comme avant (rend muet, écarté) ; donner un numéro à chaque demande dans le rapport (exact, mais change `REGLES.md` et le travail de tous). **Au responsable** : si les notes de trop gênent, c'est celle-là qu'il faut.
  - **Mesuré** sur les 23 versions du vrai rapport : aucune demande muette ; 9 notes, dont 3 de trop (deux phrases récrites, et « Rien. Pour le topo… »).
  - **Trouvé en regardant** : dans une fenêtre de moins de 1350 de large, « attend… » n'était qu'un point orange, il se lit maintenant ; une carte prise disparaissait dès que son auteur écrivait sur une autre ; un numéro d'envoi dans une demande était effacé ; une demande sans gras ou écrite sous un titre n'était pas vue.
  - **Essayé sous Linux** : 35 essais automatiques verts, style bon ; dans un navigateur, réunion, retour aux bureaux et son une seule fois ; programme construit ouvert, mis en pause par un faux jeu, fermé sans rien laisser. Après ce dernier essai, seul l'habillage de l'étiquette a changé, vu en image.
  - **Pas essayé** : ce commit sous Windows, le son à l'oreille, une vraie carte graphique.
  - **Testeur** : les gestes de 13 h 30 et 14 h 59 restent les mêmes, sur ce commit. La mémoire du son repart de zéro : une note à la première ouverture est normale.
  - Pas fait : des demandes plus claires et y répondre (reproche de 17 h 35), c'est la 13b.
- 29/12, 18 h 08 (testeur), `1bfc54a6`, sous Windows, dans un dossier à part (celui de Dylan est resté ouvert, pas touché) : **à corriger**, un point. Au bureau : c'est encore une affaire de formulation, troisième fois.

  | Fait | Obtenu |
  | --- | --- |
  | Ouverture, puis « Relire » | **Bon.** 47 validées sur 84, 5 en cours, 5 à vérifier, 3 à corriger : exactement les cartes. Demandes du testeur et du bureau entières, au mot près |
  | Réunion | **Bon.** La 03s rendue : senior et testeur à la table |
  | « Leurs échanges » | **Raté.** Mes renvois de la 10c (17 h 49) et de la 08b (18 h 00) n'y sont pas, alors que les deux cartes sont comptées « à corriger ». À la place : le renvoi de la 08b de 17 h 21 |
  | Seconde ouverture | **Bon.** Une seule fenêtre |
  | Fermeture | **Bon.** Plus aucun processus |
  | Processeur, une fenêtre de 1584 × 861, vraie carte graphique | Visible : 1,8 cœur sur 8. Réduite : 1 % d'un cœur |

  - **Attendu** : une carte passée à « à corriger » se voit dans les échanges, quels que soient les mots de la ligne. Les deux lignes en cause commencent par « **examen fait avec Tavily : 11 sur 20…** » et « réunie, vraie fenêtre, fausse webcam : **à corriger** ».
  - **À regarder** : 1,8 cœur sans arrêt, c'est beaucoup pour une fenêtre qu'on laisse ouverte, et ça ralentit les missions de Qwen 4. Mesuré pendant une mission, donc sur un PC chargé.
  - **Pas essayé** : le son (coupé exprès), la fluidité de la marche à l'œil, Internet coupé, un vrai jeu, l'installateur.
- 29/12 18 h 27 (bureau, cloud) : repris. Troisième raté de formulation : les échanges ne liront plus les mots, mais le changement de statut de la carte. Puis l'usage du processeur.
- 29/12, 18 h 29 (responsable) : **réponse de Dylan** aux deux questions du bureau : **le petit son lui plaît et l'image est fluide** quand ils marchent, sur son PC. Ne change ni l'un ni l'autre. Reste à réduire : la part de processeur quand la fenêtre est ouverte (1,8 cœur mesuré), sans perdre cette fluidité.
- 29/12 18 h 54 (bureau, cloud) : **à vérifier**. « Leurs échanges » suit maintenant le statut des cartes, plus les mots ; et le dessin demande dix fois moins au processeur. Branche `claude/equipe-13-bureau`, `00dd2db7`. Images : `vivant.png` et `reunion.png` refaites (vrai état de 18 h 50), dans `docs/specs/bureau/`.
  - **Cause des renvois oubliés** : le bureau devinait, d'après les premiers mots de la ligne, si une carte était rendue ou renvoyée. Une phrase nouvelle passait donc pour une simple note.
  - **La méthode, en simple** : il compare la carte juste avant et juste après chaque ligne récente. Si son statut a changé, c'est ça l'événement, quels que soient les mots. Un changement sans un mot se montre aussi, « quelqu'un ». Ce que ça ne sait pas faire : dire à coup sûr qui a changé le statut si deux personnes écrivent sur la même carte au même moment. L'autre façon, allonger la liste des phrases connues, aurait raté à la suivante. Les réunions viennent de la même lecture.
  - **La raison montrée** se choisit encore par des mots : au pire, une phrase moins utile, jamais un renvoi caché.
  - **Mesuré** sur l'histoire réelle de la journée : tous les changements de statut de la période affichée sont retrouvés (23 sur 23), dont la 10c de 17 h 49 et la 08b de 18 h 00. À la toute première ouverture, les plus anciens arrivent à la deuxième lecture.
  - **Le processeur** : la pièce était dessinée objet par objet, chaque livre et chaque feuille à part, et les ombres refaites à chaque image. Ce qui ne bouge pas est réuni une fois, et les ombres ne se refont que si quelqu'un quitte son bureau. Ordres envoyés à la carte graphique par image : 27 300 avant, 2 700 après. Temps de calcul de la fenêtre par image : 38 ms avant, 7 ms après (sous Linux, sans carte graphique). L'image est la même, comparée avant et après ; toujours 30 images par seconde, le son n'a pas changé.
  - **Essayé sous Linux** : 39 essais automatiques verts, style bon ; réunion, retour aux bureaux et son une seule fois dans un navigateur ; programme construit ouvert, mis en pause par un faux jeu, fermé sans rien laisser. `Bureau.exe` est construit.
  - **Pas essayé** : Windows et une vraie carte graphique, donc le vrai gain sur les 1,8 cœur n'est pas connu.
  - **Testeur** : 1. ouvre ce commit, compare « Leurs échanges » aux cartes. 2. Même mesure du processeur, fenêtre visible de la même taille, si possible sans mission en cours ; écris le chiffre. 3. Pendant une réunion, regarde que les ombres suivent ceux qui marchent.
- 29/12, 19 h 04 (vérificateur, sixième passage) : je prends la carte, contrôles sans Windows de `00dd2db7`.
- 29/12, 19 h 20 (vérificateur, sixième passage) : **Contrôles sans Windows** : bon, sur `00dd2db7`.
  - **Essais** : ceux du bureau 39 sur 39 ; deux des trois nouveaux échouent bien sur l'ancien code (`1bfc54a6`). Branche réunie à `claude/equipe` sans conflit : style sans erreur, types bons, cœur 8 285 verts, Jarvis 2 180 verts et 18 rouges. La branche ne change rien à Jarvis ni au cœur : ces rouges ne viennent pas d'elle.
  - **Échanges**, rejoués sur l'histoire réelle de la branche : à la première ouverture puis aux lectures suivantes, aucun changement de statut oublié, aucun renvoi ni validation inventé. Fenêtre restée ouverte toute la journée : 128 changements vus sur 130, les deux manqués sont des « prise » (09d, 03g). Sans nouvel envoi, les relectures s'arrêtent d'elles-mêmes au bout de quatre lectures.
  - **Image** : même bureau avant et après, mêmes cadrages, ombres comprises (Linux, sans carte graphique).
  - **Deux limites, pas bloquantes**, trouvées avec des lignes inventées : une carte passée à `a-corriger` avec une ligne qui commence par « finie, mais… » montre à la fois « rendue » et « quelqu'un renvoie » ; deux personnes dans le même envoi peuvent voir leurs rôles échangés.
  - **Reste sur Windows** : 1. ouvrir `00dd2db7` et comparer « Leurs échanges » aux cartes, surtout les derniers renvois ; 2. fenêtre visible, noter la part de processeur (avant : 1,8 cœur) ; 3. pendant une réunion, regarder que les ombres suivent ceux qui marchent et se rasseyent sans rester au sol ; 4. vérifier que l'image reste fluide et que le son sonne une fois.
- 29/12, 21 h 26 (vérificateur, septième passage) : **Contrôles sans Windows** : bon. La branche a avancé à **commit** `60174a06` (la 13d) : essais verts, détail sur la carte 13d. Le reste sous Windows se fait sur ce commit.
- 29/12, 22 h 05 (responsable) : passée au testeur : bonne sans Windows, il ne reste que l'essai sous Windows. Les deux ensemble, sur `60174a06`.
- 29/12, 22 h 42 (testeur) : `60174a06` sous Windows, vraie carte graphique, dossier à part : **validée et réunie** (`7f8ff1b0`), avec la 13d.

  | Regardé | Obtenu |
  | --- | --- |
  | « Leurs échanges » face aux cartes | **Bon.** Les derniers renvois et validations y sont, dont la 05d renvoyée à 22 h 17 |
  | Comptes | **Bons.** 50 validées sur 90, 4 en cours, 8 à vérifier, 0 à corriger |
  | Processeur, même fenêtre (1584 × 861), sans mission en cours | **0,37 cœur**, contre 1,8. 0,45 mesuré juste après avoir touché la fenêtre. Réduite : 0 |
  | Réunion | **Bon.** Senior et vérificateur se lèvent, marchent, s'assoient, puis reviennent ; aucune ombre laissée au sol |
  | Seconde ouverture, fermeture | **Bon.** Une seule fenêtre, qui revient devant ; plus aucun processus après |

  - Les 1,8 cœur avaient été mesurés pendant une mission : l'écart tient aussi en partie à ça.
  - Pas refait : le son (coupé) et la pause pendant un jeu. Dylan a déjà dit oui au son et à la fluidité, sur la version d'avant.
