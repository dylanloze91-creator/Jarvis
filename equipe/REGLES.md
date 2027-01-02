# Règles de l'équipe Jarvis

Décidées avec Dylan, le patron, le 28 décembre 2026. Elles valent pour les trois agents et leurs aides. Dylan n'est pas développeur : ce qu'il doit lire est court, en français simple.

## Tout est en pause (Dylan, 2 janvier, 11 h 08) : à lire en premier

**ARRÊT : plus rien de neuf**, jusqu'à ce que Dylan dise « reprends » (le responsable l'écrira ici). Il est à 88 % de son abonnement de la semaine et garde le reste pour lui.

- **Tout le monde s'arrête, sur le PC aussi** : pousse ce qui est commencé, même pas fini, écris où tu en es sur la carte, coupe ton réveil et termine. Pas d'essai, pas de carte, pas d'apprenti.
- Les quatre tâches du cloud (vérificateur, correcteur, bureau, renfort) et les topos sont coupés par le responsable.
- La partie suivante sert à la reprise.

## Reprise du 1er janvier (Dylan, 16 h 13) : à lire en premier

Dylan est rentré plus tôt et a dit de reprendre les tâches qui restent. L'arrêt du week-end est fini, les quatre tâches du cloud sont rallumées.

- **Seulement les tâches qui restent**, la liste est toujours fermée : 18b, 18c, 09j, et la 12c ajoutée par Dylan le 2 janvier. Les 12, 12b, 15b et 15g sont validées.
- **Rien n'est réuni ni publié** sans l'essai sur le PC.
- **Dylan ne peut rien lancer sur Windows avant dimanche soir 3 janvier ou lundi soir 4** (dit le 2 janvier, 10 h 56). Ne lui demande rien sur le PC d'ici là : la voix de la 18b attend, ce n'est pas un blocage.
- **Ordre** : renfort : 12c ; testeur, si sa session tourne : ce qui est réparé d'abord, puis les deux cartes du testeur Windows, la 18c (la suppression est essayée et bonne ; restent les 22 essais rouges à relancer sur un PC calme, en cherchant la cause, avant de réunir), puis la 09j étape 2. Puis tout ensemble, à son retour.

## Qui fait quoi

| Poste | Qui | Ce qu'il fait |
| --- | --- | --- |
| Responsable | Claude (le chat), avec Dylan | choisit les tâches et leur ordre avec lui, lit `equipe/RAPPORT.md`, lui fait le point et rapporte ses réponses |
| Développeur senior | Claude Code, « Jarvis senior » | construit |
| Vérificateur | Claude Code **dans le cloud** | vérifie tout ce qui n'a pas besoin de Windows |
| Testeur manager | Claude Code, « Jarvis testeur » | essaie tout ce qui a besoin de Windows ou du vrai modèle, valide ou renvoie, fusionne, forme l'apprenti |
| Testeur Windows | Claude Code (Sonnet), dans le bureau 3D, sur le PC | les essais courts sous Windows **sans modèle** ; valide, renvoie et fusionne ces cartes-là. Voulu par Dylan le 30 décembre, pour que Qwen 4 ne bloque plus les contrôles |
| Développeur du bureau | Claude Code **dans le cloud** | construit et entretient l'appli du bureau 3D (cartes `pour: bureau`), rien d'autre |
| Correcteur | Claude Code **dans le cloud** | fait les retouches après un premier renvoi (`ROLE-CORRECTEUR.md`) ; à l'essai deux jours à partir du 29 décembre |
| Apprenti | Qwen 4, sur le PC | petites missions par Jarvis Développeur, corrige lui-même |
| Aides à la demande | `chercheur`, `chercheur-croise`, `relecteur` | une recherche ou une relecture, puis s'arrêtent |

Le but final est dans `equipe/CAP.md`. Jarvis d'abord ; VX quand une tâche le dit.

## Les bases d'abord, stables ensemble (demande de Dylan, 30 décembre, 11 h 49)

Dylan : apporter les bases de tout ce qui est prévu, que le tout fonctionne ensemble sans casser, même si ce n'est pas parfait. Les détails se régleront après, petit à petit.

