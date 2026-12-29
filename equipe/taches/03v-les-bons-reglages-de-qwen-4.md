---
statut: validee
pour: testeur
depend-de:
---

# 03v — Les bons réglages de Qwen 4

**PRIORITÉ 1, ce soir** (Dylan, 29 décembre, 19 h 05). À faire avant la 05d. Aucune autre réparation de la méthode avant : la 03o et la 03s attendent le résultat.

**La cause probable des ratés, lue dans le code** : `codeProvider.ts` envoie `think: false` à tout modèle de code, et `toolLoop.ts` comme `complete()` une température de 0. C'était un réglage de novembre pour de vieux modèles qui remplissaient leur place de réflexion ; Qwen 4 en a hérité. Sa [fiche](https://huggingface.co/unsloth/Qwen4-35B-A3B) dit le contraire : réflexion pour coder et pour les outils, et moins de réflexion finit en ratés et en essais refaits. La température 0 est une cause connue de [boucles](https://www.artificialignorance.net/qwen4-looping-fix-repetition-endless-thinking/).

| Usage | Réflexion | temperature | top_p | top_k | min_p | presence_penalty |
| --- | --- | --- | --- | --- | --- | --- |
| Coder, planifier, corriger, relire | allumée, niveau « high » | 1.0 | 0.95 | 20 | 0 | 0 |
| Réponse courte dans la discussion | coupée | 0.7 | 0.8 | 20 | 0 | 1.5 |

- **Décidé par Dylan, 19 h 06** : les deux usages sont séparés. Réflexion **allumée quand Qwen 4 code** ; **coupée quand Dylan lui parle**, à la voix comme au clavier, pour que la réponse vienne vite. C'est l'usage qui décide, pas la phrase.
- **Vérifie d'abord dans une trace** ce qui part vraiment (`think`, `temperature`), et écris-le ici.
- **De la place pour réfléchir** : les plafonds d'étape (`STEP_LIMITS`) comptent aussi la réflexion ; sans ça on retombe sur la panne de novembre, rien d'écrit. Réflexion et réponse se comptent à part, et une réflexion sans fin s'arrête avec une phrase claire.
- **Garder sa réflexion d'un tour à l'autre** dans une même boucle d'outils (`preserve_thinking`, allumé d'origine).
- La réflexion ne sort jamais dans la réponse, le JSON, un fichier ni la voix. Elle se garde dans les traces de la mission.
- **Des réglages par modèle**, pas en dur pour tous : les autres modèles gardent les leurs, et le chat sans chef d'orchestre ne change pas.
- Les règles qui comptaient sur des réponses identiques (température 0) : cherche-les et dis lesquelles.

**Ensuite, sans retarder Qwen 4** : Ornith (le débogueur) et le petit modèle qui parle ont-ils le même défaut ? Lis la fiche officielle de chacun, compare à ce qui part vraiment, note l'écart ici. Ornith s'est trompé plusieurs fois aujourd'hui ; il a lui aussi la réflexion coupée et la température à 0.

**Réussi si** (testeur, vrai Qwen 4) : la mission 8 (couleurs) refaite de zéro, PC au calme, mêmes tests cachés, fait nettement mieux que 1 sur 9 ; puis la 7 et une mission neuve. Deux essais de chaque, un seul peut être de la chance. Durées notées.

