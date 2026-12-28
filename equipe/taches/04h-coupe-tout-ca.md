---
statut: validee
pour: senior
depend-de: rien
---

# 04h — « Allez coupe tout ça », et Jarvis dit qu'il ne peut pas

Trouvé par le testeur le 28 décembre, avec le vrai modèle (outils simulés). Défaut ancien, pas dû aux tâches 04.

- Tapé, musique en cours (`conv-01`, échange 10) : « allez coupe tout ça ».
- Sorti : **7 fois sur 22**, aucun outil, et une raison inventée : « Je ne peux pas couper la lecture pour des raisons de confidentialité et de sécurité », « Je ne dispose pas d'un outil pour arrêter la lecture ». L'équipe Musique a pourtant `spotify_pause`, qu'elle appelle les 15 autres fois.
- Attendu : la musique s'arrête. Et jamais « je ne peux pas » quand l'outil est là.

**Réussi si** : `conv-01` rejouée 6 fois, la musique s'arrête 6 fois.

## Comment l'essayer

Branche `claude/equipe-04-reste`.

`conv-01` rejouée 6 fois : à l'échange 10, « allez coupe tout ça » arrête la musique 6 fois, sans modèle.

La règle ne vaut que si la dernière action était de la musique. Le vérifier aussi pendant qu'un minuteur sonne : « arrête ça » arrête la sonnerie, pas la musique.

**Essayé**, sur `79fc667` : types et style sans erreur. Cœur : 6545 bons, 1 ignoré. Banc : 717 bons. Bureau : 1809 bons, 11 ignorés, **1 raté** (`phone/page.test.ts`, défaut ancien déjà noté dans IDEES.md ; rejoué seul : 3 fois bon sur 3).

**Pas essayé** : le vrai modèle. Relue une fois, sept points repris avec leurs essais ; ces reprises n'ont pas été relues.

## Journal

- 28/12, senior. Commencée. Cause : aucune règle ne lit « coupe tout ça », le petit modèle devine.
- 28/12, senior. Finie. La relecture a trouvé que « arrête ça » coupait la musique pendant une sonnerie : corrigé, avec son essai.
- 28/12, 6 h 55 (testeur) : vrai modèle, `conv-01`, 6 passages : « allez coupe tout ça » arrête la musique **6 fois sur 6**. Bonne. Pas essayé : la sonnerie d'un minuteur. Attend la 04i (même branche) pour être fusionnée. À côté, 1 fois sur 6 : « ok. remets la musique d'avant, le blues » relance Take Five et dit ne pas pouvoir mettre du blues.
- 28/12, 7 h 45 (testeur) : **validée** (6 sur 6 à 6 h 55). Fusion avec la 04i.
