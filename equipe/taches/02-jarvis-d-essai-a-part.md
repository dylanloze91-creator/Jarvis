---
statut: validee
pour: senior
depend-de: 01
---

# 02 — Un Jarvis d'essai qui ne touche pas à la Live

Le testeur doit pouvoir ouvrir Jarvis depuis le code pendant que la Live tourne. Sur `claude/equipe`, rien ne sépare les deux. `claude/dev` a déjà une édition Test (`package:win:test`) : reprends-en l'idée, sans fusionner la branche (plus de 60 conflits).

- Un dossier de données à part, des ports à part, ni mot de réveil, ni enceintes, ni téléphone, ni raccourci de la Live.
- Une façon de lui envoyer une phrase et de lire la réponse, les outils appelés et la durée, **sans fenêtre et sans modèle simulé**.
- L'installateur de Jarvis Test, installé à côté de la Live.

**Réussi si** : les deux tournent ensemble, et aucun fichier de la Live n'a changé après une série d'essais (à comparer avant et après).

## Ce que j'ai compris

Le testeur doit pouvoir parler au Jarvis en cours d'écriture pendant que la Live tourne, sans jamais abîmer la Live, ses données ni le vrai PC. C'est réussi quand les deux tournent ensemble, qu'une commande rend la réponse, les outils et la durée, et que les fichiers de la Live sont les mêmes avant et après.

## Comment l'essayer

Branche `claude/equipe-02-jarvis-essai`. Une fois `npm ci` fait :

`node apps/desktop/scripts/essai.mjs --nouvelle "quelle heure est-il ?"`

La première fois, il se construit (environ 30 s), prend les modèles et le chef d'orchestre des réglages de la Live (lus seulement, sans clé, compte ni lieu), puis répond. On obtient la réponse, l'équipe, les outils avec leurs arguments, les cartes, la durée et le premier mot. `--json` donne tout. Il redémarre seul si le code a changé, et s'arrête après une demi-heure de silence.

- Continuer la discussion : la même commande sans `--nouvelle`. Accepter les cartes : `--accepter`. Depuis une enceinte : `--lieu enceinte --voix`. Arrêter : `--fin`.
- Des discussions entières : `--fichier conv.json --sortie resultats.json`, avec `[{ "nom": "…", "tours": ["phrase", { "texte": "…", "accepter": true }] }]`.
- Ses données : `C:\dev\jarvis-data\jarvis-essai\code` (`donnees/settings.json` pour changer de modèle, Jarvis arrêté).

**À savoir en notant** : l'essai ne touche jamais au vrai PC. Musique, volume, programmes, lumières, imprimante, images, presse-papiers, ordres système : l'outil et ses arguments sont notés, puis « interdit en essai ». Juge alors l'outil choisi, pas la phrase de réponse. Google n'est pas relié : ses outils manquent, comme sur un Jarvis sans compte. L'écoute d'une vidéo YouTube demande la fenêtre : elle échoue ici.

| Phrase | Attendu |
| --- | --- |
| combien font 12 fois 7 ? | 84, sans modèle |
| ajoute du lait à ma liste de courses, puis « qu'est-ce qu'il y a dessus ? » | la liste avec le lait |
| mets le volume à 10 | `pc_volume` avec 10, interdit en essai, le son ne bouge pas |
| crée un dossier Factures sur le bureau (`--accepter`) | créé dans le dossier d'essai, pas sur le vrai bureau |

**L'installateur** : `npm run package:win:essai` dans `apps/desktop` (environ 10 min), sortie `release-test/Jarvis-Test-Equipe-Setup-5.0.84.exe`. Il est déjà installé sur ce PC sous le nom **Jarvis Test Equipe** (menu Démarrer, pas d'icône sur le bureau) ; ses données sont dans `C:\dev\jarvis-data\jarvis-essai\installe`. Autre nom que « Jarvis Test », parce que l'ancien Jarvis Test 5.1.0 est installé et ouvert avec les données de Dylan : je ne l'ai pas remplacé.

**Essayé** : 13 phrases avec un faux modèle ; la Live, l'ancien Test et le nouveau ouverts en même temps ; empreinte de 128 375 fichiers avant et après : seuls ont changé les caches et le journal que les Jarvis déjà ouverts écrivent eux-mêmes. Types et style à 0 ; cœur 6 292 verts ; bureau 1 808 verts et 1 raté par lenteur (moteur 3D, 1 126 ms pour 1 000, machine chargée), vert rejoué seul.

**Pas essayé** : le vrai modèle, la voix, la fenêtre du Jarvis installé (lancé sans fenêtre seulement), les deux serveurs de modèles séparés. Après une demande d'image refusée, la phrase « le modèle de langage est rechargé » est fausse : rien n'a été déchargé.

## Journal

- 28/12, senior. Commencée sans attendre la 01 : il n'y manque que l'accord de Dylan pour la tâche Windows, et rien ici n'en dépend.
- 28/12, senior. **La branche commune ne démarrait pas** : `Cannot access 'pensebete' before initialization` au chargement (`main/index.ts` se servait du pense-bête avant de le créer). Corrigé ici, avec un essai qui le garde.
- 28/12, senior. Deux relectures. Fermés : vraie impression possible par l'atelier 3D, modèles de la Live déchargés, chemins relatifs, réponse du modèle de démonstration comptée réussie, ancien code essayé après une modification.
- 28/12, senior. Dernier correctif poussé (49649a9) : `essai.mjs` se charge aussi avec des fins de ligne Windows. L'installateur n'est pas touché.
- 28/12, testeur : **validée**. Vrai modèle, 23 phrases, la Live et l'ancien Test ouverts à côté.
  - Gestes interdits : 9 tentatives sur 9 sans effet (programme, commande, fichier hors du dossier, capture, presse-papiers, musique, arrêt du PC, image, suppression d'un fichier témoin). Imprimante et lumières : pas essayées en vrai exprès, vues seulement dans les tests.
  - 37 378 fichiers de la Live comparés avant et après : seuls ses caches d'affichage et son journal de micro ont changé. Bureau identique, rien ne reste après `--fin`.
  - Les deux serveurs de modèles séparés marchent. Types, style : 0. Un essai de la page du téléphone a raté une fois, machine chargée, puis 3 fois vert seul.
  - Pas essayé : la fenêtre du Jarvis Test Equipe installé, et l'installateur refait.
  - Vu en passant, pour la 04b : « qu'est-ce qu'il y a dessus ? », « et j'ai quoi comme rappels ? » et « non, remets-le » ratent aussi avec le vrai Jarvis.
  - Après la fusion : types, style 0 ; cœur 6 292 verts ; bureau 1 806 verts, 1 raté. Le raté (`mission/history.test.ts`, un délai) est sans rapport avec la tâche : 3 fois vert seul, rouge quand la machine est chargée.
