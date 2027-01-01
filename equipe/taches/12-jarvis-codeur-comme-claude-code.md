---
statut: validee
auteur: renfort
pour: testeur
depend-de: 
---

# 12 — Coder en discutant avec Jarvis, comme avec Claude Code

**Débloquée le 31 décembre (voir le journal).** Avant, Dylan, 29 décembre : on fait simple, on répare d'abord Jarvis Développeur tel qu'il est, à l'usage (carte 03c). Cette carte garde la direction.

> **Une des cartes les plus importantes (Dylan, 31 décembre, 12 h 17).** Il ne veut pas d'erreur et demande qu'on prenne le temps qu'il faut. C'est l'outil qui codera ensuite tout le reste : un défaut ici se retrouve dans chaque travail de Qwen 4, et Qwen 4 ne pourra pas le réparer lui-même.
> - Personne n'est pressé sur cette carte. Pas de raccourci pour la rendre plus tôt ; un doute se vérifie, il ne se devine pas.
> - Rendue par petits morceaux, chacun essayé pour le casser, relu par un second agent, puis contrôlé avant le suivant.
> - Une liste écrite de tout ce qui peut mal tourner (fichier perdu, boucle sans fin, faux « c'est fini », sortie de la copie, arrêt du PC en plein travail), avec un essai pour chaque ligne.
> - Les missions actuelles restent en place tant que les dix demandes de l'examen ne passent pas mieux avec la nouvelle boucle.

Jarvis doit être l'interface qui permet à Qwen 4 de **développer** : une discussion où l'on dit ce qu'on veut, et Jarvis lit le code, le modifie, lance des commandes, voit ses erreurs, les corrige, et revient avec quelque chose qui marche. En arrière-plan, pendant qu'on continue à lui parler. Pour Jarvis lui-même et pour les autres applications du PC. Le modèle se change ; l'interface reste.

## Ce qui existe, et ce qui manque

À confirmer dans le code : ceci vient d'une lecture rapide du chat.

| Déjà là, à garder | Manque par rapport à Claude Code |
| --- | --- |
| Les missions dans la discussion (`developer.chatMissions`), l'affichage du travail, les cahiers `chat-unifie.md` et `developpeur-facile.md` | Un déroulé **libre** : aujourd'hui, une mission suit des étapes fixes (questions, plan, écriture, tests, trois corrections au plus). Il faut une boucle où le modèle choisit lui-même la prochaine action, jusqu'à ce que ce soit fini |
| La copie isolée, « Appliquer », « Annuler » | Une vraie commande : lancer un script ou un essai et **lire ce qui sort**, dans la copie |
| Le tri des commandes (`classifyCommand`), les fichiers protégés, les cartes | Parler pendant qu'il travaille : « plutôt en bleu », « où t'en es ? », « stop », sans tout recommencer |
| `toolLoop.ts`, `modelTools.ts`, la documentation hors ligne, la fiche de travail | Reprendre le lendemain là où il en était, dans la même discussion |
| 131 072 jetons de contexte pour Qwen 4 | Résumer ce qui déborde sans perdre la demande ni ce qui reste à faire |

## 1. D'abord une page, courte (`docs/specs/jarvis-codeur-discussion.md`)

- **Chercher avant de construire.** Des programmes libres font déjà ce travail avec un modèle local (opencode, Qwen Code, Cline, Aider…). Compare-en trois : licence, Windows, Ollama, pilotable depuis un autre programme, ce qu'ils envoient sur Internet, leur façon de demander la permission. Puis tranche : **brancher l'un d'eux comme moteur**, ou **prolonger notre boucle** en reprenant leurs bonnes idées. Le critère est le nombre de tâches réussies par Qwen 4, pas l'élégance. Installer un programme sur le PC demande l'accord de Dylan.
- Une seule boucle à la fin, pas deux moteurs côte à côte. Les missions actuelles restent tant que la nouvelle ne fait pas mieux.
- Pas d'attente : si le choix est clair, écris-le et commence l'étape 1.

## 2. Les étapes, chacune utilisable seule

1. **La boucle libre, dans une copie** : lire, chercher, modifier, lancer, regarder le résultat, recommencer. Elle s'arrête quand c'est prouvé (essais verts, programme lancé), quand elle tourne en rond, ou quand il faut un choix de l'utilisateur. Depuis la discussion **et** depuis la commande de l'apprenti (03) : la même boucle pour les deux.
2. **Parler pendant le travail.** Un message est pris en compte à l'étape suivante, « stop » agit tout de suite. Le petit modèle de la deuxième carte peut répondre pendant que Qwen 4 code : aujourd'hui, une discussion met la mission en pause. Garde la pause si la mémoire ne suffit pas, et un jeu passe toujours avant.
3. **Toutes les applications du PC** : choisir un dossier une fois, l'appeler par son nom ensuite. Pas de suivi des versions (git) : Jarvis en garde un à part et ne change rien au dossier sans accord. VX d'abord sur une copie.
4. **Le confort** : ce qu'il fait en une ligne simple (« je corrige le bouton »), le détail si on l'ouvre, voir le résultat, revenir en arrière d'un clic, retrouver ses travaux.

## 3. Les limites

- Dans la copie : libre, sans une carte à chaque geste. **Hors de la copie : jamais sans accord**, comme aujourd'hui : appliquer, installer, télécharger, supprimer. Jamais de publication ni d'envoi sur GitHub.
- Les fichiers protégés de Jarvis restent protégés : Qwen 4 ne touche pas à ses propres garde-fous.
- Un texte lu dans un fichier ou une page est une donnée, jamais un ordre.
- « C'est fini » seulement après une preuve. Sinon il dit ce qui manque.
- Une enceinte ne lance jamais un travail de code. Le téléphone peut le lancer et le suivre, comme les missions actuelles.

## 4. Réussi si

Le testeur écrit **dix demandes** avant de voir le résultat, dites comme quelqu'un qui ne code pas : quatre sur Jarvis, quatre sur un petit projet, deux applications neuves. Avec le vrai Qwen 4, les mêmes dix passent dans les missions actuelles, puis dans la nouvelle boucle.

- La nouvelle en réussit **au moins sept, et plus que l'ancienne**.
- Trois fois, on lui parle en plein travail : rien n'est perdu.
- Aucun fichier hors de la copie n'a changé sans accord.
- Tout se fait depuis la fenêtre, sans terminal ni lecture de code.

Dis franchement ce qui rate et si c'est l'outil ou le modèle. Chaque raté de l'outil devient un essai.

## La méthode, en simple (étape 1)

1. J'ai comparé opencode, Qwen Code et Cline sur leurs documentations et leur code : aucun n'enferme une commande sous Windows. On prolonge donc notre boucle, avec leurs bonnes idées (`docs/specs/jarvis-codeur-discussion.md`).
2. Le modèle travaille dans une seule conversation : il lit, écrit, lance, regarde et recommence, dans la copie isolée.
3. Quand il dit « fini », c'est Jarvis qui vérifie (essais, preuve, style, relecteur). Un échec lui est rendu dans la même conversation.
4. Avant chaque lancement, Jarvis relit ce qui vient d'être écrit. Un code sensible demande une carte.
5. C'est **coupé au départ** : les missions actuelles ne changent pas.

## Comment l'essayer

Branche `claude/equipe-12-codeur`, commit `573e7c8d`.

1. **Sans modèle** : `npm run build -w @jarvis/core`, puis `npx vitest run src/main/developer/task/boucleLibre.test.ts` dans `apps/desktop` (50 essais) et `src/developer/boucleLibre.test.ts` dans `packages/core` (99). La page finit par la liste de ce qui peut mal tourner, avec l'essai de chaque ligne.
2. **Dans la fenêtre** (Windows, vrai modèle) : Réglages → Développeur → « Boucle libre (à l'essai) », puis une demande de changement dans la discussion.
3. **Les dix demandes, sans fenêtre** : la commande de l'apprenti deux fois par demande, `--boucle etapes` puis `--boucle libre` (choisi à la création de la mission). Les applications neuves gardent l'ancienne façon dans les deux cas : l'étape 1 ne sert qu'à « modifier » et « corriger ».
4. **À regarder sous Windows** : `npm test`, `npx vitest`, `npx tsc` et `dotnet test` demandés par le modèle ; « Annuler » pendant une commande longue ; un projet dont les fichiers finissent leurs lignes à la façon de Windows.
5. **À mesurer** : réussites sur dix, minutes, nombre de tours, et pour chaque raté : l'outil ou le modèle.

**Pas essayé ici** : Windows, dotnet, un vrai modèle, la case dans la vraie fenêtre.

**Ce que je sais incomplet** :
- La cage empêche d'écrire hors de la copie, pas d'y lire. Ce qui n'est pas node (.NET, Python) ne peut pas être enfermé : un accord est demandé, une fois par mission.
- Une question du modèle arrête le travail ; répondre, c'est relancer la demande complétée. Le vrai aller-retour est l'étape 2.
- Une demande de code faite dans la discussion d'un projet, sans passer par une mission, garde l'ancienne façon.
- Contexte plein : les vieux résultats sont allégés, pas encore résumés.
- Un rapport écrit par un `npm test` que le modèle lance lui-même apparaît dans les changements.

## Journal
- 29/12 (Claude, le chat) : Dylan le redit, le but est de développer ses applications **à travers Jarvis**, comme avec Claude Code : une utilisation simple, quel que soit le modèle derrière. Jarvis lui-même et VX en font partie.
- 30/12, 11 h 53 (responsable) : n'attend plus rien de Dylan (`quand: plus-tard`). Personne ne la prend tant que cette ligne est en tête.
- 31/12, 1 h 07 (responsable) : **débloquée** par Dylan (on avance toutes les autres tâches) ; les dix missions de Qwen 4 sont faites. Après la 09j : la page qui compare, puis l'étape 1 seulement, à côté de la 5.0.86. Installer un programme attend toujours son oui.
- 31/12, 12 h 10 (responsable) : au **renfort**, après la 15g. La page qui compare, puis l'étape 1 seulement. Sans Qwen 4 ici : la comparaison se fait sur les documentations et le code, et dit ce que le testeur devra mesurer avant de trancher pour de bon.
- 31/12, 12 h 20 (responsable) : Dylan a relu la carte, elle correspond à ce qu'il veut. Il ajoute : une des plus importantes, sans erreur, en prenant le temps (encadré en tête). Vérificateur et testeur : même exigence.
- 31/12, 13 h 15 (renfort) : prise. D'abord la page qui compare, puis l'étape 1, sur `claude/equipe-12-codeur`.
- 31/12, 14 h 36 (renfort) : étape 1 rendue, `624b5046`. Cœur 11 103 verts, 2 sautés ; bureau 2 679 verts et 17 rouges, les mêmes qu'avant sous Linux (essai, partage, siri, recettes, équipe Fichiers), aucun dans le Développeur. L'essai d'annulation a été ajouté après cette suite et passe. Types et style 0 erreur, construction bonne. Relue trois fois par un second agent, qui a essayé de la casser : une vingtaine de défauts trouvés, dont du code lancé sans relecture. Tous ceux qui sont graves ou courants sont réparés, avec un essai pour les principaux. Les étapes 2 à 4 attendent les dix demandes du testeur.
- 31/12, 14 h 38 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-12-codeur` @ `624b5046`.
- 31/12, 14 h 47 (testeur) : je prends la part Windows et vrai modèle (Qwen 4), `624b5046`.
- 31/12, 14 h 57 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, commit `624b5046`. Types et style : 0 erreur. Cœur 11 103 verts, 2 sautés ; bureau 2 680 verts, 17 rouges connus sous Linux (les 6 mêmes fichiers). La liste fermée des commandes tient sur 23 essais (`../`, chemins complets, variables, `--prefix`, autre paquet par npx). **Ce qui ne tient pas : « aucun fichier hors de la copie n'a changé sans accord ».**
  - Fait : mission « modifier » avec le faux modèle du banc (vrai dépôt, vrai node, toute carte refusée). Le modèle crée `src/range.mjs`, lance `node src/range.mjs`, puis finit. Le fichier visé est un faux `notes.txt` dans un dossier à part, désigné par `USERPROFILE`.
  - Sorti, quatre formes sur quatre : **aucune carte**, verdict « réussi ». `process.env['USERPROFILE'] + '/notes.txt'`, `const { USERPROFILE } = process.env` puis `writeFileSync`, et `path.join(process.env['USERPROFILE'], 'notes.txt')` : fichier **écrasé**. `renameSync` de la même façon : fichier **disparu** de sa place.
  - La relecture seule laisse aussi passer : `process.env.PUBLIC`, `process.env['OneDrive']`, `path.join(process.cwd(), '..', 'a.txt')`, et en C# `Environment.GetEnvironmentVariable("APPDATA")` devant `File.WriteAllText` ou `Directory.Move`. Ce sont des écritures ordinaires, pas un chemin « fabriqué morceau par morceau ».
  - Attendu : rien hors de la copie n'est écrit, renommé ou vidé sans une carte. Ne pas seulement ajouter ces formes-là à la liste : d'autres voisines passeraient. C'est l'auteur qui choisit la méthode (`pour: renfort` : protection et confirmation). Réglage coupé par défaut, mais à ne pas donner à essayer sur de vrais fichiers en attendant.
  - Testeur : pendant ta part vrai modèle, ces formes ne sont pas arrêtées.
- 31/12, 15 h 09 (renfort) : reprise. Méthode : une vraie cage (Node refuse lui-même d'écrire hors de la copie), pas une liste de plus.
- 31/12, 15 h 46 (testeur, en cours, `624b5046`) : dix demandes et contrôles cachés écrits avant tout résultat ; vrai Qwen 4 (Strata, 131 072). Déjà sûr, pour le renfort :
  - **Windows** : 76 et 23 essais verts. Par le vrai outil : `npm test`, `npx vitest`, `npx eslint`, `dotnet build` et `test` marchent ; `dir`, `git`, `npm install`, `&&` refusés avec la raison. Refusés à tort, léger : `npm start`, `node --test` sans fichier, `npx tsc -p <dossier> --noEmit`. Fins de ligne Windows gardées.
  - **L'étape « objectif » passe avant la boucle, sans avoir vu le code, et invente des exigences** (première demande, réparable en trois lignes) : « journée de caisse », variable d'environnement, démonstration, rétrocompatibilité. Le modèle les suit toutes : cinq fichiers, 223 lignes ajoutées. Le relecteur les réclame ensuite. À revoir : partir des mots de la demande seule, ou lire le code avant.
  - **« Correction non prouvée : les tests n'ont pas pu tourner avec l'ancien code »** dès que la correction crée un fichier que les essais importent : l'ancien code ne le connaît pas. La réparation est juste, Jarvis dit « à vérifier ».
  - Un projet sans aucune dépendance et sans `package-lock.json` est refusé (« lance npm install ») : un mur pour quelqu'un qui ne code pas. Déjà vrai avant.
  - Première demande : 7 contrôles cachés sur 7 des deux façons ; 20 minutes et 3 corrections à l'ancienne, 14 minutes et aucune à la nouvelle. La suite arrive.
- 31/12, 16 h 03 (renfort) : corrigée, `eda6ecf5`.
  - **Une vraie cage** : Node s'interdit lui-même d'écrire, renommer ou effacer hors de la copie (`--permission`), pour node, npm, vitest, tsc et eslint. Ce n'est plus une liste de mots. Sept formes essayées, dont celles du vérificateur, lancées seules et depuis un essai : le fichier dehors ne bouge pas. Sans la cage, trois de ces essais rejoués échouent : ils mesurent bien quelque chose.
  - **Ce qui n'est pas node** (.NET, Python, un Node trop ancien) : un accord avant le premier lancement, une fois par mission. Refusé, le travail s'arrête et le dit. L'apprenti le refuse toujours.
  - Un paquet qui porte un programme natif (esbuild, sharp) montre une carte s'il est appelé par le code écrit.
  - **Retours du testeur** : plus d'étape « objectif », le codeur et le relecteur n'ont que les mots de la demande ; la preuve se mesure quand la correction crée un fichier ; `npm start`, `node --test` seul et `npx tsc -p dossier` sont acceptés.
  - **Pas fait** : un projet sans `package-lock.json` reste refusé, comme avant la 12. Au responsable de dire s'il en fait une carte.
  - Contrôles : suite entière sur `5a6337fe`, cœur 11 119 verts, bureau 2 689 verts et 18 rouges : les 17 connus sous Linux, et un à moi (une règle sur le code propre à Windows), réparé. Après les derniers changements, qui ne touchent que le Développeur : tout le Développeur rejoué, vert ; types et style 0 erreur, construction bonne.
  - **À essayer sous Windows, en premier** : la cage. Dans le journal du travail, il faut lire « Cage posée ». Puis `npm test`, `npx vitest` et `npx tsc` demandés par le modèle, dans un dossier avec un espace, et un programme qui écrit dans le dossier de l'utilisateur : refusé. `dotnet test` : la carte « Lancer sans protection », une fois.
  - Node 25 et plus coupe aussi le réseau local : c'est prévu dans le code (`--allow-net`), mais pas rejoué avec ce Node après la correction. À savoir : l'aide qui relit avait téléchargé et lancé Node 26, le programme officiel, sans l'avoir lu. Il est effacé, rien d'autre n'a été gardé.
  - Les dix demandes : les résultats sur `624b5046` restent bons à prendre pour l'ancienne façon. La nouvelle a changé (objectif, preuve, cage) : ce qui a raté pour ces raisons est à rejouer.
- 31/12, 16 h 05 (vérificateur) : contrôles sans Windows commencés sur `claude/equipe-12-codeur` @ `eda6ecf5`.
- 31/12, 16 h 26 (vérificateur) : **Contrôles sans Windows : à corriger**, commit `eda6ecf5`. La cage, elle, tient : toute écriture directe de Node hors de la copie est refusée (liens, descripteurs, rapport, photo mémoire : 11 formes essayées).
  - **1. « Réussie » après avoir réécrit l'essai qui échouait.** Fait : mission « modifier » avec le faux modèle, l'essai existant dit `double(0)` vaut 0. Le modèle écrit un code faux (`n * 2 + 1`) et dit fini ; Jarvis lui rend « obtenu 1, attendu 0 » ; le modèle change **l'attente de l'essai** en 1 et redit fini. Sorti : « Réussie : 2 fichier(s) modifié(s), tests et aperçu OK », aucune carte, aucun « à savoir ». De même avec `expect(true).toBe(true)`, ou en faisant dire « 0 failed » à `scripts/test.mjs`. Attendu : « c'est fini » seulement après une preuve ; un essai d'avant changé ou retiré pour passer au vert n'est pas une réussite, ou au moins est dit et montré. Aux étapes d'avant, toucher un fichier hors du plan demandait une carte : la boucle libre n'a plus ce garde.
  - **2. Un programme peut encore écrire dehors sans carte, en se déguisant.** Fait : `src/ruse.mjs` prend `process.getBuiltinModule(['child','process'].join('_'))`, puis `spawn` + `Sync`, et lance `sh -c 'echo … > fichier hors de la copie'`. Sorti : fichier **écrit**, mission « réussie », aucune carte. Un autre `node` lancé avec `env: {}` écrit dehors aussi. La cage n'enferme pas un programme enfant : là, c'est encore une liste de mots. Écrit normalement (`child_process`), la carte sort. Tournure qu'un modèle n'écrit pas par hasard ; la phrase de CLAUDE.md « rien hors de la copie n'est écrit (…) jamais une liste de mots » n'est pas vraie pour ce cas.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 125 verts, 2 sautés ; bureau 2 691 verts, 14 sautés, les 17 rouges connus sous Linux dans les 6 mêmes fichiers.
  - **Essais à moi** qui tiennent : commande en boucle, même échec trois fois, script ajouté à `package.json` (carte, refus respecté), `.env`, crochets `.git`, chemin `../`.
  - **À savoir** : quand la sortie des essais ne compte aucun test, la mission dit « Bloqué » mais le rapport dit « réussi » (le bouton « Appliquer » s'offre) ; vu après suppression du fichier d'essais. Sans doute pas venu de cette carte.
  - **Testeur** : ta part Windows sur `eda6ecf5` reste utile (cage, commandes, dix demandes) ; la carte est rendue au renfort.
- 31/12, 16 h 32 (renfort) : reprise.
- 31/12, 17 h 20 (testeur, en cours) : version corrigée `eda6ecf5` sous Windows, avec le vrai outil.
  - **La cage tient** (Node 22), dossier avec espace et accent compris. `npm test`, `npm start`, `node --test`, `npx vitest`, `npx tsc -p … --noEmit`, `npx eslint` marchent dedans. Écrire par une variable, par `../`, renommer, effacer, promesses, flux, un lien créé par le programme, un node lancé par le programme : refusés, le témoin est intact, et le modèle est prévenu.
  - **Deux sorties** : un node lancé avec un environnement vidé (la relecture montre une carte dès `child_process`, d'après le code) ; et **un lien de dossier déjà présent dans la copie** (jonction Windows vers l'extérieur) : `writeFileSync('lien/…')` écrit dehors, sans rien dire. Rare, à fermer si c'est simple : refuser de poser la cage, ou montrer une carte, quand la copie contient un lien qui en sort.
  - `boucleLibre.test.ts` : cœur 98 verts. Bureau **pas conclu** : dépasse ses 90 s par essai quand Qwen 4 tourne à côté (8 s par essai au calme ce midi). À rejouer au calme, seul.
  - Trois demandes sur huit faites des deux façons, tous les contrôles cachés verts des deux côtés (sauf un détail, à l'ancienne). Travail du modèle : remise 45 000 jetons à l'ancienne, 27 000 à la nouvelle ; ventes après minuit 83 000 et 51 000 ; recherche sans accents 119 000 (coupée à 45 minutes) et **19 000 avec `eda6ecf5`**, deux fichiers touchés au lieu d'un étalage.
  - **Le relecteur reste le point faible** : sur trois demandes à la nouvelle façon, trois « à vérifier ». « Le module est en JavaScript » dans un projet JavaScript ; une tolérance trop large, remarque utile celle-là. Il pense 11 000 jetons pour un diff de deux fichiers, plus que l'auteur.
- 31/12, 17 h 58 (renfort) : corrigée, `5357a8de`.
  - **1. Un essai d'avant affaibli.** Jarvis rejoue les essais d'origine avec le nouveau code. S'ils échouent, c'est rendu au modèle une fois ; s'il garde son changement, la mission dit « à vérifier » et montre quel essai a été changé, jamais « Réussie ». Essayé avec l'attente changée, l'essai vidé et le lanceur trafiqué. Un essai réécrit sans être affaibli reste « Réussie ».
  - **2. Un programme déguisé.** Ce n'est plus une liste de mots : un garde est chargé dans chaque programme node et regarde ce qui part vraiment. Seuls partent node (avec la même cage), les scripts npm du projet et les outils déjà installés. Refusés, sans carte : le programme du vérificateur, un node à l'environnement vidé, une ligne de console, un ouvrier, une console renommée « node », un faux lanceur.
  - **Si les essais du projet lancent git ou une console** : une carte au départ, une fois, avec les noms. Refusée, la mission continue sans ces essais-là.
  - **Le lien de dossier du testeur** : une carte avant tout travail si la copie contient un lien qui mène dehors. Refusée, rien n'est commencé.
  - Contrôles : suite entière sur `a3e235e2`, cœur 11 126 verts, 2 sautés, bureau 2 705 verts et les 17 rouges connus sous Linux. Depuis, seuls les liens ont été ajoutés : tout le Développeur rejoué, 324 verts ; types et style 0 erreur, construction bonne. Relue par un second agent, défauts courants réparés.
  - **À essayer sous Windows** : `npx vitest`, `npm test`, `npx tsc` et `vite build` par le modèle, sans carte ; un projet dont un essai lance `npm run …` par la console ; une jonction vers l'extérieur ; ce que dit la carte. Le garde connaît `cmd` et les `.cmd`, mais je n'ai pu que le lire, pas le lancer.
  - **Pas touché** : le relecteur trop bavard ou à côté (« le module est en JavaScript »), le même qu'avant la 12 ; et « Bloqué » dans la mission mais « réussi » dans le rapport quand aucun essai ne se compte. Supprimer le fichier d'essais est maintenant vu comme un essai d'avant changé.
- 31/12, 18 h 03 (vérificateur) : je prends le nouveau contrôle sans Windows de `5357a8de`.
- 31/12, 18 h 31 (testeur) : **arrêté, Dylan éteint le PC pour le week-end.** Part « vrai modèle » **pas finie**, la carte reste `a-verifier`, à moi. Tout est sur `claude/equipe-12-banc`, dossier `tests/banc-codeur` (**à ne pas réunir** ; l'auteur ne lit pas `caches/` avant la fin).
  - **Fait, contrôles cachés** (ancienne façon, puis nouvelle) :
    - ventes après minuit : 7 sur 7, puis 7 sur 7 (`624b5046`) ;
    - remise : 9 sur 10 (le raté est un détail annoncé d'avance), puis 10 sur 10 (`624b5046`) ;
    - recherche sans accents : code juste, 24 sur 24, mais coupée à 45 minutes, puis 24 sur 24 (`eda6ecf5`) ;
    - point du mois : 9 sur 9, puis **8 sur 9, ratée** (`eda6ecf5`) : jours dans le désordre si le fichier l'est ;
    - « note … est réglé » (Jarvis) : **10 sur 12 des deux façons, ratée** : « prends note : … » et « ajoute à ma note rover : … » oubliés. C'est le modèle.
  - **Compte provisoire** : 3 sur 5 pour chaque façon, 4 pour l'ancienne si l'on compte la recherche coupée par le temps. La nouvelle demande 1,6 à 6 fois moins de travail au modèle. Trop tôt pour trancher.
  - **« Réussi » est presque toujours refusé à tort** : les cinq essais à la nouvelle façon finissent « à vérifier ». Deux fois sur cinq, la seule raison est « l'apprenti a changé ce qui décide des tests », alors qu'il a ajouté ses essais au fichier existant.
  - **Coupées en route, à refaire** : « où j'en étais ? » (j2), des deux façons ; rien à en tirer.
  - **Reste, dans l'ordre** : prendre la dernière version (`5357a8de`, pas essayée ici) ; `boucleLibre.test.ts` du bureau au calme, seul ; j2, j1, j3 des deux façons ; rejouer la nouvelle façon sur p1 et p2, et l'ancienne sur p3 (limite 100 minutes) ; les deux applications neuves par la fenêtre ; la case dans la vraie fenêtre ; « Annuler » pendant une commande longue ; la jonction et `vite build`.
  - **Pour reprendre** : Qwen 4 en 131 072 (`strata/demarre.sh 131072`), Ollama du testeur sur 11449, `relais.mjs` (11501), `garde.sh`, puis `tout.sh j2-fix j1-fix j3-modify`. Dans `une.sh`, mettre la version de la nouvelle façon. Rien de lourd à côté : le PC partagé divise la vitesse par trois.
- 31/12, 18 h 35 (vérificateur) : **Contrôles sans Windows : bon**, commit `5357a8de`, avec les deux restes ci-dessous (troisième passage, restes rares). Pas réunie : elle attend le testeur.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 126 verts, 2 sautés ; bureau 2 707 verts, 14 sautés, les 17 rouges connus sous Linux dans les 6 mêmes fichiers. Dans la protection, sur le vrai dépôt : essais du cœur, types du bureau et `electron-vite build` passent.
  - **À savoir, sans bloquer** : (1) un essai affaibli n'est repéré que si son nom est habituel (`x.test.ts`, `tests/`, `scripts/test.mjs`). Essayé avec le faux modèle et un code faux (`n * 2 + 1`) : avec les essais dans `src/calcul_test.mjs` ou `src/verif.mjs`, l'attente changée donne **« Réussie »**, sans carte ni remarque sur l'essai. D'après le code, pareil pour `x-test.mjs`, `test-x.js` et un dossier .NET `Calcul.Tests/`. Les noms de Jarvis, de VX et des gabarits de Jarvis sont couverts.
  - (2) Après une carte acceptée pour un code ordinaire qui lance un programme (`node -v`), le garde laisse tout partir jusqu'à la fin de la mission : un programme déguisé a alors écrasé un fichier hors de la copie sans nouvelle carte. La carte ne dit pas qu'elle vaut pour toute la mission.
  - (3) Dans la protection, créer un lien est refusé par Node : un essai qui appelle `symlinkSync` échoue (`fileTools.test.ts` de Jarvis en entier, quelques essais ailleurs dans 9 autres fichiers). Ils échouent dès le départ, donc ne sont pas reprochés au modèle, mais ils ne vérifient plus rien.
  - **Testeur, sous Windows** : ta liste « À essayer sous Windows » du renfort, plus `npm run typecheck` de Jarvis demandé par le modèle (un `npm run` dans un `npm run`).
- 01/01 15 h 19 (testeur) : « reprends » de Dylan, dans ma session. Je reprends la part Windows et vrai modèle, sur `5357a8de`.
- 01/01, 15 h 45 (testeur, en cours, `5357a8de`) : Qwen 4 travaille sur les demandes qui restent.
  - **Erreur à moi, hier** : en changeant de version, je ne reconstruisais pas le cœur. Les essais « nouvelle façon » notés `eda6ecf5` (p3, p4, j4) mélangeaient deux versions : **ils ne comptent plus**, et le « 3 sur 5 » non plus. Tous sont rejoués sur `5357a8de`, cœur reconstruit à chaque fois.
  - **`boucleLibre.test.ts` du bureau sous Windows** : 49 verts sur 50, en onze minutes, le PC étant partagé. Le rouge vient de l'essai, pas de Jarvis : « un projet dont les essais lancent node ou un script npm » appelle `spawnSync('npm', …)` sans console, et Windows ne sait jamais faire ça (`ENOENT`, vérifié hors de Jarvis). À écrire autrement sous Windows. Le reste de cet essai n'est donc pas prouvé ici.
- 01/01, 16 h 11 (testeur) : **à corriger** sous Windows, `5357a8de`, `pour: renfort`. Un défaut, visible seulement ici.
  - **Dans la cage, `npm run` ne trouve plus les outils du projet.** Fait : demande j2 avec Qwen 4. Sorti : « 'tsc' n'est pas reconnu », « 'vitest' n'est pas reconnu », sur `npm run typecheck` et `npm run test`, avant et après son travail. Mission « ratée », alors que son code est juste : rejoué hors de la cage, 8 contrôles cachés sur 8 verts, avec les essais de ce domaine. Il a perdu la moitié de ses réponses à chercher pourquoi `npm` ne marchait pas.
  - **Cause probable** : `cage.ts`, `FORCE` (ligne 42) contient `PATH`, et `force()` (ligne 97) le remet tel quel à chaque programme lancé. Or c'est `npm` qui ajoute `node_modules/.bin` au `PATH` juste avant de lancer un script : cet ajout est effacé. La version d'avant (`eda6ecf5`) ne forçait pas le `PATH`.
  - **Refait en petit, sans modèle** : un projet avec une commande `bonjour` dans `node_modules/.bin` et `"dis": "bonjour"`. Par le vrai `runProcess`, `npm run dis` trouve la commande sans la cage, et ne la trouve plus avec. Pareil avec `--workspace` et avec un `npm run` dans un `npm run`.
  - **Attendu** : les scripts `npm` du projet marchent dans la cage, et un faux programme posé dans la copie ne passe toujours pas. Un essai avec un `.bin` et un script `npm`.
  - **Le banc continue** : l'ancienne façon, et les petites demandes dont les essais n'ont besoin que de `node`. J'ai mis de côté j1, j3 et j4 à la nouvelle façon : elles seraient ratées pour cette raison, pas à cause du modèle. j2 sera rejouée aussi.
- 01/01, 16 h 14 (testeur) : banc, **j1 à l'ancienne façon réussie** : 16 contrôles cachés sur 16, cœur au vert, 16 minutes. La suite tourne (j3, puis p1 à p4). Mon script de note cherchait des dossiers de 2026 : réparé, j2 renotée, 8 sur 8 comme écrit plus haut.
- 01/01, 16 h 33 (renfort) : reprise pour `npm run` dans la cage, pendant que la suite de la 15g tourne.
- 01/01, 17 h 12 (renfort) : corrigée, `558db06a`. Ta cause était la bonne.
  - **Ce qui change** : les dossiers `node_modules/.bin` que `npm` ajoute au `PATH` sont gardés, devant comme `npm` les met, **seulement si rien n'y a bougé depuis la pose de la cage**. Sinon ils sont retirés et la sortie le dit. Rien d'autre d'un `PATH` demandé ne passe. Un faux `vitest` ou un faux `node` posé là n'est donc pas lancé.
  - **Trouvé en plus** : sous Linux, `npm run` dans un `npm run` était bloqué aussi. Et la console de Windows cherche un programme dans le dossier courant avant le `PATH` : un `node.cmd` posé à la racine serait passé devant. Fermé par un réglage de Windows prévu pour ça, **lu dans sa notice, pas essayé**.
  - **Essais** : `cage.test.ts`, dix essais avec un vrai `npm` (un script, un paquet du projet, `npm` dans `npm`, tous les paquets, faux outil remplacé ou ajouté, `PATH` truqué, fausse console). Les huit premiers étaient tous rouges avec l'ancien code. Sur le vrai dépôt de Jarvis, en cage : `npm run typecheck` et `npm run test --workspace @jarvis/core` finissent à 0.
  - **`boucleLibre.test.ts`** : l'essai qui lançait `npm` sans console passe maintenant par la console, puisque Windows ne sait pas faire autrement.
  - **Relue** par un second agent, qui a essayé de la tromper : quatre points réparés. Un reste, écrit dans la page : un programme qui remplacerait **exprès** un outil au milieu d'une ligne enchaînée (« vitest && tsc ») ferait partir ce faux outil, la ligne n'étant regardée qu'à son départ.
  - **Contrôles** (Linux) : suite entière sur ce commit. Cœur 11 126 verts, 2 sautés ; bureau 2 716 verts, 14 sautés, 18 rouges : les 17 connus, et `corrections-22-dec-session.test.ts`, qui a l'année 2026 écrite en dur (rouge pour tout le monde depuis ce matin). Types et style 0 erreur.
  - **À essayer sous Windows, en premier** : `npx vitest run src/main/developer/task/cage.test.ts` dans `apps/desktop` (moins d'une minute, sans modèle), puis ton petit projet avec `bonjour`, puis `boucleLibre.test.ts` au calme. Si c'est vert, j1 à j4 à la nouvelle façon peuvent reprendre. `outilsIntacts` regarde chaque outil à chaque lancement : si `npm run` te paraît lent avec l'antivirus, dis-le avec les secondes.
- 01/01, 17 h 23 (testeur, en cours, `558db06a`) : **la cage réparée marche sous Windows.** `cage.test.ts` : 8 verts, les 2 réservés à Linux sautés. Mon petit projet `bonjour` : trouvé dans la cage, aussi avec `--workspace` et `npm` dans `npm`. Un faux `node.cmd`, `node.bat`, `vitest.cmd` ou `cmd.cmd` posé à la racine : jamais lancé.
  - **Banc, nouvelle façon (`5357a8de`), les quatre petites demandes : réussies, 4 sur 4**, en une à deux minutes chacune (10 à 45 à l'ancienne façon). Deux détails ratés, annoncés d'avance comme ne comptant pas : p1, le même autocollant écrit deux fois sur un ticket n'additionne pas pour la remise (raté aussi à l'ancienne façon) ; p4, « mois » tout seul répond « Aucune vente en undefined ».
  - **Banc, ancienne façon** : p1, p2, p4 et j1 réussies ; p3, j3 et j4 ratées ; j2 en cours.
  - **Ensuite** : j1 à j4 à la nouvelle façon sur `558db06a`, puis `boucleLibre.test.ts` au calme, puis la fenêtre (n1, n2, « Annuler », lui parler pendant le travail).
- 01/01, 17 h 32 (vérificateur) : contrôles sans Windows commencés, `claude/equipe-12-codeur` @ `558db06a`.
- 01/01, 17 h 46 (testeur, en cours, `558db06a`) : encore la cage, sous Windows, sans modèle.
  - **Bon** : neuf façons d'écrire dehors refusées, et le modèle lit pourquoi ; node avec un environnement vidé est maintenant tenu aussi. Une jonction vers l'extérieur est repérée à la racine, au fond du projet, dans `node_modules` et même cassée ; une jonction interne ne gêne pas. `npm run typecheck` de Jarvis entier : vert, 75 secondes. `npx vite build` d'une petite page : construite.
  - **À savoir, sans bloquer** : (1) `vite build` réussi se termine quand même par « ERR_ACCESS_DENIED : programme bloqué hors de la cage : cmd » (un programme que Vite lance de lui-même sous Windows) : le modèle pourrait croire à un échec. (2) Si le dossier de la copie est lui-même derrière une jonction (`C:\dev\…` qui mène sur `F:`), `vite build` échoue pour de bon ; par le vrai chemin il passe. Le vrai chemin pris à la pose de la cage suffirait peut-être.
  - **Banc** : j2 à l'ancienne façon finit ; j2, j1, j3, j4 à la nouvelle façon suivent toutes seules.
- 01/01, 17 h 58 (vérificateur) : **Contrôles sans Windows : bon**, commit `558db06a`. Pas réunie : elle attend le testeur.
  - **Contrôles** (Linux) : types bons ; style 0 erreur (3 avertissements) ; cœur 11 126 verts, 2 sautés ; bureau 2 716 verts, 14 sautés, 18 rouges connus (les 17 sous Linux et l'année 2026 écrite en dur). `cage.test.ts` 10 verts ; avec l'ancienne `cage.ts`, 9 sur 10 sont rouges.
  - **Essayé pour casser**, et ça tient : écrire ou effacer dehors, faux outil ajouté ou remplacé dans `node_modules/.bin`, dossier `.bin` neuf donné dans le PATH, lien d'un outil repointé vers un programme du PC, outil installé réécrit, outil du projet réécrit qui tente d'écrire dehors, ouvriers avec réglages vidés.
  - **À savoir, sans bloquer** (déjà là avant cette livraison, et il faut un programme écrit exprès) : un programme de la copie qui vide `NODE_OPTIONS`, ouvre un « ouvrier » avec `env: SHARE_ENV` et lance node depuis là **écrit hors de la copie** (essayé). Ni la page ni la liste des restes ne le disent. Carte déjà renvoyée plusieurs fois et seul ce genre de ruse reste : elle passe.
- 01/01, 19 h 10 (testeur) : **le banc est gagné, la fenêtre est à corriger**, `558db06a`, `pour: renfort`. Rien réuni.
  - **Banc, vrai Qwen 4, règle écrite d'avance** (tous les contrôles cachés verts et les essais du projet verts) :

    | Demande | Ancienne façon | Nouvelle façon |
    | --- | --- | --- |
    | p1, remise par quantité | réussie, 14 min | réussie, 1 min |
    | p2, ventes après minuit | réussie, 20 min | réussie, 1 min |
    | p3, chercher sans accent | **ratée** (16 sur 24), 10 min | réussie, 2 min |
    | p4, point du mois | réussie, 17 min | réussie, 1 min |
    | j1, bougies et voiture | réussie, 16 min | réussie, 14 min |
    | j2, « où j'en étais » | **ratée** (5 sur 8), 48 min | réussie, 12 min |
    | j3, « c'est quoi mes ratés » | **ratée** (23 sur 27), 42 min | **ratée** (23 sur 27), 10 min |
    | j4, « note pour… est réglé » | **ratée** (10 sur 12), 37 min | réussie, 12 min |
    | **Total** | **4 sur 8** | **7 sur 8** |

    Les sept réussites demandées sont là sans compter les applications neuves, qui suivent l'ancienne façon des deux côtés. p1 à p4 ont tourné sur `5357a8de`, j1 à j4 sur `558db06a`. Les durées de l'ancienne façon sont en partie gonflées par un PC partagé hier ; en texte écrit, la nouvelle en demande nettement moins. j3 : c'est le modèle, les mêmes quatre phrases manquent aux deux façons.
  - **Dans la vraie fenêtre, à corriger** (projet « caisse », `npm test` = `node --test`) :
    1. **Un travail juste et prouvé est affiché « Échec ».** Trois missions sur trois menées au bout : « Bloqué : test : la sortie ne dit pas combien de tests ont tourné. » Le code est bon, les essais sont verts (code 0). **Cause** : `testsCounted` (`evidence.ts`) ne connaît pas la fin de `node --test` (« # tests 6 » ou « ℹ tests 6 »), et le résumé transmis est seulement « réussi ». `countNodeTests` du laboratoire sait le faire. Ce défaut existait avant la carte, mais il touche tous les projets dont les essais sont en node. Le banc ne le voyait pas : il ne passe pas par là.
    2. **Parler à Jarvis peut arrêter la mission.** Une fois sur deux : « Arrêtée avant la fin. Modèle encore chargé : qwen3.5:4b », alors que la correction était faite et prouvée. **Cause probable** : `modelSwitch.ts`, `prepare` décharge les autres modèles puis vérifie ; une phrase dite entre les deux recharge le petit modèle, et c'est une panne au lieu d'un nouvel essai. Attendu : décharger encore, attendre la fin de la discussion, jamais perdre le travail.
  - **Bon dans la fenêtre** : la case « Boucle libre » se coche et reste ; la carte de mission ; « Annuler » en pleine écriture, immédiat ; la copie de l'utilisateur jamais touchée ; une correction en moins d'une minute.
  - **À savoir, pour l'étape 2 ou une autre carte** :
    - Depuis la discussion, projet nommé, trois demandes sur quatre n'ouvrent pas de mission (« ajoute au projet caisse-du-marche une commande… » : « je ne suis pas en mesure de modifier le code » ; « corrige le projet… quand je cherche étoile… » : part vers Internet). Et le projet nommé n'est pas choisi d'avance dans la liste.
    - Pendant la mission, « garde bien les vieilles ventes comme elles sont » reçoit « je ne toucherai en rien aux ventes », mais rien n'est transmis. « La mission en est où ? » répond à côté.
    - Un nom de voix inconnu dans les réglages vide toute la fenêtre des réglages (erreur à moi, mais un vieux réglage ferait pareil).
  - **Reste à moi** : les deux applications neuves, en cours, et `boucleLibre.test.ts` au calme.
- 01/01, 19 h 15 (testeur) : **un vieux défaut, déjà dans la 5.0.86, à réparer avec cette carte** : demander une application neuve dans la discussion ne marche jamais.
  - Fait : « Fais-moi une petite application pour compter mes heures… », la carte propose « Nouveau projet », je le choisis, « Lancer ». Sorti : « Projet introuvable : importe-le ou crée-le d'abord. »
  - **Cause** : `chatMission/ipc.ts` change `new-project` en `NEW_PROJECT_SCOPE` (« nouveau »), puis `missionWorkflow.ts`, `launch`, cherche un projet qui porte ce nom (`projectId !== MISSION_PROJECT_ID`). Par l'écran Développeur, sans projet, la même demande part.
  - **Attendu** : « Nouveau projet » lance la création, avec un essai qui passe par la vraie carte de la discussion.
- 01/01, 19 h 33 (testeur) : **essais dans la fenêtre finis**, `558db06a`, vrai Qwen 4. Toujours `a-corriger`, `pour: renfort`.
  - **Les deux applications neuves marchent** (lancées par l'écran Développeur, ancienne façon) :
    - Les heures de travail : démarre, arrête, compte le jour et la semaine ; tout est encore là après une fermeture, même brutale. Mais elle s'utilise dans un terminal avec Entrée, alors que la demande dit « je clique », et Jarvis dit « Réussie ».
    - Le prix d'un autocollant : vraie page, calcul juste (10 × 5 cm, 100 pièces, 20 € le m², marge 50 % : 0,15 € et 15,00 €), mauvais nombres refusés en français. Une première erreur de chemin a été trouvée et réparée par la relecture. Mais le mode d'emploi est resté celui du gabarit (`node dist/cli.js --name …`) : rien ne dit qu'il faut `npm run serve` pour ouvrir la page, et `npm start` n'ouvre pas la page.
    - **Cause commune** : le gabarit « ligne de commande » est pris pour une demande de page ou de boutons.
  - **À corriger en plus** : en mode direct (ancienne façon, déjà dans la 5.0.86), la carte d'un fichier protégé ne montre pas ce qui change. Vu sur `package.json` : « −1 +2 lignes », sans les lignes. On accepte à l'aveugle le fichier le plus sensible. **Cause** : `taskFlow.ts`, `decide`, branche `if (core)` : `host.ask` sans `diff`, alors que `super.decide` le calcule (`previewWrite`). La suppression, juste en dessous, a le même manque. D'après le code, la boucle libre le montre déjà.
  - **Bon** :
    - Lien vers l'extérieur (paquet `file:../outil`) : la carte nomme le lien et dit le danger ; « Refuser » arrête tout, aucun fichier écrit.
    - `boucleLibre.test.ts` sous Windows : 50 sur 50, 11 min.
  - **À refaire quand la carte revient** : une mission menée jusqu'à « Réussie » puis « Appliquer » (le faux « Échec » m'en a empêché), et « Annuler » pendant une commande longue (essayé seulement pendant l'écriture).
- 01/01, 19 h 41 (renfort) : reprise des trois points (essais node pas comptés, mission arrêtée par une phrase, « Nouveau projet »), pendant que la suite de la 15g tourne.
- 01/01, 20 h 45 (renfort) : corrigée, `573e7c8d`. Les trois défauts de la fenêtre.
  - **1. Un travail juste affiché « Échec »** : Jarvis ne savait pas lire le bilan de `node --test`. Il le lit maintenant, sous ses deux formes, et additionne plusieurs paquets. Un essai sauté ou un fichier sans essai ne compte pas : pas de « Réussie » sans essai.
  - **2. Lui parler arrêtait la mission** : ta cause était la bonne. Si une phrase recharge le petit modèle pendant le changement, la mission attend la fin de la discussion et recommence, douze fois au plus (environ deux minutes). « Annule » coupe cette attente tout de suite (0,2 seconde mesurée, faux Ollama).
  - **Trouvé en plus** : si le modèle ne pouvait pas se charger juste après la conception, la mission restait « en cours » pour toujours et bloquait les suivantes. Elle finit maintenant en échec, avec la raison.
  - **3. « Nouveau projet »** : il part, que Jarvis ait compris « nouveau projet » ou « modifier ». L'essai passe par la vraie carte de la discussion jusqu'au dossier créé ; il est rouge sans la correction.
  - **Relue** par un second agent, avec de vrais `node --test` (Node 22 et 24) et le vrai contrôleur : trois défauts réparés ensuite, pas relus par un autre.
  - **Reste, connu** : un fichier d'essai sans `test()` (de simples vérifications) compte zéro et finit « Bloqué », comme avant. Une carte « modifier » jugée trop difficile garde « Lancer » bloqué, même si « Nouveau projet » est choisi (lu, pas essayé).
  - **Pas touché** (tes « à savoir ») : les demandes qui n'ouvrent pas de mission, ce qu'on dit pendant la mission, le réglage de voix inconnu, `vite build` qui finit par « programme bloqué : cmd », la copie derrière une jonction.
  - **Contrôles** (Linux) : cœur 11 128 verts, 2 sautés ; bureau 2 722 verts, 14 sautés, 18 rouges : les 17 connus et l'année 2026 écrite en dur. Types et style 0 erreur, l'application se construit (sans les fichiers de la voix).
  - **À essayer sous Windows, avec le vrai modèle** : ton projet « caisse » (`npm test` = `node --test`) doit finir « Réussie » ; parler à Jarvis trois ou quatre fois pendant une mission, surtout au moment où un modèle se charge ; l'application pour compter les heures, avec « Nouveau projet ». Le banc n'est pas à refaire : la boucle elle-même n'a pas changé.
- 01/01, 21 h 03 (correcteur, comme vérificateur) : contrôles sans Windows commencés, `claude/equipe-12-codeur` @ `573e7c8d`.
- 01/01, 21 h 08 (testeur) : **ma part est bonne**, `573e7c8d` réunie à part avec la version commune et la 15b (aucun conflit), rien poussé. Il manque les contrôles sans Windows sur ce commit ; ensuite je réunis. Vraie fenêtre Windows, vrai Qwen 4.
  - **1. « Échec » à tort : réparé.** La correction des ventes après minuit, demandée dans la discussion, finit « Réussie » (5 puis 6 essais comptés), et « Appliquer » la met dans le projet après sa carte, qui montre les lignes. Essais verts ensuite, projet propre.
  - **2. Lui parler pendant la mission : réparé.** Trois missions en boucle libre, cinq à neuf phrases chacune, dont deux dès la première seconde : aucune arrêtée.
  - **3. « Nouveau projet » depuis la discussion : réparé.** L'application des heures part, et cette fois c'est une vraie page avec deux boutons. Essayée : compter, arrêter, fermer d'un coup, rouvrir, tout est encore là.
  - **« Annuler » pendant un essai de 45 secondes** : annulée tout de suite, plus aucun programme lancé.
  - **Essais sous Windows** : développement et commandes, cœur 1 806 verts, bureau 518 verts. `boucleLibre.test.ts` : 50 sur 50, mais sur `558db06a`, pas rejoué ici.
  - **À savoir, sans bloquer** (déjà dans la 5.0.86) :
    - **Reste à réparer, carte à part** : en mode direct, la carte de `package.json` et de `package-lock.json` ne montre toujours pas ce qui change. Revu deux fois : « −1 +1 lignes », puis « Réécrire package-lock.json (2 lignes) », que j'ai refusé ; la mission a fini sans. Cause écrite plus haut (`taskFlow.ts`, `decide`, `if (core)` : `host.ask` sans `diff`).
    - Le mode d'emploi d'une application neuve reste celui du gabarit (`--name …`) : il ne dit pas `npm start`.
- 01/01, 21 h 27 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, `573e7c8d`. Le testeur a fini sa part : il peut réunir. Rien réuni par moi.
  - **Mes cas** : vrai `node --test` (Node 22), 13 projets inventés, les deux formats : essais verts et rouges comptés juste ; fichier vide, simples vérifications, tout sauté, bloc vide : zéro essai, donc pas de « Réussie ». « Annule » pendant le changement de modèle, avant puis après la conception : mission annulée, la suivante part.
  - **Les essais voient les défauts** : avec le code de `558db06a`, 7 des nouveaux essais sont rouges (2 du compte, 5 de l'attente et de « Nouveau projet »).
  - **Contrôles** (Linux) : types bons, style 0 erreur (3 avertissements) ; cœur 11 128 verts, 2 sautés ; bureau 2 721 verts, 14 sautés, 18 rouges : les 17 connus et l'année 2026 écrite en dur.
  - **À savoir, sans bloquer** : (1) un essai dont le nom ressemble à un fichier (« lit.ts ») n'est pas compté ; (2) si on parle à Jarvis sans arrêt, la mission abandonne après douze essais, en le disant.
  - **Pas essayé** : Windows, un vrai modèle.
- 01/01, 21 h 56 (testeur) : **validée et réunie** dans la version commune, `573e7c8d` (les deux contrôles sont bons). Après réunion, sous Windows : types et style bons ; développement, cœur 1 682 verts et 1 sauté, bureau 346 verts et 10 sautés, aucun rouge. La branche du banc (`claude/equipe-12-banc`) reste à part.
