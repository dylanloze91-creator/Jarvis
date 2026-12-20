"""Une dimension réglable : un nom clair, une valeur, un minimum et un maximum autorisés."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Param:
    nom: str
    defaut: float
    mini: float
    maxi: float
    libelle: str
    unite: str = "mm"
    entier: bool = False

    def borner(self, valeur: float) -> float:
        v = min(self.maxi, max(self.mini, float(valeur)))
        return float(round(v)) if self.entier else round(v, 3)

    def fiche(self, valeur: float) -> dict:
        return {"nom": self.nom, "valeur": valeur, "min": self.mini, "max": self.maxi, "unite": self.unite, "libelle": self.libelle}


class ErreurPiece(ValueError):
    """Une demande qu'on ne peut pas dessiner, dite en français simple."""


def lire_valeurs(params: list[Param], donnees: dict | None, quoi: str, borner: bool = False) -> tuple[dict, list[str]]:
    """Valeurs complètes à partir de ce qui est donné. Rend (valeurs, remarques).

    Une valeur hors limites est refusée (ou ramenée à la limite si `borner`)."""
    donnees = dict(donnees or {})
    donnees.pop("jeu", None)
    donnees.pop("jeu_par_face", None)
    connus = {p.nom: p for p in params}
    inconnus = [k for k in donnees if k not in connus]
    if inconnus:
        raise ErreurPiece(f"{quoi} : dimension inconnue « {inconnus[0]} ». Dimensions possibles : {', '.join(connus)}.")
    valeurs, remarques = {}, []
    for p in params:
        brut = donnees.get(p.nom, p.defaut)
        try:
            x = float(brut)
        except (TypeError, ValueError):
            raise ErreurPiece(f"{quoi} : « {p.nom} » doit être un nombre (reçu : {brut!r}).")
        if x != x or x in (float("inf"), float("-inf")):
            raise ErreurPiece(f"{quoi} : « {p.nom} » n'est pas un nombre valable.")
        b = p.borner(x)
        if abs(b - x) > 1e-9 and not (p.entier and abs(b - round(x)) < 1e-9):
            if not borner:
                raise ErreurPiece(f"{quoi} : {p.libelle} = {x:g} {p.unite} est hors limites ({p.mini:g} à {p.maxi:g} {p.unite}).")
            remarques.append(f"{p.libelle} ramené à {b:g} {p.unite} (limites {p.mini:g} à {p.maxi:g}).")
        valeurs[p.nom] = b
    return valeurs, remarques
