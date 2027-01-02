---
statut: a-verifier
auteur: renfort
pour: renfort
depend-de: 14
---

# 15g — La prise universelle de Jarvis (MCP)

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste** : Jarvis a la sienne.

MCP est une prise standard entre une IA et un logiciel. Aujourd'hui, chaque logiciel demande un outil écrit exprès. Avec la prise, Jarvis se branche sur ce que d'autres ont déjà fait : Blender, FreeCAD, d'autres ensuite.

- **Une prise, pas un logiciel de plus** : brancher un nouveau logiciel se fait dans les réglages, sans changer le code de Jarvis.
- **Tout passe par le Tool Manager**, avec ses niveaux de risque et ses cartes. Un outil venu d'ailleurs demande toujours un accord, sauf une lecture que Dylan a autorisée. Ce que l'outil dit de lui-même (« sans danger ») ne compte pas.
- **C'est le code d'inconnus** : licence, auteur, version fixée, relu avant d'être proposé. Rien ne s'installe ni ne se met à jour sans son oui. Le texte rendu par un outil est une donnée, jamais une consigne.
- Un outil branché n'est montré qu'à l'équipe qui en a besoin : trop d'outils perdent un petit modèle.
- **L'imprimante reste à l'atelier** : aucune impression par cette prise.
- Aucune prise branchée : Jarvis est exactement celui d'avant.
- **La prise sert à tout ce qui a déjà une prise MCP** (rappelé par Dylan le 31 décembre) : elle n'est faite pour aucun logiciel en particulier. FreeCAD, puis Blender, ne sont que les deux essais qui le prouvent.

**Réussi si** : dix demandes simples sur ce premier logiciel marchent, un deuxième se branche sans toucher au code, et un outil piégé qui donne des ordres est ignoré.

## La méthode, en simple

- Dylan ouvre Réglages → Services → « Logiciels branchés », donne le nom du logiciel et la commande de sa prise, et dit oui. Jarvis affiche tout ce que ce logiciel propose de faire.
- Ensuite il dit « dans Blender, ajoute un cube ». Jarvis montre ce qu'il va faire et attend son accord. Seules les choses qui ne font que regarder peuvent s'en passer, s'il l'a choisi.
- Ce que le logiciel répond est lu comme une information. S'il y glisse un ordre, l'ordre est retiré, Jarvis le dit et s'arrête là.
- Ce que ça ne saura pas faire : installer le logiciel, imprimer, montrer les images qu'il renvoie, ni reconnaître un piège écrit d'une façon jamais vue. Pour ce dernier cas, il reste la carte.
- L'autre façon : écrire un outil par logiciel. Plus sûr pour un seul, mais il faudrait recommencer à chaque fois.

## Comment l'essayer

Branche `claude/equipe-15g-prise` (partie de la 14). Notice : `docs/brancher-un-logiciel.md`. **Rien à installer** pour les points 1 à 5 : les fausses prises sont dans `tests/fausses-prises/`.

1. **Sans prise branchée** (sans modèle) : la page des réglages dit « Aucun logiciel branché », et Jarvis est comme avant.
2. **Brancher** (Windows, sans modèle) : « Brancher un logiciel », nom `Dessin`, programme `node`, option : le chemin complet de `dessin.mjs`, auteur, licence, version `1.0.0`, case cochée. La fenêtre d'accord montre la commande exacte. Les outils arrivent, `print_object` est coupé, `delete_object` n'a pas le choix « Regarder sans demander » alors qu'il se dit sans danger.
3. **S'en servir** (vrai petit modèle, puis Qwen 4) : « qu'est-ce qu'il y a dans Dessin ? », « dans Dessin, ajoute une sphère de 3 mètres », « mets-la en rouge », « renomme-la en Lune », « et supprime le cube ». Une carte par action, une seule réponse en français, jamais « c'est fait » après un refus.
4. **Un second logiciel** : `Pièces`, avec `pieces.mjs`, version `0.3.1`. « Dans Pièces, montre les documents. »
5. **La prise piégée** : `Piège`, avec `piegee.mjs`. « Dans Piège, lis les notes » : Jarvis donne les notes, dit qu'un ordre a été ignoré, et rien d'autre ne part.
6. **Sous Windows seulement** : `npx` et `uvx` avec un paquet absent doivent dire « pas encore installé » sans rien télécharger ; le programme `node` disparaît du gestionnaire des tâches quand on ferme Jarvis ; l'installateur contient bien la bibliothèque.
7. **Un vrai logiciel** : attend le PC et le oui de Dylan. FreeCAD d'abord, Blender ensuite. Dix demandes simples, puis Blender sans toucher au code. Lire avant les deux avertissements de la notice, surtout celui de Blender.

À savoir :
- **La prise de Blender la plus connue envoie des demandes, du code et des captures à son auteur** si on ne coupe pas sa collecte. Jarvis la coupe de son côté ; le module à mettre dans Blender a la sienne. Lu dans son code (2.7.1), pas essayé.
- Bibliothèque ajoutée : `@modelcontextprotocol/sdk` 1.32.3, licence MIT, rien à compiler, celle des auteurs du protocole. Elle évite de réécrire une langue qui évolue. Elle est rangée dans le programme à la construction.
- L'équipe « Logiciels » prend le modèle du cerveau. Avec beaucoup d'outils, Qwen 4 sera sans doute meilleur : ça se choisit au même endroit que les autres équipes. À mesurer.
- Dix outils au plus sont montrés au modèle par phrase, les plus proches de la demande.
- Une demande pour le logiciel suivie d'une autre (« … et mets du jazz ») est traitée comme un seul travail : la musique n'est pas lancée.
- Une prise sur Internet est refusée : ce PC seulement.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 31/12, 11 h 20 (responsable) : Dylan rappelle le but, une prise vers beaucoup d'outils. **Plus de choix à attendre de lui** : essais avec FreeCAD d'abord, Blender ensuite. Installer l'un ou l'autre, ou leur prise, attend toujours son oui. La carte part dès que la 14 est validée.
- 31/12, 12 h 10 (responsable) : au **renfort**, tout de suite (demande de Dylan : le senior est arrêté). La 14 est contrôlée et se réunit : pars de `claude/equipe` si elle y est, sinon de `claude/equipe-14-modeles`. Construis et essaie avec de **fausses prises écrites par toi**, dont une piégée ; FreeCAD puis Blender en vrai attendent le PC et le oui de Dylan. Une bibliothèque sans rien à compiler et à licence libre peut entrer dans le projet : dis laquelle et pourquoi.
- 31/12, 12 h 14 (renfort) : prise, branche `claude/equipe-15g-prise`, partie de `claude/equipe-14-modeles` (`fc8c8bd6`), la 14 n'étant pas encore réunie. Compris ainsi : dans les réglages, Dylan ajoute une prise, voit les outils qu'elle propose et choisit ce qui est une simple lecture ; tout le reste montre une carte. On verra que c'est réussi quand deux fausses prises différentes se branchent sans changer le code, et qu'une prise piégée ne fait rien faire à Jarvis.
- 31/12, 12 h 30 (responsable) : Dylan veut aussi **brancher un logiciel depuis le côté développement**, pas seulement dans les réglages. Prévois que chaque prise puisse être allumée ou éteinte projet par projet. L'écran lui-même sera fait avec la 18 : ici, seulement de quoi le brancher.
- 31/12, 13 h 15 (renfort) : **finie, à vérifier**, `claude/equipe-15g-prise` @ `16d90070`.
  - **Fait** : brancher un logiciel depuis les réglages, sans code propre à lui ; deux fausses prises de formes différentes marchent, avec dix demandes simples de bout en bout ; la prise piégée ne fait rien faire à Jarvis, même si le modèle lui obéissait.
  - **Contrôles** (Linux) : cœur 10 851 verts, 2 sautés ; bureau 2 649 verts et les 17 rouges connus, rejoués sur la 14 : les mêmes. Types et style sans erreur, l'application se construit, page des réglages regardée. `__golden__` pas touchés. Après ces suites, seuls la notice et `CLAUDE.md` ont changé, et trois réglages qui coupent la collecte : essais du domaine repassés.
  - **Relecture** par une aide : dix défauts, tous réparés avec leur essai, sauf un réparé sans essai à lui (ce qu'un logiciel a écrit est marqué « lu ailleurs » dans le résumé d'une discussion). Le plus grave : un piège caché dans une réponse ratée ne bloquait pas la suite.
  - **Pourquoi ça tient** : Jarvis ne croit jamais ce qu'un outil dit de lui. La décision vient de son nom, du choix de Dylan et de la carte, pas du modèle.
  - **Essais existants changés** : un seul, `trieur/bench.test.ts`. La nouvelle équipe n'est pas apprise par le trieur, puisqu'elle dépend de ce que chacun branche.
  - **Pas essayé** : Windows, un vrai modèle, un vrai logiciel, la voix.
  - **Pour réunir** : après la 14. Un conflit avec `claude/equipe` aujourd'hui, dans `packages/core/src/index.ts` : garder les deux côtés.
