---
statut: validee
code: pret
controle: bon
pour: testeur
auteur: bureau
depend-de: 11a
---

# 11b — Chaque raté de Jarvis devient une tâche

Choisie par Dylan le 28 décembre au soir. But : plus il se sert de Jarvis, plus Jarvis s'améliore, **sans qu'il ait à expliquer**.

1. **Repérer** : « non, c'est faux », « c'est pas ça », « t'as rien compris », ou le bouton « C'était faux ». Garde la demande, la réponse, les outils appelés, l'équipe choisie, et ce qu'il voulait s'il le dit ensuite. Pas de question en plus. « Non, en jaune » est une retouche, pas un raté ; un vrai changement d'avis non plus.
2. **Partir de l'existant** : le carnet de la 10d, l'apprentissage (`packages/core/src/learning/`) et les changements de famille gardent déjà des morceaux. Un seul endroit à la fin, pas un quatrième.
3. **Trier le soir, sur le PC** : Qwen 4 réunit les ratés qui se ressemblent et compte. Une erreur isolée attend ; une erreur qui revient passe devant.
4. **Corriger** : l'équipe reproduit d'abord le raté avec une phrase **inventée** qui échoue pareil, puis corrige la cause, avec cette phrase comme essai. Pas de règle écrite pour une seule phrase. Pas reproduit : noté, pas deviné.
5. **Le dire** : une ligne dans le mot du matin, « trois ratés corrigés cette semaine », et lesquels.

**Où ça va : Jarvis se répare lui-même** (envie de Dylan, 29 décembre, 13 h 29). Pas dans cette carte, mais prépare la place, par paliers :

1. il repère et trie ses ratés (cette carte) ;
2. l'apprenti essaie de réparer les plus petits dans une copie à part, avec un essai qui rate avant et passe après ;
3. il en répare de plus gros, à mesure que ses réussites le permettent.

Toujours : un autre que lui juge, la version de Dylan ne change que sur son « publie », et Jarvis ne touche jamais à ses propres protections. Le palier 2 commence quand cinq missions de suite ont réussi (03c).

**Ce qui est privé.** Le journal reste sur le PC, visible et effaçable dans les réglages, jamais dans le dépôt. Un tour privé (VX, Imager direct) n'y entre pas. L'équipe est faite de Claude Code : **lire un raté envoie ces phrases chez Anthropic**. Donc, tant que Dylan n'a pas dit oui à ça dans ta session, l'équipe ne reçoit que le résumé fait par Qwen 4, sans ses phrases.

**Réussi si** : sur trente échanges inventés, au moins neuf ratés sur dix sont repérés et aucune simple retouche n'est prise pour un raté ; dix ratés semblables donnent une seule tâche ; un raté effacé dans les réglages disparaît partout. Aucun texte de Claude ne part dans des données d'entraînement.

## Comment l'essayer

Dans un Jarvis d'essai (chef d'orchestre allumé, dossier `C:\dev\jarvis-data` présent), avec des phrases inventées :

