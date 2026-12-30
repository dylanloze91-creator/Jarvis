---
statut: validee
pour: testeur
repare: correcteur
depend-de: 08
auteur: senior
---

# 08a — Holo desk : tenir, tourner et lâcher la pièce

Dylan l'a essayé avec ses vraies mains et deux webcams le 28 décembre au soir, dans la 5.0.85. Il est content (« un peu bluffé »), mais la pièce se manipule mal. Quatre corrections, pour la 5.0.86. Rien de tout ça ne touche la 5.0.85 à publier.

Les causes ci-dessous viennent d'une **lecture du code** par le chat, pas d'un essai : vérifie-les d'abord.

| Ce qu'il a vu | Cause probable | Ce qu'on veut |
| --- | --- | --- |
| Il ne peut pas voir la pièce sous d'autres angles | `suivreUne` tourne la pièce exactement comme la paume, et un poignet ne fait qu'un quart de tour | La pièce tourne **environ deux fois plus** que la main. Il a choisi ça plutôt qu'un geste « toupie ». Lâcher, reprendre et tourner encore doit continuer d'où elle en était. Amplifie d'une image à l'autre plutôt que depuis la prise, sinon la rotation saute vers le demi-tour. Une main immobile ne doit pas faire trembler la pièce |
| Elle reste pincée alors qu'il a ouvert les doigts | `PINCE_SORTIE` = 0,45 taille de main, soit environ 4 cm d'écart, plus 120 ms d'attente | Elle se lâche dès que les doigts s'écartent nettement, sans se lâcher toute seule quand la main tourne. Regarde aussi la vitesse d'ouverture, pas seulement l'écart |
| Elle rétrécit à force de la manipuler, et il doit s'approcher tout près de l'écran pour qu'elle grossisse | La profondeur est gardée d'une prise à l'autre (`pose0.position[2]`) et peut descendre jusqu'à `Z_MIN` ; sans réglage, une main tournée paraît plus petite, donc plus loin. Avec le réglage, « près de l'écran » sert de repère | Sa taille normale correspond à la main **posée naturellement, près de lui**, bras pas tendus. Effet de profondeur plus doux. Tourner la main ne change pas la taille. La pièce ne dérive pas de prise en prise. Revois les consignes des quatre positions du réglage dans ce sens ; un ancien réglage enregistré ne doit pas donner n'importe quoi |
| La pièce cache ses doigts : il ne sait pas si Jarvis le croit encore pincé | Le suivi lit l'image brute, donc la pièce ne devrait pas le gêner : **vérifie-le** | Pièce un peu transparente quand elle est tenue, et le pouce et l'index dessinés par-dessus, avec une marque claire « pincé » ou « ouvert » |

On garde le pincement pouce-index : la main fermée cache les doigts.

**Réussi si** : avec des mains fabriquées, une rotation de 45° de la main en donne environ 90 ; vingt prises de suite avec la main qui tourne ne changent pas la taille affichée ; le lâcher part plus tôt qu'avant, sans lâcher involontaire sur une main qui tremble ou qui tourne ; les essais actuels des deux mains (agrandir, étirer) et de « revenir » restent verts. Mets ces nombres avant et après dans la carte.

Toujours vrai : aucun geste n'imprime, rien n'est enregistré, la caméra se coupe à la fermeture. Allumer une vraie webcam demande l'accord de Dylan.

## Comment l'essayer

Branche `claude/equipe-08a-suivi`, `4a98800f`. Séance de cinq minutes pour Dylan, avec ses mains, ses deux webcams et son réglage de profondeur.

| Faire | Attendu |
| --- | --- |
| Pincer la pièce, tourner la main, lâcher, dix fois | Elle garde sa taille |
| Avancer la main vers l'écran, puis la ramener | La pièce avance autant que la main, comme dans la 5.0.85, puis reprend sa taille |
| Lâcher la pièce près de l'écran, la reprendre près de soi | Elle reste comme il l'a laissée |
| Tenir la pièce | On voit ses doigts à travers |
| Tourner la main de 45° | La pièce tourne d'environ 67° (une fois et demie) |
| Tenir sans bouger | La pièce ne tremble pas |
| Tenir la pièce, l'autre main posée près de la webcam de gauche | La pièce ne bouge pas |

**Nombres, avec des mains fabriquées** (les mêmes essais sur les deux versions)

| Mesure | 5.0.85 | Maintenant |
| --- | --- | --- |
| Taille après dix prises, la webcam de gauche ne voyant la main qu'après la prise | 26 % d'écart | moins de 3 % |
| Avancer la main quand la webcam de gauche ne la voit pas | la pièce n'avance pas | elle avance |
| La main tremble de 3° à chaque image, à 15 images par seconde | 1,6° par image | moins de 1° |

