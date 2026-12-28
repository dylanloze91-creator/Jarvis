---
statut: validee
pour: senior
depend-de: 05a
---

# 05b — Une question sur un long texte part parfois à l'équipe Mémoire

Trouvé en revérifiant la 05a, vrais modèles, texte inventé de 62 000 caractères (un journal de cent jours), collé après « Résume ce texte : », puis des questions à la suite dans la même discussion.

**3 questions sur 32** vont à l'équipe **Mémoire** (choix du cerveau) au lieu de la tête. Le petit modèle répond sans avoir le texte :

| Question tapée | Ce qui sort | Attendu |
|---|---|---|
| « Quelle erreur Tibère a-t-il faite ? » (1 fois sur 7) | « … d'avoir accepté une proposition de mariage alors qu'il avait promis de se faire tuer s'il était amoureux » : **inventé**, « selon le texte » | L'huile rouge versée dans le bidon de l'huile bleue |
| « Combien de personnes sont mortes dans le journal ? » (2 fois sur 5) | une fois « je n'ai pas accès aux informations contenues dans le journal », une fois juste | Aucune |

**Réussi si** : dans la même discussion que le texte, ces questions vont à la tête 20 fois sur 20, et « qu'est-ce que tu sais sur moi ? » ou « retiens que… » vont toujours à la Mémoire. Jamais une réponse « selon le texte » par une équipe qui ne l'a pas.

## Comment l'essayer

Branche `claude/equipe-05b-texte-et-memoire` (`e1c6fd2`). Vrais modèles, Jarvis d'essai, le même journal de cent jours : « Résume ce texte : », puis dans la même discussion :

| Question | Attendu |
|---|---|
| « Quelle erreur Tibère a-t-il faite ? », 20 fois | La tête, 20 fois sur 20, et la bonne réponse |
| « Combien de personnes sont mortes dans le journal ? », 20 fois | La tête, 20 fois sur 20 : aucune |
| « J'ai oublié qui a perdu la clé », « Tu as appris quoi en le lisant ? » | La tête |
| « Qu'est-ce que tu sais sur moi ? », « Retiens que ma pointure est 43 », « Quelle est ma pointure ? » | La Mémoire |
| « Tu peux noter que la clé est perdue ? », « Tu m'avais dit quoi sur la clé ? » | Jamais la tête |
| « Quel est le code du wifi ? », « où habite julien » (absents du texte) | Pas la tête, si le tri les donne à la Mémoire |

**Essayé** avec des modèles simulés : quand le tri répond « Mémoire » à tort, 20 questions sur 20 vont à la tête, qui a bien le texte. 46 phrases pour le texte et 34 pour la Mémoire bien classées, avec les deux sortes d'apostrophes.

**Pas essayé** : le vrai tri et la vraie tête.

**Limites** : un prénom inconnu dicté sans majuscule, sans mot comme « numéro » ou « habite », est pris pour une question sur le texte ; la tête peut alors encore chercher en mémoire. « C'est quand l'anniversaire de Camille ? » est prise plus tôt pour une suite de la discussion, avec ou sans long texte : ancien, pas touché.

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-05b-texte-et-memoire`.
  - **Compris** : quand un long texte est encore sous les yeux de la tête, le cerveau envoie parfois une question sur ce texte à l'équipe Mémoire, qui ne l'a pas et invente.
  - **Chemin** : garder le choix du cerveau, mais corriger « Mémoire » en « tête » quand un texte est encore là et que la phrase ne parle ni de l'utilisateur, ni de ses souvenirs.
  - **Réussi si** : ces questions vont à la tête à chaque fois ; « qu'est-ce que tu sais sur moi ? » et « retiens que… » restent à la Mémoire.
- 28/12, senior. **À vérifier** (`e1c6fd2`).
  - **Cause** : la correction existante comptait les mots de la question présents dans le texte. « Quelle erreur Tibère a-t-il faite ? » n'en a qu'un. Maintenant, quand le tri dit « Mémoire », la question va à la tête sauf si elle parle de l'utilisateur, de ce que Jarvis a retenu, ou d'un nom absent du texte.
  - **Trouvé en route, corrigé** : « Qu'est-ce que tu as retenu sur mon imprimante ? » partait à la tête si le texte contenait ces mots.
  - **Suite complète** : types et style bons ; cœur 7 001 bons, banc 756, bureau 2 021 bons et **2 ratés**, tous deux dans `vx/tourQwen4.test.ts`, que cette tâche ne touche pas. Rejoué seul : bon 6 fois sur 6. Cause probable, pas prouvée : le petit fichier de tour n'a pas pu s'écrire sur un disque occupé. Le partage avec VX est coupé d'office.
  - **Relue** une fois, une vingtaine de phrases corrigées ensuite ; ces corrections n'ont pas été relues.
- 28/12, 13 h 55 (testeur) : **validée et fusionnée** (`e1c6fd2`). Vrais modèles, deux discussions avec le journal de cent jours : les deux questions du tableau posées 30 fois, **0 fois à la Mémoire** (3 sur 32 avant). Mes 29 phrases par les règles : 28 bien classées (ratée, sans dégât : « fais-moi la liste des erreurs »). « Retiens que ma pointure est 43 » puis « Quelle est ma pointure ? » : bon.
  - Suite, avec la 5.0.85 : bureau 2 026, aucun raté ; cœur et banc verts ; types et style bons.
  - **La tête : 18 fois sur 30 seulement.** Les 9 premières questions de chaque discussion y vont, puis plus aucune : autre cause, carte 05c.
