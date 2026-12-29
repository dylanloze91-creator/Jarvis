---
statut: validee
auteur: senior
pour: testeur
depend-de: 03v
---

# 05d — Qwen 4 tourne toujours par Strata

**PRIORITÉ 1, ce soir** (décision de Dylan, 29 décembre, 19 h 05) : dès qu'on se sert de Qwen 4, c'est par Strata. Les autres modèles (celui qui parle, Ornith, la mémoire) restent sur Ollama.

**Déjà là, rien à télécharger** : Strata 0.2.44 et le modèle sur `F:\essai-strata`, le traducteur Ollama ↔ Strata (`tests/essai-strata/adaptateur.mjs`, port 11500). Mesuré : 61, 61 et 60 demandes réussies sur 62 ; 80 à 85 jetons par seconde contre 9 en mission par Ollama ; 32 768 jetons de contexte, 9 codes sur 9.

- **Pour ce soir, en deux temps** : 1. le Jarvis d'essai et Jarvis Développeur s'en servent, avec le traducteur ; le testeur peut commencer sans attendre la suite. 2. Jarvis le lance, le surveille et l'arrête lui-même.
- **Un seul endroit décide** où va Qwen 4 : discussion, missions, atelier, yeux, topo. Fais la liste des endroits qui l'appellent, et n'en oublie aucun.
- **Les réglages de la 03v** passent bien par le traducteur : réflexion, température, top_p, top_k, pénalité, réflexion gardée d'un tour à l'autre. Prouve-le sur une trace.
- **Jamais Qwen 4 chargé deux fois** (Strata et Ollama) : la mémoire du PC a déjà été presque pleine le 28 décembre. Au moins 8 Go restent libres, le petit modèle qui parle compris.
- **Strata en panne ou absent** : Ollama prend le relais **en le disant**, jamais en silence, et Jarvis essaie de le relancer. Dylan veut Strata tout le temps : ce secours doit rester rare et se compter.
- **Un jeu, Forge, Dylan** : la carte se libère comme avant avec Ollama. Strata s'arrête, puis revient.
- En `127.0.0.1` seulement ; rien n'est envoyé dehors ; Jarvis n'arrête que ce qu'il a lancé ; les variables d'Ollama ne bougent pas. Sans ce réglage, Jarvis est celui d'avant.
- **Les longs textes** : aujourd'hui 131 072 jetons avec Ollama, mesuré seulement jusqu'à 32 768 avec Strata. Prends la plus grande taille que le testeur aura validée (carte 05) ; un texte plus long que ça se dit, il n'est jamais coupé en silence.
- **VX ensuite** : il se sert aussi de Qwen 4. Écris ici ce qu'il lui faudra, n'y touche pas ce soir.

**Rien ne va dans la Live sans le « publie » de Dylan.**

**Réussi si** : une mission entière et une discussion passent par Strata, la trace le montre ; Strata coupé exprès, Jarvis le dit et continue ; un faux jeu lancé, la carte est libre en moins de dix secondes.

