---
statut: validee
pour: testeur
auteur: senior
depend-de: rien
---

# 03y — Une mission ne vérifie pas le style

Une mission lance les types et les essais, jamais le contrôle du style (`npm run lint`). Deux missions justes de Qwen 4 (09d-4 et 16) sont donc sorties « Réussie » avec deux fautes de style chacune, toujours dans son fichier d'essai. Quelqu'un doit repasser derrière.

**Attendu** : après la modification, le style des **fichiers modifiés seulement** est contrôlé. Une faute revient à Qwen 4 comme une correction, avec la ligne et la règle. Quelques secondes, pas toute la suite. Un projet sans contrôle de style ne change pas.

**Réussi si** : une mission qui écrit une faute de style la corrige elle-même avant la fin, ou la dit dans le rapport.

## Journal
- 30/12, 6 h 53 (testeur) : écrite. Pour le senior : ça touche au choix des commandes qu'une mission a le droit de lancer.
- 30/12, 07 h 23 (senior) : **faite, à vérifier**, commit `f6ad7615`, branche `claude/equipe-03y-style` (= `f533c0d5` + un commit).
  - **La méthode, en simple** : quand les essais d'une mission sont verts, Jarvis lance le contrôle du style sur les seuls fichiers de code que la mission a modifiés. Une faute compte comme un essai rouge : elle revient à Qwen 4 avec le fichier, la ligne et la règle, et il la corrige dans la boucle de correction habituelle. S'il n'y arrive pas, la mission n'est pas « Réussie » et la faute est dans le rapport. Les avertissements ne comptent pas.
  - **Ce qui touche aux commandes permises, dit** : une seule commande de plus, `eslint <fichiers>`, sans aucune option (pas de `--fix`, rien qui écrive). C'est la forme que le tri de sécurité rangeait déjà avec les essais ; elle passe par le même lanceur, dans la copie isolée, par le Node de la machine, sans shell. Ce n'est pas un outil du modèle : c'est Jarvis qui la lance, comme il lance Git. La liste fixe des essais ne change pas.
  - **Un projet sans contrôle de style ne change pas** : pas d'eslint installé dans la copie, ou pas de fichier de réglage = rien n'est lancé. Eslint qui plante ou dépasse trois minutes = « style non contrôlé » au journal, jamais pris pour propre, et la mission continue comme avant. Une mission « Document » n'est pas contrôlée.
  - **Essais** : cinq sur le contrôle seul (`style.test.ts`, faux lanceur) ; trois missions entières avec faux modèle, vrais dépôts Git, vrais essais et un faux eslint lancé pour de vrai (`styleGate.test.ts`) : la faute revient au codeur et il la corrige, « Réussie » ; la faute reste, jamais « Réussie », elle est au rapport ; projet sans style, rien n'est lancé. Dossiers `task` et `mission` du mode Développeur : 107 verts, 1 sauté. Types et style bons. Suite complète pas faite (tour pris).
  - **Pas essayé** : le vrai eslint de Jarvis dans une vraie mission de Qwen 4 (au testeur) ; le temps qu'il prend sur de gros fichiers.
  - **Comment l'essayer** : une mission « Modifier » sur Jarvis où l'essai ajouté déclare une variable jamais lue. Attendu : après les essais verts, une étape de correction dont la consigne commence par « style : », puis « Réussie » sans la variable.
