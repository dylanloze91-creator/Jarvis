"""Contrôle que les appels d'outils 3D du recueil « style Dylan » sont acceptés par le vrai moteur
(noms des pièces, des éléments et des dimensions).

    "<python de FreeCAD>" cao/outils/verifier_recueil.py
"""
import glob
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(ICI, "..")))

from jarvis_cao.elements import ELEMENTS  # noqa: E402
from jarvis_cao.modele import normaliser  # noqa: E402
from jarvis_cao.parametres import ErreurPiece, lire_valeurs  # noqa: E402
from jarvis_cao.pieces import GABARITS  # noqa: E402

TOUTES_DIMENSIONS = {p.nom for g in GABARITS.values() for p in g.params} | {p.nom for e in ELEMENTS.values() for p in e.params}


def main() -> int:
    fautes, vus = [], 0
    for f in sorted(glob.glob(os.path.join(ICI, "..", "..", "data", "style-dylan", "*.jsonl"))):
        for ligne in open(f, encoding="utf-8"):
            if not ligne.strip():
                continue
            j = json.loads(ligne)
            for appel in j.get("etapes") or [j]:
                p = appel["parametres"]
                try:
                    if appel["outil"] == "cao_creer_piece":
                        vus += 1
                        normaliser(p, borner=True)
                    elif appel["outil"] == "cao_ajouter_element":
                        vus += 1
                        lire_valeurs(ELEMENTS[p["type"]].params, p.get("parametres"), p["type"], borner=True)
                    elif appel["outil"] == "cao_changer_dimension":
                        vus += 1
                        if p["nom"].split(".")[-1] not in TOUTES_DIMENSIONS:
                            raise ErreurPiece(f"dimension inconnue « {p['nom']} »")
                    elif appel["outil"] == "cao_regler_element":
                        vus += 1
                        inconnues = [k for k in p["parametres"] if k not in TOUTES_DIMENSIONS]
                        if inconnues:
                            raise ErreurPiece(f"dimension inconnue « {inconnues[0]} »")
                except (ErreurPiece, KeyError, ValueError) as e:
                    fautes.append(f"{j['id']} {appel['outil']} : {e}")
    for x in fautes:
        print("ERREUR", x)
    print(f"{vus} appels 3D contrôlés, {len(fautes)} refusé(s) par le moteur")
    return 0 if not fautes else 1


if __name__ == "__main__":
    sys.exit(main())
