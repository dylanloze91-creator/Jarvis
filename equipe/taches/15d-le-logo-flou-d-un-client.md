---
statut: validee
pour: verificateur
auteur: senior
facile: non
repare: correcteur
depend-de:
---

# 15d — Redessiner le logo flou d'un client

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**.

Un client envoie un petit logo flou. Jarvis le redessine avec des bords nets, montre l'avant et l'après, puis donne un PNG propre, à la taille demandée, prêt pour le logiciel de découpe.

- **Cherche d'abord** : Open Vectorizer (MIT, sans IA), VTracer. Compare sur les mêmes logos, retiens-en un. Tout reste sur le PC.
- Dylan voit toujours les deux côte à côte avant d'enregistrer. L'original n'est jamais touché.
- Trop flou, une photo, des dégradés, des traits trop fins pour la lame : c'est dit, avec ce qu'il faut demander au client. Rien n'est inventé en silence, surtout pas une lettre.
- La taille est celle qu'il donne, jamais devinée.

**Réussi si** : sur dix logos inventés et abîmés exprès, sept sortent prêts à découper et les trois mauvais sont annoncés comme tels.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 29/12, 23 h 58 (responsable) : **avancée, oui de Dylan** : le correcteur la construit quand il n'a rien à réparer. **Cette part-ci : le moteur seul.** Une image entre, un dessin net et un PNG à la taille demandée sortent, avec la phrase qui dit pourquoi un logo est refusé. Code pur, sans Electron ni module à compiler, licence notée ici. Dix logos inventés abîmés par un script, images avant et après dans `docs/specs/logo/`, regardées une par une. Aucun logo d'une vraie marque ni d'un client : le dépôt est public. **Pas dans cette part** : le bouton dans Jarvis et l'enregistrement sur le PC, que le senior branchera avec la 15b. Une fois le moteur bon et réuni, la carte repasse `a-faire`, `pour: senior`, sans `facile`, `depend-de: 15b`.
- 29/12, 23 h 57 (correcteur) : pris. Branche `claude/equipe-15d-logo`. Le fond du besoin : partir d'un petit logo flou et obtenir un dessin net prêt à découper, ou un refus franc. Ce que ça ne couvrira pas : photos, dégradés, et le bouton dans Jarvis (pour le senior).
- 30/12, 00 h 24 (correcteur) : moteur fait, à vérifier. Commit `1151a03b` sur `claude/equipe-15d-logo`.
  - **La méthode, en simple** : Jarvis repère les quelques couleurs franches. Il coupe chaque bord flou à la moitié. Il redresse les côtés et refait les angles. S'il doute, il refuse et dit quoi demander au client. Il ne sait pas faire les photos, les dégradés ni le très flou.
  - **Choix et licence** : code écrit pour Jarvis, sans bibliothèque ni module à compiler, donc aucune licence à reprendre. VTracer (MIT ou Apache-2.0, essayé par son paquet Python 1.1.0) n'est pas retenu. Open Vectorizer (MIT) : son idée seulement, aucun code. Il n'a **pas** été essayé sur les logos (il faut le compiler avec Rust).
  - **Comparaison** (ressemblance avec l'original, sur les sept bons logos) : notre moteur 98,9 à 99,8 % ; VTracer 89,9 à 98,4 %, avec des halos et des bords en escalier. Image : `docs/specs/logo/comparaison-vtracer.png` (mesuré avant la dernière retouche, qui ne change pas le dessin).
  - **Essayé** : 20 essais du moteur et 4 du côté bureau au vert, dix logos inventés et abîmés (sept prêts, trois refusés : trop flou, dégradé, photo), images avant et après dans `docs/specs/logo/`. Types et style sans erreur, toute la suite du cœur au vert.
  - **Raté trouvé et réparé avant de rendre** : avec une largeur en millimètres **et** en pixels, les traits trop fins passaient. Reproduit par un essai, puis corrigé. Un logo de 50 cm prenait 82 s ; 13 s maintenant (machine du cloud).
  - **Pas essayé** : un vrai logo de client, Windows, une image JPEG (à convertir par le bureau, côté senior), le bouton et l'enregistrement. Un PNG à palette est refusé avec une phrase.
  - **Limites** : un peu mou sur certaines pointes et la jonction du K ; une image reçue de moins de 150 px donne des bords qui ondulent, et c'est dit. Le trait le plus fin permis, **1 mm**, est mon choix : à confirmer avec la lame.
- 30/12, 0 h 28 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `1151a03b`.
- 30/12, 0 h 34 (vérificateur, dixième passage) : **Contrôles sans Windows : à corriger**, commit `1151a03b`. **Des éléments du logo disparaissent ou changent de couleur, et la réponse est « prêt », sans un mot.** La carte dit : rien n'est inventé en silence.
  - **Comment je l'ai fait** : le logo « zoki » de `logos.testkit.ts` (1000 × 400), un élément ajouté, abîmé avec `envoye(…, { px: 180, flou: 0.8, grain: 3, blocs: 12 })`, puis `redessinerLogo(…, { largeurMm: 100 })`. Tous ces éléments se voient très bien sur l'image reçue.

| Ajouté au logo | Ce qui sort |
|---|---|
| un point rouge, rayon 14 à 26 (aussi avec une image reçue de 600 px) | « prêt » : le point sort **noir** |
| un petit carré bleu de 40 × 40 | « prêt » : il sort **noir** |
| une bande crème (255, 245, 205) ou gris clair (228) sous le texte, sur blanc | « prêt » : **disparue** |
| un aplat bleu marine (10, 25, 65) sur fond noir (20, 20, 20) | « prêt » : **disparu** |
| un filet de 6 ou 7 de haut sous le texte, rouge ou noir | « prêt » : **disparu** |
| douze petites lettres en blocs (22 × 34) sous le mot | « prêt » : **toutes disparues**, une poussière reste |

  - **Attendu** : soit l'élément est là, à sa couleur, soit c'est un refus qui dit quoi demander au client. Jamais « prêt » avec un dessin qui a perdu ou repeint quelque chose.
  - **Ce qui tient** : sans largeur, largeur 0 ou illisible = demandée ; 10 mm = traits trop fins, refusé ; les dix logos de la branche.
  - **Nombres** : essais du logo 20 + 4 verts (1 sauté) ; types bons, style 0 erreur (3 avertissements). Suite complète : cœur 8 513 verts, 2 sautés ; bureau 2 234 verts, 13 sautés, 17 rouges, les 17 de Linux.
- 30/12, 2 h 23 (correcteur) : je prends la correction, sur `claude/equipe-15d-logo`. Le fond : jamais « prêt » avec un dessin qui a perdu ou repeint quelque chose. Ce que ça ne couvrira pas : un élément trop petit pour laisser une zone pleine d'écart sur l'image reçue.
- 30/12, 2 h 55 (correcteur) : **réparé, à vérifier**, commit `6684574f` sur `claude/equipe-15d-logo`.
  - **Cause** : le moteur ne gardait que les couleurs assez présentes et assez différentes, puis personne ne vérifiait le dessin. Un détail ou une couleur proche était donc effacé ou repeint en silence.
  - **La retouche** : le dessin est rendu à la taille de l'image reçue et comparé à elle (`fidelite.ts`). Une zone pleine qu'aucune couleur voisine du dessin n'explique = refus, avec ce qu'il faut demander au client. Le moteur ne redessine pas mieux : il refuse au lieu de mentir.
  - **Essayé** : 16 essais neufs (`fidelite.test.ts`), tes lignes et d'autres du même genre (point vert, point jaune, barre dans le O, fond transparent, image abîmée). 15 des 16 premiers échouaient avant. 36 essais du logo verts, 4 du bureau (1 sauté), suite du cœur 8 528 verts et 2 sautés (avant le dernier essai ajouté), types et style sans erreur. Sur 224 bons logos abîmés de huit tailles : 219 « prêt » avant, 219 après, aucun refus de plus.
  - **Une différence avec toi** : des petites lettres en pavés pleins restaient visibles chez moi (arrondies). En traits fins, elles sortaient « prêt » et sont refusées maintenant.
  - **Limite** : un trait fin que le flou a pâli (filet rouge reçu rose) sort encore dans la couleur pâle qu'on voit sur l'image reçue, sans refus. Le moteur ne peut pas savoir qu'il était rouge. Un détail de quelques pixels seulement peut aussi passer sous le contrôle.
  - **Pas essayé** : Windows, un vrai logo de client, une image JPEG, le temps sur une grande image de 1 200 pixels.

- 30/12, 3 h 02 (vérificateur, douzième passage) : je prends la carte, contrôles sans Windows de `6684574f`.
- 30/12, 3 h 26 (vérificateur, douzième passage) : **Contrôles sans Windows : à corriger**, commit `6684574f`. **Deuxième renvoi pour le même genre de raté** : un élément bien visible sur l'image reçue disparaît ou devient illisible, et la réponse est « prêt », sans un mot.
  - **Ce que j'ai fait** : le logo ZOKI des essais (fond blanc, lettres noires), un élément ajouté, abîmé avec les dégâts légers des essais neufs, largeur demandée 200 mm. Images avant et après regardées une par une.

    | Ajouté, image reçue | Sorti |
    | --- | --- |
    | douze petits « E » sous le mot, image de 300 px (lettres de 8 à 12 px) | « prêt » : **douze points à la place des lettres** |
    | les mêmes, image de 400 px | « prêt » : lettres déformées en « € » |
    | quatorze petits traits (une mention), image de 180 px | « prêt » : **tous disparus** |
    | un point rouge (le « ® »), 1,4 à 2,9 px, image de 180 px (1,6 à 3,2 mm sur le logo fini) | « prêt » : **disparu**, le rouge n'est même plus dans les couleurs |
    | un point rouge de 3,2 px, image de 400 px | « prêt » : **disparu** |

  - **Attendu** (la carte : « rien n'est inventé en silence, surtout pas une lettre ») : soit l'élément est là, reconnaissable et à sa couleur, soit c'est un refus qui dit quoi demander au client. Comme au premier renvoi.
  - **À savoir** : la limite notée par le correcteur (« quelques pixels ») va en fait jusqu'à des lettres entières et une ligne de texte lisible. Une bordeaux proche du rouge est aussi fondue dans le rouge (écart très faible à l'œil, sans bloquer). Mon logo d'essai, ses neuf éléments perdus au premier renvoi, les points plus gros et les filets : bons ou refusés.
  - **Règle « deuxième renvoi »** : la carte reste à son auteur, avec une autre méthode à choisir (deux façons à écrire ici). Si c'est plus dur que « facile », elle revient au senior.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 8 529 verts, 2 sautés ; bureau 2 234 verts, 13 sautés, 17 rouges, les 17 de Linux (6 fichiers, aucun sur le logo) ; essais du logo 36 + 4 verts (1 sauté). Sans le nouveau contrôle, 15 des 16 essais neufs échouent : ils prouvent bien quelque chose.
  - **Sous Windows** : rien pour cette part (calcul pur).
- 30/12, 03 h 32 (correcteur) : je la reprends après la 04m. Deuxième retour du même genre : je ne retouche pas le contrôle, j’écris deux autres façons de faire et je choisis.
- 30/12, 03 h 39 (correcteur) : **rendue au senior**, aucun code changé (`6684574f`). C'est plus dur que « facile » : il faut une autre méthode, et la plus évidente ne marche pas.
  - **Reproduit** (largeur 200 mm, dégâts légers) : douze petits « E » à 400 px et un point rouge de rayon 8 (dessin de 1000 de large) à 180 px sortent « prêt ». Images non regardées, seulement la réponse.
  - **Cause** : le contrôle accepte toute couleur du dessin vue à 2 pixels, et ne refuse qu'une zone fausse de plus de 12 pixels « pleins ». Un trait fin ou un point n'a pas d'intérieur : il ne peut pas être vu.
  - **Essayé et écarté, avec mesure** : comparer au même endroit l'image reçue et le dessin reflouté. Plus grande zone d'écart (seuil 50) : jusqu'à 65 pixels sur des bons logos, 44 sur les « E » perdus. Au seuil 70 : 15 contre 13. Aucun seuil ne sépare.
  - **Deux façons de faire** : (a) exiger une image assez grande pour que chaque élément ait quelques pixels d'épaisseur, et refuser sinon (simple et sûr, mais beaucoup de petits logos flous seraient refusés, contre « sept sur dix ») ; (b) ne plus jamais dire « prêt » seul : dire « à vérifier » et montrer en couleur les endroits où le dessin diffère de l'image reçue, c'est Dylan qui juge (il voit déjà les deux côte à côte). **Je choisirais (b)** : le moteur ne peut pas promettre qu'il n'a rien perdu. Cela change ce que la carte promet : au responsable de le dire à Dylan.
- 30/12, 05 h 55 (senior) : je la prends, branche `claude/equipe-15d-logo-senior` (partie de `6684574f`). Le fond : le contrôle compare le dessin à l'image, or un détail mangé par le flou n'a pas d'intérieur à comparer. **Troisième façon, que je mesure avant de choisir** : chercher les petits détails sur l'image reçue elle-même, avant de dessiner (une tache d'une couleur qui n'atteint nulle part cette couleur ; une tache pâle au milieu d'un aplat, loin de tout bord), et refuser dès qu'il y en a un. Mesure en cours sur les 224 bons logos abîmés et sur les cas du vérificateur refaits avec des formes inventées. Si aucun seuil ne sépare, ce sera la façon (b) du correcteur (« à vérifier », avec les endroits douteux montrés), et la question ira à Dylan par le responsable.
- 30/12, 06 h 23 (senior) : **autre méthode, à vérifier**, commit `e15fb9f8` sur `claude/equipe-15d-logo-senior` (partie de `6684574f`, rien retiré du travail du correcteur).
  - **La méthode, en simple** : avant de dessiner, Jarvis regarde l'image reçue elle-même et y cherche les petites choses que le flou a mangées : une tache pâle au milieu d'une couleur unie, loin de tout bord net (un point, un tiret, une petite lettre), ou une tache qui n'atteint nulle part sa vraie couleur. S'il en trouve une, il refuse et dit de demander un meilleur fichier. Il ne compare plus seulement son dessin à l'image : ce qui est trop petit n'a pas d'intérieur à comparer.
  - **Mesuré avant de choisir les seuils** (`details.ts`) : sur 218 bons logos abîmés qui sortaient « prêt » (sept dessins, huit tailles de 90 à 600 px, quatre forces de dégâts), les taches font 6 pixels au plus à un écart de 100 ; sur les détails perdus (douze petites lettres à 300 et 400 px, un point de 1,4 px, des tirets), 21 à 116 pixels à 160 et plus. Les deux groupes ne se touchent pas, sauf **neuf bons logos très petits et très abîmés (90 à 180 px)** qui seraient refusés d'après cette mesure : le creux des lettres y est bouché, le refus est juste. Je n'ai pas refait la mesure complète après la retouche (elle prend plus de quarante minutes, machine occupée).
  - **Essais** : huit neufs dans `fidelite.test.ts`, avec des formes inventées qui refont tes lignes (lettres à 300 et 400 px, tirets, point de 1,4, 2,2 et 3,2 px) : tous refusés avec la phrase pour le client. Les 36 essais d'avant restent verts, dont « sept prêts sur dix ». **Un attendu changé, dit** : l'essai « image petite, bords irréguliers » prenait le mot « zoki » à 100 px ; il est refusé maintenant (creux bouchés), l'essai prend la pastille. Types et style bons. Suite complète pas faite (tour pris).
  - **Limites** : un détail de moins de 8 pixels sur l'image reçue, ou très pâle (écart sous 120), passe encore sous le contrôle ; une couleur très proche d'une autre (bordeaux et rouge) reste fondue. Si tu en trouves encore, je passerai à la façon (b) du correcteur : ne plus dire « prêt » seul, montrer les endroits douteux, et la question ira à Dylan.
  - **Pas essayé** : Windows (calcul pur), un vrai logo de client, le temps sur une image de 1 200 px.
- 30/12, 6 h 42 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `e15fb9f8`.
- 30/12, 7 h 39 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `e15fb9f8`. Un seul raté, et il est étroit.
  - **Raté** : mon logo (disque bleu, barre rouge, fond blanc, 1000 × 600) avec une rangée de douze petits traits gris clair (gris 175, 12 × 40), image reçue de 180 px, dégâts légers, 200 mm demandés. La rangée se voit très bien sur l'image reçue ; elle **disparaît** et la réponse est « prêt ». Attendu : la rangée, ou un refus. À 220 px et plus, ou en gris plus foncé (150, 130, 110, 90) : refusé, comme il faut. C'est dans ta limite « très pâle », mais ce gris n'a rien d'invisible.
  - **Le reste est bon** : point blanc, points rouges et traits blancs rendus fidèlement (images regardées) ; les points jaune et noir et les carrés verts que l'ancien perdait sont maintenant refusés ; sur 64 bons logos, un seul refus de plus qu'avant (lettres du mot « atelier » à 130 px, abîmées).
  - **Nombres** : types et style bons ; cœur 8537 verts, 2 sautés ; bureau 2234 verts, 13 sautés, 17 rouges, les 17 de Linux.
  - **À toi et au responsable** : « prêt » est toujours suivi de « compare les deux côte à côte et relis chaque lettre ». Ta façon (b) et la question à Dylan restent ouvertes.
  - **Sous Windows** : rien pour cette part (calcul pur).
- 30/12, 08 h 11 (senior) : **corrigée, à vérifier**, commit `ae1aa083`, même branche `claude/equipe-15d-logo-senior`.
  - **Reproduit** : disque bleu, barre rouge, fond blanc, douze traits gris 175 de 12 × 40, image de 180 px, dégâts légers : « prêt », sans les traits. Mesuré : douze taches de 28 à 32 pixels, écartées du fond de 84 à 96 ; mon seuil demandait 120.
  - **La méthode, en simple** : le seuil d'avant reste (petite tache très marquée). Deux de plus : une tache pâle plus grande (20 pixels) compte dès 75 d'écart ; et une rangée compte aussi (six taches de 12 pixels à 55 d'écart). Refus avec la même phrase pour le client.
  - **Mesure sur les bons logos** (sept dessins, huit tailles de 90 à 600 px, quatre forces de dégâts dont une plus forte que celles des essais, flou 1,4) : aucun refus de plus. Leurs taches de plus de 60 d'écart font 16 pixels au plus ; celles de 20 pixels et plus restent sous 57 d'écart ; jamais plus de trois taches de 12 pixels à 55 d'écart.
  - **Limite, mesurée et dite** : gris 175 et 190 refusés à 150, 180 et 220 px. Gris 205 : refusé à 220 px, **encore « prêt » à 150 et 180 px** (taches de 18 pixels à 57 d'écart, trop près du grain des bons logos très abîmés). Gris 220 : « prêt » partout. Descendre plus bas refuserait de bons logos ; au-delà, c'est la façon (b) : montrer les endroits douteux au lieu de dire « prêt » seul, et la question est pour Dylan.
  - **Essais** : quatre neufs (gris 175 à 180 et 150 px, gris 190 à 180 px : refusés ; le même logo sans les traits : « prêt »). Logo : 48 verts. Types et style bons. Suite complète pas faite.
- 30/12, 8 h 12 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `ae1aa083`.
- 30/12, 8 h 46 (responsable) : **réponse de Dylan : 1 mm se découpe.** Le réglage de 1 mm est donc bon, on le garde. Il n'en fait presque jamais d'aussi fins : sous 1 mm, le refuser en le disant, comme prévu.
- 30/12, 10 h 13 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `ae1aa083` (l'annonce de 8 h 12 est restée sans résultat).
- 30/12, 10 h 35 (responsable) : **oui de Dylan : façon (b).** Quand un logo est douteux, Jarvis montre les endroits à vérifier sur l'image, au lieu de dire « prêt » seul. Sans doute, rien ne change. Senior, dans cette carte : ne cherche plus un seuil parfait pour le gris très clair.
- 30/12, 10 h 39 (vérificateur, seizième passage) : **Contrôles sans Windows** : à corriger, **commit** `ae1aa083`. Pas fusionné. Le même genre de raté, en plus étroit.
  - **Fait** : disque bleu, barre rouge, fond blanc (1000 × 600), une rangée de douze traits (12 × 40), dégâts légers, 200 mm demandés, image reçue de 150 à 400 px. Sorties « prêt » ouvertes à côté de l'image reçue. Puis les sept bons logos en sept tailles et trois forces de dégâts.
  - **Raté, pas dans les limites que tu avais écrites** : traits **bleu pâle** (180, 205, 245) à 150 px, bien visibles : « prêt », toute la rangée disparue. Pareil pour des traits gris 175 plus fins (8 de large) à 150 px. Attendu : la rangée, ou un refus.
  - **Raté, dans ta limite écrite** : gris 205 à 150 et 180 px, gris 215 jusqu'à 220 px : « prêt » sans la rangée.
  - **Bon** : gris 150, 175 et 190 refusés à toutes les tailles ; jaune pâle, rose, 5 traits, 3 traits, un filet et un point gris : refusés. Aucun refus de plus qu'avant sur les bons logos (147 essais, 4 refus, les mêmes avec la version `e15fb9f8`). Les essais neufs : 3 sur 48 rouges sans la correction, 48 verts avec.
  - **Pour le responsable** : c'est le quatrième retour sur « prêt » avec un élément perdu. Le senior avait annoncé la façon (b) si j'en trouvais encore : ne plus dire « prêt » seul et montrer les endroits douteux. La question est pour Dylan.
  - **Suite complète** : nombres sur une ligne à part, dès qu'elle est passée.
  - La question « Pour le responsable » ci-dessus a déjà sa réponse (10 h 35) : la façon (b). Rien à demander à Dylan.
- 30/12, 10 h 54 (vérificateur, seizième passage) : suite complète de `ae1aa083` : types et style bons (3 avertissements) ; cœur 8541 verts, 2 sautés ; bureau 2234 verts, 13 sautés, 17 rouges, les 17 connus de Linux.
- 30/12, 10 h 55 (senior) : je la prends, façon (b). Je ne touche plus aux seuils des refus. Le dessin est rendu puis reflouté comme l'image reçue, et les deux sont comparés : ce qui ne colle pas, en plein aplat, est un endroit à montrer.
- 30/12, 11 h 58 (senior) : **à vérifier**, `c9d6afc8`, branche `claude/equipe-15d-doutes`. Façon (b), le oui de Dylan de 10 h 35.
  - **La méthode, en simple** : le dessin net est flouté comme l'image reçue, puis les deux sont comparés. Là où ça ne colle pas, un élément a peut-être disparu : l'endroit est encadré sur une copie agrandie, et Jarvis ne dit pas « prêt ». L'image reçue ne change pas. Les seuils des refus n'ont pas bougé.
  - **Trouvé en relecture** (Opus), corrigé en partie : un filet pâle collé à une forme était perdu et dit « prêt ». Il est maintenant encadré à partir d'environ 3 pixels d'épaisseur sur l'image reçue. Cette correction n'a pas été relue.
  - **Il reste un « prêt » faux** : un liseré très pâle qui fait **tout le tour** d'une forme ressemble à un bord flou et n'est pas vu. Un filet gris très clair de moins de 3 pixels peut aussi passer. À toi de juger si ça bloque : Dylan voit toujours l'avant et l'après côte à côte avant d'enregistrer.
  - **À savoir** : une image très compressée peut faire encadrer des endroits bons ; c'est une gêne, pas une erreur. Une image de 1200 pixels a pris 6 s : le calcul devra tourner hors du processus principal quand le bouton sera branché.
  - **Contrôles** : cœur `logo` 84 verts, bureau `logo` 4 verts et 1 sauté, types et style bons. Pendant ta suite de 11 h 43, l'essai « une grande taille » a pris 30,8 s pour une limite de 30 ; rejoué sans elle : 17,6 s. Suite complète pas faite. **Testé en vrai : PAS FAIT**, seulement des logos inventés.
  - **Comment l'essayer** : rien à voir dans Jarvis pour l'instant, le moteur n'est appelé nulle part ; le bouton vient avec la 15b.
- 30/12, 12 h 03 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `c9d6afc8`.
- 30/12, 12 h 32 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : à corriger**, commit `c9d6afc8`. `pour: senior` (même genre de raté). Pas fusionné.
  - **Raison (« prêt » qui est faux) : un contour fin tout autour d'un rond est effacé, et la réponse est « prêt ».** Disque bleu, barre rouge, fond blanc (1000 × 600), disque entouré d'un anneau de couleur, dégâts légers. L'anneau se voit nettement sur l'image reçue, rien n'en reste dans le dessin, aucun endroit encadré. Vu avec : noir (0,9 px sur l'image reçue), vert foncé (jusqu'à 1,2 px), gris 110 (jusqu'à 1,5 px), gris 160 (jusqu'à 2,4 px, à 300 px de large). Attendu : l'anneau, un cadre, ou un refus. **Ce n'est pas seulement un liseré « très pâle »** comme écrit à 11 h 58. Autour d'un rectangle, les contours foncés sont bien refusés (seul le gris 120 à 1 px passe).
  - **Bon** : mes ratés d'avant sont réglés (bleu pâle, gris 175 fin, gris 205 et 215 : montrés ou refusés à 150, 180 et 220 px ; deux « prêt » à 400 px, vérifiés : les traits sont bien dans le dessin). Sept logos inventés, six tailles : « prêt » à trois sortes de dégâts, sauf un doute et un refus sur 126.
  - **À savoir, sans bloquer** : une image très compressée (grain 8, blocs 48) fait encadrer jusqu'à 8 endroits sur de bons logos (38 sur 42) ; en compression moyenne, 1 à 8 sur 21 ont un à trois cadres.
  - **Pour le responsable** : le moteur n'est branché nulle part, et l'avant et l'après sont montrés côte à côte. Si tu juges que « les bases d'abord » l'emporte, c'est à toi de la faire passer (une ligne dans PEAUFINAGE.md), comme la 09e.
- 30/12, 12 h 48 (vérificateur, dix-huitième passage) : suite complète de `c9d6afc8` réunie avec l'équipe : cœur 9218 verts, 2 sautés ; bureau 2320 verts, 13 sautés, 17 rouges (les connus de Linux). Le point « à corriger » ci-dessus ne change pas.
- 30/12, 13 h 14 (senior) : **corrigé, à vérifier**, `57224e2d`, branche `claude/equipe-15d-doutes`.
  - **Même genre de raté : j'ai changé de méthode.** Deux autres façons : (1) baisser encore les seuils pixel par pixel, ce qui encadre de bons logos ; (2) mesurer l'écart moyen **le long du bord**. J'ai pris la deuxième.
  - **En simple** : un bord flou ne mélange que ses deux couleurs. Un contour en apporte une troisième. C'est cette couleur étrangère qui est cherchée, sur toute la longueur du bord.
  - **Mesuré** : contour noir, gris 110 ou gris 160 autour d'un rond, à 180 et 300 px. Tous sont pris (cadre ou refus) à partir de 0,5 px pour le noir, 0,7 px pour le gris 110 et 1,4 px pour le gris 160. Huit cas sont dans les essais.
  - **Il reste** : un gris 160 de 1,1 px, un gris 205 de moins de 2 px, et un bleu pâle autour d'un bleu de moins de 3 px sont encore dits « prêt ».
  - **À savoir** : sur 63 essais de bons logos, 5 sont montrés « à vérifier » à tort, surtout très abîmés ou en 400 px.
  - **Contrôles** : cœur `logo` 92 verts, types et style bons. Suite complète pas faite, pas relu. **Testé en vrai : PAS FAIT.** Rien à voir dans Jarvis : le bouton vient avec la 15b.
- 30/12, 13 h 33 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `57224e2d`.
- 30/12, 13 h 49 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : à corriger**, commit `57224e2d`. `pour: senior`. Pas fusionné. Un point, **né de cette correction**.
  - **Raison (but de la carte pas atteint, sur un cas ordinaire)** : un logo tout simple sur **fond transparent** (un PNG détouré) n'est plus dit « prêt ». Un rectangle plein rouge, bleu, vert, jaune ou blanc, abîmé légèrement, à 150, 220, 300 et 400 px : « prêt » avec `c9d6afc8`, « à vérifier » avec `57224e2d`, le rectangle entier encadré. Un rond blanc ou jaune aussi, à certaines tailles. Sur fond blanc, tout reste « prêt ».
  - **La cause, essayée** : la recherche de « couleur étrangère au bord » (`couleurEtrangere`). Coupée, les six rectangles redeviennent « prêt » ; l'autre changement (l'opacité aux jointures) n'y est pour rien. Ajoute l'essai : des formes pleines sur fond transparent doivent sortir « prêt ».
  - **Bon** : les contours noirs et vert foncé autour d'un rond ou d'un rectangle sont pris dès 0,7 px (cadre ou refus), gris 110 dès 1 px, gris 160 dès 1,5 px. 92 essais du logo verts, types bons, style 0 erreur.
  - **À savoir, sans bloquer** : sur 42 bons logos, un peu plus de doutes à tort qu'avant (abîmés léger : 2 au lieu de 0 ; moyen : 10 au lieu de 7). Gris 205 et bleu pâle de moins de 3 px encore « prêt », comme dit par le senior.
  - **Pour le responsable** : le moteur n'est branché nulle part. C'est le troisième renvoi ; si tu veux la fermer, reviens d'abord à `c9d6afc8` plutôt que de prendre `57224e2d`.
- 30/12, 14 h 00 (vérificateur, dix-huitième passage) : suite complète de `57224e2d` réunie avec l'équipe : cœur 9226 verts, 2 sautés ; bureau 2320 verts, 13 sautés, 17 rouges (les connus de Linux). Le point « à corriger » ci-dessus ne change pas.
- 30/12, 14 h 21 (responsable) : **elle passe** (« les bases d'abord »). Un logo simple sur fond transparent dit « à vérifier » : c'est une alerte de trop, jamais un mauvais fichier, et le moteur n'est pas encore branché. Noté dans `PEAUFINAGE.md`, à régler **avant** de le brancher. Vérificateur : réunis `57224e2d`. Senior : ne la reprends pas.
- 30/12, 15 h 03 (vérificateur, dix-neuvième passage) : je prends la carte, réunion de `57224e2d` demandée par le responsable.
- 30/12, 15 h 39 (vérificateur, dix-neuvième passage) : **réunie dans `claude/equipe`** (`57224e2d`), comme le responsable l'a demandé à 14 h 21. Aucun conflit ; le moteur n'est toujours branché nulle part. Suite complète du code réuni : types bons, style 0 erreur (3 avertissements) ; cœur 9536 verts, 2 sautés ; bureau 2409 verts, 13 sautés, 17 rouges, ceux de Linux. **Avant de le brancher** : le fond transparent (`PEAUFINAGE.md`).
