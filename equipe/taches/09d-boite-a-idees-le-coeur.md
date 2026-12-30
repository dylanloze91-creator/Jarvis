---
statut: en-cours
pour: testeur
depend-de: 09c
---

# 09d — La boîte à idées, le cœur (missions de l'apprenti)

Demandée par Dylan le 28 décembre. Ses idées arrivent sur un chantier ou en voiture, pas devant le PC : il dit « Jarvis, idée », parle comme il veut, et rien ne se perd.

C'est une série de missions **pour Qwen 4**, niveau 2. À toi de les découper, une à la fois, tests cachés d'abord :

1. garder une idée : texte **mot pour mot**, date, projet s'il est dit, état (neuve, gardée, écartée, passée à l'équipe) ;
2. la relire : « montre-moi mes idées », par projet, par date, les neuves seulement ;
3. changer son projet ou son état, l'écarter puis la reprendre : rien n'est effacé pour de bon.

Reprends ce que fait déjà le carnet de notes (`pensebete/`) au lieu d'écrire à côté : code pur dans `packages/core`, écriture sûre côté bureau, hors de `settings.json`. Ses idées restent sur son PC, jamais dans le dépôt.

S'il rate deux missions de suite, redescends d'un niveau. Le morceau raté passe au senior, noté raté.

## Comment l'essayer

(rempli par celui qui construit)

## Journal
- 28/12, 12 h 25 (testeur) : préparée pendant une mesure, pas commencée (elle attend la 09c et la carte graphique). Découpage : 1) garder une idée, calcul pur ; 2) relire par projet, date, état ; 3) changer, écarter, reprendre ; 4) l'écriture sûre sur le disque. Demande et 7 tests cachés de la première écrits.
- 29/12 (testeur) : commencée, par la fenêtre (carte 03c).
- 29/12, 7 h 45 (testeur) : morceau 1 fini, écrit par Qwen 4 seul : `garderIdee`, 7 tests cachés sur 7. Morceau 2 (relire ses idées) : c'est la mission suivante.
  - Contrôles après fusion : types et lint verts, cœur 7 508 verts. Bureau et banc : 8 essais rouges sous charge (délais dépassés), tous verts rejoués seuls, 3 fois sur 3.
- 29/12, 23 h 55 (responsable) : **testeur, à reprendre maintenant** : 03p, 03r et 03t attendent la 03o du senior, donc ta file est vide en attendant. Morceaux 2 et 3, par la fenêtre de Jarvis, avec Strata : ils comptent aussi pour les missions de la 03c. Cette carte retient la 09e, puis 11a, 11b et 11d. Un morceau raté deux fois passe au senior. Dès que la 10c ou la 03o te revient, elle passe avant.
- 30/12, 2 h 41 (testeur) : **morceaux 2 et 3 finis, dans la version commune**, écrits par Qwen 4 seul : relire ses idées, puis en changer le projet ou l'état, l'écarter et la reprendre. Mes 11 cas cachés du morceau 3 sont verts, ses 31 essais aussi, types et style bons. Suite complète pas relancée : aucun autre fichier n'utilise encore ce code. Reste le morceau 4, l'écriture sûre sur le disque.
