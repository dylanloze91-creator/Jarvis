---
statut: a-faire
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

(rempli par celui qui construit)

## Journal

