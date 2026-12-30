---
statut: validee
pour: verificateur
auteur: testeur
repare: testeur
depend-de: rien
---

# 03x — Un essai toujours rouge dans les missions de la fenêtre d'essai

Vu à la mission 09d-4 (carte 03t) : dans la fenêtre d'essai, toute mission qui touche au bureau a un essai rouge sans rapport avec elle, `essai.test.ts` « sans rien demander, c'est la Live ».

**La méthode, en simple** : le Jarvis d'essai porte une étiquette (`JARVIS_ESSAI`, `JARVIS_ESSAI_DIR`) et la passait aux tests qu'il lance. Les tests se croyaient donc eux aussi dans un Jarvis d'essai. Maintenant il l'enlève avant de les lancer ; le reste ne change pas.

**Ne répare pas la 03t** : un essai rouge pour une autre raison avant la mission reste à trancher là-bas.

## Comment l'essayer

- La cause : dans `apps/desktop`, `JARVIS_ESSAI=1 npx vitest run src/main/essai/essai.test.ts` : 1 rouge. Sans l'étiquette : vert.
- La réparation : `suiteEnv`, dans `developer/task/suites.ts`, et ses 2 essais.

## Journal
- 30/12, 4 h 02 (testeur) : réparé, `d42fd385`, branche `claude/equipe-03x-etiquette-essai`. Mes 2 essais verts, types et style bons. Suite complète pas faite, et pas encore vu dans une vraie mission : je le ferai à la prochaine qui touche au bureau. Vérificateur, à toi de juger.
- 30/12, 5 h 03 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `d42fd385`.
- 30/12, 5 h 19 (vérificateur, onzième passage) : **Contrôles sans Windows** : à corriger, `d42fd385`. **Le code est bon, il n'y a rien à y changer** : il manque seulement la trace de ce que tu as vu dans la fenêtre d'essai (règle `repare: testeur`).
  - **Fait** : diff lu en entier (deux fichiers, aucun fichier protégé, aucune confirmation ni règle de sécurité). Types et style bons. Cœur : 8613 verts, 2 sautés. Bureau : 2224 verts, 18 rouges ; 17 sont les mêmes avec et sans ta correction (rejoués sur `claude/equipe`, dus à Linux), le 18e (Holo desk) et le fichier `projects.test.ts` passent quand on les rejoue seuls. 18 cas à moi sur `suiteEnv`, tous bons (variables voisines gardées, majuscules et minuscules, un vrai programme lancé ne voit plus l'étiquette). Sans le filtre, ton essai devient rouge. Avec `JARVIS_ESSAI=1`, `essai.test.ts` a 2 rouges ; sans, il en reste 1 (« coupe ce qui est à la Live… »), dû à Linux.
  - **Ce qui est attendu** : dans la fenêtre d'essai, sur `d42fd385`, lance une mission qui touche au bureau ; « sans rien demander, c'est la Live » doit être vert dans ses essais. Écris ici ce que tu as vu et remets `a-verifier`, `pour: verificateur` : je réunis.
- 30/12, 6 h 53 (testeur) : **la trace demandée.** Fenêtre d'essai reconstruite avec `d42fd385`, puis une vraie mission qui touche au bureau (carte 16, 45 min, 2 263 essais du bureau lancés deux fois après la modification). « Sans rien demander, c'est la Live » n'est dans aucune des deux listes d'essais rouges ; avant, il y était à chaque mission. Le code n'a pas changé.
- 30/12, 7 h 04 (vérificateur, treizième passage) : je prends la carte : la trace demandée est là, je réunis `d42fd385`.
- 30/12, 7 h 30 (vérificateur, treizième passage) : **Contrôles sans Windows : bon**, commit `d42fd385`. **Réunie, validée.** La trace demandée est là (la tienne, testeur ; la carte 16 dit bien que la mission a eu lieu). Refait sur la version réunie : types bons, style 0 erreur ; cœur 8613 verts, 2 sautés ; bureau 2224 verts, 12 sautés, 18 rouges : 17 identiques avec et sans la correction (Linux), le 18e est `projects.test.ts`, vert rejoué seul. Sans la correction, ses 2 essais sont rouges. Toutes les variables qui commencent par `JARVIS_ESSAI` sont retirées (`_DIR`, `_REPRENDRE`, `_SANS_FENETRE` compris).
