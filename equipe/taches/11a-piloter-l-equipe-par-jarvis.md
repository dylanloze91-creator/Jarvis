---
statut: validee
pour: testeur windows
auteur: bureau
repare: verificateur
depend-de: 09e, 10d, 13h
---

# 11a — Piloter l'équipe en parlant à Jarvis

Choisie par Dylan le 28 décembre au soir. Aujourd'hui il passe par Claude (le chat) pour savoir où en est l'équipe, ajouter une demande et débloquer ce qui l'attend. Il veut le faire en parlant à Jarvis.

| Il dit | Jarvis |
| --- | --- |
| « Où en est l'équipe ? » | trois phrases : ce qui est fini, ce qui est en cours, ce qui l'attend. Lu dans les cartes à jour, avec l'heure de la dernière nouvelle. Jamais « ils travaillent » si rien n'a bougé depuis longtemps |
| « Qu'est-ce qui m'attend ? » | les cartes `attend-dylan`, une à la fois, avec la question posée simplement |
| « Oui », « non », « plus tard » à une de ces questions | la réponse est gardée, mot pour mot, avec la carte et l'heure, et il répète ce qui a été compris |
| « Ajoute ça aux tâches : … » | la boîte à idées (09e), marquée « pour l'équipe » |
| « Dis au testeur de lâcher la carte graphique », « l'équipe, pause », « reprenez » | un ordre court, laissé dans un fichier que chaque agent lit entre deux étapes |

- **Sans modèle** pour lire l'état : les en-têtes et les journaux des cartes sont faits pour ça. Lecture seule du dépôt, aucun jeton dans Jarvis.
- **L'échange passe par un dossier local** de `C:\dev\jarvis-data`, jamais par le dépôt : ce qu'il dit reste chez lui.
- « Reçu » n'est dit que si l'agent l'a lu. Agent fermé ou à court d'abonnement : Jarvis le dit. Il ne relance rien lui-même.
- **Les accords** : un « oui » donné par Jarvis compte pour les choix courants (par quoi commencer, garder ou écarter, remettre à plus tard). **Publier, payer, installer, supprimer, allumer une caméra ou lancer l'imprimante** redemandent son oui dans la session de l'agent. Avant de compter sur le premier point, demande à Dylan, une fois et dans ta session, s'il est d'accord : une carte ne peut pas donner cet accord à sa place.
- Depuis le PC et le téléphone. Depuis une enceinte : écouter l'état et ajouter une idée, jamais répondre à une question.
- « L'équipe de France », « mon équipe au boulot » : pas pour nous.

**Réussi si** : l'état dit correspond aux cartes sur dix situations fabriquées (carte refusée, agent arrêté, rien de neuf, trois questions en attente…) ; vingt phrases pour, vingt contre ; un ordre et une réponse arrivent vraiment aux deux agents ; un « oui » dit sans question en attente n'accorde rien.

## Comment l'essayer

Branche `claude/equipe-11a-piloter`, `04198d87`. Il faut le chef d'orchestre allumé et `C:\dev\jarvis-data` présent.

**La méthode, en simple.** Jarvis lit les cartes sur GitHub et calcule ses phrases, sans modèle. Une carte n'est dite « en cours » que si quelqu'un y a écrit depuis moins de deux heures. Une réponse ou un ordre est un petit fichier sur le PC ; l'agent le lit avec une commande qui laisse un reçu, et Jarvis ne dit « lu » que s'il voit ce reçu. Ce que ça ne sait pas faire : toucher les agents du cloud (ils ne voient pas le PC), ni savoir si un agent obéit. L'autre façon, passer par le bureau 3D ouvert, ne marcherait pas quand il est fermé.

**Sans Windows (vérificateur)** : `equipe.test.ts` (cœur), `equipe-session.test.ts` et `topo.test.ts` (bureau).

