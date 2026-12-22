"""Bibliothèque d'éléments tout faits qu'on pose sur une pièce (la « boîte à outils » de Holodesk).

Chaque élément est dessiné dans son repère : x et y sur la face (u, v), z vers l'extérieur,
z = 0 sur la surface de la pièce. Il rend ce qu'il ajoute et ce qu'il creuse.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from . import formes as F
from .parametres import Param

R = F.RECOUVREMENT
LOIN = 400.0  # « traversant »


@dataclass(frozen=True)
class Element:
    nom: str
    libelle: str
    description: str
    params: list[Param]
    dessiner: Callable  # (v, tol, matiere) -> (ajout | None, retrait | None, emboitements)
    emprise: Callable   # (v, tol, matiere) -> (largeur_u, hauteur_v) occupée sur la face
    accroches: Callable = field(default=lambda v: {"base": (0.0, 0.0, 0.0)})
    face_conseillee: str = "dessus"
    position_conseillee: tuple = (0, 0)
    creuse: bool = False
    mots: tuple = ()


def _patte(v, tol, m):
    w, e, L, d = v["largeur"], v["epaisseur"], v["longueur"], v["diametre_trou"]
    zc = L - w / 2
    s = F.unir([F.boite(-w / 2, w / 2, -e / 2, e / 2, -R, zc), F.cylindre_axe(w / 2, (0, -e / 2, zc), (0, 1, 0), e)])
    trou = F.cylindre_axe(d / 2, (0, -e / 2 - 1, zc), (0, 1, 0), e + 2) if d > 0 else None
    return s, trou, []


def _equerre(v, tol, m):
    w, e, L = v["largeur"], v["epaisseur"], v["longueur"]
    plaque = F.boite(-w / 2, w / 2, -e / 2, e / 2, -R, L)
    gousset = F.prisme_plan([(-e / 2, -R), (-e / 2, L), (-e / 2 - L, -R)], "yz", -e / 2, e / 2)
    return F.unir([plaque, gousset]), None, []


def _bloc(v, tol, m):
    return F.boite(-v["longueur"] / 2, v["longueur"] / 2, -v["largeur"] / 2, v["largeur"] / 2, -R, v["hauteur"]), None, []


def _cylindre(v, tol, m):
    return F.cylindre(v["diametre"] / 2, -R, v["hauteur"]), None, []


def _prof(v):
    return LOIN if v["profondeur"] <= 0 else v["profondeur"]


def _trou(v, tol, m):
    return None, F.cylindre(v["diametre"] / 2, -_prof(v), 0.5), []


def _trou_fraise(v, tol, m):
    d, dt = v["diametre"], max(v["diametre_tete"], v["diametre"] + 0.2)
    h = (dt - d) / 2  # fraisure à 90°
    import Part
    cone = Part.makeCone(d / 2, dt / 2, h, F.V(0, 0, -h), F.V(0, 0, 1))
    return None, F.unir([F.cylindre(d / 2, -_prof(v), 0.0), cone, F.cylindre(dt / 2, 0.0, 0.5)]), []


def _insert(v, tol, m):
    f = "M4" if v["filetage"] >= 3.5 else "M3"
    d, p = tol.v(f"insert.{f}.diametre", m), tol.v(f"insert.{f}.profondeur", m)
    emb = [{"cle": f"insert.{f}.diametre", "valeur": d}, {"cle": f"insert.{f}.profondeur", "valeur": p}]
    return None, F.cylindre(d / 2, -p, 0.5), emb


def _rainure(v, tol, m):
    L, w, p = v["longueur"], v["largeur"], v["profondeur"]
    droit = max(0.0, L - w)
    s = F.unir([F.boite(-droit / 2, droit / 2, -w / 2, w / 2, -p, 0.5),
                F.cylindre(w / 2, -p, 0.5, -droit / 2), F.cylindre(w / 2, -p, 0.5, droit / 2)]) if droit > 0 else F.cylindre(w / 2, -p, 0.5)
    return None, s, []


def _nervure(v, tol, m):
    L, h, e = v["longueur"], v["hauteur"], v["epaisseur"]
    return F.prisme_plan([(-L / 2, -R), (L / 2, -R), (-L / 2, h)], "yz", -e / 2, e / 2), None, []


def _vers_face(forme):
    """Du repère « profil dans (x, y), glisse en z » au repère de l'élément : profil dans (x, z), glisse en y."""
    import FreeCAD
    f = forme.copy()
    f.rotate(F.V(0, 0, 0), F.V(1, 0, 0), 90)   # y -> z, z -> -y
    return f


