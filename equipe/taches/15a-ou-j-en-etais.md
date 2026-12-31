---
statut: validee
code: pret
controle: bon
repare: correcteur
pour: testeur
auteur: bureau
depend-de: 11a
---

# 15a — « Où j'en étais ? »

Oui de Dylan le 29 décembre à 12 h 52, **à son tour, en fin de liste**.

Pour un projet, ou pour tous : la dernière chose faite, la prochaine, ce qui bloque, ce qui attend quelqu'un.

- Sources : ses listes, ses notes, la mémoire, les cartes de l'équipe pour Jarvis et VX. Chaque ligne vient d'une source ; pas de source, « je ne sais pas ».
- Court : trois ou quatre phrases à la voix, le détail à l'écran. Marche depuis le téléphone.
- Première brique du chef de projet ; même lecture de l'état que la 11a, pas une seconde.

**Réussi si** : sur dix questions, avec des données inventées, rien d'inventé ni de périmé n'est présenté comme actuel.

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). La 11a lit déjà l'état de l'équipe : sers-toi de cette lecture, n'en écris pas une seconde.
- 30/12, 21 h 52 (bureau) : prise. Branche `claude/equipe-15a-ou-j-en-etais`, partie de la 11a (`a-verifier`), dont elle reprend la lecture de l'équipe.
- 30/12, 22 h 22 (bureau) : **rangée, code prêt**. Branche `claude/equipe-15a-ou-j-en-etais`, `6407512b`, partie de la 11a (`04198d87`) réunie avec `claude/equipe` de 21 h 40. À contrôler après la 11a.
  - **La méthode, en simple** : des règles lisent la question, sans modèle. Jarvis recopie ce qui est écrit dans les listes, les notes, la mémoire et les cartes de l'équipe, en disant où et quel jour. Une note « bloqué » suivie d'autre chose est dite au passé. Ce que ça ne sait pas faire : comprendre un souci écrit avec des mots inattendus (la note est alors citée, sans dire « rien ne bloque »). L'autre façon, faire résumer par Qwen 4, serait plus souple mais pourrait inventer.
  - **Phrases à essayer** : « où j'en étais ? », « où j'en étais sur le rover ? », « où en sont mes projets ? », « qu'est-ce qui bloque sur le rover ? », « où j'en étais sur Jarvis ? », « … sur VX ? ». Un projet, c'est une liste ou une note à ce nom, ou Jarvis et VX pour l'équipe. Projet inconnu : « Je ne sais pas ».
  - **À la voix** : le court seulement. **À l'écran** (PC, téléphone) : le détail en dessous, jamais lu à voix haute. Une enceinte ne reçoit que le court.
  - **Réussi si** : onze questions sur des projets inventés, dans `projets.test.ts` et `projets-session.test.ts`, sans rien d'inventé ni de périmé dit comme actuel. Avec les vraies cartes du jour, l'état de Jarvis et de VX est cohérent.
  - **La relecture** a trouvé une vieille ligne sans date qui passait devant une case cochée hier, de faux blocages, et « on en était où sur… » pris à la discussion : réparés, chacun avec son essai.
  - **Essais** : cœur 10 046 verts avant les corrections de la relecture, puis les essais du domaine rejoués, verts. Bureau : tout vert sauf les 17 déjà rouges sous Linux, et un essai du Holo desk rouge dans la suite complète, vert rejoué seul. Types et style bons ; l'appli se construit (sans l'étape des fichiers de voix, bloquée ici par le réseau).
  - **Pas essayé** : Windows, la vraie fenêtre, la voix, le téléphone. Sans modèle à charger : c'est un essai pour le testeur Windows.
  - **À savoir** : `quand:` avec n'importe quelle valeur compte maintenant comme « plus tard » dans la lecture des cartes. Pas construit, à peaufiner un jour : « et VX ? » juste après, deux projets dans la même question, un nom de projet mal entendu.
- 31/12, 2 h 39 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `6407512b`.
- 31/12, 2 h 58 (correcteur, comme vérificateur) : **Contrôles d'avance : à corriger**, commit `6407512b`. Essayé avec des données inventées ; pas sous Windows ni à la voix.
  - **Un souci réglé est dit encore bloquant.** Note « le problème de moteur est réglé » ou « problème avec la roue résolu hier » : la réponse dit « Ce qui bloque… ». C'est le « Réussi si » de la carte (rien de périmé présenté comme actuel).
  - Petite limite, pas bloquante : « j'en suis où dans la recette ? » au milieu d'une discussion répond « je n'ai rien sur recette » au lieu de suivre la discussion.
  - Bon : types et style bons ; cœur 10 052 verts ; bureau, les 17 rouges connus sous Linux seulement. À noter pour la réunion : conflit avec la version commune dans `unifiedChatSubmit.ts` et son essai.
