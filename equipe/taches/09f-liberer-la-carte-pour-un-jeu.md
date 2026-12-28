---
statut: validee
pour: senior
depend-de: 09c
---

# 09f — Libérer la carte graphique quand un jeu démarre

Validé par Dylan le 28 décembre. Aujourd'hui, Jarvis ne libère ses modèles qu'après dix minutes sans usage.

- Repère un jeu lancé avec un contrôle très léger (Dylan ne veut pas d'un programme qui mange des performances : mesure le coût et écris-le). Pas de surveillance permanente si un signal de Windows suffit.
- Libère alors les modèles de Jarvis, et ne les recharge pas tout seul pendant le jeu. Une demande faite pendant la partie reçoit une réponse avec ce qui ne gêne pas, ou Jarvis dit pourquoi il attend.
- VX, l'atelier et les essais de l'équipe suivent la même règle : **le jeu passe avant tout**. Ne touche jamais au jeu ni aux programmes des autres.
- À la fin du jeu, tout revient à la normale.

## Comment l'essayer

Branche `claude/equipe-09f-jeu` (`c1e6bea`), 5.0.85 comprise. Il faut les vrais modèles et un vrai jeu. Sans jeu sous la main : copier un petit programme à fenêtre dans un dossier `…\steamapps\common\Essai\` suffit. **Ne jamais noter le nom d'un jeu de Dylan.**

| À faire | Attendu |
|---|---|
| Poser une question à Qwen 4, attendre la réponse, ouvrir le jeu | En quelques secondes, les adresses `/api/ps` des serveurs de Jarvis ne montrent plus Qwen 4 |
| « Quelle heure est-il ? », « Combien font 12 fois 8 ? », « Mets du jazz », « Pause » pendant la partie | Réponse normale, aucun modèle chargé sur la grande carte |
| Une question longue, « Dessine un chat », un lien YouTube | Jarvis dit qu'un jeu tourne ; rien ne se charge |
| « Réponds quand même » | Il reprend la dernière demande et y répond |
| Une mission lancée, puis le jeu ouvert dix minutes, puis fermé | « Pause : un jeu tourne », puis elle repart et finit, sans « délai dépassé » |
| Fermer le jeu | Tout revient à la normale en une vingtaine de secondes |
| Réglages, « Quand tu joues », décoché | Comme avant : libéré après dix minutes sans usage |

**Essayé** : l'écoute avec le vrai Windows (programme fermé vu en 0,2 s, programme protégé jamais pris pour fermé, écoute fermée avec Jarvis). Le reste avec de faux modèles.

**Pas essayé** : un vrai jeu, le vrai déchargement, un jeu protégé contre la triche, la fenêtre des réglages.

**Limites** : une réponse ou une image en cours se termine d'abord. Un jeu que Windows ne connaît pas encore, laissé derrière plus de 30 minutes, compte comme fini. La mémoire cherche par mots pendant la partie. La transcription de la voix dans la fenêtre n'est pas touchée : elle peut utiliser un peu la grande carte.

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-09f-jeu`.
  - **Compris** : un jeu s'ouvre, Jarvis rend tout de suite la carte graphique et ne recharge rien dessus avant la fin. Il répond avec ce qui ne gêne pas, sinon il dit pourquoi.
  - **Comment** : Windows prévient quand une autre fenêtre passe devant, et tient lui-même une liste des jeux qu'il reconnaît. Pas de surveillance en boucle.
  - **Coût mesuré** : aucun travail du processeur en une minute, 66 Mo de mémoire.
  - **Pendant la partie** : l'heure, les calculs, les listes, la musique et les ordres directs marchent. Le petit modèle répond s'il est seul sur la petite carte. Qwen 4, les images et les missions attendent. « Réponds quand même » passe outre.
  - **Découpée** : ici Jarvis. VX et les essais de l'équipe lisent ensuite le même signal, sur une branche à part.
  - **Réussi si** : modèles libérés dans les secondes qui suivent l'ouverture, rien rechargé sur la grande carte pendant la partie, retour à la normale après.
- 28/12, senior. **À vérifier** (`c1e6bea`).
  - **Suite complète** : types et style sans erreur ; cœur 7 009 bons, banc 756 bons, bureau 2 041 bons et **1 raté** : `recettes/book.test.ts`, « plein », délai de 5 s dépassé. Cette tâche n'y touche pas. Il écrit chaque recette sur le disque et prenait déjà 3 s dans une suite d'avant ; rejoué seul, bon 5 fois sur 5 (0,3 s).
  - **Relue deux fois**, neuf défauts corrigés. Les plus sérieux : une mission en pause échouait après une longue partie ; un jeu protégé passait pour fermé ; l'entraînement et YouTube prenaient la carte quand même. Les quatre dernières corrections n'ont pas été relues.
  - **Banc** : un raté répété de `memoire.test.mjs` venait d'une lecture ajoutée par cette tâche et d'un ménage bloquant dans le banc. Les deux sont corrigés, 6 passages bons sur 6.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
  - La suite pour VX et les essais de l'équipe est la carte 09h.
- 28/12, 14 h 20 (testeur) : **validée et fusionnée** (`c1e6bea`). Vrais modèles, faux jeu : une petite fenêtre à moi rangée dans un dossier `steamapps\common`.
  - **Jeu ouvert au repos** : Qwen 4 parti en moins de 2 s, grande carte de 9 038 à 605 Mo. Rien n'y est revenu pendant la partie.
  - **Jeu ouvert en pleine réponse** : la réponse se termine (1 min 49 après l'ouverture), puis la carte est rendue aussitôt.
  - **Pendant la partie** : heure, calcul et liste répondent sans modèle. Petit modèle seul sur la petite carte : il répond. Question longue, « Dessine un chat », lien YouTube : « Un jeu tourne… » en moins de 0,3 s, rien chargé. « Réponds quand même » reprend bien la demande, 2 fois sur 2.
  - **Jeu fermé** : tout revient, 2 fois sur 2. 25 chemins et phrases pièges sur 25.
  - **Suite** : cœur 7 010, bureau 2 044, banc 756, aucun raté ; types et style bons.
  - **Pas essayé** : un vrai jeu, un jeu protégé contre la triche, **une mission mise en pause puis reprise**, la musique, la case des réglages à l'écran, le déchargement avec une carte par modèle (le réglage de Dylan ; essayé avec un seul serveur). Le réglage coupé a été essayé seulement dans l'essai qui ne décharge jamais : il ne prouve rien.
  - **Pour les prochains essais** : `essai.mjs` se sert des serveurs de la Live (11435 et 11436) quand elle est ouverte, et n'y décharge rien. Un modèle chargé là pendant un essai vient donc de l'essai.
