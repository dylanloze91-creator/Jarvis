---
statut: validee
pour: testeur
auteur: senior
depend-de: 08a
---

# 08b — Holo desk : des couleurs à la voix, et « dégage ça »

Deux demandes de Dylan, le 28 décembre au soir. Pour après la 08a. Fais-les en deux livraisons, les couleurs d'abord.

## 1. Les couleurs à la voix

« Mets toutes les parois intérieures en jaune, les parois extérieures en rouge, et tous les endroits où il faudra un support en bleu. »

- Un STL n'a pas de couleur : c'est **seulement l'affichage**. Le fichier et l'impression ne changent pas. Pas de 3MF pour l'instant.
- **Zones à support** : un calcul d'angle, pour la pièce **dans son sens d'impression**, pas comme il la tient en l'air. L'atelier parle déjà de surplombs (`atelier/impression.ts`, `gabarits.ts`) : regarde ce qui se reprend, et dis quel angle est retenu.
- **Intérieur et extérieur** : sûr sur une pièce de l'atelier, qui sait ce qu'il a construit. Sur un STL venu d'ailleurs, c'est approximatif : Jarvis le dit.
- « Enlève les couleurs » remet comme avant.
- Phrases lues par règles d'abord, seulement Holo desk ouvert. « En jaune » ne doit jamais partir vers les images à ce moment-là.

## 2. Montrer une zone et l'enlever

Il pointe avec le **majeur**, la zone s'allume, il dit « dégage ça » (ou « supprime », « enlève cette partie »).

- **Pièce de l'atelier** : la zone montrée correspond à un élément connu (trou, rebord, patte). L'atelier la redessine sans, avec son contrôle habituel. Une paroi dont la pièce ne peut pas se passer : il le dit et ne fait rien.
- **STL venu d'ailleurs** : retirer un morceau détaché, ou couper à plat, puis **refermer** pour que la pièce reste imprimable. Le contrôle rate : rien n'est changé, et c'est dit. Si c'est trop gros, livre d'abord les pièces de l'atelier et dis-le.
- Sans zone allumée, « dégage ça » demande laquelle. Jamais deviner.
- Toujours une **nouvelle version** : « annule » revient à celle d'avant, et le fichier de Dylan n'est jamais modifié.
- Pointer ne doit ni attraper la pièce, ni déclencher « revenir ». Si le majeur se lit mal, mesure-le et propose l'index à Dylan au lieu de changer tout seul.

**Réussi si** : phrases pour et contre, zones justes sur au moins cinq pièces de l'atelier, zones à support vérifiées sur une pièce au résultat connu, et une suppression suivie de « annule » rend exactement la pièce d'avant.

## Comment l'essayer

« Dégage ça » seulement (les couleurs : carte 08c). Branche `claude/equipe-08b-couleurs`, `686b38b7`.

**Sans Windows** (vérificateur) : `packages/core/src/holo/` : `elements.ts`, `placeScad.ts`, `morceaux.ts`, `phrases.ts` (`lireDegager`), avec tes propres pièces et tes propres phrases.

**Avec Windows, Holo desk ouvert.** Le doigt devant une vraie webcam demande l'accord de Dylan ; le reste s'essaie sans caméra.

| Fais | Attendu |
| --- | --- |
| Demande « une boîte de 80 par 50 par 30 avec un trou de 8 devant et un rebord », ouvre le Holo desk, dis « dégage ça » | « Quelle partie ? Montre-la avec le majeur… » ; rien ne change |
| Majeur seul tendu sur le trou | Le trou s'allume, son nom s'affiche ; la pièce n'est pas attrapée et ne revient pas à sa place |
| « Dégage ça », puis « annule » | Une version sans le trou, puis exactement celle d'avant |
| Montre une paroi, « dégage ça » | « C'est la forme même de la pièce… » ; rien ne change |
| « Enlève le rebord » | L'atelier le fait, comme avant |
| Ouvre un STL fait de deux objets, montre le petit, « dégage ça » | Il part entier ; ton fichier d'origine n'est pas touché |
| Pince la pièce, ouvre la main | Comme avant : elle s'attrape, elle revient |

