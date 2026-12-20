"""De la description structurée à la pièce : gabarit + dimensions + éléments posés sur ses faces."""
from __future__ import annotations

import copy
from dataclasses import dataclass, field

from . import formes as F
from .elements import ELEMENTS
from .parametres import ErreurPiece, lire_valeurs
from .pieces import GABARITS
from .tolerances import Tolerances

V = F.V
import FreeCAD  # noqa: E402
import Part  # noqa: E402

# Repère de chaque face de la pièce : (normale, u, v). u × v = normale.
FACES = {
    "dessus": ((0, 0, 1), (1, 0, 0), (0, 1, 0)),
    "dessous": ((0, 0, -1), (1, 0, 0), (0, -1, 0)),
    "avant": ((0, -1, 0), (1, 0, 0), (0, 0, 1)),
    "arriere": ((0, 1, 0), (-1, 0, 0), (0, 0, 1)),
    "droite": ((1, 0, 0), (0, 1, 0), (0, 0, 1)),
    "gauche": ((-1, 0, 0), (0, -1, 0), (0, 0, 1)),
}
ALIAS_FACES = {"haut": "dessus", "bas": "dessous", "devant": "avant", "face": "avant", "derriere": "arriere", "derrière": "arriere",
               "arrière": "arriere", "cote": "droite", "côté": "droite", "cote_droit": "droite", "cote_gauche": "gauche", "fond": "dessous"}
MOTS_POSITION = {"centre": 0.0, "milieu": 0.0}


@dataclass
class Construction:
    description: dict
    corps: dict
    principal: str
    emboitements: list
    assemblages: list
    remarques: list
    jeux_demandes: list = field(default_factory=list)
    poses: dict = field(default_factory=dict)   # id d'élément -> {"origine": (x, y, z), "accroches": {...}}

    def assemblee(self):
        """Tous les corps, comme ils seront sur le plateau."""
        return Part.makeCompound(list(self.corps.values()))

    def taille(self):
        b = self.assemblee().BoundBox
        return [round(b.XLength, 3), round(b.YLength, 3), round(b.ZLength, 3)]


def normaliser(description: dict, borner: bool = False) -> tuple[dict, list[str]]:
    """Description complète et propre (toutes les dimensions présentes, faces en clair). Rend (description, remarques)."""
    if not isinstance(description, dict):
        raise ErreurPiece("La description de la pièce doit être un objet JSON.")
    nom_gabarit = str(description.get("gabarit", "")).strip().lower()
    if nom_gabarit not in GABARITS:
        raise ErreurPiece(f"Pièce de base inconnue : « {nom_gabarit} ». Pièces possibles : {', '.join(GABARITS)}.")
    g = GABARITS[nom_gabarit]
    remarques: list[str] = []
    valeurs, r = lire_valeurs(g.params, description.get("parametres"), g.libelle, borner)
    remarques += r
    elements = []
    vus = set()
    for i, e in enumerate(description.get("elements") or []):
        if not isinstance(e, dict):
            raise ErreurPiece("Chaque élément doit être un objet JSON.")
        t = str(e.get("type", "")).strip().lower()
        if t not in ELEMENTS:
            raise ErreurPiece(f"Élément inconnu : « {t} ». Éléments possibles : {', '.join(ELEMENTS)}.")
        el = ELEMENTS[t]
        face = str(e.get("face") or el.face_conseillee).strip().lower()
        face = ALIAS_FACES.get(face, face)
        if face not in FACES:
            raise ErreurPiece(f"Face inconnue : « {face} ». Faces possibles : {', '.join(FACES)}.")
        pos = e.get("position", list(el.position_conseillee))
        if not isinstance(pos, (list, tuple)) or len(pos) != 2:
            raise ErreurPiece(f"{el.libelle} : la position doit être [u, v] en mm depuis le centre de la face (ou « bas », « haut », « gauche », « droite », « centre »).")
        pos2 = []
        for p in pos:
            if isinstance(p, str):
                p = p.strip().lower()
                if p not in ("bas", "haut", "gauche", "droite", "centre", "milieu"):
                    raise ErreurPiece(f"{el.libelle} : position « {p} » inconnue.")
                pos2.append(p)
            else:
                pos2.append(round(float(p), 3))
        ev, r = lire_valeurs(el.params, e.get("parametres"), el.libelle, borner)
        remarques += r
        ident = str(e.get("id") or "")
        if not ident or ident in vus:
            n = 1
            while f"{t}_{n}" in vus or any(str(x.get('id')) == f"{t}_{n}" for x in description.get("elements") or []):
                n += 1
            ident = f"{t}_{n}"
        vus.add(ident)
        propre = {"id": ident, "type": t, "face": face, "position": pos2, "orientation": round(float(e.get("orientation", 0.0)) % 360.0, 3), "parametres": ev}
        jeu = (e.get("parametres") or {}).get("jeu", (e.get("parametres") or {}).get("jeu_par_face", e.get("jeu", e.get("jeu_demande"))))
        if jeu is not None:
            propre["jeu_demande"] = float(jeu)
        elements.append(propre)
    propre = {"nom": str(description.get("nom") or g.libelle)[:80], "gabarit": nom_gabarit,
              "matiere": Tolerances.matiere(Tolerances({}), description.get("matiere") or "PETG"),
              "parametres": valeurs, "elements": elements}
    jeu = (description.get("parametres") or {}).get("jeu", (description.get("parametres") or {}).get("jeu_par_face", description.get("jeu", description.get("jeu_demande"))))
    if jeu is not None:
        propre["jeu_demande"] = float(jeu)
    return propre, remarques


