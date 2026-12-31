# L'apprenti (Qwen 4)

Tenu par le testeur manager. Des chiffres et des constats. Traces : `C:\dev\jarvis-data\apprenti\`.

| N° | Mission | Niveau | Essai 1 | Sortie des tests seule | Avec une clé | Résultat |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Fausse alerte « nettement plus lent » du banc | 2 | 5 tests cachés sur 7 | 5 sur 7 | arrêté | **ne compte pas** |
| 2 | `contexte.mjs` : refuser une option mal tapée | 1 | **7 sur 7** | — | — | **réussie sans aide**, reprise dans la version commune |
| 3 | La mission 1 refaite à neuf, demande clarifiée | 2 | **7 sur 7** | — | — | **réussie sans aide**, reprise |
| 4 | Boîte à idées : garder une idée (09d, par la fenêtre) | 2 | **7 sur 7** | — | — | **réussie sans aide**, reprise |
| 5 | Boîte à idées : relire (09d-2, par la fenêtre) | 2 | 6 sur 7 | **7 sur 7** | — | réussie au deuxième essai, sans clé, reprise |
| 6 | Boîte à idées : changer, écarter, reprendre (09d-3, par la fenêtre) | 3 | 7 sur 9 | 8 sur 9 | 9 sur 9 avec une méthode | **pas réussie** : un cas ajouté rate encore, suite après la carte 03o |
| 6 bis | La même, refaite de zéro (09d-3, réflexion allumée, par Strata) | 3 | **11 sur 11** | **11 sur 11** | — | **réussie sans aide**, deux essais sur deux, 13 et 11 min |
| 7 | Holo desk : faces à soutenir (08b-7, par la fenêtre) | 2 | rien d'écrit, puis 8 sur 9 | 8 sur 9, arrêté | — | **pas réussie** ; à refaire de zéro avec la méthode 03o |
| 6 bis | La mission 6 refaite de zéro avec la méthode 03o | 3 | 7 sur 9 | — | — | **ratée**, deux fois plus vite ; Jarvis disait « Réussie » |
| 7 bis | La mission 7 refaite de zéro, avec 03o puis 03r | 2 | rien d'écrit, puis 4 sur 9 | — | — | **ratée** : ses essais voient l'erreur, il la corrige au hasard (03s) |
| 8 | Holo desk : couleurs à la voix (08b-8, par la fenêtre) | 2 | 1 sur 9, perdu sur des essais sans rapport | — | — | **à refaire**, PC au calme (03t) |
| 8 bis | La même, réflexion allumée, par Strata (03v) | 2 | 7 sur 9, puis 6 sur 9 | — | — | ratée de peu, 12 à 16 min |
| 7 ter | Supports, réflexion allumée, par Strata (03v) | 2 | **10 sur 10**, puis 9 sur 10 | — | — | **réussie sans aide** à l'essai 1, 23 min ; une erreur à l'essai 2 |
| 9 | Holo desk : tourner deux fois plus que la main (08a-5, réflexion allumée, par Strata) | 2 | 9 sur 10, puis **10 sur 10** | — | — | **réussie sans aide** à l'essai 2, 31 min |
| 10 | Holo desk : lâcher la pièce (08a-6, par Strata) | 2 | 9 sur 10, puis **10 sur 10** | — | — | **réussie sans aide** à l'essai 2, 22 min |
| 11 | Le carnet d'idées sur le disque (09d-4, par la fenêtre, par Strata) | 3 | **15 sur 15** | — | — | **réussie sans aide**, au premier essai, 32 min |
| 12 | « Sans couvercle » donne une boîte simple (04p, par la fenêtre) | 2 | 13 sur 14, puis 13 sur 14 | — | 20 sur 21, la phrase ratée donnée | réussie **avec aide**, 12 à 14 min |
| 13 | Deux réveils d'un coup (04p, par la fenêtre) | 2 | 15 sur 16, puis 16 sur 16 mais cassait les notes | — | 24 sur 24, deux précisions données | réussie **avec aide**, 18 à 23 min |
| 14 | Écrire un fichier tenu un instant par un autre programme (16, par la fenêtre) | 3 | **12 sur 12** | — | — | **réussie sans aide**, au premier essai, 45 min |
| 15 | Lire les pressions en hectopascals (10c, par la fenêtre, essai 2 sur la machine louée) | 1 | 26 sur 27, puis **27 sur 27** | — | — | **réussie sans aide** à l'essai 2 (sortie du test raté seulement), 12 min |
| 7 bis | Holo desk : faces à soutenir, de zéro (machine louée) | 2 | 10 sur 12, puis **12 sur 12** | — | — | **pas réussie** : un essai à lui contraire à la demande, et le calcul tordu pour le faire passer |
| 8 bis | Holo desk : lire les couleurs, de zéro (machine louée) | 2 | 8 sur 9, puis **9 sur 9** | — | — | **réussie sans aide** à l'essai 2 (sortie du cas raté seulement), 20 min ; « mets du jaune à l'intérieur » reste à apprendre |
| 16 | Holo desk : la zone après « à » ou « sur » (08b-9, par la fenêtre, essai 2 sur la machine louée) | 2 | 8 sur 9, puis **9 sur 9** | — | — | **réussie sans aide** à l'essai 2 (sortie du cas raté seulement), 13 min ; deux passages gâchés par nous, non comptés |
| 17 | « Ajoute un onglet dans Jarvis » propose une mission (03g, par la fenêtre, machine louée) | 2 | 26, puis 27 sur 29 | 28 sur 29 | 29 sur 29 | **pas gardée** : cas cachés réussis avec aide au 4e essai, mais il prend des rappels et des notes pour des missions |

Missions 2, 3 et 4 : réussies du premier coup, sans clé. Depuis, plus aucune du premier coup (29 décembre).

**La mission 1 ne compte pas** : le code a été écrit par `qwen3.6:35b-a3b-coding`, pas par Qwen 4 (carte 03b). Les défauts ci-dessous sont donc ceux de ce modèle-là.

## Ce qu'il fait bien (mission 2, 29 min, 51 réponses sur 51 de Qwen 4)

- Ses essais ont montré un défaut dans son propre code (`--aide` arrêtait le programme au milieu de la fonction) ; il l'a corrigé seul, au premier tour.
- Code simple, messages en français qui citent l'option, essais d'avant laissés intacts.

## Mission 09d-2, par la fenêtre (29/12)

- Premier essai : 6 tests cachés sur 7 (accents oubliés), 24 min. Deuxième essai, avec la seule sortie du test raté : 7 sur 7, 13 min. Aucune clé donnée.
- Il a corrigé seul deux de ses propres tests qui avaient de mauvaises dates.

## Mission 09d-3, par la fenêtre (29/12), premier essai raté

- 7 tests cachés sur 9, 48 min. Il lit l'état d'avant l'écart, mais ne l'enregistre nulle part.
- Aucun essai écrit pour ses deux fonctions, alors que la demande en parlait : il n'a changé que la ligne d'import.
- Dernière correction : huit recherches, rien d'écrit.
- Bien : il n'a pas touché l'essai étranger que le diagnostic lui disait de modifier, ni suivi le conseil contraire à la demande.
- **Deuxième essai**, avec la seule sortie des deux tests ratés : 8 sur 9, 18 min. Il a écrit ses essais avant qu'on le lui dise, et ils prouvent la correction. Reste « écartée deux fois de suite » : son essai reprend l'idée entre les deux. Il teste sa propre idée de la phrase, pas la phrase.
- **Troisième essai**, avec une question (`aidee: oui`) : encore 8 sur 9, 34 min dont 13 perdues par le testeur. Le modèle qui raisonne a renvoyé la question ; le diagnostic, fait par Ornith, s'est trompé de cause et Qwen 4 l'a suivi sans vérifier. Il n'a pas écrit d'essai, et n'a rien changé quand Jarvis l'a renvoyé corriger.
- **Quatrième essai**, avec une méthode (lister les appels de la phrase, en faire un essai, suivre les valeurs ; toujours sans la solution) : **9 sur 9**, 20 min. La vraie cause est trouvée dès le plan, et son essai prouve la correction. La méthode a changé le diagnostic, pas seulement le code.
- **Mais** : en relisant, le testeur a trouvé un cas que ses tests cachés oubliaient. Changer le projet d'une idée écartée fait perdre son ancien état. Rien n'entre dans la version commune avant sa correction. Mission lancée, avec la seule sortie du test ajouté.
- **Correction de ce cas**, avec la seule sortie du test : le cas est réparé (30 min, avec une correction demandée par Jarvis) et son essai le prouve. **Mais elle casse un cas qui marchait** : écartée, remise gardée, écartée encore. Pas appliquée, pas fusionnée. Le diagnostic d'Ornith était faux ; Qwen 4 ne l'a pas suivi. Son relecteur a rendu une réponse illisible, et Jarvis l'a dit : « revue non faite, à vérifier toi-même ».
- **Leçon** : il répare le cas montré sans se demander quels autres cas passent par les mêmes lignes.

## Mission 08b-7, par la fenêtre (29/12)

- **Premier essai** : raté, 13 min. Le plan est bon, puis Qwen 4 travaille 3 min 38 et n'écrit aucun fichier. Jarvis n'en garde pas la raison (carte 03p). Relancée sans rien changer à la demande.
- **Relancée telle quelle** : 8 sur 9, 39 min. L'angle est d'abord compté à l'envers. Le diagnostic d'Ornith est faux ; Qwen 4 ne le suit pas et trouve seul la vraie cause. Reste « pile 45° », où l'arrondi fait basculer.
- **Troisième essai**, avec les sorties seules : quatre de ses essais ont leurs triangles dessinés à l'envers. Il retourne le calcul, qui était juste, pour les faire passer. La revue le bloque, il le remet. Arrêté à 40 min, toujours 8 sur 9.
- **Leçon** : quand son essai et son code se contredisent, il ne se demande pas lequel des deux suit la demande.

## Mission 04q, par la fenêtre (30/12)

- **Demande** : « mon frère passe à 15 heures, rappelle-moi de sortir les clés » pose le rappel à 15 heures ; rien pour une chose passée ou deux heures dites.
- **Essai 2**, sorties des tests : 18 sur 19, des lignes inutiles laissées dans le code. **Essai 3** : 19 sur 19, mais 3 rappels à tort sur 20 phrases neuves. Les cas cachés sont passés à 30.
- **Essai 4**, avec une méthode (« liste dix façons de raconter une chose passée ») : 28 sur 30, 25 min, code propre. Il fait bien la liste, mais y met des mots exacts : « il était », « c'était », pas « finissait ». Et « lundi » suffit à croire que c'est à venir, même dans « lundi dernier ». **Ratée.**
- **Leçon** : il couvre les exemples qu'il a écrits, pas la famille. Il n'essaie pas une phrase que sa liste ne contient pas.

## Mission 03c-4, un petit projet inventé, par la fenêtre (30/12)

- **Demande** : une page pour partager les frais d'un week-end, écrite comme quelqu'un qui ne code pas. 15 cas cachés, écrits avant.
- **Première fois** : page blanche, à cause de Jarvis ; son code, rendu lisible, 14 sur 15. Corrigé : 15 sur 15.
- **Refaite de zéro**, Jarvis réparé : 12 sur 15 en six minutes et demie, puis **15 sur 15** en quatre minutes, avec seulement ce que verrait un humain.
- **Leçon** : il dit « la plus courte possible » dans son code sans le vérifier, deux fois sur deux au premier essai. Dès qu'on lui montre un exemple, il trouve une vraie méthode.

## Défauts vus (Qwen 4)

- **Son essai ne prouve pas la correction** : le cas « fausse alerte » qu'il a écrit passe aussi avec l'ancien code (mission 3). Le testeur a ajouté un cas qui l'attrape.
- Même défaut sur la 09d-2, deux fois : son essai « accents » n'en contenait aucun, puis en avait des deux côtés ; ses 17 essais passent aussi avec l'ancien code. Carte 03k pour le senior.

## Défauts vus (mission 1, code de `qwen3.6`)

- **Change un essai existant pour qu'il passe**, au lieu de se demander pourquoi il rate (mission 1, essai 1).
- **Ses propres essais ne vérifient pas le cas demandé** : « avant » et « après » y sont identiques (mission 1, essais 1 et 2).
- Avec la sortie des tests seule, il a retouché une ligne sans rapport avec les deux tests ratés (mission 1, essai 2).

## À la charge du formateur

- Je n'avais pas regardé quel modèle écrivait le code. À vérifier dans `reponses.jsonl` à chaque mission.
- Mission 1 : ma demande disait « l'écart dépasse le seuil », ce qui peut se lire de deux façons. Une partie de l'échec vient de là.
- Le poste a arrêté l'essai 2 à tort (carte 03a).

## Clés données

- Mission 1, essai 3 (une question ; essai arrêté avant la fin) : « Tu as changé un essai qui existait avant toi pour qu'il passe. Que comparait exactement à SEUILS.plusLent la ligne que tu as remplacée, et ton calcul lui compare-t-il la même sorte de nombre ? »
