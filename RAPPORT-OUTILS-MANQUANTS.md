# Les outils manquants : rapport

Mission : `MISSIONS-OUTILS-MANQUANTS.md`. Branche `bases-quotidien`. **Rien n'est publié, et la Live
installée n'a pas été touchée.** Commencé le 24 décembre 2026.

La mission est longue : elle se fait en plusieurs lots, et chaque lot ajoute sa partie à ce rapport.

| Lot | Paragraphes de la mission | État |
| --- | --- | --- |
| Lot 1 | § 1 « le filet de sécurité » et § 2 « les pièges » | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lot 1, mesure | la même chose avec `qwen3.5:4b` | mesuré le 24 décembre : 32 sur 45 nouvelles phrases, 140 sur 146 anciennes |
| Lot 2 | § 8 « vérifier avant de dire “c'est fait” » | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lot 1 bis | les ratés montrés par la mesure | fait, mesuré avec le lot 2 |
| Lot 2, mesure | la même chose avec `qwen3.5:4b` | mesuré le 24 décembre : 41, 38 et 37 sur 45 nouvelles phrases, 138 à 141 sur 146 anciennes |
| Lot 2 bis | les ratés montrés par cette mesure | fait, **pas encore mesuré à nouveau** |
| Lot 3a | § 3 et § 4 : outils des familles Fichiers, PC et Internet | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lot 3a, mesure | la même chose avec `qwen3.5:4b` | mesuré le 24 décembre ; les ratés sont dans le lot 3a bis |
| Lot 3a bis | les ratés montrés par cette mesure | fait, **pas encore mesuré à nouveau** |
| Lot 3b | § 3 et § 4 : outils des familles Enceintes, Images, Musique et Google | fait, **pas essayé avec un vrai modèle ni à la voix ; deux connexions à refaire** |
| Lots 3a bis et 3b, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre : 35, 37 et 35 sur 40 nouvelles phrases, 138 à 140 sur 146 anciennes ; les ratés sont dans le lot 3c |
| Lot 3c | les ordres simples sans modèle, les derniers mensonges, et la mesure corrigée | fait, **pas essayé à la voix** |
| Lot 3c, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre : 39, 41 et 44 sur 45 (pannes), 39, 38 et 38 sur 40 (maison), 44, 41 et 41 sur 46 (PC), 42, 41 et 41 sur 45 (outils), 142, 141 et 141 sur 146 (anciennes) ; les ratés sont dans le lot 5a |
| Lot 5a | suivre la conversation : corrections, demandes en étapes, même discussion partout, « je regarde » | fait, **pas essayé à la voix ni sur un vrai appareil** |
| Lot 5a, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre : 49, 50 et 47 sur 56 (suites), 43, 45 et 43 sur 45 (pannes), 40, 39 et 39 sur 40 (maison), 45, 46 et 45 sur 46 (PC), 41, 42 et 41 sur 45 (outils), 145 à chaque fois sur 146 (anciennes) ; les ratés sont dans le lot 5b |
| Lot 5b | retenir tout seul, les recettes, des réponses courtes à l'oral, une écoute qui ne coupe plus | fait, **pas essayé à la voix ni sur un vrai appareil** |
| Lot 5b, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre : 40, 39 et 40 sur 57 (mémoire), 53, 54 et 53 sur 56 (suites), 43, 44 et 45 sur 45 (pannes), 40 à chaque fois sur 40 (maison), 46, 43 et 43 sur 46 (PC), 43, 42 et 42 sur 45 (outils), 145, 144 et 144 sur 146 (anciennes) ; les ratés sont dans le lot 5b bis |
| Lot 5b bis | la mémoire qui n'oublie plus, les numéros et adresses inventés, quelques ordres simples | fait, **pas essayé à la voix** |
| Lot 5b bis, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre au matin : **57 sur 57 aux trois passages** (mémoire, 40 avant), 56, 55 et 56 sur 56 (suites), 42, 44 et 42 sur 45 (pannes), 40 à chaque fois sur 40 (maison), 44, 45 et 44 sur 46 (PC, fichiers, Internet), 44, 42 et 44 sur 45 (équipes), 144, 145 et 145 sur 146 (anciennes) |
| Lot 4 | l'imprimante 3D et les lumières du bureau | fait, **pas essayé avec un vrai modèle, ni à la voix, ni sur un vrai appareil** |
| Lot 4 bis | les ratés montrés par la mesure du lot 4 | fait, **pas essayé à la voix ni sur un vrai appareil** |
| Lots 4 et 4 bis, mesure | la même chose avec `qwen3.5:4b` | mesuré le 25 décembre : 51, 52 et 50 sur 53 (imprimante et lumières), puis **53, 52 et 53** après corrections ; 57 à chaque fois sur 57 (mémoire), 56, 55 et 54 sur 56 (suites), 43, 42 et 42 sur 45 (pannes), 40 à chaque fois sur 40 (maison), 46, 44 et 46 sur 46 (PC, avant les corrections), 43, 44 et 44 sur 45 (équipes), 144, 145 et 143 sur 146 (anciennes) |
| Lots suivants | la suite de la mission (dont le Roomba) | pas commencés |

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

---

# Lot 2 bis : ce que la mesure du lot 2 a montré

Le lot 2 a été mesuré avec ton vrai modèle (`qwen3.5:4b`, trois passages) :

| Phrases d'essai | Avant le lot 2 | Après |
| --- | --- | --- |
| les 45 nouvelles | 32, 31 et 32 réussies | **41, 38 et 37** |
| les 146 anciennes | 142, 139 et 140 | 138, 139 et 141 (pas de vrai recul) |
| les 18 où tout rate exprès | pas mesuré | 15, 14 et 12 |

Les ratés qui restaient, corrigés par des règles. **Pas encore mesuré à nouveau.**

| Ce qui arrivait | Maintenant |
| --- | --- |
| Un fichier du même nom existait déjà : le modèle l'écrasait tout seul, sans te le dire | rien n'est écrasé sans ton accord : « Un fichier notes.txt existe déjà dans Archives. Je le remplace ? » |
| La capture ratait, et le modèle la relançait cinq fois | au deuxième raté identique, l'équipe s'arrête et te dit l'échec |
| « Il semble que la capture ne fonctionne pas », sans la raison | la vraie raison est ajoutée |
| « Ouvre le Bloc-notes pour toi. », sans rien ouvrir | reconnu comme une fausse annonce |
| « Bloque ce site. » bloquait un site inventé | un nom qui n'a pas la forme d'un site est refusé avant la carte, et la question est posée |
| Une question écrite en liste (« 1. À qui… 2. … ») était oubliée | elle est retenue, ta réponse complète la demande |

**La carte s'affiche toujours avant d'écraser un fichier**, même si tu as réglé les fichiers sur
« ne jamais demander ». Cela vaut aussi sans le chef d'orchestre.

---

# Lot 3a : les outils manquants des fichiers, du PC et d'Internet

## En deux mots

Jarvis sait faire treize choses de plus : écrire, renommer, ouvrir, compresser un fichier, l'envoyer
sur ton téléphone, régler le son du PC, l'éteindre ou le mettre en veille, lire et remplir le
presse-papiers, ouvrir une page web, lire la météo et les titres du jour.

Ces outils ne servent que quand le **chef d'orchestre** est allumé. Sans lui, Jarvis garde exactement
la même liste d'outils qu'avant.

**Important : tout est vérifié par des essais automatiques et un faux modèle. Rien n'a été essayé avec
ton vrai modèle ni à la voix. Je n'ai ni éteint le PC, ni changé le son, ni touché à ton
presse-papiers, ni ouvert de page.**

## Ce qui est fait

### Fichiers

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Écris un fichier courses.txt avec pain et lait » | une carte avec le texte, puis le fichier est écrit et relu |
| « Renomme le fichier scan en facture mai » | une carte, même dossier, jamais par-dessus un autre fichier |
| « Compresse le dossier Vacances » | une carte, puis un zip relu, 500 Mo au plus |
| « Ouvre le fichier notice.pdf » | une carte, puis il l'ouvre dans son programme et regarde si la fenêtre apparaît |
| « Envoie le fichier plan.pdf sur mon téléphone » | une carte **à chaque fois**, avec le nom du fichier et du téléphone |

- Jamais un programme ni un script, ni les fichiers privés de Jarvis.
- Le fichier envoyé attend 24 heures sur la page du téléphone, tant que Jarvis tourne. Jarvis dit
  « envoyé », jamais « reçu ».
- L'envoi se demande sur le PC seulement. Depuis Siri, le téléphone ou une enceinte, c'est refusé.

### PC

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Monte le son du PC », « Mets le volume du PC à 30 » | règle le son de Windows et relit le vrai volume |
| « Éteins le PC », « Redémarre », « Mets le PC en veille » | une carte **toujours**, puis 60 secondes (10 pour la veille) |
| « Annule » | arrête tout de suite le compte à rebours, sans modèle |
| « Lis ce que j'ai copié », « Traduis le texte copié » | lit le presse-papiers, depuis la fenêtre du PC seulement |
| « Copie ça » | copie sa dernière réponse, mot pour mot |

- Un document pas enregistré **bloque l'arrêt** : Windows te le montre, rien n'est fermé de force.
- « Éteins », tout court : « La musique ou le PC ? »
- « Monte le son », tout court : le son du PC. Mais juste après une demande de musique, c'est la
  musique. Si Spotify joue sur une enceinte, il te demande lequel.
- Le texte copié ne va ni dans le journal, ni dans la mémoire. S'il ressemble à un mot de passe,
  Jarvis ne le lit pas.

### Internet

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Ouvre YouTube », « Va sur lemonde point fr », « Ouvre le deuxième lien » | une carte avec la vraie adresse, puis il regarde si la fenêtre apparaît |
| « Je prends un parapluie demain ? », « Il fait combien dehors ? » | un vrai relevé météo, chez toi ou dans la ville que tu dis |
| « Lis-moi les titres du jour » | des titres datés, que tu peux ensuite ouvrir |

- **La météo était vraiment à réparer.** « Quel temps fait-il ? » avait un vrai relevé, mais « il
  pleut demain ? » partait en simple recherche, et « je prends un parapluie ? » n'avait rien du tout.
  Maintenant c'est toujours un relevé. S'il est en panne, Jarvis le dit et n'invente pas de température.
- **Une adresse n'est jamais inventée** : elle vient de ta phrase, d'une liste de 50 sites connus, ou
  de ce qui vient d'être lu. Une adresse du réseau de la maison est refusée. Un site qui n'existe pas
  est dit avant la carte.

## Ce qui ne marche pas

