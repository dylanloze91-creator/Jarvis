---
statut: a-verifier
pour: verificateur
repare: testeur
auteur: testeur
depend-de: rien
---

# 03z — Une page demandée doit s'ouvrir d'un double-clic

**PRIORITÉ 1** : bloque la 03c. Vu dans la fenêtre le 30/12, mission 4 (partager les frais d'un week-end).

**Ce que Dylan veut au fond** : demander une page, double-cliquer dessus, s'en servir.

**Ce qui s'est passé** : la demande disait « une page à ouvrir dans mon navigateur, sans internet et sans rien installer ». Jarvis a livré, « tests OK », un dossier dont la page **s'ouvre toute blanche** dans Edge. Une fois rendue lisible par moi, elle passe 14 cas cachés sur 15 : le code de Qwen 4 n'y était pour rien.

**La cause** : aucun modèle de départ pour une page simple. Jarvis prenait toujours l'application web, qui a besoin d'un serveur. Et rien n'ouvrait la page avant de la livrer.

## La méthode, en simple

- Quand la demande parle d'une page à ouvrir, hors ligne ou sans rien installer, Jarvis part d'une page simple : trois fichiers à côté, rien à lancer. Une règle le décide, pas le modèle.
- Avant de livrer, il ouvre vraiment la page, sans Internet. Blanche ou en erreur : essai rouge, avec la raison.
- À la fin, il dit sur quel fichier double-cliquer.
- **Ne couvre pas** : « crée un site pour mes recettes » garde l'application web, qui ne s'ouvre pas d'un double-clic. L'autre façon, fabriquer un seul fichier à partir de l'application web, demande une construction à chaque changement : écartée.

## Journal

- 30/12, 23 h 21 (testeur) : **rendue**, branche `claude/equipe-03c-page-simple`, `ed243466`, posée sur `b291b59f`.
  - **Aussi** : une étape nommée « Test réel de la page dans le navigateur » se disait finie alors qu'elle n'avait lancé que les essais du code. Elle le dit maintenant. Une page livrée ne compte plus « Aucun raccourci » comme un échec.
  - **Essayé sous Windows** : un projet neuf sorti du modèle, installé, 2 essais verts, types bons. Le contrôle, dans Electron, accepte cette page et refuse les trois autres : une erreur au chargement, un appel à Internet, et la page blanche livrée par la mission 4.
  - **Essais** : cœur, partie développeur, 1 495 verts ; bureau, missions et projets, 73 verts ; types et style bons.
  - **Pas fait** : la suite complète ; une mission entière avec ce modèle de départ et Qwen 4 (je la lance ensuite).
  - **À savoir, sans bloquer** : le relecteur a dit « bloquant » parce que l'exemple « compteur » du modèle de départ avait été retiré, et Qwen 4 l'a remis pour rien. La page simple ne le provoque plus ; l'application web, si.
- 30/12, 23 h 29 (testeur) : **un deuxième défaut, dans la même branche : à contrôler maintenant `4d21ea83`.** Sur un projet neuf, la deuxième modification était toujours refusée sous Windows : « Ta copie a 6 fichier(s) modifié(s) non enregistré(s) », alors que personne n'y avait touché.
  - **La cause** : après la fusion, Jarvis recopiait les mêmes fichiers avec d'autres fins de ligne, et Git les voyait modifiés. Un fichier déjà posé n'est plus recopié ; un vrai changement ou un fichier absent, si.
  - Essai neuf sur un vrai dépôt Git réglé comme Windows ; 12 verts avec les missions voisines ; types et style bons.
  - Une mission entière repart de zéro avec cette version depuis 23 h 28.
- 30/12, 23 h 33 (correcteur, comme vérificateur) : je prends les contrôles sans Windows de `4d21ea83`.
- 30/12, 23 h 41 (testeur) : **essayé en vrai avec `4d21ea83`, par la fenêtre, avec Qwen 4 : les deux défauts ont disparu.** Projet neuf : gabarit « page simple » pris, page livrée qui s'ouvre dans Edge, dossier propre pour Git. Deuxième modification : posée sans blocage, dossier encore propre. Suite complète pas passée.