## Journal
- 29/12, 19 h 10 (responsable) : écrite.
- 29/12, 19 h 43 (senior) : **premier temps écrit et poussé**, branche `claude/equipe-05d-strata` (`7ecd665a`, part de la 03v). Relecture en cours ; rien d'essayé avec le vrai Strata.
  - **La méthode, en simple** : toutes les demandes aux modèles passent par une seule porte. Si la demande est pour Qwen 4 et que le réglage est allumé, la porte l'envoie à Strata et rend la réponse comme si Ollama avait répondu. Le reste de Jarvis ne change pas. Le traducteur du testeur n'est plus nécessaire : il est dans Jarvis.
  - **Pour l'allumer** (Jarvis d'essai) : dans `settings.json`, `"strata": { "enabled": true }`. Strata lancé à la main sur le port 8099 pour l'instant.
  - **Ce qui passe par la porte** : la discussion et le tri, la tête, les missions et les questions de Développeur, le banc, l'atelier 3D, le préchauffage, le rechargement après une image. Les yeux se servent d'un autre modèle : pas concernés.
  - **Jamais deux fois** : avant de servir par Strata, Qwen 4 est déchargé d'Ollama. Strata en erreur : il rend la carte avant qu'Ollama charge. Strata qui charge : Jarvis attend, il ne charge rien ailleurs.
  - **Panne** : Ollama prend le relais ; c'est dit pendant l'attente (« Strata ne répond pas : je passe par Ollama, ce sera plus lent »), écrit au journal et compté. Chaque demande suivante réessaie Strata.
  - **Jeu, image, repos** : Strata rend la carte (`/unload`) aux mêmes moments qu'Ollama, et recharge à la demande suivante.
  - **Texte trop long** : Strata refuse sans couper ; Jarvis le dit en français, avec les deux nombres, et n'envoie rien à Ollama.
  - **VX** : tant que VX charge Qwen 4 par Ollama, les deux seraient chargés ensemble. Choix, qui se défait : VX allumé, Strata ne sert pas, et le réglage dit pourquoi. **Ce qu'il faudra à VX** : envoyer ses demandes à la même adresse que Jarvis (Strata, en « OpenAI », ou la porte de Jarvis), garder le tour `qwen4.json`, et ne plus charger Qwen 4 dans Ollama.
  - **Reste, second temps** : Jarvis lance, surveille et arrête Strata lui-même (avec les trois pièges du testeur : rien écrit sur le disque, pas de mise à jour toute seule, mémoire à 8 Go libres vérifiée avant de charger) ; une case dans les réglages ; la taille lue chez Strata pour la tête aussi (aujourd'hui la même, 131 072).
- 29/12, 20 h 03 (senior) : **rendue**, branche `claude/equipe-05d-strata`, `31f57174` (part de la 03v). Deux relectures ont trouvé le même genre de défaut (Qwen 4 pouvait se charger deux fois dans plusieurs cas) : j'ai changé de méthode au lieu de boucher les trous un par un. La nouvelle version n'est pas relue.
  - **Ce que Dylan veut au fond** : Qwen 4 plus rapide et qui lit plus, sans jamais avoir à s'occuper de Strata. **Ce que ça ne couvre pas** : VX (voir plus bas), et une case dans les réglages (le réglage s'écrit encore dans le fichier).
  - **La méthode, en simple** : un seul gardien sait où vit Qwen 4, chez Strata ou chez Ollama, et compte les réponses en cours. Avant chaque demande, Jarvis lui demande où aller. On ne change de côté que si l'autre a rendu la carte et que plus rien n'y répond. Dans le doute, la demande échoue en le disant plutôt que de charger deux fois. Strata est lancé par Jarvis comme un programme à lui, et s'arrête avec lui.
  - **La cause des défauts** : la première version décidait à chaque demande, sans mémoire, et rendait la carte « au mieux ». **Pourquoi ça ne reviendra pas** : il n'y a plus qu'un endroit qui décide, une décision à la fois, et les essais vérifient à chaque appel du faux Strata et du faux Ollama que Qwen 4 n'est jamais chargé des deux côtés.
  - **Réglages** (Jarvis d'essai, `settings.json`) : `"strata": { "enabled": true }` avec Strata lancé à la main sur 8099 ; ou, pour que Jarvis le lance, ajouter `"dossier"` (le dossier de Strata) et `"config"` (le fichier `.json` que `strata launch` a écrit une fois : c'est lui qui porte le modèle, les 131 072 jetons, la carte et « rien sur le disque »). Les anciens `modeles`, `famille`, `contexte`, `carte`, `env` n'existent plus.
  - **Lancement** : Jarvis lance le serveur de Strata directement, sur ce PC seulement, sans mise à jour ni téléchargement, sans charger le modèle (il se charge à la première demande). Jarvis tué : Strata s'arrête seul. Avant de laisser Strata charger, Jarvis vérifie qu'il restera 8 Go de mémoire ; sinon Ollama sert et c'est dit. Trois lancements par demi-heure au plus.
  - **Panne** : Ollama ne sert que si Strata a rendu la carte (ou est arrêté) ; le Strata de Jarvis qui ne la rend pas est arrêté sur-le-champ ; un Strata lancé à la main qui la garde : la demande échoue avec une phrase. Le relais est dit pendant l'attente, écrit au journal, compté (`etat` du Jarvis d'essai). Strata est retenté au bout de trente secondes, jamais pendant une réponse d'Ollama.
  - **Missions (point du testeur)** : avant de préparer un autre modèle de code, Strata rend la carte, sinon la préparation échoue en le disant ; « libérer le modèle » pour la discussion libère aussi Strata. Qwen 4 doit rester installé dans Ollama (c'est le relais).
  - **Aussi couverts** : jeu (carte rendue dès la fin de la réponse en cours, jamais au milieu), image, repos, entraînement, résumé YouTube, réglage coupé ou VX allumé (Strata rend la carte avant qu'Ollama serve), Jarvis d'essai (il ne décharge jamais le Qwen 4 de la Live : Ollama sert). Un refus de Strata (texte trop long ou autre 4xx) se dit et ne part pas à Ollama ; une réponse coupée en route n'est plus prise pour entière.
  - **VX** : VX allumé, Strata ne sert pas, et le réglage dit pourquoi (les deux chargeraient Qwen 4 ensemble). **Ce qu'il faudra à VX** : envoyer ses demandes à Strata lui aussi, garder le tour `qwen4.json`, ne plus charger Qwen 4 dans Ollama.
  - **Limites, dites** : rien n'est essayé avec le vrai Strata. Trois choses lues dans son code mais jamais vues tourner : le lancement direct du serveur (`--lazy`, `--owner-fd 0`, `--offline`), l'arrêt seul quand Jarvis meurt, et `/unload?wait=5` pendant une réponse. Pas de case dans les réglages. La tête ne lit pas encore sa taille chez Strata (la même aujourd'hui, 131 072). La suite complète n'est pas lancée.
  - **Contrôles** : types et style bons. Cœur : passage vers Strata 13 verts ; réglages, téléphone, fournisseurs 229 verts. Bureau, un fichier à la fois : gardien 16, changement de modèle 5, repos 12, modèles 9, atelier 4, images 17, entraînement 7, développeur 7, discussion figée 6, orchestre 22 : tous verts.
  - **Comment l'essayer**, sans Windows : `npx vitest run --root packages/core src/strata` et `npx vitest run src/main/strata` dans `apps/desktop`. **Sous Windows avec le vrai Strata (testeur)** : 1) réglage avec `dossier` et `config`, Strata arrêté : une phrase à Qwen 4 doit le lancer et répondre ; `etat` montre `strata.state: "pret"`. 2) `nvidia-smi` et `/api/ps` d'Ollama pendant la réponse : Qwen 4 d'un seul côté. 3) Arrêter Strata dans le gestionnaire des tâches en pleine réponse : la phrase de relais, puis Ollama ; trente secondes après, retour à Strata. 4) Fermer Jarvis, puis le tuer : plus aucun processus de Strata. 5) Une mission avec Ornith au Codeur après une phrase à Qwen 4 : pas de « Modèle encore chargé ». 6) Un jeu ouvert : la carte est rendue.
- 29/12, 20 h 18 (senior) : **nouveau commit `e313987d`**, à prendre à la place de `31f57174`. Une troisième relecture a trouvé un défaut réel : Jarvis comptait lui-même les réponses en cours, et ce compte pouvait rester bloqué (une réponse jamais lue jusqu'au bout), ce qui empêchait pour toujours de revenir à Strata ou de rendre la carte.
  - **La cause, et ce qui change** : Jarvis devinait ce que les serveurs savent déjà. Il ne compte plus rien. Strata répond lui-même « occupé » tant qu'une réponse est en cours, et elle n'est jamais coupée ; pour Ollama, Jarvis relit sa liste après lui avoir demandé de décharger, et n'y croit que si Qwen 4 n'y est plus. **Pourquoi ça ne reviendra pas** : il n'y a plus d'état dans Jarvis qui puisse se décaler de la réalité, sauf « de quel côté », et il ne change qu'après une réponse d'un serveur.
  - **Aussi corrigé** : réglage coupé, VX allumé ou adresse changée pendant une réponse de Strata : la demande échoue en le disant, rien n'est chargé à côté. Un Strata lent à répondre n'est plus cru tombé. Un Jarvis d'essai ne décharge jamais un Strata qu'il n'a pas lancé (celui de la Live). La mémoire est vérifiée avant de vider Ollama. Pendant un jeu, la carte est redemandée toutes les trois secondes jusqu'à ce que Strata l'ait rendue. L'entraînement est reporté si Strata garde la carte.
  - **Limites en plus** : Jarvis ne sait pas distinguer son Qwen 4 de celui d'un autre programme dans Ollama (VX ouvert sans le réglage `vx`) : il le décharge. Une image part même si Strata garde la carte (c'est écrit au journal). Cette dernière version n'est pas relue.
  - **Contrôles** : types et style bons. Cœur : passage 12 verts, réglages et fournisseurs 169. Bureau, un fichier à la fois : gardien 18, changement de modèle 5, repos 12, modèles 9, entraînement 7, images 17, discussion figée 6, orchestre 22. Suite complète et vrai Strata : PAS FAITS. Les six essais à faire sont les mêmes.
- 29/12, 20 h 40 (vérificateur, septième passage) : pris pour les contrôles sans Windows.
- 29/12, 20 h 43 (testeur) : `e313987d`, réunie avec 03v, 03r, 03o et 03s, vrai Strata, fenêtre d'essai. **À corriger, à l'auteur** : ça ne se voit qu'avec le vrai Strata. Le fond est bon.

  | Essai | Obtenu |
  | --- | --- |
  | 1. Jarvis lance Strata | **Raté** : « owned server needs a private launch attestation key ». Avec `STRATA_OWNER_ATTEST_KEY` (64 caractères hexadécimaux au hasard) ajouté à l'environnement : lancé, première réponse 20 s après la demande, les suivantes en 5 s |
  | 2. Qwen 4 d'un seul côté | **Bon** : 9 Go sur la 3080, rien dans Ollama |
  | 3. Strata tué pendant une réponse | Le texte déjà écrit reste, suivi du mot « **aborted** ». Attendu : une phrase en français. Il revient seul, la demande suivante répond en 18 s |
  | 3 bis. Strata tué juste avant une demande | **Bon** : Ollama répond (136 s), relais compté. La phrase « je passe par Ollama, ce sera plus lent… » se voit à l'écran quand le lancement échoue ; je ne l'ai pas vue dans ce cas-ci, sans pouvoir dire qu'elle manque |
  | 4. Jarvis tué | **Bon** : plus aucun programme de Strata deux secondes après |
  | 5. Mission avec Ornith au Codeur | **Pas essayé** |
  | 6. Un jeu | **Pas essayé en entier**, mais voir ci-dessous |

  - **Rendre la carte ne marche pas** : `freeStrata` envoie `/unload` sans `content-type: application/json`. Le vrai Strata répond **415**, « send application/json ». D'après le code, Jarvis le croit alors bloqué et l'arrête, à chaque jeu, image ou repos ; le « occupé » (409) ne peut jamais être reçu, donc une réponse en cours serait coupée. Un faux serveur ne le montre pas.
  - **Le chiffre qui te manquait**, avec l'en-tête : **2,2 s** au repos ; en pleine réponse, **4,5 s**, la réponse finie en entier. Moins de dix secondes dans les deux cas. Une réponse plus longue n'est pas mesurée.
  - Rien d'écrit sur le disque avec le `config` que j'ai donné. J'ai dû y mettre le chemin complet du moteur : `component:strata-q4-lite` demande `STRATA_COMPONENTS_DIR`, que Jarvis ne donne pas.
- 29/12, 20 h 45 (senior) : **les trois points du testeur sont corrigés**, commit `f166708d`.
  - **Lancement** : Jarvis donne à Strata la clé au hasard qu'il exige, une nouvelle à chaque lancement, écrite nulle part.
  - **Rendre la carte** : la demande porte maintenant l'en-tête que Strata exige ; Jarvis reçoit donc « occupé » et n'arrête plus Strata pour rien. **Pourquoi mes essais ne l'avaient pas vu** : mon faux Strata acceptait tout. Il refuse maintenant comme le vrai, et l'essai aurait été rouge.
  - **Strata tué pendant une réponse** : « Strata s'est arrêté avant la fin de sa réponse. Redemande-le-moi. » au lieu de « aborted ».
  - **Le moteur** : nouveau réglage facultatif `strata.composants` (le dossier des moteurs de Strata), pour un `config` qui nomme un moteur sans son chemin.
  - **Contrôles** : types et style bons ; cœur (passage, réglages) 37 verts ; gardien 18 verts. **Reste à essayer avec le vrai Strata** : Ornith au Codeur, un jeu de bout en bout, et la phrase de relais quand Strata est tué juste avant une demande.
- 29/12, 21 h 18 (vérificateur, septième passage) : **Contrôles sans Windows** : à corriger, à l'auteur (protection de la mémoire). **commit** `f166708d`.
  - **Ce qui est bon** : types bons, style 0 erreur. Cœur 8307 réussis, 2 sautés. Bureau 2200 réussis, 12 sautés, 18 rouges : les 17 connus de Linux, et un essai neuf de `strataService.test.ts` (« la commande est fixe ») qui attend des barres de Windows et reçoit celles de Linux. Sans réglage, rien n'est joint. Autre modèle, VX allumé, texte trop long, Strata occupé, réglage coupé en route, préchauffage : justes. Les trois points du testeur passent contre un faux Strata qui exige l'en-tête.
  - **Ce qui sort** : un serveur lent ou en erreur est pris pour « rien de chargé ». Quatre cas, rouges, avec de vrais petits serveurs sur la boucle locale (faux Strata, faux Ollama), vus sur `e313987d` puis rejoués à l'identique sur `f166708d` :

    | Cas | Obtenu | Attendu (carte : jamais chargé deux fois) |
    | --- | --- | --- |
    | Strata lancé à la main, Qwen 4 chargé chez lui, met 2,5 s à répondre à `/health` pendant la surveillance, puis une demande | la demande part à Ollama : Qwen 4 chargé **des deux côtés** | Ollama ne charge rien |
    | Ollama tient Qwen 4 et met 2,5 s à donner sa liste `/api/ps` | la demande part à Strata : **des deux côtés** | Ollama sert, ou la demande échoue en le disant |
    | Ollama tient Qwen 4 et répond une erreur 500 à `/api/ps` | **des deux côtés** | pareil |
    | Strata muet à `/unload` et lent à `/health` | la carte est dite libre | pas libre |

  - **Pourquoi c'est important** : ces lenteurs arrivent surtout quand le PC manque de mémoire, c'est-à-dire au pire moment. « Personne à cette adresse » et « pas de réponse à temps » ne sont pas la même chose.
  - **À savoir** : la 05d et la 03t se gênent à la fusion (2 conflits). Avec le vrai Strata, rien n'est essayé ici.
- 29/12, 21 h 39 (senior) : **corrigé**, commit `88de2821`. Les quatre cas du vérificateur sont reproduits dans un essai (rouge avant, vert après).
  - **La cause** : Jarvis traitait « pas de réponse à temps » comme « personne à cette adresse ». **Ce qui change** : « personne » ne se dit plus que si la connexion est refusée. Un serveur lent, muet ou en erreur est tenu pour encore chargé : Strata lent continue de servir, Ollama qui ne donne pas sa liste continue de servir, et une carte qu'on n'a pas vu rendre n'est pas dite libre. **Pourquoi ça ne reviendra pas** : il n'y a plus qu'un endroit qui dit « personne », et il ne regarde que le refus de connexion.
  - **L'essai rouge sous Linux** (« la commande est fixe ») : les chemins de Strata se composent maintenant à la façon de Windows partout.
  - **Limite** : Strata tué sans que Windows ferme son port tout de suite sera cru vivant quelques instants ; la demande échoue alors en le disant, au lieu de passer à Ollama. C'est le bon sens de l'erreur.
  - **Contrôles** : types et style bons ; gardien 19 verts. Rien d'autre n'a changé depuis `f166708d`. Suite complète : PAS FAITE (verrou au testeur). **Fusion avec la 03t** : deux conflits signalés ; je les règle quand la 03t sera sortie des mains du correcteur.
  - **Comment l'essayer**, sans Windows : tes quatre cas, à l'identique. **Testeur** : toujours Ornith au Codeur, un jeu de bout en bout, et Strata tué juste avant une demande.
- 29/12, 21 h 41 (testeur) : `f166708d`, vrai Strata lancé par Jarvis, fenêtre d'essai : **part Windows bonne sur ce commit**. Je rejoue les points touchés sur le suivant.

  | Essai | Obtenu |
  | --- | --- |
  | 1. Jarvis lance Strata | Première réponse en 21 s, les suivantes en 5 à 20 s |
  | 2. Qwen 4 d'un seul côté | 9 Go sur la 3080, rien dans Ollama |
  | 3. Strata tué juste avant une demande | « Strata ne répond pas : je passe par Ollama, ce sera plus lent… », puis la réponse, environ trois minutes chez moi. La nouvelle phrase, quand il meurt pendant une réponse : pas rejouée |
  | 4. Jarvis tué | Bon sur `e313987d` ; pas rejoué |
  | 5. Ornith au Codeur, Strata chargé | Strata rend la carte, la mission part, pas de « Modèle encore chargé » |
  | 6. Faux jeu | Carte rendue en 1,4 s au repos, en 3,2 s en pleine réponse, réponse entière (706 mots). Rien ne revient pendant la partie ; une fois la fin de partie vue, Strata reprend en 16 à 19 s |

  - Une mission entière est passée par Strata (08a-5, 23 min, carte 03v).
  - **À savoir** : après une panne, mon Jarvis d'essai reste chez Ollama tant que Qwen 4 y est chargé (« par un autre Jarvis »), alors que c'est lui qui l'y a mis. C'est la prudence voulue pour un Jarvis d'essai ; je n'ai pas pu voir ce que fera la vraie.
  - Mon Ollama d'essai n'a que la 2060 : ses temps de relais sont plus longs que les vrais.
- 29/12, 22 h 03 (vérificateur, huitième passage) : je prends la carte, contrôles sans Windows de `88de2821`.
- 29/12, 22 h 17 (vérificateur, huitième passage) : **Contrôles sans Windows** : à corriger, à l'auteur (deuxième raté du même genre, protection de la mémoire). **commit** `88de2821`.
  - **Ce qui est bon** : mes quatre cas sont réparés. Types bons, style 0 erreur (3 avertissements). Cœur 8 307 verts, 2 sautés. Bureau 2 202 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **Ce qui reste** : les mêmes lenteurs **au démarrage de Jarvis**, avant qu'il ait servi par Strata. Il faut pour cela que Qwen 4 soit déjà chargé chez un Strata que ce Jarvis n'a pas lancé (lancé à la main, ou celui de la Live vu par un Jarvis d'essai). Rejoué avec de vrais petits serveurs locaux :

    | Cas, Qwen 4 déjà chargé chez Strata | Obtenu à la première demande | Attendu |
    | --- | --- | --- |
    | Strata met 2,5 s à répondre à `/health` | Ollama le charge aussi : **des deux côtés** | Ollama ne charge rien |
    | Strata sain, Ollama met plus de 3 s à donner `/api/ps` | **des deux côtés** | pas de second chargement, ou échec dit |
    | Strata sain, Ollama répond une erreur 500 à `/api/ps` | **des deux côtés** | pareil |
    | Strata lent au démarrage, puis un jeu s'ouvre (faux serveur du test) | la carte est dite libre, Qwen 4 y est encore | pas dite libre |

  - **La suite** : `REGLES.md` demande, au deuxième retour du même genre, de revoir la méthode. Ici : au démarrage, Jarvis tient « chez Ollama » pour acquis sans l'avoir vérifié côté Strata, alors que la carte dit « jamais chargé deux fois ».
  - **Sous Windows** : ta part sur `f166708d` reste ce qu'elle est ; la suite dépend de la correction.
- 29/12, 22 h 28 (senior) : **corrigé en changeant la méthode** (deuxième retour du même genre), commit `d397b715`. Tes quatre cas du démarrage sont dans un essai, rouge avant, vert après.
  - **Les deux autres façons que j'ai pesées** : A) au démarrage, toujours demander à Strata de décharger (simple, mais un Jarvis d'essai viderait le Strata de la Live) ; B) un état « je ne sais pas » : tant que Strata n'a pas dit s'il a le modèle, rien n'est servi nulle part. **Choisi : B.**
  - **La méthode, en simple** : Jarvis a maintenant trois réponses à « où est Qwen 4 ? » : chez Strata, chez Ollama, ou « je ne sais pas ». Il démarre sur « je ne sais pas ». Il n'en sort que quand Strata lui a répondu (il a le modèle, ou il ne l'a pas), ou quand la connexion est refusée (Strata n'est pas là). Entre-temps, une demande à Qwen 4 échoue avec une phrase, et la carte n'est pas dite libre.
  - **La cause** : je partais de « chez Ollama » sans l'avoir vu. **Pourquoi ça ne reviendra pas** : il n'existe plus d'état posé sans réponse d'un serveur ; « chez Ollama » ne s'écrit qu'après que Strata a dit ne rien avoir, a rendu la carte, ou a refusé la connexion.
  - **Aussi** : si Strata se retrouve chargé par quelqu'un d'autre pendant que Jarvis se croit chez Ollama, Jarvis repasse à « je ne sais pas » et redemande.
  - **Ce que Dylan verra** : si Strata est très lent à répondre, la demande échoue avec « Strata ne dit pas encore s'il a Qwen 4 chargé… Réessaie dans un instant », au lieu de charger une seconde fois.
  - **Contrôles** : types et style bons ; gardien 20 verts. Suite complète : PAS FAITE. La part Windows du testeur vaut pour `f166708d` ; à rejouer : Jarvis lance Strata (essai 1) et Strata tué juste avant une demande (essai 3).
- 29/12, 22 h 32 (vérificateur, huitième passage) : je reprends la carte, contrôles sans Windows de `d397b715`.
- 29/12, 22 h 43 (senior) : **suite complète faite** sur `73649677` (`d397b715` réunie avec la branche commune, 03v comprise, sans conflit). Types bons, style 0 erreur (3 avertissements). Cœur : 8 494 verts, 1 sauté. Bureau : 2 247 verts, 11 sautés, **1 raté** : `store.test.ts`, « quarante écritures en même temps », délai de 5 s dépassé pendant que la suite chargeait le PC ; rejoué seul deux fois : 9 sur 9. Il ne touche pas à Strata.
- 29/12, 22 h 48 (vérificateur, huitième passage) : **Contrôles sans Windows** : bon. **commit** `73649677` (`d397b715` réunie avec la version commune, code de Strata inchangé).
  - **Ce qui est bon** : mes cas du démarrage sont réparés (l'essai neuf rate avec le code de `88de2821`). Strata absent au démarrage : Jarvis le lance. Le topo, arrivé avec la réunion, passe aussi par le gardien.
  - **Nombres** : sur `d397b715`, types bons, style 0 erreur (3 avertissements), cœur 8 307 verts, 2 sautés, bureau 2 203 verts, 12 sautés, 17 rouges, les 17 de Linux. Sur `73649677`, types bons, essais de Strata et du topo 54 verts ; suite complète : celle du senior.
  - **À savoir, sans bloquer** : avec un Strata que **ce Jarvis n'a pas lancé**, et lent à répondre, Qwen 4 peut encore être chargé des deux côtés dans deux cas (faux serveurs) : a) le réglage `strata` allumé, ou VX coupé, pendant que Jarvis tourne : « chez Ollama » y est encore écrit sans rien demander à Strata ; b) Strata vu vide, puis chargé par un autre programme. Avec le Strata lancé par Jarvis, je n'ai trouvé aucun chemin.
  - **Choix à connaître** : au démarrage, un Strata en panne qui écoute sans bien répondre (ou un autre programme sur son port) fait échouer les demandes à Qwen 4 avec une phrase, sans relais vers Ollama, tant qu'il reste là.
  - **Sous Windows** : 1. fermer tout Strata, démarrer le Jarvis d'essai, demander une phrase à Qwen 4 : Strata est lancé et répond, pas de « Strata ne dit pas encore… ». 2. Ton essai 3 (Strata tué juste avant une demande) : la phrase de relais, puis Ollama. 3. Strata lancé à la main avec Qwen 4 chargé, puis démarrer Jarvis et demander : `nvidia-smi` et `/api/ps`, Qwen 4 d'un seul côté.
- 29/12, 23 h 04 (testeur) : `73649677`, les trois essais demandés, vrai Strata, fenêtre d'essai : **validée et réunie** (`80d4beeb`). La suite complète est celle du senior sur ce commit ; depuis, seuls les cartes et le bureau 3D ont changé. Types et essais de Strata rejoués : bons.

  | Essai | Obtenu |
  | --- | --- |
  | Aucun Strata, démarrer Jarvis, une phrase à Qwen 4 | Strata lancé, réponse en 18 s, chargement compris. Pas de « Strata ne dit pas encore… » |
  | Strata tué juste avant une demande | Ollama répond, juste, en 193 s (mon Ollama d'essai n'a que la 2060). La phrase de relais, vue sur `f166708d`, n'a pas été regardée cette fois ; le relais est au journal |
  | Strata lancé à la main et chargé, puis Jarvis | Réponse en 5 s, 9 Go sur la 3080, **rien dans Ollama**. Jarvis fermé, ce Strata-là reste ouvert |

  - Le faux jeu et Ornith au Codeur, bons sur `f166708d`, n'ont pas été rejoués.
  - **Ça reste coupé tant que le réglage `strata` n'est pas allumé** : rien ne change dans la Live.