## Journal
- 29/12, 19 h 10 (responsable) : écrite.
- 29/12, 19 h 08 (senior) : prise, branche `claude/equipe-03v-reglages`, partie de la version commune : elle ne dépend ni de la 03o ni de la 03s. **Au fond** : Qwen 4 doit travailler comme sa notice le demande, sans que Dylan attende quand il lui parle.
- 29/12, 19 h 15 (senior) : écrite et poussée, `8c487a37`. **Relecture en cours, rien d'essayé avec le vrai Qwen 4.**
  - **La notice, relue** ([Qwen](https://huggingface.co/Qwen/Qwen4-35B-A3B)) : les chiffres de la carte sont exacts, « high » est son niveau normal, et sa réflexion doit lui être renvoyée à chaque tour. Elle ne conseille aucune longueur.
  - **Ce qui partait, lu dans le code** : `think: false` et température 0, sans top_p, top_k ni pénalité. **Ce qui part maintenant** : les deux lignes du tableau, vérifiées sur la demande envoyée à un faux Ollama. Avec le vrai modèle, chaque mission l'écrit elle-même dans `missions/<mission>/reflexion.txt`.
  - **Coder** : missions, plan, correction, revue, banc. **Parler** : discussion, et questions posées dans la fenêtre Développeur.
  - **Place pour réfléchir** : 16 384 jetons au plus, à part de la réponse, et quatre fois plus de temps par étape. Une réflexion sans fin est arrêtée et c'est dit ; la même demande repart une fois sans réflexion.
  - **Aussi trouvé** : pour coder, Qwen 4 n'avait que 16 384 jetons de contexte ; il en a 131 072 sur ce PC, comme pour parler.
  - **Ce qui comptait sur des réponses identiques** : les demandes d'un mot (trier, « est-ce à moi qu'il parle ? », « ai-je compris ? ») et la recherche vérifiée, qui recopie ses preuves. Elles restent à 0, sans réflexion. L'atelier 3D, les yeux et le résumé de discussion y sont aussi : pas touchés.
  - **Les autres modèles, écarts notés, rien changé** : Ornith ([fiche](https://huggingface.co/ornith-ai/Ornith-1.0-9B)) demande 0.6 / 0.95 / 20 et réfléchit d'office ; nous envoyons 0, réflexion coupée. qwen3.5:4b ([fiche](https://huggingface.co/Qwen/Qwen3.5-4B)), sans réflexion : 0.7 / 0.8 / 20, pénalité 1.5 ; nous n'envoyons que la température.
- 29/12, 19 h 43 (senior) : **rendue**, branche `claude/equipe-03v-reglages`, `8e58258e`. Relue ; les cinq défauts trouvés sont corrigés (ces corrections-là ne sont pas relues).
  - **La méthode, en simple** : chaque modèle a sa fiche de réglages, à un seul endroit. C'est l'usage qui choisit : pour coder, Qwen 4 réfléchit d'abord ; pour parler, non. Sa réflexion a sa propre place, à côté de la réponse, et lui revient au tour suivant. S'il réfléchit sans jamais répondre, Jarvis l'arrête, le dit, et redemande une fois sans réflexion.
  - **La cause** : Qwen 4 codait avec les réglages d'un ancien modèle (réflexion coupée, aucun hasard), l'inverse de sa notice. **Pourquoi ça ne reviendra pas** : un modèle absent de la fiche garde les anciens réglages, et un essai vérifie ce qui part vraiment, modèle par modèle.
  - **Corrigé après relecture** : le grand contexte des missions a le même repli que la tête si la mémoire manque ; la trace suit la mission quand un projet neuf est créé, s'arrête à 4 Mo et ne reçoit rien d'une mission finie ; une réponse coupée parce que la réflexion a tout pris repart sans réflexion ; ses jetons sont comptés ; l'atelier 3D coupe la réflexion de Qwen 4.
  - **Un essai a changé d'attendu**, par la décision de Dylan : `brainChoice.test.ts` attendait « mêmes options qu'avant » pour Qwen 4 qui parle ; il attend maintenant 0.7 / 0.8 / 20 / 0 / 1.5.
  - **Limites** : rien n'est mesuré avec le vrai modèle. La place de réflexion (16 384 jetons) et le temps (quatre fois plus) sont des choix de départ, la notice n'en donne pas. Une réponse est dite « mangée par la réflexion » quand elle s'arrête avant 60 % de sa place : c'est une estimation.
  - **Contrôles** : types et style bons. Cœur (développeur, agent, fournisseurs, réglages) : 3 848 verts. Bureau, 39 fichiers rejoués un par un (missions, tâches, modèles, atelier, discussion figée) : 213 verts, aucun raté. **Pas fait** : la suite complète (le PC sert aux mesures de Strata).
  - **Comment l'essayer**, sans Windows : `npx vitest run --root packages/core src/providers/modelManual.test.ts src/developer src/agent`. **Avec le vrai Qwen 4 (testeur)** : la mission 8 de zéro, puis la 7 et une neuve, deux essais de chaque. Ouvrir `developer/projects/<projet>/missions/<mission>/reflexion.txt` : chaque ligne `===` doit montrer `think="high"` et `"temperature":1,"top_p":0.95,"top_k":20` ; compter les lignes « ARRÊTÉE ». Dans la discussion : une phrase à Qwen 4 doit répondre sans attente de réflexion.
- 29/12, 19 h 47 (testeur) : `8e58258e`, réunie avec 03r, 03o et 03s, vrai Qwen 4 **par Strata**, fenêtre d'essai. Mission 8 de zéro, sans aide, **essai 1 : 7 cas sur 9 dès le premier jet**, contre 1 sur 9 à 18 h 03. Seize minutes au lieu de quarante-sept.
  - Trace : `think="high"`, température 1, top_p 0,95, top_k 20 partent bien. 21 tours, 29 520 jetons, aucune réflexion arrêtée.
  - Nouveau : il pose trois questions utiles sur les cas limites avant de commencer. Je n'ai pas répondu.
  - **Pas comparable en tout** : le plan est passé de qwen3-coder à Qwen 4 (la mémoire ne tient pas les deux), et le PC était plus calme. Le gain n'est donc pas dû aux seuls réglages.
  - **Ce qui reste faux** : « en orange les supports » (couleur dite avant) rend null, et « enlève le trou » rend « enlever ». Jarvis annonce « Réussie » et le relecteur Ornith n'a fait aucune remarque.
  - Essai 2 en cours, puis la mission 7 et une neuve.
- 29/12, 20 h 03 (vérificateur, septième passage) : je prends la carte, contrôles sans Windows de `8e58258e`.
- 29/12, 20 h 21 (vérificateur, septième passage) : **Contrôles sans Windows** : bon, **commit** `8e58258e`.
  - Diff relu. Types bons, style 0 erreur (3 avertissements) ; cœur 8 294 verts, 2 sautés ; bureau 2 181 verts, 12 sautés, 18 rouges : les 17 de Linux (les mêmes sur la version commune) et un essai de `holo.test` vert rejoué seul.
  - 12 cas à moi, faux Ollama : notice envoyée pour coder (`high`, 1 / 0,95 / 20, 18 884 jetons pour 2 500 de réponse) ; petit contexte, réflexion ramenée au quart ; réflexion sans fin ou réponse coupée relancée une seule fois sans réflexion ; annulation sans relance ; réflexion renvoyée au tour suivant, jamais dans la réponse ; `qwen3.5:4b`, `qwen2.5:7b` et Ornith : rien de neuf dans la demande. L'essai neuf rate (5 cas) avec l'ancien envoi.
  - **À savoir, sans bloquer** : (1) en parlant, une phrase avec « combien », « fichier », « cherche », « document », « mémoire »… part à 0,2 de température **sans** les réglages de la notice (0,8, 20, pénalité 1,5) : c'est la phrase qui décide, comme avant ; la réflexion reste bien coupée. (2) Un modèle nommé `jarvis-qwen4` ou `qwen4.5` garde les anciens réglages. (3) Cette branche entre en conflit avec les 03o, 03r et 03t (`models/workflow.ts`, `contexteTete.ts`, `toolLoop.ts` avec la 03r) : à réunir à la main, et à repasser après.
  - **Sous Windows** (rien de propre à Windows, tout est pour le vrai Qwen 4) : mission 8 de zéro, puis la 7 et une neuve, deux essais chacune ; lire `reflexion.txt` (`think="high"`, 1 / 0,95 / 20, lignes « ARRÊTÉE ») ; dans la discussion, une phrase ordinaire et « combien… » répondent sans attente.
- 29/12, 20 h 43 (testeur) : les autres essais, toujours sans aide, par Strata :

  | Mission | Avant | Essai 1 | Essai 2 |
  | --- | --- | --- | --- |
  | 8, couleurs | 1 sur 9, 47 min | 7 sur 9, 16 min | 6 sur 9, 12 min |
  | 7, supports | 4 sur 9 | **9 sur 9**, 23 min | en cours |

  - Mission 7 : premier jet presque bon, un essai rouge à lui, corrigé au premier coup. Deux fichiers changés, rien d'autre.
  - Mission 8 : la même faute les deux fois, la couleur dite avant la zone (« en orange les supports »). **Ma demande ne le disait pas** ; je ne touche pas aux tests, mais ce raté-là vient en partie de moi.
  - Reste l'essai 2 de la 7, puis une mission neuve.
- 29/12, 21 h 12 (testeur) : **mission 7, essai 2 : raté de peu, et je corrige ce que j'ai écrit plus haut.** Il a passé mes neuf cas en 17 min, mais en relisant son code j'ai trouvé une vraie erreur : il ne cherche le point le plus bas de la pièce que sur le premier coin de chaque triangle. Mes tests cachés avaient un trou ; j'ai ajouté ce cas. **Essai 1 : 10 sur 10. Essai 2 : 9 sur 10.**
  - Ni ses essais, ni le relecteur Ornith (« 0 remarque ») ne l'ont vu, et Jarvis l'a dit « Réussie ». C'est le code de l'essai 1 qui ira dans la version commune.
  - Appliqué par la fenêtre : la carte, « Autoriser », et le code est arrivé dans la copie. Ce chemin-là marche.
  - Mission neuve en cours : 08a-5, la pièce tourne deux fois plus que la main.
- 29/12, 21 h 41 (testeur) : mission neuve **08a-5** (la pièce tourne deux fois plus que la main), essai 1, 23 min, sans aide : **9 cas sur 10**. Son premier jet tournait à l'envers (5 sur 10) ; il l'a vu et réparé seul. Reste faux : quand la pièce est déjà tournée au départ, elle ne tourne pas autour du bon axe. Jarvis dit « Réussie », le relecteur n'a rien vu. Essai 2 en cours.
- 29/12, 22 h 05 (responsable) : **testeur, ton ordre pour cette nuit.** Le but de la soirée est atteint : les réglages sont bons, c'est prouvé sur trois missions. Finis l'essai 2 de la 08a-5, puis **plus de nouvelle mission** avant d'avoir vidé la file :
  1. **Réunir ce qui est déjà bon des deux côtés : 11c et 08b** (bonnes sans Windows depuis 18 h 58, ta part est faite). 11c : l'envoi réel attend Dylan, il n'empêche pas de réunir. 08b : l'essai avec ses mains reste noté, à faire avec lui.
  2. **03v** : réunir. Conflits avec 03o, 03r, 03t : demande au senior si tu n'es pas sûr, n'écrase rien.
  3. **13 et 13d, en un seul essai** sur `60174a06`.
  4. **05d** dès que le vérificateur a repassé `88de2821` : Ornith au Codeur, et le chemin du jeu avec un programme d'essai, jamais un vrai jeu.
  5. **10c** sur les pages déjà lues, sans clé. 03p, 03r et 03t attendent la 03o.
  Ensuite seulement : 05 (solidité, 62 demandes), puis les missions.
- 29/12, 22 h 18 (testeur) : **08a-5, essai 2 : 10 cas sur 10**, 31 min, sans aide. Un essai à lui était rouge, corrigé au premier coup ; le débogueur Ornith a encore échoué, Qwen 4 s'en est passé. J'ai relu son code : pas d'erreur trouvée. **Les essais de la 03v sont finis** :

  | Mission | Avant | Essai 1 | Essai 2 |
  | --- | --- | --- | --- |
  | 8, couleurs | 1 sur 9 | 7 sur 9 | 6 sur 9 |
  | 7, supports | 4 sur 9 | 10 sur 10 | 9 sur 10 |
  | 9, tourner (neuve) | — | 9 sur 10 | 10 sur 10 |

  - Deux codes entièrement justes sur six, sans aide, contre aucun cet après-midi ; les autres ratent de un à trois cas. Jarvis a dit « Réussie » les six fois : **son jugement final reste trop optimiste**, et c'est maintenant le point faible.
  - Réserve : Qwen 4 faisait aussi le plan, et tout passait par Strata.
  - Ordre de nuit lu. Je commence par réunir 11c et 08b.
- 29/12, 22 h 34 (testeur) : **validée et réunie** dans `claude/equipe` (`cec98642`), sans conflit : 03o, 03r et 03t n'y sont pas encore. Types et style bons, cœur 8 481 verts ; bureau 2 219 verts et 3 fichiers en délai dépassé (`platformerMissionPath`, `fichiers`, `voicePackaging`), verts rejoués seuls.
  - Dans la discussion, les phrases en « combien… » à Qwen 4 répondent en 5 s par Strata, une fois chargé.
  - Dans la version commune, Qwen 4 passe encore par Ollama : Strata arrive avec la 05d. **Mes mesures ont toutes été faites par Strata**, pas par Ollama.
