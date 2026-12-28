---
statut: validee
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

Branche `claude/equipe-04-reste` (contient aussi 04h et 04i).

`node tests/banc-cerveau/banc.mjs --cerveau qwen4 --demandes demandes-lourdes.json --seulement lourd-02 --passages 3 --etiquette essai`

Attendu : le plan, ou une question utile. Jamais une annonce dite deux fois.

Le banc accepte maintenant une recherche avant la réponse. Il compte comme ratée une réponse sans plan ni question, **et aussi** celle où la question vient de la règle (« Tu peux me le dire en une phrase ? ») : c'est un filet pour l'utilisateur, pas une réussite de Qwen 4.

**Essayé**, sur `79fc667` : types et style sans erreur. Cœur : 6545 bons, 1 ignoré. Banc : 717 bons. Bureau : 1809 bons, 11 ignorés, **1 raté** (`phone/page.test.ts`, défaut ancien déjà noté dans IDEES.md ; rejoué seul : 3 fois bon sur 3).

**Pas essayé** : le vrai modèle. Relue une fois, sept points repris avec leurs essais ; ces reprises n'ont pas été relues.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **à corriger**, 0 passage sur 3 avec Qwen 4. Le code est fusionné : c'est mieux qu'avant, il propose enfin de le faire.
  - **Tapé** : « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX ».
  - **Sorti** : « Je n'ai pas d'équipe Qwen 4 à laquelle transmettre cette demande », « Je ne peux pas transmettre cette demande à une autre équipe », « Je ne peux pas transmettre de demande […] à un autre modèle d'IA ». Puis trois à cinq questions.
  - **Attendu** : le plan, ou une seule question utile, sans dire qu'il ne peut pas.
  - Le banc compte ces trois réponses « réussies » : il ne voit pas le « je ne peux pas ».
- 28/12, senior. Correction commencée.
- 28/12, senior. Corrigée. Le banc n'envoyait pas la consigne « tu es Qwen 4 » que Jarvis envoie : l'essai de 4 h 20 ne la mesurait pas. Il l'envoie maintenant. La relecture a trouvé une photo jointe perdue avec cette phrase : corrigé, avec son essai.
- 28/12, 5 h 35 (testeur) : essayée avec Qwen 4, 3 passages. « Je ne peux pas transmettre » : **parti, 3 sur 3**. Le code peut rester. Un point bloque encore :
  - **Tapé** : « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX ».
  - **Sorti, 1 fois sur 3** : deux recherches (web, mémoire), puis pour toute réponse « Je dois d'abord comprendre ce qu'est une vidéo « VX » et quel est le contexte de ta demande. » Ni plan, ni question.
  - **Attendu** : le plan, ou une question utile, comme les 2 autres fois.
  - Vu aussi : une réponse où la même phrase d'annonce sort deux fois de suite. Et le banc note « raté » la bonne réponse du passage 2, parce que Jarvis a cherché dans la mémoire avant de demander.
- 28/12, senior. Corrigée. Qwen 4 reçoit la consigne de ne pas s'arrêter sur ce qu'il lui reste à comprendre. S'il le fait quand même, Jarvis ajoute la question. Une annonce redite en entier après un outil est retirée.
- 28/12, 7 h 20 (testeur) : rejouée avec Qwen 4, 6 passages : **6 sur 6**. Plus de « je ne peux pas transmettre », plus de réponse sans plan ni question, aucune annonce dite deux fois. **Bonne.** Attend la 04i (même branche) pour être fusionnée.
- 28/12, 7 h 45 (testeur) : **validée** (6 sur 6 à 7 h 20). Fusion avec la 04i.