1. Demande « quelle est la capitale de l'Australie ? », puis dis « non, c'est faux ». Jarvis ne pose aucune question en plus.
2. Réglages, « Ce que Jarvis sait de moi », « Mes ratés » : la demande, la réponse et ta plainte y sont.
3. Demande « mets du jazz », puis « non, du rock » : rien de neuf dans « Mes ratés » (c'est une retouche).
4. Survole une réponse : « C'était faux » apparaît dessous. Clique : « Noté. »
5. Efface un raté : il n'est plus dans la liste, ni dans `rates/rates.json`, ni dans `C:\dev\jarvis-data\rates-pour-l-equipe.json`.
6. « Quels sont tes ratés ? » : il dit combien cette semaine, et ce qui revient.
7. **Avec le vrai Qwen 4** (testeur) : note cinq ratés, dont trois qui se ressemblent, laisse Jarvis au calme six minutes après 20 h. Les trois doivent être réunis, avec un titre clair. `node equipe/rates.mjs` montre ce que l'équipe reçoit : aucun mot des phrases.
8. `node equipe/rates.mjs --corrige <id> "ce qui marche maintenant"` : le lendemain matin, le premier mot de Jarvis le dit.

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Construis le repérage, le rangement, l'effacement et le compte, avec des phrases inventées. Le tri du soir par Qwen 4 s'écrit avec un faux modèle ; le vrai essai est pour le testeur, plus tard.
- 30/12, 22 h 57 (bureau) : prise. Branche `claude/equipe-11b-rates`, partie de la 11a (`a-verifier`). Le but, compris ainsi : quand Jarvis se trompe, Dylan le dit une fois, comme ça lui vient, et ça ne se perd plus ; ce qui revient souvent passe devant ; rien de ce qu'il a dit ne sort du PC sans son oui.
- 30/12, 23 h 49 (bureau) : **rangée, code prêt**. Branche `claude/equipe-11b-rates`, `5008aeb3`, partie de la 11a. Comment ça marche, en simple :
  - **Repérer** : des règles, sans modèle ni question. Une quarantaine de façons de se plaindre, une trentaine de phrases ordinaires ou de retouches qui ne comptent pas. Se plaindre trois fois de la même réponse fait un seul raté. Dans le doute (« mais non », « ça va pas du tout »), rien n'est noté.
  - **Un seul journal**, sur le PC : la phrase, le bouton « C'était faux », et une réponse du carnet dite fausse y vont tous.
  - **Trier le soir** : le modèle déjà chargé réunit ce qui se ressemble ; réponse illisible, rien ne change.
  - **Ce que l'équipe reçoit** : un titre, un compte, les outils. Un titre n'est gardé que s'il est fait de mots d'une liste fermée : aucun nom ne peut passer, même mal transcrit. Sinon, le code écrit un titre simple.
  - **La place pour la suite** (Jarvis se répare lui-même) : chaque tâche a un identifiant stable, et le raté qui revient après sa correction revient dans la liste.
  - Essais : cœur 10 113 bons, 2 sautés ; bureau 2 494 bons, et les 17 ratés connus sous Linux, sans rapport. Types, style et fabrication de la fenêtre bons. Relue deux fois par un relecteur : 16 défauts trouvés, corrigés, sauf « c'est faux, m'a dit Julie » dit autrement, laissé de côté.
  - **Pas essayé** : Windows, la voix, le vrai tri par Qwen 4. **Limites** : pas de bouton sur le téléphone ; le journal n'est pas dans la sauvegarde, exprès.
- 31/12, 2 h 42 (vérificateur) : je prends les contrôles d'avance de `5008aeb3`.
- 31/12, 2 h 58 (vérificateur) : **Contrôles d'avance : bon**, commit `5008aeb3`. Rien réuni.
  - **Fait** : relecture du code ; une soixantaine de phrases inventées dans le repérage : aucune retouche ni phrase ordinaire prise pour un raté, environ 85 à 90 plaintes sur 100 repérées ; les plaintes tapées vont bien à la discussion.
  - **Contrôles** (réuni à la version commune, sans rien enregistrer) : types bons ; style 0 erreur (3 avertissements) ; cœur 10 375 verts, 2 sautés ; bureau 2 538 verts, 13 sautés, les 17 rouges connus sous Linux.
  - **À savoir** : non repérées, sans dégât (rien n'est noté) : « tu confonds », « tu as répondu à côté », « c'est pas vrai, tu te trompes », « la musique s'est pas lancée », « non, pas du tout ». Et un raté corrigé qui ne revient qu'une fois n'est pas redonné à l'équipe (il en faut deux), alors que `rates.mjs --corrige` dit qu'il reviendra.
  - **Pas essayé** : Windows, voix, vrai tri par Qwen 4, l'écran des réglages.
- 31/12, 3 h 52 (testeur Windows) : je prends l’essai d’avance Windows de `5008aeb3` (sans modèle : un faux serveur à la place d’Ollama).
- 31/12, 3 h 58 (testeur Windows) : **Essai d'avance : bon**, commit `5008aeb3`, rien réuni. Jarvis d'essai sous Windows, sans modèle (faux serveur), dossier d'équipe factice, phrases inventées, tapées.
  - **Étapes 1, 2, 4, 5, 6 et 8** : plainte notée sans question de plus ; « Mes ratés » montre la demande, la réponse et la plainte ; « C'était faux » affiche « Noté. » et un second clic ne double rien ; « Effacer » et « Tout effacer » demandent deux clics, puis le raté disparaît du journal, de la copie de secours et du fichier de l'équipe ; « quels sont tes ratés ? » répond juste ; la correction notée par `rates.mjs` est dite par Jarvis.
  - **Étape 3** faite sans musique (rien lancé) : « non, en jaune », « non, plutôt du poisson », « non, plus court », un changement d'avis : rien de noté.
  - **Pour casser** : sept phrases ordinaires ou pièges, rien de noté ; trois autres plaintes, toutes notées ; la même plainte répétée ne fait pas de doublon. Le fichier de l'équipe ne contient aucun mot des phrases.
  - **Deux détails sans gravité** : le fichier de l'équipe et la liste de `rates.mjs` ne retirent un raté corrigé qu'au changement suivant ; l'étiquette « Imager direct » (voir `PEAUFINAGE.md`, déjà là avant cette carte).
  - **Pas essayé** : la voix, le mot du matin, le tri du soir par Qwen 4 (étape 7, testeur) ; pour l'étape 8 et le fichier de l'équipe, les deux ratés ont été réunis à la main.
- 31/12, 6 h 53 (testeur) : **Essai d'avance avec le vrai Qwen 4 (étape 7) : à corriger**, `5008aeb3`, rien réuni. La consigne et le rangement de la branche, le vrai Qwen 4 (Strata), des ratés inventés ; pas l'attente de six minutes dans la fenêtre.
  - **Bon** : cinq ratés dont trois semblables : réunis, titre clair (« Lance un morceau au lieu de la playlist demandée »), 3 à 5 s. Aucun mot des phrases, aucun des noms glissés exprès, ne sort vers l'équipe.
  - **À corriger : quinze ratés, quatre sortes qui reviennent, l'équipe n'en reçoit qu'une.** Les mêmes quinze dans l'ordre inverse : aucune. Attendu (« Réussi si ») : les semblables font une seule tâche.
  - **La cause** : Qwen 4 reconnaît bien les pareils, il leur donne **le même titre mot pour mot** (trois « Oublie la suite de la demande », trois « Ne trouve pas un fichier existant », deux « Donne une mauvaise date »), mais laisse `avec: null`. `rangerRates` ne regarde que `avec`.
  - **Une piste** : dans une même réponse, deux titres identiques (avant de les refuser) vont ensemble ; pareil avec le titre d'un groupe déjà connu.
  - **Plus petit** : des titres justes sont refusés faute de mots permis : « existant », « retrouve », « suppression », « élément », « absurde ». Le titre fait par le code (« Fichiers, outil find_files : réponse fausse ») dit moins.
  - **À savoir** : le soir, c'est le modèle qui parle (le petit chez Dylan) qui trie, pas toujours Qwen 4 comme le dit la carte.
- 31/12, 7 h 00 (testeur) : même essai avec le petit modèle (`qwen3.5:4b`, celui qui trie chez Dylan) : même défaut. Sur cinq, un des trois semblables reste dehors avec le même titre ; sur quinze, l'équipe ne reçoit rien, alors que trois titres reviennent deux fois mot pour mot.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. À corriger : le tri du soir. Que le code réunisse d'abord les titres identiques, le modèle seulement le reste.
- 31/12, 7 h 52 (bureau) : je prends le tri du soir, sur `claude/equipe-11b-rates`. Ce que Dylan veut au fond : ce qui rate souvent passe devant, sans qu'il compte lui-même. Deux titres pareils sont la même chose : au code de le voir, pas au modèle.
- 31/12, 8 h 11 (bureau) : **corrigée et rangée, code prêt**, `claude/equipe-11b-rates` @ `2cb3d2cf`. À contrôler (le fichier du tri seulement, `packages/core/src/rates/carnet.ts`), puis à réessayer avec le vrai modèle, étape 7.
  - **Reproduit** : quinze ratés, quatre sortes, le même titre et « avec » vide : une seule tâche avant, quatre maintenant, dans les deux ordres. Un autre soir aussi : le titre du modèle est gardé sur le PC, jamais donné à l'équipe, et part avec le raté effacé.
  - **La cause** : la réunion dépendait d'une case que les modèles oublient. Le code compare maintenant les titres lui-même ; un article ou un pluriel ne compte pas.
  - **Garde-fou** : un titre vague (« Ignore la demande ») ne réunit que la même équipe et le même outil, sinon une musique et une capitale feraient un faux « qui revient ». Un groupe choisi par le modèle n'est pas contredit.
  - **Aussi** : « existant », « retrouve », « suppression », « élément », « absurde » sont permis ; un raté corrigé qui revient, même une fois, est redonné à l'équipe.
  - **Essais** : ratés 123 verts (cœur) et 10 (bureau) ; suite complète juste avant la relecture : cœur 10 117 verts, 2 sautés ; bureau, les 17 rouges connus sous Linux, et trois fichiers ratés par lenteur, verts seuls. Types bons, style 0 erreur. Relue : quatre défauts réparés avec leurs essais.
  - **Pas essayé** : un vrai modèle, Windows.
  - **Responsable** : ma consigne est de ranger, pas de mettre `a-verifier` ; retire `quand:` pour l'ouvrir au contrôle. La 15c et la 14 la reprendront ; la 11d aussi, avant d'être réunie.
- 31/12, 8 h 32 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `2cb3d2cf` (le tri du soir).
- 31/12, 8 h 48 (testeur) : je prends d'avance l'essai avec le vrai modèle de `2cb3d2cf`.
- 31/12, 8 h 58 (testeur) : **vrai modèle et Windows : bon**, commit `2cb3d2cf`, rien réuni.
  - **Qwen 4** : sur cinq ratés, les trois semblables sont réunis ; sur quinze, l'équipe reçoit quatre tâches justes (elle en recevait trop peu avant), dans les deux ordres, et l'un après l'autre. Aucun faux regroupement. Le modèle laisse encore « avec » vide presque partout : c'est bien le code qui réunit.
  - **Petit modèle** (`qwen3.5:4b`) : les cinq bien réunis ; sur quinze, deux tâches justes, moins que Qwen 4, aucune fausse.
  - **Windows** : cœur (ratés, topo, équipe) 308 verts, bureau 194 verts, types bons. L'essai porte sur le tri lui-même ; pas rejoué dans la fenêtre depuis la réparation.
  - **Reste** : la part du correcteur, puis la réunion et la suite complète.
- 31/12, 9 h 01 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, commit `2cb3d2cf`. Rien réuni.
  - **Fait** : tout le changement relu (`carnet.ts`) ; une quinzaine de cas à moi : même titre sur trois équipes, sens inverses, sans titre, cercle de « avec », un prénom dans le titre du modèle (gardé sur le PC, jamais donné à l'équipe, parti à l'effacement), raté revenu après correction. Sans la réparation, 6 essais ratent.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 119 verts, 2 sautés ; bureau 2 494 verts, 13 sautés, et 17 rouges, le nombre déjà connu sous Linux, aucun sur les ratés.
  - **À savoir, sans bloquer** : la consigne donne trois titres en exemple ; un petit modèle qui en recopierait un pour des erreurs sans rapport les réunirait à tort (pas vu aux essais du testeur).
  - **Pas essayé** : Windows, un vrai modèle (fait par le testeur à 8 h 58).
- 31/12, 10 h 07 (responsable) : `quand:` retiré, la carte entre dans la version d'après. Contrôles bons : ils valent si le code n'a pas changé. Testeur, à réunir dans l'ordre 11b, 11d, 15f, 15c, 14.
- 31/12, 10 h 47 (testeur) : je réunis la 11b puis la 11d dans la version commune, puis la suite complète sous Windows. Vérificateur : attends cette réunion avant celle de la 15f.
- 31/12, 11 h 01 (testeur) : **validée et réunie** (`0dfb4662`), avec la 11d ; suite complète sous Windows : cœur 10 809, bureau 2 619, aucun rouge, types bons, style 0 erreur.
  - **Réunion** : conflits dans `session.ts`, les deux `index.ts` et `CLAUDE.md` ; les deux côtés gardés. L'ordre : l'équipe, « où j'en étais ? », les ratés, les idées.
  - **Dans la vraie fenêtre, petit modèle** : « non, c'est faux » après une mauvaise capitale est gardé, sans question de plus ; « non, plutôt en une phrase » ne l'est pas ; après une vente (tour privé), rien n'est gardé.
- 31/12, 12 h 28 (testeur) : l'essai « dix ratés semblables » ratait une fois sur trois sous Windows : il attendait 60 ms fixes. Mesuré sur 40 tris : aucun perdu, le plus long 98 ms. L'essai attend maintenant la fin du travail (`673c804a`), rien d'autre ne change. Vérificateur : à relire, c'est de moi.