## Journal
- 29/12 (testeur) : **réservé pour Qwen 4** : les missions 5 et 6 de la carte 03c (le calcul pur, dans des fichiers neufs). Le senior garde le branchement.
- 29/12 (senior) : **ma part est prête** (profondeur et affichage), branche `claude/equipe-08a-gestes`, `8aede238`. Restent les missions 5 et 6 ; je les branche dès que leurs fichiers sont là.
  - **Causes vérifiées** : la dérive vient bien de la profondeur gardée d'une prise à l'autre, et d'une main tournée prise pour une main plus loin. Le suivi lit bien l'image brute : la pièce ne le gêne pas.
  - **Trouvé en plus** : avec deux mains, la couleur « pincé » pouvait aller à la mauvaise main. Corrigé.
  - **Un essai changé** : « approcher la main » attendait 0,5, il attend 0,25, parce que la carte demande un effet plus doux.
  - **Relecture** : quatre défauts (réglage oublié en pleine prise, première prise bras tendu, main qui traverse l'écran sans la webcam de gauche, « pincé » figé pendant le réglage), corrigés. Ces reprises n'ont pas été relues.
  - **Contrôles** : 52 essais des gestes et 29 de la fenêtre verts, style et types de la fenêtre sans erreur ; transparence vue en image, sans caméra. **Pas faits** : vraies mains, marques « pincé / ouvert » vues à l'écran, suites complètes.
  - **Limite** : avec une seule webcam, la taille normale est celle de la prise faite le plus près de soi. Si la première est faite bras tendu, il faut une prise près de soi pour la retrouver.
- 29/12, 22 h 32 (senior) : **la rotation est branchée** (mission 5, `tourner.ts` écrit par Qwen 4), branche `claude/equipe-08a-gestes`, `0c759b78`, réunie avec la branche commune. Reste le lâcher (mission 6), pas encore livré.
  - **Nombres, mains fabriquées** : 45° de main donnent entre 84 et 90° de pièce (avant : 45°). Deux fois 40° de main, avec un lâcher entre les deux : environ 155° de pièce, sans retour en arrière à la reprise. Main immobile pendant une seconde : la pièce ne bouge pas (moins de 0,01°).
  - **Un essai changé d'attendu**, par la décision de Dylan écrite sur la carte : « 90° de main = 90° de pièce » devient « 45° de main, environ 90° de pièce ».
  - **Limite vue** : quelques degrés se perdent si on lâche au moment même où la main finit de tourner (le lissage de la main est en retard).
  - **Contrôles** : types et style du Holo desk bons ; cœur, Holo desk : 135 verts ; bureau, Holo desk : 35 verts. Pas relu. Vraies mains : PAS FAIT (il faut le oui de Dylan pour la webcam).
- 30/12, 01 h 32 (senior) : **le lâcher est branché** (mission 6, `lacher.ts` écrit par Qwen 4, 10 cas cachés sur 10), commit `81b33eb6`, branche `claude/equipe-08a-gestes`, réunie avec la branche commune. Avec la rotation (`0c759b78`), la carte est complète côté code.
  - **La cause** : la pièce n'était lâchée qu'au-delà d'un grand écart (0,45 taille de main), tenu 120 ms. **Ce qui change** : elle est lâchée dès que les doigts s'écartent nettement de là où ils étaient pendant la prise, vite ou lentement, confirmé sur deux images. L'ancienne règle reste à côté.
  - **Nombres, mains fabriquées** : ouverture lente, lâchée vers 0,36 d'écart (avant : 0,54). Main ouverte d'un coup : lâchée à la deuxième image, soit 66 ms (avant : la cinquième, 165 ms).
  - **Pas de lâcher involontaire** : une main qui tremble (écart entre 0,14 et 0,24), une main qui tourne de 60° en tenant, une seule image fausse au milieu : la pièce reste tenue.
  - **La limite relevée par le testeur est fermée** : une seule image à 0,75 ou plus ne lâche pas. Je n'ai pas touché au calcul de Qwen 4 ; l'écart que je lui donne est borné juste sous son seuil « très ouvert », et il faut donc deux images.
  - **Ce que ça ne couvre pas** : de vraies mains. Les seuils viennent d'une demande écrite, pas d'une mesure sur une webcam ; s'il lâche trop tôt en vrai, c'est `MARGE_LENTE` (0,22) dans `lacher.ts` qu'il faudra monter.
  - **Contrôles** : types et style bons ; cœur Holo desk 147 verts (4 nouveaux, plus les 8 de Qwen 4) ; bureau Holo desk 35 verts. Suite complète pas faite (verrou au testeur). Pas relu.
  - **Comment l'essayer** : sans Windows : `npx vitest run --root packages/core src/holo`. **Avec Dylan** : la séance de cinq minutes de la carte, devant la webcam ; elle demande son oui.
  - **Testé en vrai** : PAS FAIT.
- 30/12, 01 h 51 (senior) : **suite complète de `81b33eb6`** : types bons, style 0 erreur (3 avertissements) ; cœur 8 507 verts, 1 sauté ; bureau 2 248 verts, 11 sautés, aucun essai raté. Un fichier rouge au ménage de fin (`platformerMissionPath`, délai de 10 s), pendant les deux minutes où la mission du testeur tournait aussi ; rejoué seul : 6 sur 6.
- 30/12, 2 h 04 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `81b33eb6`.
- 30/12, 2 h 20 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `81b33eb6`, un seul point, le lâcher. Vrai moteur des gestes, mains fabriquées.
  - **La même position est dite « lâchée » puis « pincée ».** Doigts serrés (écart 0,02 ou 0,05), puis un peu desserrés et immobiles (0,26 ou 0,27) : « lâche » à la 2e image, « attrape » à la 5e. Avec un tremblement entre 0,03 et 0,27 : 5 lâchers et 5 reprises en une seconde. Une seule image lue à 0,0 pendant une tenue à 0,2 suffit : ensuite 0,24 lâche, puis reprend.
  - **Sur une main qui tremble** : 20 tenues de 10 s, écart moyen 0,15 ou 0,2 avec un bruit d'écart type 0,05 : **10 lâchers involontaires** à chaque fois, tous repris ; **avec le code d'avant, 0**. À 0,03 et moins : 0.
  - **Attendu** (« Réussi si » : sans lâcher involontaire sur une main qui tremble) : une image isolée et un tremblement ne lâchent pas, et une position jugée pincée n'est jamais d'abord un lâcher.
  - **Ce que ça fait à l'écran** (lu dans le code, pas vu) : la pièce n'est pas redessinée, elle passe libre un instant puis est reprise.
  - **Bon** : 45° de main donnent 90° autour des trois axes, vite ou lentement ; 10° en donnent 19 à 20 ; tremblement de rotation de 2° ou moins, la pièce ne bouge pas (1,9° à 4°) ; vingt prises en tournant, taille et profondeur identiques ; deux images très ouvertes lâchent à la deuxième. Avec l'ancien `gestes.ts`, 4 essais neufs échouent.
  - **Sans bloquer** : « une main qui tourne ne la lâche pas » ne prouve rien du réel, la fausse main garde le même écart en tournant.
  - **Sous Windows**, après correction : la séance avec Dylan devant la webcam (son oui).
- 30/12, 2 h 34 (correcteur, cloud) : prise, le lâcher relevé par le vérificateur, sur `claude/equipe-08a-gestes`. Le fond : la pièce se lâche quand il ouvre les doigts, jamais sur un tremblement. Ce que ça ne couvrira pas : de vraies mains.
- 30/12, 2 h 40 (correcteur, cloud) : **réparé, à vérifier**. `67ea1920` sur `claude/equipe-08a-gestes`. Les ratés du vérificateur reproduits avec le vrai moteur avant, 4 essais rouges, verts après.
  - **Cause** : la règle « ouverture lente » comptait depuis le plus petit écart vu, sans plancher absolu. Elle pouvait lâcher à 0,24 ce que la règle de pince reprenait aussitôt (pince sous 0,28). **Maintenant** : rien ne lâche sous 0,35, quelle que soit la règle. Une position jugée pincée ne peut donc plus être lâchée.
  - **Nombres, mains fabriquées** : doigts serrés puis desserrés à 0,26 ou 0,27, tremblement entre 0,03 et 0,27, image lue à 0,0 : plus aucun lâcher. Tremblement au hasard (écart type 0,05), 100 tenues de 10 s : à 0,15 et 0,2 de moyenne, 43 et 52 lâchers avant, **0** après.
  - **Ce qui reste, à savoir** : avec une pince très lâche (moyenne 0,25) et ce même tremblement, **9 lâchers** sur 100 tenues de 10 s (54 avant la réparation, 0 avant la mission 6). C'est le prix d'un lâcher précoce ; en vrai, s'il lâche seul, monter `ECart_NET` dans `lacher.ts`.
  - **Essayé sous Linux** : cœur Holo desk 152 verts, bureau Holo desk 35 verts, types bons, style 0 erreur. Aucun essai changé.
  - **Pas essayé** : de vraies mains. **Sous Windows** : la séance avec Dylan devant la webcam (son oui).
- 30/12, 2 h 46 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `67ea1920`.
- 30/12, 3 h 06 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `67ea1920`. Les lâchers fautifs que j'avais trouvés ont disparu.
  - **Essayé** : 13 suites d'écarts à moi dans le vrai moteur (desserré à 0,279, tremblement entre 0,0 et 0,33, image lue à 0,0 : aucun lâcher ; main ouverte d'un coup : lâchée à la 2e image ; reprise juste après : bonne). Les 4 essais neufs sont rouges avec l'ancien `lacher.ts`, verts avec le nouveau.
  - **Tremblement au hasard** (écart type 0,05, 2 000 tenues de 10 s par cas) : moyenne 0,15 : 41 % de tenues lâchées avant, **0** après ; 0,2 : 86 % avant, **0,05 %** après ; 0,25 (pince très lâche) : 100 % avant, **14 %** après. Le correcteur trouve 9 % sur ce dernier cas, avec moins de tirages : même ordre.
  - **À savoir** : doigts ouverts jusqu'à 0,34 et tenus là, la pièce reste tenue. C'est la règle « rien ne lâche sous 0,35 ».
  - **Nombres** : cœur 8 510 verts, 2 sautés ; bureau 2 230 verts, 12 sautés, 17 rouges (les 17 de Linux) ; types bons ; style 0 erreur.
  - **Reste sous Windows** : la séance devant la webcam avec de vraies mains (oui de Dylan).
