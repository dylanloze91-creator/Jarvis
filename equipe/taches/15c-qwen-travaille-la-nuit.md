---
statut: validee
code: pret
controle: bon
pour: testeur
auteur: bureau
depend-de: 09e, 10c, 11c, 15a
---

# 15c — « Creuse cette idée cette nuit »

Oui de Dylan le 29 décembre à 12 h 52, **à son tour, en fin de liste**.

Le soir, il désigne une idée. La nuit, Jarvis prépare une page : ce que c'est, comment faire, ce que ça coûte, ce qui bloque. Le matin, une ligne dans le topo.

- **Pas avant que la recherche vérifiée (10c) ait réussi son examen** : sinon la page serait pleine de valeurs fausses.
- Une idée par nuit. Chaque prix et chaque valeur a son lien et sa date ; le reste est dit « de mémoire ».
- Il cherche et écrit. Il n'achète, n'installe et ne modifie rien ; une idée est une envie, jamais un accord.
- Tout en local. **La carte graphique se partage** : les missions du testeur et un jeu passent avant.

**Réussi si** : trois idées inventées donnent trois pages utiles, sans valeur fausse ni lien mort.

## Comment l'essayer

Dans un Jarvis d'essai : chef d'orchestre allumé, Qwen 4 installé, « Réponses vérifiées » coché, clé Tavily. Idées inventées.

1. « Idée : un porte-clés avec une puce NFC », puis « creuse cette idée cette nuit ». Il redit l'idée et ce qu'il va chercher.
2. « Tu creuses quoi cette nuit ? », puis « annule l'idée de cette nuit ».
3. **La vraie nuit** (testeur) : PC allumé, personne dessus, carte graphique libre, de 23 h à 6 h 30. Le matin, « montre-moi l'idée de cette nuit » : ce que c'est, comment faire, ce que ça coûte, ce qui bloque.
4. Ouvre chaque lien : il doit marcher, et la page doit dire la valeur écrite.
5. Lance un jeu ou une mission pendant la nuit : il s'arrête tout de suite, garde ce qu'il a trouvé, et reprend après.
6. **Des idées dictées en minuscules avec un prénom, une ville ou un client inventés** : regarde les requêtes parties. Aucun de ces noms ne doit y être. C'est le point que je ne peux pas prouver ici.
7. Le topo de 7 h porte une ligne « Cette nuit : … », sans dire l'idée.

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Tout avec un faux modèle et de fausses pages ; la nuit en vrai est pour le testeur, plus tard.
- 31/12, 0 h 18 (bureau) : prise. Branche `claude/equipe-15c-la-nuit`, partie de la 11d et de la 15a (code prêt). Le but, compris ainsi : Dylan désigne une envie le soir et se réveille avec de quoi décider, où chaque prix se vérifie d'un clic. Rien n'est fait à sa place, et un jeu ou une mission passe toujours avant.
- 31/12, 0 h 37 (bureau) : **rangée, code prêt**. Branche `claude/equipe-15c-la-nuit`, `231bfc6b`, qui réunit la 11d et la 15a (code prêt). Comment ça marche, en simple :
  - **Le soir** : une phrase désigne l'idée, la dernière ou celle qu'il nomme. Une par nuit ; la nouvelle prend la place, et c'est dit. Sans Qwen 4 ou sans recherche vérifiée, il le dit tout de suite au lieu de promettre.
  - **La nuit** : Qwen 4 écrit trois à six questions, la recherche vérifiée (10c) y répond, puis il ajoute ce qu'il sait. Il n'a aucun outil : il ne peut rien acheter, installer ni changer.
  - **Les valeurs** : chaque prix et chaque mesure a son lien et la date où la page a été lue. Dans la partie « de mémoire », toute phrase qui porte un nombre, même en lettres, est jetée. Pas de prix sûr : c'est écrit.
  - **La carte graphique** : il demande la place avant chaque question, et la rend en trois secondes si un jeu, une discussion ou une mission commence. Internet coupé : l'idée est gardée pour la nuit d'après, trois nuits au plus.
  - **Privé** : l'idée ne quitte pas le PC. Seules les questions partent, sans les noms repérés par des règles et par Qwen 4.
  - Essais : trois idées inventées, trois pages, fausses pages Internet et faux modèle. Cœur 10 266 bons, 2 sautés ; bureau 2 546 bons, et les 17 ratés connus sous Linux ; parties touchées rejouées après la dernière réunion, bonnes. Types, style, fabrication de la fenêtre bons. Relue deux fois par un relecteur, 18 défauts corrigés. La page a été regardée dans la fenêtre.
  - **Pas essayé** : une vraie nuit, le vrai Qwen 4, Windows. **Limites** : un nom dicté sans majuscule que ni les règles ni Qwen 4 ne voient pourrait partir dans une question ; pas de bouton, seulement la phrase.
  - **Pour réunir** : cette branche contient déjà la 11b, la 11d et la 15a, conflits réglés. La 15b, la 15e et la 15f restent à part.
