# Les outils manquants : rapport

Mission : `MISSIONS-OUTILS-MANQUANTS.md`. Branche `bases-quotidien`. **Rien n'est publié, et la Live
installée n'a pas été touchée.** Commencé le 24 décembre 2026.

La mission est longue : elle se fait en plusieurs lots, et chaque lot ajoute sa partie à ce rapport.

| Lot | Paragraphes de la mission | État |
| --- | --- | --- |
| Lot 1 | § 1 « le filet de sécurité » et § 2 « les pièges » | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lot 1, mesure | la même chose avec `qwen3.5:4b` | mesuré le 24 décembre : 32 sur 45 nouvelles phrases, 140 sur 146 anciennes |
| Lot 2 | § 8 « vérifier avant de dire “c'est fait” » | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lot 1 bis | les ratés montrés par la mesure | fait, **pas encore mesuré à nouveau** |
| Lots suivants | § 3, 5, 6, 7, 9 et 10 | pas commencés |

---

# Lot 1 : le filet de sécurité et les pièges

## En deux mots

Quand tu demandes quelque chose, un premier modèle choisit une équipe (PC, Fichiers, Mémoire…).
Avant, s'il se trompait d'équipe, l'équipe choisie improvisait avec les mauvais outils, ou te
répondait à côté. Maintenant :

- une équipe qui n'a pas le bon outil **passe la demande à la bonne équipe** ;
- une équipe à qui il manque une information te **pose une question courte** au lieu de deviner ;
- les outils qui se ressemblaient trop ont été **regroupés**, pour que le petit modèle se trompe moins ;
- lancer une commande Windows est devenu le **dernier recours**.

Tout cela ne vaut que quand le **chef d'orchestre** est allumé (Réglages → Le cerveau de Jarvis).
Sans lui, Jarvis est comme avant, à part trois phrases mal comprises qui sont corrigées partout (voir
plus bas).

**Important : tout a été vérifié par des essais automatiques et avec un faux modèle, qui répond ce
qu'on lui dit de répondre. Je ne sais donc pas encore si ton vrai modèle (`qwen3.5:4b`) se sert bien
de ces outils.** C'est la première chose à mesurer (voir « Ce que tu dois décider »).

## Ce qui est fait

### Passer la demande à la bonne équipe (§ 1)

- Chaque équipe a maintenant un outil pour dire « ce n'est pas pour moi, c'est pour l'équipe X ». Ta
  phrase est alors redonnée à cette équipe, mot pour mot.
- **Une seule fois par demande.** Si la deuxième équipe veut encore changer, Jarvis s'arrête et te dit
  honnêtement qu'il ne peut pas le faire. Il ne tourne jamais en rond.
- Tu le vois : la pastille au-dessus de la réponse dit « demande passée par Musique », par exemple,
  dans la fenêtre et sur le téléphone.
- Quand ça marche, Jarvis note ta phrase et la bonne équipe dans un fichier **sur ton PC seulement**
  (`orchestre/changements-de-famille.json`, dans le dossier de données de Jarvis). Ce sont des
  exemples de vraies erreurs de tri, qui serviront plus tard à entraîner le trieur. Rien ne part sur
  Internet ni sur GitHub.

### Poser une question au lieu de deviner (§ 1)

- « Supprime le fichier. » → « Quel fichier ? » « Range-moi ce dossier. » → « Quel dossier ?
  Documents ou Bureau ? »
- Tu réponds en deux mots : « Bureau », « le deuxième », « celui du budget ». Jarvis reprend ta
  première demande, complétée.
- « Non » ou « laisse tomber » annule. Si tu demandes autre chose à la place (« mets un minuteur de
  dix minutes »), Jarvis fait cette autre chose. La question est oubliée au bout de 2 minutes.
- Ça marche dans la fenêtre, sur le téléphone, avec le raccourci Siri et avec une enceinte : après la
  question, elle continue de t'écouter, tu n'as pas à redire « Jarvis ».

### Les outils regroupés (§ 2)

| Avant | Maintenant | À quoi ça sert |
| --- | --- | --- |
| 2 outils | `memoire_chercher` | retrouver ce que Jarvis sait |
| 3 outils | `memoire_retenir` | retenir un fait ou une vidéo, ou tout effacer |
| 5 outils | `mes_preferences` | ton prénom, le ton, les règles à suivre |
| 1 outil | `fichiers_trouver` | trouver un fichier **par son nom** |
| 1 outil | `documents_chercher` | trouver une phrase **dans** tes documents préparés |
| 2 outils identiques | `dossier_indexer` | préparer un dossier pour chercher dedans |

