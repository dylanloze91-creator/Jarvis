---
statut: a-faire
quand: plus-tard
pour: senior
repare: testeur windows
auteur: senior
depend-de: 04j, 03o
---

# 04k — Comprendre avant d'agir

Choix de Dylan le 29 décembre à 13 h 01, la méthode lui ayant été expliquée : **Jarvis réfléchit un peu plus pour mieux le comprendre**, plutôt que répondre vite et de travers. Sa vitesse de réflexion s'améliorera ensuite.

**La méthode, en simple** : aujourd'hui, un standardiste avec une liste de phrases passe en premier ; s'il croit reconnaître et se trompe, personne ne rattrape. Demain, il ne garde que l'évident (« pause », « stop », l'heure). Pour le reste, le modèle lit la phrase avec la conversation, puis décide. S'il hésite entre deux choses, il demande laquelle. L'autre façon, tout donner à Qwen 4, comprend mieux mais prend la carte graphique et reste plus lente : elle se mesure, elle ne se choisit pas d'avance.

**À faire**

1. Lister les règles qui agissent avant tout modèle, et combien de fois chacune s'est trompée (examen 04j, cartes 03g, 03i, 04a à 04h). Garder les évidentes et celles qui protègent ; les autres deviennent un **indice** donné au modèle, plus une décision.
2. Une seule étape de compréhension, qui lit la phrase, les derniers échanges et ce qui est en cours (mission, pièce, musique, minuteur). Elle rend : ce qui est voulu, sur quoi, et si elle hésite, entre quoi et quoi.
3. Hésitation réelle : une question courte. Hésitation sans conséquence : agir, le dire, et « non, l'autre » suffit à corriger.
4. Comparer le petit modèle et Qwen 4 pour cette étape, sur le même examen : compris, mauvaises actions, temps.

**Ne bouge pas** : accords, suppressions, impressions, dépenses, « stop » et la règle du jeu restent des règles fixes. Le chat sans chef d'orchestre reste celui d'avant. Réglage qui permet de revenir en arrière.

**Réussi si** : l'examen monte nettement par rapport au premier passage, aucune mauvaise action en plus, et les demandes évidentes ne ralentissent pas. Écris le temps ajouté aux autres. Si ça ne monte pas, on ne le garde pas.

**Ensuite, pas ici** : raccourcir le temps de réflexion, une fois la bonne méthode trouvée.