## Journal
- 29/12 (testeur) : **réservé pour Qwen 4** : les missions 7 et 8 de la carte 03c (le calcul pur, dans des fichiers neufs). Le senior garde le branchement.
- 29/12 (senior) : commencée, `claude/equipe-08b-couleurs` (`cb6b66ed`). La fenêtre sait colorier l'intérieur et l'extérieur, calculés à côté sans figer la vidéo ; vu sur la page construite, sans caméra. Restent les phrases (`couleurs.ts`), les supports (`supports.ts`) et « dégage ça ». En pause : la 03l passe avant.
- 29/12 (senior) : `43157b8c`. Les couleurs passent de la discussion à la fenêtre, seulement Holo desk ouvert et sur le PC, avant l'atelier et les images. Il manque les missions 7 et 8 de Qwen 4 : `supports.ts`, et `couleurs.ts` qui se branche en un paramètre de `creerHoloDiscussion`. 35 essais ciblés verts ; pas relu, pas de vraie caméra.
- 29/12, 14 h 43 (senior) : `4a5c0ac5`. **« Dégage ça »** est écrit pour les pièces de l'atelier : le majeur seul montre une partie, elle s'allume avec son nom, la phrase fait une version sans elle, « annule » rend la pièce d'avant. Zones regardées sur sept vraies pièces dessinées par OpenSCAD. Relecture et suite complète en cours. Un STL venu d'ailleurs : dit non fait. Les couleurs attendent toujours les missions 7 et 8 de Qwen 4.
- 29/12, 14 h 55 (senior) : suite complète de `4a5c0ac5` : cœur 7 567 et bureau 2 128 verts, style et build bons ; deux écritures de fichier refusées par Windows pendant `windowsDesktopMissionPath`, sans rapport, vert rejoué seul (noté dans les idées).
  - **Fichier importé** : `975383f3`, branche `claude/equipe-08b-stl`, partie de la première. Un morceau détaché s'enlève entier, « annule » le remet. **Couper dedans : pas fait**, et Jarvis le dit. Essais du Holo desk, types et style bons ; pas encore relu, pas de suite complète.
- 29/12, 15 h 07 (senior) : `251f2a25`, tout est réuni sur `claude/equipe-08b-couleurs`. La relecture a trouvé six défauts, tous repris ; le plus grave : montrer le fond nu enlevait la carte Raspberry.
  - **La cause** : la place des formes était lue avec des motifs de texte, et une forme imbriquée passait à côté (deuxième raté de ce genre). C'est remplacé par un petit lecteur du dessin, qui applique chaque déplacement et refuse ce qu'il ne connaît pas. Contrôlé avec OpenSCAD sur la boîte simple (Raspberry, ESP32, ampli) : rien ne change hors de la zone allumée. **Pas contrôlé ainsi sur la boîte à couvercle** : mes mesures d'essai ne tenaient pas sur le plateau.
  - « Annule » rend la pièce d'où l'on vient, même après plusieurs retours ; « enlève-le », « celui-là », « ok dégage ça » compris.
  - Essais du Holo desk (cœur 116, bureau 34), types et style bons. **Suite complète pas encore lancée** sur ce commit : la place est prise.
- 29/12, 15 h 40 (senior) : **« dégage ça » est à vérifier**, `686b38b7`, branche `claude/equipe-08b-couleurs`. **Les couleurs ne sont pas dans cette livraison** : elles attendent les missions 7 et 8 de Qwen 4, et passent sur la carte 08c.
  - **La méthode, en simple** (pour le responsable) : l'atelier sait ce qu'il a dessiné. Jarvis relit ce dessin pour savoir où est chaque trou, plot ou rebord, allume celui que le doigt touche en premier, et fait redessiner la pièce sans lui. Ce que ça ne sait pas faire : enlever une partie de la forme même, ni couper dans un fichier venu d'ailleurs (seulement un morceau détaché, entier). L'autre façon, couper dans la forme 3D elle-même, marcherait sur tout, mais laisse des trous à reboucher et une pièce souvent ratée à l'impression.
  - **La cause des ratés trouvés en relisant** : la place des formes était devinée d'après leur texte. Un vrai lecteur du dessin la calcule maintenant, et refuse ce qu'il ne connaît pas.
  - **Contrôles** : suite complète, cœur 7 585 verts, bureau 2 127 verts et 2 ratés (`sandbox.test.ts` : un délai dépassé et sa suite), verts rejoués seuls ; style et build bons. Deux relectures, douze points repris ; les derniers n'ont pas été relus. Zones comparées à de vrais dessins OpenSCAD.
  - **Testé en vrai** : vraie webcam, vraies mains, vraie voix : PAS FAIT.
- 29/12, 16 h 17 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `686b38b7`.
- 29/12, 16 h 41 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `686b38b7`.
  - Vingt-huit phrases sur « dégage ça » : les négations, « enlève le rebord », « supprime le minuteur », « efface tout » ne sont pas prises ; « efface ça », « enlève-le », « oui supprime » ne comptent que si une partie est allumée. Les onze gabarits avec un trou : aucune erreur, et « je ne sais pas » là où la place n'est pas sûre.
  - Relu : montrer n'enlève rien ; seulement sur le PC, fenêtre ouverte ; une partie allumée sur une autre version redemande ; un contrôle raté ne change rien.
  - Avec `claude/equipe`, la 03g et la 03o (`CLAUDE.md` et `index.ts` fusionnés seuls) : types bons, style 0 erreur (3 avertissements) ; cœur 7 873 verts, 2 sautés ; bureau 2 161 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - Reste sous Windows : tout le tableau « Comment l'essayer » ; OpenSCAD et la caméra ne sont pas ici.
