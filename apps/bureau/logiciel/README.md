# Le Bureau : l'équipe en 3D

Un petit logiciel à part (cartes 13, 13a, 13d) : une fenêtre qui montre qui fait quoi, d'après les cartes et le rapport de l'équipe sur GitHub, et d'où l'on parle aux agents de ce PC (13b, 13e). Deux choses partent d'ici : la sonnette d'un agent du cloud (13f), si elle est branchée, et ce qu'on écrit à un agent, vers l'IA qui est derrière lui (13c). Fermé, plus rien ne tourne, sauf les agents lancés d'ici qui travaillent encore ou qui ont un réveil ; il ne démarre pas avec Windows.

## L'ouvrir

```bash
npm ci
npm run ouvrir               # la fenêtre (le premier lancement télécharge Electron)
npm run construire:dossier   # sortie/win-unpacked/Bureau.exe, sans rien installer
npm run construire           # sortie/Le-Bureau-Setup-<version>.exe (sous Windows ; sous Linux il faut wine)
npm run voir                 # dans un navigateur : http://127.0.0.1:8123/
```

Ce dossier a son propre `package-lock.json` : la racine et Jarvis ne changent pas.

## Ce qu'il montre, et d'où ça vient

- Tout est lu sur un dépôt GitHub **public**, sans compte ni jeton : l'en-tête et le journal des cartes, `RAPPORT.md`, les derniers envois. Aucun modèle, aucune phrase inventée. Rien n'est envoyé.
- **Quatre états, pas un de plus** (13h, `src/etat/situation.js`, pur) : au travail (rond vert), attend ta réponse (bulle jaune « ? »), terminé (coche bleue), arrêté (carré orange). Sur un personnage : son poste et cinq mots au plus. En haut à gauche : combien de chaque, et qui t'attend. Dans l'ordre : ce que ce PC mesure, puis la ligne « État » que l'agent écrit dans son rapport, puis ses cartes. « Au travail » d'après GitHub : une carte en cours ou sa ligne « État », et une nouvelle de moins de `minutesSansNouvelles` ; la fiche dit que GitHub ne sait pas s'il est ouvert.
- **« Le testeur a terminé »** (`src/etat/fins.js`, pur) : une notification Windows par arrêt, une minute après (s'il reprend, rien ; plusieurs ensemble, une seule). Lancé d'ici : sa session s'arrête et les cartes relues ensuite ne lui laissent rien de prêt. Les autres : la ligne `- **État** : terminé, 30/12 12 h 10` de leur rapport. Il faut une trace de vrai travail depuis la fois d'avant : une carte, ou dix minutes d'affilée. Rien à l'ouverture, pendant un jeu, la nuit, ou case décochée, et rien n'est rattrapé ensuite. Un clic ramène la fenêtre et ouvre sa fiche. Refusée par Windows : l'icône clignote. Electron crée lui-même le raccourci du menu Démarrer que Windows exige.
- **Le chef d'atelier** (11d, `src/etat/blocages.js`, pur ; sa marche : `src/chef.js`) : il va se tenir devant celui qui est bloqué et rentre quand c'est réglé. Un agent sans un signe depuis une heure et demie alors qu'une carte l'attend, une carte renvoyée trois fois, deux cartes qui s'attendent, une question sans réponse depuis trois heures, une carte oubliée. Toute la liste est dans sa fiche. Un agent que ce PC voit travailler n'est jamais dit arrêté, et sans la liste des envois rien n'est dit. Mêmes règles que Jarvis, mêmes dix situations d'essai (`packages/core/src/equipe/situations.json`). Il ne relance personne. `"chef": true` dans les réglages.
- `quand: plus-tard` ou `quand: annulee` sur une carte : elle n'attend personne et n'est prête pour personne.
- Sa tâche : la carte `en-cours` à son nom qui a bougé en dernier ; pour qui n'a pas de carte à son nom, la dernière qu'il a dit prendre et n'a pas finie.
- **Qui a rendu, renvoyé ou validé quoi** : le changement du `statut` de la carte fait foi, pas les mots du journal. Le bureau relit la carte juste avant chaque ligne récente (une fois, puis c'est gardé) et compare. Un changement sans un mot dans le journal se montre aussi, sans signature. Les mots ne servent que pour ce qui ne change pas le statut (« bon », « je prends »), et si GitHub refuse ces relectures.
- Fenêtre regardée : une lecture toutes les 90 secondes ; sinon toutes les 5 minutes ; aucune pendant un jeu. Un agent d'ici s'arrête : on relit tout de suite. GitHub permet 60 demandes par heure et par adresse Internet, partagées avec Jarvis. Mesuré le 30 décembre 2026 : l'équipe envoie 24 fois par heure, 43 au plus. Une lecture coûte une demande (`compare` : les envois et les fichiers touchés d'un coup), plus une toutes les 5 minutes pour les autres branches : 52 par heure au plus. Près de la limite, `src/etat/rythme.js` espace tout seul ; à la limite, l'heure du prochain essai est écrite et le dernier état reste.
- 30 images par seconde devant, 10 derrière une autre fenêtre, aucune cachée ou pendant un jeu (`fichierJeu`, écrit par Jarvis).

- **Les réunions sont vraies.** Une carte est rendue ou renvoyée : celui qui l'écrit et celui qui la reçoit vont à la table (`passages` dans `lecture.js`). À l'heure du topo, tous ceux dont on a des nouvelles récentes. Qui n'en donne plus reste assis. Une réunion ne se rejoue jamais ; en ouvrant, seule la dernière carte passée depuis moins de 15 minutes se montre.
- **Le petit son** : deux notes, une fois par demande, une case dans « Plus ». Un seul mot nouveau (un numéro, un nom) fait une autre demande : une phrase récrite peut donc sonner une fois de trop, jamais l'inverse. La nuit et pendant un jeu, il attend ; la case le coupe.
- Une demande du rapport montre sa première phrase, entière ; le reste s'ouvre au clic. Un agent attend une réponse ou il n'attend rien : un texte qui commence par « rien » n'est une demande que si la suite réclame quelque chose (« sauf », « il manque », une question, « ton oui ») ; sinon c'est une remarque, dans la fiche.
- **« J'ai répondu »** (`src/etat/repondues.js`, pur) : le rapport n'est réécrit que plus tard, donc le patron dit lui-même qu'une demande est réglée. Elle quitte aussitôt la liste, l'étiquette et la fiche, sur ce PC seulement (`localStorage`) ; rien ne part. Elle revient si un mot nouveau apparaît, ou si l'agent l'a enlevée puis la repose ; pour une carte, si une autre question y est datée. « Déjà répondu », dans « Plus », les garde sous la main, avec « La remettre ». **Écrire à un agent, ou répondre à son accord, retire tout seul ce qu'il attendait**, même une demande de son rapport pas encore lue ; ça ne revient que s'il redemande. Un seul geste par demande : « Répondre » pour un agent d'ici, « J'ai répondu » pour les autres.

## Les réglages

`reglages.json` : titre, dépôt, équipe (nom, poste, place, allure, signatures dans les journaux, branches). Pour les changer sans toucher au code : le même fichier, avec seulement ce qui change, dans `%APPDATA%\Le Bureau\reglages.json`. Exemple : `{"depot": {"branche": "autre"}, "equipe": [{"cle": "senior", "nom": "Ada"}]}`. Chacun est retrouvé par sa `cle`, une clé nouvelle s'ajoute ; avec `"equipeSeule": true`, seuls ceux qui sont écrits restent. `juge` : à qui va une carte rendue. `heuresDuTopo`, `nuit` (`de`, `a`) : les heures. Chacun s'assoit dans l'ordre de la liste, sans place à choisir : la pièce, la table et les chemins se calculent (`src/plan.js`) et grandissent avec l'équipe, `placesLibres` bureaux vides compris. Allures : `senior`, `testeur`, `verificateur`, `correcteur`, `batisseur`, `chef`, `robot`, `vide` (poste qui attend quelqu'un) ; sans allure, un personnage neuf est composé. `reveil` (`{"minute": 2}`, et `"heures": [8, 9]` si ce n'est pas toute la journée) : pour qui se réveille une fois par heure. Entre deux réveils il « dort » ; deux réveils passés sans un mot alors qu'une carte l'attend : « attendu depuis… ». Un poste du rapport ou des cartes absent des réglages est nommé en haut à gauche. `sonnette` (`{"statut": "a-verifier"}`, et `"pour": "correcteur"` s'il le faut) : ce qui réveille un agent du cloud.

## Les sonnettes

- Une carte **entre** dans l'état écrit dans `sonnette` : le bureau lance la tâche programmée de cet agent ([notice](https://platform.claude.com/docs/en/api/claude-code/routines-fire)). `src/etat/guetteur.js` (pur) décide, `electron/sonnettes.mjs` envoie. Aucun texte n'est envoyé.
- Une fois par changement, dix minutes au moins entre deux réveils du même agent, bouton compris. Un raté n'est jamais réessayé tout seul (la notice le dit : deux demandes font deux passages) : le réveil de l'heure reste le filet.
- Pas de sonnerie pour un changement découvert plus d'une heure après la lecture d'avant, ni pendant un jeu (rien n'est lu).
- Sonnette branchée : une lecture toutes les 4 minutes, même fenêtre cachée.
- Le jeton est chiffré (`safeStorage`) dans `%APPDATA%\Le Bureau\sonnettes.json`. La fenêtre l'envoie une fois et ne peut pas le relire. Sans chiffrement, il n'est pas écrit et s'oublie à la fermeture. Seule adresse possible : celle d'Anthropic.

## Leur parler, en ajouter (13b, 13e)

- **Derrière** : `electron/gardien.mjs`, notre propre programme lancé en simple Node, sans fenêtre ni console, détaché. Il tient les agents (`electron/agents.mjs`) et leur liste (`electron/equipe.mjs`). La fenêtre lui parle par un tuyau local (`electron/lien.mjs`), avec un mot de passe tiré à chaque démarrage. Il s'arrête avec le bureau si personne ne travaille, n'attend une réponse ou n'a de réveil.
- **Claude Code** : `claude -p` en `stream-json` dans les deux sens ([notice](https://code.claude.com/docs/en/headless)), celui installé sur le PC, sans `--bare`. Le compte est celui de Claude Code : aucun jeton n'est lu ici. Les clés payantes sont retirées de son environnement, et s'il en trouve une quand même (`apiKeySource`), rien ne lui est envoyé. `--permission-prompt-tool stdio` fait venir ses demandes d'accord jusqu'ici : c'est ce qu'emploie l'Agent SDK, mais la notice ne le décrit pas ; relevé sur la version 2.1.358.
- **La discussion** (`src/etat/conversation.js`, pur) : ce qu'il écrit, ce qu'il fait en une ligne, le détail exact replié. « Envoyé », puis « Lu » quand Claude Code le rend ; sinon « Pas arrivé », texte gardé.
- **Un accord** montre l'action exacte, jamais coupée. Accepter ne vaut que pour cette fois ; rien n'est accepté d'office. « Tu as accepté » ne s'écrit que quand l'IA a reçu la réponse : pas arrivée, la demande reste ouverte et le dit ; impossible à savoir, c'est dit aussi. Écrire pendant une demande n'est ni oui ni non : l'agent répond, puis redemande.
- **Un nouveau** : sa copie du code (`copies` dans les réglages : `depot`, `racine`, `prefixe`), un nom qui reste sur ce PC, un modèle pris dans ce que Claude Code propose à ce compte (`modeles` : une phrase par famille ; un modèle inconnu montre la description de Claude Code). Tant que sa fiche n'est pas acceptée : `--restricted` et les seuls outils de lecture. Au oui, le bureau écrit `ROLE-….md` dans sa copie, et il suit les règles de l'équipe, en mode `auto`.
- **Un agent de l'équipe** (`pilote` dans les réglages : `dossier`, `modele`, `consigne`, `verrou`, `reveil`) : le bureau reprend sa place une fois sa fenêtre fermée. `verrou` est celui de `equipe/lancer.ps1`, tenu par un petit PowerShell caché : jamais deux fois le même. Une conversation à lui qui a bougé depuis moins de dix minutes le retient aussi.
- **La conversation peut finir, l'agent reste** : perdue ou remplacée, une neuve reçoit leurs derniers échanges, et c'est dit.
- **Les réveils** sont faits par le bureau (les outils de réveil de Claude Code lui sont retirés). Au repos dix minutes, son programme se ferme et reprend la même conversation au message suivant.
- **Arrêter, retirer** : le travail pas encore envoyé se dit d'abord. Rien n'est jamais effacé, ni copie, ni fiche, ni discussion.
- Tout est dans `%APPDATA%\Le Bureau\agents` : `equipe.json`, une discussion par agent, `gardien.txt` (ce qui se passe, jamais ce qui se dit).
- Ceux du cloud ne se pilotent pas d'ici : chaque réveil ouvre une conversation neuve, et `claude -p --cloud` y dépose un message puis se ferme, sans rendre la réponse.

## N'importe quelle IA derrière un personnage (13c)

- **La prise commune** : `electron/ias/index.mjs` dit ce qu'une IA doit savoir faire (lancer, parler, suivre, arrêter). Un fichier par sorte : `claude.mjs`, `jarvis.mjs`, `cle.mjs` (jointe par Internet avec une clé). Le personnage, sa discussion et le dessin n'en savent rien : ils ne connaissent que les mots de `suivre` (`src/etat/conversation.js`).
- **Ce que chacune sait faire** est dans `src/etat/ias.js`, pas dans les réglages : c'est notre code qui donne ces moyens. Une fiche dit ce que le poste demande (`besoin: discuter`, `lire` ou `coder` ; absent, ou un mot inconnu dans la ligne : tout, par prudence). Il manque quelque chose : c'est dit avant, et le gardien refuse aussi. Un poste de l'équipe (`pilote`) ne reçoit jamais une IA qui ne sait pas le tenir ; quelqu'un d'embauché, avec un second oui.
- **Changer d'IA** : même nom, même poste, mêmes tâches, même discussion. L'autre IA commence une conversation neuve avec les derniers échanges ; ils partent donc chez elle, et c'est écrit. Changer seulement de modèle garde la conversation.
- **Jarvis** : par la porte qu'il ouvre à un téléphone (`127.0.0.1:53130`, jamais ailleurs), avec un code à six chiffres. C'est lui qui répond, avec ses règles, ses outils et ses demandes d'accord ; le bureau ne s'adresse jamais à son modèle. Ses missions se lancent dans sa fenêtre. Un message : 4 000 lettres au plus. Le téléphone et le bureau partagent la même session de Jarvis : écrire des deux en même temps arrête la première réponse.
- **Une IA à clé** (Mistral livré) : elle discute, sans aucun outil. Elle ne garde rien : la discussion repart à chaque message, 60 000 lettres au plus. En ajouter une qui parle pareil (`/models`, `/chat/completions`) : un bloc de plus dans `ias` (`sorte: "cle"`, `nom`, `adresse` en https, `page`, `prix`, `donnees`, `modeles`).
- **Les clés** : tapées dans la fenêtre, essayées sans rien dépenser (la liste des modèles), chiffrées dans `%APPDATA%\Le Bureau\cles.json` (`safeStorage`), confiées au gardien en mémoire. Jamais rendues à la fenêtre, jamais dans un journal. Débranchée, la clé est effacée, sans copie d'avant.
- **Ce que chaque éditeur permet** (lu le 30 décembre 2026) : Claude Code, chacun avec son propre abonnement, connecté par lui-même, et seulement pour son usage ([règles](https://code.claude.com/docs/en/legal-and-compliance)) ; si l'appli est donnée un jour, elle ne devra plus écarter les clés API de Claude Code. Mistral, une clé à soi ; l'accès par clé n'est pas dans l'offre gratuite ([offres](https://docs.mistral.ai/admin/billing-usage/subscriptions)), et le crédit est payé d'avance ([facturation](https://docs.mistral.ai/admin/billing-usage/billing)).

## Leur temps (13g)

- Le bouton « Leur temps » et chaque fiche. Un temps est **mesuré**, sur des traces de ce PC qui portent une heure ; sinon « inconnu ». Jamais déduit de GitHub, jamais de classement aux heures. `src/etat/temps.js` (pur) calcule, `electron/temps.mjs` lit, `src/horaires.js` montre.
- `traces` dans les réglages dit où (`*` : n'importe quel dossier). `conversations` : un dossier de Claude Code. `missions` : celles faites par la fenêtre de Jarvis Développeur ; `commandes` : celles faites par la commande ; `modele` : le début du nom du modèle suivi, pour ne pas compter le travail d'un autre. `cloud: true` : ses heures ne sont pas lisibles d'ici.
- **Travail** : le modèle réfléchit, écrit, ou lance une commande de moins d'une minute. **Attente** : une commande plus longue, des essais, un sous-agent, un autre modèle. **Arrêt** : une réponse attendue, un jeu, le quota, une panne. Entre deux demandes : rien. Un silence de plus de 15 minutes au milieu d'une réponse (25 pour une mission) n'est pas compté.
- D'une conversation, seules l'heure et la sorte de chaque ligne sont gardées (`temps.json`, à côté des réglages de l'utilisateur) ; aucun texte. Rien ne quitte le PC.
- Personne d'autre n'écrit l'heure des parties de jeu : le bureau les note quand il est ouvert.
- Pas comptés, faute de trace : les réponses de Jarvis dans la discussion, et ses pauses pour laisser passer une discussion.

## Le code

- `src/etat/lecture.js` (pur) et `src/etat/github.js` : la seule lecture de l'état. `src/etat/moments.js` (pur) : quand se réunir, quand sonner. `src/plan.js` (pur) : la pièce, les places et les chemins, d'après le nombre de places ; `src/pose.js` (pur) : les articulations ; `src/reunion.js` : se lever, marcher, s'asseoir. `src/interface.js` : ce qui s'écrit par-dessus. `src/main.js` et le reste : la pièce. `electron/principal.mjs` : la fenêtre. `src/fondre.js` : une fois la pièce construite, ce qui ne bouge pas est réuni par matière ; sans lui, le dessin demande dix fois plus au processeur. Un objet qui doit bouger se met dans `mobiles` (`main.js`), et les ombres ne se refont que si quelqu'un quitte son bureau.
- `npm test` : la lecture, sur un faux GitHub. `node tests/fenetre.essai.mjs [programme]` : le vrai logiciel, ouvert, mis en pause par un faux jeu, puis fermé. Sans carte graphique : `ESSAI_LOGICIEL="--use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist"`. À lancer sur le programme **construit** : un fichier oublié dans le paquet ne se voit que là.
- `node tests/vie.essai.mjs` : une réunion et le son dans un vrai navigateur, sur un faux GitHub (cinq minutes sans carte graphique).
- `node tests/sonnette.essai.mjs [programme]` : la sonnette dans le vrai logiciel, avec un faux GitHub et un faux Anthropic ; le jeton est cherché partout après.
- `node tests/temps.essai.mjs [programme]` : « Leur temps » dans le vrai logiciel, sur des traces inventées ; les minutes affichées sont comparées aux traces.
- `node tests/discussion.essai.mjs [programme]` : ajouter quelqu'un, lui parler, dire oui à sa fiche, répondre à une demande, fermer et rouvrir, retirer ; avec un vrai dépôt git et un faux Claude Code (`tests/faux-claude.mjs`).
- `node tests/ias.essai.mjs [programme]` : brancher une IA à clé, embaucher avec elle, être prévenu, changer d'IA, brancher Jarvis et lui parler ; avec de fausses IA (`tests/faux-ias.mjs`).
- `node tests/repondu.essai.mjs [programme]` : « J'ai répondu », répondre depuis la discussion, « Le vérificateur a terminé » et son clic (fausse notification), et une réponse que Jarvis ne reçoit pas. Les dix situations de la 13h : `tests/situations.test.mjs`.
- `npm run photos`, puis `python3 alleger.py` : les images de `docs/specs/bureau`.

Licences : `three`, `electron` et `electron-builder` sont en MIT (Chromium, dans Electron : BSD et autres licences libres, livrées à côté du programme). Dessins et icône faits par nous.

Pas encore : parler à voix haute, donner un ordre à l'équipe par Jarvis (carte 11a), le texte du topo sur le tableau (carte 11c).
