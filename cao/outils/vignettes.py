"""Dessine la petite image d'aperçu de chaque élément et de chaque pièce de base (la « boîte à outils » de Holodesk).

    "<python de FreeCAD>" cao/outils/vignettes.py

Écrit dans cao/catalogue/elements/ et cao/catalogue/pieces/. À relancer quand un élément change.
"""
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(ICI, "..")))

from jarvis_cao import export  # noqa: E402
from jarvis_cao.elements import ELEMENTS  # noqa: E402
from jarvis_cao.modele import construire  # noqa: E402
from jarvis_cao.pieces import GABARITS  # noqa: E402

CATALOGUE = os.path.normpath(os.path.join(ICI, "..", "catalogue"))
TAILLE = 256


def main() -> None:
    os.makedirs(os.path.join(CATALOGUE, "elements"), exist_ok=True)
    os.makedirs(os.path.join(CATALOGUE, "pieces"), exist_ok=True)
    socle = {"gabarit": "plaque", "parametres": {"longueur": 46, "largeur": 46, "epaisseur": 8}}
    for nom in ELEMENTS:
        c = construire(dict(socle, elements=[{"type": nom, "face": "dessus", "position": [0, 0]}]))
        export.ecrire_png(c.corps, os.path.join(CATALOGUE, "elements", nom + ".png"), taille_px=TAILLE, finesse=0.08)
        print("élément", nom)
    for nom in GABARITS:
        c = construire({"gabarit": nom})
        export.ecrire_png(c.corps, os.path.join(CATALOGUE, "pieces", nom + ".png"), taille_px=TAILLE, finesse=0.08)
        print("pièce", nom)


if __name__ == "__main__":
    main()
