# Recueil « style Dylan »

560 phrases écrites comme Dylan parle à Jarvis, chacune reliée à ce qu'il veut dire : l'intention, l'outil à appeler et ses paramètres. Elles servent tout de suite d'exemples pour le cerveau (mode « exemples »), et pourront servir plus tard à l'entraîner.

## Les fichiers

Un fichier JSONL par thème, 70 phrases chacun :

| Fichier | Thème |
| --- | --- |
| `maison_musique.jsonl` | musique et maison : Spotify, les enceintes, la Devialet |
| `pc_fichiers.jsonl` | le PC et les fichiers |
| `developpement.jsonl` | faire développer (missions, versions, Claude Code, Cursor) |
| `modelisation_3d_impression.jsonl` | pièces 3D et imprimante |
| `drivers_ink.jsonl` | Driver's Ink |
| `rover.jsonl` | le Jarvis Rover |
| `questions_generales.jsonl` | questions de tous les jours, discussion |
| `plusieurs_etapes.jsonl` | demandes qui enchaînent 2 à 4 actions |

## Une ligne

```json
{"id":"rover-006","categorie":"rover","phrase":"…","mal_transcrite":"…","intention":"faire_avancer_rover","outil":"rover_move","parametres":{"distanceM":2,"speedMS":0.1},"source":"synthetique"}
```

- `phrase` : la phrase comme Dylan la dit.
- `mal_transcrite` : la même, comme la reconnaissance vocale peut la rendre (« Cloud Code », « Driver Inc », « queue d'Aaron », « Dévialé »…).
- `intention` : ce qu'il veut, en quelques mots.
- `outil` et `parametres` : l'outil à appeler. `aucun` = Jarvis répond en parlant ; avec l'intention `demander_precision`, il doit poser la question écrite dans `parametres.question`.
- `etapes` (thème `plusieurs_etapes`) : les appels dans l'ordre ; `outil` est alors le premier.
- `note` (rare) : une précision pour celui qui lit, par exemple « un appel par insert ».

## D'où viennent ces phrases

**Elles sont toutes inventées** (`"source": "synthetique"`), écrites par Claude dans la nuit du 20 au 21 décembre 2026. Aucune n'est une vraie phrase de Dylan.

Pour coller à son style, l'historique réel de Jarvis sur le PC a été lu (527 messages) : longueur des phrases, tics de langage, erreurs de transcription. **Cet historique est resté sur le PC** (`C:\dev\jarvis-data\style-dylan\source-locale.txt`, hors du dépôt) : rien n'en a été recopié ici, et il ne doit jamais être mis sur GitHub.

**Décision de Dylan (21 décembre 2026) : ce recueil peut servir à entraîner Qwen 4.** La règle du dépôt « aucun texte écrit par Claude ou Cursor n'entre dans les données d'entraînement » (`CLAUDE.md`) reste valable pour l'élève codeur et le trieur : ce recueil ne doit pas être mélangé à leurs jeux de données. Le champ `source` (`synthetique`) permet de le reconnaître.

## Les outils cités

- Les outils qui existent dans Jarvis (Spotify, fichiers, Google, rover, images, mémoire, recherche…).
- Les treize outils 3D `cao_*` de cette branche. Chaque appel du recueil est contrôlé contre leur vrai format (`packages/core/src/styleDylan/exemples.test.ts`) et contre le vrai moteur (`cao/outils/verifier_recueil.py`).
- Six outils **qui n'existent pas encore**, cités parce que Dylan en parlera : `imprimante_etat`, `imprimante_lancer`, `imprimante_pause`, `imprimante_annuler`, `imprimante_temperature`, `rappel_creer`. Aujourd'hui l'imprimante passe par l'atelier (règles, sans outil). À créer, ou à renommer dans le recueil, avant de s'en servir pour entraîner.
- Pour les outils qui existent hors 3D, les noms sont contrôlés, **pas le détail des paramètres**.

## Vérifier

```
python data/style-dylan/verifier.py
```

Contrôle le format, les noms d'outils, les doublons et le nombre (au moins 500).

## Le mode « exemples »

`packages/core/src/styleDylan/exemples.ts` : à chaque demande, `exemplesPourLeCerveau(index, demande)` retrouve les 5 phrases les plus proches et prépare le bloc de texte à ajouter aux consignes du cerveau. Sans modèle et sans carte graphique (comparaison sur les morceaux de mots, qui résiste aux mots mal transcrits).

Mesuré sur le recueil lui-même, en simulation : une phrase retrouvée à partir de sa version mal transcrite arrive en tête dans plus de 97 % des cas ; et quand on retire la phrase du recueil avant de la chercher, les cinq voisines contiennent le bon outil dans 72 % des cas (le bon thème dans 85 %).

**Pas encore branché dans le chat** : c'est une fonction prête, à appeler là où les consignes du cerveau sont assemblées.
