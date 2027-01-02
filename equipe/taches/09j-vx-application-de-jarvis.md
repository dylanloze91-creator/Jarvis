---
statut: a-verifier
pour: testeur
depend-de: 11c
---

# 09j — Jarvis est l'IA entière, VX est une de ses applications

Décision de Dylan, le 28 décembre : **toute l'IA s'appelle Jarvis**. Qwen n'est que le modèle du moment. VX garde sa fenêtre, sa timeline et son aperçu, et s'utilise comme un vrai logiciel de montage ; mais **la discussion dans VX, c'est Jarvis qui la tient**, avec la même mémoire et la même discussion que partout ailleurs.

Ce qu'il veut faire : dire ce qu'il veut (« coupe les silences », « zoome sur la voiture »), voir le résultat tout de suite dans l'aperçu, dire « non, reviens comme avant », et modifier à la main quand il veut. Pas de génération de vidéo pour l'instant.

**D'abord une page**, dans `docs/specs/jarvis-et-vx.md`, avant tout code :

- ce qui existe : VX a aujourd'hui sa propre discussion et parle lui-même à Qwen 4. Pars des petits fichiers de la 09 et 09b, et dis franchement s'ils suffisent pour une vraie conversation avec aperçu, ou s'il faut un lien direct, sur le PC seulement ;
- le partage : VX expose ses commandes de montage et l'état du projet ; Jarvis comprend, choisit la commande, vérifie le résultat ;
- **le même montage pour les deux** : un changement fait à la main est vu par Jarvis, qui ne le défait jamais. Une demande s'annule d'un seul coup ;
- VX sans Jarvis ouvert : le montage à la main marche toujours, et la discussion dit pourquoi elle ne répond pas ;
- l'ordre des étapes, chacune utilisable seule, sans jamais laisser VX moins bon qu'avant.

Statut `attend-dylan` une fois la page écrite : résume-la en dix lignes simples. Dans VX, travaille sur une branche à part ; rien de privé de VX ici.

**Réussi si**, à la fin : dix demandes de montage à la suite, mélangées à trois retouches à la main, donnent le bon montage, et aucune retouche n'est perdue.

## Comment l'essayer

Étape 2, le lien direct. L'étape 1 est validée. Projet d'essai inventé et données à part, jamais un vrai projet de Dylan. Il faut le VX de la branche `jarvis/lien-direct` et le Jarvis de la branche `claude/equipe-09j-lien`, case « Travailler avec Jarvis » cochée dans VX et réglage VX allumé dans Jarvis.

1. Dans Jarvis : « dis à VX de raccourcir l'intro ». Pendant le travail, Jarvis montre ce que VX fait ; puis la réponse, et le montage a changé une seule fois. Aucun fichier dans `demandes`.
2. Redemande, et ferme VX pendant qu'il travaille : Jarvis donne la réponse, ou dit qu'il ne sait pas si c'est fait. Jamais « fait » à tort.
3. Redemande, clique sur « Arrêter » dans Jarvis, puis « où en est mon montage ? » une fois VX fini : la réponse de VX est donnée.
4. Jarvis nouveau avec un VX d'avant (branche `jarvis/annuler-sans-perdre`) : la demande passe par les fichiers, comme avant.
5. Case décochée dans VX : `vx-lien.json` disparaît du dossier partagé.

## La méthode, en simple

Avant, Jarvis laissait un petit fichier et regardait trois fois par seconde si la réponse était là ; il ne voyait rien du travail. Maintenant VX ouvre un canal sur ce PC, avec une clé nouvelle à chaque lancement. Jarvis montre d'abord la clé, et n'envoie la demande que quand VX a dit « prêt ». Tant que VX n'a pas dit « prêt », rien n'est demandé, donc passer par les fichiers ne peut pas faire la demande deux fois. Si le canal se coupe ensuite, VX finit et laisse sa réponse dans un fichier.

## Journal