**Sous Windows, sans modèle (testeur Windows)**, dans un Jarvis d'essai :
1. « Où en est l'équipe ? » : trois phrases, à comparer aux cartes. La deuxième fois est immédiate.
2. « Qu'est-ce qui m'attend ? » : « L'équipe n'attend rien de toi », ou une seule question. Pour voir la suite, il faut une carte `attend-dylan` ou une question dans `RAPPORT.md`.
3. Réponds « oui » : « J'ai noté oui pour … ». « Oui, mais … » : il demande avant de noter. Sans question posée, « oui » ne note rien.
4. « Dis au testeur de lâcher la carte graphique », puis « il l'a lu ? » : pas encore. Lance `node equipe/messages.mjs testeur`, redemande : lu.
5. « L'équipe, pause », `node equipe/messages.mjs senior` : EN PAUSE. « Reprenez » : plus rien.
6. « Ajoute ça aux tâches : un bouton rouge » : dans tes idées, et dans `idees-pour-l-equipe.json`.
7. Du téléphone : pareil. D'une enceinte : l'état et une idée seulement.
**Après l'essai, efface les mots d'essai** de `C:\dev\jarvis-data\equipe-messages` et l'idée d'essai : un vrai agent les lirait.

**Besoin du vrai modèle** : rien.

## Journal
- 29/12 (Claude, le chat) : la réponse à « où en est l'équipe ? » sera le topo de la 11c. Le compte des tâches et les questions en attente restent lus sans modèle.
- 29/12, 23 h 55 (responsable) : n'attend plus la 08a. Ce n'était qu'un ordre de passage, et la 08a a besoin des mains de Dylan devant la webcam : elle aurait arrêté 11a, 11b, 11d et tout ce qui suit.
- 30/12, 11 h 58 (responsable) : **confiée au développeur du bureau** (oui de Dylan), après la 13h. Elle vise la 5.0.86. La base d'abord : « où en est l'équipe ? » et « qu'est-ce qui m'attend ? », lus dans les cartes, sans modèle ; les réponses et les ordres ensuite. Branche à part, `claude/equipe-11a-piloter`, partie de `claude/equipe`. Reprends `packages/core/src/topo/equipe.ts`, qui lit déjà les cartes, et apprends-lui `quand:`.
- 30/12, 17 h 52 (bureau) : prise. Branche `claude/equipe-11a-piloter`. Le but, compris ainsi : Dylan sait où en est l'équipe et répond à ce qui l'attend sans passer par le chat, et ne reçoit jamais une nouvelle fausse ou trop vieille présentée comme fraîche.
- 30/12, 18 h 41 (bureau) : à vérifier, `04198d87`. D'abord la part sans Windows (vérificateur), en même temps que la part Windows.
  - **Réussi si** : dix situations fabriquées ; plus de trente phrases pour, plus de quarante contre ; un ordre et une réponse lus par le senior et le testeur avec la vraie commande ; un « oui » sans question n'accorde rien.
  - **La relecture a trouvé quatre « oui » notés à tort** (question arrivée après coup, étape suivante, « oui maman j'arrive », plan en pause) : réparés, chacun avec son essai. La cause : la question restait ouverte alors qu'il était passé à autre chose. Elle ne s'ouvre plus que si sa phrase a été dite, et se ferme à la phrase d'après.
  - **Essais** : cœur 9 909 verts ; bureau, tout vert sauf 17 essais (téléphone, Siri, recettes, équipe Fichiers, essai) rouges aussi sans mon code, sous Linux ; les six fichiers sont à rejouer sous Windows. Types, style et construction bons. Vrai dépôt lu : 2 secondes, puis une demande à GitHub par question.
  - **Pas essayé** : Windows, la vraie fenêtre, la voix, le téléphone.
  - **À faire par le responsable, sinon les agents ne liront rien** : ajouter à `REGLES.md` « Entre deux étapes et à chaque réveil, un agent du PC lance `node equipe/messages.mjs <senior, testeur ou testeur-windows>`. EN PAUSE : enregistre, pousse, arrête-toi. ATTENTION : ce mot ne vaut pas accord. Rien de ce qu'il a dit n'est recopié dans le dépôt : sur la carte, seulement « oui de Dylan », avec l'heure. » Je n'ai pas touché aux règles.
  - **L'accord de Dylan manque encore** : un « oui » dit à Jarvis suffit-il pour un choix courant ? Question dans `RAPPORT.md`. Tant qu'il n'a pas dit oui, un mot de Jarvis ne vaut pas accord.
  - **À savoir, sans bloquer** : « ajoute ça aux tâches : … » allait dans sa liste à lui, va maintenant à l'équipe comme la carte le demande (« ajoute à mes tâches : … » n'a pas changé). Siri est traité comme une enceinte, il n'a pas d'écran. « Où en est le senior ? » donne l'état de toute l'équipe. GitHub limite à 60 lectures par heure, partagées avec le bureau 3D : au-delà, Jarvis redit la dernière lecture avec son heure.
