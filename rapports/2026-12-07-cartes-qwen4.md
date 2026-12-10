# Les deux cartes graphiques et le Qwen4-35B-A3B (7 décembre 2026)

Branche `claude/cartes`. Rien de publié. Aucun réglage de Jarvis changé. Jarvis Live et Jarvis Test n'ont pas été modifiés.

## En bref

- **Le Qwen4-35B-A3B tourne bien sur la RTX 3080 seule** : environ **50 jetons par seconde** (un jeton vaut à peu près les deux tiers d'un mot), avec le bon réglage de llama.cpp. C'est un modèle de 31 Go : le gros reste en mémoire vive, la carte ne garde que ce qui sert le plus.
- **Partager le modèle entre la 3080 et la 2060 ne sert à rien** : c'est plus lent (37 jetons par seconde) et ça occupe la 2060.
- **La 2060 reste donc libre pour les yeux** : le modèle de vision actuel y tient (5 Go) et y tourne à 72 jetons par seconde pendant que le Qwen4 travaille sur la 3080. Les deux ensemble, ça marche.
- **Qualité sur le savoir (pourquoi / comment) : le gain est petit.** Le Qwen4 donne deux fois moins de réponses fausses (3 au lieu de 6 sur 21), mais pas plus de bonnes (10 au lieu de 9), et il est trois fois plus lent par question. Ce n'est pas lui qui débloque l'examen du savoir : une bonne partie des « je n'ai rien trouvé » vient des règles du code, pas du modèle.
- **Qualité sur les photos : le gain est net.** 16 bonnes réponses sur 30 pour le Qwen4, contre 9 sur 30 pour les modèles actuels.
- **Un défaut trouvé en chemin dans Jarvis Test** : avec l'Ollama installé aujourd'hui, « regarder une photo » échoue sur les photos de l'examen (27 erreurs sur 30). Détail au point 4.

## 1. État des lieux

| | RTX 3080 | RTX 2060 |
| --- | --- | --- |
| Mémoire | 10 Go | 6 Go |
| Déjà prise au repos | 1,6 Go (Windows et presque toutes les applis) | 0,1 Go |
| Libre | 8,4 Go | 5,9 Go |
| Nom dans llama.cpp | `CUDA0` | `CUDA1` |

- Pilote NVIDIA 572.16, CUDA 12.8.
- Un écran est branché sur chaque carte (1920 × 1080 chacun). Presque toutes les fenêtres sont dessinées par la 3080.
- Processeur : i7-9700KF, 8 cœurs.
- Mémoire vive : 63,9 Go, dont 41 Go libres avant le banc.
- Disques : `C:` 21 Go libres (trop peu, rien n'y a été mis) ; `F:` 526 Go libres après le téléchargement.
- Ollama 0.40.21. Laissé libre, il met tout sur la 3080.

## 2. Ce qui a été installé (hors du dépôt)

Tout est dans `F:\IA\` (33 Go). Pour tout enlever : supprimer ce dossier.

- `F:\IA\llama.cpp\` : llama.cpp version b13047, l'archive officielle pour Windows avec CUDA 12.4 (empreintes vérifiées). Installé après le « oui » de l'utilisateur. La version de winget a été écartée : elle n'utilise pas CUDA.
- `F:\IA\modeles\Qwen4-35B-A3B-GGUF\` : le modèle en Q4_K_M, dépôt `ggml-org` sur Hugging Face, licence Apache 2.0 vérifiée. Trois morceaux (30,6 Go) et la partie « vision » (0,6 Go). Les quatre empreintes sont bonnes.
- `F:\IA\banc\` : les journaux et les résultats du banc.

## 3. Vitesse

Toutes les mesures sont faites par `llama-server` sur `127.0.0.1`, sans réflexion, avec le script `scripts/cartes/banc-llama.mjs`. « Lire » = le temps pour avaler un long texte avant de répondre. « Écrire » = la vitesse de la réponse.

Le modèle a 40 étages. Chaque étage a une partie commune (petite) et des « experts » (gros). llama.cpp sait laisser les experts en mémoire vive. Il sait aussi garder sur la carte une réserve des experts les plus utilisés (le « cache d'experts ») : c'est ce réglage qui change tout.

### Contexte de 8 000 (8 192 jetons), texte long de 6 000 jetons

| Réglage | Écrire (jetons/s) | Lire 6 000 jetons | 3080 | 2060 | Mémoire vive du serveur | Chargement |
| --- | --- | --- | --- | --- | --- | --- |
| 3080, tous les experts en mémoire vive | 14 | 16 s | 5,2 Go | — | 23 Go | 12 s |
| 3080, experts de 9 étages sur la carte | 22 | 13 s | 9,0 Go | — | 23 Go | 12 s |
| 3080, réglage automatique de llama.cpp | 19 | 25 s | 9,5 Go | — | 20 Go | 14 s |
| **3080, cache d'experts (3,8 Go)** | **53** | **17,5 s** | **8,9 Go** | — | **27 Go** | **12 s** |
| Deux cartes, experts de 18 étages sur les cartes | 13 à 16 | 11 s | 7,5 Go | 5,2 Go | 23 Go | 14 s |
| Deux cartes, réglage automatique | 16 | 18,5 s | 9,4 Go | 4,7 Go | 21 Go | 20 s |
| Deux cartes, cache d'experts (8 Go) | 37 | 19 s | 7,9 Go | 4,8 Go | 31 Go | 13 s |

### Contexte de 32 000 (32 768 jetons), texte long de 28 000 jetons

| Réglage | Écrire (jetons/s) | Lire 28 000 jetons | 3080 | 2060 | Mémoire vive du serveur |
| --- | --- | --- | --- | --- | --- |
| 3080, tous les experts en mémoire vive | 11 à 16 | 72 s | 5,1 Go | — | 23 Go |
| 3080, experts de 8 étages sur la carte | 15 à 19 | 60 s | 8,5 Go | — | 23 Go |
| **3080, cache d'experts (3,2 Go)** | **43 à 48** | **81 s** | **8,2 Go** | — | **27 Go** |
| Deux cartes, cache d'experts (7,4 Go) | 36 à 39 | 89 s | 7,8 Go | 4,9 Go | 31 Go |

Ce qu'il faut retenir :

- Le contexte de 32 000 tient sur la 3080 seule et ne coûte presque rien en vitesse d'écriture. Mais lire 28 000 jetons prend plus d'une minute : à garder pour les longs documents, pas pour la discussion.
- Le chargement prend 12 s quand le fichier est déjà passé une fois par la mémoire de Windows. **Le tout premier chargement après un redémarrage du PC a pris 124 s** (lecture des 31 Go sur le disque).
- Il faut l'option `--load-mode none` : sans elle, tout est deux à trois fois plus lent en lecture.
- Avec le serveur chargé, il reste environ 22 Go de mémoire vive libre sur les 64.
- Je suis resté sous 9 Go sur la 3080. Au-delà, Windows déborde sans le dire sur la mémoire vive et tout ralentit.

La commande du meilleur réglage :

```
F:\IA\llama.cpp\llama-server.exe -m F:\IA\modeles\Qwen4-35B-A3B-GGUF\Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf
  --host 127.0.0.1 --port 8090 -np 1 --no-webui --reasoning off -c 8192
  -dev CUDA0 -ngl all --cpu-moe --moe-cache-mib 3800 --fit off --load-mode none
```

Pour qu'il voie aussi les photos : ajouter `-mm F:\IA\modeles\Qwen4-35B-A3B-GGUF\mmproj-Qwen4-35B-A3B-Q8_0.gguf` et descendre le cache à 2 800 (7,7 Go pris sur la carte, 45 à 50 jetons par seconde).

## 4. Qualité

### Le savoir : les 21 questions « pourquoi » et « comment »

Même grille que le 3 décembre (`rapports/2026-12-03-assistant-qui-sait-qualite.md`), mêmes pages déjà trouvées, aucune nouvelle recherche, juge activé comme dans Jarvis. Jamais le vrai Claude.

| Modèle | Bonnes | Vagues | Fausses | Rien trouvé | Temps par question |
| --- | --- | --- | --- | --- | --- |
| `qwen2.5:7b` (le cerveau actuel, Ollama) | 9 | 0 | 6 | 6 | 9 s |
| Qwen4, sans réflexion | 10 | 0 | 3 | 8 | 29 s |
| Qwen4, réflexion courte | 10 | 1 | 2 | 8 | 54 s |

- Le Qwen4 se trompe moins : il préfère dire « je n'ai rien trouvé » plutôt qu'inventer. C'est mieux pour la confiance, mais il ne répond pas à plus de questions.
- Il gagne quatre questions que le 7B ratait (le servo qui vibre, le L298N, la buse qui se bouche, le capteur I2C) et en perd trois que le 7B avait (le voyant de préchauffage, la batterie LiPo, le réglage du plateau).
- La réflexion courte double le temps pour une fausse en moins : pas rentable.
- **Pourquoi tant de « rien trouvé »** : dans les trois passes, 13 à 20 phrases proposées par le modèle sont jetées par la règle du code « la phrase ne nomme pas le sujet de la question ». Pour une question « comment marche un moteur pas à pas », une bonne explication ne répète pas forcément « moteur pas à pas » dans chaque phrase. Le prochain gain est là, dans cette règle, plus que dans un modèle plus gros.

### Les photos : l'examen validé (10 questions, 3 passages)

| Modèles | Bonnes | Fausses dites avec assurance | Erreurs | Temps médian |
| --- | --- | --- | --- | --- |
| Actuels, tels que dans Jarvis Test (`qwen3-vl:4b-instruct` + `qwen2.5:7b`) | 3 / 30 | 0 | **27** | — |
| Actuels, avec 8 192 jetons pour la vision (banc seulement) | 9 / 30 | 5 | 0 | 18 s |
| Qwen4 seul (il voit et il répond) | **16 / 30** | 4 | 0 | **14 s** |

- **Le défaut trouvé** : avec Ollama 0.40.21, une photo de l'examen pèse environ 4 000 jetons pour le modèle de vision. « Regarder » (`apps/desktop/src/main/yeux/regarder.ts`) ne lui réserve que 4 096 jetons : la demande déborde et Ollama refuse (« request exceeds the available context size », HTTP 400). Dans Jarvis Test, regarder une photo de cette taille échoue donc aujourd'hui. Je n'ai rien corrigé dans Jarvis (ce n'était pas la mission) ; la correction probable est de passer ce contexte à 8 192. À donner à l'agent Corrections.
- Le Qwen4 est meilleur pour reconnaître ce qu'il voit (les fils dénudés, la soudure, l'ESP32). Il rate comme les autres la petite carte d'ampli floue, le compte des broches et le haut-parleur.
- Une question (« le plateau est vide ? ») est comptée fausse pour le Qwen4 alors que sa réponse est juste sur le fond (« totalement dégagé ») : la grille attend le mot « vide ». Je n'ai pas touché à la grille.
- Avec le Qwen4, plus besoin de décharger un modèle pour en charger un autre : le même voit et répond.

## 5. Les deux ensemble : le cerveau sur la 3080, les yeux sur la 2060

Mesuré pendant que le Qwen4 passait son examen sur la 3080 :

| | Résultat |
| --- | --- |
| `qwen3-vl:4b-instruct` sur la 2060 | tient : 5,0 Go pris sur 6 |
| Premier chargement | 7 s |
| Lire une photo (4 000 jetons) | 6 s |
| Écrire | 72 jetons par seconde |
| Effet sur le Qwen4 | aucun vu (la 3080 n'a pas bougé) |

Deux choses à savoir :

- **L'Ollama normal ne choisit pas la 2060 tout seul.** Laissé libre, il a mis la vision sur la 3080, par-dessus le Qwen4 : la carte a débordé (9,9 Go) et tout est tombé à 5 jetons par seconde.
- Pour le forcer, il a fallu un second Ollama d'essai (autre port) lancé avec deux variables : `CUDA_VISIBLE_DEVICES` sur la 2060 **et** `OLLAMA_VULKAN=false` (sans la seconde, il reprend la 3080 par un autre chemin). Ce second Ollama a été arrêté après la mesure. L'Ollama de l'utilisateur n'a pas été touché.

## 6. Ma recommandation

| Rôle | Modèle | Carte | Outil |
| --- | --- | --- | --- |
| Cerveau, équipes, yeux | Qwen4-35B-A3B (avec sa partie vision) | 3080 seule | llama-server, cache d'experts |
| Petits tours rapides, embeddings de la mémoire, secours pendant un jeu | `qwen2.5:7b`, `nomic-embed-text` | 2060 | Ollama |

- **Ne pas partager le Qwen4 sur les deux cartes.**
- **Ne pas remplacer le 7B partout tout de suite.** Le 7B répond en 1 s par appel, le Qwen4 en 4 s. Pour la voix et les demandes simples (heure, Spotify, volume), le 7B reste le bon choix. Le Qwen4 vaut le coup là où il faut comprendre : les photos d'abord, puis les réponses longues.
- **Ne pas compter sur le Qwen4 pour débloquer l'examen du savoir.** Corriger d'abord la règle « ne nomme pas le sujet », puis remesurer les deux modèles.
- **Les écrans** : aujourd'hui Windows et les applis prennent 1,6 Go de la 3080. Brancher les deux écrans sur la 2060 rendrait cette place au modèle, mais les jeux tourneraient alors moins bien sur la 3080 (l'image devrait passer d'une carte à l'autre). Je conseille de laisser les écrans comme ils sont : le Qwen4 tient déjà.

## 7. Le plan pour brancher Jarvis dessus

Rien de ce qui suit n'a été fait. C'est le chemin proposé, dans l'ordre.

### Ce qui marche déjà

- llama-server parle comme OpenAI. J'ai vérifié directement sur le serveur : une réponse simple, une réponse en JSON, une réponse en flux, **un appel d'outil** (`spotify_set_volume` avec `volume: 40`, bien formé) et une photo.
- Jarvis a déjà un fournisseur « OpenAI » avec une adresse réglable (`baseUrl`). En mettant `http://127.0.0.1:8090/v1`, **le chat sans chef d'orchestre** devrait marcher sans changer de code. Je ne l'ai pas essayé dans Jarvis, puisque je ne devais changer aucun réglage.

### Ce qu'il faudrait changer

1. **Le chef d'orchestre.** `orchestraProviderConfig` (`packages/core/src/agent/orchestra.ts`) écrit « Ollama » en dur pour le cerveau et pour chaque équipe. Il faudrait pouvoir dire, par rôle, « ce modèle est sur llama-server ». Les options propres à Ollama (durée de garde, réflexion coupée, « sur le processeur ») n'existent pas côté llama-server : la réflexion se coupe au lancement du serveur.
2. **Le savoir.** Son appel au modèle (`rechercheCotesPC().modele` dans `apps/desktop/src/main/atelier/atelierPC.ts`) parle à Ollama. Il faut une seconde forme d'appel, comme celle que j'ai écrite dans le banc (une trentaine de lignes, `modeleOpenAI` dans `examen-savoir.banc.ts`).
3. **Les yeux.** `regarder.ts` parle à Ollama et décharge les autres modèles avant de regarder. Avec le Qwen4, cette danse disparaît. Il faut la même traduction que dans le banc (`fetchOpenAI` dans `yeux/examen.banc.ts`). Et, tout de suite, corriger le contexte de 4 096 (point 4).
4. **Lancer et arrêter le serveur.** Ollama charge et décharge ses modèles tout seul ; llama-server non. Il faut un petit gardien dans Jarvis : il lance le serveur à la première demande, l'arrête après dix minutes sans usage (la règle actuelle des modèles libérés), et ne touche jamais à un serveur que l'utilisateur a lancé lui-même. Le serveur n'écoute que sur `127.0.0.1`.
5. **La réservation des cartes** (`gpu.json`) devrait dire quelle carte est prise, pas seulement « la carte ».
6. **Ollama sur la 2060.** Pour que le 7B et les embeddings aillent sur la 2060 et pas sur la 3080, il faut régler les variables du serveur Ollama. Jarvis ne les change jamais : il les montrerait à l'utilisateur, qui les règle lui-même une fois.

### Quand l'utilisateur lance un jeu

Le jeu a besoin de la 3080 entière.

- **Avant de jouer** : dire « mode jeu » à Jarvis (ou un bouton). Le gardien arrête llama-server : la 3080 est rendue en trois secondes environ. Jarvis continue avec le 7B sur la 2060, qui tient les demandes simples. (Le 7B sur la 2060 n'a pas été mesuré ce soir : à vérifier, il est juste en mémoire.)
- **Après le jeu** : « fin du mode jeu ». Le Qwen4 revient en 12 secondes.
- Plus tard, Jarvis pourrait le faire tout seul en voyant qu'un jeu occupe la 3080. Je conseille de commencer par la commande dite : c'est sûr et simple.
- Jamais d'arrêt en plein milieu d'une réponse ou d'une mission : le gardien attend la fin du tour.

## Ce qui reste à faire ou à vérifier

- Essayer le fournisseur « OpenAI » de Jarvis sur llama-server, dans une copie d'essai de Jarvis Test.
- Mesurer le 7B sur la 2060 seule.
- Remesurer l'examen entier du savoir (les 80 questions) si le Qwen4 est retenu : ce soir, seules les 21 « pourquoi / comment » ont été passées.
- Corriger le contexte des yeux (4 096) : agent Corrections.

## Fichiers de la branche

- `scripts/cartes/banc-llama.mjs`, `scripts/cartes/reglages.json`, `scripts/cartes/reglages-calibrage.json` : le banc de vitesse.
- `apps/desktop/src/main/savoir/examen-savoir.banc.ts` : le banc du savoir sait interroger un serveur « comme OpenAI » (`JARVIS_EXAMEN_OPENAI_URL`, boucle locale seulement) et affiche le temps par appel.
- `apps/desktop/src/main/yeux/examen.banc.ts` : même chose pour l'examen photo, plus `JARVIS_EXAMEN_CTX_VISION`.
- Aucun fichier de Jarvis lui-même n'a changé : seulement des bancs, hors de `npm test`.