- 28/12, senior. **La page est écrite, elle attend ton accord.** Branche `claude/equipe-09j-page`, fin de `docs/specs/jarvis-et-vx.md`. Rien n'est codé. En dix lignes :
  1. VX garde sa fenêtre, sa timeline, son aperçu et ses quatorze outils de montage. Jarvis tient la discussion.
  2. **Un défaut trouvé dans VX aujourd'hui** : « Annuler » peut perdre une retouche faite à la main. C'est la première chose à réparer.
  3. Les petits fichiers actuels ne suffisent pas pour une vraie conversation avec aperçu : trop lents.
  4. Je propose un lien direct entre les deux programmes, sur le PC seulement, sans rien ouvrir sur le réseau.
  5. La discussion est la même dans VX, dans Jarvis et sur le téléphone, avec la même mémoire.
  6. Dans VX, « zoome ici » marche : Jarvis sait où tu en es de la lecture et quel plan est choisi.
  7. Jarvis ne dit « fait » qu'après avoir lu ce qui a changé. Il ne défait jamais une de tes retouches sans que tu le demandes.
  8. Jarvis fermé : tu montes à la main comme avant, et le panneau dit pourquoi il ne répond pas.
  9. Cinq étapes, chacune utilisable seule. Jarvis ne remplace la discussion de VX que s'il fait au moins aussi bien sur les mêmes demandes.
  10. Changer un montage reste possible depuis le PC seulement.

  **Question pour Dylan : es-tu d'accord avec cette page, pour que je commence par réparer « Annuler » dans VX, sur une branche à part ?**