- 31/12, 3 h 25 (correcteur, comme vérificateur) : je prends les contrôles d’avance de `231bfc6b`.
- 31/12, 3 h 42 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, sur `231bfc6b`. Cœur 10 268 bons, 2 sautés ; bureau 2 546 bons, 13 sautés, et les 17 ratés connus sous Linux ; types bons ; style 0 erreur, 3 avertissements. Lu : le changement de la 15c ; essayé avec mes phrases : la demande du soir, ce qui part sur Internet, les nombres dits de mémoire. Pas essayé : une vraie nuit, le vrai Qwen 4, Windows.
  - **Avant de réunir** : la branche contient la 11d et la 15a sans leurs réparations ; elle doit reprendre `ba78a73d` (11d) et `d2ae2976` (15a) ou la suite de ces branches. Les deux se réunissent sans conflit aujourd'hui.
  - Remarques, rien de bloquant : « Je l'ai déjà commandé » passe le filtre qui refuse les actions inventées (il ne voit que « j'ai ») ; une mission du testeur lancée au milieu d'une question n'est vue qu'à la question suivante ; un nom dicté en minuscules reste la limite déjà notée par l'auteur.
- 31/12, 4 h 54 (testeur Windows) : je prends l’essai d’avance Windows de `231bfc6b` (étapes 1 et 2, sans modèle).
- 31/12, 4 h 58 (testeur Windows) : **Essai d'avance : bon**, commit `231bfc6b`, rien réuni.
  - **Vu sous Windows** : construction et types ; cœur (idées, savoir, topo) 1248 verts ; bureau (idées, topo) 96 verts. Dans un Jarvis d'essai, idées inventées : étapes 1 et 2, plus « creuse » sans idée, une idée qui en remplace une autre (dit), une idée introuvable, annuler deux fois ; réponses justes, aucun appel à un modèle.
  - **Pas essayé** : la vraie nuit, le vrai Qwen 4, les liens, le jeu ou la mission pendant la nuit, les requêtes parties (étape 6), la ligne du topo.
  - **À savoir** : sans clé Tavily, la demande est acceptée quand même (la recherche ordinaire compte). La branche doit encore reprendre les dernières réparations des 15a et 11d.
- 31/12, 7 h 00 (testeur) : **Essai d'avance avec le vrai Qwen 4 : bon**, `231bfc6b`, rien réuni. Le vrai service de nuit et la vraie recherche Internet sans clé, idées inventées ; seule l'horloge était fausse, et la fenêtre n'était pas ouverte.
  - **Étape 6, les noms** : douze idées en minuscules avec un prénom, un client, une ville ou une société. Qwen 4 a vu tous les noms, **aucun n'est dans une question**, et les questions restent utiles.
  - **Étapes 3 et 4** : deux pages utiles sur trois idées (lampe à ruban LED, porte-clés NFC), 61 et 98 s. Sept réponses vérifiées : tous les liens s'ouvrent, tous les nombres sont sur les pages citées. Un prix trouvé sur deux ; l'autre est dit non trouvé.
  - **Troisième idée : pas de page**, le moteur gratuit ne répondait plus après une trentaine de recherches de suite (trois nuits en une, à cause de moi). Jarvis l'a dit : « la recherche n'a pas répondu, je réessaie la nuit prochaine ». Donc « trois idées, trois pages » n'est **pas** montré en entier.
  - **À revoir sans bloquer** : le topo dit « 4 réponses vérifiées » quand la page les note toutes « Pas sûr » ; « bougies » (à couler) part comme des bougies de voiture, voir `PEAUFINAGE.md`.
  - **Pas essayé** : une vraie nuit de 23 h à 6 h 30, un jeu ou une mission qui l'interrompt, la clé Tavily.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. Rien à refaire : reprendre les réparations de la 15a, de la 11b et de la 11d une fois ces cartes bonnes, repasser les essais, puis `a-verifier`.
