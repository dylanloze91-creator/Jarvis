---
statut: en-cours
pour: bureau
depend-de: 17
---

# 18 — La Nuée dans Jarvis : les fenêtres du PC

Dylan a choisi l'aspect le 31 décembre à 11 h 38 (carte 17) et demande la suite. Modèle à suivre : `docs/specs/interface/furtif-suite/nuee-bleue/` et `nuee.jpg`. Il pourra encore changer des détails : couleurs, tailles et densité des points à un seul endroit.

**C'est une carte normale de la version d'après** : ni `quand:`, ni `code: pret`. Branche `claude/equipe-18-nuee`, partie de `claude/equipe`. Finie : `a-verifier`.

## À faire

1. **La discussion est la pièce principale**, partout : plus de la moitié du grand écran et toute la hauteur. Les outils se rangent en bas, s'ouvrent à côté sans la rapetisser, et Échap les referme.
2. **La petite fenêtre** (720 × 520) a « Agrandir », la grande a « Réduire ».
3. *(passé dans la **18c**, ne le fais pas ici)* **Jarvis Développeur** : la mission et ses questions sont dans la discussion, en grand ; le code qui change se replie.
4. **La sphère de points bleus**, au repos et au travail. L'appel en plein écran et le téléphone sont dans la 18b.
5. **Un réglage « Aspect : Nuée / Comme avant »**, absent par défaut : sans lui, Jarvis est exactement celui d'aujourd'hui. Dylan l'allume, s'en sert, et décide plus tard si la Nuée devient l'aspect normal.

## À ne pas perdre

- **Fais d'abord la liste de tout ce que les fenêtres d'aujourd'hui permettent**, écran par écran, et coche-la à la fin : aucune fonction ne disparaît. Une fonction sans place dans le dessin est rangée dans un menu, et c'est dit sur la carte.
- C'est un changement d'habillage : mêmes canaux, même preload, mêmes sessions, aucune règle de Jarvis qui bouge. Un seul code pour envoyer un message, petite et grande fenêtre (la photo perdue de la 15f venait de deux chemins).
- Les cartes de confirmation restent entières et la chose la plus visible ; la commande exacte s'affiche toujours. L'état du micro et ce que Jarvis fait se voient toujours.
- « Envoyer » et le champ restent visibles à 720 × 520, et avec Windows réglé à 125 et 150 %. Texte lisible, clavier utilisable partout.
- **La carte graphique sert aux modèles et aux jeux** : trente images par seconde au plus, rien fenêtre cachée ou pendant un jeu, sphère figée si Windows demande moins d'animations. Un moyen simple de mesurer ce qu'elle coûte, pour le testeur.
- N'affiche pas les objets projetés dans la sphère s'il faut les inventer : seulement ce que Jarvis a vraiment (la pièce de l'atelier, par exemple).

## Rendre petit à petit

La petite fenêtre d'abord, puis la grande, puis le Développeur. Une image avant et après à chaque morceau, dans `docs/specs/interface/construit/`.

**Testeur Windows** : la liste des fonctions, une par une, dans les deux aspects. **Testeur** : la place prise sur la carte graphique, avec Qwen 4 chargé.

**Réussi si** Dylan peut passer une journée avec la Nuée sans revenir à l'ancien aspect, et si l'ancien n'a pas changé d'un point.

## Journal
- 31/12, 11 h 42 (responsable) : écrite. Ta 15b (correction à la voix) passe d'abord, elle est revenue ce matin.
- 31/12, 12 h 19 (bureau) : prise, sur `claude/equipe-18-nuee`. Compris ainsi : Dylan allume la Nuée, et dans la petite comme dans la grande fenêtre il parle à Jarvis en grand, sans rien perdre de ce qu'il fait aujourd'hui ; éteinte, rien n'a bougé d'un point. Je commence par la liste de ce que les fenêtres permettent.
- 31/12, 12 h 30 (responsable) : Dylan veut un côté développement plus simple. Proposition dans `docs/specs/interface/developpement/`, **son avis est attendu**. Commence par la petite et la grande fenêtre ; le Développeur (point 3) attend son oui.
- 31/12, 12 h 52 (responsable) : Dylan a validé le côté développement. Il a sa carte à lui, la **18c**, après celle-ci.