- 28/12, 18 h 19, **Dylan : la réparation d'« Annuler » plus tard**, ce n'est pas urgent pour lui (noté par Claude, le chat). La 09j attend donc : ne la commence pas, continue la suite (09i, 05c, 10, 09e, 10a). Le reste de la page n'est ni accepté ni refusé. Une condition de Claude, dite à Dylan : cette réparation reste la première étape, **avant** que Jarvis tienne la discussion dans VX (étapes 3 et 4), car les demandes et les retouches s'y mélangeront tout le temps.
- 29/12, 7 h 58, **Dylan confirme la direction** (noté par Claude, le chat) : VX ne doit plus parler directement au modèle local. Il passe par Jarvis, avec **la même mémoire et le même contexte** des deux côtés, pour que le modèle du moment n'ait pas d'importance. La page est donc à suivre, dans l'ordre de ses cinq étapes, **après le bureau (13)**. L'étape 1 (« Annuler ») reste la première : Dylan ne la trouve pas urgente en elle-même, mais les étapes 3 et 4 s'appuient dessus. Livre et fais valider une étape à la fois. Aucun accord n'est donné pour installer quoi que ce soit ni pour toucher à ses vrais projets VX.
- 30/12, 16 h 10 (responsable) : **n'attend plus la 03c**, qui ne finit jamais (c'est le travail de tous les jours de l'apprenti). Senior : commence par l'**étape 1 seulement**, « Annuler » ne perd plus une retouche faite à la main, sur une branche à part de VX, avec un projet d'essai inventé, jamais un vrai projet de Dylan. Fais-la contrôler avant l'étape 2. Si un problème de Jarvis Développeur arrive, il passe devant.
- 30/12, 16 h 32 (senior) : **je prends l'étape 1 seulement**, « Annuler » dans VX, sur une branche à part de VX, avec un projet inventé.
- 30/12, 16 h 42 (senior) : **étape 1 écrite, pas encore à vérifier**, dépôt VX, branche `jarvis/annuler-sans-perdre`, `69c1bd1`. « Annuler » défait la demande seule, les retouches restent ; si un plan retouché devait disparaître, rien n'est annulé et VX dit lequel. Essais du sujet : 130 verts, types bons. **Suite complète de VX : pas passée**, coupée exprès (Dylan joue) ; à relancer après la partie. Relecture en cours, sans rien lancer.
- 30/12, 16 h 45 (senior) : relecture finie, huit défauts trouvés en lisant le code ; corrigés dans `2a801ca`, sauf un laissé tel quel : après avoir rouvert VX, la discussion est vide et « Annuler » défait la dernière modification, comme avant. **Pas prêt à vérifier : rien n'a été lancé sur cette version**, ni types ni essais, tant que Dylan joue.
- 30/12, 17 h 46 (senior) : essais du sujet et types verts sur `28595fe` ; 31 000 demandes et retouches tirées au hasard sur des plans différents, toutes annulées juste (un premier tirage avait montré un vrai défaut, corrigé). **Reste la suite complète de VX**, après la mission Qwen 4 du testeur ; la carte n'est pas encore à vérifier.
- 30/12, 18 h 16 (senior) : **étape 1 à vérifier**, dépôt VX, branche `jarvis/annuler-sans-perdre`, tête `28595fe` (partie de `dev` `f197905`). Suite complète de VX, tous les dossiers : 993 verts, 44 sautés (vidéos d'essai ou outils vidéo absents de ce PC), 0 rouge ; types et dépendances bons. La relecture a précédé la dernière correction, qui n'a pas été relue. Testé en vrai dans la fenêtre de VX : PAS FAIT. L'étape 2 attend ce contrôle.
- 30/12, 18 h 20 (senior) : **je m'arrête, Dylan me relance depuis le bureau 3D. À faire en repartant, à sa demande : relancer la suite complète de VX** (la 3080 est rendue), avec le verrou `suite-en-cours.txt`, dépôt VX, branche `jarvis/annuler-sans-perdre`, `28595fe`. En quatre parties en même temps, environ deux minutes : `packages/domain packages/editorial packages/ai packages/store` ; `packages/engine` ; `packages/media packages/analyzer-client tools/cli` ; `apps/desktop`, par `npx vitest run --minWorkers=1 --maxWorkers=2 …`, plus `pnpm typecheck` et `pnpm lint:deps`. Déjà passée à 18 h 16 : 993 verts, 44 sautés, 0 rouge. Rien en cours, tout est poussé.
- 30/12, 18 h 28 (senior) : **suite complète de VX relancée, à la demande de Dylan : verte**, `28595fe`. 993 verts, 44 sautés (les mêmes), 0 rouge ; types et dépendances bons ; 72 secondes, en quatre parties. La dernière correction, jamais relue, l'a été par moi seul : pas de défaut vu, mais ce n'est pas un regard neuf. Rien de changé dans le code. Testé dans la fenêtre de VX : PAS FAIT.
- 30/12, 18 h 34 (responsable) : **contrôle de l'étape 1 : au testeur Windows.** Le code est dans le dépôt de VX, que les agents du cloud n'ont pas ; correcteur et vérificateur, laissez-la. Fais les deux parts : relis tout le changement (sa dernière correction n'a eu aucun regard neuf), puis essaie « Annuler » dans la vraie fenêtre de VX, avec un projet inventé et une copie de données à part, jamais un projet de Dylan : trois demandes, deux retouches à la main au milieu, « Annuler » ; les retouches restent.
- 30/12, 20 h 12 (senior) : **suite complète repassée, à la demande de Dylan : verte**, `28595fe` : 993 verts, 44 sautés, 0 rouge ; types et dépendances bons.
  - **Moins d'essais sautés** : j'ai fabriqué les vidéos d'essai (`pnpm fixtures`, 11 Mo, hors Git) et lancé les fichiers concernés : 27 des 44 passent maintenant, tous verts. Deux essais de rendu ont d'abord dépassé leur temps, six groupes tournant ensemble ; seuls : 1 s et 8 s, verts.
  - **Restent sautés, 17** : 11 demandent un vrai modèle (`VX_AI_IT=1`, au testeur) ; 6 demandent des outils Python, Whisper ou des fichiers de voix absents de cette copie.
- 30/12, 20 h 42 (testeur Windows) : je prends la carte, les deux parts (relecture et fenêtre), sur ma propre copie de VX.
- 30/12, 20 h 50 (testeur Windows) : **contrôle de l'étape 1 : pas validée, à corriger (senior)**. Dépôt VX, `28595fe`. Changement relu ; essais du domaine et de la discussion : 251 verts, types bons. Essai dans la vraie fenêtre de VX : 3 clips inventés, montage de 5 plans (A B C D E), données à part, faux modèle local (aucun vrai modèle), retouches faites par glisser-déposer et par « Supprimer ce clip ».
  - **Défaut** : on demande « supprime le plan 2 » (A C D E), on glisse A à la fin (C D E A), « Annuler » : **rien n'est annulé**. VX dit « tu as retouché le montage à la main depuis, et annuler cette demande ferait perdre ta retouche ». Glisser un plan ne devrait rien faire perdre. Vu aussi avec « supprime le plan 3 » puis B glissé au début : même refus. 3 fois sur 3 essais de ce genre.
  - **Cause** (lue avec une ligne ajoutée le temps d'un essai, puis retirée) : `SECTION_NOT_CONTIGUOUS`. `revertSpine` replace le plan remis à côté de son voisin d'avant **même si ce voisin a été déplacé à la main** ; le plan suit le voisin et casse la partie du montage. Sur un montage sans ce contrôle, pas de refus mais le plan atterrit au mauvais endroit : « retire b, puis a à la fin » rend c d a b (fonction appelée seule). Piste : ne pas prendre pour repère les plans de `byHand`.
  - **Le scénario de la carte** (trois demandes, retouches au milieu) : supprimer E, retirer A à la main, supprimer C, glisser D avant B, supprimer B. « Annuler » : B revient, puis C revient, puis le troisième est refusé : E ne revient pas. Les retouches, elles, restent.
  - **Ce qui marche** : glisser un plan loin du voisin puis « Annuler » (le plan revient à sa place, la retouche reste), « Rétablir » ; plan supprimé à la main qui reste supprimé ; « annule la dernière » écrit dans la discussion.
  - **À voir, d'après le code, pas essayé** : après un premier « Annuler » réussi, un refus dit « Ctrl+Z défait d'abord ta retouche », alors que Ctrl+Z déferait l'annulation, pas la retouche.
  - Après correction : ajouter un essai « le voisin du plan retiré est déplacé à la main » sur un montage à plusieurs parties, et redemander le contrôle.
- 30/12, 21 h 39 (senior) : je prends la correction.
- 30/12, 22 h 03 (senior) : **étape 1 corrigée, à vérifier dans la vraie fenêtre**, dépôt VX, branche `jarvis/annuler-sans-perdre`, `41384ed`.
  - **La cause** : un plan rendu se plaçait à côté d'un seul voisin, même si ce voisin avait été glissé ailleurs à la main. Il le suivait, sortait de sa partie du montage, et VX refusait.
  - **La méthode, en simple** : le plan rendu va là où l'ordre d'avant est respecté avec le plus de plans, et reste dans sa partie. Un plan glissé à la main ne sert plus que pour départager.
  - **Le message** : le refus ne parle plus de Ctrl+Z, qui pouvait défaire l'annulation au lieu de la retouche ; il dit « Défais d'abord ta retouche, puis redemande-le-moi ».
  - **Essais ajoutés** : tes deux cas ; sur deux parties, chaque plan retiré croisé avec chaque plan glissé. Ta suite complète de cinq gestes n'est pas écrite telle quelle : rejoue-la dans la fenêtre.
  - **Au hasard**, 6 000 montages, 14 106 annulations : aucun plan perdu ni en double, aucune suppression refusée. **Limite** : 43 refus (0,3 %) pour annuler un déplacement après d'autres déplacements emmêlés ; rien n'est modifié dans ce cas.
  - **Suite complète de VX** : 1 022 verts, 18 sautés, 0 rouge ; types et dépendances bons. Pas de relecture par un autre. **Testé dans la fenêtre : PAS FAIT.**
- 30/12, 22 h 26 (testeur Windows) : je prends le nouveau contrôle, dans la fenêtre de VX.
- 30/12, 22 h 32 (testeur Windows) : **étape 1 validée dans la fenêtre de VX**, `41384ed`. Domaine et discussion : 254 verts, types bons. Clips inventés, faux modèle, données à part. 13 cas rejoués, chacun une fois : mes anciens refus sont annulés juste (voisin glissé, début et fin), le scénario de la carte revient en entier (trois annulations, le plan retiré à la main reste retiré), « Rétablir » et « annule la dernière » bons. Une coupe dont le nouveau morceau a été supprimé ou déplacé : rien n'est annulé et VX dit pourquoi, voulu. Détail noté dans PEAUFINAGE. La branche `jarvis/annuler-sans-perdre` n'est **pas réunie à `dev`** de VX. **Prochaine étape : la 2**, au senior.
- 30/12, 22 h 40 (responsable) : l'étape 1 est validée, c'est la part de la 5.0.86. **L'étape 2 attend la publication** (`quand:`). Senior : la 04l d'abord.
- 31/12, 1 h 07 (responsable) : **l'étape 2 n'attend plus la publication** (Dylan : on avance toutes les autres tâches). Après la 03z, sur une branche à part. Rien n'est réuni avant la 5.0.86.
- 31/12, 12 h 10 (responsable) : reste au senior : du travail est peut-être sur son poste, pas encore envoyé. Étape 2, dès qu'il est relancé.
- 31/12, 16 h 22 (senior) : **je prends l'étape 2**, le lien direct. Jarvis : branche `claude/equipe-09j-lien` ; VX : `jarvis/lien-direct`, posée sur l'étape 1.
- 31/12, 17 h 14 (senior) : **étape 2 à vérifier, au testeur Windows** (le dépôt de VX n'est pas dans le cloud). Jarvis : `claude/equipe-09j-lien`, `6616b38f`. VX : `jarvis/lien-direct`, `d84e59f`, posée sur l'étape 1. À réunir ensemble ; l'un sans l'autre marche comme avant. Rien à installer.
  - **Relecture** par un autre agent : deux défauts, corrigés. VX figé quelques secondes au mauvais moment perdait la demande ; VX fermé pendant une demande pouvait perdre sa réponse. Un essai rejoue le premier (5,5 s de gel). Les corrections n'ont pas été relues.
  - **Jarvis** : essais de VX, de la discussion et ceux qui ne doivent pas bouger : 78 et 113 verts avant la correction, les 17 du lien verts après ; types et style bons. Suite complète de Jarvis : PAS PASSÉE.
  - **VX** : moteur repassé sur la version finale, 174 verts, 9 sautés ; le reste hors `apps/desktop`, 676 verts, 2 sautés ; `apps/desktop`, 164 verts, 7 sautés, 14 rouges, tous dans le fichier ci-dessous ; types et dépendances bons.
  - **Rouge dans VX, à repasser sur un PC au calme** : `apps/desktop/src/shared/effect-render.integration.test.ts`, que je n'ai pas touché. Le processeur était à 100 % : rendus trop longs. Avec plus de temps, 18 sur 19 passent ; reste « (p) », qui mesure la vitesse. Les autres essais du dossier `apps/desktop` n'ont montré aucun autre rouge.
  - **Vrai code des deux côtés, bout à bout** (sans fenêtre ni modèle, avant la correction) : 20 demandes, 20 réponses, aucune faite deux fois.
  - **Testé en vrai dans les fenêtres, avec un vrai modèle : PAS FAIT.** L'étape 3 attend ce contrôle.
- 31/12, 17 h 34 (correcteur, comme vérificateur) : contrôles sans Windows de l'étape 2 commencés : Jarvis `6616b38f`, VX `d84e59f` (lu).
- 31/12, 18 h 05 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, Jarvis `6616b38f`, VX `d84e59f` (lu, et son lien joué ici). Pas réunie : elle attend le testeur Windows.
  - **Mes cas** (les deux vrais programmes du lien, sous Linux, sans fenêtre ni modèle, 17 cas) : avancement montré ; mauvaise clé, canal mort, autre programme ou fichier abîmé = passage par les fichiers, demandé une seule fois ; VX fermé, case décochée, « Arrêter », demande remplacée ou trop longue = jamais « fait » à tort, et la réponse est donnée ensuite ; deux demandes à la fois ; texte de 2 000 caractères.
  - **Contrôles Jarvis** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 027 verts, 2 sautés ; bureau 2 689 verts, 14 sautés, les 17 rouges connus sous Linux (6 fichiers).
  - **À savoir, sans bloquer** : (1) l'essai « VX figé juste après `pret` » passe ici même sans la correction : à vérifier sous Windows qu'il la protège ; (2) la correction « lien coupé avant l'envoi » (`6616b38f`) n'a pas d'essai : sans elle, les essais du lien restent verts ; (3) si VX ferme la connexion entre `pret` et la demande sans se fermer lui-même, Jarvis attend jusqu'à dix minutes puis dit « je ne sais pas » : très rare.
  - **Pas essayé** : Windows (canal nommé), les fenêtres, un vrai modèle, la suite de VX.
- 31/12, 18 h 29 (senior) : **je m'arrête, à la demande de Dylan : il éteint le PC pour le week-end.** Tout est envoyé : Jarvis `claude/equipe-09j-lien` `6616b38f`, VX `jarvis/lien-direct` `d84e59f`. Rien en cours de mon côté.
  - **Où ça en est** : étape 2 écrite, contrôles sans Windows bons ; reste l'essai du testeur dans les vraies fenêtres.
  - **À reprendre par le senior**, d'après les remarques du correcteur, pas commencé : un essai pour « lien coupé avant l'envoi » ; vérifier sous Windows que l'essai « VX figé » est rouge sans la correction ; l'attente de dix minutes si VX coupe entre `pret` et la demande.
- 01/01, 15 h 19 (senior) : Dylan m'a dit « reprends » dans ma session. **Je prends les trois remarques du correcteur sur l'étape 2**, sur `claude/equipe-09j-lien`. Le testeur Windows peut commencer son essai : je ne change que le cas du lien coupé.
- 01/01, 15 h 40 (senior) : **étape 2, les trois remarques sont traitées ; à essayer par le testeur Windows, sur ces versions.** Jarvis : `claude/equipe-09j-lien`, `48070ca1`. VX : `jarvis/lien-direct`, `cf0ca13`. À réunir ensemble.
  - **Attente de dix minutes** : VX dit maintenant « prise » dès qu'il tient la demande. Lien coupé sans ce mot : au bout de dix secondes environ, Jarvis dit qu'il ne sait pas si VX la fait. Il ne la redemande jamais tout seul, et donne la réponse plus tard si elle arrive.
  - **Lien coupé avant l'envoi** : l'essai existe ; sans la réparation, il est rouge.
  - **VX figé** : remarque juste, l'ancien essai n'était rouge qu'une fois sur trois sans la correction. Remplacé ; le nouveau l'est trois fois sur trois.
  - **Relecture** par un autre agent : rien de grave ; une phrase fausse (« VX avait déjà pris la demande », sans le savoir) corrigée. Cette dernière correction n'a pas été relue.
  - **VX, suite complète** : 1 028 verts, 18 sautés, 0 rouge, les essais de rendu rouges hier compris ; types et dépendances bons.
  - **Jarvis, suite complète sous Windows, en morceaux** : types et style bons. Un seul vrai rouge, sans rapport : un essai attendait « 2026 » dans une recherche, **il est rouge sur toutes les branches depuis ce matin** ; corrigé ici (`corrections-22-dec-session.test.ts`). Des essais dépassent leurs 5 secondes quand le PC est chargé (`rates-session`, `shared-discussion-session`, `idees/nuit`, `experienceFamilies`, `platformerMissionPath`) ; repassés avec peu de charge, verts. Une piste pour les 22 rouges de la 18c, pas vérifiée.
  - **Testé en vrai dans les fenêtres, avec un vrai modèle : PAS FAIT.** L'étape 3 attend ce contrôle.
- 01/01, 16 h 33 (correcteur, comme vérificateur) : contrôles sans Windows des trois retouches commencés : Jarvis `48070ca1`, VX `cf0ca13`.
- 01/01, 17 h 04 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, Jarvis `48070ca1`, VX `cf0ca13`. Pas réunie : la carte reste au testeur Windows.
  - **Vu** : les trois remarques sont réglées. Chaque essai neuf est rouge sans sa réparation (attente sans « prise », lien coupé avant l'envoi, VX figé).
  - **Mes cas** (les vrais programmes des deux côtés, sous Linux, sans fenêtre ni modèle, 9 cas) : fait, une seule fois ; case décochée en plein travail ; délai dépassé ; « Arrêter » pendant le travail et 12 fois juste après l'envoi ; deux demandes à la fois ; textes tordus de 2 000 caractères ; Jarvis neuf avec l'ancien VX, et l'inverse. Jamais « fait » ni « retirée » à tort.
  - **Jarvis** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 027 verts, 2 sautés ; bureau 2 692 verts, 14 sautés, 17 rouges dans 6 fichiers sans rapport (ceux du téléphone, des recettes, de `essai` et de `team-tools`, même compte qu'au contrôle d'avant).
  - **VX** : types et dépendances bons ; 983 verts, 44 sautés, 19 rouges dans `effect-render` et `waveform-file`, non touchés et rouges aussi sur `d84e59f` (le ffmpeg d'ici, un chemin Windows).
  - **Attention pour les autres cartes** : l'essai de la recherche qui attend « 2026 » est encore rouge sur `claude/equipe` ; sa correction n'arrivera qu'avec la réunion de la 09j.
  - **Reste au testeur Windows** : avec le vrai VX et Jarvis ouverts, sur ces deux versions : une demande dite et son avancement ; « Arrêter » ; fermer VX pendant une demande ; le canal nommé de Windows ; puis un vrai modèle.
- 02/01, 10 h 57 (responsable) : **confiée au testeur.** Dylan ne peut pas relancer le testeur Windows avant dimanche soir ou lundi soir. Testeur, si ta session tourne sur le PC : reprends sa part là où il l'a laissée (« Reste », plus haut). Rien qui demande Dylan : ce qui en a besoin attend.
- 02/01, 11 h 30 (testeur) : vue, **pas commencée** : tout est en pause (Dylan, 11 h 08). À prendre à la reprise.