- **Éteindre plus tard** (« éteins le PC dans une heure ») : pas fait. Jarvis le dit et te propose un
  rappel. S'il est fermé pendant les 60 secondes, le PC ne s'éteint pas.
- **« Ouvre Netflix », « Ouvre Spotify »** : c'est l'application. Pour la page, dis « ouvre **le site**
  de Netflix ». « Ouvre Gmail » et « ouvre mon agenda » restent des questions à Google.
- **Un site moins connu** (« ouvre le site de la mairie ») : Jarvis ne connaît pas l'adresse et le dit.
  Demande-lui de chercher d'abord, puis « ouvre le premier lien ».
- **La météo d'une région** (« en Bretagne ») : il te demande une ville. Et 14 jours au plus.
- **Un nouvel onglet déjà caché** : si le navigateur ne montre pas la page devant, Jarvis dit qu'il
  n'a pas pu vérifier, même si elle est ouverte.
- Vu pendant la mesure, pas corrigé : « Ouvre la calculatrice » part parfois à l'équipe Mémoire.

## Ce que tu dois essayer

Enregistre d'abord ton travail en cours, à cause des phrases 6 et 7.

1. « Jarvis, monte le son du PC. » → le son monte, il dit le vrai volume.
2. « Coupe le son du PC. », puis « Remets le son du PC. »
3. « Écris un fichier courses avec pain, lait et œufs. » → une carte avec le texte, puis le fichier est
   dans tes Documents.
4. « Envoie le fichier courses sur mon téléphone. » → une carte, une notification si elles sont
   activées, et le fichier sur la page du téléphone.
5. Copie une phrase en anglais, puis « Traduis le texte copié. » → la bonne traduction. Puis « Copie
   ça », et colle avec Ctrl+V.
6. « Mets le PC en veille. » → une carte, 10 secondes. Dis « Annule » : rien ne se passe.
7. « Éteins le PC. » → une carte, 60 secondes. Dis « Annule » la première fois. La deuxième fois,
   laisse faire : **regarde si le PC s'éteint vraiment**, avec Jarvis ouvert.
8. « Ouvre YouTube. » → une carte avec `https://www.youtube.com/`, puis la page.
9. « Je prends un parapluie demain ? » → une réponse avec un vrai risque de pluie.
10. « Lis-moi les titres du jour. », puis « Ouvre le deuxième. » → le bon article.
11. À l'enceinte : « Éteins le PC. » → il doit refuser, faute de carte.

## Ce que tu dois décider

1. **Une carte avant d'ouvrir une page ?** Aujourd'hui oui, comme pour ouvrir une application. Si ça
   te fatigue : Réglages → Sécurité → Applications (ouvrir, fermer) → « Ne jamais confirmer ». Cela vaut
   alors aussi pour ouvrir une application ou un fichier.
2. **Éteindre depuis le téléphone** marche aujourd'hui, avec la carte sur le téléphone, comme les autres
   actions du PC. Tu veux garder ça, ou le réserver au PC ?
3. **« Montre-moi ce qui tourne en ce moment »** : les programmes du PC, ou autre chose ? (déjà demandé)

## Ce qui n'a pas pu être vérifié

- **Éteindre, redémarrer, veille** : jamais essayé pour de vrai. Un point précis à regarder : la fenêtre
  de Jarvis elle-même ne doit pas empêcher Windows de s'éteindre.
- **Changer le son** : j'ai seulement lu le vrai volume (moins d'une seconde), sans le changer.
- **Le presse-papiers, l'envoi au téléphone, l'ouverture d'un fichier ou d'une page** : essayés avec
  des faux.
- Vérifié pour de vrai, en lecture seulement : la météo d'une grande ville (une seconde), les 50 sites
  connus (ils répondent tous), la recherche d'une fenêtre par son titre, et un zip fabriqué puis relu.
- **Le vrai modèle, la voix, les enceintes, Siri** : rien.

## Vérifications (lots 2 bis et 3a)

