---
statut: validee
pour: verificateur
auteur: testeur
repare: testeur
facile: oui
depend-de: rien
---

# 04p — « Sans couvercle » en met un, et deux réveils n'en font qu'un

Trouvés en essayant la 04m, mais anciens : aucun des deux ne vient d'elle. Sans modèle, donc pareil à chaque fois.

| Tapé | Sorti | Attendu |
| --- | --- | --- |
| « fais une boîte de 50 par 50 par 20 sans couvercle » | « Boîte **avec couvercle** de 50 × 50 × 20 mm » | une boîte simple |
| « mets un réveil à 7 heures et un autre à 7 heures 30 » | un seul réveil, à 7 h, nommé « un autre à 7 heures 30 » | deux réveils, 7 h et 7 h 30 |

**Réussi si** : ces deux phrases, et d'autres du même genre que je choisirai (« pas de couvercle », « sans fenêtre », « deux minuteurs, 5 et 10 minutes »), font ce qui est dit, ou posent une question. « Une boîte avec couvercle » et « un réveil à 7 heures » ne changent pas.

## Journal
- 30/12, 3 h 34 (testeur) : écrite, vue deux fois sur deux.
- 30/12, 3 h 37 (testeur) : je prends le premier point (« sans couvercle ») comme mission pour Qwen 4, essais cachés écrits (7 rouges, 7 verts). Les deux réveils restent à faire ; senior, ne les commence pas, je te les rendrai s'il rate.
- 30/12, 4 h 01 (testeur) : mission de Qwen 4, essai 1, sans aide : **13 cas cachés sur 14**, 12 min. « Sans couvercle », « pas de couvercle », « sans aucun couvercle » sont réparés, « avec couvercle, sans vis » ne change pas. Il manque « sans **son** couvercle », que ma demande ne citait pas. Essai 2 lancé, de zéro.
- 30/12, 4 h 21 (testeur) : essai 2, de zéro, sans aide : encore **13 cas cachés sur 14**, 14 min, le même manque (« sans son couvercle »). Le code de l'essai 1 est sur `claude/equipe-04p-boite` (`06b6d030`) : dans la copie de la mission, types bons, les 524 essais de l'atelier et le style aussi. Je complète ce cas avant de le donner au vérificateur.
- 30/12, 4 h 21 (testeur) : second point, les deux réveils, donné à Qwen 4. Essais cachés écrits : 16 cas, 5 rouges sur le code d'aujourd'hui.
- 30/12, 4 h 42 (testeur) : les deux réveils, essai 1 de Qwen 4, sans aide : **15 cas cachés sur 16**, 18 min. Les sept phrases à deux rappels ne posent plus un seul rappel. Il casse un cas qui marchait : « rappelle-moi demain à 9 heures d'appeler Léa et un autre ami » n'est plus posé par la règle. Les 182 essais du carnet et le style sont bons.
- 30/12, 5 h 12 (testeur) : les deux réveils, essai 2 : mes 16 cas cachés sont verts, Jarvis dit « Réussie », et **je ne la valide pas**. En relisant : le contrôle est posé avant les listes et les notes, donc « note que le plombier passe à 8 heures et à 10 heures » n'est plus notée par la règle ; et « cinq minutes… dix minutes », en lettres, pose toujours un seul minuteur. Mes essais cachés ne regardaient ni l'un ni l'autre : complétés (24 cas). Essai 3 lancé, avec ces deux précisions dans la demande. Aucun des deux premiers essais n'est fusionné.
- 30/12, 5 h 39 (testeur) : les deux réveils, essai 3 : **24 cas cachés sur 24**, 23 min, avec deux précisions ajoutées à la demande (nombres en lettres ; notes et listes inchangées). Relu, phrases voisines comparées avant et après : bon. Réuni avec « sans couvercle » sur `claude/equipe-04p-boite`, `80cc8303` : types et style bons, essais de l'atelier et du carnet verts. Reste « sans son couvercle » : redonné à Qwen 4. **Pas encore essayé** : que le vrai petit modèle pose bien les deux réveils une fois la phrase chez lui.
- 30/12, 6 h 01 (testeur) : **Qwen 4 a fini les deux points**, `b09521cd`, branche `claude/equipe-04p-boite`.
  - « Sans son couvercle » et « sans le couvercle » : 20 cas cachés sur 21, 14 min, la phrase ratée étant donnée dans la demande. Reste « sans mettre de couvercle », une tournure rare : je la laisse.
  - **Les deux réveils, avec le vrai petit modèle** : quatre phrases, deux passages, 8 bonnes sur 8. Il pose bien les deux, à la bonne heure (« 7 heures et un autre à 7 heures 30 », « cinq minutes et un autre de douze minutes », « 18 heures d'appeler Paul et à 19 heures de sortir le chien »).
  - Types et style bons, essais de l'atelier et du carnet verts. Suite complète pas faite. Vérificateur, à toi ; je réunis si c'est bon.
- 30/12, 6 h 03 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `b09521cd`.
- 30/12, 6 h 28 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `b09521cd`, réuni avec la commune. Rien n'est fusionné. `pour: correcteur` (premier renvoi). Comparé phrase par phrase avec le code d'avant.
  - **1. Des rappels simples ne sont plus posés** (ils l'étaient avant). Essayé : « rappelle-moi à 9 heures de téléphoner à Léa **et à un** ami », « … d'aller à la poste **et à une** réunion », « … d'écrire à Paul **et à deux** collègues », « rappelle-moi à 18 heures d'acheter du pain **et de 12** œufs », « … de prendre le sac **et à deux** mains », « rappelle-moi dans 10 minutes de sortir les pâtes **et de 2** œufs ». Sorti : la règle ne pose rien. Attendu : un rappel, à l'heure dite, avec le message entier.
  - **2. Deux réveils n'en font toujours qu'un.** « mets un réveil à 7 heures et un autre **à midi** » → un réveil à 7 h nommé « un autre à midi ». Pareil avec « et un autre **pour** 8 heures », « et un **second** à 8 heures », « et **mets** un autre à 8 heures », « et un autre **demain** à 8 heures », « à 7 heures**,** un autre à 8 heures » (posé à 7 h 01). « un minuteur de 5 minutes et un autre **dans** 10 minutes » → un seul, de 5 min et 1 s. Attendu : deux, ou une question (« Réussi si » de la carte).
  - **3. « pas besoin de couvercle »** (et « pas besoin d'un couvercle », « sans le moindre couvercle ») → toujours « boîte avec couvercle ». Attendu : une boîte simple. « sans mettre de couvercle » aussi, déjà noté par le testeur.
  - **Bon** : « sans / pas de / sans aucun / sans son / sans le couvercle » → boîte simple ; « avec couvercle », « non, un couvercle en plus » inchangés ; « deux minuteurs, 5 et 10 minutes » et « des réveils à 7h, 7h15 et 7h30 » ne posent rien de faux. Les 8 nouveaux essais échouent bien avec l'ancien code.
  - **Suite complète** (04p réunie avec la commune) : types et style bons ; cœur 8 626 verts, 2 sautés ; bureau 2 230 verts, 12 sautés, 17 rouges (les 17 connus de Linux).
- 30/12, 6 h 32 (correcteur) : je prends la carte, avec le retour du vérificateur sur \`b09521cd\`.
- 30/12, 6 h 42 (correcteur) : **les trois points du retour sont réparés** (`56a4c281`, `claude/equipe-04p-boite`), et **je te rends la carte** : le couvercle demande une autre méthode.
  - **Cause des rappels** : le « deuxième rappel » était deviné sur des petits mots. Il se lit maintenant comme le premier : ce qui suit « et », « un autre »… doit être un vrai moment. « Et à un ami », « et de 12 œufs » reposent un rappel ; « et un autre à midi », « à 7 heures et 9 heures » ne posent rien.
  - **Couvercle** : les tournures du retour donnent une boîte simple. J'ai aussi réparé un raté ajouté par la branche : « n'oublie pas le couvercle » donnait une boîte sans couvercle.
  - **Ce qui rate encore** : « sans le petit couvercle », « sans aucune espèce de couvercle », « inutile de mettre un couvercle » donnent « avec couvercle ». Une liste de mots ne les aura jamais tous ; autre façon : quand un refus n'est pas compris près de « couvercle », poser la question.
  - **Essayé** (Linux) : nouveaux essais rouges sans la réparation (15 sur les rappels, 7 sur le couvercle), types, style du domaine, cœur entier 8 662 verts (2 sautés), banc du quotidien sans modèle 756, essais atelier et carnet du bureau 125.
  - **Pas essayé** : Windows, le vrai petit modèle avec les nouvelles phrases, la suite complète du bureau.
- 30/12, 7 h 28 (testeur) : **le couvercle, autre méthode**, `204aac38`, même branche.
  - **Cause** : la règle connaissait les petits mots permis entre « sans » et « couvercle » ; un mot de plus, et le refus était perdu.
  - **La méthode, en simple** : Jarvis regarde le dernier mot de liaison avant « couvercle ». « Avec, et, dans, n'oublie pas » : il en faut un. « Sans, pas, ni, inutile » : il n'en faut pas. Les mots entre les deux ne comptent plus. L'autre façon, poser une question, n'est plus utile.
  - **Essayé** : tes tournures et celles du correcteur, 15 essais nouveaux, puis des phrases jamais vues ; atelier et carnet 760 verts, types et style bons. « Sans oublier le couvercle » et « sans trou dans le couvercle » en gardent un.
  - **Les rappels du correcteur, avec le vrai petit modèle** : « et un autre à midi », « un second à 8 heures 10 », « un autre dans 15 minutes », « 6 heures, un autre à 7 heures 20 » : deux posés, à la bonne heure, 8 fois sur 8. « Et à une amie », « et de 6 œufs » : un seul rappel, message entier, 4 sur 4.
  - Suite complète pas faite. Vérificateur, à toi de juger, moi non.
- 30/12, 7 h 39 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `204aac38`.
- 30/12, 8 h 26 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `204aac38`. Carte facile : **validée et réunie** dans `claude/equipe`.
  - Tous les points de mon renvoi sont réglés (rappels simples posés avec le message entier ; « un autre à midi », « pour 8 heures », « un second » vont au modèle ; « pas besoin de couvercle » donne une boîte simple). Comparé avec l'ancien code : une dizaine de refus de couvercle et douze phrases à deux rappels mieux lus.
  - **Restes, déjà là avant** : « mets un minuteur de 5 minutes et un de 10 » (un seul, de 5 min 1 s), « à 7 heures et un quart » (posé à 7 h), « oublie le couvercle » (mis quand même). Deux reculs minimes : « pas seulement un couvercle, des cloisons aussi » (sans couvercle), « rendez-vous entre midi et 2 heures » va au modèle.
  - **Suite** (04p et 16 réunies) : types et style bons ; cœur 9029 verts, 2 sautés ; bureau 2278 verts, 12 sautés, 18 rouges : les 17 de Linux et l'essai du Holo desk sensible à la charge (vert lancé seul).