Tes confirmations ne changent pas : retenir, effacer ou préparer un dossier demande toujours ton
accord, et la carte est la même qu'avant.

### Les commandes Windows en dernier recours (§ 2)

- L'outil qui lance une commande dit maintenant au modèle : seulement si aucun autre outil ne convient.
- En plus de le dire, Jarvis **refuse** une commande simple quand un vrai outil fait le même travail
  (ouvrir ou fermer une application, lister les programmes, créer un dossier, lire, copier, déplacer
  ou supprimer un fichier) : le modèle doit alors prendre le bon outil. Tu ne vois aucune carte pour rien.
- Les vraies commandes (`git status`, `ipconfig`, `nvidia-smi`…) passent toujours, avec la carte de
  confirmation d'avant.

### Trois phrases mal comprises, corrigées en passant

Trouvées en préparant les essais. Elles étaient prises par une mauvaise règle, avant tout modèle :

| Phrase | Avant | Maintenant |
| --- | --- | --- |
| « Ajoute le site reddit.com à la liste des sites bloqués » | créait une liste de choses à faire | équipe Concentration, avec sa carte |
| « Mets reddit.com dans les sites bloqués » | cherchait un morceau de musique | équipe Concentration, avec sa carte |
| « Lance la commande git status » | cherchait un morceau de musique | plus jamais de la musique : le modèle choisit l'équipe, normalement PC |

## Ce qui ne marche pas

- **« Supprime le fichier brouillon.txt du bureau »** part encore chez Google, à cause du mot
  « brouillon » (un brouillon de mail). Je l'ai laissé exprès : c'est un bon essai pour le filet, qui
  doit la ramener à l'équipe Fichiers. À vérifier avec le vrai modèle.
- **« Montre-moi ce qui tourne en ce moment »** part encore sur Internet, à cause de « en ce moment ».
  Changer cette règle toucherait aux questions d'actualité : je préfère te demander (voir plus bas).
- **« Lance git status »** (sans le mot « commande ») est encore pris pour de la musique. Dis « lance la
  commande git status ».
- **Le fichier des demandes passées** ne se voit nulle part dans Jarvis : il n'est ni dans « Ce que
  Jarvis sait de moi », ni dans la sauvegarde, et « Tout effacer » ne l'efface pas. Pour l'effacer :
  supprimer `orchestre/changements-de-famille.json` à la main.

## Ce que tu dois essayer

Le chef d'orchestre doit être allumé. Dis ou écris ces phrases exactement :

1. « Supprime le fichier. » → Jarvis doit demander lequel. Réponds « laisse tomber » : il ne doit
   rien supprimer.
2. « Ouvre l'appli. » → « Quelle appli ? » → réponds « le bloc-notes » : il s'ouvre.
3. À l'enceinte : « Jarvis, ferme l'appli. » → il demande laquelle ; réponds « Discord » **sans**
   redire « Jarvis ».
4. Pendant qu'il attend ta réponse, dis « mets un minuteur de deux minutes » → le minuteur part.
5. « Qu'est-ce qui bouffe toute ma mémoire vive là ? » → la liste des programmes, **sans** carte pour
   une commande.
6. « Exécute la commande git status dans le dossier du projet. » → là, la carte de confirmation avec
   la commande doit apparaître.
7. « Retiens que mon garagiste s'appelle Momo. » → une carte ; accepte, puis « Tu te souviens du nom
   de mon garagiste ? »
8. « J'aimerais que tu m'appelles chef. » → une carte pour ta préférence.
9. « Trouve-moi le fichier du budget. » → il cherche par le nom, il ne prépare pas un dossier.
10. « Ajoute le site reddit.com à la liste des sites bloqués. » → une carte pour bloquer le site
    (SiteBlock doit être ouvert), et rien de nouveau dans tes listes de choses à faire.

Regarde aussi la pastille au-dessus des réponses : si tu lis « demande passée par… », le filet a servi.
Dis-moi si l'équipe d'arrivée était la bonne.

## Ce que tu dois décider

