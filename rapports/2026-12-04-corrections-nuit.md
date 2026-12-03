# Nuit du 3 au 4 décembre 2026 : CLAUDE.md raccourci, l'arrêt d'Ollama à l'examen du savoir

Agent Corrections, branche `claude/dev`. Rien de publié, rien sur `main`, rien fusionné. Aucun examen relancé. Ni Ollama ni la carte graphique n'ont été utilisés.

## En bref

- **`CLAUDE.md` fait maintenant 61 570 caractères** (288 361 avant). Aucune règle n'est perdue : un essai le vérifie.
- **Ollama ne s'est pas arrêté tout seul, et il n'a pas planté.** Il a été fermé proprement le 2 décembre à 21 h 15 min 09 s, huit minutes après le lancement d'un jeu sur le PC. Rien ne vient de Jarvis. Je n'ai donc rien corrigé dans Jarvis.

## 1. CLAUDE.md sous 100 000 caractères

### Ce qui reste dans CLAUDE.md

- En tête : la règle pour les agents (le détail d'un chantier va dans `docs/historique/<domaine>.md`, une ligne seulement dans `CLAUDE.md`), et l'état des versions en 5 lignes.
- Ce qu'est Jarvis, le travail à plusieurs agents, installer et lancer, la carte des dossiers, les fournisseurs, le Tool Manager, Spotify / SiteBlock / mémoire / recherche, l'interface, les mises à jour, « Deux Jarvis », comment ajouter un outil, un fournisseur, un réglage, le catalogue d'outils.
- **Toutes les règles, en entier, regroupées à la fin** :
  - « Ce qu'il ne faut pas casser » (inchangé) ;
  - « Revue 0.4.10 — règles ajoutées », « Contrats 0.4.14 », « Micro 0.4.16 — à ne pas défaire » (inchangés) ;
  - « Voix — à ne pas défaire » (les règles qui étaient dans la section Voix) ;
  - « Laboratoire et entraînement — règles » ;
  - « Règles par chantier » : les 17 blocs « À ne pas casser » des chantiers, chacun sous son titre, avec le fichier où lire le détail.

### Ce qui est déplacé

Le détail de chaque version et de chaque chantier est dans `docs/historique/`, texte d'origine, sans résumé :

| Fichier | Contenu |
| --- | --- |
| `voix.md` | réveil, Whisper, micro, discussion, Piper |
| `developpeur.md` | 0.4.23 à 5.0.1, missions, Développeur facile |
| `laboratoire-entrainement.md` | 5.0.54 à 5.0.61, élève, trieur |
| `enceintes-telephone.md` | téléphone, enceintes, écran, raccordement, robot enceinte |
| `orchestre.md` | chef d'orchestre, caractère, bourse et tri, vitesse, corrections 5.0.80 |
| `images.md` | module images, Jarvis Imager, mode direct |
| `savoir.md` | l'assistant qui sait |
| `yeux.md` | renvois seulement : aucune section des yeux n'était dans `CLAUDE.md` |
| `atelier.md` | atelier 3D |
| `impression.md` | surveillance qui agit, détecteur d'Obico |
| `services.md` | Google, recherche web, robot, Spotify, appendices |
| `application.md` | ancien en-tête des versions, interface, audits, lots A et B, carnet des ratés, Live 5.0.77, nuits de corrections |

J'ai ajouté deux fichiers à la liste demandée (`services.md`, `application.md`) : plusieurs sections n'entraient dans aucun des dix domaines.

Trois lignes périmées de `CLAUDE.md` ont été mises à jour (installateur et dernière publication : 5.0.81 au lieu de 5.0.79). Leur ancien texte est gardé à la fin de `application.md`.

### L'essai

`apps/desktop/scripts/claudeMdInventaire.test.mjs`, 7 contrôles, avec le relevé `claude-md-inventaire.json` fait sur l'ancien `CLAUDE.md` :

- `CLAUDE.md` reste sous 100 000 caractères (et sous 100 000 octets) ;
- l'en-tête dit aux agents où écrire ;
- chaque fichier d'historique cité existe, et les dix domaines demandés sont cités ;
- les **989 noms de fichiers** de l'ancien `CLAUDE.md` se retrouvent dans le nouveau ou dans `docs/historique/` ;
- les 3 mentions de tests figés (`__golden__`) aussi ;
- les **388 lignes de règle** (« ne pas », « jamais », « aucun ») s'y retrouvent, ligne pour ligne ;
- aucun bloc « À ne pas casser » n'est resté seulement dans l'historique.

Limite : l'essai compare des lignes entières. Si quelqu'un reformule une règle, l'essai tombe ; il faut alors retirer à la main la ligne du relevé, sur décision de l'utilisateur. C'est voulu.

## 2. L'arrêt d'Ollama à la 56ᵉ question

### Ce que disent les journaux

Journaux lus : `%LOCALAPPDATA%\Ollama\app-2.log` et `server-2.log` (session du 1ᵉʳ au 2 décembre), le journal de la passe dans `C:\dev\jarvis-data\essais\savoir-1203\`, le journal système de Windows.

| Heure (2 décembre) | Ce qui se passe | Où c'est écrit |
| --- | --- | --- |
| 21 h 07 min 08 s | un jeu démarre sur le PC (son anti-triche s'installe) | journal système de Windows |
| 21 h 14 min 58 s | dernière réponse normale d'Ollama, puis une demande annulée par celui qui l'a envoyée | `server-2.log` |
| 21 h 15 min 09 s | « shutting down desktop server », « shutting down ollama server » | `app-2.log` |
| 22 h 33 min 17 s | le jeu s'arrête | journal système de Windows |
| 22 h 43 min 52 s | Ollama est relancé | `app-1.log` |

- Ces deux lignes « shutting down » sont celles d'une **fermeture demandée** (menu « Quitter » d'Ollama près de l'horloge, ou un programme qui lui demande de se fermer). Un plantage n'écrit pas ces lignes.
- Windows n'a noté **aucune erreur d'application** entre 21 h 05 et 21 h 25. Le PC n'a pas redémarré (allumé depuis le 30 novembre).
- Aucune erreur de mémoire dans le journal du serveur. Le modèle répondait encore normalement dix secondes avant.
- Dans le dépôt, **rien ne ferme Ollama** : j'ai cherché dans tout le code et les scripts. Jarvis ne fait que décharger des modèles (`keep_alive: 0`).

### Ma conclusion

Le plus probable : **Ollama a été quitté à la main pour jouer** (ou fermé avec les autres programmes au lancement du jeu). Je ne peux pas le prouver : le journal ne dit pas qui a demandé la fermeture. À confirmer par l'utilisateur : « as-tu quitté Ollama le 2 décembre vers 21 h 15, en lançant un jeu ? »

La cause n'est pas dans Jarvis. Jarvis a fait ce qui est prévu quand le modèle ne répond plus : « Je n'ai pas pu lire les pages : je préfère ne rien affirmer. »

### Ce que j'ai vu en plus (pas des pannes)

- **Vitesse** : le modèle écrivait à 17 mots-morceaux par seconde à 17 h 56, et à 13 à 19 h 42 et après. La carte graphique était sans doute partagée.
- **Mémoire vive** : le serveur d'Ollama garde en mémoire les débuts des demandes passées, jusqu'à 8 Go (sa limite). Il y était, à 8,1 Go, pendant toute la passe. Sur 64 Go, ce n'est pas un problème, mais c'est à savoir.
- **24 questions cherchées pour rien** : après l'arrêt, la passe a continué. Elle a dépensé des recherches Tavily pour 24 questions que personne ne pouvait lire.

### Ce qu'il faudrait observer la prochaine fois

1. Avant une longue passe : noter l'heure, et demander à l'utilisateur de ne pas quitter Ollama (ou faire la passe quand il ne joue pas).
2. Si Ollama s'arrête encore : regarder tout de suite la fin de `app.log` dans `%LOCALAPPDATA%\Ollama\`.
   - « shutting down ollama server » = fermeture demandée ;
   - rien du tout = plantage : regarder alors la fin de `server.log` et le journal « Application » de Windows à la même minute.
3. Noter ce qui tournait sur le PC à cette minute (jeu, Forge, autre agent).

### Proposé, non fait

- **Le pilote de l'examen** (`pilote-savoir.mjs`, hors dépôt) devrait demander à Ollama s'il répond avant chaque question, et s'arrêter sinon. Cela évite de dépenser des recherches Tavily pour rien. Je ne l'ai pas changé : il est hors du dépôt, dans le dossier d'essais du savoir, et l'agent Savoir travaille cette nuit.
- Dans Jarvis, on pourrait dire « le modèle local ne répond pas » au lieu de « je n'ai pas pu lire les pages » quand Ollama est arrêté. C'est un changement de texte dans le chantier du savoir : à décider avec l'agent Savoir, pas cette nuit.

## 3. Ce que j'ai fait autrement que prévu

- La session où la mission est arrivée était lancée dans la copie de l'agent Yeux, qui y travaille cette nuit. Je n'y ai rien changé. J'ai travaillé dans une copie temporaire à part (branche locale `claude/corrections-nuit-1204`, poussée sur `claude/dev`).
- **La copie `C:\dev\Jarvis-nuit` est donc en retard de quelques commits** sur `origin/claude/dev`. Le prochain agent Corrections doit commencer par `git pull`.
- Avant cette mission, la même session guidait les essais de l'utilisateur (Live 5.0.82, l'assistant qui sait). Ils se sont arrêtés à la première question (« je lance l'installateur de la 5.0.82 ? »), sans réponse. **Aucun essai n'a été fait, rien n'a été installé.** La branche `claude/essais-1203` n'existe pas.

## RAPPORT DE VÉRIFICATION

- Lancement (`npm run build`) : PAS FAIT. Aucun code de l'application n'a changé (des textes, un essai, un relevé).
- Types (`npm run typecheck`) : OK.
- Style (`npm run lint`) : OK, 0 erreur.
- Tests : le nouvel essai passe (7 sur 7). **Suites complètes PAS LANCÉES** : un essai du laboratoire charge un modèle dans le vrai Ollama, et la carte graphique est aux agents Yeux et Savoir cette nuit. À relancer par le prochain agent qui a la carte.
- Secrets : aucun. Aucune donnée de l'utilisateur dans le dépôt (les questions de l'examen sont inventées, et je n'en cite aucune).
- Relecture : faite (plan du nouveau `CLAUDE.md`, blocs de règles, fichiers d'historique).
- Testé en vrai (à la voix, sur le PC) : PAS FAIT. Rien à essayer à la voix dans cette mission.
