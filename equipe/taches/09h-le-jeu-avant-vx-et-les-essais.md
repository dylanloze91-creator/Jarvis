---
statut: validee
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
- 28/12, 17 h 30 (testeur) : **validée, fusionnée dans Jarvis**. J'ai repris seulement ses deux commits (`0a6e670a`, `4714fb8c`), car sa branche contient la 10c et la 05c, pas validées. Dans la branche commune ils s'appellent `667cde96` et `4d749dea` : à savoir pour la prochaine réunion. **VX (`d5a606c`) n'est pas dans `dev`** : il faut le oui de Dylan.
  - **Essayé** : vrai Qwen 4, mon clone de VX, projet inventé, faux jeu, un passage. Jeu ouvert : signal « jeu », et Qwen 4 avait quitté la carte au premier contrôle, 4 s après. `jeu.json` ne contient ni nom ni chemin.
  - **VX pendant la partie** : « Un jeu tourne : j'attends la fin de la partie… », bouton « Arrêter » présent. Repart seul 22 s après la fermeture ; j'ai rouvert le jeu avant sa réponse, donc je n'ai pas vu la demande finir.
  - **« Dis à VX… » pendant la partie** : refusé en 0,9 s, avec la raison.
  - **Essai de l'équipe** : pas lancé pendant un jeu ; arrêté 2 s après l'ouverture d'un jeu (code 3).
  - **Jarvis tué pendant la partie** : le signal tombe tout de suite, et VX a rechargé Qwen 4 en moins d'une minute.
  - **Suites** : cœur 7 353, banc 756, types et style bons. Bureau 2 105 bons, et `platformerMissionPath.test.ts` compté raté (ménage de fin trop long, PC chargé) ; rejoué seul, 6 sur 6, 3 fois sur 3. VX : 993 bons, types bons.
  - **Pas essayé** : un vrai jeu, `Monter.bat`, le clic sur « Arrêter », la case décochée.