def _repere(face: str, boite):
    n, u, v = (V(*a) for a in FACES[face])
    c = boite.Center
    demi = {"x": boite.XLength / 2, "y": boite.YLength / 2, "z": boite.ZLength / 2}

    def etendue(axe):
        return abs(axe.x) * demi["x"] + abs(axe.y) * demi["y"] + abs(axe.z) * demi["z"]
    origine = c + n * etendue(n)
    return n, u, v, origine, etendue(u), etendue(v)


def _surface(forme, point, n, longueur):
    """Recule depuis la boîte englobante jusqu'à la vraie matière, le long de la normale."""
    try:
        ligne = Part.makeLine(point + n * 0.01, point - n * (longueur + 0.02))
        commun = forme.common(ligne)
        ds = [(p.Point - point).dot(n) for p in commun.Vertexes]
        return point + n * max(ds) if ds else None
    except Exception:
        return None


def construire(description: dict, tol: Tolerances | None = None, borner: bool = False) -> Construction:
    """Dessine la pièce décrite. Lève `ErreurPiece` (en français simple) si ce n'est pas possible."""
    tol = tol or Tolerances.charger()
    d, remarques = normaliser(description, borner)
    m = tol.matiere(d["matiere"])
    g = GABARITS[d["gabarit"]]
    fab = g.fabriquer(d["parametres"], tol, m)
    corps = dict(fab.corps)
    forme = corps[fab.principal]
    boite = forme.BoundBox
    emboitements = [dict(e, ou=g.libelle) for e in fab.emboitements]
    jeux = [{"ou": g.libelle, "valeur": d["jeu_demande"]}] if "jeu_demande" in d else []
    poses = {}
    for e in d["elements"]:
        el = ELEMENTS[e["type"]]
        n, u, v, origine, demi_u, demi_v = _repere(e["face"], boite)
        lu, lv = el.emprise(e["parametres"], tol, m)
        a = FreeCAD.Rotation(V(0, 0, 1), e["orientation"])
        coin = a.multVec(V(lu / 2, lv / 2, 0))
        coin2 = a.multVec(V(lu / 2, -lv / 2, 0))
        eu, ev = max(abs(coin.x), abs(coin2.x)), max(abs(coin.y), abs(coin2.y))
        pos = []
        for p, demi, emp, moins in ((e["position"][0], demi_u, eu, "gauche"), (e["position"][1], demi_v, ev, "bas")):
            if isinstance(p, str):
                p = 0.0 if p in MOTS_POSITION else (-(demi - emp) if p == moins else (demi - emp) if p in ("droite", "haut") else 0.0)
            if abs(p) > demi + 1e-6:
                raise ErreurPiece(f"{el.libelle} : la position {p:g} mm sort de la face « {e['face']} » (au plus ± {demi:g} mm).")
            pos.append(p)
        point = origine + u * pos[0] + v * pos[1]
        vrai = _surface(forme, point, n, 2 * max(boite.XLength, boite.YLength, boite.ZLength))
        if vrai is None:
            raise ErreurPiece(f"{el.libelle} : il n'y a pas de matière à cet endroit de la face « {e['face']} ». Déplace-le.")
        ajout, retrait, emb = el.dessiner(e["parametres"], tol, m)
        mat = FreeCAD.Matrix(u.x, v.x, n.x, vrai.x, u.y, v.y, n.y, vrai.y, u.z, v.z, n.z, vrai.z, 0, 0, 0, 1)
        pl = FreeCAD.Placement(mat).multiply(FreeCAD.Placement(V(0, 0, 0), a))
        avant = len(forme.Solids)
        if ajout is not None:
            ajout.Placement = pl
            forme = forme.fuse(ajout)
        if retrait is not None:
            retrait.Placement = pl
            forme = forme.cut(retrait)
        if not forme.Solids or len(forme.Solids) != avant:
            raise ErreurPiece(f"{el.libelle} : posé là, il ne tient pas à la pièce (ou il la coupe en deux). Déplace-le ou change sa taille.")
        emboitements += [dict(x, ou=f"{el.libelle} ({e['id']})") for x in emb]
        if "jeu_demande" in e:
            jeux.append({"ou": f"{el.libelle} ({e['id']})", "valeur": e["jeu_demande"]})
        poses[e["id"]] = {"origine": [round(vrai.x, 3), round(vrai.y, 3), round(vrai.z, 3)],
                          "accroches": {k: [round(c, 3) for c in tuple(pl.multVec(V(*p)))] for k, p in el.accroches(e["parametres"]).items()}}
    if d["elements"]:
        try:
            forme = forme.removeSplitter()
        except Exception:
            pass
        # Un ajout peut dépasser sous la pièce : on la repose sur le plateau.
        bas = forme.BoundBox.ZMin
        if abs(bas) > 1e-6:
            for k in corps:
                if k != fab.principal:
                    corps[k] = corps[k].copy()
            forme.translate(V(0, 0, -bas))
            for p in poses.values():
                p["origine"][2] = round(p["origine"][2] - bas, 3)
                for c in p["accroches"].values():
                    c[2] = round(c[2] - bas, 3)
    corps[fab.principal] = forme
    corps = _ranger(corps, fab.principal, poses, tol.plateau)
    return Construction(d, corps, fab.principal, emboitements, fab.assemblages, remarques + fab.remarques, jeux, poses)