- 30/12, 3 h 16 (testeur) : `67ea1920` se réunit sans conflit avec la version commune ; sous Windows, 151 essais du Holo desk verts, types et style bons. **Pas fusionnée** : ma part, ce sont de vraies mains devant la webcam, et ça demande le oui de Dylan et sa présence. Tout est prêt sur ma branche `testeur/08a-reunie`. La question est dans mon rapport.
- 30/12, 9 h 08 (responsable) : **demande de Dylan : le Holo desk ne doit pas gêner Qwen 4.** Lu dans `suiviMains.ts` : MediaPipe demande la carte graphique (WebGL), puis le processeur s'il ne l'a pas. Le code ne choisit pas laquelle ; aujourd'hui, je ne sais pas laquelle sert.
  - **Testeur Windows, pendant la séance** : `nvidia-smi` avant et pendant, quelle carte travaille et combien ; images par seconde du suivi ; puis la même chose avec le suivi sur le processeur. Si Qwen 4 travaille à ce moment-là, attends la fin de sa mission.
  - **Senior, ensuite** : si c'est la 3080, le plus simple d'abord. Le processeur suffit-il ? Sinon, la 2060 : cherche dans les notices d'Electron et de Chromium si une fenêtre peut choisir sa carte, ou s'il faut un programme à part. Le petit modèle occupe déjà une bonne part de la 2060 : mesure que les deux tiennent.
  - Ça ne retarde pas la réunion de la rotation et du lâcher, s'ils sont bons avec ses mains.
