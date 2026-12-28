---
statut: a-verifier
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

**Jarvis** : `claude/equipe-09h-jeu-fichier` (`4714fb8c`), partie de `claude/equipe-10-savoir`. **VX** : `jarvis/jeu-d-abord` (`d5a606c`), partie de `jarvis/etat-et-demandes`, projet d'essai, case « Travailler avec Jarvis » cochée.

**Pour le testeur, dès que c'est réuni** : lancer chaque essai avec un vrai modèle par `node scripts/jeu-en-cours.mjs -- <commande>`. Il ne part pas pendant un jeu, et s'arrête si un jeu s'ouvre (code 3). Sans commande, il dit « jeu » ou « rien ». Il ne sait rien tant qu'aucun Jarvis avec la 09f ne tourne : la Live 5.0.85 ne l'a pas.

| Faire | Attendu |
|---|---|
| Ouvrir un jeu, attendre 5 secondes, `node scripts/jeu-en-cours.mjs` | « jeu » ; `jeu.json` ne contient aucun nom de jeu |
| Jeu ouvert, écrire dans la discussion de VX | « Un jeu tourne : j'attends la fin de la partie… », aucun modèle chargé, le bouton d'arrêt marche |
| Fermer le jeu | Environ 20 secondes après, VX répond tout seul |
| Lancer `Monter.bat`, puis ouvrir un jeu | Le montage attend, puis finit ; l'attente ne compte pas dans ses 30 minutes |
| VX au repos, Qwen 4 encore chargé, puis ouvrir un jeu | Qwen 4 quitte la carte en quelques secondes |
| Jeu ouvert, « dis à VX de raccourcir l'intro » | Refus tout de suite, avec la raison |
| Fermer Jarvis de force pendant une partie | VX repart en une minute au plus |
| Case décochée dans VX | VX comme avant, jeu ou pas |

**Pas essayé** : aucun vrai jeu, aucun vrai modèle, ni la fenêtre de VX, ni un montage. Tout est essayé avec de faux serveurs.

**Limites** : une transcription ou un calcul déjà lancé sur la carte quand le jeu s'ouvre va jusqu'au bout. L'assistant d'animation de VX refuse au lieu d'attendre : sa fenêtre n'a pas de bouton d'arrêt.

## Journal

- 28/12, senior. **Commencée**, branche `claude/equipe-09h-jeu-fichier` (partie de `claude/equipe-10-savoir`).
  - **Compris** : Jarvis écrit un petit fichier « un jeu tourne » avec l'heure, jamais le nom du jeu, et le rafraîchit. Trop vieux, il ne compte pas. VX le lit avant de charger un modèle, sur une branche à part. Un petit programme dit au testeur « jeu » ou « rien ».
  - **Réussi si** : jeu ouvert, VX et un essai de l'équipe ne chargent rien ; jeu fermé, tout repart ; Jarvis fermé ou planté, rien ne reste bloqué.
- 28/12, senior. **À vérifier.**
  - VX attend au lieu d'échouer : un montage de plusieurs heures n'est pas perdu à cause d'une partie.
  - Trouvé en chemin et corrigé dans VX : une tâche qui dépassait son délai restait « en cours » jusqu'à la réouverture du projet, au lieu de repartir.
  - **Relecture** : une passe, onze défauts, tous corrigés avec un essai pour la plupart. **Ces corrections n'ont pas été relues.**
  - **Suite Jarvis** : types et style sans erreur ; cœur 7 570, bureau 2 117, aucun raté ; banc du cerveau pas relancé (rien n'y touche). **Suite VX** : types et couches sans erreur, 967 bons, 44 sautés.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