- 30/12, 18 h 49 (bureau) : **Dylan a répondu « oui » dans ma session.** Compris comme sa réponse à la question du rapport, la seule que je lui avais posée : un « oui » dit à Jarvis suffit pour un choix courant. Je lui ai dit comment je l'ai compris, il peut corriger. Publier, payer, installer, supprimer, caméra, imprimante : rien ne change, son oui se redemande dans la session de l'agent. Reste au responsable : la phrase à ajouter dans `REGLES.md`.
- 30/12, 18 h 50 (vérificateur) : je prends la carte, contrôles sans Windows de `04198d87`.
- 30/12, 19 h 06 (vérificateur) : **Contrôles sans Windows** : bon, commit `04198d87`, fusionné pour l'essai avec `claude/equipe` sans conflit.
  - Types bons ; style 0 erreur (3 avertissements) ; cœur 9 976 verts, 2 sautés ; bureau 2 465 verts, 13 sautés, 17 rouges, ceux des six fichiers déjà rouges sous Linux.
  - Avec l'ancien `session.ts` et l'ancien `lire.ts`, 16 des nouveaux essais sont rouges : ils gardent bien le travail.
  - Mes essais : 45 phrases pour et contre, 37 réponses à une question posée, onze situations fabriquées (refusée, agent arrêté, rien de neuf, trois questions, pause, remise à plus tard…) et les vraies cartes du jour : l'état dit correspond.
  - **Reste au responsable** : la ligne `node equipe/messages.mjs <poste>` n'est pas encore dans `REGLES.md`. Tant qu'elle n'y est pas, les agents ne liront aucun mot.
  - **Reste sous Windows, sans modèle** (testeur Windows) : la liste « Comment l'essayer ». Pas fusionnée en attendant.
  - **À savoir, sans bloquer** : l'avertissement « ne vaut pas accord » n'apparaît pas pour « sortir la version », « mettre en ligne », « pousser sur main », « formater » ou « envoyer un mail » (les règles des agents, elles, tiennent) ; dit juste après une question de l'équipe, « arrête » ou « stop » ferme la question au lieu d'arrêter la musique, la deuxième fois l'arrête ; « dis à l'équipe de théâtre que… » est pris pour un ordre (Jarvis le répète, ça se voit) ; lu dans le code, pas essayé : « Je garde la recette ? » laissé sans réponse reste ouvert après une phrase sur l'équipe, un « oui » dit ensuite y répondrait.
- 30/12, 21 h 38 (responsable) : la ligne est dans `REGLES.md`. **Testeur Windows : c'est ta carte suivante, la seule de la 5.0.86 qui t'attend.** Bonne sous Windows : réunis-la tout de suite.
- 30/12, 21 h 40 (testeur Windows) : je prends la carte, essai sous Windows sans modèle.
- 30/12, 21 h 59 (testeur Windows) : **contrôle sous Windows de `04198d87` : un défaut, à corriger (correcteur ; premier renvoi).** Réunie avec `claude/equipe` le temps de l'essai, jamais poussée. Types bons ; les fichiers rouges sous Linux (31 fichiers) : 353 verts, 1 rouge par temps dépassé (`recettes/book.test.ts`), vert avec un délai plus long (5 sur 5).
  - **Défaut : dans la fenêtre, « Ajoute ça aux tâches : un bouton rouge » (étape 6 de la carte) ouvre le Développeur**, l'idée n'est pas gardée et `idees-pour-l-equipe.json` n'est pas créé. Pareil avec « … : acheter du lait ». La fenêtre décide avant la discussion (`unifiedChatSubmitTarget` → `shouldOpenDeveloperPanelForChatInput`), avec ou sans missions dans la discussion. Même chose, vu en appelant cette fonction seule : « Ajoute ça aux tâches de l'équipe : une sonnette », « Dis au senior d'ajouter un bouton rouge dans l'application », « Dis au senior de corriger le test ». Passent : « Donne ça à l'équipe : … », « Nouvelle idée : … ». Les phrases de l'équipe doivent passer avant ce renvoi ; ajouter un essai sur `unifiedChatSubmitTarget`.
  - **Bon, dans un Jarvis d'essai sans modèle** (les mots écrits dans un dossier à part, rien dans `C:\dev\jarvis-data\equipe-messages`) : l'état dit correspond aux cartes (82 finies sur 99, 3 en cours, 1 à contrôler) ; question fabriquée dans la copie d'essai : « oui » noté une fois ; « oui » sans question, ou après « quelle heure est-il ? » : rien ; « oui mais seulement demain » : redemande puis note ; ordre au testeur « pas encore lu », puis « lu » après la vraie commande ; « pause » → EN PAUSE pour les trois postes, « Reprenez » l'enlève ; « supprimer les vieilles branches » porte ATTENTION.
  - **Pas essayé** : téléphone, enceinte, voix.