def _ranger(corps: dict, principal: str, poses: dict, plateau=(300.0, 300.0, 300.0)) -> dict:
    """Pose les corps côte à côte sur le plateau (10 mm d'écart), l'ensemble centré.

    En ligne si ça tient sur le plateau, sinon l'un derrière l'autre."""
    if len(corps) == 1:
        return corps
    en_ligne = sum(f.BoundBox.XLength for f in corps.values()) + 10.0 * (len(corps) - 1) <= plateau[0] + 1e-6
    x = 0.0
    ranges, decalages = {}, {}
    for nom, f in corps.items():
        b = f.BoundBox
        g = f.copy()
        dx, dy = (x - b.XMin, -b.Center.y) if en_ligne else (-b.Center.x, x - b.YMin)
        g.translate(V(dx, dy, 0))
        ranges[nom], decalages[nom] = g, (dx, dy)
        x += (b.XLength if en_ligne else b.YLength) + 10.0
    total = x - 10.0
    recentrage = (-total / 2, 0.0) if en_ligne else (0.0, -total / 2)
    for nom in ranges:
        ranges[nom].translate(V(recentrage[0], recentrage[1], 0))
    dx, dy = decalages[principal][0] + recentrage[0], decalages[principal][1] + recentrage[1]
    for p in poses.values():
        for c in [p["origine"], *p["accroches"].values()]:
            c[0], c[1] = round(c[0] + dx, 3), round(c[1] + dy, 3)
    return ranges


def copier(description: dict) -> dict:
    return copy.deepcopy(description)
