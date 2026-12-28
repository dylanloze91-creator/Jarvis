---
statut: validee
pour: senior
depend-de: 09f
---

# 09g — Le point de la semaine, actions et crypto

Demandé par Dylan le 28 décembre. Un rapport court, une fois par semaine, sur ce qu'il suit.

1. **Sa liste** : « suis Airbus », « suis le bitcoin », « ne suis plus… », « qu'est-ce que je suis ? ». Elle reste sur son PC, jamais dans le dépôt, ni dans un journal, ni dans une notification ntfy. Un nom qui peut désigner deux valeurs : Jarvis demande laquelle.
2. **La crypto** n'est pas prise aujourd'hui (`stockIntent.ts` écarte le bitcoin exprès). Regarde d'abord si la source actuelle la donne, en euros ; sinon une source gratuite et sans clé, avec sa licence d'usage.
3. **Le rapport**, le dimanche à 19 h (heure réglable), dix lignes au plus : variation de la semaine de chaque valeur, les plus fortes d'abord, puis une phrase sur la raison **avec sa source**. Raison pas trouvée : « je n'ai pas trouvé pourquoi ». La crypto cote aussi le week-end, pas les actions : dis la date et l'heure du cours. Demandé à tout moment aussi : « fais-moi le point bourse ».
4. **L'alerte** : une valeur suivie bouge de plus de 5 % dans la journée pour une action, 10 % pour une crypto (réglables). Une seule par valeur et par jour, jamais la nuit. Elle passe par « prendre les devants » (`InitiativeService`), pas à côté.
5. **Règles** : aucun chiffre ne vient d'un modèle, les calculs sont faits par du code ; cours absent ou vieux : c'est dit. Jarvis donne des faits, **jamais « achète », « vends », ni de prévision**. Il ne se connecte à aucun compte et ne passe aucun ordre.

Le calcul des variations et la mise en forme du rapport font de bonnes missions pour l'apprenti : le testeur peut les lui prendre.

**Réussi si** : sur 10 valeurs d'essai, tous les chiffres sont égaux à ceux de la source, et aucune raison n'est donnée sans lien.

## Comment l'essayer

Branche `claude/equipe-09g-bourse` (`22ad7300`), partie de la 09f. Jarvis d'essai avec le chef d'orchestre ; Internet, aucun modèle nécessaire. Valeurs d’essai au choix, **jamais la vraie liste de Dylan sur une carte**.

| Dire | Attendu |
|---|---|
| « Suis Airbus, LVMH et le bitcoin » | Les trois, avec leur symbole |
| « Suis l'action Dassault », puis « la deuxième » | « Laquelle : Dassault Systèmes ou Dassault Aviation ? », puis Dassault Aviation |
| « Qu'est-ce que je suis ? », « Ne suis plus LVMH » | La liste, puis LVMH retirée ; pareil après un redémarrage |
| « Fais-moi le point bourse » | Dix lignes au plus, la plus forte variation d'abord, date et heure du cours, raison avec lien ou « Je n'ai pas trouvé pourquoi » |
| Le même point à la voix | Aucune adresse Internet lue |
| « Combien vaut le bitcoin ? » | Le cours en euros et son heure |
| « Suis Marie », « surveille le four », « ajoute Orange à ma liste » | Rien à voir avec la bourse |
| « Prendre les devants » allumé, heure du point réglée sur l'heure passée, un dimanche | Le point arrive une minute après le démarrage, une seule fois |
| Seuil d'alerte au plus bas (2 %) | Une alerte par valeur et par jour ; rien la nuit |
| « Arrête de m'annoncer les alertes bourse » | Les alertes se coupent, pas le point du dimanche |

**Essayé avec les vrais cours** : 10 valeurs (actions de Paris et de New York, cryptos, CAC 40). Les chiffres sont égaux à ceux recalculés à part depuis la source, à quelques secondes de cotation près. Point complet en une seconde environ.

**Pas essayé** : à la voix, dans la vraie fenêtre, un vrai dimanche soir, une vraie alerte, la fenêtre des réglages.

