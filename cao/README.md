# Moteur de pièces 3D (`cao/`)

Dessine des pièces imprimables à partir d'une description, sans fenêtre et sans carte graphique : FreeCAD piloté en Python, puis OrcaSlicer en ligne de commande pour le tranchage.

## Ce qu'il faut sur le PC

- FreeCAD 1.1 (trouvé tout seul dans `%LOCALAPPDATA%\Programs\FreeCAD_*` ; sinon variable `JARVIS_FREECAD`).
- OrcaSlicer (`C:\Program Files\OrcaSlicer`) avec les profils de l'Ender 3 S1 Plus. Les profils ne sont jamais modifiés : le moteur en fait une copie.

## Les dossiers

| Dossier | Rôle |
| --- | --- |
| `jarvis_cao/interface.py` | **La porte d'entrée unique** (`Session.appeler`) : créer, lire et changer les dimensions, poser des éléments, annuler, aperçu rapide, valider. |
| `jarvis_cao/pieces.py` | Les pièces de base réglables : boîte à couvercle emboîté, support, entretoise, équerre, attache mâle / femelle, plaque, bloc, cylindre. |
| `jarvis_cao/elements.py` | La boîte à outils : patte de fixation, équerre, bloc, cylindre, trou simple / fraisé / pour insert, rainure, nervure, attache mâle / femelle, clip. |
| `jarvis_cao/tolerances.py` | Lit `config/tolerances.json` : les jeux d'emboîtement des bacs du rover V3.7, par matière. |
| `jarvis_cao/verification.py` | Plateau, épaisseurs, pièce fermée, emboîtements conformes, surplombs. |
| `jarvis_cao/tranchage.py`, `boucle.py` | OrcaSlicer, lecture du résultat, corrections automatiques (3 essais au plus). |
| `jarvis_cao/export.py` | STEP, STL, aperçu rapide `.glb`, image PNG. |
| `jarvis_cao/serveur.py` | Le service : une commande JSON par ligne. |
| `outils/` | Les dix demandes d'essai, les vignettes, la mesure des éprouvettes, le contrôle du recueil de phrases. |
| `catalogue/` | Les images de la boîte à outils. |

## Essayer

Avec le Python livré dans FreeCAD (`…\FreeCAD_1.1.4-Windows-x86_64-py311\bin\python.exe`, noté `PY`), depuis `cao/` :

```
PY -m unittest discover -s tests -t .      les 28 essais du moteur
PY outils/banc_demandes.py <dossier>       les dix demandes, avec tranchage réel
PY outils/mesurer_eprouvettes.py           mesure le jeu dans les éprouvettes du rover V3.7
PY outils/verifier_recueil.py              contrôle les appels 3D du recueil de phrases
PY -m jarvis_cao.serveur                   le service
```

Les pièces sont rangées dans `C:\dev\jarvis-data\cao` (ou le dossier donné par `JARVIS_CAO_DOSSIER`), hors du dépôt.

Voir aussi `INTERFACE-HOLODESK.md` et `RAPPORT-OUTILS.md` à la racine.