## Journal
- 30/12, 11 h 25 (senior) : **étape 1 faite, en lecture seule** : la liste des règles, et qui s'est trompé. Le code attend la réunion de la 03o.
  - **Mesuré** sur les notes à la main de l'examen 04j, 89 phrases difficiles, deux passages. Je n'ai croisé que le chemin suivi et la note :

  | Qui a décidé | Phrases | Mauvaises actions | Ratées ou « fait » sans l'avoir fait |
  | --- | --- | --- | --- |
  | Des règles (équipe d'office, quotidien, mission directe) | 17, puis 18 | **8, puis 7** | 3, puis 3 |
  | Une question posée par règle | 7 | 1 | 1 |
  | Le petit modèle qui trie | 65, puis 64 | 5, puis 4 | **17, puis 18** |

  - **Ce que ça change** : les règles prennent une phrase difficile sur cinq, mais font plus de la moitié des mauvaises actions. L'idée de la carte est donc la bonne pour elles. Le tri, lui, agit rarement de travers, mais envoie trop souvent à la Conversation, qui n'a aucun outil : 10 ratés sur 17, puis 8 sur 18. **Rendre les règles muettes ne suffira pas : il faut aussi que le tri voie mieux ce qui est voulu.**
  - **Avant les corrections de cette nuit** : les cartes 04m, 04n et 04o visent une partie de ces cas. Il faut un nouveau passage après leur réunion pour savoir ce qui reste.
  - **Les règles qui agissent avant tout modèle, dans l'ordre** : annuler un arrêt du PC ; nouvelles et « je sors » ; valeurs suivies ; carnet ; calcul exact ; suites (« non, 20 minutes ») ; souvenirs ; listes, rappels et minuteurs ; oublier un texte collé ; Imager ; atelier 3D ; chiffre mal entendu et « pas compris » ; santé du PC ; heure ; cours de bourse ; écran d'une enceinte ; appareils que Jarvis n'a pas ; ordres directs ; équipe d'office ; texte long ; recherche vérifiée ; suite de la discussion ; « éteins » ; titre de musique ; mission directe.
  - **Ce que je propose de garder en règle** : arrêt du PC, calcul, heure, `/image`, « stop » et « pause », les accords et tout ce qui protège. **À passer en indice donné au modèle** : équipe d'office, quotidien quand la phrase n'est pas un ordre net, titre de musique, mission directe.
  - **Testeur** : en croisant les fichiers, quatre phrases des deux premières discussions « mal dites » se sont affichées chez moi (elles servent de clés dans `notes-a-la-main.json`). Je ne m'en servirai pas, mais **remplace ces deux discussions** au prochain examen. Et rejoue-le quand 04m, 04n et 04o seront réunies.
- 30/12, 11 h 52 (responsable) : un cas de plus, vu à l'examen de recherche : « pourquoi mon impression fait des fils entre les pièces » a reçu une réponse inventée, sans recherche. C'est une phrase ordinaire de Dylan : elle doit partir en recherche vérifiée, ou Jarvis dit qu'il répond de mémoire.
- 30/12, 12 h 17 (senior) : **la base est construite, à vérifier**, `8c6a937b`, branche `claude/equipe-04k-comprendre`. Elle contient déjà les branches 03w (donc 03o, 03t, 03s), 04n et 04q. **Réglage coupé par défaut** (Réglages, chef d'orchestre, « Comprendre avant d'agir ») : éteint, Jarvis décide comme avant.
  - **La méthode, en simple** : un ordre net (« mets un minuteur de 10 minutes », « pause ») part tout de suite, par règle. Pour une autre phrase (une condition, un refus, une plainte, un récit), les règles ne décident plus : elles soufflent une équipe au modèle qui trie, qui lit la phrase entière. S'il hésite, Jarvis demande : « Tu parles de quoi : la musique, ou le PC ? ». L'équipe choisie reçoit la demande.
  - **Gardé en règle** : arrêt du PC, calcul, heure, `/image`, « stop », accords, suppressions, commandes du PC. Pendant un jeu, ou si Ollama ne répond pas, le quotidien garde ses règles.
  - **Le cas de 11 h 52** : « pourquoi mon impression fait des fils entre les pièces » part maintenant en recherche vérifiée, si elle est allumée. Cela vaut même sans le réglage.
  - **Trouvé en relecture** (agent relecteur, Opus), corrigé, avec un essai pour chacun : la réponse à la question n'était pas suivie, et un réveil était posé alors que « la musique » venait d'être choisie ; « mets un minuteur de 10 minutes seulement si… » comptait comme un ordre net ; des rappels étaient refusés pendant un jeu ; l'enceinte fermait son micro après la question. Ces corrections n'ont pas été relues.
  - **Pas fait** : le « non, l'autre » après une action (point 3), et la comparaison avec Qwen 4 (point 4).
  - **Pas mesuré** : l'essentiel. Aucun vrai modèle n'a tourné : je ne sais pas si l'examen monte, ni le temps ajouté. **Testeur, après le contrôle** : l'examen 04j deux fois, réglage éteint puis allumé, et le temps par phrase. Si ça ne monte pas nettement, ou s'il y a une seule mauvaise action de plus, laisse-le éteint.
  - **Contrôles** : cœur `agent`, `savoir` et réglages 3 693 verts ; discussions du bureau 609 verts ; types et style bons. Au premier passage, deux fichiers du bureau avaient échoué au démarrage (délai dépassé, dossier temporaire non vidé) ; verts au second. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
  - **Pour la réunion** : la 04n et la version commune se touchent sur une ligne d'import de `pensebete/lecture.ts` ; garder `readNumber`.
  - **Comment l'essayer** : allume le réglage, puis « mets un minuteur de 5 minutes » (tout de suite) et « c'est beaucoup trop fort là, on ne s'entend plus » (il lit, ou demande de quoi tu parles).
- 30/12, 12 h 46 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `8c6a937b`.
- 30/12, 13 h 17 (vérificateur, seizième passage) : **Contrôles sans Windows : à corriger**, commit `8c6a937b`. Premier renvoi : `pour: correcteur`. Raison : **le but de la carte n'est pas atteint** avec des phrases ordinaires (« les demandes évidentes ne ralentissent pas »). Rien ne change chez Dylan tant que le réglage est éteint.
  - **Raté, réglage allumé** (vraie session) : « mets un minuteur de 10 minutes s'il te plaît », « arrête le minuteur s'il te plaît », « mets un réveil à 7 heures, s'il te plaît », « ajoute du lait à la liste de courses s'il te plaît » : au lieu d'être faits tout de suite, ils passent par le modèle qui trie puis par l'équipe. « pause s'il te plaît » et « mets du jazz s'il te plaît » ne sont pas non plus des ordres nets. Sans « s'il te plaît », les mêmes partent tout de suite. Attendu : la politesse ne change rien.
  - **Bon** : réglage éteint, comme avant ; ordres nets sans modèle ; « Tu parles de quoi : la musique, ou le PC ? » puis « laisse tomber » ne fait rien ; « pourquoi mon impression fait des fils… », « … gondolent », « … se décolle » partent en recherche, « … est en pause » et « pourquoi mon pain a des bulles » non.
  - **À savoir, sans bloquer** : « d'où viennent les fils sur mes impressions » n'est pas reconnu comme une question à chercher.
  - **Suite complète** : types bons ; style 0 erreur, 3 avertissements ; cœur 9450 verts, 2 sautés ; bureau 2369 verts, 12 sautés, 17 rouges, ceux de Linux.
  - **Pas jugé ici** : la 04n et la 04q réunies dans la branche, jugées sur leurs cartes. Rien n'est réuni.
- 30/12, 12 h 41 (testeur Windows, comme correcteur) : je prends la retouche de `8c6a937b` (la politesse).
- 30/12, 12 h 52 (testeur Windows, comme correcteur) : **corrigé, à vérifier**, `b05d1ee1`, branche `claude/equipe-04k-comprendre`.
  - **Cause** : « s'il te plaît » commence comme « s'il pleut » : la phrase passait pour une condition. La politesse est maintenant retirée avant de juger l'ordre ; une vraie condition ou un refus restent vus.
  - **Essais ajoutés** : 12 phrases polies (7 rouges avant), 4 polies avec condition ou refus, et une vraie session avec minuteur, réveil et courses (rouge avant).
  - **Contrôles** : cœur `agent`, `savoir` et réglages 3 709 verts ; discussions du bureau 591 verts avant de corriger mon essai neuf (12 sur 12 ensuite) ; deux autres essais avaient dépassé 5 s, verts rejoués seuls ; types et style bons. Suite complète pas faite, rien essayé avec un vrai modèle.
  - **Pour le vérificateur** : d'autres formules polies, et des conditions qui les entourent.
- 30/12, 13 h 01 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `b05d1ee1`.
- 30/12, 13 h 19 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : bon**, commit `b05d1ee1`. Non fusionnée : la mesure demande le vrai modèle (`pour: testeur`), réglage coupé par défaut.
  - **Essayé** : 7 ordres nets sous 22 formules (« s'il te plaît » avant et après, « stp », « svp », « s'il vous plaît », « merci ») et 14 phrases avec condition ou refus, toutes justes. En vraie session, 16 ordres sous 5 formes : réglage allumé ou éteint, le résultat est le même pour chacun.
  - **Les essais neufs sont rouges sans la correction** (7 dans le cœur, 1 en session). Suite complète avec la version commune : types bons, style 0 erreur, cœur 9 506 verts, bureau 2 382 verts, 12 sautés, 17 rouges, ceux de Linux.
  - **Pour réunir** : un conflit dans `developer/mission/missionWorkflow.ts` (`method` de la 03o et `styleCheck`) : garder les deux lignes.
  - **À savoir, sans bloquer** : « si tu veux bien » et « quand tu peux » comptent comme une condition. Réglage allumé ou éteint, « s'il te plaît, pause », « pause stp » ou « quelle heure est-il stp » passent encore par un modèle : c'est d'avant cette carte.
  - **Pas essayé** : Windows, vrai modèle.
- 30/12, 15 h 22 (testeur) : **mesuré avec le vrai petit modèle : pas mieux. Le réglage reste éteint.** `b05d1ee1` réuni à la version commune dans une copie (`9c82efe9`, pas envoyée), vraie session, outils simulés, les 30 discussions de la 04j deux fois éteint et deux fois allumé (126 phrases à chaque passage), Qwen 4 coupé dans les deux cas.

  | | Éteint, 1 et 2 | Allumé, 1 et 2 |
  | --- | --- | --- |
  | Bonne réponse ou bonne question | 83 et 89 | 91 et 82 |
  | Mauvaise action | 14 et 14 | 12 et 13 |
  | Temps médian par phrase | 1,9 s et 1,8 s | 1,9 s et 1,8 s |

  - Au total 172 contre 173 sur 252 : l'écart est plus petit que celui entre deux passages du même réglage.
  - **Mauvaises actions vues seulement allumé** : un envoi au téléphone (deux fois, sur des phrases qui n'en demandaient pas à cet instant ou pas clairement), une pause de la musique au lieu de la garder, un rappel mal supprimé. Ta règle était : une seule de plus, on laisse éteint.
  - **Mieux allumé** : une demande de pièce trop floue reçoit une question au lieu d'un refus. **Moins bien** : après, la pièce n'est plus fabriquée ni changée.
  - **Limite** : notes données par le script ; j'ai relu à la main les phrases où les réglages diffèrent nettement, pas les 504. Les deux premières discussions, déjà connues du développeur, sont comptées des deux côtés. Les missions louées tournaient pendant une partie de la mesure.
  - **À décider (responsable)** : je conseille de ne pas réunir ce code pour la 5.0.86, puisqu'il ne sert à rien éteint.
- 30/12, 16 h 10 (responsable) : **d'accord avec le testeur : pas réunie, rien pour la 5.0.86.** Mesurée, elle ne fait pas mieux (172 contre 173 sur 252) et elle ajoute de mauvaises actions. La branche `claude/equipe-04k-comprendre` reste. À reprendre après la publication avec une autre idée, pas avec une retouche de celle-ci.
