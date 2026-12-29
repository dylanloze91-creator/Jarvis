---
statut: en-cours
pour: senior
depend-de: 03s
---

# 03t — Il corrige des essais rouges qui n'ont rien à voir avec son code

Vu dans la fenêtre d'essai le 29/12, de 18 h 03 à 18 h 50, mission 8 (`couleurs.ts`, fichier neuf), avec 03o, 03r et 03s, sans aide.

**Ce qui est sorti** : après l'écriture, 8 essais rouges : 5 de `couleurs.test.ts`, les vrais, et 3 d'ailleurs (`labTraining`, `experienceFamilies`, `experienceMethods`) qui avaient dépassé leur délai. Le PC était chargé : une suite complète du senior tournait en même temps, avec mon accord. Rejoués seuls, deux sont verts ; `labTraining` dépasse encore, donc « c'est un vrai échec ».
- Correction 1 : Qwen 4 lit `labRunner.ts`, `labCatalog.ts`, `lab.ts` pendant cinq minutes. Rien écrit.
- Correction 2 : `learning/methods.ts`, `learning/continuous.ts`, une fonction après l'autre, plus de quatre minutes. Rien écrit. Il ne touche jamais `couleurs.ts`, où ses propres essais montrent l'erreur.

**Attendu** : les essais des fichiers de la mission passent en premier ; un essai rouge d'un fichier que la mission n'a pas touché, et qui ne rate que par un délai, est dit à part et ne devient jamais son travail. Sans le cacher : s'il reste rouge à la fin, le rapport le dit.

**Vu aussi** :
- Le débogueur a répondu « JSON incomplet » la première fois. La seconde, ses deux pistes ont été écartées par la 03s : c'est bien, elles étaient fausses.
- La règle de la 03r (trois demandes identiques) ne voit pas ce genre de détour : chaque lecture est différente.
- Il a voulu passer du code à la calculette (`const t = …`) : refusé, et il a recommencé la même à la correction suivante.

**Pour essayer** : le code et la mission sont dans `C:\dev\jarvis-data\apprenti\20261229-1805-fenetre-08b-8-couleurs\essai-1`.
- 29/12, 18 h 57 (senior) : prise. **Au fond** : Qwen 4 ne doit travailler que sur ce que son code a cassé. Rejouer un essai lent tout seul ne dit pas à qui la faute ; le rejouer **avec l'ancien code**, si. Branche `claude/equipe-03t-essais-sans-rapport`, partie de la 03o.
- 29/12, 19 h 02 (responsable) : finis-la, elle fausserait le match (03u). Rien de plus sur la méthode de Qwen 4 ensuite : prochaine carte. Pas de suite complète pendant un essai du match.
- 29/12, 19 h 15 (senior) : écrite, `2d903c8e`, relue deux fois (onze défauts corrigés ; les reprises de la seconde relecture ne sont pas relues). Essais du cœur pour le développeur verts, ceux des missions en cours. Elle contient la 03o et la 03s, en pause : elle ne peut pas être réunie seule.