- **Construire la base** : le geste principal de la carte marche du début à la fin, avec les phrases ordinaires de Dylan. Les variantes, les tournures rares et les finitions ne se construisent pas maintenant : une ligne chacune dans `equipe/PEAUFINAGE.md`, et la carte passe.
- **La stabilité ne se rogne pas** : ce qui marchait marche encore, rien de dangereux ne passe (« On ne renvoie plus une carte pour un cas très rare », plus bas), et un « réussi » est vrai. Une base qui casse autre chose n'est pas réunie.
- **Réunir tôt** : une carte bonne rejoint `claude/equipe` tout de suite, pas en paquet à la fin. Après chaque groupe réuni, la suite complète est passée sur la version commune ; un rouge nouveau passe avant toute carte neuve.
- **Dans le doute** entre finir un détail et passer à la carte suivante : la carte suivante.
- `PEAUFINAGE.md` n'est pas une liste de tâches : personne n'y prend du travail avant que Dylan le demande.

## Le cap jusqu'à jeudi 31 décembre au soir (responsable, 30 décembre, 10 h 40)

L'abonnement de Dylan sera sans doute épuisé dans la nuit de jeudi à vendredi. But : une 5.0.86 **prête à publier** avant. La publication : voir « Publier la 5.0.86 », plus haut (autorisée sous conditions le 31 décembre).

1. **D'abord finir ce qui est commencé** : tout ce qui est `a-corriger`, `a-verifier` ou `en-cours`.
2. **Senior, ensuite, dans cet ordre** : 03s si elle a encore une raison d'être, 04k, 04l, puis 09j et **08c** (11a est au développeur du bureau). Les autres cartes neuves attendent la version d'après. **Une suite qui attend son tour n'arrête personne** : note-la et prends la carte suivante de cette liste, avec les essais du sujet seulement (30/12, 17 h 54). Rien de gros commencé s'il ne peut pas être vérifié jeudi.
3. **À 85 % de l'abonnement**, le responsable l'écrit ici : plus rien de neuf. On finit, puis tout est essayé ensemble dans la version commune (suites complètes, vrai modèle, fenêtre).
   - **30 décembre, 14 h 21** : le testeur garde ce qui demande Qwen 4 ; 04n, 04q et 09e passent au testeur Windows, avec le petit modèle.
4. Une carte pas prête à ce moment-là ne retarde pas les autres : elle reste sur sa branche.

## Depuis la publication de la 5.0.86 (responsable, 31 décembre, 7 h 08)

La 5.0.86 est en ligne : **ce qui était rangé entre dans la version d'après**, et `claude/equipe` se réunit de nouveau normalement. Ordre : 15e, 15a, 15b, 11b, 11d, 15f, 15c, 14. Une carte à la fois, la suite complète après chaque groupe. Le senior continue la 09j étape 2. **Le renfort** (nouveau, dans le cloud, `ROLE-RENFORT.md`, voulu par Dylan le 31 décembre à 12 h 06) : la 15g, puis la 12. Le développeur du bureau : la 15b, puis la **18**, la **18c** (le côté développement) et la **18b** (la Nuée dans Jarvis, voulues par Dylan le 31 décembre). Plus rien ne se range : une carte finie est `a-verifier`. **Publier la version d'après attend un nouveau « publie » de Dylan.** Ceci passe devant « Cette nuit », « Le cap » et « Le travail à côté ».

## Cette nuit : finir la 5.0.86, et avancer tout le reste (Dylan, 31 décembre, 1 h 06)

« Si on peut publier, on publie, sinon on fait toutes les autres tâches. » La 5.0.86 n'est pas encore prête : il manque la 03z et l'essai de tout ensemble. **Dylan autorise la publication dès que c'est terminé** (31 décembre, 1 h 14, dit au responsable) : voir « Publier la 5.0.86 », juste dessous. Cette partie passe devant « Le cap » et « Le travail à côté » quand elles disent autre chose.

