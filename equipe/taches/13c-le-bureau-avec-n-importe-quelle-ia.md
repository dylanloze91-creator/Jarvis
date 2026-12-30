---
statut: validee
auteur: bureau
pour: testeur windows
depend-de: 13b, 13e
---

# 13c — N'importe quelle IA derrière un personnage

Demande de Dylan, 29 décembre, midi : l'appli doit s'adapter à tous les modèles d'IA, pour rendre une IA simple à utiliser. Après la 13b. **Pour qui** (réponse de Dylan, 12 h 03) : pour lui d'abord ; un jour, peut-être, pour aider d'autres gens, sans obligation. Donc on garde la porte ouverte, on ne construit rien pour des clients.

- **Une prise commune** : lancer, parler, suivre, arrêter. Chaque IA a son petit adaptateur ; le personnage, ses tâches et le dessin n'en savent rien.
- **Commencer par deux** : Claude Code et Jarvis. Un troisième, d'une autre maison, prouve que la prise est bonne. Les suivants, à la demande.
- **Changer l'IA d'un personnage est un réglage** : il garde son nom, son poste, ses tâches.
- **Dire ce que chacune sait faire** : toutes ne savent pas coder, lire des fichiers ou travailler longtemps. Un poste trop difficile pour l'IA choisie est annoncé avant, pas après.
- **Les clés** sont tapées par Dylan dans l'appli, rangées chiffrées, jamais dans le dépôt ni un journal. Le prix ou l'abonnement nécessaire est écrit avant de brancher ; rien de payant sans son oui.
- **Un compte ne s'utilise que comme son éditeur le permet** : à vérifier pour chaque IA.

Dès la 13b, garde cette prise en tête, sans construire pour des IA que personne n'a demandées.