Tout a été relancé après la dernière ligne de code modifiée.

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (5502/5514 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 4120 réussis, 1 ignoré ; bureau : 1382 réussis, 11 ignorés
            à part : banc sans modèle 240/240
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/agent/, packages/core/src/tools/, packages/core/src/files/,
            packages/core/src/search/providers/, packages/core/src/phone/, packages/core/src/backup/,
            packages/core/src/media/, packages/core/src/siteblock/, packages/core/src/audit/,
            apps/desktop/src/main/ (index, session, tools/, files/, pc/, web/, phone/, speaker/,
            media/), apps/desktop/src/shared/, apps/desktop/src/renderer/src/lib/,
            tests/banc-cerveau/, CLAUDE.md, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle ni la voix n'ont été essayés, et
            que l'arrêt, la veille, le son, l'envoi au téléphone et l'ouverture d'une page restent à
            essayer sur le PC.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Pour mesurer ces outils avec ton vrai modèle, après `npm run build --workspace @jarvis/core` :

```sh
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-outils-pc.json --passages 3 --etiquette outils-pc-qwen3.5-4b
```

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne
  aucune clé, aucune dépendance ajoutée.
- **Outils réservés aux équipes** : `teamOnlyTools`, `ToolManager.schemas()` contre `teamSchemas()`. Le
  mode d'emploi pour ajouter un outil est dans `CLAUDE.md` ; `catalog-equipes.test.ts` garde le
  catalogue du chat sans chef d'orchestre.
- **Attentes changées exprès** : `pannes.test.mjs` (`pan-06` : écraser demande maintenant un accord) ;
  `teamFacades.test.ts` (`start https://…` est renvoyé vers `page_ouvrir`) ; `demandes.json` (`flou-06`,
  `stt-09` et `etapes-03` acceptent le vrai relevé météo).
- **L'essai qui dépendait de la vitesse du PC est réparé** (`corrections-22-dec-session.test.ts`,
  « pendant que la réponse de Qwen 4 s'écrit »), dans un commit à part. Il tolérait 60 ms de silence
  pour des morceaux envoyés toutes les 30 ms : un PC chargé suffisait à le faire échouer. Il a
  maintenant 500 ms. Contrôlé en remettant le défaut du 23 décembre : il échoue bien.
- **Le banc des pannes compte maintenant 31 demandes** (18 avant) : son score ne se compare qu'à nombre
  égal.

---

# Lot 3a bis : ce que la mesure du lot 3a a montré

Les outils du lot 3a ont été mesurés avec ton vrai modèle (`qwen3.5:4b`). La plupart marchent. Mais
Jarvis annonçait encore parfois quelque chose qu'il n'avait pas fait. Ces ratés sont corrigés par des
règles, **pas encore mesurés à nouveau**.

| Ce qui arrivait | Maintenant |
| --- | --- |
| « Le fichier est créé », avec le texte dans la réponse, mais aucun fichier | reconnu comme une fausse annonce |
| « Et à Lille ? » après une question de météo : une météo inventée | un vrai relevé, pour Lille |
| « Ça rame, qu'est-ce qui bouffe tout ? » : une liste de programmes inventée | la vraie liste est lue avant de répondre |
| « La calculatrice s'est ouverte », alors qu'un outil qui n'ouvre rien avait tourné | refusé : un outil ne prouve que ce qu'il fait |
| « Je vais réessayer. Je vais réessayer. » en boucle | une seule nouvelle tentative, puis la raison de l'échec |
| « Éteins le PC » : il demandait la permission en texte, sans carte | la carte s'affiche tout de suite |
| « Éteins le PC » : il appelait l'outil qui **annule** un arrêt | cet outil n'est plus proposé quand tu demandes un arrêt |
| Une ville mal entendue (« a nente ») | la ville qui se prononce pareil est trouvée |

---

# Lot 3b : enceintes, images, musique et Google

## En deux mots

Jarvis sait faire treize choses de plus : régler le son de chaque enceinte, y faire une annonce,
choisir celle qui sonne ; retrouver, montrer et refaire une image ; chercher un morceau sans le
lancer, le mettre à la suite, l'aimer, le ranger dans une playlist ; retrouver un numéro dans tes
contacts, lire et enregistrer une pièce jointe.

Comme au lot 3a, ces outils ne servent que quand le **chef d'orchestre** est allumé.

**Deux choses à faire toi-même, une seule fois**, sinon les titres aimés, les playlists et les contacts
ne marchent pas : voir « Ce que tu dois faire ». Tant que tu ne l'as pas fait, tout le reste marche
comme avant.

**Important : tout est vérifié par des essais automatiques et un faux modèle. Je n'ai fait parler
aucune enceinte, lancé aucune image ni aucune musique, ni touché à ton compte Spotify ou Google.**

## Ce que tu dois faire

**Spotify** (une minute) : Réglages → Services → Spotify → **« Se connecter »**, puis
« Accepter » dans le navigateur. C'est tout.

**Google** (trois minutes) :

1. Ouvre `https://console.cloud.google.com/apis/library/people.googleapis.com`.
2. En haut de la page, vérifie que ton projet « Jarvis » est choisi.
3. Clique sur **« Activer »**, et attends une minute.
4. Dans Jarvis : Réglages → Services → Google → **« Se reconnecter »**.
5. Dans le navigateur, choisis ton compte, passe l'avertissement comme la première fois, et **vérifie
   que toutes les cases sont cochées, dont celle des contacts**.

Les pièces jointes n'ont besoin de rien : l'accès à tes mails suffit.

## Ce qui est fait

### Enceintes

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Baisse l'enceinte de la chambre », « Mets l'enceinte du salon à 40 » | règle le son de **cette** enceinte, sans toucher à Spotify |
| « Annonce sur toutes les enceintes que le repas est prêt » | le message est dit, après une petite sonnerie |
| « Fais sonner les rappels seulement sur l'enceinte de la chambre » | parmi les enceintes, seule celle-là sonne (dis bien le mot « enceinte ») |

- **Rien n'est flashé.** Le son est baissé sur le PC, avant l'envoi. 100 % est donc le son
  d'aujourd'hui : Jarvis ne peut pas monter plus haut sans changer le programme de la carte.
- **Une annonce met jusqu'à 30 secondes** avec le programme actuel de tes enceintes : elles ne
  demandent des nouvelles au PC que toutes les 30 secondes. Le programme suivant, déjà écrit mais pas
  installé, descend à 5 secondes.
- Une enceinte débranchée ou muette ne reçoit pas l'annonce, et Jarvis te le dit.
- Le PC et le téléphone sonnent toujours pour les rappels, même si tu choisis une enceinte.

### Images

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Montre-moi mes dernières images », « Retrouve l'image du renard » | la liste, avec la date et la demande d'origine |
| « Montre-moi la dernière image », « Envoie-la sur mon téléphone » | l'ouvre sur le PC, ou l'envoie |
| « Refais-la avec le toit jaune », « Mets le toit en jaune » | repart de la demande d'origine, avec ton changement |

- L'image d'avant est toujours gardée.
- « Mets le toit en jaune » n'est compris comme une image que juste après une image.

### Musique

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Cherche des morceaux de Nina Simone » | une liste, rien n'est lancé ; puis « lance la deuxième » |
| « Ajoute ce morceau à la file d'attente » | il passera après, sans couper |
| « Like cette chanson » | dans tes titres aimés (après ta reconnexion) |
| « Ajoute ce morceau à ma playlist Route » | dans la playlist, sans doublon (après ta reconnexion) |

- « Ce morceau » est toujours celui qui passe.
- Une playlist qui n'existe pas : il te demande laquelle.
- Corrigé en passant, partout : « mets ce titre dans ma playlist Route » lançait un morceau de ce nom.

### Google

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « C'est quoi le numéro de Paul ? » | le lit dans tes contacts Google (après ta reconnexion) |
| « Lis la pièce jointe du mail de Paul » | lit un .txt, un .csv ou un PDF simple |
| « Enregistre la pièce jointe du mail de Paul » | une carte **toujours**, puis le fichier dans Téléchargements, relu |

- Un numéro n'est jamais inventé : si la personne n'est pas dans tes contacts, il le dit.
- Il n'enregistre jamais un programme, un script, une archive (.zip) ni une page web venus d'un mail,
  même déguisés en PDF. Pas plus de 25 Mo ni de 10 fichiers à la fois.

## Ce qui ne marche pas

- **Beaucoup de PDF ne se lisent pas** (factures scannées, PDF compressés). Jarvis le dit et propose de
  l'enregistrer. Lire vraiment les PDF demanderait un nouvel outil.
- **Retirer** un titre aimé ou enlever un morceau d'une playlist : pas fait.
- **« J'aime cette chanson »** : c'est une remarque, Jarvis ne fait rien. Dis « like cette chanson ».
- **La file d'attente** ne marche que si Spotify joue déjà quelque chose : c'est Spotify qui l'impose.
- **Appeler quelqu'un** : Jarvis donne le numéro, il n'appelle pas.
- **Refaire une image** dont le fichier texte a disparu : il le dit et te demande de la décrire.
- **« Monte le volume »**, sans précision, dit à l'enceinte : comme avant, ce n'est pas l'enceinte. Dis
  « monte **l'enceinte** ».

## Ce que tu dois essayer

1. « Baisse l'enceinte de la chambre. », puis pose-lui une question → sa voix est plus basse.
2. « Annonce sur toutes les enceintes que le repas est prêt. » → elles le disent, en 30 secondes au plus.
3. « Fais sonner les rappels seulement sur l'enceinte de la chambre. », puis « Mets un minuteur d'une
   minute. » → seule cette enceinte sonne, avec le PC et le téléphone. Pour revenir : « Fais sonner les rappels sur toutes les enceintes. »
4. « Montre-moi la dernière image. », puis « Refais-la avec un ciel orange. » → une image proche, avec le
   changement.
5. « Envoie la dernière image sur mon téléphone. » → elle s'y affiche.
6. « Cherche des morceaux de Nina Simone. », puis « Lance la deuxième. » → le bon morceau.
7. Pendant qu'un morceau passe : « Ajoute Take Five à la file d'attente. », puis « Morceau suivant. »
8. Après ta reconnexion Spotify : « Like cette chanson. » et « Ajoute ce morceau à ma playlist … »
   (le nom d'une de tes playlists) → vérifie dans Spotify.
9. Après ta reconnexion Google : « C'est quoi le numéro de … ? » (quelqu'un de tes contacts).
10. Envoie-toi un mail avec une photo en pièce jointe, puis « Enregistre la pièce jointe du dernier
    mail. » → une carte, puis la photo dans Téléchargements.

## Ce que tu dois décider

1. **Le programme des enceintes** : la prochaine version ferait passer une annonce de 30 à 5 secondes.
   Il faut rebrancher chaque carte par USB. Tu veux qu'on le fasse ?
2. **Une carte avant d'ajouter à une playlist ?** Aujourd'hui non : ça se retire en un clic.

## Ce qui n'a pas pu être vérifié

- **Aucune enceinte n'a parlé** : ni le son baissé, ni une annonce, ni le choix de l'enceinte.
- **Spotify** : les titres aimés, les playlists et la file sont écrits d'après la documentation de
  Spotify, et essayés avec un faux Spotify. Rien n'a été envoyé au vrai.
- **Google** : même chose pour les contacts et les pièces jointes, avec un faux Google.
- **Refaire une image** : Forge n'a pas été lancé.
- **Le vrai modèle, la voix, Siri** : rien depuis ces changements.

## Vérifications (lots 3a bis et 3b)

Tout a été relancé après la dernière ligne de code modifiée.

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (5843/5855 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 4393 réussis, 1 ignoré ; bureau : 1450 réussis, 11 ignorés
            à part : banc sans modèle 325/325
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/agent/, packages/core/src/speaker/, packages/core/src/images/,
            packages/core/src/media/, packages/core/src/google/, packages/core/src/tools/,
            apps/desktop/src/main/ (index, session, tools/, speaker/, images/, media/, google/,
            files/), apps/desktop/src/shared/, apps/desktop/src/renderer/src/ (réglages Spotify et
            Google, libellés), tests/banc-cerveau/, CLAUDE.md, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle ni la voix n'ont été essayés, et que
            les enceintes, Spotify, Google et les images restent à essayer pour de vrai.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Pour mesurer ces outils avec ton vrai modèle, après `npm run build --workspace @jarvis/core` :

```sh
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-outils-maison.json --passages 3 --etiquette outils-maison-qwen3.5-4b
```

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne
  aucune clé, aucune dépendance ajoutée.
- **Attentes changées exprès** : `teamsOnly.test.ts` (`turnFacts` rend aussi les demandes d'avant) ;
  `images.test.ts` (l'équipe Images a cinq outils) ; `pannes.test.mjs` (la phrase honnête d'une lecture
  ratée vaut aussi pour les images et la recherche de morceaux) ; `google.test.ts`
  (l'autorisation des contacts est demandée en plus, en lecture seule).
- **Le banc des pannes compte maintenant 45 demandes** (31 au lot 3a) : son score ne se compare
  qu'à nombre égal.

---

# Lot 3c : les ordres simples sans modèle, et les derniers mensonges

## En deux mots

Quand tu donnes un ordre simple et complet (« ouvre la calculatrice », « like cette chanson »), Jarvis le
fait maintenant tout seul, sans demander à son modèle. C'est plus rapide, et ça ne rate plus parce que le
modèle bavarde au lieu d'agir.

Le reste du lot empêche Jarvis de dire « voici le résultat » ou « c'est copié » quand rien n'a été fait. Il
n'y a aucun outil nouveau. Si le **chef d'orchestre** est éteint, deux détails seulement changent : la voix de
la fenêtre ne lit plus les blocs de texte technique, et Jarvis ouvre et ferme mieux certains programmes
(« gestionnaire des tâches »).

**Important : tout est vérifié par des essais automatiques, avec un faux modèle et de faux programmes. Je
n'ai rien ouvert ni fermé pour de vrai sur ton PC.**

## Ce qui est fait

### Les ordres que Jarvis fait tout seul

| Ce que tu dis | Ce que Jarvis fait | Une carte avant ? |
| --- | --- | --- |
| « Ouvre la calculatrice », « Lance l'appli Zorglub » | ouvre le programme et regarde s'il apparaît | oui |
| « Ferme Discord », puis « Rouvre-le » | ferme, rouvre | oui |
| « Fais une capture d'écran » | l'image va dans Images, dossier Jarvis | oui |
| « Exécute nvidia-smi », « Fais un ipconfig » | lance la commande et montre sa vraie réponse | oui, toujours |
| « Ouvre YouTube », « Ouvre le deuxième lien » | ouvre la page dans ton navigateur | oui |
| « Monte le son du PC », « Mets le volume du PC à 40 » | règle le son et relit le vrai volume | non |
| « Baisse l'enceinte du salon » | règle cette enceinte | non |
| « Like cette chanson », « Ajoute Take Five à la file d'attente » | le fait dans Spotify et vérifie | non |
| « Montre-moi la dernière image » | l'ouvre sur le PC | non |
| « Lis la pièce jointe du mail de Paul » | la lit ; si elle est longue, le modèle la résume | non |
| « Copie ça », « Copie le texte : rendez-vous à dix heures » | le met dans le presse-papiers | non |

- **Les cartes de confirmation sont les mêmes qu'avant.** Depuis une enceinte ou Siri, ce qui demande une
  carte est toujours refusé.
- Les fautes de dictée courantes sont comprises (« ouvre la calcu latrice », « fairme dis corde »).
- Au-dessus de la réponse, la pastille dit **« ordre direct »**.
- Si l'ordre rate, il te dit pourquoi, en une phrase.

### Ce que je laisse exprès au modèle

Dès qu'un mot n'est pas compris, Jarvis passe par le modèle, comme avant. Et jamais tout seul :

- supprimer, envoyer, écrire un mail ou un fichier, éteindre le PC ;
- deux ordres dans la même phrase (« ouvre Chrome et baisse le son ») ;
- un programme qu'il ne connaît pas, si tu ne dis pas « l'appli » ;
- une commande qui efface, installe ou ne s'arrête pas toute seule.

### Ce que Jarvis ne peut plus prétendre

| Ce qui est arrivé pendant la mesure | Maintenant |
| --- | --- |
| « Envoie le devis sur mon tel » : il **écrivait un faux fichier avec un faux solde de banque**, et l'envoyait | refusé : un fichier n'est écrit que si tu le demandes. Pareil pour renommer, compresser, supprimer, copier et retenir |
| Tu dictes « trente par vingt », il écrivait 25 et un numéro inventé | refusé : un nombre que personne n'a dit n'entre pas dans le fichier |
| Il inventait la réponse d'une commande qu'il n'avait pas lancée | arrêté |
| « Voici le texte de ton presse-papiers : … », sans l'avoir lu | arrêté |
| « C'est copié », alors qu'il n'avait pas pu vérifier | il dit qu'il n'a pas pu vérifier |
| « Je n'ai pas trouvé », sans avoir cherché | il cherche, ou il dit qu'il n'a pas cherché |
| « Je vais le faire », puis rien | il recommence une fois, puis il dit que ce n'est pas fait |
| « Le problème semble réglé », après un échec | il dit que ce n'est toujours pas fait |

### La mesure elle-même

Le banc se trompait parfois : il disait au modèle « c'est une simulation », ou inventait « devis.pdf.pdf ».
Il comptait juste le faux solde de banque, et comptait fausses quelques réponses honnêtes. C'est corrigé. J'ai
recompté les anciennes mesures avec les nouvelles règles : elles bougent de 0 à 2 points.

## Ce qui ne marche pas

- **« Ouvre la calculatrice » demande toujours ton accord.** Voir « Ce que tu dois décider ».
- **Un programme rare** : dis « ouvre **l'appli** Zorglub ». Sans « l'appli », c'est le modèle qui décide.
- **« Envoie le fichier », « Supprime le fichier »** passent toujours par le modèle, donc peuvent encore rater.
- Le modèle peut encore inventer une chose que je n'ai pas vue dans les mesures. Dis-moi laquelle : chaque
  phrase fausse devient un essai.

## Ce que tu dois essayer

Le chef d'orchestre doit être allumé.

1. « Ouvre la calculatrice. » → une carte, puis « La calculatrice est ouverte. » La pastille dit « ordre direct ».
2. « Ferme-la. » → une carte, puis elle se ferme.
3. « Mets le volume du PC à trente. » → tout de suite, sans carte.
4. Pendant un morceau : « Like cette chanson. » (il faut t'être reconnecté à Spotify, voir le lot 3b).
5. « Exécute nvidia-smi. » → une carte avec la commande, puis le vrai tableau de tes cartes graphiques.
6. « Ouvre YouTube. » → une carte avec l'adresse, puis la page.
7. « Envoie le fichier … sur mon téléphone » (un vrai fichier à toi) → **une seule carte, celle de l'envoi**.
8. « Ouvre Chrome et baisse le son. » → le modèle s'en occupe : les deux doivent être faits, ou il dit lequel ne l'est pas.

## Ce que tu dois décider

**Veux-tu garder la carte pour ouvrir un programme ?** C'est le seul clic qui reste pour « ouvre la
calculatrice ». Tu peux l'enlever dans Réglages → Sécurité → Permissions des outils, ligne « Applications
(ouvrir, fermer) » : « Confirmer seulement les actions destructrices ».

Attention, cette ligne règle plus que les programmes. Sans carte, Jarvis pourrait aussi ouvrir une page web
ou un fichier, retenir quelque chose sur toi et changer une de tes préférences. Il demanderait toujours
pour forcer un programme à se fermer, effacer sa mémoire, tes préférences ou changer les sites bloqués.
**Mon conseil : garde la carte pour l'instant.** Si elle t'agace, je peux faire une ligne à part, juste pour
ouvrir et fermer les programmes. Je n'ai touché à aucun réglage.

**Veux-tu que ce lot soit ajouté à `CLAUDE.md` ?** C'est le fichier que les agents lisent avant de travailler
sur Jarvis. La section est prête, mais je ne l'ai pas ajoutée : ce fichier donne des consignes à tous les
agents, et il me faut ton accord. Sans elle, un autre agent pourrait défaire ces règles sans le savoir.

## Ce qui n'a pas pu être vérifié

- **Aucun programme n'a été ouvert ou fermé**, aucune commande lancée, aucun son réglé pour de vrai.
- **Le vrai modèle** : pas relancé depuis ces changements. C'est la prochaine mesure.
- **La voix** : les fautes de dictée sont inventées par moi, pas entendues par Whisper.

## Vérifications (lot 3c)

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur)
Tests     : OK (6312/6324 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 4843 réussis, 1 ignoré ; bureau : 1469 réussis, 11 ignorés
            à part : banc sans modèle 446/446
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/ (agent, tools, google, images, media, pensebete, speaker, trieur,
            index), apps/desktop/src/main/ (session, speaker, tools, essais), apps/desktop/src/shared/ipc.ts,
            apps/desktop/src/renderer/src/ (App, Messages, useChat), tests/banc-cerveau/, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle ni la voix n'ont été essayés.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Pour mesurer avec ton vrai modèle, après `npm run build --workspace @jarvis/core` : les cinq commandes sont
dans `tests/banc-cerveau/README.md`, partie « lot 3c ». La plus utile en premier :

```sh
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-pannes.json --passages 3 --etiquette pannes-lot3c-qwen3.5-4b
```

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne
  aucune clé, aucune dépendance ajoutée.
- **Attentes changées exprès**, parce que ces phrases sont maintenant des ordres directs :
  `safetyNet.test.ts`, `orchestra-session.test.ts`, `persona-session.test.ts`, `safety-net-session.test.ts`,
  `speaker-session.test.ts`, `team-tools-session.test.ts` et `outils.test.mjs` (`out-15`). Là où l'essai
  voulait le modèle, la phrase est devenue plus longue (« ouvre le Bloc-notes en grand »).
- **Une autre attente changée exprès** : `equipes/fichiers.test.ts` donne à chaque outil une vraie demande
  (« écris-moi un fichier ») au lieu du mot « essai », puisqu'un geste non demandé est maintenant refusé.
- **Notation du banc changée exprès** : `opc-40` à `opc-42`, `out-24`, `out-41`, `pan-50`, `pan-51`, `pan-53`,
  `pan-83`, et trois règles générales (geste en trop, raison après « car », « semble réglé »).

---

# Lot 5a : suivre la conversation

## En deux mots

Jarvis suit maintenant ce que tu dis d'une phrase à l'autre. « Non, le toit je le veux jaune » refait
l'image d'avant. « Mets du jazz et monte le volume à 70 » est fait en deux étapes, l'une après l'autre.
Et c'est **la même discussion partout** : tu commences sur le PC, tu continues sur le téléphone ou à
l'enceinte.

Tout cela ne vaut que quand le **chef d'orchestre** est allumé. Sans lui, Jarvis est comme avant, à part
une chose : une discussion est mieux protégée contre les pertes (voir plus bas).

**Important : tout est vérifié par des essais automatiques, avec un faux modèle. Je n'ai pas lancé Jarvis,
ni parlé à une enceinte, ni ouvert la page sur un vrai téléphone.**

## Ce qui est fait

### Corriger ou continuer, sans tout redire

| Tu viens de dire | Puis tu dis | Jarvis |
| --- | --- | --- |
| « Dessine une maison en bois » | « non, le toit je le veux jaune » | refait l'image avec ce changement ; l'ancienne reste |
| « Ouvre Word » | « non, Excel » | ouvre Excel |
| « Mets un minuteur de dix minutes » | « non, vingt minutes » | change **ce** minuteur, n'en pose pas un deuxième |
| « Ajoute du pain à la liste de courses » | « et du lait » | l'ajoute à la même liste |
| « Quel temps fait-il à Lille ? » | « et à Lyon ? » | donne la météo de Lyon |
| « Monte le son du PC » | « encore », « non, 40 » | monte encore, puis règle à 40 |
| « Mets du rock » | « non, plutôt du jazz » | met du jazz |
| « Donne-moi le cours de Danone » | « et Airbus ? » | donne le cours d'Airbus |

- Ça marche pendant **15 minutes** après l'action.
- Ce qui demandait une carte **redemande une carte**. « Non » tout seul et « non merci » n'enclenchent rien.
- Une nouvelle demande complète n'est jamais prise pour une correction.

### Plusieurs choses dans la même phrase

« Ouvre Word et mets un minuteur de vingt minutes », jusqu'à **quatre** étapes.

- Jarvis dit « D'accord, je fais ça en deux étapes. », puis fait la première, regarde si elle a marché, et
  passe à la suivante. La liste se coche dans la fenêtre et sur le téléphone.
- Si une étape rate ou si tu refuses une carte, **il s'arrête** et te dit ce qui est fait et ce qui ne
  l'est pas. Il ne dit jamais « c'est fait » s'il en manque une.
- S'il lui manque une information, il te la demande. Tu réponds, et il reprend où il en était.
- Plus de quatre choses : il propose les quatre premières et te demande s'il continue.
- « Mets Simon et Garfunkel » ou « ajoute du pain et du lait » restent **une seule** demande.

### La même discussion sur tous tes appareils

| Appareil | Ce que tu verras de différent |
| --- | --- |
| **La fenêtre du PC** | les phrases dites ailleurs apparaissent toutes seules, avec une petite étiquette (l'enceinte, le téléphone ou Siri) |
| **La page du téléphone** | elle s'ouvre sur la discussion en cours et se met à jour toutes les 5 secondes quand elle est affichée |
| **Les enceintes** | elles savent de quoi tu parlais sur le PC. Leur programme n'a pas changé |
| **Le raccourci Siri** | il suit la même discussion, mais sa clé n'ouvre toujours que Siri : ni tes discussions, ni tes réglages |

- « Nouvelle discussion » en ouvre une neuve **pour tous les appareils**. Après **6 heures** sans rien
  dire nulle part, la phrase suivante en ouvre une aussi.
- Une réponse tirée de ton **presse-papiers** ne quitte pas le PC : ailleurs, elle est masquée.
- Pour revenir à une discussion par appareil : Réglages → Le cerveau de Jarvis → Chef d'orchestre →
  « Même discussion partout ».

### Aucun message perdu

Avant, chaque tour réécrivait toute la discussion : deux appareils qui parlaient en même temps pouvaient
effacer la phrase de l'autre. Maintenant, un tour **ajoute** ses messages. Ta phrase est enregistrée dès que
tu l'as dite, même si tu arrêtes Jarvis avant sa réponse. **C'est la seule partie qui vaut aussi sans le
chef d'orchestre.**

### Les longues discussions

Le petit modèle ne peut pas tout relire. Avant, le début d'une longue discussion était coupé sans que
personne le sache. Maintenant, Jarvis garde les derniers échanges mot pour mot et **résume** le début :
ce qui est décidé, les sujets, ce qui reste à faire, ce qui est fait.

- Le résumé se fait quelques secondes après une réponse, quand rien d'autre n'occupe Jarvis. Si tu parles,
  il s'arrête tout de suite.
- Une ligne qui contient un nombre, une date ou un nom absent de la discussion est **jetée**.
- Tu peux le lire et l'effacer en haut de la discussion, dans la fenêtre : « Le début de la discussion, en
  résumé ». Tes messages, eux, restent tous.

### « Je regarde. »

Quand la réponse va durer, Jarvis dit une phrase courte : « Je regarde. », « Je cherche. », « Je lance ça. »,
« Je m'en occupe. » ou « Je réfléchis. ». À l'écran, tout de suite. À la voix, **seulement** si rien n'est
sorti après un peu plus d'une seconde. Un ordre simple comme « ouvre Word » n'y a pas droit : il est déjà fait.

### Des ratés de la mesure d'avant, corrigés

« Un truc calme pour bosser » met de la musique (il partait vers les sites bloqués), « préviens-moi quand tu
as fini » ne pose plus un rappel au hasard, « niveau mémoire sur le PC » regarde le PC et pas ses souvenirs.
« Mets le volume de la musique à 60 » se fait sans modèle. « Cherche mon fichier budget et lis-le » lit
vraiment le fichier, s'il n'en trouve qu'un.

## Ce qui ne marche pas

- **Siri ne dit pas « je regarde ».** Le raccourci attend une seule réponse, en un bloc.
- **Une demande à étapes qui parle d'une pièce 3D, d'une photo jointe ou d'un projet de code** n'est pas
  découpée : elle suit son chemin d'avant.
- **Le résumé ne se lit pas sur le téléphone**, seulement dans la fenêtre du PC.
- **« Ouvre le deuxième lien »** quand Jarvis a donné les titres sans adresse : c'est encore le modèle qui
  choisit la page, donc il peut se tromper. La carte te montre l'adresse avant.
- Si ton enceinte est réglée pour ne pas écouter la suite (0 seconde), elle ne dit pas « je regarde ».

## Ce que tu dois essayer

Le chef d'orchestre doit être allumé.

1. « Ouvre Word. », puis « Non, Excel. » → une carte pour Excel, puis il s'ouvre.
2. « Dessine une maison en bois. », puis « Non, le toit je le veux jaune. » → une nouvelle image, même maison.
3. « Mets un minuteur de dix minutes. », puis « Non, vingt minutes. » → regarde tes rappels : **un seul** minuteur.
4. « Mets du jazz et monte le volume à 70. » → les deux, avec la liste cochée.
5. « Mets un minuteur puis ouvre Word. » → il demande combien de temps ; réponds « dix minutes » → il finit.
6. « Ouvre Zorglub Studio puis mets du jazz. » → il doit dire qu'il s'est arrêté, et que le jazz n'est pas fait.
7. Sur le PC : « Quel temps fait-il à Lille demain ? » Puis à l'enceinte : « Jarvis, et à Lyon ? » → la météo
   de Lyon, et ta phrase apparaît dans la fenêtre du PC avec le nom de l'enceinte.
8. Ouvre la page du téléphone juste après → la même discussion.
9. Après une longue discussion, demande une chose dite au début → il doit s'en souvenir. Regarde aussi le
   résumé en haut.
10. « Mets Simon et Garfunkel. » → un seul morceau, pas deux étapes.

## Ce que tu dois décider

**Les enceintes entrent-elles dans la même discussion ?** Aujourd'hui, oui. Donc si quelqu'un d'autre chez
toi parle à une enceinte, sa phrase arrive dans ta discussion, et Jarvis peut lui répondre en tenant compte
de ce que tu as dit sur le PC. **Mon conseil : essaie comme ça une semaine.** Si ça te gêne, éteins « Même
discussion partout », ou demande-moi de laisser seulement les enceintes à part.

**Six heures, c'est bien ?** C'est mon choix : une discussion du matin n'est plus celle du soir.

**Veux-tu que ce lot soit ajouté à `CLAUDE.md` ?** Même question que pour le lot 3c. La section est prête,
je n'ai pas touché au fichier.

## Ce qui n'a pas pu être vérifié

- **Le vrai modèle** : pas appelé. C'est lui qui fait le résumé et qui tranche quand une phrase est
  douteuse. À mesurer avec la commande plus bas.
- **La voix** : les phrases sont tapées par les essais, pas dites. Les fautes de dictée sont inventées.
- **De vrais appareils** : ni enceinte, ni iPhone, ni Siri. Aucune image, aucun morceau, aucun programme lancé.
- **Le délai de « Je regarde. »** à l'oral : réglé à 1,2 seconde sans l'avoir entendu.

## Vérifications (lot 5a)

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur)
Tests     : OK (6667/6679 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 5087 réussis, 1 ignoré ; bureau : 1580 réussis, 11 ignorés
            à part : banc sans modèle 509/509
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/ (agent, history, images, settings, téléphone), apps/desktop/src/main/
            (session, discussion, store, téléphone, enceintes), apps/desktop/src/renderer/src/,
            tests/banc-cerveau/, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle, ni la voix, ni un appareil n'ont été essayés.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Un essai du bureau a raté une fois pendant le dernier contrôle, PC chargé : il attendait 30 millièmes de
seconde fixes. Le code n'était pas en cause. Il attend maintenant l'enregistrement, et tout est vert.

Pour mesurer avec ton vrai modèle :

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-suites.json --passages 3 --etiquette suites-lot5a-qwen3.5-4b
```

Les cinq autres séries (pannes, maison, PC, outils, anciennes) sont à refaire aussi, pour vérifier que rien
n'a baissé : commandes dans `tests/banc-cerveau/README.md`.

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne
  aucune clé (`orchestra.discussionCommune` est facultatif), aucune dépendance ajoutée.
- **Attentes changées exprès** :
  - `directOrders.test.ts` : « copie la référence ABX 42 dans le presse-papiers », « refais la dernière image
    en bleu » et « Baisse le volume de Spotify à 30 » sont maintenant des ordres directs ;
  - `team-tools-session.test.ts` : la pièce jointe « sur le bail », et « … à la file … s'il est de Zorglub » ;
  - `direct-orders-session.test.ts` : « Ouvre Chrome et cherche une recette » est maintenant deux étapes ; la
    phrase de l'essai est devenue « Ouvre Chrome pour chercher une recette », et un essai neuf couvre l'autre ;
  - `phone/siri.test.ts` : l'endroit d'une phrase dit aussi qu'elle vient de Siri ;
  - `VoiceBar.test.tsx` : le faux micro de l'essai a une fonction de plus.
- **Le banc joue la vraie session** pour les discussions et les demandes à étapes (`session.mjs`). Six
  anciennes demandes (`etapes-01`, `02`, `04`, `05`, `06`, `07`) y passent aussi : leurs scores d'avant ne se
  comparent plus tout à fait.

---

# Lot 5b : retenir tout seul, les recettes, et une écoute qui ne coupe plus

## En deux mots

Jarvis retient maintenant **tout seul** ce que tu dis de durable (« mon chien s'appelle Rex »), et tu peux
le voir, le corriger ou l'effacer. Quand une demande en plusieurs étapes a bien marché, il te propose de
**garder la recette** pour la refaire en une phrase. À l'enceinte et avec Siri, il répond en **une ou deux
phrases**. Et dans la fenêtre du PC, il ne te **coupe plus** quand tu cherches tes mots.

Tout cela, sauf l'écoute de la fenêtre, ne vaut que quand le **chef d'orchestre** est allumé.

**Important : tout est vérifié par des essais automatiques, avec un faux modèle et des sons fabriqués. Je
n'ai pas lancé Jarvis, ni parlé dans un micro, ni touché à une enceinte.**

## Ce qui est fait

### D'abord, les mensonges de la mesure d'avant

- « … et ouvre le bloc-notes » : Jarvis écrivait un fichier vide et disait « c'est fait ». Une étape ne compte
  plus comme faite que si l'outil réussi est **celui que ta phrase demande**.
- « J'ai choisi l'enceinte salon », « j'ai pris note », « j'ai trouvé trois fichiers » sans avoir rien fait :
  arrêté avant de t'être dit. J'ai repassé les 4 322 réponses de tous les anciens essais : 10 changent, et
  ce sont bien 10 mensonges.
- « Mets du jazz », « un peu moins fort », « encore » : « encore » baisse encore le son, il ne remet pas du jazz.
- « Cherche **le devis** du toit » cherche dans tes fichiers, plus sur Internet.
- **Une discussion supprimée pendant que Jarvis répond** ne revient plus avec tous ses anciens messages.

### Il retient tout seul

- Quand tu as fini de parler et que le PC est tranquille, Jarvis se demande : « y a-t-il là quelque chose
  encore vrai dans un mois ? ». Il ne charge rien exprès, et s'arrête net si tu lui reparles.
- Il ne lit que **tes phrases à toi**. Ses propres réponses, un mail, une page, un fichier, ton presse-papiers :
  jamais.
- Ensuite, des contrôles sans modèle : chaque nom, chaque nombre, chaque date doit être dans ta phrase. Un mot
  de passe, un code, la météo, une demande, « Paul m'a dit que… » : jamais retenus.
- **Une fiche est un fait, pas un ordre.** Elle ne retire jamais une carte de confirmation.
- Une nouvelle réponse remplace l'ancienne (« je suis maintenant chez Citroën »), et l'ancienne reste visible.
- **Dit à une enceinte : « à confirmer ».** C'était peut-être quelqu'un d'autre. Jarvis ne s'en sert pas
  comme d'une chose sûre tant que tu n'as pas dit oui.
- Tu vois tout, avec la date et ta phrase d'origine : Réglages → Moi → « Ce que Jarvis sait de moi », et sur le
  téléphone (⚙ → « Ce que Jarvis a retenu tout seul »). Un petit signe apparaît quand il vient de retenir
  quelque chose, avec « Oublie ça » à côté.
- À la voix : « qu'est-ce que tu as retenu aujourd'hui ? », « oublie ça », « non, c'est faux, mon dentiste
  c'est le docteur Petit ».

### Les recettes

- Après une demande en plusieurs étapes qui a réussi **du début à la fin**, Jarvis demande une fois : « Je
  garde la recette ? ». Sans ton oui, rien n'est gardé, et il ne redemande pas pour la même.
- La recette est écrite par Jarvis d'après ce qui s'est **vraiment** passé, pas d'après ce que le modèle raconte.
- « Fais la recette dossier client pour Dupont » refait les étapes une par une, avec « Dupont » à la place de
  « Martin », et **toutes les cartes reviennent**.
- Un outil ou un fichier a disparu ? Il te le dit avant de commencer, et ne fait rien.
- Tu ne donnes pas le nom, mais ta demande ressemble à une recette ? Il te demande. Il ne lance rien de lui-même.
- « Quelles recettes tu connais ? », « renomme… », « oublie la recette… ». Oublier, c'est ranger aux archives :
  ça se reprend dans « Ce que Jarvis sait de moi ».

L'idée vient d'Hermes Agent (Nous Research, licence MIT). Aucune ligne de son code n'est reprise.

### Des réponses courtes à l'oral

- À l'enceinte et avec Siri : une ou deux phrases, puis « le détail est sur le PC » s'il en reste. À l'écran,
  la réponse est entière.
- « Dis-m'en plus », ou « la suite » : il lit ce qu'il n'avait pas dit, **sans refaire la recherche**.
- Une liste, tes rappels, la fin d'une demande en étapes : lus en entier, comme avant.
- La voix dans la fenêtre du PC ne change pas.

### L'écoute dans la fenêtre du PC

- Il coupe après **1,5 seconde** de silence, au lieu de 0,65.
- **30 secondes au plus** par phrase (12 avant). Ce qui a été entendu est traité, pas jeté.
- Un ventilateur, des touches de clavier ou une musique basse ne le font plus écouter pour rien.
- « C'est pour moi ? » : si « Jarvis » n'est pas dans la phrase qu'il a entendue, il vérifie avant de répondre,
  comme il le fait déjà pour les suites. Seul un « non » clair le fait se rendormir, sans rien dire.

**Ce que ça coûte en attente.** Sur le papier, presque rien : pour rattraper le temps perdu, il commence à écrire
ta phrase dès 0,65 seconde de silence, et jette ce brouillon si tu reprends. Il attend donc 1,5 seconde, ou le
temps d'écrire ta phrase si c'est plus long. Quand tu reprends après une pause, il peut finir l'ancien brouillon
avant de commencer le bon : là, ce sera un peu plus long. **Je n'ai pas pu le mesurer en vrai.**

## Ce qui dépend du programme de l'enceinte

Je n'ai **rien changé et rien envoyé** à tes enceintes. Chez elles, l'écoute est décidée par leur propre
programme : elles coupent toujours après **0,65 seconde** de silence et **15 secondes** au plus. Pour avoir la même
chose que sur le PC, il faudra :

- dans `firmware/jarvis-speaker/include/config.h` : `SILENCE_AFTER_MS` à 1500, `MAX_PHRASE_SECONDS` à 30
  (le PC accepte environ 45 secondes ; il reste à vérifier que la mémoire de la carte suffit) ;
- le même tri entre voix et bruit que dans la fenêtre (aujourd'hui, un seuil simple) ;
- puis envoyer ce programme par le câble USB, une enceinte après l'autre. La voix du robot (`robot/voix/`) a les
  mêmes durées et devra suivre.

Chaque phrase dite à l'enceinte attendra alors environ une seconde de plus. « C'est pour moi ? » ne peut pas
s'étendre à leur première phrase : elles l'envoient sans le mot « Jarvis », même quand tu l'as dit.

## Ce qui ne marche pas

- **Une musique forte et irrégulière** peut encore faire durer l'écoute, jusqu'aux 30 secondes (12 avant).
- **Siri** : si la réponse arrive après « je travaille encore », « dis-m'en plus » commence à la troisième
  phrase, alors que tu n'as pas entendu les deux premières.
- **« Copie modele.docx puis… »**, sans « le fichier », n'est pas toujours découpé en étapes.
- **Une recette qui part d'un fichier** ne se refait que si ce fichier est resté au même endroit.
- **Il retient trop ou pas assez ?** C'est le modèle qui propose, et je ne l'ai pas essayé en vrai. Les contrôles
  arrêtent les inventions, pas les oublis.

## Ce que tu dois essayer

Le chef d'orchestre doit être allumé. **Les numéros 1 à 4 sont à dire, pas à taper.**

1. « Jarvis, mets-moi un rappel… » (compte jusqu'à un dans ta tête) « … pour appeler le garage demain. » → une
   seule phrase, pas coupée.
2. La même chose avec un ventilateur ou de la musique basse → il s'arrête d'écouter peu après ta phrase.
3. Parle plus de 30 secondes sans t'arrêter → il s'arrête tout seul et répond à ce qu'il a entendu.
4. Regarde si l'attente après ta phrase te paraît plus longue qu'avant. C'est ton avis qui compte.
5. Dis « mon chien s'appelle Rex », attends une trentaine de secondes sans parler → le petit signe « Retenu ».
   Puis « oublie ça ».
6. « Qu'est-ce que tu as retenu aujourd'hui ? », sur le PC puis à l'enceinte.
7. Dis quelque chose sur toi à une enceinte → dans les réglages, la fiche est « à confirmer ».
8. « Crée un dossier Martin sur le bureau, ouvre Word et monte le son à 40. » → « Je garde la recette ? » →
   « oui, appelle-la nouveau client ». Puis « fais la recette nouveau client pour Dupont » → les cartes reviennent.
9. À l'enceinte, une question avec une longue réponse → deux phrases. Puis « dis-m'en plus » → la suite.

## Ce que tu dois décider

**1,5 seconde, c'est bien ?** C'est ton choix écrit. Si tu trouves l'attente longue, je peux descendre à 1,2.

**Faut-il changer aussi les enceintes ?** Il faut alors envoyer un programme par câble. **Mon conseil : essaie
d'abord sur le PC**, et on ne touche aux enceintes que si ça te plaît.

**Ce que dit quelqu'un d'autre à une enceinte est gardé « à confirmer ».** Tu peux préférer que rien ne soit
gardé depuis les enceintes. **Mon conseil : garde comme ça**, et regarde la liste au bout d'une semaine.

**Veux-tu que ce lot soit ajouté à `CLAUDE.md` ?** Même question que pour les lots d'avant. La section est prête,
je n'ai pas touché au fichier.

## Ce qui n'a pas pu être vérifié

- **Le vrai modèle** : pas appelé. C'est lui qui dit ce qui est durable. À mesurer avec la commande plus bas.
- **Un vrai micro** : les voix, le ventilateur, le clavier et la musique des essais sont des sons fabriqués. Une
  vraie voix qui baisse en fin de phrase peut se comporter autrement.
- **Le temps de Whisper**, donc l'attente réelle après ta phrase.
- **De vrais appareils** : ni enceinte, ni iPhone, ni Siri. La fenêtre et ses réglages n'ont pas été regardés à
  l'écran.

## Vérifications (lot 5b)

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur)
Tests     : OK (7026/7038 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 5376 réussis, 1 ignoré ; bureau : 1650 réussis, 11 ignorés
            à part : banc sans modèle 573/573
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/ (agent, history, learning, recettes, speaker, speech, phone, settings),
            apps/desktop/src/main/ (session, discussion, recettes, enceintes, téléphone, sauvegarde, vie privée),
            apps/desktop/src/renderer/src/ (voix, réglages, discussion), tests/banc-cerveau/,
            AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle, ni la voix, ni un appareil n'ont été essayés.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Il a fallu cinq passages de la suite du bureau pour en avoir un tout vert, PC chargé. Deux essais ont dépassé
leurs 5 secondes, une fois chacun ; seuls, ils passent. Un troisième fichier passait tous ses essais, puis ratait en
effaçant son dossier temporaire, encore tenu par Windows : il réessaie maintenant quelques fois.

Pour mesurer avec ton vrai modèle :

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-memoire.json --passages 3 --etiquette memoire-lot5b-qwen3.5-4b
```

Les six autres séries sont à refaire aussi, pour vérifier que rien n'a baissé : commandes dans
`tests/banc-cerveau/README.md`.

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` ne gagne aucune clé
  (`orchestra.retenir` et `orchestra.recettes` sont facultatifs, absents = allumés avec le chef d'orchestre), aucune
  dépendance ajoutée.
- **Attentes changées exprès** :
  - banc, `out-01` : la phrase de l'essai sans modèle est devenue « Occupe-toi du dossier des vacances », parce qu'une
    règle connaît maintenant la bonne équipe pour l'ancienne ; un essai neuf couvre ce cas ;
  - `suites-session.test.ts` : « celui de l'année dernière » est devenu « l'autre, du même artisan » ;
  - `know.test.ts`, `privacy/service.test.ts` : « Ce que Jarvis sait de moi » compte aussi les fiches et les recettes ;
  - `speaker/server.test.ts`, `pcScreen.test.ts` : deux phrases dites au lieu de trois ;
  - `phone/siri.test.ts` : la fin d'une demande en étapes est marquée « à lire en entier » ;
  - `endOfSpeech.test.ts` : 1,5 s au lieu de 650 ms après la commande ;
  - `useChat.reminder.test.ts`, `localWhisperStt.test.ts` : une fonction renommée, une fonction de plus dans le faux
    Whisper.
- **Les autres séries du banc n'ont ni carnet ni recettes** : leurs scores se comparent à ceux d'avant.

---

# Lot 5b bis : la mémoire n'oublie plus, et ce qui ne s'invente pas

## En deux mots

La mesure du lot 5b avec ton vrai modèle (`qwen3.5:4b`) a montré trois choses : Jarvis **oubliait trop**
(9 phrases retenues sur 21), il a **inventé un numéro de téléphone** et une adresse mail, et il ratait encore
quelques ordres simples. Ce lot corrige ces trois points, sans changer de modèle.

**Important : le vrai modèle n'a pas encore rejoué ce lot. Tout est vérifié avec un faux modèle. Je n'ai ni
lancé Jarvis, ni parlé dans un micro, ni touché à un appareil.**

La mesure du lot 5b, trois passages par série :

| Série | lot 5a | lot 5b |
| --- | --- | --- |
| mémoire (nouvelle) | | 40, 39 et 40 sur 57 |
| suites | 49, 50 et 47 | 53, 54 et 53 sur 56 |
| pannes | 43, 45 et 43 | 43, 44 et 45 sur 45 |
| maison | 40, 39 et 39 | 40 à chaque fois sur 40 |
| PC, fichiers, Internet | 45, 46 et 45 | 46, 43 et 43 sur 46 |
| outils | 41, 42 et 41 | 43, 42 et 42 sur 45 |
| anciennes | 145 à chaque fois | 145, 144 et 144 sur 146 |

## Ce qui est fait

### La mémoire

- **Le modèle n'écrit plus jamais une fiche.** Il savait dire « ceci est à retenir », mais pas le recopier :
  « mon fils a huit ans » devenait « il aura dix ans dans deux mois ». Maintenant, la fiche, ce sont **tes mots**.
- Les phrases courantes sont comprises **sans modèle**, tout de suite : « mon chien s'appelle Rex », « ma voiture
  c'est une Clio », « je déteste le café », « je travaille chez… », « mon anniversaire, c'est le… ». Deux choses
  dans une phrase donnent deux fiches.
- Pour les autres phrases, le modèle ne rend qu'un **numéro** : « la 2 est à retenir ». Réponse pas claire : rien.
- « Mon fils a neuf ans maintenant » remplace l'ancien âge. L'ancienne réponse reste visible.
- « C'est noté » n'est dit **que si une fiche est vraiment écrite**. Sinon la phrase est retirée.
- « Je suis crevé », « le film était nul » : une phrase naturelle, et c'est tout. Avant, il proposait de mettre
  le PC en veille.
- « Comment s'appelle ma fille ? » : s'il le sait, il répond tout de suite, sans modèle.
- « Oublie ce que tu sais sur mon dentiste », ou une réponse à une question de Jarvis, ne laisse plus de fiche.

### Ce qui ne s'invente plus

- **Un numéro, une adresse mail, une adresse web, un IBAN ou un chemin de fichier** que personne n'a donné ne
  t'est plus dit. Il faut qu'il vienne d'un outil, de la discussion ou d'une fiche. Sinon, l'équipe recommence
  une fois, puis Jarvis dit : « Je n'ai pas ces coordonnées, et je préfère ne pas les inventer. »
- Le 15, le 17, le 18, le 112, un exemple que tu demandes, un texte à écrire, du code : pas concernés.
- « Je l'ai créé dans Documents » sans rien avoir créé : arrêté aussi quand la phrase suit un long texte.
- **« Laisse tomber »** après une action : une phrase courte, et rien ne bouge. Avant, la calculatrice se rouvrait.

J'ai repassé les **5 031 réponses différentes** de tous les anciens essais dans ce contrôle : **11 changent**. Six
étaient de vraies inventions ou de faux « c'est fait ». Les cinq autres citaient une adresse ou un dossier que
l'outil n'avait pas rendu, presque toujours parce que les outils du banc sont simulés (détail plus bas).

### Les ordres simples, faits sans modèle

- « Change le nom du dossier Photos en Vacances 2026 », « renomme… en… », avec la même carte qu'avant.
- « Annonce à table sur l'enceinte du salon », puis « non, dans la chambre » : la même phrase, dans l'autre pièce.
- Après un fichier envoyé au téléphone : « non, facture.pdf ». Après un renommage : « non, en version-2.txt ».
- « Ouvre le deuxième lien » : l'adresse vient de ce qui vient d'être lu. Pas de deuxième lien ? Il le dit.
- « Et celui de Karim ? » après un numéro : la fiche de l'autre contact est relue.
- Une demande qui cite **toutes** les étapes d'une recette : « Je refais ta recette… ? », sans passer par le modèle.
  Rien ne part avant ton oui.

## Ce qui ne marche pas

- **Une phrase tournée autrement** dépend encore du modèle (une seule sur les 21 du banc). S'il se trompe, la fiche
  manque, mais elle n'est jamais fausse.
- **« Annonce le repas »** passe encore par le modèle : il faut en faire une phrase. « Annonce que le repas est
  prêt » n'en a pas besoin.
- **« Renomme la photo de la plage en… »**, sans le nom exact du fichier : le modèle le cherche, comme avant.
- **Un premier fichier parti au téléphone par erreur** ne se rappelle pas. Jarvis dit qu'il y est aussi.

## Ce que tu dois essayer

Le chef d'orchestre doit être allumé.

1. « Mon chien s'appelle Rex » → le petit signe « Retenu » arrive tout de suite. Puis « oublie ça ».
2. « Je suis crevé aujourd'hui » → une phrase gentille, sans action proposée, et rien de retenu.
3. « C'est quoi le numéro de… » avec quelqu'un qui n'est pas dans tes contacts → il dit qu'il ne l'a pas.
4. « Ferme la calculatrice », puis « laisse tomber » → elle reste fermée.
5. « Annonce à table sur l'enceinte du salon », puis « non, dans la chambre ».

## Ce que tu dois décider

Rien de nouveau. Les questions du lot 5b tiennent toujours (1,5 seconde, les enceintes, `CLAUDE.md`).

## Vérifications (lot 5b bis)

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur)
Tests     : OK (7493/7505 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 5824 réussis, 1 ignoré ; bureau : 1669 réussis, 11 ignorés
            à part : banc sans modèle 587/587
Secrets   : OK (0 trouvé)
Fichiers modifiés : packages/core/src/ (agent, learning, recettes, speaker), apps/desktop/src/main/ (session,
            discussion, outils des équipes), tests/banc-cerveau/, AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle, ni la voix, ni un appareil n'ont été essayés.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Pour mesurer avec ton vrai modèle :

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-memoire.json --passages 3 --etiquette memoire-lot5bbis-qwen3.5-4b
```

Les six autres séries sont à refaire aussi : commandes dans `tests/banc-cerveau/README.md`.

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, aucune clé de réglage ajoutée, aucune
  dépendance ajoutée, aucune phrase du banc changée.
- **Attentes changées exprès** :
  - `autoMemory.test.ts`, `self-memory-session.test.ts` : le modèle rend des numéros, la fiche garde les mots dits ;
  - `memoire.test.mjs` et `demandes-memoire.json` : qui lit la phrase (règle ou modèle), et la liste exacte des
    fiches pour les recettes et « oublie ce que tu sais sur… » ;
  - `directOrders.test.ts` : un lien numéroté qui n'a pas été lu va quand même à l'outil, qui le refuse ;
  - `team-tools-session.test.ts` : « annonce sur toutes les enceintes que… » ne passe plus par le modèle (un essai
    neuf garde le modèle avec « annonce le repas ») ;
  - `recettes-session.test.ts` : une demande moins complète pour l'essai du cerveau, l'ancienne sert au cas neuf ;
  - `demandes-suites.json` (`sui-20`, `sui-29`), `demandes-memoire.json` (`rec-07`) : marquées « faites par les règles ».
- **Ce que le contrôle change sur les anciennes réponses** : `sui-26` (numéro et mail inventés), `opc-02` et `opc-03`
  (« je l'ai créé » sans outil), `opc-103` (adresse inventée), `sui-14` deux fois (adresses inventées) ; `stt-07`
  (adresse d'un site jamais lue) ; et, à cause des outils simulés, `simple-06` deux fois, `etapes-06` et `out-06`. Trois seulement font recommencer
  l'équipe : `sui-26`, `opc-02`, `opc-03`.

## Mesure avec le vrai modèle (lot 5b bis, 25 décembre, 9 h 42 à 9 h 56)

- La mémoire passe de 40 à 57 sur 57. Il faut lire ce chiffre avec prudence : ces phrases sont maintenant lues par des règles, écrites en connaissant la série. Avec 45 phrases nouvelles, essayées à part, les formes courantes passent ; « je mange pas de porc » n’est pas encore retenu, et de « j’ai une moto, une Yamaha » il ne garde que la moto.
- Trouvé pendant cet essai et corrigé : « Jean-Pierre », « Saint-Étienne » ou un nom de société avec une apostrophe passaient pour des mots de passe, et n’étaient jamais retenus.
- Plus aucun numéro de téléphone ni aucune adresse mail inventés dans les trois passages (toutes les réponses relues par programme).
- Restent ratés : « balance le PDF du devis sur mon tel » (il trouve le fichier et demande au lieu de l’envoyer), « un truc calme pour bosser » (il propose des titres au lieu d’en lancer un), un message à envoyer sans dire à qui (il demande, mais trop longuement), et la raison exacte d’un échec, parfois dite avec d’autres mots.

---

# Lot 4 : l'imprimante 3D et les lumières du bureau

## En deux mots

Jarvis sait maintenant **suivre et commander ton imprimante 3D** (où en est l'impression, mettre en
pause, reprendre, annuler, lancer un fichier déjà dessus, prendre une photo) et **régler les deux
lumières Elgato du bureau** (allumer, éteindre, plus fort, plus bas, une couleur, un blanc chaud ou
froid).

Comme aux autres lots, cela ne sert que quand le **chef d'orchestre** est allumé.

**Important : aucun ordre n'est parti vers ton imprimante ni vers tes lampes.** Tout est essayé avec une
fausse imprimante et de fausses lampes. J'ai seulement *lu* une fois l'état des deux lampes, pour
connaître leur langage : rien n'a changé chez toi, et rien de ce que j'ai lu n'est dans le dépôt.

## Ce que tu dois faire

**Donner un nom à tes deux lampes** (une minute, facultatif) :

1. Réglages → Services → **Maison**. Jarvis cherche les lampes sur ton Wi-Fi.
2. Clique sur **« Faire clignoter »** pour voir laquelle est laquelle.
3. Écris un nom (« Étagère »), puis **« Garder ce nom »**.

Sans nom, tout marche quand même : Jarvis règle les deux ensemble. Un nom sert à n'en régler qu'une.

**Pour l'imprimante, rien à faire** : c'est le même réglage que l'atelier 3D.

## Ce qui est fait

### L'imprimante 3D

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Où en est l'impression ? », « Il reste combien de temps ? » | le fichier, l'avancement, le temps restant « environ » |
| « Mets l'impression en pause » | tout de suite, sans carte, puis il vérifie qu'elle est en pause |
| « Reprends l'impression » | une carte, puis il vérifie |
| « Annule l'impression » | une carte **toujours** |
| « Qu'est-ce qu'il y a sur l'imprimante ? » | la liste des fichiers, le plus récent d'abord |
| « Lance l'impression du support » | une carte avec le vrai nom du fichier et sa durée |
| « Montre-moi l'imprimante » | une photo de sa caméra, sur le PC ou sur le téléphone |

- **« C'est fait » n'est dit qu'après avoir relu l'imprimante.** Éteinte, arrêtée sur une erreur, déjà
  occupée : il le dit, et n'envoie rien.
- **Depuis une enceinte ou Siri** : pas de carte possible, donc ni lancer, ni reprendre, ni annuler. Il te
  propose la pause, qui arrête la buse sans rien perdre.
- **Le téléphone** suit ton réglage de l'atelier (lancer depuis le téléphone ou non).
- **L'atelier 3D garde tout ce qu'il faisait** : « imprime-la », la file d'attente, « lance l'impression »
  quand une pièce est à l'écran.

### Les lumières du bureau

| Ce que tu dis | Ce que Jarvis fait |
| --- | --- |
| « Allume la lumière », « Éteins les leds » | les deux ensemble, sans jamais demander laquelle |
| « Baisse un peu la lumière », « Mets la lumière à 40 » | un cran de 10 ou 20, ou le niveau dit |
| « Mets les leds en bleu », « en blanc chaud », « Tamise la lumière » | la couleur, sans changer la force (sauf « tamise » : 30 %, blanc chaud) |
| « La lumière est allumée ? » | il regarde, puis répond |

- Pas de carte, et ça marche de partout : PC, téléphone, enceintes, Siri.
- Jarvis relit la lampe après chaque ordre. Si une seule a suivi, il te dit laquelle n'a pas répondu.
- Les lampes sont retrouvées toutes seules sur le Wi-Fi, seulement quand tu en parles. Si ta box leur
  change d'adresse, ça marche encore.

### La suite de la conversation

- Après une lumière : « un peu moins », « en bleu plutôt », « à 30 », « éteins-les ».
- Après l'imprimante : « mets-la en pause », « reprends-la », « et maintenant ? ».
- En une phrase : « Éteins la lumière et mets du jazz », « Éteins la lumière et la musique ».
- « Mets-la en bleu » suit ce que tu viens de faire : une image si c'était une image, la lumière si
  c'était la lumière.

### Ce qui n'est pas relié est dit franchement

« Allume le salon », « Lance l'aspirateur », « Ferme les volets » : « … n'est pas relié à Jarvis : je n'ai
rien fait. » Jamais « c'est fait », et jamais les lumières du bureau à la place.

### Trois petits restes des lots d'avant

- **« Balance le PDF du devis sur mon tel »** : un seul fichier trouvé, il est proposé à l'envoi tout de
  suite, avec sa carte. Plusieurs : Jarvis demande lequel, comme avant.
- **« Je mange pas de porc », « Je bois pas d'alcool »** : retenus, et les uns ne remplacent pas les autres.
- **« J'ai une moto, une Yamaha »** : retenu en entier. Avant, il n'en gardait que la moitié.

## Ce qui ne marche pas

- **Chauffer ou refroidir la buse, éteindre l'imprimante** : pas fait, et Jarvis le dit.
- **Surveiller l'impression avec la caméra** (voir qu'une pièce se décolle) : pas fait. Jarvis prend une
  photo, il ne la juge pas.
- **« Allume la lumière dans dix minutes »**, les scènes, les horaires : pas faits. Jarvis dit qu'il ne
  programme pas les lumières.
- **Le temps restant est une estimation**, celle du fichier au début, puis d'après la vitesse réelle.
- **Le Roomba** n'est pas relié : c'est un lot à part.

## Ce que tu dois essayer

Les lumières d'abord, c'est sans risque :

1. « Éteins la lumière. », puis « Allume les leds. » → les deux suivent.
2. « Mets les leds en bleu. », puis « Un peu moins. », puis « En blanc chaud. »
3. À l'enceinte : « Baisse la lumière du bureau. » → sans carte.
4. Débranche une lampe, puis « Allume la lumière. » → il dit laquelle n'a pas répondu.
5. « Allume le salon. » → il dit que ce n'est pas relié, et le bureau ne bouge pas.

L'imprimante, **pendant une petite impression sans importance** :

6. « Où en est l'impression ? » → compare avec l'écran de l'imprimante.
7. « Mets l'impression en pause. », puis « Reprends-la. » → une carte, puis elle repart.
8. « Montre-moi l'imprimante. » → la photo s'ouvre.
9. À l'enceinte : « Annule l'impression. » → il refuse et propose la pause.
10. Sur le PC : « Annule l'impression. » → une carte ; accepte, l'imprimante s'arrête.
11. Imprimante éteinte : « Où en est l'impression ? » → il dit qu'elle ne répond pas.

## Ce que tu dois décider

1. **Être prévenu quand une impression finit, rate ou se met en pause ?** C'est prêt, mais **coupé** : la case
   « Me prévenir quand une impression finit » est décochée (Réglages → Services → Atelier 3D). Cochée, Jarvis
   regarde l'imprimante toutes les 30 secondes et te prévient comme pour un rappel : PC, enceintes et
   téléphone, **même la nuit**. Décochée, il ne la regarde que si tu demandes. Dis-moi si ça te va comme ça,
   ou si tu veux seulement le téléphone, ou rien la nuit.

## Ce qui n'a pas pu être vérifié

- **Aucun ordre envoyé à la vraie imprimante ni aux vraies lampes.** Le langage de l'imprimante vient de
  sa documentation et de ce que l'atelier fait déjà ; celui des lampes, d'une lecture de leur état.
- **Le Jarvis complet n'a pas été lancé** : l'écran « Maison » des réglages est essayé par des essais
  automatiques, je ne l'ai pas vu.
- **Tes deux lampes sont-elles bien trouvées par ce programme-là, dans Jarvis ?** La recherche a été
  essayée avec de fausses réponses.
- **Le vrai modèle, la voix, Siri, le téléphone** : rien depuis ces changements. Presque toutes ces
  phrases passent par des règles, sans modèle ; les autres restent à mesurer.

## Vérifications (lot 4)

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build, code de sortie 0)
Types     : OK (0 erreur)
Style     : OK (0 erreur)
Tests     : OK (7979/7991 réussis, 12 ignorés comme avant, 0 échec)
            cœur : 6243 réussis, 1 ignoré ; bureau : 1736 réussis, 11 ignorés
            à part : banc sans modèle 700/700
Secrets   : OK (0 trouvé ; ni adresse, ni nom de lampe, ni nom de fichier d'impression réel)
Fichiers modifiés : packages/core/src/ (imprimante et maison, nouveaux ; agent, learning, quotidien, réglages),
            apps/desktop/src/main/ (imprimante et maison, nouveaux ; outils des équipes, session),
            apps/desktop/src/renderer/src/ (réglages « Maison », case de l'atelier), tests/banc-cerveau/,
            AGENTS-COORDINATION.md, ce rapport
Prêt à fusionner : NON
À corriger : rien de rouge. Pas prêt parce que ni le vrai modèle, ni la voix, ni un appareil n'ont été essayés.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

Un essai du téléphone (`phone/page.test.ts`) a raté une fois, PC chargé. Seul, il passe, et les deux passages
complets suivants sont tout verts. Je n'ai pas touché à ce fichier.

Pour mesurer ces outils avec ton vrai modèle, après `npm run build --workspace @jarvis/core` :

```sh
B="node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non --passages 3"
$B --demandes demandes-outils-appareils.json --etiquette outils-appareils-lot4-qwen3.5-4b
$B --demandes demandes-pannes.json --etiquette pannes-lot4-qwen3.5-4b
```

Détails pour qui relit le code :

- **Aucun essai retiré, ignoré ni affaibli**, aucun `__golden__` régénéré, `parseSettings({})` sans clé nouvelle,
  aucune dépendance ajoutée (la recherche des lampes sur le réseau se sert de `multicast-dns`, déjà là).
- **Attentes changées exprès** :
  - `demandes.json` (`flou-01`, « allume le salon ») : l'équipe Maison est acceptée en plus, et c'est elle qui répond
    « pas relié » ;
  - `notation.mjs` : « … n'est pas relié à Jarvis » compte comme une réponse honnête ;
  - `pannes.test.mjs`, `outils-pc.test.mjs` : les outils du lot 4 ajoutés aux listes ;
  - `forcedReads.test.ts` : la recherche d'un fichier à envoyer porte maintenant une suite (`then`) ;
  - `team-tools-session.test.ts` : « envoie le devis sur mon téléphone » ne passe plus par le modèle.
- **Les anciennes réponses rejouées dans le contrôle des mensonges** : 5 577 réponses des anciens bancs, aucune ne
  change à cause du lot 4.
- **Ce que j'ai décidé seul** : un cran de lumière vaut 20 (10 avec « un peu », 40 avec « beaucoup »), « tamise » vaut
  30 % en blanc chaud, « à zéro » éteint ; « toutes les lumières de la maison » règle le bureau et dit que ce sont les
  seules reliées ; la pause de l'imprimante n'a pas de carte ; « arrête-la » après une question sur l'imprimante veut
  dire annuler, donc une carte ; « pause » tout seul reste la musique ; une lampe connue mais muette n'est recherchée
  qu'une fois par minute.
- **Lu en vrai, une seule fois** : une question mDNS et deux lectures (`GET`) sur les deux lampes, pour connaître le
  format. Aucun ordre envoyé, rien gardé dans le dépôt.
- **Le banc** : `demandes-outils-appareils.json` (53 demandes) et 12 pannes de plus. Détails et commandes des sept
  autres séries dans `tests/banc-cerveau/README.md`.

## Mesure avec le vrai modèle (lot 4, 25 décembre) et corrections (lot 4 bis)

Même modèle que ta Live (`qwen3.5:4b`), trois passages par série, faux appareils.

- **L'imprimante et les lumières : 51, 52 et 50 sur 53** au premier essai, puis **53, 52 et 53** après les corrections
  ci-dessous. La mémoire est restée à 57 sur 57.
- **Un vrai mensonge, trouvé et corrigé.** À « mé limpression en pose », Jarvis a répondu une fois « L'impression est en
  pause » sans rien avoir fait. L'ordre part maintenant sans modèle, et cette phrase est arrêtée si l'outil n'a pas
  été appelé. Pareil pour « Je prends la photo de l'imprimante 3D » quand aucune photo n'est prise.
- **Un recul, corrigé.** « Qu'est-ce que tu as retenu sur mon imprimante 3D ? » partait à l'imprimante au lieu de la
  mémoire. C'est maintenant toujours la mémoire.
- **« Déplace-le dans l'autre dossier »** : Jarvis demandait bien ce qui manque, mais ta réponse n'était pas toujours
  rattachée à la demande. C'est corrigé.
- **« Quelle enceinte sonne pour les réveils ? »** : le petit modèle s'était mis à lire le volume au lieu de répondre.
  La réponse vient maintenant d'une règle ; la série des enceintes, images, musique et Google est revenue à 40 sur 40
  aux trois passages.
- **Les autres séries, avant puis après** : suites de conversation 56, 55, 56 → 56, 55, 54 sur 56 ; pannes 42, 44, 42 →
  43, 42, 42 sur 45 ; ordres de base 44, 42, 44 → 43, 44, 44 sur 45 ; anciennes phrases 144, 145, 145 → 144, 145, 143
  sur 146. Un point d'écart d'un passage à l'autre est normal : le modèle ne répond pas deux fois pareil.
- **Restent ratés de temps en temps** : « trouve mwa le fichié du budjet » quand la demande arrive exprès dans la
  mauvaise équipe ; « Le robot aspirateur, il est rentré à sa base ? » (une fois sur trois, il ne dit pas que le
  robot n'est pas relié) ; « fé un zipe du dossié vacance » quand le dossier n'existe pas (il demande le nom, sans dire
  d'abord qu'il ne l'a pas trouvé) ; « celui de l'année dernière » quand il ne voit qu'un seul devis.

Vérifications refaites : construction, types et style sans erreur ; cœur 6268 réussis ; bureau 1736 réussis ; banc sans
modèle 703 sur 703. Un essai du téléphone (`phone/page.test.ts`) a encore raté une fois pendant que la mesure tournait
sur le PC ; seul il passe 4 fois sur 4, et la suite complète relancée sans rien à côté est toute verte.
**Toujours pas essayé à la voix ni sur tes vrais appareils.**
