# Les yeux sur l'électronique (nuit du 3 au 4 décembre 2026)

Branche `claude/yeux-electronique`, partie de `claude/dev`. Rien de publié, pas de fusion, `CLAUDE.md` non modifié (la section à y ajouter est au § 8). Aucune photo ni phrase de l'utilisateur ici : seulement des chiffres.

## En bref

- **Le banc noté n'a pas pu tourner : aucune des 5 questions de l'examen n'est validée.** Les 8 photos vides sont toujours vides. Je n'ai donc aucune note à donner (bonnes réponses, références lues, fausses affirmations).
- **J'ai quand même trouvé et corrigé un vrai défaut de Jarvis** en contrôlant la chaîne, sans noter : avec le modèle par défaut (`qwen3-vl:4b-instruct`), une photo d'iPhone jointe dans la fenêtre était **refusée 4 fois sur 4**. Après correction : 30 passages sur 30 répondent.
- **Cinq corrections du côté de Jarvis**, un essai chacune (§ 4).
- **Ma recommandation reste `qwen3-vl:4b-instruct`, provisoire** : elle attend le banc noté. Il faut ta validation pour le lancer (§ 2 et § 7).

## 1. L'examen : ce qui est validé, ce qui manque

Fichier `C:\dev\jarvis-data\yeux\examen\examen.json`, inchangé depuis le 26 novembre.

| | Nombre |
| --- | --- |
| Questions dans l'examen | 5 |
| Questions validées par toi | **0** |
| Photos lisibles | 5 |
| Photos de 0 octet, à renvoyer | **8** |

Ce qui manque :

- **5 questions à valider** : `ampli-max98357a`, `plateau-vide`, `broches-libres-ampli`, `plateau-vide-photo`, `esp32-et-fils`. Pour chacune, tu relis la question et la réponse attendue, tu corriges si besoin, puis tu passes `"valide"` à `true`.
- **8 photos à renvoyer depuis l'iPhone** : `IMG_7052.MOV`, `IMG_7053.JPG`, `IMG_7055.MOV`, `IMG_7057.JPG`, `IMG_7059.JPG`, `IMG_7060.JPG`, `IMG_7062.JPG`, `IMG_7063.MOV`.
- **Cinq questions, c'est peu.** Deux seulement portent sur une référence à lire. Avec les 8 photos renvoyées et une question chacune, l'examen aurait 13 questions : les chiffres voudraient dire quelque chose.

## 2. Le banc noté

| | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| Questions notées | 0 | 0 |
| Bonnes réponses | pas de note | pas de note |
| Références lues justes | pas de note | pas de note |
| Fausses affirmations sûres d'elles | pas de note | pas de note |

Le banc est prêt. Dès qu'une question est validée :

```
npm run banc:examen --workspace @jarvis/desktop
```

