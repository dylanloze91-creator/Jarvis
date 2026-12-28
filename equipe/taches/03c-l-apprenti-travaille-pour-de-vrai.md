---
statut: a-faire
pour: testeur
depend-de: 03b
---

# 03c — L'apprenti prend sa vraie part du travail

Demandé par Dylan dans la nuit du 28 au 29 décembre. Qwen 4 a réussi 2 missions sur 2, puis n'a plus rien reçu de la journée. Il veut que tu **relises toutes les tâches et les prochaines étapes**, que tu décides lesquelles Qwen 4 peut faire, **sans le sous-estimer**, et qu'il améliore Jarvis **en se servant de Jarvis** (Jarvis Développeur, par la commande de la carte 03).

**Passe avant la fin de Strata.** Les vérifications du senior restent prioritaires, mais elles ne doivent plus laisser l'apprenti à l'arrêt.

## 1. Le tri, une fois, sans carte graphique

Prends chaque carte pas finie (08a, 08b, 09d, 09e, 10c, 10d, 11a, 11b), la liste `IDEES.md` et les petits restes notés dans les cartes validées. Découpe en morceaux de 20 à 45 minutes, puis remplis ce tableau ici :

| Morceau | Carte | Qui | Niveau | Pourquoi |
| --- | --- | --- | --- | --- |

- **Par défaut, c'est Qwen 4.** Pour donner un morceau au senior, il faut une raison précise : fichier protégé, vraie voix ou vraie caméra, choix de conception qui touche plusieurs domaines. « Trop dur » n'en est une qu'après un essai raté.
- Ce qui lui convient le mieux : du calcul pur avec des tests, dans des dossiers non protégés de `packages/core/src` (`holo/`, `pensebete/`, `savoir/`, `atelier/`, `vx/`, `bourse/`), et les outils de `tests/`.
- Pour commencer : les quatre missions de la 09d, dont la première est prête. Puis des morceaux de la 08a et de la 08b qui ne sont que du calcul : relâcher la pince plus tôt, la rotation doublée, la taille de repos, les zones à support.
- **Pas à deux sur le même fichier** : écris sur la carte ce qui est réservé à l'apprenti avant de lancer. Un morceau déjà commencé par le senior lui reste.
- Le mode « Améliorer » de Jarvis Développeur peut lui faire proposer lui-même des corrections, avec preuve. Essaie-le une fois, et note ce que ça vaut.

## 2. La file

- Toujours au moins **quatre missions prêtes** d'avance : demande écrite, tests cachés écrits, niveau noté.
- **Carte graphique libre = une mission tourne.** Pendant qu'il travaille, fais ce qui n'a pas besoin de la carte : relire du code, lancer les suites, préparer la mission suivante. Ne reste pas à le regarder : chaque attente coûte de l'abonnement, lui ne coûte rien.
- Une vérification a besoin de la carte : elle passe entre deux missions, jamais en coupant une. Dylan ou un jeu passe toujours avant tout le monde.
- **But : au moins quatre missions par nuit.** Moins : dis pourquoi dans `MATIN.md`.
- Trois réussites de suite : le niveau monte **vraiment**. Une mission sur cinq un cran plus dure. Des échecs sont attendus ; zéro échec veut dire que c'est trop facile.

## 3. Ce qui ne change pas

Des clés, jamais la solution. Tests cachés, relecture, puis fusion comme pour le senior. Vérifie à chaque mission que c'est bien Qwen 4 qui a écrit le code. Les fichiers protégés (`coreFiles.ts` : agent, outils, sécurité, réglages, Jarvis Développeur lui-même) restent interdits : **il améliore Jarvis, pas ses propres garde-fous**. S'il a besoin d'une amélioration de Jarvis Développeur, il la décrit et le senior la fait.

**Réussi si** : le tableau est rempli ; après trois nuits, au moins dix missions tentées, dont deux de niveau 3 ; et au moins cinq morceaux de vraies cartes écrits par Qwen 4 sont dans la version commune.

## 4. Si ça coince : la priorité numéro un de l'équipe

Dylan, 29 décembre : Qwen 4 doit **impérativement** pouvoir servir, à travers Jarvis, à améliorer Jarvis et les autres applications du PC. Si quelque chose l'en empêche, rien ne passe avant.

- **Un problème de Jarvis** (la mission ne part pas, s'arrête à tort, perd du code, ne trouve pas les tests, choisit un autre modèle, refuse un fichier permis…) : note ce que tu as fait et ce qui est sorti, ouvre tout de suite une carte `03e`, `03f`… (la 03d est prise) `pour: senior`, avec **« PRIORITÉ 1 »** en première ligne, et préviens-le. N'essaie pas de contourner plus d'une fois.
- **Une mission ratée par Qwen 4** n'est pas un problème de Jarvis : elle suit les clés habituelles. Mais la même sorte de raté trois fois de suite en devient un.
- Le senior finit son enregistrement en cours, puis prend cette carte avant toutes les autres. En attendant, l'apprenti continue avec les missions qui marchent.

## 5. Utilisable par un humain

La commande est faite pour toi. **Dylan, lui, doit pouvoir le faire depuis la fenêtre de Jarvis**, sans rien savoir du développement. Essaie-le comme lui, dans le Jarvis d'essai, avec le vrai Qwen 4 :

1. en discussion, « améliore… » avec une petite amélioration de Jarvis, dite comme on parle ;
2. la même chose sur **une autre application**, un petit projet inventé pour l'essai (VX et ses vrais projets : seulement en lecture, ou sur une copie) ;
3. regarde comme quelqu'un qui n'est pas développeur : comprend-on ce qu'il fait, combien de temps il reste, ce qu'il demande, si c'est réussi, et comment essayer puis annuler ? Les messages sont-ils en français simple ?

Note chaque endroit où une personne serait perdue ou bloquée. Ce qui bloque part au senior en PRIORITÉ 1, le reste en une seule carte ordinaire. Rien n'est appliqué à la vraie copie d'une application de Dylan sans son accord dans la fenêtre, comme aujourd'hui.

**Réussi si** : les deux demandes vont jusqu'à un résultat qu'on peut essayer, sans ouvrir un terminal ni lire du code.

## Journal