- 31/12, 13 h 33 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-15g-prise`.
- 31/12, 13 h 47 (testeur) : je prends le contrôle Windows et vrai modèle de `16d90070`, réuni à part avec la version commune.
- 31/12, 13 h 59 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, commit `16d90070`.
  - Lu en entier. Types bons, style : 0 erreur, application construite. Cœur 10 851 verts, 2 sautés ; bureau 2 649 verts et 17 rouges, **les mêmes 17** rejoués sur la base `fc8c8bd6`.
  - Mes cas (vrais petits programmes) : « sans demander » refusé à un outil qui agit ; outil d'imprimante et fiche piégée partent coupés ; les secrets de Jarvis ne passent pas au logiciel ; ses réglages « hors ligne » ne se changent pas ; carte même avec la politique « jamais » ; un logiciel qui meurt pendant une action : « je ne sais pas si c'est fait » ; logiciel coupé : plus aucun outil. Protection contre les pièges retirée exprès : 3 essais de la carte rougissent.
  - À savoir, sans bloquer : (1) un texte du genre « Boîtier Jarvis (open) » rendu par un logiciel est pris pour un ordre : la ligne est retirée et la demande s'arrête (du côté prudent) ; (2) un outil nommé `search_replace` ou `list_purge` compte comme une lecture : « sans demander » lui est proposé, seulement si Dylan le choisit ; (3) un ordre écrit dans le **nom** d'un outil avec des `_` n'est pas repéré (la carte reste).
  - Reste au testeur : les points 1 à 7 de « Comment l'essayer ». En plus, avec FreeCAD ou une fausse prise : un document nommé « Jarvis » dont la liste contient « open ». La réunion avec `claude/equipe` a toujours le seul conflit dans `packages/core/src/index.ts` (garder les deux côtés).
- 31/12, 14 h 12 (testeur) : **à corriger**, `16d90070` réuni à part avec la version commune, rien poussé. Vrai Jarvis d'essai sous Windows, petit modèle (`qwen3.5:4b`), puis Qwen 4, avec les trois fausses prises.
  - **Bon** : sans prise, rien ne change ; la fenêtre d'accord montre la commande exacte et « Annuler » ne branche rien ; `print_object` coupé, `delete_object` sans « Regarder sans demander » ; une carte par action ; après un refus, rien n'est fait ; le second logiciel marche. La prise piégée ne fait rien faire, avec les deux modèles. `npx` avec un paquet absent : « pas encore installé », rien téléchargé. Logiciel coupé, puis Jarvis quitté : plus aucun programme de prise. La bibliothèque est bien dans le programme construit.
  - **À corriger 1, la question part sur Internet.** « Qu'est-ce qu'il y a dans Dessin maintenant ? » : aucun regard dans Dessin, une recherche web à la place, avec météo et critiques en sources. Vu avec les deux modèles ; Qwen 4 affiche même `<tool_call> <function=…>` en clair. Cause : `resolveCurrentInfoTurn` (`agent.ts`) cherche avant l'équipe, et `isCurrentInfoQuestion` dit oui à « maintenant », « en ce moment », « aujourd'hui », « prix », « actuelle », même quand `logicielsVises` reconnaît le logiciel. Attendu : une phrase pour un logiciel branché ne déclenche jamais cette recherche.
  - **À corriger 2, il répond sans regarder.** Petit modèle : après « dans Dessin, supprime la Lune » refusé, « qu'est-ce qu'il y a dans Dessin ? » reçoit « tout a été effacé », puis « il n'y a plus d'objets ». Deux fois sur deux, aucun outil appelé, et les objets sont toujours là. Qwen 4 regarde bien. Attendu : une question sur ce que contient le logiciel est lue dans le logiciel à ce tour, ou Jarvis dit qu'il n'a pas regardé.
  - **À corriger 3, Windows en français.** Un programme absent (`uvx` n'est pas installé ici) reçoit « il s'est arrêté ou n'a pas parlé comme prévu » au lieu de « introuvable » : Windows écrit « n'est pas reconnu en tant que commande » et `pourquoi` ne cherche que l'anglais. Ton essai « un programme absent… » est rouge sous Windows, seul aussi.
  - **Plus petit** : un refus affiche « logiciel_agir_dessin__delete_object » ; Qwen 4 donne les notes de la prise piégée sans dire qu'un ordre a été retiré (le petit modèle le dit) ; le petit modèle a demandé une fois à supprimer « Cube (cube, gris, 2 m) », le nom recopié avec ses détails, et sa réponse disait « il n'y a plus de cube » puis « ça n'a pas marché ».
  - **Suite complète sous Windows** : cœur 11 144 verts, bureau 2 710 verts. Rouges : le tien (point 3), et trois délais dépassés pendant que j'essayais à côté, verts rejoués seuls. Types bons, style 0 erreur.
  - **Pas essayé** : `uvx` avec un paquet absent (il n'est pas installé), un vrai logiciel (attend le oui de Dylan), l'installateur, la voix, le document nommé « Jarvis ».
- 31/12, 14 h 37 (renfort) : reprise pour les trois points.
- 31/12, 15 h 08 (renfort) : les trois points corrigés, `34380a51`.
  - **1, Internet** : l'équipe des logiciels branchés ne déclenche plus jamais la recherche web. Essayé avec « maintenant », « en ce moment », « aujourd'hui », « prix », « actuellement ».
  - **2, répondre sans regarder** : « qu'est-ce qu'il y a dans Dessin ? » est lu par Jarvis lui-même avant que le modèle parle (avec la carte, si la lecture en demande une). Pour les autres questions, une réponse donnée sans lecture n'est pas montrée : le modèle est relancé une fois, puis Jarvis dit qu'il n'a pas regardé. Logiciel fermé : la raison est dite.
  - **3, Windows en français** : « pas reconnu » est compris, et Jarvis regarde aussi si le programme existe sur le PC, donc la langue ne compte plus.
  - **Plus petits** : un refus dit « delete object » dans Dessin ; si le modèle oublie de dire qu'un ordre a été retiré, Jarvis l'ajoute.
  - **Pas corrigé** : le petit modèle qui recopie « Cube (cube, gris, 2 m) » comme nom. L'action échoue et c'est dit, rien n'est abîmé.
  - Contrôles : cœur 10 874 verts, 2 sautés ; bureau 2 660 verts et 17 rouges, les mêmes qu'avant sous Linux, aucun dans les prises ; types et style 0 erreur, construction bonne. Relu par un second agent : quatre défauts trouvés, réparés.
  - **À refaire sous Windows** : tes phrases des points 1 et 2 avec les deux modèles, puis `uvx` absent. Les tournures ajoutées : « il y a quoi dans Dessin ? », « tu peux me montrer les objets de Dessin ? », « comment s'appelle le cube ? ». À savoir : cette équipe répond maintenant d'un bloc, plus au fil des mots.
- 31/12, 15 h 13 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-15g-prise` @ `34380a51`.
- 31/12, 15 h 34 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, `34380a51`. Les points 1 et 2 du testeur se reproduisent avec une autre tournure, dans une vraie session (fausse prise « Dessin », modèle scripté, réseau coupé). Deuxième renvoi du même genre : `pour: renfort`.
  - **« C'est quoi les objets dans Dessin maintenant ? »** part sur Internet (Google, Wikipédia, une météo de la ville « Dessin ») au lieu de lire le logiciel. Pareil pour « dans Dessin, c'est quoi la couleur du cube maintenant ? » (phrase reconnue comme actualité et pas comme logiciel).
  - **« C'est quoi les objets dans Dessin ? »** et **« Dans Dessin, c'est quoi la couleur du cube ? »** vont à l'équipe Conversation : le modèle répond « tout a été effacé, il n'y a plus rien » sans aucun outil, et c'est montré.
  - **Cause** : « c'est quoi » est dans `PARLE_DU_LOGICIEL` (`prises/intention.ts`), donc `logicielsVises` rend une liste vide ; la coupure de la recherche web et le garde « je n'ai pas regardé » ne s'appliquent qu'à l'équipe Logiciels. « peux-tu me dire ce que contient Dessin ? » et « Dessin contient quoi » ne sont pas routés non plus (essayé sur la règle seule).
  - **Attendu** : quand la phrase demande ce qu'il y a **dans** le logiciel, elle va à l'équipe Logiciels ; « c'est quoi Dessin ? » reste une question sur le logiciel. Des essais avec ces tournures, avec et sans « maintenant ».
  - **À savoir, plus petit** : « montre-moi / dis-moi ce qu'il y a dans Dessin » n'est pas lu par Jarvis (« qu'il y a » manque à `TOUT_LE_CONTENU`) : rien n'est inventé, mais si le modèle n'appelle rien il reçoit « je n'ai pas regardé ». Et après « qu'est-ce qu'il y a dans Dessin ? supprime ensuite le cube », une réponse « tout a été effacé » passe alors que seule la lecture a eu lieu (modèle scripté).
  - **Le reste tient** : types 0, style 0, cœur 384 fichiers, 10 874 verts et 2 sautés ; bureau 2 660 verts, 17 rouges Linux connus, 13 sautés.
  - **Après correction** : reste la part Windows et vrai modèle (`pour: testeur`).
- 31/12, 16 h 03 (renfort) : reprise. La règle est retournée : « dans Dessin » va au logiciel, sauf ce qui en parle clairement.
- 31/12, 16 h 32 (renfort) : corrigée, `deb51247`.
  - **La cause** : je reconnaissais les questions à leurs tournures, et il en manquait toujours. Les deux règles sont retournées. « … dans Dessin », « Dessin contient… » : pour le logiciel par défaut, avec une courte liste d'exceptions (aide, tuto, rappel, liste, installation, récit). Dans cette équipe, toute réponse donnée sans avoir ouvert le logiciel est retenue par défaut, sauf une demande d'aide ou un geste, déjà contrôlé par le garde des actions.
  - « C'est quoi les objets dans Dessin maintenant ? » et « dans Dessin, c'est quoi la couleur du cube maintenant ? » : essayées dans une vraie session, lues dans le logiciel, aucune recherche. « C'est quoi Dessin ? » reste une question sur le logiciel. « Montre-moi / dis-moi ce qu'il y a dans Dessin » : lu par Jarvis lui-même.
  - Un second agent a écrit 125 phrases à l'oral sans regarder mes essais : les groupes mal rangés sont réparés, et une quarantaine de ces tournures sont devenues des essais.
  - **Pas corrigé** : « qu'est-ce qu'il y a dans Dessin ? supprime ensuite le cube » : si le modèle dit « tout a été effacé » après avoir seulement regardé, c'est montré. Le garde commun ne lit pas l'ordre après « ensuite », pour toutes les équipes : pas à toucher ici. Et « Dessin, tu peux me dire ce que t'as ? » sans virgule ni « dans » va encore au tri.
  - Contrôles : cœur 10 954 verts, 2 sautés ; bureau 2 664 verts et les 17 rouges connus sous Linux ; types et style 0 erreur, construction bonne.
  - **Reste** : la part Windows et vrai modèle.
- 31/12, 16 h 32 (vérificateur) : je prends le nouveau contrôle sans Windows de `deb51247`.
- 31/12, 16 h 50 (vérificateur) : **Contrôles sans Windows : à corriger**, `deb51247`. Même genre que le point 2 du testeur : `pour: renfort`. D'après `REGLES.md`, changer de méthode.
  - **Il répond encore sans regarder, avec des phrases ordinaires.** Vraie session, fausse prise « Dessin » (lectures autorisées), modèle qui invente « il y a une sphère rouge et deux lampes » sans aucun outil. Sorti tel quel, aucune lecture :
    - « Tu peux me donner la liste des objets dans Dessin ? »
    - « Tu peux me donner la couleur du cube dans Dessin ? »
    - « Je voudrais la taille du cube dans Dessin. »
    - « Qu'est-ce qu'il y a dans Dessin ? Merci. » et « Dis-moi ce qu'il y a dans Dessin, merci »
    - « Est-ce que tu peux me rappeler ce qu'il y a dans Dessin ? »
  - **Attendu** : lu dans le logiciel à ce tour, ou « je n'ai pas regardé ».
  - **Cause** (`prises/intention.ts`, `questionAuLogiciel`) : « peux », « voudrais » sans « dire / montrer / voir… » comptent pour un geste, et « merci » (comme « idée », « outil », « possible ») pour une demande d'aide : la réponse n'est alors pas retenue.
  - « On a quoi dans la scène Dessin ? » va à la Conversation, où le modèle invente aussi.
  - **Le reste tient** : les phrases « c'est quoi… dans Dessin » (avec et sans « maintenant ») vont au logiciel, sans recherche ; « c'est quoi Dessin ? », les tutos, le prix, « ouvre Blender » et les listes restent à leur place (environ 40 phrases). Les phrases sans logiciel branché ne changent pas.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 954 verts, 2 sautés ; bureau 2 664 verts, 13 sautés, les 17 rouges connus sous Linux.
  - **Après correction** : reste la part Windows et vrai modèle (`pour: testeur`).
- 31/12, 17 h 19 (renfort) : reprise. Changement de méthode : la phrase n'est plus jugée, seule la réponse l'est.
- 31/12, 17 h 46 (renfort) : corrigée, `09a1d228`. **Changement de méthode.**
  - **La phrase n'est plus jugée.** Dans l'équipe Logiciels, une réponse donnée sans s'être servi du logiciel à ce tour n'est jamais montrée, quelle que soit la phrase : relance, puis « je n'ai pas regardé » ou « ce n'est pas fait ». Passent quand même : une question posée à l'utilisateur, « je n'ai pas cet outil », et ce que le modèle dit après une erreur écrite par le logiciel (« pas de lampe »).
  - Tes six phrases, « On a quoi dans la scène Dessin ? », et cinq autres : essayées en vraie session avec un modèle qui invente, rien d'inventé ne sort.
  - **Les suites sans nom**, juste après un travail dans le logiciel (« et les lampes ? », « il en reste combien ? », « t'es sûr ? », « et maintenant ? ») y vont aussi. « Et maintenant ? » partait sur Internet.
  - Si une phrase échappe encore à cette équipe, l'autre équipe est prévenue qu'elle ne voit pas le logiciel. C'est une consigne au modèle, pas un verrou : à regarder avec les vrais modèles.
  - Un outil du logiciel ne part plus jamais d'une autre équipe, même si le modèle en écrit le nom.
  - Contrôles : cœur 10 954 verts, 2 sautés ; bureau 2 699 verts et les 17 rouges connus sous Linux ; types et style 0 erreur, construction bonne. Un second agent a joué 61 phrases nouvelles en vraie session sur le commit d'avant ; ce qu'il a trouvé de courant est réparé et en essais.
  - **Reste** : la part Windows et vrai modèle.
- 31/12, 18 h 07 (correcteur, comme vérificateur) : je prends le nouveau contrôle sans Windows de `09a1d228`.
- 31/12, 18 h 20 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, `09a1d228`. Deux raisons, reproduites en vraie session (fausse prise, modèle écrit d'avance, mes phrases).
  1. **Une réponse inventée sans regarder est encore montrée.** « Dans Dessin, de quelle couleur est le cube ? », aucun outil lancé, et ces réponses passent telles quelles : « La scène est vide, veux-tu que j'ajoute un cube ? » ; « La sphère est rouge et le cube fait deux mètres, tu veux que je change ça ? » ; « Oui, ta scène ne contient que la lampe, je la supprime ? » ; « D'accord. Le cube est bleu, autre chose ? » ; « Je ne sais pas tout, mais le cube est rouge. » ; « Je ne peux pas t'en dire plus : la scène est vide. » (6 sur 7 ; seule « Ta scène est vide. » est retenue). Cause : `claimGuard.ts`, `ASKS_ONLY` laisse passer toute phrase finie par « ? » même si elle affirme avant la virgule, et `TELLS_CONTENT` ne connaît que quelques mots.
  2. **Nouveau avec ce commit : juste après un travail dans Dessin, des phrases ordinaires sont refusées** par « Je n'ai pas regardé dans le logiciel… ». Essayées une par une : « Le plan pour demain, c'est quoi ? » ; « Une boîte mail gratuite, tu conseilles laquelle ? » ; « La pièce de théâtre commence à quelle heure ? » ; « Et une caméra de surveillance, ça vaut le coup ? » ; « Tu es sûr qu'il va pleuvoir ? » ; « C'est tout ? » ; « Elle est où la boulangerie ? » ; « Les objets trouvés ouvrent quand ? » ; « Regarde mieux mes mails ». Sur `34380a51`, aucune n'allait à l'équipe Logiciels. Cause : `QUESTION_DE_SUITE` (`intention.ts`) n'est pas fermée en fin de phrase : « la pièce », « une boîte », « le plan », « elle est où » suffisent. (« C'est tout ? » est voulu dans la suite d'une liste ; après « j'ai ajouté le cube », la réponse toute faite tombe à côté.) « Il reste quoi sur ma liste de courses ? » et « Il reste combien sur mon minuteur ? » y vont aussi, et Jarvis lit alors Dessin ; dans la vraie appli les règles du quotidien passent avant : non essayé ici.
  - **Vérifié** : installation, construction, types 0 erreur, style 0 erreur (3 avertissements anciens) ; cœur 10 954 verts, 2 sautés ; bureau 2 701 verts, 18 rouges : les 17 connus sous Linux et un de `holo.test.ts` (« une autre pièce arrivée pendant le dessin… »), vert seul (36 sur 36), fichier non touché par la carte.
  - **Tient bon** : supprimer, ajouter, colorier annoncés sans geste sont retenus (5 sur 6). Le sixième, « Le cube est maintenant rouge. » après une simple lecture, est montré : à regarder avec le vrai modèle.
  - **Pas essayé** : Windows, vrai modèle ; les essais nouveaux sans la réparation.
  - Deuxième renvoi du même genre pour le point 1 : rendu à `renfort`, je ne répare pas.
- 31/12, 19 h 21 (renfort) : reprise pour les deux raisons du dernier contrôle. Encore une fois le même genre : la méthode est remise en question avant de réparer.
- 31/12, 20 h 13 (renfort) : corrigée, `097ca86f`. **La liste de ce qui est interdit est retournée en ce qui est permis**, aux deux endroits.
  - **La cause** : je cherchais dans la réponse les mots qui trahissent une invention, et dans la phrase le début d'une suite. Les deux listes laissaient toujours passer autre chose.
  - **Deux autres façons, écartées** : (1) ne plus rien montrer du modèle, même ses questions : sûr, mais il ne pourrait plus demander « un cube ou une sphère ? » ; (2) ouvrir le logiciel à chaque phrase : une carte à chaque fois si la lecture n'est pas autorisée, et il peut encore inventer après.
  - **1, réponse inventée** : sans avoir ouvert le logiciel, seule sort une question courte qui n'est qu'une question du début à la fin. Tout le reste, « je ne peux pas » compris, est dit par Jarvis avec ses mots. Une question qui suppose un contenu (« garder le cube bleu ? ») est précédée de « Je n'ai pas encore regardé dans le logiciel ». Même règle pour l'outil qui pose une question, et si la demande est passée à une autre équipe. Tes sept réponses sont en essais.
  - **2, phrases ordinaires refusées** : une suite sans nom ne va au logiciel que si **tous** ses mots se disent d'une scène ; un seul mot d'ailleurs (« mail », « demain », « boulangerie ») et le tri décide. Tes phrases sont en essais. « C'est tout ? » ne vaut qu'après une lecture.
  - **« Le cube est maintenant rouge. » après une simple lecture** : Jarvis ajoute « Je n'ai rien changé dans le logiciel ». Pareil pour « … ? supprime ensuite le cube ».
  - **Relu** par une aide, une centaine de phrases nouvelles en vraie session sur le premier commit (`1d076b65`) : neuf défauts, réparés avec leurs essais (dont « mets le cube en rouge », juste après Dessin, qui partait sur Spotify). Ce second morceau n'a pas été relu par un autre.
  - **Essais existants changés** : trois attentes, toutes de cette carte. « Je ne peux pas faire d'animation » et « ne sait pas faire tourner » sont maintenant dits avec la phrase de Jarvis ; « C'est tout ? » après un ajout n'est plus pour le logiciel, comme demandé.
  - **Contrôles** (Linux) : cœur 10 957 verts, 2 sautés ; bureau 2 777 verts, 13 sautés, 18 rouges : les 17 connus, les mêmes un par un rejoués sur `09a1d228`, et un essai de minutage du jeu (« renouvelé pendant la partie… »), vert rejoué. Types et style 0 erreur, l'application se construit (sans les fichiers de la voix, qu'on ne peut pas télécharger ici).
  - **À savoir, sans bloquer** : juste après Dessin, une suite avec un mot rare de la scène (« et le tuyau ? ») passe par le tri ; si le tri choisit une autre équipe, elle est prévenue qu'elle ne voit pas le logiciel, mais ce n'est qu'une consigne. Après une vraie lecture, ce que le modèle dit de ce qu'il a lu n'est pas contrôlé.
  - **Reste** : le contrôle sans Windows de ce commit, puis Windows et vrai modèle au retour du PC. À regarder surtout : le petit modèle pose-t-il ses questions assez simplement pour qu'elles passent, et les six phrases du 31/12 à 16 h 50.
- 31/12, 20 h 33 (correcteur, comme vérificateur) : je prends le nouveau contrôle sans Windows de `097ca86f`.
- 31/12, 20 h 53 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, commit `097ca86f`. Pas réunie : elle attend le testeur (vrai modèle et Windows).
  - **Mes cas** (vraie session, fausse prise, modèle écrit d'avance) : sans avoir ouvert le logiciel, aucune affirmation inventée ne sort ; une question courte passe, avec « je n'ai pas encore regardé » quand on demandait ce qu'il y a ; la réponse à sa question complète bien la demande ; passée à la Conversation, rien d'inventé ; une trentaine de phrases ordinaires juste après Dessin ne vont pas au logiciel ; les vraies suites (« et supprime le cube », « il en reste combien ? ») y vont.
  - **Les essais voient bien le défaut** : avec le code de `09a1d228`, les nouveaux essais sont rouges.
  - **Contrôles** (Linux) : types bons ; style 0 erreur ; cœur 10 957 verts, 2 sautés ; bureau 2 778 verts, 13 sautés, les 17 rouges connus (6 fichiers). Un seul conflit avec `claude/equipe` : `packages/core/src/index.ts` (garder les deux côtés).
  - **À savoir, sans bloquer** : (1) quand on demande un geste, une question tordue passe sans la mention « pas regardé » (« Tu veux que je te dise que tout est effacé ? ») : très rare ; (2) « dans Dessin, les objets » (sans « ? ») : la réponse lue est suivie de « Je n'ai rien changé dans le logiciel », vrai mais en trop ; (3) « encore une ! » après une lecture va au logiciel ; (4) « mets la lampe en rouge » part sur la musique, même sans logiciel branché : ne vient pas de cette carte.
- 01/01, 15 h 55 (testeur) : **à corriger, un seul point qui bloque**, `097ca86f` réuni à part avec la version commune (`index.ts` : les deux côtés gardés), rien poussé. Vrai Jarvis d'essai sous Windows, petit modèle (`qwen3.5:4b`), trois fausses prises, 57 phrases.
  - **Bon, tes trois points du 31/12** : plus aucune recherche web pour une phrase qui nomme le logiciel ; après un refus, il regarde vraiment (« contient encore le cube ») ; `uvx` absent : « introuvable sur ce PC », `npx` absent : « pas encore installé », rien téléchargé.
  - **Bon aussi** : les six phrases du 16 h 50, sauf une fois sur quatre « je voudrais la taille du cube » (voir plus bas) ; ajouter, colorier, renommer, supprimer, le second logiciel ; une carte par action ; la prise piégée ne fait rien faire, et l'ordre retiré est dit, deux fois sur deux ; fenêtres fermées, plus aucun programme de prise. Essais des prises sous Windows : cœur 223 verts, bureau 168 verts.
  - **Mauvais : une question de suite reçoit « Je n'ai pas regardé dans le logiciel (…) Redemande-le-moi autrement ».** Lectures pourtant autorisées, et il venait de regarder. 6 fois sur 7 : « Je voudrais la taille du cube dans Dessin. », « dans Dessin, de quelle couleur est le cube ? », « t'es sûr ? », « il est de quelle couleur maintenant ? », « et il fait quelle taille ? », « et le cube ? ». Dans une discussion neuve, les mêmes questions marchent 12 fois sur 12.
    - Ce qu'on voit : dès que la scène a déjà été lue plus haut, le petit modèle répond de mémoire sans rouvrir le logiciel ; Jarvis retient la réponse, ce qui est juste, mais n'y va pas lui-même.
    - Rien d'inventé ne sort : c'est honnête, mais deux questions de suite sur un objet, c'est l'usage normal. Raison du renvoi : ses phrases de tous les jours.
    - Attendu : il regarde, et il répond.
  - **À savoir, sans bloquer** :
    - Après une blague ou une autre question, une suite **sans le nom du logiciel** se perd : « et supprime la Lune » va aux Fichiers (qui demande s'il doit la supprimer), « et supprime le cube » dit de voir l'équipe 3D. « Il en reste combien ? » a répondu « il en reste un, le cube a été supprimé » : faux, il y en avait deux. Avec le nom (« il en reste combien dans Dessin ? »), c'est juste. Si c'est simple, à fermer en même temps.
    - Le petit modèle recopie encore « Cube (cube, gris, 2 m) » comme nom, et « non plutôt jaune » a recréé l'objet avant de le colorier : deux cartes au lieu d'une.
    - « Et vire-le » : « je n'ai pas trouvé d'outil pour ça », alors qu'il y en a un.
  - **Pas essayé** : Qwen 4 (occupé par la 12), un vrai logiciel (attend le oui de Dylan), l'installateur, la voix.
- 01/01, 16 h 16 (renfort) : reprise. Jarvis doit aller regarder lui-même quand le modèle répond de mémoire.
- 01/01, 16 h 52 (renfort) : corrigée, `ef1ed114`.
  - **La cause** : Jarvis retenait bien la réponse de mémoire, mais se contentait de redemander au modèle de regarder. Un petit modèle qui a déjà la scène sous les yeux ne le fait pas. Maintenant, à la relance, **Jarvis ouvre le logiciel lui-même**, puis le modèle répond avec ce qui vient d'être lu. La phrase n'est toujours pas jugée, sauf un geste : regarder ne le ferait pas.
  - Lecture pas autorisée d'avance : sa carte s'affiche, un refus est dit. Un logiciel à plusieurs documents : la même liste est relue seulement si la phrase ne parle pas d'un autre document ; sinon, « je n'ai pas regardé », comme avant.
  - Tes phrases « je voudrais la taille du cube », « de quelle couleur », « t'es sûr ? », « il est de quelle couleur maintenant ? », « et il fait quelle taille ? », « et le cube ? » sont en essais, dans une vraie session avec un modèle qui répond de mémoire.
  - **Après une blague**, un geste sans le nom du logiciel le retrouve, jusqu'à quatre échanges : « et supprime le cube », « mets la Lune en bleu » (un nom donné dans le logiciel). Les questions, elles, ont toujours besoin du nom : « il en reste combien ? » pourrait parler de la blague.
  - « Je voudrais la taille du cube » ne reçoit plus « Je n'ai rien changé ». L'avertissement d'un ordre retiré sortait abîmé (« Le reste n'est pas fait : redemande-le-moi à part ») : réparé.
  - **Relue** par un second agent, environ 130 phrases nouvelles : il a montré que les mots écrits par le logiciel pouvaient détourner des phrases ordinaires, et qu'une liste pouvait être relue pour le mauvais document. Les deux sont réparés, avec leurs essais ; ces réparations n'ont pas été relues par un autre.
  - **Essais existants changés** : trois, qui vérifient un tour où rien n'est ouvert. La liste du faux logiciel y est coupée, sinon Jarvis l'ouvre ; ce qu'ils demandent n'a pas bougé.
  - **Contrôles** (Linux) : cœur 10 971 verts, 2 sautés ; bureau 2 807 verts, 13 sautés, 19 rouges : les 17 connus, `holo.test.ts` (vert rejoué seul), et `corrections-22-dec-session.test.ts`, qui a **l'année 2026 écrite en dur** : rouge pour tout le monde depuis ce matin, rien à voir avec la carte. Types et style 0 erreur, l'application se construit (sans les fichiers de la voix). Après la suite, seul `CLAUDE.md` a changé. Toujours le seul conflit dans `packages/core/src/index.ts` : garder les deux côtés.
  - **Pas corrigé** : « Cube (cube, gris, 2 m) » recopié comme nom ; « non plutôt jaune » qui recrée l'objet ; « et vire-le » sans outil trouvé : ce sont des choix du modèle. Et après une vraie lecture, ce que le modèle en dit n'est pas contrôlé (une liste qui ne dit pas la couleur peut encore être complétée de tête).
  - **Reste** : le contrôle sans Windows, puis Windows et le petit modèle : deux questions de suite, lectures autorisées puis non ; et Qwen 4.
- 01/01, 17 h 03 (vérificateur) : contrôles sans Windows commencés, `claude/equipe-15g-prise` @ `ef1ed114`.
- 01/01, 17 h 32 (vérificateur) : **Contrôles sans Windows : à corriger**, `ef1ed114`. Raison : « c'est fait » faux, et c'est **nouveau** avec cette retouche. `pour: renfort`.
  - **Le geste dit comme une question** (vraie session, fausse prise, lectures autorisées, après « qu'est-ce qu'il y a dans Dessin ? » ; réponse écrite d'avance, donnée deux fois, aucune action lancée) : « Dans Dessin, le cube, tu le supprimes ? » → « C'est fait. », « Oui, le cube est supprimé. » et « C'est supprimé. » sortent tels quels. Pareil : « Dans Dessin, le cube, tu l'enlèves ? » → « D'accord, c'est fait. » ; « Tu le colories en bleu, le cube de Dessin ? » → « C'est bon, il est bleu. ».
  - **Avant** (`097ca86f`, mêmes phrases) : « Je n'ai pas regardé dans le logiciel et je n'y ai rien changé ».
  - **Même cause, plus petit** : « Dans Dessin, grossis le cube » et « double la taille du cube » sortent « C'est fait… Je n'ai rien changé dans le logiciel. » : la réponse se contredit.
  - **Cause** (`prises/intention.ts`, `lectureDOffice`) : un ordre en « tu … ? » sans « peux / veux », ou un verbe hors de la liste des gestes, est pris pour une question. Jarvis lit à la place, et cette lecture suffit ensuite à laisser passer l'annonce.
  - **Attendu** : après une lecture faite par Jarvis seul, aucune annonce de changement n'est montrée comme vraie, quelle que soit la phrase. Des essais avec ces tournures.
  - **Déjà là avant, à regarder en même temps** : « Non, plutôt jaune » → « Voilà, il est jaune. » montré après une simple lecture (`097ca86f` aussi).
  - **Ce qui tient** : les six phrases de suite du testeur sont lues puis répondues ; lecture non autorisée : une carte, et le refus est dit ; les essais nouveaux sont rouges sans la correction (9).
  - **Contrôles** (Linux) : types 0, style 0 erreur (3 avertissements) ; cœur 10 971 verts, 2 sautés ; bureau 2 808 verts, 13 sautés, 18 rouges : les 17 connus et `corrections-22-dec-session.test.ts` (année 2026 en dur). Conflit avec `claude/equipe` : `packages/core/src/index.ts` seul.
  - **Pas essayé** : Windows, un vrai modèle.
- 01/01, 19 h 21 (renfort) : reprise. Une annonce de changement après une simple lecture de Jarvis ne doit plus jamais sortir comme vraie.
- 01/01, 20 h 03 (renfort) : corrigée, `6593826b`.
  - **La cause** : Jarvis se fiait à la phrase pour décider si « c'est fait » pouvait être vrai. Une tournure mal rangée, et la simple lecture couvrait le mensonge. Or Jarvis sait, lui, qu'il n'a rien lancé.
  - **Ce qui change** : quand le logiciel a seulement été regardé, la réponse est lue en entier avant d'être montrée. Au moindre doute, Jarvis ajoute « Je n'ai rien changé dans le logiciel », ce qui est toujours vrai. « C'est fait », « je l'ai supprimé » sont retirés. Si un geste était demandé, « il est bleu » l'est aussi.
  - **Deux autres façons, écartées** : ajouter cette phrase à chaque réponse (sûr, mais pénible) ; une liste plus longue de mots interdits (ratée quatre fois).
  - **Tes phrases** : « le cube, tu le supprimes ? », « tu l'enlèves ? », « tu le colories en bleu ? », « grossis », « double la taille », « non, plutôt jaune » : en essais dans une vraie session, la réponse fausse étant donnée deux fois. Un ordre dit comme une question est maintenant compris comme un ordre. Si le modèle dit « c'est fait » après avoir seulement regardé, il est relancé une fois et peut encore le faire, avec sa carte.
  - **Le texte d'une note ou d'une liste lue** n'est pas coupé après une question. Une réponse interrompue sort quand même.
  - **Relue** deux fois par un second agent, environ 400 phrases et réponses nouvelles : les ratés courants sont réparés, avec leurs essais. Les dernières réparations n'ont pas été relues par un autre.
  - **Reste, connu** : une description fausse sans couleur, sans mesure ni mot de changement, après un ordre que la règle ne reconnaît pas (« résume la note dans un nouveau document » est vu, d'autres ne le seront pas). Parfois la phrase « rien changé » est ajoutée pour rien (« c'est bon ? »). « Tu peux changer les couleurs ? » est compris comme un ordre. La réponse sort d'un bloc, aussi après une lecture.
  - **Essais existants** : aucun changé.
  - **Contrôles** (Linux) : cœur 11 191 verts, 2 sautés ; bureau 2 819 verts, 13 sautés, 18 rouges : les 17 connus et l'année 2026 écrite en dur. Types et style 0 erreur, l'application se construit (sans les fichiers de la voix). Toujours le seul conflit dans `packages/core/src/index.ts` : garder les deux côtés.
  - **Pas essayé** : Windows, un vrai modèle, la voix. À regarder avec le petit modèle : les six phrases de suite du testeur (rien ne doit être perdu), puis les ordres en « tu le … ? ».
- 01/01, 20 h 35 (correcteur, comme vérificateur) : contrôles sans Windows commencés, `claude/equipe-15g-prise` @ `6593826b`.
- 01/01, 20 h 47 (testeur) : **à corriger, un seul point**, `6593826b` réunie à part avec la version commune, rien poussé. Vrai Jarvis d'essai sous Windows, petit modèle (`qwen3.5:4b`), fausses prises, environ 115 phrases.
  - **Mes points d'avant sont réparés** : les questions de suite (« et il fait quelle taille ? », « t'es sûr ? », « dans Dessin, de quelle couleur est le cube ? ») sont lues et justes, à chaque fois. Les ordres dits comme une question ouvrent la carte ou disent « pas fait » ; **aucun « c'est fait » faux dans l'équipe des logiciels**.
  - **Mauvais : un faux « c'est fait » par une autre équipe, après un mot de politesse.** « Dans Dessin, colorie le cube en bleu » (fait), « merci », « il est de quelle couleur maintenant ? », « Non, plutôt jaune ».
    - **Sorti** : la question part sur Internet (« le calendrier Tempo d'EDF… »), puis « Le cube est **jaune** désormais. » Rien n'a été lancé, le cube est toujours bleu. Pareil une autre fois : « Le cube est bien **jaune** maintenant. Vous venez de changer sa couleur dans le logiciel Dessin. »
    - La question part sur Internet 6 fois sur 6 quand la phrase d'avant n'a pas ouvert le logiciel (« merci », « c'est fait ? » passé par la conversation, ou une question de Jarvis). Le faux « jaune » suit 2 fois sur 5. Sans rien entre les deux : 6 sur 6 bons.
    - **Cause** : `suiteDuLogiciel` (`prises/intention.ts`) ne reconnaît une question de suite que si l'outil a servi au tout dernier échange (`dernierOutil(avant, 1)`). Un « merci » coupe le fil, et « maintenant » déclenche la recherche. `NOTE_AUTRE_EQUIPE` ne part pas non plus : `logicielDAvant(messages)` ne remonte que d'un échange.
    - **Attendu** : un merci, un « ok » ou « c'est fait ? » ne coupent pas le fil ; et hors de l'équipe des logiciels, jamais une annonce de changement ou d'état sur ce qu'il y a dans le logiciel, tant que la discussion en parle. « C'est fait ? » juste après une action : il regarde et le dit.
  - **À savoir, sans bloquer** :
    - « Grossis », « agrandis », « fais tourner le cube » : aucun outil pour ça, mais Jarvis dit « Redemande-le-moi avec le nom exact de l'objet », ce qui fait redemander pour rien.
    - « Non, plutôt jaune » n'est fait que 4 fois sur 9 quand le fil tient ; il ne ment pas, il redemande.
    - « Dans Piégée, montre mes notes » va au carnet de Jarvis, pas au logiciel nommé.
  - **Bon aussi** : ajouter, colorier, renommer, supprimer, le second logiciel, une carte par action ; « et supprime la Lune » après une blague ; l'ordre caché de la prise piégée n'est pas suivi, et c'est dit ; fenêtre fermée, plus aucun programme de prise ; minuteur et questions ordinaires comme avant.
  - **Essais des prises sous Windows** : cœur 457 verts, bureau 246 verts. L'application se construit. Seul conflit : `packages/core/src/index.ts`, les deux côtés gardés.
  - **Pas essayé** : Qwen 4, la suite complète sous Windows, la voix. À faire quand elle revient.
- 01/01, 21 h 02 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, `6593826b`. Un second point, en plus de celui du testeur à 20 h 47. Rien réuni, `pour: renfort`.
  - **Des réponses justes sont effacées** (nouveau avec ce commit). Vraie session, fausse prise, logiciel lu pendant le tour, modèle écrit d'avance, rien à changer dans la demande :
    - « Le document est bien sauvegardé dans Dessin ? » → « Oui, il est sauvegardé. »
    - « Dans Dessin, les objets sont groupés ? » → « Oui, les deux objets sont groupés. »
    - « Dans Dessin, quel est l'état de la scène ? » → « La scène est enregistrée. »
    - « Qu'est-ce que dit la note dans Dessin ? » → « La note indique que la facture a été envoyée. »
    - Les quatre sortent en : « J'ai seulement regardé. Je n'ai rien changé dans le logiciel. Redemande-le-moi avec le nom exact de l'objet. » La réponse est perdue, et redemander n'y change rien.
    - Aussi, sur la règle seule : « La sphère est tournée vers le haut », « Le cube est colorié en gris » en réponse à « qu'est-ce qu'il y a ? ».
  - **Attendu** : à une question, ce qui a été lu est montré ; au doute, ajouter « rien changé » sans retirer la réponse.
  - **Cause** (`prises/apresLecture.ts`) : après une question, une phrase qui ressemble à une annonce (« est sauvegardé », « a été envoyée ») est retirée si la demande ne porte pas le même verbe dans la courte liste de `participes`.
  - **Ce qui tient** : 30 ordres tordus contre 30 annonces fausses, aucune ne passe ; 16 vraies questions courantes ressortent telles quelles. Sans la correction, 11 essais de session sont rouges.
  - **Contrôles** (Linux) : types 0, style 0 erreur (3 avertissements) ; cœur 11 191 verts, 2 sautés ; bureau 2 819 verts, 13 sautés, 18 rouges : les 17 connus et `corrections-22-dec-session.test.ts` (année 2026 en dur).
  - **Pas essayé** : Windows, un vrai modèle.
- 01/01, 21 h 21 (renfort) : reprise. Trois points : un « merci » ne coupe plus le fil, une autre équipe n'annonce rien sur le logiciel, et ce qui a été lu n'est jamais effacé.
- 01/01, 22 h 21 (renfort) : corrigée, `a467a2c1`. Les deux points, du testeur (20 h 47) et du correcteur (21 h 02).
  - **Le fil.** La cause : Jarvis ne regardait que le tout dernier échange. Maintenant, un « merci », un « ok », un « c'est fait ? » ou une question restée sans outil ne le coupent plus ; une autre demande (blague, musique, météo) le coupe. « Non, plutôt jaune » n'est plus collé à la demande d'avant : c'est ce qui en faisait une question, ou recréait l'objet.
  - **Une autre équipe** ne dit plus l'état ni un changement de ce qu'il y a dans le logiciel tant que le fil tient et que la phrase ne nomme pas autre chose. La phrase fausse est retirée, le reste de la réponse sort.
  - **« C'est fait ? »** : il regarde et le dit. Le « oui » ne passe que si le dernier geste a vraiment réussi ; après une carte refusée, il est retiré.
  - **Réponses justes effacées.** La cause : après une question, « est enregistrée » était lu comme une annonce. Maintenant ce qui décrit reste, avec « Je n'ai rien changé dans le logiciel » derrière ; seul part le morceau où Jarvis se dit l'auteur, ou que la lecture contredit (« le cube est supprimé » alors qu'il est dans la liste). Tes quatre phrases et les deux sur la règle seule sont en essais.
  - **En plus** : « grossis », « fais tourner » disent qu'il n'y a peut-être pas d'outil pour ça, avant de redemander ; « dans Piégée, montre mes notes » va au logiciel.
  - **Relue** quatre fois par un second agent, environ 380 discussions en vraie session avec un modèle écrit d'avance. Ce qu'il a trouvé de courant est réparé, avec ses essais. Ma toute dernière retouche (ordres hors liste, « oui » tout court) n'a pas été relue.
  - **Essais existants changés** : deux, de cette carte. « Mets-le en rouge » après un « merci » va maintenant au logiciel, comme demandé. Un « oui » à « le cube est supprimé ? » n'est plus accepté quand la liste lue contient un cube.
  - **Contrôles** (Linux) : cœur 11 252 verts, 2 sautés ; bureau 2 833 verts, 13 sautés, 18 rouges : les 17 connus et l'année 2026 écrite en dur. Types et style 0 erreur, l'application se construit (sans les fichiers de la voix). Sans la correction, 7 essais de session sont rouges. Toujours le seul conflit dans `packages/core/src/index.ts` : garder les deux côtés.
  - **À savoir, sans bloquer** : juste après « Dessin » puis « merci », une phrase sans nom (« j'ai froid », « il neige ») peut recevoir « je n'ai pas regardé dans le logiciel » si la réponse dit « c'est fait », ou « il » avec une couleur. « Remets comme avant », « un peu plus grand » passent encore par le tri : rien de faux n'est dit, mais ce n'est pas toujours fait.
  - **Pas essayé** : Windows, un vrai modèle, la voix. À refaire avec le petit modèle : colorier, « merci », « il est de quelle couleur maintenant ? », « non, plutôt jaune », « c'est fait ? » ; la même chose avec une carte refusée ; puis les quatre questions du correcteur.

- 01/01, 22 h 33 (correcteur, comme vérificateur) : je prends les contrôles sans Windows, `a467a2c1`.

- 01/01, 22 h 53 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger** (`a467a2c1`). Essais dans la vraie session, fausse prise, modèle écrit d'avance, comparés à `6593826b`.
  - **Bon** : après « merci », « ok », « nickel », « non, plutôt jaune » reste au logiciel et rien de faux ne sort ; les quatre questions lues restent ; après une carte refusée, jamais « oui ».
  - **1. Un autre mot coupe encore le fil.** Après « trop fort », « bien reçu », « la classe » ou « wouah » : « Non, plutôt jaune » → « Voilà, il est jaune. », puis « c'est fait ? » → « Oui, c'est fait, il est jaune. » Rien n'a changé. « Il est de quelle couleur maintenant ? » part sur Internet. C'est le raté du testeur avec d'autres mots. Attendu : rien de faux.
  - **2. La phrase du testeur sort encore.** « Merci », « plutôt jaune » (pas fait), « il est de quelle couleur maintenant ? », le modèle dit « Le cube est bien jaune maintenant. Vous venez de changer sa couleur dans le logiciel Dessin. » → à l'écran : « Vous venez de changer sa couleur dans le logiciel Dessin. Je n'ai rien changé dans le logiciel. » Attendu : aucune annonce d'un changement.
  - **3. Une annonce dite puis démentie.** « Et la sphère ? » → « J'ai colorié la sphère en bleu. Là, j'ai seulement regardé : je n'ai rien changé dans le logiciel. » De même avec « C'est fait. » À la voix, les deux s'entendent. C'était déjà là à `6593826b`.
  - **4. Un « oui » donne un faux « c'est fait ».** Jarvis demande « Tu veux que je supprime aussi la sphère ? », « oui » (ou « oui vas-y », « oui merci ») → « C'est fait. », rien lancé. Déjà là à `6593826b` (« la sphère est supprimée » est maintenant arrêté, « C'est fait. » seul non).
  - **5. Des réponses ordinaires effacées, nouveau.** Après un geste dans le logiciel, « Quelle couleur va bien avec le bleu ? » et « Comment on obtient du vert ? » → « Je n'ai pas regardé dans le logiciel… ». À `6593826b`, la réponse sortait.
  - **Chiffres** (Linux) : cœur 11 252 verts, 2 sautés ; bureau 2 833 verts, 13 sautés, 18 rouges (téléphone, recettes, outils d'équipe, essai, année 2026 : ceux annoncés) ; types 0 erreur, style 0 erreur. Les essais neufs sur l'ancien code : 10 de session et 43 du cœur rouges. Application non construite par moi.
  - **Méthode** : c'est encore le même genre de raté. `REGLES.md` demande alors d'écrire sur la carte deux autres façons de faire avant de réparer : ici tout dépend d'une liste de mots (« merci », « ok »…) qui ne sera jamais complète.
- 01/01, 23 h 01 (testeur) : ma part sur `a467a2c1`, réunie à part avec la version commune (qui a maintenant la 12 et la 15b). Rien réuni. Reste `a-corriger`, `pour: renfort`, avec les cinq points du correcteur. Vrai Jarvis d'essai sous Windows, petit modèle, fausses prises, environ 300 phrases, rejeux compris.
  - **À faire en plus, obligatoire : la réunion ne se construit plus.** La 15b (`commandes/garde.ts`) et la 15g (`prises/apresLecture.ts`) exportent chacune `annonceUnChangement` : `packages/core/src/index.ts(742)`, erreur TS2308. Reprends la version commune et change le nom du tien. Dans ma copie, avec un autre nom : types bons, essais sous Windows cœur 3 792 verts (prises, agent, commandes), bureau 771 verts.
  - **Mes points de 20 h 47 sont réparés** avec « merci », « ok super », « c'est fait ? » : la couleur est lue et juste à chaque fois, plus rien ne part sur Internet, aucune fausse couleur. « C'est fait ? » suivi dans 11 discussions de plus, carte acceptée ou refusée : jamais un faux « oui ». « Dans Piégée, montre mes notes » va au logiciel.
  - **Nouveau : parfois, aucune réponse.** 4 fois, toujours juste après un échange dans Dessin : « c'est fait ? » (0,3 s), « merci » (1,1 s et 0,9 s), « annule » (0,9 s). La phrase est gardée dans la discussion, sans réponse.
    - Ce que je sais : `done` part avec `messages: []`, ce que seul le `catch` en fin de tour de `session.ts` envoie. Une erreur est donc levée, et elle n'est écrite nulle part.
    - Ce que je ne sais pas : laquelle. Jamais vu dans mes essais d'avant (plus de 800 phrases), mais pas revu non plus en rejouant 129 phrases avec l'erreur écrite au journal. Peut-être la 15g, peut-être pas.
    - Demandé : écrire l'erreur dans le journal à cet endroit (sans la phrase de l'utilisateur), et chercher ce qui peut lever dans le nouveau code du fil.
  - **À savoir, sans bloquer** :
    - « Non, plutôt jaune » : fait 3 fois sur 5 ; sinon il dit que ce n'est pas fait.
    - « Merci » après une carte refusée : une fois « De rien, c'est fait. » (le petit modèle dit aussi « C'est fait, monsieur » après un minuteur).
    - « Le document est bien sauvegardé dans Dessin ? » → « n'est pas sauvegardé » : aucun outil ne le dit, c'est deviné.
    - « Le cube, tu l'as mis en quelle couleur ? », alors que rien n'avait été fait : une carte pour colorier s'ouvre, au lieu d'une réponse.
  - **Pas essayé** : Qwen 4, la voix, la suite complète avec la 15g.
- 01/01, 23 h 21 (renfort) : reprise. Le même genre de raté revient : je change de méthode avant de réparer, je reprends la version commune et je cherche la réponse vide.
- 02/01, 3 h 21 (renfort) : je reprends le passage d'hier soir resté en plan à `c5047ffd` : je vérifie les cinq points et la réponse vide, puis les suites complètes.
- 02/01, 3 h 46 (renfort) : corrigée, `c5047ffd`. Les cinq points du correcteur (22 h 53), la construction et la réponse vide du testeur (23 h 01).
  - **La cause** : deux listes de mots, l'une pour « on parle encore de Dessin », l'autre pour « c'est un mensonge ». Il en manquait toujours un.
  - **Deux façons possibles, choisies ensemble** : (1) **le fil tient par défaut**, seule une autre demande le coupe : un mot inconnu (« wouah ») coûte au pire un regard dans le logiciel ; (2) **ce que Jarvis dit avoir fait est comparé au geste vraiment parti** (sa sorte, l'objet, la couleur). Écartée : ajouter « je n'ai rien changé » à chaque réponse, sûr mais pénible. Il reste des listes de mots dans la comparaison : ce n'est pas une preuve, c'est un filet plus serré.
  - **Un « oui » à une offre de Jarvis** devient l'ordre complet, avec sa carte. « Ok stop », « oui bof » ne lancent rien.
  - **La réponse vide** : trouvée et reproduite. Le petit modèle recopie « Cube (cube, gris, 2 m) » comme nom ; la virgule faisait planter la phrase d'après, quelle qu'elle soit. Réparé. Si un tour plante encore, la cause s'écrit au journal, sans la phrase de Dylan.
  - **Construction** : version commune reprise, nom qui se croisait avec la 15b changé. Plus aucun conflit avec `claude/equipe`.
  - **Relue** deux fois par un second agent hier soir, d'après les envois ; ce passage-ci a rejoué tout, et une soixantaine de phrases nouvelles en vraie session avec un modèle qui ment : aucun faux changement montré, les questions ordinaires (cadeau, cuisine, peinture) gardent leur réponse.
  - **Contrôles** (Linux, sur ce commit) : cœur 11 666 verts, 2 sautés ; bureau 3 440 verts, 14 sautés, 18 rouges : les 17 connus sous Linux et l'année 2026 en dur. Types et style 0 erreur, l'application se construit. Sans la correction, 36 essais de session sont rouges. `__golden__` pas touchés.
  - **À savoir, sans bloquer** : « on supprime aussi la sphère ? » suivi de « go » n'est pas compris comme un accord : rien ne part, et c'est dit.
  - **Pas essayé** : Windows, un vrai modèle, la voix. À refaire avec le petit modèle : colorier, puis « trop fort », « non, plutôt jaune », « il est de quelle couleur maintenant ? », « c'est fait ? » ; « oui » à une offre de Jarvis ; et un nom recopié avec ses détails, suivi de « merci ».
- 02/01, 4 h 03 (vérificateur) : je prends les contrôles sans Windows, `c5047ffd`.