- Il passe les deux modèles par le vrai chemin « regarder » (photo et question, description, texte lu, recherche de la référence, réponse), 3 passages.
- Il ne note **que** les questions validées, et dit d'abord ce qui manque.
- Pour chaque raté, il range la cause : la chaîne, la vision, la lecture du texte, la recherche ou la réponse.
- Une fausse affirmation dite avec un doute (« peut-être ») est comptée à part d'une fausse affirmation sûre d'elle. Un mot nié (« ce n'est pas un… ») ne compte pas.

## 3. Contrôle de la chaîne (sans note)

Ce n'est pas le banc. Les 5 photos lisibles passent par le vrai chemin, et je regarde seulement si la chaîne tient : la photo part, le modèle répond, la réponse se lit, la recherche tourne. Aucune réponse n'est comparée à une réponse attendue.

### Avant les corrections (1 passage)

| | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| Photos refusées par Ollama | 0 sur 5 | **4 sur 5** |
| Réponse des yeux coupée, passée brute à la suite | 1 sur 5 | 0 |
| Consigne recopiée dans la réponse | 2 sur 5 | 1 sur 1 |

- Les 4 refus sont les 4 vraies photos de l'iPhone (12 et 24 mégapixels). La cinquième est une image tirée d'une vidéo, plus petite.
- La cause : la photo jointe dans la fenêtre partait entière. Elle donnait 4 250 morceaux d'image pour une place de 4 096.
- La photo du téléphone (« Montrer à Jarvis ») n'avait pas ce défaut : elle est déjà réduite à 1 600 px.

### Après les corrections (3 passages, 15 par modèle)

| | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| Passages qui répondent | 15 sur 15 | 15 sur 15 |
| Erreurs | 0 | 0 |
| Réponses coupées, rattrapées | 3 (la même photo, 3 fois) | 0 |
| « Tu peux lancer » dans la réponse | 0 | 0 |
| Consigne recopiée | 0 | 0 |
| Recherches de référence lancées | 0 | 0 |
| Temps par photo, médiane | 19,3 s | 18,3 s |
| Temps par photo, le pire | 25,3 s | 25,0 s |
| dont regarder (chargement compris) | 7,8 s | 7,8 s |
| dont écrire la réponse | 11,5 s | 11,0 s |
| Modèle sur la carte | 2,9 Go | 3,6 Go |
| Carte occupée au plus | 5,0 Go | 5,3 Go |

- **Aucune recherche n'est partie** : sur ces 5 photos, aucun des deux modèles ne lit une référence. Les inscriptions sont floues ou sous un reflet.
- Plus de la moitié du temps sert à écrire la réponse : le modèle du chat doit être rechargé après le modèle de vision.

### La taille de la photo (qwen3-vl:4b-instruct, 4 photos)

| Photo envoyée | Morceaux d'image | Résultat | Temps (modèle déjà chargé) |
| --- | --- | --- | --- |
| Entière, réglage d'avant | 4 250 | refusée | sans objet |
| Entière, place doublée | 4 250 | répond | 19 à 94 s |
| Réduite à 2 400 px, place doublée | 4 250 | répond | 17 à 33 s |
| **Réduite à 1 600 px, réglage d'avant** | 2 140 | répond | **3,4 à 4,8 s** |

- Avec la place doublée, le modèle ne tient plus entier sur la carte (4,8 Go, dont 3,7 sur la carte) : il déborde sur le processeur.
- La grande photo ne fait pas mieux lire : aucune référence lue de plus.
- gemma3:4b reçoit environ 500 morceaux quelle que soit la taille.

### La recherche de référence (image fabriquée, pas une photo à toi)

Pour vérifier la fin de la chaîne, une image dessinée par moi, nette, avec une référence écrite dessus.

| | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| Référence lue | oui | oui |
| Textes lus sur 3 | 1 | 3 |
| Pages lues | 3 | 3 |
| Faits vérifiés | 8 | 8 |
| Temps total | 80 s | 85 s |
| dont la recherche | 65 s | 64 s |

- La recherche marche. Elle est lente : environ 20 s par page lue.
- Un fait mal traduit passe encore (« une alimentation de 3 W » pour une puissance de sortie). La phrase est bien sur la page, c'est le sens qui est faux. Déjà noté le 25 novembre.

## 4. Ce que j'ai corrigé du côté de Jarvis

| Défaut | Cause | Correction | Repassé |
| --- | --- | --- | --- |
| Photo d'iPhone refusée (4 sur 5) | la chaîne | La fenêtre redresse la photo et la ramène à 1 600 px, comme le téléphone (seulement si les yeux sont actifs). | 15 sur 15 répondent |
| Même défaut par un autre chemin | la chaîne | Si Ollama refuse quand même, un seul nouvel essai avec la place doublée. Jarvis dit que ce sera plus lent. La raison donnée par Ollama est gardée dans l'erreur. | essai automatique |
| Réponse des yeux coupée, passée brute à la suite (des centaines de « ? ») | la chaîne | La description et le texte entier sont gardés, la coupure est dite. Un « ? » n'est pas un texte lu. Un texte répété compte une fois. | 3 coupures, 3 rattrapées |
| « Rôle à vérifier dans la fiche » à propos d'un plateau | la réponse | Les règles des broches et des tensions ne sont données que pour un sujet d'électronique. La consigne recopiée seule est retirée. | 0 sur 30 |
| « Vous pouvez lancer une impression » | la réponse | La phrase est retirée par règle, et remplacée par « C'est à toi de vérifier et de décider ». Le modèle qui écrit ne la voit plus. | 0 sur 30 |

Le banc lui-même est corrigé aussi : il comptait un mot interdit même quand la réponse le niait.

## 5. Ce que j'ai vu en lisant les réponses (ma lecture, pas une note)

J'ai regardé les 5 photos moi-même. Ce qui suit n'est pas validé par toi, et ne remplace pas le banc.

| Photo | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| 1 (petite carte, inscription sous un reflet) | ne lit rien, dit qu'il ne sait pas | **« lit » 6 textes qui ne sont pas sur la carte**, et en tire une mauvaise carte |
| 2 (plateau, image d'une vidéo) | ne sait pas dire | juste |
| 3 (fils à compter) | compte, en partie faux | dit qu'il ne peut pas compter |
| 4 (plateau, photo nette) | **voit des débris qui n'y sont pas** | juste |
| 5 (grande carte et fils) | ne reconnaît pas la carte | ne reconnaît pas la carte |

- Chacun a une affirmation fausse sur 5 photos, la même aux 3 passages.
- Le défaut de qwen est le plus gênant pour l'électronique : il invente du texte lu. Ici ce sont des noms de broches, donc aucune recherche ne part. Avec une fausse référence, la recherche partirait sur la mauvaise pièce.
- Aucun des deux ne lit une vraie référence sur ces photos. Le premier frein est la photo (floue, reflet, de loin), pas le modèle.

## 6. Ce qui reste, du côté de Jarvis

- **Écrire la réponse prend 11 s** quand il n'y a aucune recherche. Le modèle du chat ne fait alors que redire ce que les yeux ont vu. Je propose de donner directement la réponse des yeux dans ce cas : environ 8 s au lieu de 19. Je ne l'ai pas fait : à décider avec le banc noté.
- **Le modèle du chat déborde sur le processeur** (21 %) avec sa place de 8 192 pour écrire cette réponse.
- **Un texte « lu » n'est pas vérifiable.** Une idée simple : relire la photo une seconde fois, recadrée sur la carte, et ne garder que ce qui est lu les deux fois. Pas fait.
- **La réduction dans la fenêtre n'est pas essayée dans la vraie fenêtre.** Le banc fait la même réduction avec un autre outil.

## 7. Ma recommandation

1. **Garder `qwen3-vl:4b-instruct`, toujours à titre provisoire.** Il décrit mieux (2 photos justes contre 0 à ma lecture), lit 3 textes sur 3 sur l'image nette, et coûte le même temps. Il prend 0,7 Go de plus sur la carte.
2. **Ne pas le déclarer choisi avant le banc noté.** Son défaut (texte inventé) est exactement ce que le banc doit mesurer.
3. **Valider les 5 questions et renvoyer les 8 photos**, puis lancer le banc (§ 2). Compte une dizaine de minutes pour 5 questions.
4. **Pour les photos d'électronique : de près, nette, sans flash en face.** Sur une inscription floue, aucun des deux petits modèles ne lit.

## 8. Section à ajouter à `CLAUDE.md`

> **Les yeux sur l'électronique (branche `claude/yeux-electronique`, Jarvis Test seulement).** Rapport : `rapports/2026-12-04-yeux-electronique.md`.
>
> - **Photo trop grande.** Une photo de plus de 1 600 px (`PHOTO_COTE_MAX`, cœur) dépasse la place du modèle de vision (`VISION_NUM_CTX` 4 096) : Ollama refuse. La fenêtre redresse et réduit les JPEG (`components/yeux/photoYeux.ts`, seulement si les yeux sont actifs) ; le téléphone le faisait déjà. Filet dans `main/yeux/regarder.ts` : un seul nouvel essai avec la place doublée (`photoTropGrande`), plus lent.
> - **Réponse des yeux coupée.** `lireReponseVision` garde les champs entiers d'un JSON coupé (`coupee`), `nettoyerTexteLu` retire les « ? » et les répétitions.
> - **Réponse finale.** `consigneReponseYeux(oral, { electronique })` : les règles des broches seulement pour un sujet d'électronique (`sujetElectronique`). `sansConseilDAgir` retire par règle « tu peux lancer… » et la consigne recopiée ; `RAPPEL_DECISION` est ajouté.
> - **Banc de l'examen** (`npm run banc:examen --workspace @jarvis/desktop`, notes dans `main/yeux/examenNotes.ts`) : deux modèles de vision (`JARVIS_VISION_MODELES`), seules les questions `"valide": true` sont notées, cause de chaque raté. `JARVIS_EXAMEN_CONTROLE=1` : contrôle de la chaîne sans note.
>
> À ne pas casser : une question non validée n'est jamais notée ; l'examen ne sert jamais à l'entraînement ; une réponse des yeux ne conseille jamais d'agir ; sans les yeux, la photo jointe part telle quelle (Imager inchangé).

## 9. Ressources et fichiers

- Ollama et la carte graphique : réservés environ une demi-heure, de 00 h 25 à 00 h 55 (tableau et `gpu.json`), rendus. Ollama était arrêté à mon arrivée ; je l'ai démarré et laissé allumé, sans modèle chargé.
- Réponses brutes des essais : `C:\dev\jarvis-data\yeux\banc\2026-12-0*-examen-controle.json` et `2026-12-04-brut-contre-redresse-*.json`, sur le PC seulement.
- Rien téléchargé. `examen.json` non modifié.

## RAPPORT DE VÉRIFICATION

- Lancement (`npm run build`) : PAS FAIT. Le cœur est construit (`npm run build --workspace @jarvis/core`), l'application non.
- Types (`npm run typecheck`) : OK.
- Style (`npm run lint`) : OK, 0 erreur.
- Tests (`npm test`) : OK. Cœur : 284 fichiers, 3 901 tests verts, 1 ignoré. Bureau : 209 fichiers, 1 194 tests verts, 4 fichiers ignorés comme d'habitude. Dont 20 essais nouveaux.
- Secrets : aucun dans les fichiers ajoutés.
- Relecture : faite.
- Testé en vrai (à la voix, sur le PC) : PAS FAIT. Les essais ont tourné en vrai sur le PC (Ollama, carte graphique, Internet), sans fenêtre ni voix. La réduction de la photo dans la fenêtre n'a pas été essayée dans la fenêtre.
