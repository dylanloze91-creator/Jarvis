"""Les réglages d'emboîtement : un seul fichier (`config/tolerances.json`), lu par tout le monde."""
from __future__ import annotations

import json
import os

MATIERES = ("PETG", "ASA", "PA-CF")
_ICI = os.path.dirname(os.path.abspath(__file__))
FICHIER_PAR_DEFAUT = os.path.normpath(os.path.join(_ICI, "..", "..", "config", "tolerances.json"))


class Tolerances:
    def __init__(self, donnees: dict, chemin: str = ""):
        self.donnees = donnees
        self.chemin = chemin

    @classmethod
    def charger(cls, chemin: str | None = None) -> "Tolerances":
        chemin = chemin or os.environ.get("JARVIS_TOLERANCES") or FICHIER_PAR_DEFAUT
        with open(chemin, encoding="utf-8") as f:
            return cls(json.load(f), chemin)

    def matiere(self, matiere: str | None) -> str:
        m = (matiere or self.donnees.get("matiere_par_defaut") or "PETG").upper().replace("PACF", "PA-CF").replace("PA CF", "PA-CF")
        if m not in MATIERES:
            raise ValueError(f"Matière inconnue : « {matiere} ». Matières prévues : {', '.join(MATIERES)}.")
        return m

    def v(self, cle: str, matiere: str | None = None) -> float:
        """La valeur de référence d'un réglage pour une matière."""
        try:
            return float(self.donnees["valeurs"][cle][self.matiere(matiere)])
        except KeyError as e:
            raise KeyError(f"Réglage d'emboîtement absent de {self.chemin} : {cle}") from e

    def source(self, cle: str) -> str:
        return str(self.donnees["valeurs"][cle].get("source", ""))

    def provisoire(self, matiere: str | None = None) -> bool:
        """Vrai si les valeurs de cette matière ne viennent pas d'une mesure."""
        return self.donnees.get("matieres", {}).get(self.matiere(matiere), {}).get("statut") != "référence"

    def note_matiere(self, matiere: str | None = None) -> str:
        return str(self.donnees.get("matieres", {}).get(self.matiere(matiere), {}).get("note", ""))

    @property
    def plateau(self) -> tuple[float, float, float]:
        x, y, z = self.donnees["imprimante"]["plateau_mm"]
        return float(x), float(y), float(z)

    def regle(self, nom: str) -> float:
        return float(self.donnees["regles_impression"][nom]["valeur"])