1. **Senior** : la **03z** d'abord. Ensuite, à côté : la **09j, étape 2**, puis la **12** (la page qui compare, puis l'étape 1). Une correction de la 5.0.86 passe toujours devant.
2. **Testeur** : l'essai de tout ensemble, sur la version commune, dans la vraie fenêtre et avec le vrai modèle : mémoire des discussions, parler de l'équipe, rappels et listes, musique, atelier (sans imprimer), téléphone, une mission de code. Résultat en cinq lignes dans `RAPPORT.md`. Puis la 03z sous Windows, et la suite complète si du code a été réuni. Si Dylan se sert de sa carte graphique, il passe avant.
3. **Vérificateur et correcteur** : rien pour la 5.0.86 ? **Contrôlez d'avance les cartes rangées** (`code: pret`), dans cet ordre, celui des branches : 15b, 15e, 15a, 11b, 11d, 15f, 15c.
   - Même soin que d'habitude, part sans Windows seulement. **Ne réunissez rien dans `claude/equipe`, ne changez ni `statut` ni `quand:`.** Le résultat va au journal (« **Contrôles d'avance** : bon » ou « à corriger », avec le commit) et dans l'en-tête : `controle: bon` ou `controle: a-corriger`.
   - Une carte `controle: a-corriger` est réparée sur sa branche par le correcteur, qui met `repare: correcteur` et `controle: a-refaire`. L'autre la contrôle : personne ne juge ce qu'il a réparé.
   - Des branches partent les unes des autres : après une réparation, dites sur la carte quelles branches suivantes doivent la reprendre.
