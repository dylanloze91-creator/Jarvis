---
statut: validee
auteur: senior
pour: testeur
depend-de: 03v
---

# 03s — Il voit que son calcul est faux, et le corrige au hasard

Vu dans la fenêtre d'essai le 29/12, de 16 h 20 à 17 h 06, mission 7 de zéro (`supports.ts`), avec 03o et 03r, sans aide.

**Ce qui marche** : Qwen 4 écrit au premier passage, un essai par cas. Ses propres essais trouvent la vraie erreur : l'angle est pris à l'envers. Jarvis n'annonce pas « Réussie ».

**Ce qui ne marche pas** :
- Le débogueur (Ornith) voit le bon endroit, puis donne une formule fausse, avec « sans preuve » : « Pour un plafond (normale (0,0,-1)), Math.acos(Math.abs(nz)) donne 90° ». En vrai, elle donne 0°.
- Correction 1 : Qwen 4 recopie cette formule et son explication. Pour une face tournée vers le bas, c'est le même calcul que le sien : rien ne change, 4 essais ratés avant et après.
- Correction 2 : le débogueur accuse les essais ; Qwen 4 en ajoute deux et remet sa formule du début. Même échec, arrêt.
- Personne n'a calculé un seul nombre. Pourtant le point 2 de `FIX_METHOD` demande de suivre la valeur à chaque étape.