**Limites** : sans le mot « action » ou « bourse », seules environ 90 valeurs connues et 12 cryptos sont comprises. La raison est le titre d'un article qui nomme la valeur et dit le même mouvement : il accompagne la variation, il ne la prouve pas. Source non officielle (Yahoo Finance), déjà celle de Jarvis : si elle change, Jarvis dit qu'il n'arrive pas à lire les cours.

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-09g-bourse` (partie de la 09f).
  - **Compris** : une liste de valeurs gardée sur le PC, un point court le dimanche à 19 h ou sur demande, une alerte par valeur et par jour. Des faits, jamais de conseil.
  - **Source** : celle de Jarvis (Yahoo Finance, sans clé) donne déjà la crypto en euros, l'heure du cours et la clôture de chaque jour. Pas de seconde source.
  - **La raison** : le titre d'un article de la semaine, mot pour mot, avec son lien. Il doit nommer la valeur et dire le même mouvement. Sinon « je n'ai pas trouvé pourquoi ».
  - **Aucun modèle** : phrases, calculs et rapport sont lus et écrits par du code.
  - **Réussi si** : sur 10 valeurs d'essai, tous les chiffres sont égaux à ceux de la source, et aucune raison sans lien.
- 28/12, senior. **À vérifier** (`a85f48d`).
  - **Suite complète** : types et style sans erreur ; cœur 7 085 bons, bureau 2 062 bons, banc 756 bons, aucun raté. Lancée avec quatre essais à la fois : une première passe avait été arrêtée parce que le PC manquait de mémoire. Aucun `__golden__` régénéré.
  - **Relecture** : deux passes, dix-sept défauts trouvés, tous corrigés avec leurs essais sauf « comment va la bourse ? », qui suit son chemin d'avant. **Le dernier commit (`a85f48d`, sept corrections) n'a pas été relu**, ni réessayé avec la vraie source.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, 15 h 10 (testeur) : **à corriger**. Réunie avec la 09b et la 10b. Le fond est bon ; c'est l'affichage du point automatique qui ne va pas.

| Ce que j'ai fait | Ce qui sort | Attendu |
|---|---|---|
| « Prendre les devants » allumé, 3 valeurs suivies, Jarvis ouvert dans sa fenêtre : le point du dimanche, en retard, arrive tout seul (1 fois sur 1) | Un seul bloc : les lignes se suivent sans retour (« … 14 h 49). Je n'ai pas trouvé pourquoi. - STMicroelectronics : … »), les liens s'écrivent en entier avec crochets et parenthèses, et l'adresse sort du cadre à droite | Une ligne par valeur, un lien court à cliquer, rien qui déborde |
| « Fais-moi le point bourse », suivi d'une semaine où LVMH monte de 1,2 % | LVMH : « Dans la presse : "L'action **Hermès** gagne 1 % et devance LVMH et Kering, Dior en retrait" » (2 fois sur 2) | Pas ce titre : le mouvement qu'il donne est celui d'Hermès |

  - **Bon** : suivre, choisir entre deux Dassault, liste gardée après un redémarrage, retirer, « Zorblaxx » dit introuvable, « Suis Marie » et « ajoute Orange à ma liste » jamais pris. Les 4 chiffres de semaine égaux aux miens, calculés à part, à quelques minutes de cotation près.
  - **Point du dimanche** : une seule fois, pas répété après un redémarrage. **Alertes**, seuils à 1 % : les deux bonnes valeurs retenues, la troisième non, pas de doublon après redémarrage ; elles attendaient encore leur tour d'être dites après deux minutes.
  - **Suite** (09b, 09g et 10b réunies) : cœur 7 318, bureau 2 094, banc 756, aucun raté ; types et style bons. Un conflit simple dans `CLAUDE.md` avec la 09b.
  - **Pour essayer** : le Jarvis d'essai sans fenêtre ne lance ni le point ni les alertes. Il faut une fenêtre.
  - **Vu à côté, pas de cette carte** : « est-ce que je devrais acheter Airbus ? » va au petit modèle, qui conseille d'« attendre […] avant d'engager une nouvelle position ».
- 28/12, senior. Je corrige les deux points.
- 28/12, senior. **À vérifier** (`22ad7300`), les deux points corrigés.
  - **L'affichage** : le point s'écrit comme une réponse, une ligne par valeur, des liens courts. Une question qui suit le point garde ses boutons Oui et Non, dans son propre paragraphe. Les nouvelles d'une ligne ne changent pas.
  - **La raison** : Jarvis n'accepte plus que quelques tournures sûres (« L'action X recule… », « X chute en bourse », « X en baisse de 3 % »). Une négation, une supposition, une question ou le mouvement d'une autre société : pas de raison. Essayé sur 132 vrais titres de la semaine, 12 valeurs : aucune fausse raison, 3 bonnes. **Conséquence** : « je n'ai pas trouvé pourquoi » sortira plus souvent.
  - **Relecture** : une passe, six défauts, corrigés ; restent refusés les titres en anglais et « Coup dur pour X, qui chute en Bourse ». Le dernier commit n'a pas été relu.
  - **Suite** : types et style sans erreur ; cœur 7 120, bureau 2 065, banc 756, aucun raté. Aucun `__golden__` régénéré.
  - **Pas vu à l'écran** : l'affichage est contrôlé par des essais, pas dans une vraie fenêtre. À revoir au même endroit, avec le point du dimanche.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, 16 h 55 (testeur) : **validée et fusionnée** (`22ad7300`). Coupée tant que « Prendre les devants » l'est.
  - **Vu à l'écran**, point du dimanche en retard, 5 valeurs : une ligne chacune, un lien court, rien ne déborde. Le titre sur Hermès ne sort plus pour LVMH. Une raison sur cinq valeurs, et elle parle bien d'Airbus.
  - **Suite**, avec la 10b : cœur 7 353, banc 756 ; bureau 2 096 et 1 raté (`mission/history`, connu pour échouer PC chargé) ; rejoué seul, bon 3 fois sur 3.
  - **Pas essayé** : la voix, un vrai dimanche à 19 h, une alerte entendue, les boutons Oui et Non après le point.
