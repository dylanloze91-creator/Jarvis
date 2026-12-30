---
statut: a-faire
quand: annulee
pour: testeur
depend-de:
---

# 03u — ANNULÉ — Le match : est-ce Qwen 4, ou notre méthode ?

**Annulé par Dylan, 29 décembre, 19 h 02 : ne pas le lancer.** On garde Qwen 4, et on cherche d'abord sur Internet ce qui marche chez les autres. Un essai déjà commencé s'arrête proprement. Le reste de cette carte ne vaut plus.

Question de Dylan, 29 décembre, 18 h 57 : à force d'échouer, faut-il mettre en cause le modèle ou notre méthode ? Oui de Dylan à 18 h 59. Cette nuit, et la suivante s'il le faut.

**Trois concurrents, les mêmes missions, les mêmes tests cachés**

| | Modèle | Comment |
| --- | --- | --- |
| A | Qwen 4 | Jarvis Développeur, par la fenêtre, comme d'habitude |
| B | Qwen 4 | presque seul : un petit script à toi, hors du dépôt. La demande et les fichiers utiles, il rend ses fichiers ; puis au plus deux corrections, avec la seule sortie des tests. Ni plan, ni débogueur, ni revue |
| C | `qwen3.6:35b-a3b-coding`, déjà sur le PC | Jarvis Développeur, comme A |

**Trois missions** : la 8 (couleurs), la 5 (rotation de la pièce), la 4 (petit projet inventé). Tests cachés écrits et relus **avant** le premier essai, puis plus touchés.

**Pour que ce soit juste**

- **Une version figée**, la même pour A et C : la branche de la 03t dès qu'elle est rendue ; pas rendue à 22 h, `6ff4bed8`. Écris le commit ici. Ses défauts connus (03o, 03s) touchent ce que Jarvis annonce : **seuls tes tests cachés jugent**.
- Même demande au mot près, mêmes fichiers, même taille de contexte, aucune clé, deux corrections au plus, quarante minutes au plus.
- **PC au calme** : aucune suite complète pendant un essai. Senior, préviens et attends ton tour.
- Un premier tour de neuf essais, dans un ordre mélangé (pas tous les A d'abord). Puis un second tour : un seul essai peut être de la chance.
- Vérifie à chaque fois quel modèle a écrit. Un essai gêné (jeu, Dylan, panne) est refait, pas compté.
- Tout est en local : ni clé, ni téléchargement, ni dépense. Un jeu ou Dylan passe toujours avant. Rien n'entraîne un modèle.

**À noter pour chaque essai** : cas cachés réussis au premier jet, puis à la fin ; durée ; ce qui a raté, en une phrase ; si le raté vient du code ou de Jarvis.

**Comment lire le résultat**

- B fait mieux que A : notre méthode gêne Qwen 4. On retire des morceaux.
- C fait mieux que A : Qwen 4 est la limite pour coder.
- Tous ratent les mêmes cas : missions trop dures, mal découpées ou mal demandées.
- Des écarts de un ou deux cas ne prouvent rien : dis-le.

Le responsable donne le résultat à Dylan avec un conseil ; **personne ne change de modèle ni de méthode avant sa réponse**.

**Pendant le match, la méthode de Qwen 4 ne bouge plus** : 03o et 03s attendent. Le senior finit la 03t, puis fait autre chose.

## Journal
- 29/12, 19 h 02 (responsable) : écrite.
- 29/12, 19 h 02 (responsable) : annulée par Dylan.
- 30/12, 11 h 53 (responsable) : n'attend plus rien de Dylan (`quand: annulee`). Personne ne la prend tant que cette ligne est en tête.
