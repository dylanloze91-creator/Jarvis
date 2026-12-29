---
statut: en-cours
pour: senior
depend-de:
---

# 03o — Une méthode avant de corriger

**PRIORITÉ 1**, oui de Dylan le 29 décembre à 12 h 49 : améliorer les missions ratées de Qwen 4. Après tes corrections en cours (03g, 10c, 11c).

**Ce que disent ses essais** (`equipe/APPRENTI.md`) : à la mission 3, trois essais sans méthode donnent 7, 8 et 8 sur 9. Le quatrième, avec une méthode et sans la solution, donne 9 sur 9 en 20 minutes, avec la vraie cause trouvée dès le plan. Entre-temps, un diagnostic faux d'un autre modèle a été suivi sans contrôle. Le testeur a donné cette méthode à la main : **Jarvis doit la donner lui-même, à chaque mission**, quel que soit le modèle.

**Avant d'écrire du code**

1. Découper la demande en cas : une ligne par chose à obtenir, avec les mots de la demande (« écartée deux fois de suite » donne deux appels à la suite, rien entre les deux).
2. Un essai par cas, écrit d'abord, qui rate sur l'ancien code (la preuve existe déjà : `fixProof`, carte 03k).
3. À la fin, chaque cas a son essai. Un cas sans essai est dit dans le rapport.

**Avant de corriger**

1. Relancer l'essai qui rate et partir de **sa** sortie, pas d'un résumé.
2. Suivre les valeurs à chaque étape, jusqu'à la première qui est fausse.
3. **Un diagnostic est une piste, pas un ordre** : il cite la ligne et la valeur fausse. S'il ne colle pas à la sortie de l'essai, il est écarté et c'est écrit.
4. Une correction qui ne change rien, ou le même échec deux fois : changer de cause, pas retoucher la même ligne.

5. **Un cas réparé n'en casse pas un autre** (vu à 13 h sur la mission 3 : le cas montré est réparé, un cas qui marchait ne marche plus). Avant de toucher une ligne, lister les autres cas qui y passent ; après, tous leurs essais repassent, pas seulement celui qui ratait.

**Fait par le code autant que possible** : relancer l'essai, comparer les échecs, vérifier qu'un cas a son essai. Le reste, en consignes courtes. Ne rallonge pas une mission facile : mesure le temps avant et après.

**Comment l'essayer (testeur, vrai Qwen 4, par la fenêtre)**

- Rejoue la mission 3 de zéro, sans aide ni méthode donnée à la main, deux fois. Avant : 7 sur 9 au premier essai.
- Puis les missions suivantes, normalement : c'est là que ça compte, la mission 3 ayant servi à écrire la méthode.

**Réussi si** : la mission 3 atteint 9 sur 9 sans aide au moins une fois sur deux et jamais moins de 8, et deux missions neuves passent du premier coup. Sinon, écris ce qui a été mesuré : on ne garde pas une règle qui n'aide pas.

## Journal
- 29/12, 13 h 02 (senior) : commencée.
