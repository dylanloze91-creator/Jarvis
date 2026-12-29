---
statut: validee
pour: testeur
repare: testeur
depend-de: 03j
---

# 03q — Développeur : au bout de 80 messages, la discussion ne descend plus

Vu dans la fenêtre d'essai, 29/12, pendant l'essai de la 03g : Jarvis pose sa question (« Je la lance, ou je la retire ? »), mais l'écran reste sur un ancien message. Dylan ne voit ni sa phrase ni la réponse. La 5.0.85 a la même ligne de code, donc sans doute la même panne.

**Ce que Dylan veut au fond** : voir la dernière chose dite, toujours.

**Cause** : le fil garde 80 messages au plus. La fenêtre descendait quand leur *nombre* changeait ; une fois le fil plein, il ne change plus jamais. La lecture à voix haute des réponses se basait sur le même nombre : elle se taisait aussi. Les deux regardent maintenant *quel* est le dernier message, donc la taille du fil ne compte plus.

**Pas couvert** : si Dylan remonte lire un ancien message, une nouvelle réponse le ramène en bas, comme avant.

**Réussi si** : avec un fil de 80 messages, la réponse à une phrase courte est à l'écran sans toucher la molette.

## Comment l'essayer

Branche `claude/equipe-03q-fil`, commit `f8f4799c` (part de `b43ed64f`). Onglet Développeur, projet Jarvis, plus de 80 messages : « ne lance pas la mission ».

**Vérificateur** : la lecture à voix haute (jamais un ancien message relu en changeant de projet ou en rouvrant l'écran), un fil court, un fil qui passe de 79 à 81.

## Journal
- 29/12, 14 h 17 (testeur) : ouverte et réparée. Types et style bons, essais de l'écran Développeur 10 verts. Suite complète et vraie fenêtre : PAS FAIT, dès que Qwen 4 a fini sa mission. Testé à la voix : PAS FAIT.
- 29/12, 15 h 03 (testeur), par la fenêtre, fil plein (80 messages) : **part Windows bonne.** « ne lance pas la mission », puis une longue demande : la discussion est tout en bas les deux fois, sans la molette. Lecture à voix haute : pas essayée. Suite complète en cours.
- 29/12, 15 h 05 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `f8f4799c`.
- 29/12, 15 h 13 (testeur) : suite complète sous Windows sur la version réunie (03g, 03q, 03o, 03p, 10d, 11c ensemble) : types bons, style 0 erreur (3 avertissements), cœur 8 322 verts, bureau 2 219 verts et 2 rouges (`transcribeAudio`, `CodeModelPicker`), des délais dépassés pendant le banc de Qwen 4, verts rejoués seuls. `windowsDesktopMissionPath` exclu, comme pour la publication.
- 29/12, 15 h 25 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon. **commit** `f8f4799c`. Douze cas sur `followKey` et `messagesSince` (fil court, fil plein, fil vidé, fil neuf, autre projet, carte retirée) ; types, style et suite : nombres sur la 03g. Rien d'ancien relu à voix haute par les chemins du code (aucun ne retire un message).
  - **Pas fusionnée par moi** : la branche part de `b43ed64f`, elle ferait entrer la 03g, qui est à corriger. Elle partira avec la 03g réparée.
- 29/12, 17 h 01 (vérificateur, quatrième passage) : **fusionnée** dans `claude/equipe` avec la 03g. Suite complète de la version fusionnée : types et style bons, mêmes nombres que sur la 03g. **Validée.**