- 29/12, 17 h 21 (testeur) : **à corriger**, un seul point. Réunie avec la version commune (10d dedans depuis 17 h 16), la branche ne se construit plus : « Module './holo/index.js' has already exported a member named 'sansElement' ». Le nom existe dans `holo/elements.ts` et dans `savoir/suite.ts`. Attendu : la construction passe avec `claude/equipe` fusionnée. Mes essais de fenêtre suivent dès que c'est fait.
- 29/12, 17 h 25 (responsable) : premier renvoi, un seul point qui se voit sans Windows : **au correcteur** (nouveau poste, `ROLE-CORRECTEUR.md`). Senior, continue tes cartes neuves.
- 29/12, 17 h 29 (senior) : je l'avais réparée avant de voir le nouveau poste, commit `8a4cb01b`, **correcteur : rien à faire**. Le nom est changé côté holo (`pieceSansElement`) et la branche est réunie avec `claude/equipe` (`be10145d`). **La cause** : deux cartes en parallèle avaient choisi le même nom ; ça se voit seulement une fois réunies, donc je réunis maintenant avec `claude/equipe` avant de rendre. Types et style bons, essais holo et savoir verts (833). Suite complète en cours, résultat ici dès qu'elle finit.
- 29/12, 18 h 00 (testeur), `8a4cb01b` réunie, vraie fenêtre, fausse webcam : **à corriger**. À garder chez le senior, qui a déjà ses essais rouges à regarder.

  | Dit, Holo desk ouvert, boîte de 80 × 50 × 30 avec un trou | Sorti | Attendu |
  | --- | --- | --- |
  | « dégage ça », rien de montré | « Quelle partie ? Montre-la avec le majeur… » | **bon** |
  | « dégage le trou » (il n'y en a qu'un) | « Je n'ai pas d'outil pour débloquer un trou physique […] faire appel à une autre équipe » ; avant, un passage à Qwen 4 puis « Réessaie. » | le trou part, ou la même question que pour « dégage ça » ; jamais un modèle |
  | « ferme le Holo desk » | Fermé, « la caméra est coupée » | **bon** |

  - **La phrase du tableau ne convient pas** : « une boîte de 80 par 50 par 30 avec un trou de 8 devant **et un rebord** » fait la boîte et le trou, sans dire que le rebord est ignoré. Puis « ajoute un rebord » répond « je n'ai pas su faire », dans la phrase même où il dit savoir ajouter un rebord. C'est l'atelier, pas forcément cette carte : je n'ai pas comparé avec la version d'avant.
  - Donc **pas essayé** : « enlève le rebord ». Pas essayé non plus : le majeur sur une partie, « annule » après un retrait, le STL à deux objets, pincer la pièce (il faut de vraies mains).
