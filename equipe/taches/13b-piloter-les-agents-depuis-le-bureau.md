---
statut: validee
auteur: bureau
pour: testeur
repare: correcteur
depend-de: 13, 13d, 13f, 13g
---

# 13b — Le bureau devient le poste de pilotage

Demande de Dylan, 29 décembre, midi : se servir de tous ses agents depuis le bureau, sans PowerShell. Après la 13 (le bureau montre l'état réel).

**Ce que Dylan veut au fond** (29 décembre, 17 h 31, après avoir ouvert le bureau sur son PC) : **ne plus jamais voir une fenêtre PowerShell**. Parler à chaque agent comme dans PowerShell, mais dans le bureau 3D. Quelque chose peut tourner derrière, tant qu'il ne le voit pas.

**À livrer en premier : la discussion**

- Cliquer sur un personnage ouvre sa **vraie discussion** : ce qu'il a écrit, ce qu'il fait en ce moment en une ligne simple, un champ pour lui écrire. Il répond là, au fil de l'eau. Le détail technique reste replié.
- **Une demande pour Dylan est un message de cette discussion** : lue en entier, il peut répondre, ou d'abord demander « ça veut dire quoi ? ». « Oui » et « Non » en boutons seulement si la question s'y prête.
- Une autorisation que Claude Code demande s'affiche pareil : l'action exacte, puis accepter ou refuser. Jamais acceptée d'office.
- Une réponse tapée par lui et envoyée d'un clic dans la vraie session de l'agent vaut son « oui écrit dans ta session » (`REGLES.md`). Jamais préremplie ; pas à la voix pour cette liste.
- **Jamais par GitHub** : le dépôt est public, et un accord lu sur une carte n'en est pas un.
- « Envoyé », puis « lu ». Pas arrivé : c'est dit, et son texte est gardé.
- Aucune fenêtre noire ou bleue, même une seconde, au lancement comme ensuite.

**Pistes lues par le responsable** (documentation officielle de Claude Code, 29 décembre ; rien d'essayé, à confirmer) :

- `claude -p` avec `--output-format stream-json` et `--input-format stream-json`, ou l'Agent SDK : la même chose que PowerShell, sans fenêtre, avec la reprise d'une session par son numéro (`--resume`) et les demandes d'autorisation rendues au programme ([headless](https://code.claude.com/docs/en/headless)). N'utilise pas `--bare` : il ignore l'abonnement et `CLAUDE.md`.
- Connecté avec l'abonnement, ça compte dans ses limites habituelles, sans facture en plus ([aide](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)). Vérifie qu'aucune clé API n'est prise à la place : elle, elle serait facturée.
- Les agents du cloud : `claude -p --cloud <session>` dépose un message dans leur conversation. Vérifie comment lire la réponse ; sinon, un lien.
- La connexion passe par Claude Code lui-même : l'appli ne lit ni ne garde aucun jeton. Pour d'autres personnes un jour (13c), relis les conditions : chacun son compte ([règles](https://code.claude.com/docs/en/legal-and-compliance)).
- **Jamais deux programmes sur la même session.** Le passage se fait un agent à la fois : sa fenêtre PowerShell se ferme proprement, travail poussé, puis le bureau reprend. Le testeur en dernier : Qwen 4 travaille avec lui.
- Le bureau fermé, les agents continuent : il faut donc un petit programme derrière, sans fenêtre, que le bureau retrouve en se rouvrant.

**Avec la 13e, livrées ensemble** (Dylan, 17 h 33) : ajouter un agent et lui parler, c'est le même morceau. Un seul passage prend les deux cartes, par exception à « une carte à la fois ».

**Première preuve à donner, avant tout le reste** : sous Windows, une place libre, un modèle, un petit nom ; le nouvel agent s'assoit, Dylan lui écrit et il répond, sans aucune fenêtre. Un agent neuf ne risque rien du travail des autres. Le testeur l'essaie avant qu'on touche au senior.

**L'idée centrale : le personnage reste, la conversation change.** Un personnage, c'est un nom, une tête, un caractère, un poste (sa fiche `equipe/ROLE-…`), ses tâches et ce qu'il a fait. La conversation ou le modèle derrière peut finir, être remplacé ou recommencer à neuf : pour Dylan, c'est toujours le même employé.

- **Cliquer sur un personnage** : ce qu'il fait, sa tâche, ses derniers résultats ; le **lancer**, l'**arrêter**, le **relancer**, lui **parler**.
- **Lui parler, au clavier et à la voix** (oui de Dylan, 29 décembre, 12 h 49) : le clavier d'abord, la voix ensuite. On parle au personnage choisi, et son nom reste affiché : pas d'ordre donné au mauvais. Reprends l'écoute et la voix locales de Jarvis au lieu d'en refaire. Le micro ne s'ouvre que sur un geste de Dylan, se voit quand il est ouvert, et se coupe à la fermeture. Un accord de la liste « jamais sans un oui écrit » ne se donne pas à la voix.
- **Une reprise invisible** : une nouvelle conversation relit la fiche, la carte en cours et un court résumé, puis continue. S'il a perdu quelque chose, le bureau le dit ; il ne fait pas semblant.
- **Jamais deux fois le même** : reprends le lanceur de la carte 01 et son verrou, n'en écris pas un second.
- **Arrêter** demande une confirmation si un travail n'est pas poussé, et laisse le temps de le pousser.
- **Sur le PC et dans le cloud** : dis pour chacun ce qui est vraiment possible depuis l'appli. Un agent du cloud qui ne se pilote pas d'ici s'ouvre par un lien.
- **Jarvis passe par Jarvis** : le bureau ne parle jamais directement au modèle local (principe du 29 décembre). Une seule façon de donner un ordre à l'équipe, partagée avec la 11a.
- **La liste « jamais sans un oui écrit »** de `REGLES.md` ne bouge pas. Une demande d'accord s'affiche en entier avant le bouton, et le bureau n'accepte jamais à sa place.
- Le bureau fermé, les agents lancés continuent.

**À vérifier avant de coder**, sources officielles à l'appui sur la carte : comment lancer, reprendre et suivre une conversation Claude Code depuis un autre programme avec l'abonnement de Dylan, et ce que les conditions permettent.

**Réussi si** : Dylan lance, questionne et arrête le senior depuis le bureau, sans PowerShell ; la conversation du senior est remplacée par une neuve, et il reprend la même tâche sans que Dylan ait rien à réexpliquer.

## Journal
- 29/12, 17 h 25 (responsable) : un poste de plus dans l'équipe, le correcteur (`ROLE-CORRECTEUR.md`) : il lui faudra un personnage.
- 29/12, 17 h 35 (responsable) : la discussion passe en premier, à la place d'un simple champ de réponse (Dylan).
- 30/12, 3 h 52 (bureau) : prises ensemble, 13b et 13e. Je commence par la discussion et l'embauche.
- 30/12, 4 h 54 (bureau, cloud) : **à vérifier**, avec la 13e. Branche `claude/equipe-13-bureau`, `9689990`. **La voix n'est pas faite**, ni parler à Jarvis (plus bas, pourquoi). Images dans `docs/specs/bureau/` : `discussion.png`, `fiche-a-accepter.png` et `embaucher.png` (une vraie conversation avec le vrai Claude Code, ici, sous Linux) ; `accord.png` et `retirer.png` (exemples, faux agent).
  - **Ce que Dylan veut au fond** : parler à ses agents sans jamais voir PowerShell. Ce que ça ne couvre pas : ceux du cloud et Jarvis.
  - **La méthode, en simple** : un petit programme sans fenêtre tient les agents ; le bureau lui parle. Le bureau fermé, ils continuent ; rouvert, on les retrouve. Si personne ne travaille et n'a de réveil, il s'arrête aussi. Ce que ça ne sait pas faire : survivre à un redémarrage du PC (l'agent reprend au premier message). L'autre façon, l'outil tout fait d'Anthropic (Agent SDK), marche pareil mais sa licence n'est pas libre : écartée.
  - **Ce qui marche** : écrire à un agent, le voir répondre au fil de l'eau, ce qu'il fait en une ligne ; « Envoyé », « Lu », « Pas arrivé » avec le texte gardé ; l'accord avec l'action exacte ; « ça veut dire quoi ? » pendant une demande n'est ni un oui ni un non ; pause, reprise, conversation neuve qui reçoit les derniers échanges ; un travail pas envoyé se dit avant d'arrêter.
  - **Le senior et le testeur** : un bouton dans leur fiche, « Le faire travailler dans le bureau ». Refusé tant que leur fenêtre tient le verrou de la carte 01, ou qu'une de leurs conversations a bougé depuis dix minutes. **Ne pas s'en servir avant que l'agent neuf soit validé** ; le testeur en dernier.
  - **La notice, relue** : [sans fenêtre](https://code.claude.com/docs/en/headless), [abonnement](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan) (compte dans ses limites habituelles), [conditions](https://code.claude.com/docs/en/legal-and-compliance) (chacun son compte, connexion par Claude Code lui-même : c'est le cas). Une clé payante est retirée ; s'il en reste une, rien n'est envoyé. **Un écart** : la façon dont les demandes d'accord arrivent au bureau (`--permission-prompt-tool stdio`) marche avec la version 2.1.358 mais n'est pas décrite dans la notice ; une mise à jour de Claude Code pourrait la changer.
  - **Essayé sous Linux** : 78 essais automatiques verts, style bon. Dans le logiciel construit : embaucher, parler, dire oui, accepter une demande après avoir fermé et rouvert, retirer, plus rien qui tourne. Avec le vrai Claude Code et un dépôt d'essai : du premier bonjour à la première tâche faite et la fiche envoyée, 38 secondes. Fenêtre, sonnette, temps et réunions marchent toujours. `Bureau.exe` est construit.
  - **Pas essayé** : Windows. Donc : aucune fenêtre noire, le verrou, l'arrêt forcé d'un agent bloqué, la reprise du senior. Pas essayé non plus : un Claude Code déconnecté, et la vraie limite de l'abonnement atteinte.
  - **Testeur, geste par geste** (rien à installer) : 1. `npm run ouvrir`, clic sur « Place libre » : les vrais modèles du compte. 2. Un nom, Haiku, « L'installer » : il s'assoit et dit bonjour. **Guette toute fenêtre noire ou bleue**, même une seconde. 3. Écris-lui, demande sa fiche, **ne dis oui que si tu acceptes qu'elle parte sur GitHub**. 4. Ferme le bureau pendant qu'il travaille, rouvre : il a continué. 5. « Sa fiche », « Le retirer ». Ferme : plus aucun `Bureau.exe`. 6. Le senior, seulement après : lance son bouton pendant que sa fenêtre tourne, il doit refuser. Le journal, sans aucun texte des discussions : `%APPDATA%\Le Bureau\agents\gardien.txt`.
  - **Pas fait, et ce qu'il faut** : **la voix** demande que Jarvis prête son écoute et sa voix à un autre programme ; rien ne le permet aujourd'hui, et je ne touche pas à Jarvis. **Parler à Jarvis d'ici** attend la 11a. **Le cloud** : chaque réveil ouvre une conversation neuve et sa réponse ne revient pas ici ; la fiche le dit.
  - **Au responsable** : une fois le senior dans le bureau, la tâche Windows de 22 h rouvrirait sa fenêtre PowerShell s'il est en pause. À retirer à ce moment-là, avec le oui de Dylan.
- 30/12, 5 h 03 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `9689990b`.
- 30/12, 5 h 44 (vérificateur, onzième passage) : **Contrôles sans Windows** : à corriger, `9689990b` (13b et 13e). Le bureau lui-même n'a rien montré de bloquant ; **c'est Jarvis qui se trompe** dès que la branche est là.
  - **Fait** : `apps/desktop`, essai « Analyser mon architecture » sur le vrai code (`developer/controller.test.ts`), rejoué seul, avec et sans les modules du bureau installés.
  - **Sorti** : rouge sur la branche, vert (7 sur 7) sur `claude/equipe`. Le rapport répond « **Où vit l'agent ?** `apps/bureau/logiciel/electron/agents.mjs` (ligne 160) ».
  - **Attendu** : `packages/core/src/agent/agent.ts`, comme aujourd'hui. Dylan lirait une réponse fausse sur son propre Jarvis, et l'essai resterait rouge dans les missions.
  - **Le reste, bon sous Linux** : diff lu en entier ; 78 essais du bureau ; l'essai dans la fenêtre du logiciel (`discussion.essai.mjs`) : embaucher, dire oui, accepter une demande après fermeture, retirer, plus rien ne tourne ; 13 cas à moi (« oui » tapé ou `"true"` n'est pas un accord, une demande ne se répond qu'une fois et jamais après une pause, fiche jamais écrasée, noms dangereux refusés, travail non envoyé dit avant de retirer, clé payante retirée, aucun outil qui écrit avant le oui). Types et style bons, cœur 8613 verts ; les 17 autres rouges du bureau de Jarvis sont ceux de Linux.
  - **Sans bloquer** (la fenêtre l'empêche, pas le petit programme derrière) : une ancienne fiche remplacée peut encore être acceptée si on la demande directement ; deux embauches du même nom lancées en même temps passent toutes les deux.
  - **À savoir** : les nouveaux agents et le senior tournent en mode « auto » de Claude Code, comme les fenêtres PowerShell aujourd'hui : la carte d'accord n'apparaît que quand Claude Code la demande.
  - **Restera sous Windows** après correction : les six gestes écrits plus haut par le bureau.
- 30/12, 6 h 32 (correcteur) : je prends la carte, avec les deux cartes 13b et 13e (même raté).
- 30/12, 6 h 49 (correcteur) : **réparé** (`8fe8a4fb`, `claude/equipe-13-bureau`), à vérifier.
  - **Cause** : « Analyser mon architecture » prenait la première pièce du bon nom dans tout le dépôt ; le bureau, rangé avant Jarvis, a aussi une « class Agent ». Il ne cherche plus les pièces de Jarvis (agent, outils, réglages, canaux, carte de confirmation) que dans le code de Jarvis : un autre programme ajouté au dépôt ne les prendra pas.
  - **Essayé** (Linux) : les deux essais d'analyse rouges sans la réparation, avec un faux programme aux cinq mêmes noms, les 7 verts avec ; 223 essais de Jarvis Développeur (6 sautés), 78 essais du bureau, types et style.
  - **Pas essayé** : Windows, la suite complète. Sous Windows, restent les six gestes écrits plus haut.
  - **Non touché**, car non demandé : les deux points « sans bloquer » du vérificateur (ancienne fiche, deux embauches du même nom).
- 30/12, 7 h 04 (vérificateur, treizième passage) : je prends la carte, avec la 13e : contrôles sans Windows de `8fe8a4fb`.
- 30/12, 7 h 33 (vérificateur, treizième passage) : **Contrôles sans Windows : bon**, commit `8fe8a4fb` (13b et 13e).
  - **La cause est réparée**, pas seulement l'exemple : le rapport sur le vrai code de cette branche désigne l'agent, les outils, les confirmations, les réglages et les 180 canaux dans `apps/desktop` ou `packages/core`, rien dans le bureau. Cas voisins à moi (autres programmes aux mêmes noms, avec et sans les pièces de Jarvis) : jamais pris. Sans la réparation, les 2 essais d'analyse sont rouges.
  - **Nombres** : types bons, style 0 erreur ; cœur 8613 verts, 2 sautés ; bureau de Jarvis 2230 verts, 12 sautés, 17 rouges (les 17 de Linux) ; bureau 3D 78 sur 78. Le bureau 3D n'a pas changé depuis `9689990b` : ce que j'y avais essayé reste valable.
  - **Pas réunie** : reste la part Windows, les six gestes écrits plus haut (4 h 54), aucune fenêtre noire comprise. La réunion avec `claude/equipe` se fait sans conflit.
- 30/12, 8 h 03 (testeur) : **validée et réunie avec la 13e** (`8fe8a4fb`), les deux parts étant bonnes. Les six gestes sous Windows, avec le vrai Claude Code et la vraie fenêtre, dans un dépôt local inventé : rien n'est parti sur GitHub.
  - **Aucune fenêtre noire ou bleue** : un guet a noté chaque fenêtre nouvelle, 30 minutes en tout. Il voit une fenêtre témoin d'une demi-seconde ; il n'a vu que celles du bureau.
  - **Embaucher** : les quatre modèles du compte en 2,5 s ; l'agente (Haiku) s'assoit et dit bonjour en moins de 20 s. Avant le oui, elle refuse d'écrire un fichier, et rien n'est écrit. Un rôle déjà pris : elle le dit. Le oui : sa fiche est envoyée, seule.
  - **Bureau fermé pendant qu'elle travaille** : elle finit, envoie, puis tout s'arrête seul. Rouvert : la discussion est là, et elle s'en souvient.
  - **Demande d'accord** (mode auto coupé pour l'essai) : l'action exacte s'affiche ; « ça veut dire quoi ? » n'accepte rien ; elle attend encore après une fermeture ; acceptée, le fichier est écrit. Le retrait prévient du fichier pas enregistré, garde tout, et elle peut revenir. Fermé : plus aucun programme.
  - **Le senior**, avec un double sans danger qui porte le vrai verrou : refusé, et encore refusé en forçant. Le vrai n'a pas été touché.
  - **Sans bloquer** : à « ça veut dire quoi ? », Haiku redemande l'accord sans rien expliquer. Un refus de ce genre s'affiche « En panne », ce qui inquiète pour rien. Trois essais du bureau (`gardien.test.mjs`) sont rouges sous Windows : deux effacent leur dossier trop tôt (leurs vérifications passent toutes), le troisième, vert rejoué seul, est une affaire de charge.
  - **Pas essayé** : le programme installé (`Bureau.exe`), un vrai réveil à l'heure dite, la voix.