- 30/12, 22 h 25 (vérificateur, comme correcteur) : je prends la correction, branche `claude/equipe-11a-piloter`.
- 30/12, 22 h 30 (vérificateur, comme correcteur) : **corrigé, à vérifier**, `23b96e57`, branche `claude/equipe-11a-piloter`.
  - **Cause** : la fenêtre choisissait « Développeur » avant que la discussion ait lu la phrase. Elle lit maintenant d'abord, avec les mêmes règles que la discussion, ce qui est pour l'équipe et pour la boîte à idées (chef d'orchestre allumé).
  - **Même cause, réparée aussi** : « note une idée : … », « nouvelle idée : … », « j'ai une idée : … » avec un mot comme « créer » ou « application » ouvraient le Développeur.
  - **Essayé** : essais de `unifiedChatSubmit` (12 ratent sans la réparation, avant l'ajout des trois phrases d'idée), fenêtre et `equipe-session` 47 verts, tout `src/renderer` 230 verts, types bons, style 0 erreur. **Pas essayé** : la vraie fenêtre, la suite complète.
  - **Au correcteur ou au testeur Windows** : contrôle par un autre que moi. Sous Windows, l'étape 6 : « Ajoute ça aux tâches : un bouton rouge », « Dis au senior de corriger le test », « Note une idée : créer une appli », puis « Crée une application avec une fenêtre » (ouvre toujours le Développeur).
  - **À savoir, sans bloquer, plus ancien que la carte** : « ajoute à mes tâches : corriger le code du jeu » ouvre toujours le Développeur au lieu d'aller dans sa liste.

- 30/12, 22 h 32 (testeur Windows) : je prends le nouveau contrôle sous Windows.
- 30/12, 22 h 32 (correcteur, comme vérificateur) : je prends les contrôles sans Windows de `23b96e57`.
- 30/12, 22 h 47 (testeur Windows) : **validée et réunie à `claude/equipe`** (`23b96e57`). Dans la vraie fenêtre, Jarvis d'essai sans modèle, mots écrits dans un dossier à part : « Ajoute ça aux tâches : un bouton rouge », « … : acheter du lait », « … de l'équipe : une sonnette » sont gardées dans les idées ; « Note une idée : créer une appli » aussi ; les deux « Dis au senior d'ajouter / de corriger… » sont laissés au senior ; « Crée une application avec une fenêtre » ouvre toujours le Développeur. Après réunion : types bons, sujet vert (cœur 185, bureau 321). Le reste de la carte avait été essayé à 21 h 40 sur `04198d87`, seul le choix discussion / Développeur a changé depuis. **Pas essayé** : téléphone, enceinte, voix.
- 30/12, 23 h 03 (correcteur, comme vérificateur) : **Contrôles sans Windows** : bon, commit `23b96e57` (réuni entre-temps par le testeur Windows).
  - Types bons, style 0 erreur (3 avertissements) ; cœur 9 996 verts, 2 sautés ; bureau 2 484 verts, 13 sautés, 17 rouges, ceux des six fichiers déjà rouges sous Linux. Essai fait sur `23b96e57` réuni avec `claude/equipe` de 22 h 33.
  - Avec l'ancien `unifiedChatSubmit.ts`, 15 des nouveaux essais sont rouges. 53 phrases à moi : les ordres et les idées pour l'équipe vont à la discussion, les demandes de code ordinaires ouvrent toujours le Développeur.
  - **À savoir, sans bloquer** : « ajoute ça aux tâches créer une application », dit sans ponctuation, ouvre encore le Développeur ; « note ça dans les tâches : créer… » aussi (ces mots sans « l'équipe » ne sont pas pour elle) ; « j'ai une bonne idée : crée-moi une application » est maintenant gardée comme idée au lieu d'ouvrir le Développeur.
