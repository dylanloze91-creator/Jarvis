---
statut: a-verifier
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