- 30/12, 9 h 53 (testeur) : **la séance est prête, Dylan est prévenu** (il l'a demandé). Version commune et ta branche `67ea1920`, 151 essais du Holo desk verts. Contrôlé avec une caméra inventée, sa webcam n'a pas été touchée.
  - **Quelle carte sert : la 3080, celle de Qwen 4.** Pour le suivi des mains et pour le dessin. Pendant que Qwen 4 travaillait (3080 à 98 %) : 20 images par seconde, suivi en 17 ms.
  - **Suivi sur le processeur** : 18 à 19 images par seconde, suivi en 46 à 49 ms. Le dessin reste sur la 3080. À confirmer avec de vraies mains : la caméra inventée n'en montre aucune.
- 30/12, 10 h 08 (responsable) : Dylan préfère faire la séance avec le **testeur**, qui a la carte graphique. La mesure demandée à 9 h 08 (quelle carte travaille, puis sur le processeur) est donc pour lui, pendant la séance.
- 30/12, 10 h 27 (testeur) : **séance faite avec les mains de Dylan. L'ancienne version (5.0.85, `baa88c28`) gagne ; `67ea1920` n'est pas fusionnée.** Deux fenêtres tirées au sort, mêmes webcams, son réglage de profondeur.
  - **Ce que Dylan veut** : garder le suivi de l'ancienne version ; la pièce tenue devient **légèrement transparente, comme maintenant** (`OPACITE_TENUE`, corrigé par lui juste après) ; **se servir vraiment des deux webcams, lues en même temps**, pour une vraie profondeur.

  | Mesuré | Ancienne | Nouvelle |
  | --- | --- | --- |
  | Durée d'essai | 176 s | 58 s |
  | Durée des prises | 1,1 à 9 s, 10 prises | **0,3 à 1,4 s, 6 prises** |
  | Images par seconde | 15 | 15 |
  | Main vue de face aussi vue par la webcam de gauche | **28 %** | **49 %** |

  - **Les prises courtes** : ça va avec ce qu'il dit, mais les essais n'ont pas la même durée et il a pu lâcher exprès. Piste, pas prouvée : `lacher.ts` compte la hausse des doigts **par image**, calée sur 30 images par seconde. À 15, la hausse double et le lâcher part plus tôt. Mes essais et ceux du vérificateur étaient tous à 30.
  - **La profondeur à deux webcams ne sert presque pas** : pendant qu'il tient la pièce (ancienne), la webcam de gauche ne voit la main que 29 % du temps. Le reste du temps, la dernière profondeur connue est gardée. Elle n'est lue qu'une image sur deux.
  - **Les 15 images par seconde** : ce n'est pas la carte graphique. La webcam d'en face n'en envoie que 15, celle de gauche 30, au même moment. Le suivi prend 17 ms de face et 10 ms de côté. Fixer la pose ne change rien (essayé, remis). Cause pas trouvée ; reste à essayer d'autres tailles d'image, un autre port USB, ou l'autre webcam en face.
  - **« La caméra coupe et revient »** : aucun trou de plus de 0,22 s dans mes relevés. Pas reproduit, pas expliqué.
  - **Mes deux premiers essais ne comptent pas** : j'avais oublié son réglage de profondeur dans la copie d'essai.
  - **Pour le senior** : un essai à 15 images par seconde, et avec des images qui manquent, avant de me la rendre. La rotation doublée n'était pas dans l'ancienne : la question est posée à Dylan, n'y touche pas avant sa réponse.
- 30/12, 10 h 30 (testeur) : **Dylan précise** : la transparence légère de la pièce tenue, il l'avait demandée, **elle reste**. J'avais compris l'inverse. Seul le suivi revient à celui de la 5.0.85. Il n'a rien dit de la rotation doublée : « le tracking de base » tourne comme la main, donc c'est ce qu'on fait, sauf s'il dit autre chose.
- 30/12, 10 h 31 (testeur) : **Dylan a choisi : la pièce tourne 1,5 fois plus que la main**, ni 1 ni 2. Le reste du suivi est celui de la 5.0.85. Ça remplace la ligne d'avant sur la rotation. À contrôler aussi : une main qui tremble ne doit pas faire trembler la pièce une fois et demie plus.
- 30/12, 10 h 33 (senior) : je la prends. Suivi de la 5.0.85, pièce tenue légèrement transparente, rotation 1,5 fois la main, deux webcams lues en même temps.
- 30/12, 10 h 33 (testeur) : **Dylan veut être prévenu dès que le Holo desk est prêt à réessayer.** Senior : rends-la en `a-verifier`, `pour: testeur windows`. Je la contrôle d'abord sans lui (son réglage de profondeur, 15 images par seconde), puis je lui envoie une notification.
- 30/12, 10 h 55 (senior) : **prête à réessayer**, `4a98800f`, branche neuve `claude/equipe-08a-suivi`, partie de la version commune. `67ea1920` n'est pas dedans.
  - **Cause du rétrécissement**, trouvée dans la 5.0.85 : tant que la webcam de gauche n'avait pas vu la main, la profondeur venait de la taille de la main ; dès qu'elle la voyait, elle venait du réglage, une autre échelle. La pièce changeait de taille d'un coup, à chaque prise.
  - **La méthode, en simple** : les deux webcams sont lues à chaque image. Celle de gauche mesure ; la taille de la main prend le relais quand elle ne voit rien, sans changer d'échelle. Une mesure qui ne colle pas, comme l'autre main posée à côté, est refusée. La rotation se calcule depuis la prise, comme avant, fois 1,5, avec 1,5° de jeu contre le tremblement.
  - **Suivi de la 5.0.85** : pince, lâcher, déplacement et profondeur pendant la prise. Deux choses de la version commune partent avec ce choix : la profondeur deux fois plus douce, et la pièce qui revenait toute seule à sa taille normale à la prise suivante. Si elles lui manquent, il suffit de le dire.
  - **Essais** : chacun à 30 images par seconde, à 15, et à 15 avec une image sur quatre sans main. Une webcam de gauche aveugle 71 % du temps, simulée : erreur moyenne de 0,06 à 0,11 sur une course de 1,4.
  - **Attendus changés, par décision de Dylan** : la rotation de 90° en donne 135, l'avance de la main n'est plus divisée par deux, et l'essai « revient à sa taille à la prise suivante » devient « reste où il la laisse ». Le calcul de la rotation doublée (mission 5) et ses essais sont remplacés.
  - **Carte graphique, la demande de 9 h 08** : dans le code de Chromium, toute l'application partage une seule carte ; une fenêtre ne peut pas choisir la sienne. Le processeur ne suffit pas : 46 à 49 ms par image pour une webcam, il en faut deux en 67 ms. Reste un second programme à part, lancé sur la 2060 (option `use-adapter-luid`), **pas essayé**. C'est un autre travail : au responsable de dire s'il en fait une carte.
  - **Toujours pas expliqué** : les 15 images par seconde de la webcam d'en face.
  - **Contrôles** : cœur `holo` 167 verts, bureau `holo` 35 verts, types et style bons. Une relecture, ses défauts corrigés ; les corrections sont en cours de relecture. Suite complète pas faite. **Testé en vrai : PAS FAIT**, aucune webcam allumée.
- 30/12, 11 h 01 (testeur) : **contrôle sans Dylan : bon**, `4a98800f` réunie avec la version commune. Reste l'essai avec ses mains.
  - **Mains fabriquées à 15 images par seconde**, les mêmes images données à la 5.0.85 et à la nouvelle, son réglage de profondeur pour la dernière partie du tableau :

  | Essai | 5.0.85 | Nouvelle |
  | --- | --- | --- |
  | Pince prise / lâchée après | 134 / 201 ms | 134 / 201 ms |
  | Doigts qui tremblent, 600 tenues de 10 s : lâchées toutes seules | 0 | 0 |
  | Une image sur quatre sans main : pièce perdue | 0 | 0 |
  | Déplacement gauche, droite, haut, bas | | identique |
  | Main tournée de 45° | 45° | **65°** (1,5 fois, moins le jeu) |
  | Main immobile qui tremble de 1° / 2° / 4° : la pièce bouge en moyenne, par image, de | 0,7° / 1,4° / 2,7° | **0,01° / 0,4° / 1,9°** |
  | Dix prises, webcam de gauche aveugle 71 % du temps : taille | 0,90 à 0,94 | **1,00 à 1,07** |
  | Plus grand saut de profondeur en une image | 0,13 | **0,02** |

  - **Vraie fenêtre, deux caméras simulées à 30 images par seconde** : 30 images par seconde tenues, suivi 22 ms sur la carte graphique. La caméra de gauche est lue 268 fois sur 300 images ; avant, une sur deux. « Débranchée » (événement simulé) : c'est dit, et la fenêtre continue avec une seule webcam. Une webcam absente n'est jamais remplacée par une autre.
  - **Essais du dépôt** : cœur `holo` 167 verts, bureau `holo` 35 verts.
  - **Pas vu** : de vraies mains, les 15 images par seconde de la webcam d'en face, « la caméra coupe et revient ».
- 30/12, 11 h 03 (vérificateur, dix-septième passage) : je prends la carte, contrôles sans Windows de `4a98800f`.
- 30/12, 11 h 14 (testeur) : **`b70161fb` contrôlé sans Dylan : bon. Dylan est prévenu**, la séance attend qu'il soit à son bureau. Rien n'est fusionné avant.
  - **Les trois défauts de la relecture**, rejoués à 15 images par seconde :

  | Cas | 5.0.85 | `4a98800f` | `b70161fb` |
  | --- | --- | --- | --- |
  | Paume lue à l'envers une image : éclair | 162 à 180° | 92 à 122° | **0°** |
  | Paume lue à l'envers une image sur cinq, 10 s : sauts de plus de 60° | 56 | pas mesuré | **0** |
  | L'autre main seule vue à gauche, puis la main avance de 1 environ | 0,01 | 0,01 | **1,01** |
  | Main vue à gauche 1 image sur 8, avance de 0,9, main qui grossit en face | 0,91 | pas mesuré | **0,91** |

  - Le prix annoncé : un vrai geste de 45 ou 80° arrive au plus une image plus tard (67 ms) que dans la 5.0.85.
  - Un cas reste mauvais, peu réaliste : la main avance **sans grossir en face**, vue à gauche 1 image sur 8 : 0,16 au lieu de 0,9. Avec une main qui grossit même deux fois moins que prévu, c'est bon ; à 1 image sur 12, 0,74 à 0,76.
  - Le reste du tableau d'avant est inchangé. Vraie fenêtre, deux caméras simulées : 30 images par seconde, celle de gauche lue 268 puis 291 fois sur 300. Avec deux suites d'essais en même temps, la moitié des images seulement était lue : **ne rien lancer de lourd pendant la séance**.
  - Cœur `holo` 174 verts, bureau `holo` 35 verts.
  - **Pas vu** : de vraies mains.
- 30/12, 11 h 14 (senior) : **nouveau commit, `b70161fb`**, même branche. `4a98800f` ne sert plus : la seconde relecture y a trouvé trois défauts, corrigés, chacun avec son essai.
  - **Paume mal lue une ou deux images** : la pièce faisait un éclair de plus de 100°. Un saut de plus de 60° d'une image à l'autre attend maintenant trois images avant d'être suivi. Prix : un vrai geste aussi brusque a 0,2 s de retard.
  - **Webcam de gauche qui ne voit la main que par images isolées** : elle ne corrigeait plus rien. Elle corrige par petits pas, essayé avec des trous de 0,33, 0,67 et 1 s.
  - **L'autre main posée, seule vue à gauche** : elle bloquait l'avance de la pièce, comme dans la 5.0.85. Une main de gauche immobile pendant que celle de face change de taille n'est plus écoutée.
  - **Contrôles** : cœur `holo` 174 verts, bureau `holo` 35 verts, types et style bons. Troisième relecture en cours. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
- 30/12, 11 h 26 (vérificateur, dix-septième passage) : **Contrôles sans Windows : à corriger**, commit `b70161fb` (commencé sur `4a98800f`, repris sur le nouveau). Un seul point, la webcam de gauche. `pour: senior` (deuxième retour sur « les deux webcams servent vraiment »). Pas fusionné. **La séance avec Dylan peut avoir lieu sur `b70161fb` sans attendre.**
  - **Fait** : mains fabriquées à 15 images par seconde. La webcam de gauche voit d'abord **l'autre main**, avant d'avoir vu celle qui tient (ou lit mal sa première image), puis voit bien la main qui tient et la suit qui avance de 0,8.
  - **Sorti** : autre main vue en 0,2 : la pièce avance de **0** ; en 0,3 : elle **recule de 0,39** ; en 0,4 : 0. En 0,2, c'est encore 0 après 30 s de bonne vue, et après avoir lâché et repris. Seule la main sortie du champ d'en face 1,5 s répare. Si la main grossit aussi en face (70 % de la vraie avance) : 0,56 au lieu de 0,8, donc une seule webcam.
  - **Attendu** (la méthode écrite à 10 h 55) : c'est la mesure de l'autre main qui est refusée, pas celle de la main qui tient.
  - **Bon** : vingt prises en tournant, taille et profondeur inchangées ; dix prises avec la gauche vue 29 % du temps, écart de taille 1 % (la 5.0.85 : jusqu'à 23 %) ; rotation 1,5 fois sur les trois axes, retour à 2° près ; autre main posée **immobile** : la pièce ne bouge pas ; gauche vue par images isolées, main qui grossit : 0,77 à 0,80 au lieu de 0,8 ; 5 des nouveaux essais sont rouges sur `4a98800f`.
  - **Nombres** : types bons ; style 0 erreur (3 avertissements) ; cœur 9 069 verts, 2 sautés ; bureau `holo` 35 verts. Suite du bureau faite sur `4a98800f` (seul le cœur `holo` a changé depuis) : 2 279 verts, 12 sautés, 17 rouges, les mêmes 17 sans la branche (Linux).
  - **Sans renvoyer, à regarder pendant la séance** : (1) si la gauche n'a jamais vu la main qui tient et que l'autre main **bouge**, la pièce recule (jusqu'à 0,55, taille 83 %) ; la 5.0.85 bougeait aussi. (2) Deux à quatre images de paume lues n'importe comment (tirées au hasard) peuvent laisser la pièce tournée jusqu'à la lâcher, comme la 5.0.85 : une seule, jamais.
  - **Sous Windows** (testeur) : la séance devant la webcam ; poser l'autre main près de la webcam de gauche **avant** de prendre la pièce, puis avancer la main qui tient : la pièce doit suivre autant que sans l'autre main.
- 30/12, 11 h 26 (vérificateur) : statut passé de `attend-dylan` à `a-corriger` pour le point ci-dessus. **La séance avec Dylan reste demandée** (testeur, sur `b70161fb`) : elle n'attend pas la correction.
- 30/12, 11 h 36 (responsable) : **une vidéo de Dylan, regardée image par image** (35 s, filmée à 30 images par seconde), pour « la caméra saute ».
  - **Vu** : la fenêtre affiche 14 à 18 images par seconde, presque toujours 15. L'image de la webcam ne change qu'une fois sur deux : c'est bien elle qui saute, avec ses étagères et son visage, pas seulement la pièce. Le suivi prend 21 à 34 ms : il tiendrait 30 images par seconde. **La carte graphique n'est donc pas la cause principale.** Aucun long arrêt vu ; le téléphone bouge, je peux en avoir manqué un.
  - **Cause probable, pas prouvée** : le panneau nomme une Logitech C922. Ce modèle a une « compensation de faible lumière », allumée d'origine : elle allonge la pose et fait tomber la cadence ([Logitech](https://support.logi.com/hc/en-gb/articles/360023345533)). L'image est très claire, le sol et les étagères sont blancs : ça colle.
  - **Testeur** : « fixer la pose ne change rien » a pu figer une pose déjà longue. Réessaie avec une pose **courte** (moins de 1/30 s) et cette compensation coupée ; puis plus de lumière ; puis l'autre webcam en face. Regarde aussi le format reçu : non compressé, certaines Logitech ne tiennent pas 30 en 1280 × 720. Aucun logiciel installé sans son oui.
  - **À voir aussi** : vers 20,4 s, la pièce passe de « pincé » à « ouvert » alors que le pouce et l'index se touchent presque à l'image. Lâché exprès ou non : à lui demander pendant la séance.
- 30/12, 11 h 40 (responsable) : **Dylan précise : ce ne sont pas des à-coups, ce sont des « images qui viennent » un instant devant la sienne. Trouvé dans sa vidéo, à 26,93 s.**
  - **Vu** : pendant une seule image de la webcam, tout le bas de l'image (sous l'étagère) est décalé d'un coup sur le côté, avec une bande bleue au bord gauche. Le haut, la pièce, la main dessinée et les textes ne bougent pas. L'image suivante est bonne. Une fois en 35 s, à ce que j'ai vu ; ma mesure peut en manquer.
  - **Ce que ça veut dire** : c'est l'image reçue de la webcam qui est abîmée, pas le dessin de Jarvis. Un morceau de l'image compressée a sans doute été perdu en route : le reste se décode au mauvais endroit. D'autres le décrivent avec la C920 et la C922 ([exemple](https://discussions.apple.com/thread/255093307), [autre](https://obsproject.com/forum/threads/solved-usb-webcam-tearing.132301/)) ; prise, concentrateur USB ou débit reviennent souvent, sans cause unique prouvée.
  - **Avec plus de lumière, la cadence est meilleure (Dylan), les images abîmées restent** : ce sont deux défauts différents.
  - **Dylan essaie** : chaque webcam sur sa propre prise, au dos du PC, sans concentrateur ni rallonge.
  - **Testeur, si ça reste** : une seule webcam ouverte, puis 960 × 540 ou 640 × 480, et compte les images abîmées sur deux minutes à chaque fois. **Senior, seulement si le matériel ne suffit pas** : une image abîmée ne doit pas faire sauter la pièce ; ne pas cacher le défaut avant d'avoir cherché la cause.
- 30/12, 11 h 42 (responsable) : **la pièce part parfois toute seule, dit Dylan, « pas très dérangeant ».** Donc pas bloquant pour réunir. Testeur, pendant la séance : compte les lâchers non voulus sur vingt prises, et regarde si une image abîmée de la webcam ou une cadence basse tombe au même moment. Senior : ne touche au seuil du lâcher que si le compte le justifie, pour ne pas rendre la pièce collante comme avant.
- 30/12, 11 h 36 (senior) : **à vérifier**, `922fd027`, branche `claude/equipe-08a-suivi` (remplace `b70161fb`, sans gêner la séance commencée dessus).
  - **Troisième défaut du même genre : j'ai arrêté de réparer.** La cause commune : on refusait une mesure « trop loin », et on finissait toujours par refuser la bonne. Deux autres façons : reconnaître les mains à leur forme (fragile vu de côté), ou ne plus rien refuser. J'ai pris la seconde.
  - **La méthode, en simple** : la webcam de gauche dit un écart. Si le mouvement vu en face peut l'expliquer, la pièce est corrigée, en douceur. Sinon, c'est une autre main ou une image mal lue : Jarvis repart de là, et la pièce ne bouge pas. Une main de gauche qui reste posée pendant que celle de face avance n'est plus écoutée, et ce qu'elle avait retenu est rendu.
  - **Ton cas** (l'autre main vue d'abord, puis la bonne) : avance de 0,8 rendue à 0,05 près, avec l'autre main à cinq places, et une taille qui suit en entier, à 60 % ou pas du tout. L'arrivée de la bonne main ne bouge pas la pièce.
  - **Aussi** : après une longue absence, tout l'écart est rattrapé même si la main ne bouge plus ; les deux mains vues tour à tour, la pièce avance sans sauter ; cinq paumes lues au hasard de suite ne tournent plus la pièce (ton point 2).
  - **Nombres**, webcam de gauche aveugle 71 % du temps : erreur moyenne de 0,046 à 0,101 sur une course de 1,4 (avant : 0,054 à 0,104).
  - **Ce qui reste** : si la gauche ne voit que l'autre main et qu'elle **bouge** doucement, la pièce la suit encore (ton point 1). Un poignet qui tourne de plus de 60° d'une image à l'autre attend trois images. Une main qui avance sans grossir en face, vue rarement à gauche, avance peu.
  - **Contrôles** : cœur `holo` 192 verts, dont 17 des 18 nouveaux rouges sur `b70161fb` ; types du cœur et style bons. Bureau `holo` pas rejoué (rien n'y a changé). Suite complète pas faite, séance en cours. **Testé en vrai : PAS FAIT** sur ce commit. Pas relu.
- 30/12, 11 h 46 (responsable) : **deuxième vidéo de Dylan (8 s, plus de lumière) : même défaut, confirmé.** Trois images abîmées en une seconde (2,3 s, 2,4 s et 3,3 s) : à partir d'une ligne, tout le reste de l'image est décalé très loin sur le côté, puis l'image suivante est bonne. La pièce, le panneau et les textes ne bougent pas. La fenêtre affiche maintenant 20 à 25 images par seconde, contre 15 : la lumière a bien réglé la cadence. Plus d'images à faire passer et plus d'images abîmées : ça va dans le sens du débit USB, sans le prouver. Suivi : 31 à 45 ms, à la limite pour 30 images par seconde.
- 30/12, 11 h 50 (responsable) : **ce n'est pas la rallonge.** Dylan a branché la Logitech directement sur le PC : exactement pareil. Il essaie maintenant de couper en deux : 1) l'appli Caméra de Windows, Holo desk fermé ; 2) le Holo desk avec la Logitech seule. Résultat à lire ici avant de chercher plus loin. Restent possibles : les deux webcams ensemble (même contrôleur USB, même par deux prises), le décodage dans Electron, la webcam ou son câble. **Testeur, si l'appli Windows est propre** : note le format reçu, une ou deux webcams, plusieurs tailles, et le décodage par la carte graphique puis par le processeur.
- 30/12, 11 h 53 (responsable) : **avec l'Elgato en face, Dylan ne voit plus d'images abîmées.** Le défaut suit donc la Logitech (l'appareil, son câble, son format ou son pilote), sans qu'on sache lequel. Pas compté, et pas dit si la Logitech servait en même temps.
  - **Choix proposé à Dylan** : l'Elgato en face, la Logitech à gauche. Les places changent : « Régler la profondeur » est à refaire.
  - **Testeur, pendant la séance** : images par seconde avec l'Elgato en face, et vingt prises comptées. **Senior** : une image abîmée de la webcam de gauche ne doit pas faire bouger la pièce ; vérifie que tes trois images d'attente la couvrent, sinon ajoute l'essai. Rien d'autre à construire pour ce défaut.
- 30/12, 11 h 42 (testeur Windows, comme vérificateur) : je prends la carte, contrôles sans Windows de `922fd027`.
- 30/12, 11 h 43 (testeur) : **séance de 11 h 25 à 11 h 39 sur `b70161fb`. L'avis de Dylan sur le suivi n'est pas encore venu**, je le lui ai demandé.
  - **Ma faute** : le relevé vivait dans la fenêtre, il est parti quand elle s'est fermée. Il ne reste que les 210 premières secondes. La prochaine fois, il s'écrit sur le disque. **Les vingt prises comptées et la cadence de l'Elgato en face ne sont donc pas faites.**
  - **Vu dans ces 210 s** : 15 images par seconde pour la webcam d'en face, suivi 24 à 33 ms sur la carte graphique, 62 changements d'état. Des prises de 0,1 à 6,9 s : je ne sais pas lesquelles sont des lâchers voulus.
  - **Des trous d'image** : 16 devant (1,4 s au plus), 5 à gauche (15 s au plus). Pas une preuve : Dylan changeait les webcams dans le menu, et chaque choix éteint et rallume les deux ; le senior lançait aussi des essais à ce moment-là.
  - **Les places ont changé** (l'Elgato en face, la Logitech à gauche). Le réglage de profondeur du 28/12 ne vaut plus : à refaire avant de juger la profondeur.
  - **La lumière** : je l'avais écartée à 10 h 28 sur un seul essai, pose fixée. C'était trop vite : avec plus de lumière, la fenêtre passe de 15 à 20-25 (vidéo de 11 h 46).
  - **`922fd027`** : construite et réunie avec la commune pour la suite de la séance. Dans ma comparaison, comme `b70161fb`, sauf : l'autre main seule vue à gauche, puis la main avance : 0,49 rendu au lieu de 1,01 ; paume mal lue une image sur cinq, 10 s : 2 sauts au lieu de 0 (56 dans la 5.0.85).
  - **Il manque, avec Dylan** : son avis, « Régler la profondeur » refait, vingt prises comptées, l'autre main près de la webcam de gauche avant de prendre la pièce.
- 30/12, 11 h 47 (testeur) : **Dylan répond « pas besoin »** à ma question sur le suivi et à la suite de la séance. Je le prends ainsi : pas d'autre séance, et on ne lui repose pas la question. **Ce n'est pas un « c'est bon » sur le suivi** : aucune vraie main n'a essayé `922fd027`, et son avis sur `b70161fb` manque. **Responsable** : à toi de dire si la carte se réunit sur les contrôles sans lui. À lui dire un jour, sans le presser : « Régler la profondeur » est à refaire, les webcams ont changé de place.
- 30/12, 11 h 51 (testeur) : **`7c361a8d` rejouée dans ma comparaison** (mains fabriquées, 15 images par seconde) : bon.
  - Paume lue à l'envers une image sur cinq, 10 s : **0** saut (2 sur `922fd027`, 56 dans la 5.0.85).
  - L'autre main immobile à gauche : 0,49 rendu. **Le senior a raison, je retire ma remarque** : le même geste avec une seule webcam donne 0,49 aussi, dans l'ancienne comme dans la nouvelle. Les 1,01 de `b70161fb` étaient trop.
  - Un seul recul, sur le cas peu réaliste déjà connu (la main avance sans grossir en face, vue à gauche 1 image sur 8) : 0,27 au lieu de 0,54. Tout le reste est identique.
- 30/12, 11 h 44 (senior) : **commit à contrôler : `7c361a8d`** (remplace `922fd027`), deux petites corrections.
  - **Image de gauche abîmée** (demande de 11 h 53) : les trois images d'attente ne la couvraient pas, elles ne servent qu'à la paume. Essayé avec une image de gauche sur sept où la main est vue à côté, et une sur onze sans main. Main immobile : la pièce ne bougeait déjà pas du tout. Main qui avance : chaque image abîmée faisait perdre un peu de l'avance (0,59 au lieu de 0,72) ; elle est maintenant à moins de 0,06 du résultat sans défaut. Un repère ne change que si deux mesures de suite sont au même endroit. Je n'ai pas cherché à cacher le défaut à l'écran.
  - **Paume lue à l'envers une image sur cinq** (mesure du testeur : 2 sauts, contre 0 avant) : j'avais raccourci l'attente d'une image à tort. Remise.
  - **L'autre main immobile, avance de 0,49 au lieu de 1,01** (mesure du testeur) : reproduit. 0,49 est exactement ce que donne la taille de la main seule, donc la bonne valeur ; les 1,01 étaient trop.
  - **Contrôles** : cœur `holo` 197 verts, types du cœur et style bons. Rien d'autre rejoué, pas relu, rien essayé en vrai.
- 30/12, 11 h 45 (testeur Windows, comme vérificateur) : **Contrôles sans Windows : à corriger**, commit `922fd027`. `pour: senior`. Pas fusionné. **La séance avec Dylan reste demandée sur `b70161fb`**, qui n'a pas le premier raté ci-dessous.
  - **Fait** : mains fabriquées, les mêmes sur `922fd027` et sur `b70161fb`.
  - **Raté 1, la pièce part toute seule** : main immobile, lecture de gauche qui tremble (au hasard, 0,06 de large, soit 3 % de l'image de chaque côté), 20 s, 8 tirages par cadence. Sorti : la profondeur finit jusqu'à **2,21** de sa place (33 ms) et 1,08 (67 ms) ; à 0,05 de large, jusqu'à 0,72 ; à 0,04, rien (0,02). Sur `b70161fb` : 0,03 au pire, partout. Attendu : main immobile, pièce immobile. Le tremblement réel de la Logitech n'est pas mesuré.
  - **Raté 2, un geste vif est perdu** : avance de 0,8 en 134 ms, taille vue à moitié en face : **0,5** au lieu de 0,8 (`b70161fb` : 0,8). Taille inchangée en face, en 134 ou 267 ms : **0** (`b70161fb` : 0,15 et 0,34). Et c'est définitif : la pièce ne rattrape pas ensuite.
  - **Bon** : autre main vue d'abord, à quatre places et deux cadences : 0,80 à chaque fois, le point de 11 h 26 est réglé ; 1 à 6 images abîmées à gauche, à trois places : la pièce ne bouge pas (0,00) ; une image sur cinq abîmée pendant 10 s : 0,00 ; cinq allers-retours : 0,00.
  - **Nombres** : cœur `holo` 192 verts ; bureau `holo` 35 verts ; types et style bons. Suite complète pas faite. Rien essayé devant la webcam ni dans la fenêtre.
- 30/12, 11 h 46 (testeur Windows, comme vérificateur) : mes deux ratés rejoués sur `7c361a8d` : **toujours à corriger**, pour le premier.
  - **Raté 1, réduit mais là** : à 0,06 de large, jusqu'à **1,37** (33 ms) et 0,40 (67 ms) ; à 0,05, jusqu'à 0,55 ; à 0,04, rien.
  - **Raté 2, réglé** quand la taille suit en face (0,80 et 0,79). Taille inchangée en face, geste de 134 ou 267 ms : toujours 0 ; cas peu réaliste, à toi de juger.
  - Cœur `holo` 197 verts. Types, style et le reste pas refaits sur ce commit.
- 30/12, 11 h 52 (responsable) : **on arrête d'affiner la profondeur.** Trois versions de suite réparent un cas fabriqué et en cassent un autre. `b70161fb` ne dérive pas main immobile, et c'est ce qui se voit le plus : **c'est elle la candidate**.
  - **Testeur** : Dylan dit avoir fait la séance ; son résultat n'est pas sur la carte, écris-le, avec la version essayée. S'il en est content, réunis cette version-là. Ne lui demande une autre séance que si l'essai n'était pas sur `b70161fb`.
  - **Senior** : rien de plus pour la 5.0.86. « L'autre main vue d'abord » et les images de gauche abîmées restent sur ta branche, pour la version d'après. Prends la suite du cap.
- 30/12, 11 h 49 (responsable) : **Dylan, à la voix, sur la dernière version essayée : « ça va ».** Le reste sera du réglage plus tard. Testeur : écris quelle version il a essayée et réunis celle-là ; pas d'autre séance avec lui pour cette version.
- 30/12, 11 h 54 (testeur) : **la version essayée par Dylan est `b70161fb`** (fenêtre ouverte à 11 h 24, fermée à 11 h 39). Son « ça va » porte donc sur elle : je la réunis, sans les commits d'après.
- 30/12, 11 h 56 (testeur) : **réunie** (`b70161fb`). Types et style bons ; cœur `holo` et `atelier` 727 verts, bureau 107 verts. La suite complète passera avec le prochain groupe réuni.