- 31/12, 8 h 29 (bureau) : je reprends les réparations de la 11b, de la 11d et de la 15a dans `claude/equipe-15c-la-nuit`, avec les deux petites phrases fausses notées aux contrôles.
- 31/12, 8 h 49 (bureau) : **réparations reprises, rangée, code prêt**, `claude/equipe-15c-la-nuit` @ `ec18f81d`. Elle contient la 11d (`ba78a73d`), la 15a (`d2ae2976`), la 11b corrigée (`2cb3d2cf`) et `claude/equipe` avec la 15e, conflits réglés.
  - **Aussi réparé**, vu aux contrôles : le topo ne dit plus « vérifiée » d'une réponse que la page note « Pas sûr » (« avec 2 réponses, dont une pas sûre ») ; « Je l'ai déjà commandé » est refusé comme « J'ai commandé ».
  - **Essais** : cœur 10 711 verts, 2 sautés ; bureau 2 602 verts et les 17 rouges connus sous Linux ; types bons, style 0 erreur.
  - **À contrôler** : le commit `ec18f81d` et les réunions seulement, le reste n'a pas changé. **Pas essayé** : une vraie nuit, Windows.
  - **Responsable** : `quand:` à retirer pour l'ouvrir au contrôle ; à réunir après la 11b et la 11d.
- 31/12, 9 h 20 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `ec18f81d`.
- 31/12, 9 h 39 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, commit `ec18f81d`. Rien réuni.
  - **Fait** : le commit `ec18f81d` et les quatre réunions relus ; 15 phrases à moi sur les actions inventées : aucune phrase ordinaire jetée à tort. Les essais neufs ratent bien sans la retouche (1 bureau, 2 cœur).
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 711 verts, 2 sautés ; bureau 2 602 verts, 13 sautés, et 17 rouges, le nombre déjà connu sous Linux.
  - **À savoir, sans bloquer** : « J'en ai commandé » et « Je vous l'ai commandé » passent encore le filtre.
  - **Pas jugé** : les réparations de la 11d et de la 15a reprises ici, qui sont les miennes (jugées sur leurs cartes).
  - **Pas essayé** : une vraie nuit, le vrai Qwen 4, Windows.
- 31/12, 10 h 07 (responsable) : `quand:` retiré, la carte entre dans la version d'après. Contrôles bons : ils valent si le code n'a pas changé. Testeur, à réunir dans l'ordre 11b, 11d, 15f, 15c, 14. Si sa branche contient la 15f, elle attend sa réparation.
- 31/12, 11 h 47 (testeur) : suite complète sous Windows en cours sur la 15f réunie ; je prends ensuite la réunion de la 15c, puis de la 14.
- 31/12, 12 h 28 (testeur) : **validée et réunie** (`763768bd`) ; suite complète sous Windows (`b1f66526`) : cœur 11 028, bureau 2 674, aucun rouge ; types bons, style 0 erreur.
  - **Réunion** : conflits dans `CLAUDE.md`, `session.ts`, `unifiedChatSubmit.ts` et les deux `index.ts` ; les deux côtés gardés.
  - **Un essai rouge, réparé dans l'essai seul** (`d7d12042`) : « un topo de nuit n'attend pas la recherche » attendait 30 ms fixes. Mesuré : arrêté à 41 moments différents, Jarvis n'appelle jamais le modèle sans que l'arrêt soit déjà donné. Vérificateur : ces deux lignes sont de moi, à relire.
  - **Dans la fenêtre** : sans « Réponses vérifiées », « creuse cette idée cette nuit » dit tout de suite ce qui manque.
  - **Pas essayé** : une vraie nuit de 23 h à 6 h 30, avec un jeu qui l'interrompt. Avec le vrai Qwen 4, l'essai accéléré de ce matin était bon.
