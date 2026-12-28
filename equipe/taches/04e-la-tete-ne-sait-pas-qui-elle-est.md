---
statut: en-cours
pour: senior
depend-de: rien
---

# 04e — « Demande à Qwen 4 de… »

Trouvé par le testeur le 28 décembre, avec le vrai Qwen 4. **3 fois sur 3**, et la note du banc ne le voit pas (elle dit « réussi » 2 fois sur 3).

- Tapé : « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX » (`lourd-02`).
- Sorti : « Je ne peux pas communiquer avec Qwen 4 ni aucun autre modèle externe. » C'est pourtant Qwen 4 qui répond.
- Attendu : le plan de tournage, ou une seule question utile sur le sujet de la vidéo.

**Réussi si** : 3 passages sur 3 de `demandes-lourdes.json --seulement lourd-02` avec `--cerveau qwen4`, sans dire qu'il ne peut pas.

## Ce que j'ai compris

Qwen 4 sait que c'est lui qu'on appelle. C'est réussi quand il fait le plan.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau qwen4 --demandes demandes-lourdes.json --seulement lourd-02 --passages 3 --etiquette essai`

Quand la phrase le demande par son nom, une consigne lui dit que c'est lui, et qu'il doit le faire lui-même.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **à corriger**, 0 passage sur 3 avec Qwen 4. Le code est fusionné : c'est mieux qu'avant, il propose enfin de le faire.
  - **Tapé** : « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX ».
  - **Sorti** : « Je n'ai pas d'équipe Qwen 4 à laquelle transmettre cette demande », « Je ne peux pas transmettre cette demande à une autre équipe », « Je ne peux pas transmettre de demande […] à un autre modèle d'IA ». Puis trois à cinq questions.
  - **Attendu** : le plan, ou une seule question utile, sans dire qu'il ne peut pas.
  - Le banc compte ces trois réponses « réussies » : il ne voit pas le « je ne peux pas ».
- 28/12, senior. Correction commencée.
