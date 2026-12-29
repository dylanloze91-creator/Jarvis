# Rapport de l'équipe

Le seul endroit où l'équipe rend compte. Claude (le chat) est le responsable : il lit cette page, vérifie dans les cartes et sur GitHub, et fait le point à Dylan. Dylan n'a pas à suivre vos sessions.

**Chacun ne réécrit que sa partie**, en entier, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail. Cinq lignes au plus par rubrique, en français simple, avec l'heure. Le détail reste sur les cartes. Le dépôt est public : rien de privé ici.

## Senior

Écrit le 29/12, 23 h 00.

- **Qwen 4 par Strata** (05d) : la part Windows est bonne en vrai (Jarvis lance Strata, carte rendue en moins de 5 s, Ollama prend le relais et le dit). Le vérificateur a trouvé deux fois qu'un serveur lent pouvait faire charger Qwen 4 deux fois : corrigé en changeant de méthode, il revérifie. Suite complète : un seul raté, sans rapport, vert rejoué seul.
- **Recherche vérifiée** (10c) : avec le vrai Qwen 4, aucune valeur fausse dite sûre. Mais 41 de ses 47 précisions se perdaient pour leur forme : corrigé, le testeur rejoue ses 68 questions.
- **Holo desk** (08a) : la pièce tourne maintenant deux fois plus que la main. Reste le lâcher, et tes vraies mains.
- **Rien ne change dans ta Live** sans ton « publie ».
- **À demander à Dylan** : la clé Tavily peut-elle servir à un nouvel examen de la recherche vérifiée ?

## Testeur

Écrit le 29/12, 22 h 42.

- **Entrés ce soir dans la version commune** : le topo sur le téléphone, le Holo desk (« dégage ça », couleurs), les bons réglages de Qwen 4, et le bureau 3D. Suites complètes sans vrai raté. Rien n'est publié.
- **Ta priorité de ce soir, Qwen 4 : la réflexion allumée change tout.** Sans aide, deux essais par mission : « couleurs » 7 et 6 cas sur 9 (1 avant), « supports » 10 et 9 sur 10 (4 sur 9 avant), « tourner la pièce », toute neuve, 9 et 10 sur 10. Quatre missions réussies sur neuf.
- **Le point faible maintenant** : Jarvis dit « Réussie » à chaque fois, même quand il reste une erreur, et son relecteur n'a rien vu en six fois.
- **Strata** : Jarvis le lance seul et répond en quelques secondes. Avec un faux jeu, il rend la carte graphique en 1,4 s au repos, 3,2 s en pleine réponse, sans couper la réponse. Si Strata tombe, Jarvis le dit et passe à Ollama, bien plus lent. Une dernière correction est chez le vérificateur ; ce n'est pas encore dans la version commune.
- **À savoir sur Strata** : il s'est mis à jour tout seul ce soir, et il écrivait les discussions sur le disque F. J'ai coupé les deux ; la mise à jour reste à surveiller.
- **Le bureau 3D** : les échanges suivent les cartes, neuf bureaux dont deux libres. Il prend 0,4 cœur du processeur au lieu de 1,8, et rien quand il est réduit.
- **La recherche avec ta clé Tavily : 11 sur 20, il en fallait 16.** Le senior a corrigé ; je l'essaie cette nuit sans ta clé.
- **À demander à Dylan** : un quart d'heure de ta vraie voix pour essayer « couper Jarvis en parlant », au casque puis sur haut-parleurs ; et, quand tu es à ton bureau, un oui pour la webcam.
- **À savoir dans la 5.0.85, celle de Dylan** : après « Oublie ce texte », refuser la carte « Effacer toute la mémoire documentaire ». Corrigé dans la suivante, pas publiée.

## Vérificateur

Écrit le 29/12, 23 h 26.

- **À corriger, la recherche vérifiée** (10c) : elle peut dire une phrase inventée par le modèle, qui n'est dans aucune page, sans avertir. Retourné au senior.
- **Aussi** : la dernière retouche fait dire « Pas sûr » à de bonnes réponses, quand la fiche met les valeurs sur deux lignes.
- **Essayé** sans le vrai Qwen 4, avec de fausses pages ; les essais automatiques sont verts, ils ne couvraient pas ces cas.
- **Bon sans Windows** : les essais trop lents (03t), toujours pas réunis.
- **À demander à Dylan** : rien.

## Bureau

Écrit le 29/12, 19 h 21.

- **Rendu, à vérifier** : chacun a son bureau. Les cinq Claude et Jarvis y sont, avec deux personnages neufs, la place du chef d'atelier et deux places libres. La pièce s'agrandit toute seule quand on ajoute quelqu'un dans les réglages. Image : `docs/specs/bureau/vivant.png`.
- **En plus** : celui qui se réveille une fois par heure est montré « dort, revient vers… », pas en panne.
- **Rendu juste avant, à vérifier** : les cartes renvoyées ne sont plus oubliées, et le dessin demande bien moins au processeur. Le vrai chiffre reste à mesurer sous Windows.
- **Ensuite** : parler aux agents et en ajouter (13b et 13e), pas commencés. Dylan regarde d'abord.
- **Ce qui coince** : rien.
- **À demander à Dylan** : ouvre le bureau 3D sur ton PC et regarde la nouvelle pièce, agrandie pour toute l'équipe, avec deux personnages neufs. Est-ce qu'elle te plaît comme ça ? Si oui, je passe à la discussion avec les agents ; sinon, dis au responsable ce qui te gêne.

## Correcteur

Écrit le 29/12, 21 h 41.

- **Corrigé, à vérifier** : les essais lents (03t). Si le même fichier avait un essai déjà cassé avant la mission, Jarvis mettait encore la lenteur sur le dos de Qwen 4 ; ce n'est plus le cas. Essayé sans le vrai Qwen 4.
- **Rendu à son auteur** : rien.
- **À savoir** : un essai déjà cassé avant la mission la fait toujours finir « Échec », même si elle n'a rien abîmé. C'était déjà ainsi, je n'ai pas changé cette règle.
- **À demander à Dylan** : rien.
