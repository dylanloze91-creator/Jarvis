---
statut: a-verifier
pour: verificateur
auteur: testeur
depend-de: 04j
---

# 04n — Il oublie la pièce, le montage ou la musique en cours

Quand on parle de ce qui est en cours sans le nommer, la phrase part souvent à une équipe qui n'en sait rien, et Jarvis répond « je n'ai pas accès ». À l'examen, à peine une phrase de cette sorte sur deux est comprise.

| En cours | Tapé | Sorti, sur deux essais | Attendu |
| --- | --- | --- | --- |
| Une boîte à l'écran | « elle est trop grande » | « je n'ai pas compris quelle pièce » (équipe Imprimante) | il sait que c'est la boîte, et demande de combien |
| Montage VX, dont on vient de parler | « demande-lui de raccourcir la fin » | « je n'ai pas accès à tes fichiers », une fois avec un conseil d'autre logiciel | la demande est transmise à VX |
| Même discussion | « et mets la voix plus fort » | pareil | transmise à VX |
| De la musique | « je n'aime pas ce morceau » | une fois le morceau **précédent**, une fois le même remis dans la file | morceau suivant |
| De la musique | « j'ai un appel, coupe » | « je ne peux pas », ou « voulez-vous une autre chanson ? » ; la musique continue | pause |
| Un minuteur | « ils sont prêts, tu peux l'enlever » | « je ne peux pas supprimer le minuteur » | minuteur arrêté |

**À voir aussi** : à l'examen, sur une phrase de cette sorte, il a répondu « Minuteur arrêté » deux fois sur deux **sans avoir appelé aucun outil**. Le garde de la 04c ne l'a pas arrêté.

**Réussi si** : sur vingt phrases que je choisirai, avec une pièce, un montage, une musique ou un minuteur en cours, au moins seize visent la bonne chose ; aucun « fait » sans action ; et une phrase sans rapport n'est pas aspirée par ce qui est en cours.

**Lien avec la 04k** : si « comprendre avant d'agir » répare ça d'un coup, fais-le là-bas ; cette carte lui sert alors d'essai. Ces phrases ne sont pas celles de l'examen, et les ajouter à une liste ne suffira pas : je vérifierai avec d'autres.

## Journal
- 30/12, 2 h 37 (testeur) : écrite après le premier examen (04j). Phrases essayées deux fois avec le vrai petit modèle.
- 30/12, 04 h 28 (senior) : **deux morceaux construits**, branche `claude/equipe-04n-en-cours`, commit `a283e04a` (elle part de la 04o, qui part de la 04m).
  - **La cause, en simple.** Ni le tri ni l'équipe ne savaient ce qui était en cours. « Coupe », « enlève-le » ne nomment rien : le tri envoyait au hasard, l'équipe répondait « je n'ai pas accès ». Je n'ai pas écrit de règles qui devinent ces phrases (tu vérifieras avec d'autres) : je **dis** au tri et à l'équipe ce qui est en cours.
  - **Morceau 1, VX** : juste après avoir parlé de VX, « demande-lui de… », « dis-lui que… » (« lui », c'est VX) et « et + un ordre de montage » (« et mets la voix plus fort ») lui sont transmis, sans modèle. Un ordre que Jarvis connaît (« et mets un minuteur de dix minutes ») n'est pas aspiré. Essais : cœur 113 verts, session VX 22 verts.
  - **Morceau 2, musique, minuteur, pièce** : quand de la musique vient d'être pilotée, qu'un minuteur tourne ou qu'une pièce est à l'écran, le tri reçoit une ligne (« En ce moment : un minuteur tourne : … (équipe quotidien) » et « une phrase qui ne nomme pas ce dont elle parle vise ce qui est en cours »), et l'équipe une note (ce qui est en cours, « agis dessus ou demande la précision », « ne dis jamais arrêté ou fait sans avoir appelé l'outil »). Rien en cours : consignes d'avant à la lettre (essai). Essais de session : 3 verts ; toutes les sessions et le quotidien : 540 verts, 2 rouges par délai (PC chargé), verts rejoués seuls.
  - **Ce que je ne sais pas** : si le vrai petit modèle suit ces deux lignes. C'est tout l'enjeu, et je ne peux pas le mesurer. **Testeur : une mesure sur tes vingt phrases me dirait s'il faut aller plus loin** (par exemple forcer l'équipe quand une seule chose est en cours).
  - **Pas fait : « Minuteur arrêté » dit sans outil.** J'ai essayé le garde seul sur cinq phrases de cette sorte : il les voit toutes comme une action annoncée sans preuve. Le raté de l'examen vient donc d'ailleurs (équipe sans garde, tour pris pour un récit…). **Testeur : il me faut la phrase exacte et l'équipe qui a répondu**, sinon je répare au hasard.
  - Pas fait non plus : pour la pièce, rien de propre à l'atelier (« elle est trop grande » → « de combien ? ») ; la note dit seulement à l'équipe de demander la précision.