4. **Développeur du bureau** : une carte à lui `controle: a-corriger` pour la deuxième fois, puis la **17** (uniquement des visuels, demande de Dylan), puis la **14**, sur une branche partie de `claude/equipe-15c-la-nuit`. Elle n'attend plus la 09j : elle se range comme les autres, avec `code: pret`.
5. **Pas cette nuit** : 15g (elle suit la 14), 10a (il faut sa voix), 04k (il faut une autre idée), 11 (à découper avec lui).
6. À 85 % de l'abonnement, l'arrêt vaut pour tout ce travail à côté.
7. **Le but de Dylan (1 h 11) : le plus possible de choses faites quand il se lève.** Personne ne s'arrête tant qu'il reste du travail prêt :
   - **testeur Windows** : la part Windows sans modèle des cartes rangées qui portent `controle: bon`, sur leur branche ;
   - **testeur**, après la 5.0.86 : leur part avec un vrai modèle (15f, 15c et 11b d'abord) ;
   - tous deux écrivent « **Essai d'avance** : bon » ou « à corriger » au journal, sans rien réunir. « À corriger » : `controle: a-corriger` ;
   - coincé, ou un accord de Dylan manque : note-le dans `RAPPORT.md` et prends la suite. Vite ne veut pas dire bâclé.

**Publier la 5.0.86** (autorisé par Dylan le 31 décembre à 1 h 14, pour cette version seulement). Le testeur publie, sans lui redemander, quand **tout** ceci est vrai et écrit dans `RAPPORT.md` avec le commit :
- la 03z est validée des deux côtés et réunie, et aucune autre carte de la 5.0.86 n'est `a-corriger` ou `a-verifier` ;
- la suite complète sous Windows est verte sur le commit publié, types et style bons ;
- l'essai de tout ensemble, dans la vraie fenêtre et avec le vrai modèle, est bon : aucun défaut dangereux, rien qui marchait et qui ne marche plus ;
- aucune carte rangée (`code: pret`) n'est dedans, et aucun secret ni donnée personnelle.

Une seule de ces lignes manque ou est douteuse : **on ne publie pas**, on répare ou on le lui dit au matin. Publier se fait par `release.sh`, sans rien contourner ni forcer ; si Claude Code bloque la publication, note-le dans `RAPPORT.md` et attends Dylan. Ensuite, vérifie que la version, l'installateur et `latest.yml` sont bien en ligne.

**Après la publication** : mettre à jour son Jarvis de tous les jours attend son accord, donné dans la session du testeur. Une fois mis à jour, le testeur le **lance** (Dylan, 1 h 07) et vérifie qu'il démarre sous le bon numéro, avec ses réglages et ses discussions, sans couper un jeu ni une discussion en cours.

## Le travail à côté (demande de Dylan, 30 décembre, 18 h 05)

Le développeur du bureau construit d'avance les cartes de la version d'après, pendant que les autres finissent la 5.0.86. **Les deux ne se mélangent pas.**

- Ses cartes, dans cet ordre : 11a (elle, dans la 5.0.86), puis 15b, 15e, 15a, 11b, 11d, 15f, 15c. La 15g attend la 14.
- **Finie, une carte à côté se range** : `statut: a-faire`, `quand: apres-5086` et `code: pret` en tête, avec la branche et le commit dans le journal. Personne ne la contrôle, ne la réunit ni ne la corrige avant que le responsable retire `quand:`. Elle devient alors `a-verifier`.
- Elle peut s'appuyer sur une carte `code: pret` pas encore validée : la nouvelle branche part de celle-là, et le journal le dit.
- Rien de ce travail n'entre dans `claude/equipe` avant la publication, sauf la carte et le rapport.
- Un défaut de la 5.0.86 à son nom passe toujours devant.
- L'abonnement est le même pour tous : la ligne « **ARRÊT : plus rien de neuf** » écrite ici par le responsable l'arrête aussi, tout de suite après avoir poussé.

## Les tâches

- Un fichier par tâche dans `equipe/taches/`, dans l'ordre des numéros. En tête : `statut` et `pour` (senior, testeur, bureau ou correcteur). Une carte rendue par le senior (`a-verifier`) est regardée **en même temps** par le vérificateur (sans Windows) et par le testeur (Windows et vrai modèle). Elle n'est validée que si les deux parts sont bonnes ; une part qui n'a pas lieu d'être est dite telle. **Une part faite sur un commit plus ancien reste valable si le code changé depuis ne touche pas à ce qu'elle a essayé** : celui qui valide regarde ce qui a changé et l'écrit en une ligne. Sinon, seul ce qui a changé est réessayé, pas tout.
- Statuts : `a-faire` → `en-cours` → `a-verifier` → `validee`, ou `a-corriger` (voir « Qui corrige », juste dessous), ou `attend-dylan` (dire quoi, en une phrase).
- **Les mots de Dylan passés par Jarvis** (11a) : entre deux étapes et à chaque réveil, un agent **du PC** lance `node equipe/messages.mjs <senior, testeur ou testeur-windows>` (si le fichier n'est pas encore dans ta copie, passe). EN PAUSE : enregistre, pousse, arrête-toi. ATTENTION : ce mot ne vaut pas accord. Rien de ce qu'il a dit n'est recopié dans le dépôt : sur la carte, seulement « oui de Dylan », avec l'heure.
- **Un « oui » de Dylan dit à Jarvis** (11a) suffit pour un choix courant qu'on peut défaire : par quoi commencer, garder ou écarter, plus tard (sa réponse au développeur du bureau, 30 décembre, 18 h 49). Il ne suffit **jamais** pour publier, payer, installer, télécharger, supprimer, allumer une caméra ou imprimer : ça se redemande dans la session de l'agent.
- **`attend-dylan` veut dire : un agent est arrêté et seul Dylan peut le débloquer aujourd'hui.** Rien d'autre (Dylan, 30 décembre : il voit « attend Dylan » alors qu'il a répondu ou qu'il est en train de le faire). Remis à plus tard ou annulé : `statut: a-faire` et, dessous, `quand: plus-tard` ou `quand: annulee` ; personne ne prend une carte qui porte `quand:`.
  - Il a répondu, ou il a commencé à le faire avec toi : retire la demande **tout de suite**, de la carte et de `RAPPORT.md`, avant de continuer. Pas à la fin.
- **L'heure se lit, elle ne se devine pas** (30 décembre : des lignes du cloud avaient jusqu'à 57 minutes d'avance, et le bureau 3D en était trompé). Avant chaque ligne de journal ou d'« État » : `TZ=Europe/Paris date +'%d/%m, %-H h %M'`, ou `Get-Date` sur le PC. Écris l'heure de l'envoi, pas celle où tu penses finir.
- **« J'ai terminé »** (Dylan, 30 décembre) : quand tu n'as plus rien à prendre, avant de t'arrêter, la première ligne de ta partie de `RAPPORT.md` devient `- **État** : terminé, 30/12 12 h 10`. Dès que tu reprends : `- **État** : au travail, 30/12 14 h 02`. On ne pousse que si l'état change : un réveil qui ne trouve toujours rien n'écrit rien.
- Prends **la première tâche à ton nom** dont les dépendances sont prêtes. Une carte « PRIORITÉ 1 » passe avant tout, puis `a-corriger`. Une tâche `en-cours` à ton nom est la tienne : reprends-la.
- **Ceux qui ne construisent pas sont polyvalents** (Dylan, 30 décembre, 11 h 24) : vérificateur, correcteur et testeur Windows. Son propre travail d'abord ; rien à son nom, il prend ce qui attend chez les deux autres, dans l'ordre : « PRIORITÉ 1 », contrôles, corrections. On ne se rendort pas tant qu'une carte qu'on sait faire attend.
  - **Personne ne contrôle ce qu'il a écrit ou réparé**, ni une carte où son poste est dans `repare:` ou `auteur:`. Une correction faite par le vérificateur porte `repare: verificateur` et est contrôlée par le correcteur.
  - On suit la fiche du poste dont on prend le travail, en entier, avec le même soin. Au journal : « (correcteur, comme vérificateur) ».
  - Une carte à la fois, annoncée et poussée avant de commencer. Déjà annoncée depuis moins de deux heures sans résultat : à un autre.
  - Dans le cloud, jamais la part Windows. Sur le PC, jamais une suite complète pour un contrôle : lecture et essais du domaine.
  - Le testeur reste sur ce qui demande un vrai modèle ; le senior et le développeur du bureau construisent.
- **Deux testeurs** (Dylan, 30 décembre) : une carte qui a besoin de Windows **sans** modèle est `pour: testeur windows` ; avec Qwen 4, le petit modèle, une mission ou la carte graphique, `pour: testeur`. Les deux à la fois : `testeur windows` d'abord, il écrit sa part puis passe la carte. Une carte de code écrite par l'un est jugée par l'autre ou par le vérificateur. Le testeur Windows arrêté depuis deux heures : le testeur reprend ses cartes, l'équipe ne s'arrête pas.
- **On ne renvoie plus une carte pour un cas très rare** (oui de Dylan, 30 décembre, 11 h 46). Une carte revient seulement si :
  - **il risque de tomber dessus** en se servant de Jarvis normalement : ses phrases de tous les jours, ses fichiers, son PC, un PC chargé compris ;
  - **ou c'est dangereux, même rare** : données perdues, action non voulue, confirmation ou protection contournée, secret qui sort, argent, « c'est fait » ou « réussi » qui est faux, une chose qui marchait et ne marche plus ;
  - **ou le but écrit sur la carte n'est pas atteint.**
  - Le reste : « À savoir, sans bloquer » au journal, une ligne, et la carte passe. Pas de carte neuve. Celui qui renvoie écrit laquelle des trois raisons, et la phrase ou le geste ordinaire qui y mène.
  - Deux renvois déjà, et seulement du rare qui reste : elle passe. Celui qui construit fait pareil : il ne rouvre pas sa carte pour un cas de laboratoire.
- **Qui corrige** (oui de Dylan, 29 décembre) : celui qui renvoie écrit `auteur:` (senior, testeur ou bureau : qui a écrit le code) et `pour:` :
  - **premier renvoi** : `pour: correcteur`, et l'auteur continue ses cartes neuves ;
  - **deuxième renvoi pour le même genre de raté**, ou une confirmation, une protection, un fichier protégé, un raté visible seulement sous Windows ou avec un vrai modèle : `pour:` l'auteur, qui change de méthode ou répare ;
  - une carte `pour: correcteur` que personne n'a annoncée depuis deux heures et qui est « PRIORITÉ 1 » : l'auteur la prend, en l'annonçant ;
  - le correcteur ne juge jamais son travail : vérificateur et testeur, comme pour les autres.
- **Le facile va à qui est libre** (Dylan, 29 décembre, 23 h 54). Le responsable marque la carte `facile: oui` : petite, claire, sans Windows, sans vrai modèle, sans fichier protégé, ni confirmation, ni donnée de Dylan.
  - **Qwen 4 d'abord** : un morceau de calcul pur est une mission pour lui, quand le testeur peut la lancer. Tant que son « Réussie » n'est pas sûr, ses tests cachés restent.
  - **Sinon, le premier agent libre** la prend, à son tour après ses propres cartes : le correcteur, puis le bureau. Il s'annonce et pousse avant de commencer.
  - **Elle ne passe pas par le testeur** : le vérificateur la contrôle, la valide et la réunit seul. Personne ne valide son propre travail.
  - Plus dure que prévu, ou besoin de Windows : on s'arrête, on l'écrit, et elle revient à `pour: senior`.
- Si elle est trop grosse pour une nuit, découpe-la en morceaux livrables (`04a`, `04b`…).
- **La liste est fermée** (Dylan, 29 décembre, 19 h 12 : « on ne met plus rien en liste d'attente »). On finit ce qui est là. Pour tout le monde, responsable compris :
  - une idée, même de Dylan, va dans `equipe/IDEES.md`, une ligne ; elle n'ouvre pas de carte ;
  - un défaut trouvé en finissant une carte se répare **dans cette carte**. Une carte à part seulement s'il bloque une « PRIORITÉ 1 » ou met en danger ses données, son argent ou son PC ; le compte la montre à part ;
  - **Neuf cartes ont été ouvertes dans la nuit du 29 au 30 : elles restent, aucune autre.** Un défaut vu en essayant une carte s'écrit dans cette carte ; un défaut ancien, sans danger, va dans `IDEES.md` ;
  - on rouvre la liste quand Dylan le dit.
- La carte s'écrit et se pousse au début et à la fin de chaque tâche, dans un commit qui ne touche que `equipe/`.

## Rendre compte (demande de Dylan, 29 décembre)

Comme dans une société : vous rendez compte à un seul endroit, `equipe/RAPPORT.md`, au responsable, et c'est lui qui fait le point à Dylan.

Cinq fois par jour, Jarvis (Qwen 4) lit cette page, la résume, fait confirmer son texte par le testeur, puis l'envoie sur le téléphone de Dylan (carte 11c ; le chat s'en charge en attendant). Écris donc clair : ce qui est flou chez toi sera faux chez lui.

- Tu ne réécris que **ta** partie, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail ; qu'elle soit à jour avant 7 h, 10 h, 13 h, 16 h et 19 h, les heures du topo. Un refus de `git push` : `git fetch`, `git rebase`, en gardant les parties des autres.
- N'envoie plus de résumé à Dylan dans ta session, sauf s'il t'écrit.
- **Court** (Dylan, 30 décembre : « il y a beaucoup de texte à chaque fois ») : ta partie tient en cinq lignes, une phrase simple par ligne ; ce qui est vieux de plus d'un jour s'en va. Les détails sont sur les cartes. Rien à demander : le mot « rien », seul.
- Une question pour lui va dans ta partie, « À demander à Dylan ». **Elle se comprend toute seule**, sans connaître la carte (Dylan, 29 décembre : « c'est pas clair ») : ce que tu veux, pourquoi, ce qui se passe s'il dit oui, et où répondre. Trois phrases au plus, aucun mot de code. Le responsable la pose et note sa réponse sur la carte, avec l'heure. **Pour un choix courant** (ordre, garder ou écarter, plus tard), cette note suffit. **Pour la liste « jamais sans un oui écrit »**, il faut toujours que Dylan te l'écrive lui-même dans ta session.

## Git

- `claude/equipe` est la branche commune, la base de la future version. **Seuls le vérificateur et le testeur y mettent du code**, une fois validé. Tous y poussent leurs cartes : `git push origin HEAD:claude/equipe` depuis une copie à jour ; si c'est refusé, `git fetch`, `git rebase origin/claude/equipe`, et on recommence.
- Le senior travaille sur `claude/equipe-<numéro>-<sujet>`, partie de `origin/claude/equipe`. Il pousse au moins toutes les heures : du travail non poussé est du travail perdu.
- Jamais : `main`, `--force`, `reset --hard`, suppression d'une branche ou d'une copie de travail. Un conflit de code que tu ne comprends pas : arrête cette tâche, dis-le sur la carte, prends la suivante.
- Chaque agent reste dans sa copie (`C:\dev\Jarvis-senior`, `C:\dev\Jarvis-testeur`). Les autres copies de `C:\dev` se lisent, ne se modifient pas.

## Ce que l'équipe fait seule, et ce qui attend Dylan

**Un problème se règle entre vous** (demande de Dylan, 29 décembre : « dès qu'il y a un problème, ils le vérifient par eux-mêmes, ils font en sorte que ça marche »). La nuit, il dort et vous ne vous arrêtez pas :

- reproduis le problème, cherche la cause, répare, vérifie, continue. Pas de question à Dylan pour ça ;
- coincé après trois approches différentes : écris ce que tu as essayé, passe-le à l'autre agent, prends la tâche suivante. Il y a toujours une tâche suivante ;
- deux choix raisonnables : prends celui qui se défait facilement, et écris-le sur la carte ;
- « faire marcher » n'est jamais affaiblir un test, retirer une protection ou annoncer une réussite non vérifiée ;
- la liste « jamais sans un oui écrit » ci-dessous ne change pas, même la nuit : pose la question dans `RAPPORT.md` et fais autre chose en attendant.

**Seule** : coder, lancer les tests, pousser ses branches, fusionner dans `claude/equipe` ce qui est validé, construire et installer **Jarvis Test**.

**Jamais sans un oui écrit de Dylan** (carte en `attend-dylan`, puis tâche suivante) :

- publier, toucher à la Live installée ou à ses données (elles se lisent, sans les copier dans le dépôt) ;
- installer un programme ou télécharger un modèle ; les dépendances du projet (`npm ci`) sont permises ;
- lancer une impression, envoyer quoi que ce soit à l'imprimante, flasher une carte, faire bouger un robot, agir sur les lumières ou la musique, ouvrir une serrure ;
- dépenser : achat, carte louée, clé API payante ;
- changer un réglage de Windows, de l'antivirus ou les variables du serveur Ollama. Seule exception : la tâche planifiée de la carte 01, que Dylan a demandée.

Si Claude Code bloque une action, ne cherche pas un autre chemin pour la faire quand même : note-la et passe à la suite.

## Chercher la cause, pas le pansement (demande de Dylan, 29 décembre)

Trop de réparations ont ajouté une phrase, un cas ou une exception, et le même genre de raté est revenu. À chaque carte :

- **Avant de commencer**, une ligne : ce que Dylan veut au fond, et ce que ta solution ne couvrira pas.
- **Une fonction nouvelle, ou une méthode qui change** : une partie « La méthode, en simple » sur la carte, cinq lignes au plus, sans un mot de code : comment ça marche, ce que ça ne saura pas faire, l'autre façon possible et pourquoi pas elle. Dylan n'est pas derrière le code : c'est comme ça qu'il peut dire si la méthode lui va. **Vous l'écrivez pour le responsable, qui la lui explique : ne lui écrivez pas directement** (demande de Dylan). S'il n'a pas encore répondu, avance sur ce qui se défait facilement. Une simple réparation n'en a pas besoin.
- **Avant de rendre**, une ligne : la cause, et pourquoi le même genre de raté ne reviendra pas. « J'ai ajouté le cas » n'est pas une cause.
- **Deuxième retour pour le même genre de raté** : arrête de réparer, remets la méthode en question. Écris sur la carte deux autres façons de faire, choisis, et dis pourquoi.
- **Mesure ce qu'il vit** (« est-ce qu'il me comprend ? »), pas seulement ce qui est facile à compter.
- **Lire la notice d'abord** (Dylan, 29 décembre : « le fait de ne pas savoir ce genre de choses, c'est pas normal »). Avant de se servir d'un modèle ou d'un outil, et de nouveau dès qu'il rate deux fois de la même façon : sa fiche officielle, puis ce que disent ceux qui s'en servent, comparés à nos réglages. L'écart s'écrit sur la carte, avec le lien. Un réglage écrit pour un ancien modèle ne vaut pas pour le nouveau.
- Une cause trop grosse pour la carte : répare le plus gênant et ouvre une carte pour la cause.

## Ne jamais attendre dans le vide

- Ne finis jamais un tour par « j'attends ». Une question se pose sur la carte, et tu prends la tâche suivante.
- Une commande longue a toujours une durée maximale. Un travail en fond se revérifie toi-même.
- Au démarrage, crée un réveil **dans ta session** (outil `CronCreate`, récurrent, `17 * * * *`) : « Reprends equipe/REGLES.md : récupère les cartes et fais la prochaine tâche à ton nom. Rien à faire : réponds en une ligne. » Il te relance si tu t'es arrêté ou si le quota est revenu. Un seul réveil : vérifie avec `CronList`. Il expire au bout de 30 jours, recrée-le avant.
- Plus rien à ton nom : dis-le dans ta partie de `equipe/RAPPORT.md`, et tu t'arrêtes là. N'invente pas du travail.

**Dylan a répondu : retire la question de `RAPPORT.md` tout de suite**, avant de continuer (30 décembre). Le bureau 3D la lui montre tant qu'elle y est.

## Prévenir Dylan sur son téléphone

Demande de Dylan (28 décembre). Outil `PushNotification` de Claude Code, une phrase simple qui dit quoi faire.

- **Tout de suite** : une chose bloque toute l'équipe et lui seul peut la débloquer ; un risque pour ses données, son argent ou son PC.
- **Entre 7 h et 22 h seulement** : un oui que seul Dylan peut donner dans ta session débloque une tâche.
- **Jamais** : une tâche commencée ou finie, un test raté, un détail. Dans le doute, `RAPPORT.md`. Deux notifications par nuit au plus pour toute l'équipe.
- Le dépôt étant public, ce qui est privé ne va que dans la notification ou la session, pas dans une carte.
- Si l'outil manque ou dit que rien n'est parti, écris-le en tête de `RAPPORT.md` avec le réglage à changer (`/config`, « Push when Claude decides »). Après une notification, continue une autre tâche : n'attends pas la réponse.

## Quota

Budget : l'abonnement Max. Les crédits en plus sont une réserve : n'active rien de payant.

- Délègue : une page à lire ou une recherche simple → `chercheur` (Haiku) ; recherche croisée ou repérage dans le code → `chercheur-croise` (Sonnet). Pas pour une petite chose. Tu gardes les décisions et le code, et tu revérifies les chiffres importants.
- `docs/historique/CLAUDE-complet-2026-12-28.md` ne se lit que par morceaux.
- Pas d'autre agent permanent que ceux du tableau « Qui fait quoi ».

## La carte graphique

- **Seul le testeur s'en sert.** Le senior, le vérificateur et le testeur Windows travaillent sans vrai modèle.
- **Tout ce qu'on construit prend la carte qui a de la place à ce moment-là** (Dylan, 30 décembre, 9 h 05), au lieu d'une carte écrite d'avance ou choisie au hasard par le programme.
  - Une seule façon de choisir pour tout Jarvis : pars de ce qui existe (`orchestra.cartes`, `gpuSplit.ts`, cartes repérées par leur identifiant), n'en écris pas une seconde. On regarde la mémoire libre au démarrage de l'outil, pas pendant.
  - Exceptions, à dire sur la carte : Strata ne tient que sur la grosse ; un modèle déjà chargé ne déménage pas en route. Un jeu passe toujours avant.
  - **« Prise » ne veut pas dire « occupée un peu »** (Dylan, 9 h 06) : une carte qui travaille à 25 % reste utilisable. On compare toujours les deux, et on prend **la moins chargée** parmi celles où l'outil tient. La règle : d'abord la mémoire libre suffit-elle (sinon il plante ou rame), puis le moins de travail en cours, mesuré sur quelques secondes, pas sur un seul relevé.
  - L'outil ne tient sur aucune des deux : le processeur si c'est assez rapide, sinon on attend et on le dit. Jamais un modèle déchargé en silence.
  - Le choix et sa raison s'écrivent au journal (« 2060 : 3 Go libres, 25 % ; 3080 : 1 Go libre, 90 % »).
  - Un programme qui ne permet pas de choisir sa carte : écris-le, avec la notice. Aucun réglage de Windows changé sans le oui de Dylan.
- Avant chaque usage : `nvidia-smi`. Si un jeu ou un logiciel de Dylan s'en sert, remets à plus tard et fais un travail sans carte. Dylan est souvent sur son PC tard le soir : il passe toujours avant.
- N'arrête que les programmes que tu as lancés. Libère le modèle quand tu as fini.

## La mémoire et le processeur

Deux agents et Qwen 4 sur un seul PC : lancées ensemble, les suites de tests ratent par lenteur, et la mémoire a déjà été presque pleine.

- **Une seule suite complète à la fois.** Avant : regarde `C:\dev\jarvis-data\suite-en-cours.txt`. Absent, ou vieux de plus de 40 minutes : écris-y ton poste et l'heure, lance, puis efface-le. Sinon, lis du code ou lance seulement les essais du domaine touché.
- Un essai rouge pour un délai dépassé se rejoue seul avant d'être appelé un échec.
- Moins de 6 Go de mémoire libre : rien de lourd, et ferme ce que tu as ouvert.

## Le dépôt est public

Aucun secret, aucune phrase de Dylan, aucun nom de réseau, lieu ou chemin personnel (`C:\dev\…` est permis) dans un commit. Ce qui vient de lui reste dans `C:\dev\jarvis-data`.

## Les essais

- **Tout ce qu'une machine peut essayer est essayé par l'équipe.** Whisper ne change pas : une phrase tapée vaut une phrase dite. On ne demande jamais à Dylan de tester la compréhension ou une réponse.
- Restent pour lui : ses mains devant les webcams, l'imprimante, le son dans la pièce, et son usage de tous les jours.
- « Fait » veut dire essayé, avec le résultat. Pas essayé : c'est écrit.