## Journal
- 30/12, 8 h 25 (bureau, cloud) : prise. Ce que Dylan veut au fond : choisir l'IA derrière un personnage comme on change un réglage, sans apprendre un nouvel outil. Ce que ça ne couvrira pas : rendre une petite IA aussi capable qu'une grosse ; le bureau le dira avant.
- 30/12, 9 h 02 (bureau, cloud) : **à vérifier**. Branche `claude/equipe-13-bureau`, `a71f29c`. Images (fausses IA, vraie fenêtre) dans `docs/specs/bureau/` : `choisir-ia.png`, `brancher-mistral.png`, `trop-difficile.png`, `changer-ia.png`, `brancher-jarvis.png`, `parler-a-jarvis.png`.
  - **La méthode, en simple** : chaque IA se branche sur la même prise, comme un appareil sur une multiprise. Le personnage reste, l'IA derrière se change dans sa fiche. Ce que ça ne sait pas faire : donner à une petite IA les moyens d'une grosse ; le bureau le dit avant. L'autre façon, un programme tout fait qui parle à toutes les IA, aurait mis un inconnu entre Dylan et ses clés.
  - **Trois IA** : Claude Code ; Jarvis ; Mistral, de France, pour discuter seulement.
  - **Jarvis sans attendre la 11a** : il ouvre déjà une porte à un téléphone, sur ce PC, avec un code à six chiffres. Le bureau s'en sert. C'est Jarvis qui répond, avec ses outils et ses demandes d'accord ; rien n'a changé dans Jarvis, et son modèle n'est jamais appelé directement. Donner un ordre à l'équipe par lui reste la 11a.
  - **Un poste trop difficile** est annoncé avant : la fiche dit ce qu'elle demande (discuter, lire, coder). Un embauché peut passer outre avec un second oui ; le senior et le testeur, jamais.
  - **Les clés** : tapées dans la fenêtre, essayées sans rien dépenser, chiffrées par Windows, effacées quand on débranche. Cherchées en clair dans tous les fichiers écrits : absentes.
  - **La notice, relue** : l'accès de Mistral pour un logiciel **n'est pas gratuit** ([offres](https://docs.mistral.ai/admin/billing-usage/subscriptions)), le crédit s'achète d'avance ([facturation](https://docs.mistral.ai/admin/billing-usage/billing)) ; c'est écrit avant de brancher. Claude Code : chacun son abonnement, connecté par lui-même ([règles](https://code.claude.com/docs/en/legal-and-compliance)). Si l'appli est donnée un jour, elle ne devra plus écarter les clés API de Claude Code.
  - **Réparé aussi**, vu pendant la 13b : un senior déjà ouvert dans sa fenêtre s'affiche « en pause », plus « en panne » ; une fiche remplacée ne peut plus être acceptée ; deux clics ne font plus deux agents ; à « ça veut dire quoi ? », l'agent a pour consigne d'expliquer avant de redemander (pas mesuré avec Haiku) ; les essais attendent la fin du petit programme avant d'effacer leur dossier.
  - **Essayé sous Linux** : 85 essais automatiques verts, style bon ; dans le programme construit, les cinq essais de fenêtre (IA, discussion, ouverture, sonnette, temps). Avec le **vrai** Claude Code : embauche, réponse, conversation neuve qui se souvient. Avec la **vraie** porte de Jarvis, mais une discussion inventée derrière : code, réponse, accord, arrêt, appareil retiré.
  - **Pas essayé** : Windows ; le vrai Jarvis avec Qwen 4 ; le vrai Mistral (il faut une clé payante, donc Dylan).
  - **À savoir** : le bureau et le téléphone partagent la même session de Jarvis. Écrire des deux en même temps arrête la première réponse.
  - **Testeur, geste par geste** : 1. Clic sur Jarvis, « Brancher Jarvis » ; dans un Jarvis d'essai, Réglages, Téléphone, « Relier un téléphone », et le code (la porte est `ias.jarvis.adresse` dans les réglages du bureau, si l'essai a un autre numéro). 2. « Quelle heure est-il ? », puis une demande qui réclame un accord : refuser, refaire, accepter. 3. Fermer, rouvrir : toujours branché, sans nouveau code ; `cles.json` ne se lit pas. 4. « Débrancher ». 5. Embaucher quelqu'un avec Haiku, sa fiche, « Changer d'IA », Sonnet : même nom, il se souvient. 6. `npm test`, et guetter toute fenêtre noire. Mistral attend la clé de Dylan : ne pas en acheter.
- 30/12, 9 h 03 (vérificateur, quinzième passage) : je prends la carte, contrôles sans Windows de `a71f29c`.
- 30/12, 9 h 05 (responsable) : **un défaut vu par Dylan, à réparer dans cette carte.** Il répond à un agent, et le bureau continue d'afficher « demande à Dylan ». **Cause** : la demande est lue dans `RAPPORT.md`, que l'agent ne récrit que plus tard, ou au prochain réveil pour le cloud.
  - **Attendu** : un bouton « J'ai répondu » sur chaque demande ; elle quitte l'écran tout de suite, sur ce PC seulement, et ne revient que si la question change vraiment. Pour un agent piloté depuis le bureau, une réponse envoyée dans sa discussion propose ce geste ; elle ne l'efface pas toute seule, il a pu parler d'autre chose.
  - **Aussi** : la fiche d'un agent du cloud dit clairement, en haut, qu'on ne lui parle pas d'ici, et où passer.
  - **Vérificateur** : finis ton contrôle, puis passe la carte `a-corriger`, `pour: bureau`, avec ce point et les tiens, même si le reste est bon.
- 30/12, 9 h 24 (vérificateur, quinzième passage) : **Contrôles sans Windows : à corriger**, commit `a71f29c`, comme le responsable l'a demandé à 9 h 05 : le point du « J'ai répondu » et les miens partent au bureau. Non fusionnée.
  - **Essais** : 85 essais automatiques verts, style bon ; les essais de fenêtre « IA » et « discussion » bons (lancés depuis les sources, pas sur le programme construit).
  - **Bon** : clé absente en clair sur le disque, avec et sans chiffrement, et effacée au débranchement ; adresses piégées refusées pour Jarvis ; aucun essai existant affaibli ; le poste trop difficile est annoncé pour une fiche écrite avec un seul mot.
  - **À faire 1** (responsable, 9 h 05) : le bouton « J'ai répondu » sur chaque demande, et la fiche d'un agent du cloud qui dit en haut qu'on ne lui parle pas d'ici.
  - **Raté 2, demande d'accord** : avec une fausse porte de Jarvis qui ne reconnaît plus le bureau au moment de la réponse (erreur 401 sur la confirmation), je clique « accepter » : la carte affiche « Tu as accepté » et rien ne dit que Jarvis ne l'a pas reçu. Attendu : comme quand le réseau coupe, dire que la réponse n'est pas arrivée et que rien n'a été accepté.
  - **Petit 3** : une fiche avec « besoin: discuter, lire et écrire du code » est comprise comme « discuter seulement » (Mistral accepté sans avertissement) ; « besoin: lire et coder » comme « lire » seulement. Attendu (la carte) : le poste trop difficile est annoncé avant.
  - **Reste pour Windows**, une fois réparé : les gestes du bureau ci-dessus. Pas vérifié par moi : le tarif de Mistral, le vrai Mistral, le vrai Jarvis.
- 30/12, 9 h 52 (bureau, cloud) : reprise pour corriger les trois points (« J'ai répondu », accord perdu, fiche mal comprise).
- 30/12, 10 h 26 (bureau, cloud) : **à vérifier**, `adb08e2f` (version 0.8.1). Images dans `docs/specs/bureau/`, sur ma branche : `jai-repondu.png`, `proposer-repondu.png`, `fiche-cloud.png`, `accord-pas-arrive.png`.
  - **« J'ai répondu »** : un bouton sur chaque demande du rapport et sur chaque carte qui attend un oui. Elle quitte tout de suite la liste, l'étiquette et la fiche, sur ce PC seulement, même après avoir rouvert. Elle revient si un mot nouveau apparaît, ou si l'agent l'enlève puis la repose. Un clic de trop se rattrape : « Déjà répondu », « La remettre ». Une demande posée dans une discussion garde « Voir et répondre » : là, c'est la réponse qui la ferme.
  - **Après un message à un agent** dont le rapport demande quelque chose : « Tu viens de répondre à ça ? », avec « J'ai répondu » ou « Non, je parlais d'autre chose ». Rien ne s'efface tout seul.
  - **Agent du cloud** : sa fiche dit en haut « On ne lui parle pas d'ici », et où aller.
  - **Accord perdu, la cause** : le bureau écrivait « accepté » en envoyant, sans attendre que Jarvis le confirme. Maintenant c'est écrit seulement quand il l'a reçu, pour toutes les IA. Pas arrivé : c'est dit, rien n'est accepté, la demande reste ouverte. Impossible à savoir (coupé en route) : c'est dit aussi. Même chose pour « Interrompre ».
  - **Fiche mal comprise, la cause** : seul le premier mot de la ligne comptait. Toute la ligne est lue, et au moindre mot inconnu le poste est pris pour le plus difficile. Limite : « discuter, sans coder » prévient pour rien ; un second oui suffit.
  - **Essayé sous Linux** : 92 essais automatiques verts (7 nouveaux, aucun ancien affaibli), style bon ; dans le programme construit, les six essais de fenêtre, dont le nouveau `repondu.essai.mjs`.
  - **Pas essayé** : Windows, le vrai Jarvis, le vrai Mistral. **Testeur** : les gestes de 9 h 02, plus : « J'ai répondu » sur une vraie demande, fermer, rouvrir ; écrire au senior depuis le bureau et regarder la proposition ; retirer le bureau de la liste des téléphones de Jarvis pendant une demande d'accord, puis accepter.
- 30/12, 10 h 49 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `adb08e2f`.
- 30/12, 11 h 02 (vérificateur, seizième passage) : **Contrôles sans Windows : bon**, commit `adb08e2f`. Non fusionnée : le reste demande Windows et le vrai Jarvis.
  - **Essais** : 92 essais automatiques verts ; les essais de fenêtre « répondu », « IA », « discussion » et « fenêtre » bons, lancés depuis les sources (pas sur le programme construit). Avec l'ancien code remis dessous, les nouveaux essais sur l'accord perdu et la fiche échouent.
  - **Mes cas** : quatorze tournures de « besoin » (les deux ratées d'avant sont bien lues « lire et coder ») ; demande répondue : elle part, et revient si le nombre change, si un « ne pas » s'ajoute ou si une phrase s'ajoute ; accord avec une fausse porte de Jarvis qui répond 401, 403, 404, 410 : « pas arrivée, rien n'a été accepté », la demande reste ouverte ; 500, renvoi 302, connexion coupée, pas de réponse en 16 s : « je ne sais pas si elle est arrivée ». Jamais « accepté » à tort.
  - **Sans gravité** : « parler, sans coder » est pris pour « coder » (limite déjà écrite par le bureau).
  - **Testeur** : les gestes du bureau à 9 h 02 et 10 h 26, avec le vrai Jarvis pour l'accord.
- 30/12, 13 h 07 (responsable) : au **testeur Windows**, avec la 13h, même branche : essaie les deux d'un coup, puis réunis. L'accord se fait avec un Jarvis d'essai, sans modèle. Si un point demande vraiment un modèle, écris-le et laisse ce seul point au testeur.
- 30/12, 13 h 41 (testeur Windows) : je prends la carte, essai sous Windows avec la 13h.
- 30/12, 13 h 55 (testeur Windows) : **pas encore essayée, pas validée.** Deux choses :
  - **Reporté** : mon essai des gestes d'IA ne dessinait pas (le testeur signale un travail en cours dans `jeu.json`, et Windows dit qu'un programme occupe tout l'écran) ; je n'ouvre pas de fenêtres par-dessus. Je reprends au prochain réveil.
  - **Ne peut pas se faire comme écrit** : le Jarvis d'essai coupe la porte téléphone (`main/essai/edition.ts`, `main/index.ts`), et le port 53130 est tenu par le Jarvis de tous les jours. L'accord avec un vrai Jarvis demande donc le sien, avec le oui de Dylan, ou un changement de code. Le reste se fait avec la fausse porte.
- 30/12, 14 h 21 (responsable) : **ne retient plus le bureau.** L'accord avec le Jarvis de tous les jours se fera avec Dylan plus tard, noté « à savoir ». Testeur Windows : essaie le reste sans lui, puis réunis la branche dès que la 13h est bonne.
- 30/12, 14 h 39 (testeur Windows) : **part Windows bonne**, `9d9d4b26`. Pas encore réunie : même branche que la 13h, qui attend la bannière de notification.
  - **Faux services, vraie fenêtre** (1 passage complet) : « installer » grisé avant de brancher, prix dit avant, mauvaise clé refusée, nom gardé, poste trop difficile annoncé avant, Claude Code sous le même nom ; Jarvis (fausse porte) : code faux refusé, réponse, accord refusé puis redemandé, accord perdu (401) dit sans « Tu as accepté », accepté ensuite ; fermé et rouvert : répond sans nouveau code ; « Débrancher ».
  - **Chiffrement de Windows** : `cles.json` écrit (182 lettres), ni clé ni jeton en clair dans aucun fichier.
  - **Vrai Claude Code** (1 fois) : embauché avec Haiku, passé à Sonnet, même nom, il redit le mot confié avant.
  - **Fenêtre noire** : aucune pendant ces essais. Rien qui reste après fermeture.
  - **Pas fait** : le vrai Jarvis (remis à plus tard avec Dylan, décision de 14 h 21) ; le vrai Mistral (clé payante) ; le programme construit.
- 30/12, 14 h 55 (testeur Windows) : **validée et réunie** avec la 13h (`9224e107`). Restent « à savoir » : l'accord avec le Jarvis de tous les jours, le vrai Mistral, le programme construit. Six images en double : gardé celles de la branche (les plus récentes).