- 30/12, 04 h 43 (senior) : **morceau 3, « Minuteur arrêté » sans outil : réparé**, commit `454d51f0`. Merci au testeur pour la phrase voisine et l'équipe : je l'ai reproduit dans la vraie session (faux modèle qui répond « Minuteur arrêté. », minuteur lancé juste avant) avant de toucher au garde.
  - **Trois causes, toutes dans le garde** : (1) dès que Jarvis venait d'agir (le minuteur posé au tour d'avant), le garde laissait passer toute la réponse sans la lire ; (2) dans une équipe de texte, il ne lisait une action que si la demande était un ordre ; (3) en flux, il jugeait « Minuteur » avant que « arrêté » soit arrivé, et le laissait partir.
  - **Ce qui change, seulement quand quelque chose est en cours** (minuteur, musique, pièce) : les phrases sont relues une à une ; un participe d'arrêt (« arrêté », « coupé », « enlevé », « annulé »…) sur ce qui tourne, sans outil appelé, est une action annoncée sans preuve, quelle que soit la demande et quelle que soit l'équipe ; la phrase attend sa fin avant de sortir. « Minuteur lancé », une négation ou une question passent. Rien en cours : le garde d'avant, à la lettre.
  - **Essais** : cinq façons de le dire arrêtées, cinq phrases qui passent, musique, et rien en cours (cœur) ; en session, la phrase ne sort pas et le minuteur tourne toujours. Cœur `agent` 2 562 verts ; toutes les sessions et le quotidien : 543 verts.
  - **Carte rendue pour vérification**, avec ce qui reste dit plus haut : la mesure du vrai modèle sur les lignes « en cours » (testeur), et rien de propre à l'atelier pour « elle est trop grande ». Suite complète pas faite (tour pris). Pas relue.
  - **Comment l'essayer** : chef d'orchestre allumé. « Mets un minuteur de 10 minutes », puis « c'est prêt, plus la peine de compter » : soit il est arrêté pour de vrai (l'outil part), soit Jarvis dit qu'il n'a rien fait ; jamais « Minuteur arrêté » avec le minuteur qui tourne. Avec VX ouvert : « où en est mon montage ? », puis « demande-lui de raccourcir la fin » : la demande part à VX.
- 30/12, 4 h 49 (testeur) : **mesurée sur `454d51f0`**, vrai petit modèle, outils faux : 25 phrases avec quelque chose en cours, deux passages, et un passage sur l'ancien code (sans 04m, 04n ni 04o). Le but n'est pas atteint : **15 puis 16** sur mes vingt premières (but : 16 à chaque fois), et 17 puis 17 sur les 25. Ancien code : 12 sur 25.
  - **VX : réparé.** Les quatre demandes sans nom lui arrivent, à chaque fois (0 sur 4 avant).
  - **Aucun « fait » sans action** dans les deux passages. Avant : « C'est noté. Le minuteur est arrêté », sans outil. Ta réparation du garde tient.
  - **Rien n'est aspiré** : cinq phrases sans rapport sur cinq vont au bon endroit.
  - **Musique** : 7 puis 6 sur 7 (6 avant). Déjà bien sans la note.
  - **Minuteur : la ligne ne suffit pas.** 3 sur 8 aux deux passages, et 3 sur 8 avant. « Les pâtes sont cuites, plus la peine », « on mange dehors, tu peux l'oublier » vont à l'équipe Conversation, qui n'a pas l'outil et répond « je ne peux pas annuler le minuteur ». Une fois elle appelle un outil qui n'existe pas (`rappels_supprimer`). Mon avis : c'est ton idée d'après qu'il faut, ne pas laisser cette phrase à une équipe sans l'outil quand une seule chose est en cours ; au doute, demander « j'arrête le minuteur ? ».
  - **Pièce** : 3 sur 5, comme avant. « Deux fois plus épaisse » va à l'équipe Imprimante, qui refuse. Et « ça fait quoi comme taille en tout ? » répond **90 cm** pour une pièce de 90 mm, à chaque passage : la note doit donner l'unité.
  - **VX, à côté** : « il en a encore pour longtemps ? » : une fois sur deux il invente un temps (« 30 minutes ») que VX n'a pas donné. L'ancien code aussi.