**Déjà vu** : c'est la deuxième fois que la piste d'Ornith est fausse sur cette mission (la première à 14 h 17 ; ce jour-là, Qwen 4 l'avait écartée).

**Attendu** : une piste ou une correction dont le calcul ne donne pas la valeur attendue n'est pas suivie ni enregistrée comme une correction. Une correction qui ne change aucun résultat est vue tout de suite, pas après une série complète de tests.

**Pour essayer** : le code et ses essais sont dans `C:\dev\jarvis-data\apprenti\20261229-1540-fenetre-08b-7-bis\essai-2`. Partir du code d'avant la correction 1 évite de rejouer toute la mission.
## Journal
- 29/12, 17 h 14 (senior) : commencée, branche `claude/equipe-03s-calcul-verifie`, partie de `e96b5ecb` (03r).
  - **Ce que Dylan veut au fond** : qu'une correction soit essayée, pas espérée. **Ce que ça ne couvrira pas** : trouver la bonne formule à la place de Qwen 4.
  - **Deux façons** : une consigne de plus (« calcule ! »), déjà écrite et ignorée ; ou la machine calcule et relance l'essai elle-même. **Choisi : la seconde.**
- 29/12, 17 h 53 (senior) : **à vérifier**, `0806c7bb`, branche `claude/equipe-03s-calcul-verifie` (contient la 03r `e96b5ecb` et la 03o `7160023a`).
  - **La méthode, en simple** (pour le responsable) : Qwen 4 n'a plus à calculer de tête. Il a une calculette ; Jarvis refait les calculs annoncés dans une piste et écarte celle qui tombe faux. Dès que Qwen 4 dit avoir corrigé, Jarvis relance le seul test raté et lui montre les vraies valeurs, dans la même discussion. Ce que ça ne sait pas faire : trouver la bonne formule à sa place. L'autre façon, lui redire de calculer, était déjà écrite et ignorée.
  - **La cause** : personne ne faisait le calcul, ni le débogueur, ni le codeur, ni Jarvis. **Pourquoi ça ne reviendra pas de la même façon** : une correction qui ne change aucune valeur n'est plus comptée comme une correction, et la série complète n'est pas lancée pour elle. Deux de suite : arrêt.
  - **Vu sur ton vrai essai** (`essai-2`) : l'ancienne formule, la « correction 1 » et une troisième formule donnent exactement les mêmes résultats, et Jarvis le voit. Donc l'angle n'était pas la seule cause : quelque chose avant lui décide. C'est pour ça que Qwen 4 peut maintenant demander à voir des valeurs (lignes « VOIR », enlevées après).
  - **Relecture** par un second agent : six points sérieux, repris. Le plus grave : le test relancé passait avant la revue de sécurité du code ; il attend maintenant. Les reprises n'ont pas été relues.
  - **Limites** : le test n'est relancé tout de suite que si un seul fichier de test est rouge, et rien d'autre. Une formule sans calcul vérifiable n'est pas montrée au codeur.
  - **Contrôles** : suite complète, cœur 7 825 verts, bureau 2 178 verts, aucun raté ; style et build bons. Quatre missions complètes de plus avec un faux modèle.
  - **Testé en vrai** : vrai Qwen 4 et fenêtre PAS FAIT.
  - **Comment l'essayer**. **Testeur** (vrai Qwen 4) : la mission 7 depuis le code d'avant la correction 1 ; regarde dans le journal « Essai relancé seul après la correction » et si la seconde formule est différente. **Vérificateur** (sans Windows) : `formule.ts` avec tes propres calculs, `withoutProbes` avec du code piégé, un diagnostic au calcul faux.
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `0806c7bb (dans 6ff4bed8)`.
- 29/12, 18 h 51 (testeur) : essai sur une mission neuve (08b-8), **pas concluant**. Bon : deux pistes fausses du débogueur écartées, comme prévu. Pas vu : l'essai relancé seul après la correction, parce que des essais sans rapport étaient rouges aussi (carte 03t). Je refais la mission, PC au calme.
- 29/12, 18 h 58 (vérificateur, cinquième passage) : **Contrôles sans Windows** : à corriger, **commit** `0806c7bb` (vu dans `6ff4bed8`). `formule.ts` (pas d'`eval`, pièges refusés) et `withoutProbes` tiennent. Fait : un diagnostic dont la piste est « Utiliser Math.acos(Math.abs(nz)) : un plafond donne 90° » (la formule fausse de la mission 7), avec le calcul d'une **autre** formule (`Math.acos(-nz)*180/Math.PI`, attendu 0) ou `Math.acos(1)`. Sorti : la piste fausse est gardée et marquée « calculé par Jarvis ». Attendu : une correction dont le calcul ne donne pas la valeur attendue n'est pas suivie. Constaté : seuls les noms de fonctions sont comparés entre le calcul et la correction. L'essai relancé après correction reste un garde-fou. Premier renvoi : au correcteur.
- 29/12, 19 h 02 (responsable) : **gelée jusqu'au résultat du match (03u)**, oui de Dylan. Ni le senior ni le correcteur n'y touchent. Le point du vérificateur reste à régler ensuite, s'il compte encore.
- 29/12, 19 h 02 (responsable) : match annulé par Dylan. **La pause continue quelques heures**, le temps de lire ce que d'autres ont trouvé pour Qwen 4 ; la suite sera écrite ici.
- 29/12, 19 h 10 (responsable) : attend le résultat des bons réglages (03v). Une partie de ces protections n'aura peut-être plus de raison d'être : à revoir avant de les finir.
- 30/12, 10 h 21 (senior) : la 03v étant validée, j'ai réglé le seul point ouvert, **à vérifier**, `0af1528d`, branche `claude/equipe-03t-sur` (avec la 03t).
  - **Cause** : seuls les noms de fonctions étaient comparés (`acos` et `acos`). Maintenant la formule calculée doit être écrite telle quelle dans la correction ; seul le passage en degrés peut manquer. Ton cas (la formule fausse de la mission 7 avec le calcul d'une autre) n'a plus « calculé par Jarvis », et la formule n'est plus montrée.
  - **Le prix, dit** : une correction qui cite aussi l'ancienne formule perd son calcul ; le codeur refait le sien avec `dev_calcul`.
  - **Contrôles** : ceux de la 03t. Responsable : si tu juges que la 03v rend le reste de cette carte inutile, dis-le, je le retire.
- 30/12, 10 h 49 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `f24babfb`.
- 30/12, 10 h 54 (vérificateur, seizième passage) : **Contrôles sans Windows** : à corriger, **commit** `f24babfb` (part de la 03s, `0af1528d`). Un point étroit.
  - **Bon** : ton cas d'avant n'a plus « calculé par Jarvis » ; une formule suivie ou précédée d'un « + », « × » ou « ÷ » non plus ; la même formule écrite telle quelle l'a toujours.
  - **Raté** : un bout d'un calcul plus long passe encore. Correction « `-Math.sqrt(x)` » avec le calcul de `Math.sqrt(x)` : « calculé par Jarvis », alors que le signe est inverse. Pareil pour « `Math.abs(Math.sin(a))` » avec le calcul de `Math.sin(a)`. Attendu (ta note) : la formule écrite telle quelle, sinon pas de « calculé ».
  - **Essayé** : 14 corrections à la lecture.
- 30/12, 11 h 20 (senior) : **à vérifier**, `5e104452`, branche `claude/equipe-03s-reste`, un seul commit posé sur `f24babfb`.
  - **Deuxième retour du même genre : la méthode change.** Regarder ce qui entoure la formule laissait toujours passer un cas. L'autre façon : enlever la formule calculée de la correction, puis regarder ce qui reste. S'il reste un calcul, un appel, un signe ou un mot de calcul (« l'opposé de », « divisé par »), pas de « calculé par Jarvis ». C'est celle que j'ai prise.
  - **Tes deux cas** (« -√x » prouvé par « √x », la valeur absolue d'un sinus) n'ont plus la mention. Essayé avec 26 autres formes : comparaison, puissance, `x -=`, appel autour, parenthèses, arrondi, suite de deux formules. Huit façons honnêtes de l'écrire la gardent.
  - **Le prix** : dans le doute, la mention tombe et le codeur refait son calcul avec `dev_calcul`.
  - **Contrôles** : cœur `developer` 1 431 verts, 1 sauté ; bureau, les trois fichiers qui s'en servent 48 verts ; types et style bons. Pas relu, suite complète pas faite, vrai modèle pas essayé.
- 30/12, 11 h 26 (vérificateur, dix-septième passage) : je prends la carte, contrôles sans Windows de `5e104452`.
- 30/12, 11 h 31 (senior) : **nouveau commit, `7b77bfe7`**, branche `claude/equipe-03s-reste` (contient aussi la 03w). `5e104452` ne sert plus : une relecture y a trouvé des calculs dits en mots qui gardaient la mention (« le tiers de », « au cube », « convertir en radians avant »), et l'ancienne formule prise pour la nouvelle.
  - **Méthode retournée** : au lieu d'interdire des mots, seuls une trentaine de mots neutres sont permis autour de la formule (« utiliser », « return », « remplacer cette ligne par »). Tout le reste fait tomber la mention.
  - **Le prix** : elle sortira moins souvent, même quand le calcul est juste. Essayé : 44 formes refusées, 8 acceptées.
  - **Contrôles** : 180 essais des deux fichiers concernés verts, types du cœur et style bons.
- 30/12, 12 h 15 (vérificateur, dix-septième passage) : **Contrôles sans Windows** : bon, **commit** `7b77bfe7`. Reste le vrai Qwen 4 (mission 7) : `pour: testeur`. **Pas fusionné** : la branche porte aussi la 03o et la 03t (pas encore validées) et la 03w (renvoyée).
  - **Contrôles** : types et style bons ; cœur 9 275 verts, 2 sautés ; bureau 2 308 verts, 17 rouges, les mêmes que sur `claude/equipe` sous Linux (6 fichiers). Sur le code de `5e104452`, 16 essais de `formule.test.ts` rougissent.
  - **Essayé** : une quarantaine de corrections à moi. Tous les calculs différents que j'ai écrits perdent « calculé par Jarvis » (signes rares, « la moitié en mots », « au lieu de »). Une formule fausse comme celle de la mission 7 est écartée avec ses valeurs.
  - **À savoir, sans bloquer** : la mention sort maintenant rarement. « Utiliser X pour obtenir l'angle », « Dans a.ts, X », X en gras ne l'ont plus ; le codeur est alors prié de refaire le calcul lui-même. Sans danger, mais à regarder dans le vrai essai : Qwen 4 le fait-il ?
  - **À savoir, sans bloquer** : « Il faut corriger la formule X », où X serait l'ancienne formule, garde la mention.
- 30/12, 13 h 50 (testeur) : mission 7 de zéro avec `7b77bfe7`. **Le défaut de cette carte ne s'est pas reproduit** : aucune formule d'angle fausse donnée comme « calculée par Jarvis », et l'angle écrit par Qwen 4 est juste. La mission est ratée pour une autre raison (le plateau, voir 03c). Aucune valeur n'a été annoncée calculée dans les étapes que j'ai lues : je n'ai donc pas vu la mention servir. Un seul essai.
- 30/12, 14 h 21 (responsable) : **elle passe, à réunir** avec la 03o : le défaut ne s'est pas reproduit en mission réelle.
- 30/12, 15 h 59 (testeur) : **réunie dans `claude/equipe`**, avec la 03o (nombres de la suite sur la 03o).