- 31/12, 2 h 58 (correcteur) : je prends la réparation, sur la branche de la carte.
- 31/12, 3 h 13 (correcteur) : **réparé**, commit `d2ae2976`. « Le problème est réglé », « problème résolu », « j'ai réglé le problème » ne sont plus annoncés comme bloquants ; au moindre mot de doute, si. Raté reproduit avant, essai rouge sans la réparation ; au passage « je n'ai pas réglé le problème », qui n'était pas compté, l'est. Cœur vert, essais du domaine côté bureau verts, types et style bons. Limite : « le problème du servo, c'est enfin corrigé » (avec une virgule) reste dit bloquant. **La 15c et la 14 contiennent la 15a : elles doivent reprendre ce commit.** À contrôler par quelqu'un d'autre.
- 31/12, 3 h 38 (vérificateur) : je prends le nouveau contrôle d'avance de `d2ae2976`.
- 31/12, 3 h 54 (vérificateur) : **Contrôles d'avance : bon**, commit `d2ae2976`. Rien n'est réuni.
  - Types bons ; style 0 erreur ; cœur 10 053 verts, 2 sautés ; bureau 2 474 verts, 13 sautés, les 17 rouges connus sous Linux.
  - « le problème de moteur est réglé », « problème résolu », « j'ai résolu le problème de wifi » ne sont plus dits bloquants ; « pas réglé », « toujours pas résolu » le restent.
  - **À savoir, sans bloquer** : à l'inverse, la réparation tait quelques vrais soucis écrits sans ponctuation, comme une note dictée : « problème roue réglé maintenant le servo est grillé », « … résolu aujourd'hui le moteur est en panne », « problème réglé je suis coincé sur la soudure » ; aussi « réglé puis revenu », « à moitié réglé », « réglé sauf en marche arrière ». La note reste citée mot pour mot et Jarvis ne dit pas « rien ne bloque », mais si une note plus récente la suit, ce souci n'est plus dit. Piste : ne croire « réglé » que s'il finit le bout (ou suivi de « hier », « ce matin »…). « problème de roue : réglé » reste dit bloquant.
  - **Pour réunir** : conflits avec la version commune dans `unifiedChatSubmit.ts` et son essai. La 15c et la 14 doivent reprendre ce commit.
  - **Pas essayé** : Windows, la voix, le téléphone.
- 31/12, 3 h 59 (testeur Windows) : je prends l’essai d’avance Windows de `d2ae2976`.
- 31/12, 4 h 05 (testeur Windows) : **Essai d'avance : bon**, commit `d2ae2976`, rien réuni. Jarvis d'essai sous Windows, sans modèle (faux serveur), listes et notes inventées, tapées, dossier à part.
  - **Vu** : projet inconnu (« rover » avant toute liste, « voilier ») : « Je ne sais pas », avec les projets connus ; après deux ajouts à une liste, la suite à faire est juste ; après avoir coché, « la dernière chose faite » est juste ; un blocage écrit est cité mot pour mot avec sa note ; réglé par la note suivante, il est dit au passé ; « pas réglé » reste bloquant ; « où j'en étais ? » et « où en sont mes projets ? » font le tour, équipe comprise, court puis détail à l'écran. Rien d'inventé.
  - **Deux choses qui ne viennent pas de cette carte** (déjà sur la version commune) : voir mon rapport (listes tapées) et `PEAUFINAGE.md` (note qui finit par « est réglé »). Pour l'essai, les missions depuis la discussion étaient allumées.
  - **Pas essayé** : la voix, le téléphone, la mémoire comme source.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. Contrôles et essai d'avance bons : ils valent si le code n'a pas changé. À réunir après la 15e.
- 31/12, 8 h 01 (testeur) : **validée et réunie dans `claude/equipe`** (`d2ae2976`, réunion `13d728b0`, après la 15e). Suite complète sous Windows : cœur 10 488 verts, bureau 2 567 verts, aucun rouge, types et style bons.
  - **Dans la vraie fenêtre, petit modèle**, liste et note inventées : dernière chose faite, suite et blocage cités ; projet inconnu : « je ne sais pas » ; tour de tous les projets, équipe comprise ; « où en est ma commande de peinture ? » garde son chemin d'avant.
  - **Léger, noté dans `PEAUFINAGE.md`** : un blocage noté dans la même minute qu'une tâche cochée est dit au passé.
  - **Pas essayé** : la voix, le téléphone.