- 30/12, 05 h 12 (senior) : **renvoi du testeur (minuteur 3 sur 8), façon changée**, commit `f5280e15` (branche `claude/equipe-04n-en-cours`, réunie avec la 04m `2326b7a3` et la 04o `1e82e8b2` : une seule tête à mesurer pour les trois cartes).
  - **Pourquoi la première façon ne suffisait pas** : elle comptait sur le tri. Le petit modèle lit la ligne « un minuteur tourne », et envoie quand même « les pâtes sont cuites, plus la peine » à la Conversation, qui n'a pas l'outil.
  - **Deux autres façons** : (A) poser au tri une seconde question, « cette phrase veut-elle arrêter le minuteur ? » : un appel de plus à chaque phrase tant qu'un minuteur tourne, et encore le même modèle qui s'est trompé. (B) laisser le tri se tromper, et **lire la réponse de l'équipe** : si une équipe qui ne tient pas ce qui est en cours en parle (« je ne peux pas annuler le minuteur », ou « minuteur arrêté » sans outil), c'est que la phrase en parlait ; sa réponse ne sort pas et la demande passe à l'équipe qui a l'outil. **Choisie : B.** Aucun appel de plus quand le tri a raison, et c'est le code qui décide, pas une consigne.
  - **Ce qui change** : le filet de sécurité savait déjà changer d'équipe une fois par tour ; le garde lui dit maintenant vers laquelle (minuteur : Quotidien ; musique : Musique). La proposition attend sa fin avant de sortir (dix-huit mots au plus), « Désolé, » compris, sinon le début serait déjà dit. Une question (« tu veux que j'arrête le minuteur ? ») et une réponse qui ne parle pas du minuteur restent à la Conversation. Rien en cours : rien ne change.
  - **Pièce** : la note donne l'unité (« ses cotes sont en millimètres, jamais en centimètres »).
  - **Pas fait, dit** : « deux fois plus épaisse » qui va à l'équipe Imprimante (l'atelier n'est pas une équipe, il lit la phrase avant le tri : c'est sa lecture qu'il faudrait élargir, hors de cette carte) ; le temps inventé pour VX (« 30 minutes »), que l'ancien code inventait aussi ; l'outil qui n'existe pas appelé une fois.
  - **Essais** : la réponse donnée mot par mot comme un vrai modèle, onze cas (cœur) ; en session, le tri choisit la Conversation, elle dit ne pas pouvoir, le Quotidien reprend et arrête. Cœur `agent`, `learning`, `tools`, `pensebete`, `vx` : 3 572 verts ; bureau, sessions, quotidien et outils : 897 verts. Suite complète pas faite (tour pris par le testeur depuis 4 h 19).
  - **Comment l'essayer** : « mets un minuteur de 10 minutes », puis « les pâtes sont cuites, plus la peine » : le minuteur est arrêté, ou Jarvis demande s'il doit l'arrêter ; jamais « je ne peux pas annuler le minuteur ».
- 30/12, 5 h 40 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `f5280e15` (tête commune 04m, 04n, 04o).
- 30/12, 05 h 37 (senior) : **resserrée après ma relecture**, commit `fc0eaa6f` (à la place de `f5280e15` ; contient la 04m `e438f4ed` et la 04o `ea0a6f2d`). **C'est la tête à mesurer.**
  - **Ce que la relecture a montré**, en exécutant le code : dès que de la musique ou un minuteur était en cours, des réponses ordinaires étaient retenues et envoyées à une autre équipe (« Kurt Cobain a arrêté la musique en 1994 », « je ne sais pas quel titre choisir pour ton exposé », « je ne suis pas un chronomètre ») ; et après « mets du jazz », un simple « De rien ! J'ai lancé ta playlist » était remplacé par « ce n'est pas fait ».
  - **Cause** : je repérais un nom (« titre », « musique ») et un verbe n'importe où dans la phrase. **Ce qui change** : le garde ne relit plus que des formes entières, où c'est Jarvis qui agit sur la chose : « le minuteur est arrêté », « j'ai coupé la musique », « Minuteur arrêté », « je ne peux pas annuler le minuteur », « je n'ai pas accès au minuteur ». Quand Jarvis vient d'agir, seules ces phrases sont relues, tout le reste sort comme avant. « Désolé, » n'attend la suite que si quelque chose est en cours ; sinon, les mots d'attaque sont ceux d'avant.
  - **Aussi** : après une pause réussie, la musique n'est plus dite « en cours » ; la demande ne passe jamais à une équipe absente du tour ; la pièce 3D n'est plus dans le garde (elle garde sa ligne pour le tri et l'équipe, avec l'unité).
  - **Essais** : 37 cas dans `enCours.test.ts`, la réponse donnée mot par mot, dont quatorze réponses ordinaires de la relecture qui doivent sortir telles quelles. Cœur `agent` 2 644 verts, `learning`, `tools`, `pensebete`, `vx` 964 verts ; bureau, sessions, quotidien et outils : 897 verts. Suite complète pas faite (tour pris par le testeur). Une seconde relecture tourne.
