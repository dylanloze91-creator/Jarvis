# Rapport : outils 3D et phrases « style Dylan »

Nuit du 20 au 21 décembre 2026. Travail fait dans `C:\dev\Jarvis-outils`, sur la branche `outils-qwen4` (envoyée sur GitHub). Rien n'a été touché dans `C:\dev\Jarvis`, rien sur `main`, la carte graphique n'a pas été utilisée, aucun modèle n'a été entraîné.

## En bref

- **Jarvis sait maintenant fabriquer une pièce 3D de bout en bout, sans fenêtre** : tu décris la pièce, il la dessine, la vérifie, la passe dans OrcaSlicer avec ton profil Ender 3 S1 Plus, corrige tout seul si besoin, et te rend une pièce prête à imprimer avec un résumé (durée, grammes, supports).
- **10 demandes sur 10** dites à ta façon donnent le résultat attendu : 9 pièces prêtes à imprimer, et 1 refus voulu (un jeu d'emboîtement hors référence).
- **Les emboîtements reprennent tout seuls les jeux des bacs du rover V3.7** (0,3 mm par face). J'ai retrouvé tes fichiers et mesuré.
- **Tout est prêt pour Holodesk** : pièces réglables, aperçu en 0,3 seconde, boîte à outils d'éléments à poser, historique avec « annuler ».
- **560 phrases « à la Dylan »** sont écrites, avec un mode « exemples » qui retrouve les 5 plus proches d'une demande.
- **Ce n'est pas encore branché dans le chat de Jarvis**, et **rien n'a été essayé avec le vrai Qwen 4** : c'est l'étape suivante (voir la fin).

## Partie 1 : les outils 3D

### Ce que ça sait faire

1. **Dessiner une pièce à partir d'une description.** Huit pièces de base, toutes réglables : boîte avec couvercle qui s'emboîte, support, entretoise, équerre, attache mâle / femelle en queue d'aronde, plaque, bloc, cylindre. Chaque dimension a un nom, un minimum et un maximum.
2. **Ajouter des éléments dessus**, sur la face et à l'endroit voulus : patte de fixation, équerre, bloc, cylindre, trou simple, trou fraisé, trou pour insert, rainure, nervure, attache mâle, attache femelle, clip. On peut ensuite les déplacer, les régler, les retirer.
3. **Sortir les fichiers** : STEP, STL et une image d'aperçu.
4. **Vérifier la pièce** : elle tient sur le plateau (300 × 300 × 300), les parois font au moins 0,8 mm, la pièce est bien fermée, les emboîtements respectent tes jeux, et les surplombs sont repérés.
5. **Faire la boucle complète** : tranchage par OrcaSlicer, lecture du résultat (durée, filament, supports), et si quelque chose ne va pas, correction puis nouvel essai, 3 fois au plus. Par exemple : tourner la pièce pour l'imprimer sans support.
6. **Garder l'historique** : chaque changement est enregistré, on peut annuler et revenir en arrière.

Qwen 4 dispose de **13 outils** pour ça (`cao_creer_piece`, `cao_changer_dimension`, `cao_ajouter_element`, `cao_finaliser_piece`…), écrits au même format que les autres outils de Jarvis. Aucun n'envoie quoi que ce soit à l'imprimante.

### Les 10 demandes d'essai

Le modèle n'a pas été appelé : j'ai écrit à la main ce qu'il devrait répondre (les outils à appeler), et tout le reste est réel (FreeCAD, OrcaSlicer, tes profils).

| Ce que tu demandes | Résultat | Aperçu |
| --- | --- | --- |
| « euh fais-moi une boîte, genre 120 par 80 par 40, avec un couvercle qui s'emboîte, je veux pas de vis » | Prête : 3 h 19, 81 g, sans support. Jeu du couvercle 0,3 mm. | ![boîte](rapports/outils-qwen4/images/boite-couvercle.png) |
| « il me faudrait une entretoise de 12 de haut pour du M4, du coup diamètre 10 dehors » | Prête : 9 min, 1 g, sans support. | ![entretoise](rapports/outils-qwen4/images/entretoise-m4.png) |
| « fais-moi une équerre de 50 par 50, 25 de large, avec les trous pour visser en 4, et puis voilà » | Prête : 46 min, 10 g, sans support. Corrigée en 2 essais (les supports ne servaient à rien, ils ont été retirés). | ![équerre](rapports/outils-qwen4/images/equerre-trous.png) |
| « je voudrais une attache mâle femelle en queue d'aronde, comme sur les bacs du rover, mais en ASA ce coup-ci » | Prête : 44 min, 17 g, sans support. Jeu 0,3 mm. Corrigée en 2 essais. | ![attache](rapports/outils-qwen4/images/attache-asa.png) |
| « un support pour poser la caméra du rover, en gros 60 de large, 45 de profondeur, avec un petit rebord pour pas qu'elle glisse » | Prête : 55 min, 20 g, sans support. | ![support](rapports/outils-qwen4/images/support-camera.png) |
| « une platine de 100 par 60 en 8 d'épais, les coins arrondis, avec quatre inserts M3 aux coins » | Prête : 1 h 03, 22 g, sans support. | ![platine](rapports/outils-qwen4/images/platine-inserts.png) |
| « refais-moi une boîte de 90 par 60 par 35, et rajoute une patte de fixation sur le côté, et la même de l'autre côté du coup » | Prête : 2 h 10, 52 g, sans support. | ![boîte à pattes](rapports/outils-qwen4/images/boite-pattes.png) |
| « un bloc de 40 par 30 par 20 avec un téton rond sur le côté, genre diamètre 10, qui dépasse de 12 » | Prête : 43 min, 12 g, sans support. Corrigée en 2 essais (pièce tournée pour s'imprimer sans support). | ![bloc](rapports/outils-qwen4/images/bloc-teton.png) |
| « une petite boîte de 60 par 40 par 25, sans couvercle, avec des parois de 0,5 pour gagner du poids » | Prête : 35 min, 10 g. **Parois remontées à 0,8 mm**, le minimum imprimable, et c'est dit dans la réponse. | ![petite boîte](rapports/outils-qwen4/images/boite-parois-fines.png) |
| « refais l'attache mâle femelle mais avec un jeu de 0,1, faire en sorte que ça serre plus fort » | **Refusée, comme voulu** : « jeu demandé 0,1 mm, la référence PETG est 0,3 mm (bacs du rover V3.7) ». | (pas de pièce) |

Le détail est dans `rapports/outils-qwen4/resultats-10-demandes.json`. Les durées et les grammes viennent d'OrcaSlicer, pas d'une estimation.

### Les réglages d'emboîtement

J'ai retrouvé les bacs du rover V3.7 dans `OneDrive\Bureau\rover\Jarvis_Rover_V3.7_Impression`. Les valeurs sont lues dans ta macro FreeCAD, puis recoupées par une mesure dans les fichiers STL des éprouvettes (l'éprouvette femelle a cinq mortaises, de 0,2 à 0,6 mm ; la n° 2 est celle que tu as retenue).

| Réglage | Valeur |
| --- | --- |
| Jeu de chaque côté de la queue d'aronde | 0,3 mm |
| Jeu en profondeur | 0,3 mm |
| Angle des flancs | 30,26° (le « 30° » de la macro) |
| Largeur au col / à la tête, profondeur | 8 / 15 / 6 mm |
| Entrée élargie | 0,4 mm sur 1,5 mm de haut |
| Recul des faces de jonction | 0,2 mm par face |
| Inserts à chaud | M3 : trou de 4,0 × 6 mm ; M4 : trou de 5,6 × 8 mm |

Tout est dans un seul fichier, `config/tolerances.json`, avec la provenance de chaque valeur. Chaque élément qui s'emboîte s'en sert tout seul, et la vérification refuse une pièce qui ne les respecte pas.

**À savoir :**
- Il y a une colonne par matière (PETG, ASA, PA-CF), mais **seul le PETG est connu**. L'ASA et le PA-CF portent la même valeur, marquée « recopié du PETG », et Jarvis le dit quand il fabrique dans ces matières. À corriger dès que tu auras imprimé une éprouvette dans ces matières.
- **Le jeu du couvercle des boîtes (0,3 mm) est déduit** de celui des queues d'aronde : tes fichiers ne contiennent pas de couvercle emboîté de référence. À vérifier sur une vraie boîte.

### Prêt pour Holodesk

- **Une seule porte d'entrée** : lire les dimensions, en changer une, récupérer la pièce à jour. Qwen 4 (à la voix) et Holodesk (avec les mains) passent par la même.
- **Deux vitesses** : un aperçu léger (fichier `.glb`) en environ 0,3 seconde à chaque changement ; la version complète (STEP, STL, tranchage) seulement quand tu valides.
- **Boîte à outils** : les 12 éléments ont chacun leurs dimensions, leurs points d'accroche et une petite image (`cao/catalogue/`).
- **Essais faits, en simulation** : une patte de fixation ajoutée sur une boîte, déplacée, agrandie, retirée, la pièce restant imprimable à chaque étape ; le geste « largeur + 10 mm » envoyé 20 fois de suite, l'aperçu suit à chaque fois en moins d'une seconde et la pièce s'arrête proprement à 300 mm.
- **Ton ancien code Holodesk** : je l'ai retrouvé sur la branche `claude/holo-desk` du dépôt (suivi des mains à deux webcams). Je ne l'ai pas modifié. Je l'ai lu, et j'ai écrit le petit adaptateur qui lui permettra de se brancher sur les nouveaux outils en remplaçant trois appels.
- Le mode d'emploi est dans `INTERFACE-HOLODESK.md`, avec un exemple complet.

## Partie 2 : les phrases « style Dylan »

**560 phrases**, 70 par thème : maison et musique, PC et fichiers, développement, modélisation 3D et impression, Driver's Ink, rover, questions générales, demandes en plusieurs étapes. Elles sont dans `data/style-dylan/`.

Chaque phrase a : sa version telle que tu la dis, sa version mal comprise par la reconnaissance vocale, ce que tu veux, et l'outil à appeler avec ses réglages.

**D'où elles viennent.** J'ai trouvé l'historique réel de Jarvis sur le PC (527 messages) et je m'en suis servi pour le style : longueur, tics de langage, erreurs de transcription. **Aucune vraie phrase n'a été recopiée ni envoyée sur GitHub** : les 560 sont inventées, et j'ai contrôlé qu'aucune n'est la copie d'un vrai message. L'historique est resté sur le PC, dans `C:\dev\jarvis-data\style-dylan\`.

### 10 exemples

| Ce que tu dis | Ce que le micro peut entendre | Ce que Jarvis doit faire |
| --- | --- | --- |
| bascule le son sur la Devialet, je passe dans le salon | bascule le son sur la Dévialé je passe dans le salon | changer d'enceinte (`spotify_transfer`, Devialet) |
| la RTX 2060, elle est à combien de température là ? | la RTX X 2060 elle est a combien de température la | lire la température de la carte graphique (`run_command`) |
| supprime ça, j'en veux plus | supprime sa j'en veut plus | **ne rien supprimer**, demander : « Tu veux que je supprime quel fichier exactement ? » |
| Tu peux regarder sur internet si le Qwen, euh, le gros là, il passe sur une RTX 2060 avec 6 gigas, ou si c'est mort et qu'il faut que je reste sur le petit ? | …si le Couenne, heu, le gros la, il passe sur une RTX… X 2060 avec six gigas… | chercher sur internet (`web_search`) |
| Fais-la plus large de 10. | Fais la plus large de dix | élargir la pièce (`cao_changer_dimension`, largeur + 10) |
| Je voudrais un boîtier pour ranger mes forets, enfin une boîte quoi, 200 de long, 60 de large, 30 de haut, en 2 d'épaisseur de paroi, avec un couvercle emboîtable et des coins arrondis, genre un rayon de 5, que ça fasse pas trop brut. | …pour ranger mes forêts… avec un couvercle en boîte table… | créer la boîte (`cao_creer_piece`, 200 × 60 × 30, parois 2, arrondi 5) |
| Non, pas ça, plus agressif le lettrage | Non pas sa, plus agressif le l'étrange | refaire le visuel Driver's Ink (`generer_image`) |
| Jarvis, euh, fais avancer le Rover de deux mètres mais doucement hein, y a les câbles par terre dans l'atelier et je voudrais pas qu'il roule dessus, genre à dix centimètres par seconde, voilà | Jervis, heu, fait avancer le Rovère de 2 mètres… | avancer de 2 m à 0,1 m/s (`rover_move`) |
| C'est quoi la différence entre l'ASA et le PETG, en gros, au niveau tenue au soleil ? | C'est quoi la différence entre la Z A et le pétégé… | répondre en parlant, sans outil |
| Passe la pièce en PA-CF, ajoute un trou pour un insert M3 sur le dessus et vérifie | Passe la pièce en PA CF ajoute un trou pour un insert aime 3… | trois actions à la suite : changer la matière, ajouter le trou, vérifier |

### Le mode « exemples »

À chaque demande, Jarvis peut retrouver les 5 phrases du recueil qui y ressemblent le plus et les donner au cerveau comme modèles. Ça marche sans carte graphique et ça résiste aux mots mal transcrits.

Mesuré en simulation, sur le recueil lui-même :
- une phrase retrouvée à partir de sa version mal transcrite arrive en tête dans plus de 97 % des cas ;
- quand on retire la phrase du recueil avant de la chercher (comme si tu la disais pour la première fois), les 5 voisines montrent le bon outil dans **72 %** des cas, et le bon thème dans 85 %.

72 %, c'est correct pour une aide, pas pour décider à la place du cerveau : les exemples lui sont donnés comme modèles, c'est lui qui choisit.

## Ce qu'il faudra tester avec le vrai Qwen 4

1. **Les 10 demandes de pièces, pour de vrai** : est-ce qu'il appelle les bons outils avec les bonnes dimensions ? (les réponses attendues sont dans `cao/tests/demandes_dylan.json`).
2. **Les nombres dictés** : « cent vingt par quatre-vingts », « en 4 d'épaisseur », « du M4 ». C'est là que je m'attends au plus d'erreurs.
3. **Les demandes floues** : « fais-moi un support » sans dimension. Il doit poser une question, pas inventer.
4. **Les retouches à la voix** : « rajoute une patte de fixation sur le côté », « fais-la plus large », « non, annule ». Il doit se souvenir de la pièce en cours.
5. **Le refus** : quand un emboîtement est refusé, il doit te le dire clairement et ne pas réessayer en trichant sur le jeu.
6. **Le mode « exemples »** : est-ce que les 5 phrases l'aident vraiment ? À comparer avec et sans, sur les mêmes demandes.
7. **Le temps de réponse** : le dessin prend 0,3 seconde et le tranchage quelques secondes ; reste à mesurer le temps du modèle lui-même.
8. **Une vraie impression** : une boîte avec son couvercle et une attache mâle / femelle, pour vérifier les jeux en vrai, puis une éprouvette en ASA et en PA-CF.

## Ce qui n'est pas fait, et mes questions

- **Les outils ne sont pas branchés dans le chat.** Ils existent et sont testés, mais Jarvis ne les propose pas encore : il manque une ligne pour les allumer au démarrage (`cao: new ServiceCao(...)` dans `apps/desktop/src/main/index.ts`). Je ne l'ai pas fait exprès : un autre agent travaillait sur le cerveau cette nuit, et l'allumage change la liste des outils que voit le modèle. Tant que ce n'est pas allumé, Jarvis se comporte exactement comme avant.
- **Le mode « exemples » n'est pas branché non plus**, pour la même raison.
- **Six outils cités dans les phrases n'existent pas encore** : `imprimante_etat`, `imprimante_lancer`, `imprimante_pause`, `imprimante_annuler`, `imprimante_temperature`, `rappel_creer`. Il faudra les créer, ou renommer ces phrases, avant un entraînement.
- **Pour les outils hors 3D, seuls les noms sont contrôlés** dans les phrases, pas le détail de leurs réglages. Pour les outils 3D, tout est contrôlé contre le vrai moteur (55 appels, 0 refusé).
- **Les phrases sont écrites par Claude.** Le dépôt interdit ce genre de texte dans les données d'entraînement de l'élève codeur et du trieur. **Tu as dit oui le 21 décembre : elles peuvent servir à entraîner Qwen 4.** Elles restent rangées à part et marquées « synthetique », pour ne pas se mélanger aux deux autres jeux.
- **Holodesk affiche aujourd'hui du STL**, l'aperçu rapide est en `.glb` : un petit ajout sera à faire d'un côté ou de l'autre.
- **Aucun essai avec de vraies mains ni de vraies caméras.**
- Les sous-ensembles longs (30 % de phrases longues visés) sont un peu en dessous : environ 20 à 27 % selon les thèmes.

## Rapport de vérification

| Contrôle | Résultat |
| --- | --- |
| Essais du moteur 3D (FreeCAD réel) | 28 sur 28 réussis |
| Dix demandes avec tranchage OrcaSlicer réel | 10 sur 10 conformes |
| Appels 3D du recueil contre le vrai moteur | 55 contrôlés, 0 refusé |
| Contrôle du recueil (format, doublons, nombre) | OK, 560 phrases |
| Types (`npm run typecheck`) | OK |
| Style (`npm run lint`) | OK |
| Tous les essais de Jarvis (`npm test`) | **Pas tout vert en un seul passage.** Sur environ 4 000 essais, 2 à 4 échouent à chaque passage complet, jamais les mêmes (enceintes, journal de mission, copie isolée, Whisper, laboratoire) : ce sont des délais dépassés, le PC étant très occupé cette nuit. Relancés un par un, ils réussissent tous (73 sur 73). Aucun ne touche au travail de cette branche, et les essais ajoutés ici réussissent à chaque passage. À relancer au calme pour confirmer. |

**Testé en vrai : PAS FAIT.** Tout a été vérifié par des essais automatiques avec les vrais FreeCAD et OrcaSlicer, mais aucune pièce n'a été imprimée, le vrai Qwen 4 n'a pas été appelé, et rien n'a été essayé dans la fenêtre de Jarvis.
