---
statut: en-cours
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

(rempli par le senior)

## Journal

- 28/12, senior. Commencée. Cause : aucune règle ne lit « coupe tout ça », le petit modèle devine.