def _attache_male(v, tol, m):
    h = v["hauteur"]
    t = _vers_face(F.tenon_queue(tol, m, -h / 2, h / 2, pied=R))
    return t, None, F.emboitement_queue(tol, m)


def _attache_femelle(v, tol, m):
    h = v["hauteur"]
    jeu, bloc = tol.v("queue_aronde.jeu_par_face", m), tol.v("queue_aronde.matiere_autour", m)
    demi = tol.v("queue_aronde.largeur_tete", m) / 2 + jeu + bloc
    haut = tol.v("queue_aronde.profondeur", m) + jeu + 1.2
    socle = F.boite(-demi, demi, -h / 2, h / 2, -R, haut)
    mort = _vers_face(F.mortaise_queue(tol, m, -h / 2, h / 2, pied=1.0))
    mort.rotate(F.V(0, 0, 0), F.V(0, 1, 0), 180)  # ouverture vers l'extérieur
    mort.translate(F.V(0, 0, haut))
    return socle, mort, F.emboitement_queue(tol, m)


def _clip(v, tol, m):
    w, e, L, k = v["largeur"], v["epaisseur"], v["longueur"], v["crochet"]
    lame = F.boite(-w / 2, w / 2, -e / 2, e / 2, -R, L)
    bec = F.prisme_plan([(e / 2 - 0.05, L - 2.5 * k), (e / 2 + k, L - 2.5 * k), (e / 2 - 0.05, L)], "yz", -w / 2, w / 2)
    jeu = tol.v("glissant.jeu_par_face", m)
    return F.unir([lame, bec]), None, [{"cle": "glissant.jeu_par_face", "valeur": jeu}]


def _P(nom, d, a, b, lib, **k):
    return Param(nom, d, a, b, lib, **k)


def _carre(cle):
    return lambda v, tol, m: (v[cle], v[cle])


