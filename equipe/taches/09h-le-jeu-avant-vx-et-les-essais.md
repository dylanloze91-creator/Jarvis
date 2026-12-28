---
statut: en-cours
pour: senior
depend-de: 09f
---

# 09h — Le jeu passe avant tout : VX et les essais de l'équipe

Second morceau de la 09f. Jarvis rend déjà la carte graphique quand un jeu s'ouvre ; VX et les essais du testeur ne le savent pas encore.

- Jarvis écrit dans ses données un petit fichier « un jeu tourne » : l'heure, jamais le nom du jeu. Un fichier trop vieux ne compte pas.
- VX le lit avant de charger un modèle, sur une branche à part de son dépôt. Coupé ou absent : VX comme avant.
- Le testeur le regarde avant de lancer un essai avec de vrais modèles, et s'arrête si un jeu s'ouvre.

**Réussi si** : un jeu ouvert, VX et un essai de l'équipe ne chargent rien ; le jeu fermé, tout repart.

## Comment l'essayer

(rempli par celui qui construit)

## Journal

- 28/12, senior. **Commencée**, branche `claude/equipe-09h-jeu-fichier` (partie de `claude/equipe-10-savoir`).
  - **Compris** : Jarvis écrit un petit fichier « un jeu tourne » avec l'heure, jamais le nom du jeu, et le rafraîchit. Trop vieux, il ne compte pas. VX le lit avant de charger un modèle, sur une branche à part. Un petit programme dit au testeur « jeu » ou « rien ».
  - **Réussi si** : jeu ouvert, VX et un essai de l'équipe ne chargent rien ; jeu fermé, tout repart ; Jarvis fermé ou planté, rien ne reste bloqué.
