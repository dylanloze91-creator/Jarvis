---
statut: en-cours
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

(rempli par celui qui construit)

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-09f-jeu`.
  - **Compris** : un jeu s'ouvre, Jarvis rend tout de suite la carte graphique et ne recharge rien dessus avant la fin. Il répond avec ce qui ne gêne pas, sinon il dit pourquoi.
  - **Comment** : Windows prévient quand une autre fenêtre passe devant, et tient lui-même une liste des jeux qu'il reconnaît. Pas de surveillance en boucle.
  - **Coût mesuré** : aucun travail du processeur en une minute, 66 Mo de mémoire.
  - **Pendant la partie** : l'heure, les calculs, les listes, la musique et les ordres directs marchent. Le petit modèle répond s'il est seul sur la petite carte. Qwen 4, les images et les missions attendent. « Réponds quand même » passe outre.
  - **Découpée** : ici Jarvis. VX et les essais de l'équipe lisent ensuite le même signal, sur une branche à part.
  - **Réussi si** : modèles libérés dans les secondes qui suivent l'ouverture, rien rechargé sur la grande carte pendant la partie, retour à la normale après.