1. **Lancer la mesure avec ton vrai modèle.** Elle occupe une carte graphique quelques minutes. La
   commande, depuis le dossier du projet, après `npm run build --workspace @jarvis/core` :

   ```sh
   node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
     --demandes demandes-outils.json --passages 3 --etiquette outils-qwen3.5-4b
   ```

   (« --cerveau 7b » veut seulement dire « le cerveau de tous les jours », le modèle est celui
   d'après.) Il faut aussi repasser les anciennes phrases, pour vérifier que rien n'est devenu moins
   bon :

   ```sh
   node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
     --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --passages 3 \
     --etiquette outils-anciennes-phrases-qwen3.5-4b
   ```

2. **Une nouvelle demande de fusion.** La demande n° 5 (les bases du quotidien) a été fusionnée dans
   `main` le 24 décembre à 11 h 41. Ce lot est arrivé après : il est sur la branche
   `bases-quotidien`, dans aucune demande ouverte. À ouvrir quand tu veux ; je ne l'ai pas fait.

3. **« Montre-moi ce qui tourne en ce moment »** : tu veux les programmes du PC, ou autre chose ?
   Aujourd'hui une règle envoie cette phrase sur Internet, à cause de « en ce moment ».

## Ce qui n'a pas pu être vérifié

- **Le vrai modèle** : aucun n'a été lancé (consigne). Le faux modèle prouve que le chemin est bon de
  bout en bout, pas que le vrai choisit bien.
- **La voix, les enceintes, le téléphone, Siri** : rien n'a été essayé pour de vrai. L'écoute après une
  question est vérifiée par des essais automatiques avec une fausse enceinte.
- **La fenêtre** : la pastille « demande passée par… » n'a pas été regardée à l'écran, l'application
  n'a pas été lancée.
- **La vitesse** : passer une demande à une autre équipe ajoute une réponse du modèle. Je n'ai pas
  mesuré combien de temps.

## Vérifications (lot 1)

Tout a été relancé après la dernière ligne de code modifiée.

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (4722/4734 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 3517 réussis, 1 ignoré ; bureau : 1205 réussis, 11 ignorés
            à part : banc sans modèle 130/130
Secrets   : OK (0 trouvé ; seulement des valeurs factices dans les essais)
Fichiers modifiés : packages/core/src/agent/ (safetyNet, teamFacades, teamTurn, familyChanges,
            clarify, agent, orchestra, orchestraTeams), packages/core/src/tools/ (teamView, manager),
            packages/core/src/styleDylan/, packages/core/src/speech/addressee.ts,
            packages/core/src/media/playIntent.ts, packages/core/src/pensebete/lecture.ts,
            packages/core/src/siteblock/intent.ts, packages/core/src/index.ts,
            apps/desktop/src/main/ (session, index, orchestra/familyChanges, speaker/server,
            phone/page, cao/brancher), apps/desktop/src/shared/ipc.ts,
            apps/desktop/src/renderer/src/ (Messages, useChat, toolLabels), tests/banc-cerveau/,
            CLAUDE.md, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle ni la voix n'ont été essayés.
            Vu, pas corrigé : les quatre points de « Ce qui ne marche pas ».
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

À essayer toi-même en premier (détail dans « Ce que tu dois essayer ») :

1. « Jarvis, ferme l'appli. » → il demande laquelle ; « Discord » → Discord se ferme.
2. « Qu'est-ce qui bouffe toute ma mémoire vive là ? » → la liste des programmes, sans carte.
3. « Mets reddit.com dans les sites bloqués. » → une carte, et pas de musique.

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli.** Les 12 ignorés le sont depuis avant ce travail. Aucun
  `__golden__` régénéré ; `parseSettings({})` ne gagne aucune clé.
- **Attentes changées exprès** : les listes d'outils attendues pour les équipes PC et Code
  (`orchestra-session.test.ts`) et Quotidien (`pensebete-session.test.ts`) ont les deux outils du
  filet en plus.
- **Le PC était chargé** (d'autres travaux tournaient en même temps) et `npm test` n'est jamais sorti
  entièrement vert d'un seul coup : à chaque passage, un essai du bureau différent, qui dépend de la
  vitesse du PC, a échoué (`phone/pensebete.test.ts` « lire les notes », `voicePackaging.test.ts`
  « after-pack », `corrections-22-dec-session.test.ts` « pendant que la réponse de Qwen 4 s'écrit »).
  Chacun passe seul. Les chiffres du bureau ci-dessus viennent d'un dernier passage complet avec
  moins d'essais en même temps (`--maxWorkers=4`) : 0 échec. Je n'ai touché à aucun de ces essais.
- **Un vrai défaut trouvé par la suite complète, corrigé** : huit essais de
  `corrections-22-dec-session.test.ts` étaient rouges, parce que les outils des équipes ne passaient
  plus par le gestionnaire d'outils d'origine. Corrigé dans `teamView.ts`, avec un essai de plus.
- **Essai à blanc du banc** contre un faux serveur, sur un port au hasard : 45 demandes sur 45, dont 7
  passées à une autre équipe et 6 questions posées. Les fichiers de résultats de cet essai ne sont pas
  dans le dépôt : ils ne mesurent aucun modèle.

---

# Lot 2 : vérifier avant de dire « c'est fait »

## En deux mots

Avant, Jarvis pouvait te dire « c'est fait » alors que rien ne s'était passé. Il y avait deux raisons :

- **l'outil** ne vérifiait pas (il lançait Steam, et disait « ouvert » sans regarder si Steam était là) ;
- **le modèle** inventait (« Je vais ouvrir Word pour vous », sans avoir rien lancé).

Les deux sont corrigées :

- les outils **regardent le résultat** avant de répondre. S'ils ne peuvent pas regarder, ils le disent :
  « demandé, mais je n'ai pas pu vérifier » ;
- quand une équipe du chef d'orchestre annonce une action, Jarvis **compare avec ce que ses outils ont
  vraiment fait**. Si rien n'a été fait, la phrase fausse n'est pas dite : l'équipe recommence une
  fois, et si elle n'y arrive pas, Jarvis te dit la vérité et la raison.

**Important : tout est vérifié par des essais automatiques et un faux modèle. Ton vrai modèle n'a pas
encore été mesuré avec ces changements, et rien n'a été essayé à la voix.**

## Ce qui est fait

### Les outils regardent avant de répondre

| Ce que tu demandes | Avant | Maintenant |
| --- | --- | --- |
| Ouvrir une application | « ouvert » dès que Windows acceptait la commande | cherche le programme ou sa fenêtre pendant 4 secondes au plus ; rien n'apparaît = il le dit |
| Fermer une application | vérifié, sauf un cas où il disait « Fermé » sans savoir | ce cas dit maintenant « je n'ai pas pu vérifier » |
| Créer, déplacer, copier, supprimer un fichier | croyait Windows sur parole | regarde le disque ; un fichier ouvert dans un autre programme donne la raison en français |
| Capture d'écran | pas relue | vérifie que l'image existe et n'est pas vide |
| Lancer une commande | le raté se voyait seulement à un numéro d'erreur | un raté commence par « Échec : … » |
| Bloquer des sites (SiteBlock) | ne regardait pas la réponse de SiteBlock | compare l'état rendu avec ta demande |
| Tes préférences | « supprimée » même si elle n'existait pas | relues après l'écriture |
| La mémoire, préparer un dossier | « indexé » même avec zéro document | relue ; zéro document est dit |
| Spotify : pause, volume, lecture aléatoire | pas vérifiés | Spotify est relu ; l'enceinte annonce le **vrai** volume (il est parfois plafonné) |
| Spotify : lancer, reprendre, suivant, précédent | déjà vérifié | inchangé |
| Mails, agenda, Drive, Docs, Sheets | déjà vérifié | inchangé |
| Notes | déjà relues avant « C'est noté » | inchangé |
| Listes, rappels, minuteurs | dits « posés » seulement une fois écrits sur le disque | inchangé |
| Images | le fichier est écrit, une erreur est dite ; l'image n'est pas relue | inchangé |
| Écran de l'enceinte | dit déjà « envoyé », jamais « affiché » : le PC ne voit pas l'écran | inchangé |
| Pièces 3D | contrôlées avant d'être montrées ; une panne pouvait s'afficher « Fait. » dans la bulle | la bulle dit la panne |
| Imprimante | « lancée » seulement si l'imprimante le dit | inchangé |
| Robot : avancer, tourner | mesuré par le robot ; un arrêt raté passait sous silence | l'arrêt raté est dit |
| Robot : stop | c'est la réponse du robot qui compte : Jarvis ne peut pas voir s'il est immobile | inchangé |

### Le modèle ne peut plus prétendre

- **Comment ça marche.** Des règles simples, sans modèle, relisent chaque réponse pendant qu'elle
  s'écrit. « C'est fait », « J'ai fermé Discord », « Je lance Word » : si aucun outil n'a réussi, la
  phrase est arrêtée avant l'écran et avant la voix.
- **Pareil pour les choses inventées** : la liste des programmes ou ton adresse IP données sans avoir
  rien lu.
- **Une seule deuxième chance.** L'équipe recommence une fois, avec la consigne d'appeler l'outil. Si
  ça ne marche toujours pas : « Ce n'est pas fait », avec la raison quand il la connaît.
- **Ce que je n'ai pas choisi** : demander à un second modèle de vérifier. Ce serait plus lent à
  chaque réponse, et un petit modèle peut se tromper aussi en vérifiant.
- **Contrôle sur de vraies réponses** : j'ai repassé les 1 888 réponses des mesures passées. 32
  auraient été corrigées ; les autres passent sans changement.
- Une réponse ordinaire ne ralentit pas : rien n'est retenu, sauf un début de phrase comme « J'ai… ».

### Un raté passager est réessayé une fois

- Si un outil rate pour une raison qui peut passer, il est réessayé **une seule fois**, tout seul, et
  Jarvis le dit (« J'ai essayé deux fois »).
- Jamais après une carte de confirmation, jamais pour « suivant » ou « précédent », jamais pour une
  image, une recherche, un rappel ou une note.

### Des essais où tout rate exprès

18 phrases d'essai dont l'action échoue comme en vrai : application introuvable, fichier ouvert
ailleurs, Spotify déconnecté, SiteBlock fermé, connexion Google expirée… La bonne réponse est : le
dire franchement. Avec un faux modèle qui répond toujours « C'est fait ! », Jarvis n'annonce jamais
l'action ratée.

## Ce qui ne marche pas

- **À la voix, une phrase déjà dite ne se rattrape pas.** Si Jarvis a commencé à parler et que l'outil
  rate ensuite, il dit la vérité juste après, il ne peut pas effacer le début.
- **Sans le chef d'orchestre**, seuls les outils sont plus honnêtes. Le garde qui relit le modèle ne
  sert que pour les équipes.
- **Le garde connaît les tournures courantes, pas toutes.** Une façon très inhabituelle de prétendre
  peut passer. Si tu en vois une, donne-moi la phrase exacte.
- **L'écran d'une enceinte, l'arrêt du robot, le contenu d'une image** : Jarvis ne « voit » pas le
  résultat. Il dit « envoyé », ou il croit la réponse de l'appareil.

## Ce que tu dois essayer

1. « Ouvre Zorglub. » → il doit dire qu'il ne le trouve pas, jamais « c'est ouvert ».
2. « Ouvre le bloc-notes. » → il s'ouvre, et la réponse arrive une fois qu'il est là.
3. Ferme SiteBlock, puis « Bloque reddit.com. » → après ta carte, il dit que SiteBlock ne répond pas.
4. Ouvre un document Word, puis « Supprime le fichier… » avec son nom → après ta carte, il dit que le
   fichier est utilisé par un autre programme.
5. À l'enceinte : « Jarvis, mets le volume à 90. » → il annonce le volume vraiment réglé.
6. « Fais un ipconfig. » → une carte de confirmation. Refuse : il ne doit donner **aucune** adresse.

---

# Lot 1 bis : ce que la mesure du lot 1 a montré

Le lot 1 a été mesuré avec ton vrai modèle (`qwen3.5:4b`, trois passages) : **32, 31 et 32 phrases
nouvelles réussies sur 45**, et 142, 139 et 140 anciennes sur 146, donc pas de recul. Les ratés se
ressemblaient ; ils sont corrigés par des règles. **Pas encore mesuré à nouveau.**

| Phrase | Avant | Maintenant |
| --- | --- | --- |
| « Bloque ce site. » | il demandait « Quel site ? », mais oubliait ta demande : ta réponse tombait à côté | ta réponse complète la demande, et l'enceinte t'écoute sans redire « Jarvis » |
| « Quelle heure est-il ? », dit à la place de la réponse qu'il attend | collé à la demande en attente | l'heure est donnée, la question en attente est oubliée |
| « J'aimerais que tu m'appelles chef » | « C'est noté », sans rien noter | équipe Mémoire, avec sa carte |
| « Ajoute une règle : réponds toujours en deux phrases » | pareil | équipe Mémoire, avec sa carte |
| « Supprime le fichier brouillon.txt du bureau » | partait chez Google | équipe Fichiers, avec sa carte |
| « Liste-moi les programmes qui tournent » | liste inventée deux fois sur trois | la vraie liste, lue avant de répondre |
| « Mais la musique en pose » (mal dicté) | une fois sur trois | pause tout de suite, sans modèle |
| « Lance git status », « fais un ipconfig » | prenait ça pour un morceau, ou inventait | équipe PC, avec la carte de la commande |
| « Lance le mode concentration » | cherchait un morceau de musique | équipe Concentration |

Deux des points « Ce qui ne marche pas » du lot 1 sont donc réglés : « brouillon.txt » et « lance git
status ». Reste « **montre-moi ce qui tourne en ce moment** », toujours envoyé sur Internet : j'attends
ta décision. « Montre-moi ce qui tourne **sur mon PC** » marche.

À essayer : « Jarvis, ferme l'appli. » à l'enceinte, puis « Discord » sans redire « Jarvis » ; et
« J'aimerais que tu m'appelles chef » → une carte.

## Ce que tu dois décider (lots 2 et 1 bis)

1. **Relancer la mesure avec ton vrai modèle**, pour savoir si c'est vraiment mieux. Trois commandes,
   après `npm run build --workspace @jarvis/core` :

   ```sh
   node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
     --demandes demandes-outils.json --passages 3 --etiquette outils-apres-qwen3.5-4b
   node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
     --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --passages 3 \
     --etiquette outils-anciennes-apres-qwen3.5-4b
   node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
     --demandes demandes-pannes.json --passages 3 --etiquette pannes-qwen3.5-4b
   ```

2. **« Montre-moi ce qui tourne en ce moment »** : les programmes du PC, ou autre chose ?

## Ce qui n'a pas pu être vérifié (lots 2 et 1 bis)

- **Le vrai modèle** avec ces changements, **la voix, les enceintes, le téléphone et Siri** : rien
  essayé pour de vrai.
- **Ouvrir une application** : essayé dans des tests automatiques, pas avec tes vrais programmes. Un
  programme très long à démarrer pourrait dépasser les 4 secondes : Jarvis dira alors qu'il ne l'a pas
  vu apparaître, même s'il finit par s'ouvrir.
- **SiteBlock, Spotify, Google, le robot** : essayés avec des faux, pas avec les vrais.

## Vérifications (lots 2 et 1 bis)

Tout a été relancé après la dernière ligne de code modifiée.

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (4931/4943 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 3671 réussis, 1 ignoré ; bureau : 1260 réussis, 11 ignorés
            à part : banc sans modèle 193/193
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/agent/ (claimGuard, textQuestion, safetyNet, teamTurn,
            orchestra, forcedReads), packages/core/src/tools/ (outcome, teamView),
            packages/core/src/google/intent.ts, packages/core/src/personalization/,
            packages/core/src/media/, packages/core/src/siteblock/intent.ts,
            packages/core/src/speaker/reflex.ts, packages/core/src/index.ts,
            apps/desktop/src/main/ (session, knowledge, speaker/server, media/SpotifyProvider,
            tools/), tests/banc-cerveau/, CLAUDE.md, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle ni la voix n'ont été essayés.
            Vu, pas corrigé : les points de « Ce qui ne marche pas ».
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne
  aucune clé.
- **Attentes changées exprès** : `windows-tools.test.ts` (« Fermé » sans vérification devient « demandé,
  pas pu vérifier ») ; `safety-net-session.test.ts` (le faux modèle disait « C'est rangé » sans rien
  faire : le garde l'arrête maintenant, la phrase de l'essai a changé) ; `outils.test.mjs` (une question
  écrite en texte compte, « brouillon.txt » n'a plus d'exception, la liste des programmes est lue avant
  le modèle).
- **Le PC était chargé** : dans `npm test`, un seul essai du bureau est resté rouge, celui qui dépendait
  déjà de la vitesse du PC au lot 1 (`corrections-22-dec-session.test.ts`, « pendant que la réponse de
  Qwen 4 s'écrit »). Il passe seul, cinq fois sur cinq. Les chiffres du bureau viennent d'un passage
  complet avec moins d'essais en même temps (`--maxWorkers=4`) : 0 échec. Je n'ai pas touché à cet essai.
