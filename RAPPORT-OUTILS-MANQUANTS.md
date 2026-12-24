# Les outils manquants : rapport

Mission : `MISSIONS-OUTILS-MANQUANTS.md`. Branche `bases-quotidien`. **Rien n'est publié, et la Live
installée n'a pas été touchée.** Commencé le 24 décembre 2026.

La mission est longue : elle se fait en plusieurs lots, et chaque lot ajoute sa partie à ce rapport.

| Lot | Paragraphes de la mission | État |
| --- | --- | --- |
| Lot 1 | § 1 « le filet de sécurité » et § 2 « les pièges » | fait, **pas essayé avec un vrai modèle ni à la voix** |
| Lots suivants | § 3 à § 10 | pas commencés |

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