ELEMENTS: dict[str, Element] = {e.nom: e for e in [
    Element("patte_fixation", "Patte de fixation", "Languette percée qui dépasse de la pièce, pour la fixer sur un support.",
            [_P("largeur", 16, 6, 80, "Largeur"), _P("longueur", 18, 6, 100, "Longueur (ce qui dépasse)"),
             _P("epaisseur", 3, 1.2, 12, "Épaisseur"), _P("diametre_trou", 4.3, 0, 12, "Diamètre du trou (0 = sans trou)")],
            _patte, lambda v, tol, m: (v["largeur"], v["epaisseur"]),
            accroches=lambda v: {"base": (0, 0, 0), "trou": (0, 0, v["longueur"] - v["largeur"] / 2), "bout": (0, 0, v["longueur"])},
            face_conseillee="droite", position_conseillee=(0, "bas"), mots=("patte", "oreille", "languette")),
    Element("equerre", "Équerre", "Tablette soutenue par un gousset, pour poser ou visser quelque chose.",
            [_P("largeur", 20, 6, 120, "Largeur"), _P("longueur", 20, 6, 120, "Longueur (ce qui dépasse)"), _P("epaisseur", 3, 1.2, 12, "Épaisseur")],
            _equerre, lambda v, tol, m: (v["largeur"], v["epaisseur"]),
            accroches=lambda v: {"base": (0, 0, 0), "bout": (0, 0, v["longueur"])}, face_conseillee="droite", mots=("équerre", "equerre")),
    Element("bloc", "Bloc rectangulaire", "Pavé plein soudé à la pièce.",
            [_P("longueur", 20, 2, 250, "Longueur"), _P("largeur", 20, 2, 250, "Largeur"), _P("hauteur", 10, 1, 250, "Hauteur (ce qui dépasse)")],
            _bloc, lambda v, tol, m: (v["longueur"], v["largeur"]),
            accroches=lambda v: {"base": (0, 0, 0), "sommet": (0, 0, v["hauteur"])}, mots=("bloc", "pavé", "cube")),
    Element("cylindre", "Cylindre", "Plot rond soudé à la pièce (pion, bossage, pied).",
            [_P("diametre", 12, 2, 200, "Diamètre"), _P("hauteur", 10, 1, 250, "Hauteur (ce qui dépasse)")],
            _cylindre, _carre("diametre"), accroches=lambda v: {"base": (0, 0, 0), "sommet": (0, 0, v["hauteur"])}, mots=("cylindre", "plot", "pion", "bossage")),
    Element("trou", "Trou simple", "Trou rond. Profondeur 0 = il traverse.",
            [_P("diametre", 4.3, 1, 100, "Diamètre"), _P("profondeur", 0, 0, 250, "Profondeur (0 = traversant)")],
            _trou, _carre("diametre"), creuse=True, mots=("trou", "perçage", "percage")),
    Element("trou_fraise", "Trou fraisé", "Trou avec un cône pour noyer une tête de vis fraisée (90°).",
            [_P("diametre", 3.4, 1, 20, "Diamètre du trou"), _P("diametre_tete", 6.5, 2, 40, "Diamètre de la tête"), _P("profondeur", 0, 0, 250, "Profondeur (0 = traversant)")],
            _trou_fraise, _carre("diametre_tete"), creuse=True, mots=("fraisé", "fraise", "tête fraisée")),
    Element("trou_insert", "Logement d'insert à chaud", "Trou borgne aux cotes des inserts laiton M3 ou M4 (réglages d'emboîtement).",
            [_P("filetage", 3, 3, 4, "Filetage (3 = M3, 4 = M4)", unite="M", entier=True)],
            _insert, lambda v, tol, m: (2 * [tol.v("insert.M4.diametre" if v["filetage"] >= 3.5 else "insert.M3.diametre", m)]),
            creuse=True, mots=("insert", "insert à chaud", "laiton")),
    Element("rainure", "Rainure", "Fente oblongue creusée dans la surface (passage de câble, réglage, glissière).",
            [_P("longueur", 30, 2, 280, "Longueur"), _P("largeur", 4, 1, 60, "Largeur"), _P("profondeur", 2, 0.4, 100, "Profondeur")],
            _rainure, lambda v, tol, m: (v["longueur"], v["largeur"]), creuse=True, mots=("rainure", "fente", "gorge", "lumière")),
    Element("nervure", "Nervure de renfort", "Triangle de matière qui raidit une paroi.",
            [_P("longueur", 20, 4, 200, "Longueur (le long de la face)"), _P("hauteur", 15, 2, 150, "Hauteur (ce qui dépasse)"), _P("epaisseur", 2, 1.2, 10, "Épaisseur")],
            _nervure, lambda v, tol, m: (v["epaisseur"], v["longueur"]), mots=("nervure", "renfort", "gousset")),
    Element("attache_male", "Attache mâle (queue d'aronde)", "Tenon en queue d'aronde, aux cotes des bacs du rover. Se glisse dans une attache femelle.",
            [_P("hauteur", 20, 6, 250, "Hauteur (longueur de glissement)")],
            _attache_male, lambda v, tol, m: (tol.v("queue_aronde.largeur_tete", m), v["hauteur"]),
            face_conseillee="droite", mots=("attache mâle", "mâle", "tenon", "queue d'aronde")),
    Element("attache_femelle", "Attache femelle (queue d'aronde)", "Bloc avec une mortaise en queue d'aronde, jeu des bacs du rover. Reçoit une attache mâle.",
            [_P("hauteur", 20, 6, 250, "Hauteur (longueur de glissement)")],
            _attache_femelle, lambda v, tol, m: (tol.v("queue_aronde.largeur_tete", m) + 2 * (tol.v("queue_aronde.jeu_par_face", m) + tol.v("queue_aronde.matiere_autour", m)), v["hauteur"]),
            face_conseillee="gauche", mots=("attache femelle", "femelle", "mortaise")),
    Element("clip", "Clip", "Lame souple avec un bec qui s'accroche dans une fente (sans vis).",
            [_P("largeur", 8, 3, 40, "Largeur"), _P("longueur", 14, 6, 80, "Longueur de la lame"), _P("epaisseur", 1.6, 1.2, 5, "Épaisseur de la lame"), _P("crochet", 1.2, 0.6, 5, "Hauteur du bec")],
            _clip, lambda v, tol, m: (v["largeur"], v["epaisseur"] + v["crochet"]),
            accroches=lambda v: {"base": (0, 0, 0), "bec": (0, v["epaisseur"] / 2 + v["crochet"], v["longueur"] - 2.5 * v["crochet"])},
            mots=("clip", "clips", "languette de verrouillage")),
]}
