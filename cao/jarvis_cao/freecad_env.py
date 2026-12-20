"""Trouver FreeCAD et le rendre importable, sans ouvrir sa fenêtre.

FreeCAD est livré avec son propre Python (`bin/python.exe`). Deux façons de lancer ce paquet :
- avec ce Python-là (le plus simple : `import FreeCAD` marche tout de suite) ;
- avec `freecadcmd.exe script.py`.
Ce module ajoute `bin/` et `lib/` au chemin si besoin. Aucune carte graphique n'est utilisée.
"""
from __future__ import annotations

import glob
import os
import sys

_CANDIDATS = [
    os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "FreeCAD*"),
    os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "FreeCAD*"),
    "/usr/lib/freecad", "/usr/lib/freecad-python3", "/Applications/FreeCAD.app/Contents/Resources",
]


def trouver_freecad() -> str | None:
    """Dossier d'installation de FreeCAD (celui qui contient `bin/`), ou None."""
    donne = os.environ.get("JARVIS_FREECAD")
    if donne and os.path.isdir(donne):
        return donne
    for motif in _CANDIDATS:
        for dossier in sorted(glob.glob(motif), reverse=True):
            if os.path.isdir(os.path.join(dossier, "bin")) or os.path.isdir(os.path.join(dossier, "lib")):
                return dossier
    return None


def python_freecad() -> str | None:
    """Le Python livré avec FreeCAD (celui qui sait faire `import FreeCAD`)."""
    racine = trouver_freecad()
    if not racine:
        return None
    for nom in ("python.exe", "python", "python3"):
        p = os.path.join(racine, "bin", nom)
        if os.path.isfile(p):
            return p
    return None


def preparer() -> None:
    """Rend `import FreeCAD` possible dans le Python courant. Lève une erreur claire sinon."""
    try:
        import FreeCAD  # noqa: F401
        return
    except ImportError:
        pass
    racine = trouver_freecad()
    if not racine:
        raise RuntimeError("FreeCAD est introuvable sur ce PC. Installe-le (freecad.org) ou règle JARVIS_FREECAD.")
    for sous in ("bin", "lib"):
        p = os.path.join(racine, sous)
        if os.path.isdir(p) and p not in sys.path:
            sys.path.append(p)
    if hasattr(os, "add_dll_directory") and os.path.isdir(os.path.join(racine, "bin")):
        os.add_dll_directory(os.path.join(racine, "bin"))
    try:
        import FreeCAD  # noqa: F401
    except ImportError as e:  # mauvais Python (version différente de celle de FreeCAD)
        raise RuntimeError(
            f"FreeCAD est installé ({racine}) mais ne se charge pas dans ce Python. "
            f"Lance plutôt : \"{python_freecad()}\" -m jarvis_cao …"
        ) from e