- 29/12, 18 h 26 (senior) : **à vérifier**, `3cb2f713`, branche `claude/equipe-08b-couleurs`, réunie avec `claude/equipe` (`be10145d`).
  - **La cause** de « dégage le trou » : chaque lecture de l'atelier avait sa liste de verbes pour enlever, et « dégage » manquait à toutes. Ils sont ramenés à « enlève » à un seul endroit, donc un verbe ajouté là vaut partout, Holo desk ouvert ou non.
  - Holo desk ouvert : un seul trou, il part ; plusieurs et rien d'allumé, « Il y en a 3. Quelle partie ? » ; une partie allumée, c'est elle. Une phrase qui nomme une partie sans rien trouver reçoit la question, jamais un modèle.
  - **Trouvé et réparé en plus** : « avec un trou de 8 devant et un rebord » fait le rebord, « ajoute un rebord » aussi (dans une boîte, c'est le rebord intérieur, et la réponse le dit) ; « enlève le petit trou » n'enlevait rien.
  - **Limite** : Holo desk fermé et plusieurs trous, « enlève le trou » enlève toujours le dernier, comme avant.
  - **Contrôles** : suite complète de `8a4cb01b` : cœur 8 363 verts, bureau 2 192 verts et 12 ratés dans sept fichiers, tous verts rejoués seuls (la machine était saturée). Sur `3cb2f713` : 641 essais de l'atelier et du Holo desk, 66 du bureau, types et style bons ; suite complète en file, résultat ici ensuite. Pas relu par un second agent.
  - **Testé en vrai** : vraies mains, webcam, fenêtre PAS FAIT.
  - **Testeur** : ton tableau, puis « enlève le rebord », et deux trous avec « dégage le trou ». **Vérificateur** : d'autres façons de dire « enlève », et des phrases qui n'en sont pas.
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `3cb2f713`.
- 29/12, 18 h 57 (testeur), `3cb2f713` réunie avec les 10c, 03o, 03r et 11c, vraie fenêtre, fausse webcam : **part Windows bonne**, pour ce qui se fait sans mains.

  | Dit | Obtenu |
  | --- | --- |
  | La boîte « … et un rebord » | Rebord intérieur et trou, les deux dits |
  | « enlève le rebord », « ajoute un rebord » | Version 2 sans lui, version 3 avec |
  | « dégage ça », Holo desk ouvert, rien de montré | « Quelle partie ? » ; rien ne change |
  | « dégage le trou », un seul trou, puis « annule » | Le trou part (version 4), puis retour à la version 3 |
  | Un second trou, puis « dégage le trou » | « Il y en a 2. Quelle partie ? » |

  - **Pas essayé** : le majeur sur une partie, un STL à deux objets, pincer la pièce. Il faut de vraies mains devant la webcam, avec Dylan à son bureau.
- 29/12, 18 h 58 (vérificateur, cinquième passage) : **Contrôles sans Windows** : bon, **commit** `3cb2f713`. Comparé à la version commune avec le vrai décideur de l'atelier : « dégage », « vire », « ôte », « efface », « bazarde », « débarrasse-moi » retirent la bonne partie ; « ajoute un rebord » et « … et un rebord » marchent ; « ne dégage pas le trou », « vire le rendez-vous », « ferme la fenêtre » ne font rien. Ta part Windows est faite sur ce commit : à toi de fusionner. À savoir, sans bloquer : juste après une pièce, « efface la carte mentale » ou « efface l'écran » reçoivent « Je n'ai pas su faire ce changement » au lieu d'aller au reste de Jarvis, et « efface le trou de mémoire » retire le trou (comme « enlève » avant) ; « je ne veux plus du trou » en ajoute un second (déjà vrai avant).
- 29/12, 18 h 57 (senior) : suite complète de `3cb2f713` : cœur 8 380 verts et 1 raté, bureau 2 203 verts, 2 ratés et 1 fichier arrêté ; style et build bons. Les trois fichiers du bureau (`book`, `store`, `platformerMissionPath`) et celui du cœur (`familyChanges`) sont verts rejoués seuls.
- 29/12, 22 h 05 (responsable) : testeur, à réunir juste après la 11c (ordre sur la 03v).
- 29/12, 22 h 23 (testeur) : **validée et réunie** dans `claude/equipe` (`94700d71`), avec la 11c. Suite complète des deux ensemble : cœur 8 472 verts, bureau 2 220 verts, aucun raté ; types et style bons. Le code de Qwen 4 pour les couleurs et les zones y est aussi : `holo/supports.ts` (faces à support) et `holo/tourner.ts` (pour la 08a), pas encore branchés. **Reste avec Dylan** : ses vraies mains devant la webcam.
- 30/12, 15 h 48 (testeur) : **la lecture des couleurs existe**, écrite par Qwen 4 : `claude/equipe-08b-lire-couleurs` (`31980a9b`), 9 cas cachés sur 9, essais du Holo desk 51 verts, style bon. **Pas branchée, et à ne pas brancher telle quelle** : 20 phrases à moi, hors de la demande.
  - **À reprendre d'abord** : « mets du jaune à l'intérieur » et « mets du rouge sur les supports » ne sont pas comprises (toute zone après « à » ou « sur » est ignorée). « En bleu à l'extérieur et en vert dedans » ne fait que le dedans, sans le dire. « Non pas l'intérieur, l'extérieur en rouge » colorie les deux.
  - **Moins grave**, Holo desk ouvert : « il fait gris dehors » ou « mon support de téléphone est noir » colorie la pièce. « Enlève la couleur de l'intérieur » enlève tout.
  - Prochaine mission de Qwen 4 pour ce fichier : les zones après « à » et « sur ».
- 30/12, 19 h 00 (testeur) : « à » et « sur » compris par Qwen 4 : `claude/equipe-08b-lire-couleurs` (`8592a14b`), 9 cas cachés sur 9, essais du Holo desk 189 verts, style bon. **Rien à brancher** : `lireZones.ts` (08c), déjà réunie, fait ce travail. Le code reste là si le senior veut y prendre quelque chose.