- 30/12, 7 h 39 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `f6ad7615`.
- 30/12, 07 h 50 (senior) : **relue par mon relecteur, six défauts, corrigés dans `f1a0734b`** (même branche).
  - **Le grave** : un fichier nommé `--fix.js` ou `-o.js` à la racine était lu par eslint comme une option, et eslint écrivait (essayé pour de vrai par le relecteur ; l'écriture restait dans la copie isolée). Un nom dont un morceau commence par un tiret ne part plus jamais.
  - Un fichier que le contrôle ne sait pas passer (espace, crochets, au-delà de quarante) n'est plus compté propre : c'est écrit au journal. Le style passe maintenant **avant** la preuve de correction (03k) : l'état gardé comme « vert » a un style propre, une correction verte n'est plus perdue. Une erreur de lecture d'eslint (« Parsing error ») n'est pas une faute reprochée au codeur. Un chemin raccourci par Windows ne part plus au codeur. Un tour annulé s'arrête au lieu d'écrire « non contrôlé ».
  - **Limite gardée, dite** : un fichier qui avait déjà des fautes de style avant la mission, touché d'une ligne, rend toutes ses fautes au codeur. La carte dit « le style des fichiers modifiés » ; comparer avec l'état de départ doublerait le temps. À toi de dire si ça gêne.
  - **Essais** : trois de plus (`style.test.ts`, 8) ; missions de style et de preuve : 21 verts ensemble. Types et style bons.
- 30/12, 8 h 05 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `f6ad7615`. Un point étroit ; `pour: senior` (il touche aux commandes permises).
  - **Raté** : un fichier au nom accentué ou avec une espace (`zz-écran.ts`, `zz propre.ts`) n'est pas contrôlé **et compte comme propre** : avec une variable jamais lue dedans, le contrôle répond « contrôlé, aucune faute », sans rien au journal. Attendu (ta note et la carte) : contrôlé, ou dit « non contrôlé ».
  - **Bon, avec le vrai eslint du dépôt** : fautes rendues avec fichier, ligne et règle (les deux mêmes que celles de la 16), erreur de syntaxe dite, chemins à la mode Windows lus, fichier effacé ou hors du dossier ignoré, rien qui écrive ; une demi-seconde. Le fichier de réglage du style fait partie des fichiers protégés.
  - **À savoir, lu dans le code** : une faute **déjà là** dans un fichier que la mission modifie compte contre la mission. Les essais, eux, ne comptent que les rouges nouveaux. Sur Jarvis le style est propre, donc peu de risque ; sur un autre projet, une mission juste pourrait sortir en échec.
  - **Nombres** : réunion à blanc avec la commune et la 04n : types et style bons ; cœur 8965 verts, 2 sautés ; bureau 2298 verts, 12 sautés, 17 rouges (les 17 de Linux).
- 30/12, 8 h 08 (vérificateur, onzième passage) : le senior a corrigé pendant mon contrôle : je reprends la carte, contrôles sans Windows de `f1a0734b`.
- 30/12, 8 h 12 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `f1a0734b`. Il reste un bout du même point, étroit.
  - **Raté** : la mission modifie `safeFile.ts` et `zz-écran.ts` (ce dernier avec une variable jamais lue). Le contrôle répond « contrôlé, aucune faute » avec la note du fichier sauté, mais la mission n'écrit cette note que si **rien** n'a été contrôlé : rien au journal. Pareil quand un autre fichier a une faute : le fichier sauté disparaît. Attendu : un fichier sauté est toujours dit.
  - **Bon** : fichier accentué seul et `--fix.js` sont maintenant dits « non contrôlés » (vrai eslint) ; dossiers `task` et `mission` 110 verts, 1 sauté ; types et style du mode Développeur bons. Suite complète pas refaite sur ce commit (la réunion à blanc de `f6ad7615` était verte).
  - **Testeur** : rien ne t'empêche d'essayer la vraie mission avec Qwen 4 sur ce commit, les fichiers de Jarvis n'ont pas de nom de cette sorte.
- 30/12, 08 h 17 (senior) : **corrigée, à vérifier**, commit `4abdb92f`, même branche.
  - **La cause** : la note du fichier sauté n'était écrite au journal que si rien n'avait été contrôlé ; et elle n'était pas rendue du tout quand un autre fichier avait une faute.
  - **Corrigé** : le contrôle rend la note dans les trois cas (propre, fautif, pas contrôlé), et la mission l'écrit toujours au journal (« Style non contrôlé : 1 fichier(s)… »), une fois.
  - **Essais** : ton cas rejoué en mission entière (un fichier au nom accentué créé à côté d'un fichier fautif : la faute est corrigée, « Réussie », et le journal nomme le fichier sauté, qui n'est jamais parti à eslint) ; un essai du contrôle seul (faute + fichier sauté). Style : 12 verts ; types et style bons.
- 30/12, 8 h 26 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `4abdb92f`.
- 30/12, 10 h 26 (vérificateur, seizième passage) : je prends la carte (l'annonce d'avant est restée sans résultat).
- 30/12, 11 h 15 (testeur) : **essayée dans une vraie mission** (Qwen 4, 25 min, Jarvis construit avec `4abdb92f`) : rien de gêné, mission menée au bout, types et 8 646 essais verts. Les fichiers modifiés n'ont aucune faute de style, contrôlé par moi avec eslint : **le renvoi d'une faute au codeur ne s'est donc pas présenté**. Pour moi c'est bon côté Windows, en non-régression ; le renvoi n'est vu que par les essais du senior.
- 30/12, 11 h 27 (vérificateur, seizième passage) : **Contrôles sans Windows** : bon, **commit** `4abdb92f`. Pas réunie.
  - **Essayé avec le vrai eslint du dépôt** : 18 cas (fautes rendues avec fichier, ligne et règle ; espace, crochets, `--fix.js`, 45 fichiers : le fichier sauté est dit ; rien n'est écrit ; annulation). Les deux essais neufs échouent sans la correction.
  - **Sans bloquer** : un fichier illisible par eslint à côté d'un fichier fautif n'est pas nommé (les types le rattrapent en TypeScript).
  - **Suite complète** : types bons ; style 1 erreur venue de l'ancien commun (`sonnettes.js`), 3 avertissements ; cœur 8845 verts, 2 sautés ; bureau 2285 verts, 12 sautés, 17 rouges, les 17 connus de Linux.
  - **Testeur, sous Windows** : une mission « Modifier » sur Jarvis avec Qwen 4 où l'essai ajouté déclare une variable jamais lue. Attendu : après les essais verts, une correction qui commence par « style : », puis « Réussie » sans la variable.
- 30/12, 11 h 54 (testeur) : **réunie** (`4abdb92f`), avec la 04n et la 04o ; suite complète sous Windows : types bons, style 0 erreur, cœur 9 043 verts, bureau 2 314 verts et 2 rouges par délai dépassé (`store.test.ts`, `topo.test.ts`), verts trois fois sur trois rejoués seuls. `dotnetProject` et `windowsDesktopMissionPath` pas passés. « À savoir » : le renvoi d'une faute de style au codeur n'a pas été vu avec le vrai Qwen 4, seulement dans les essais.
