"""Formes de base (FreeCAD Part) et profil de queue d'aronde repris de la macro du rover V3.7."""
from __future__ import annotations

import math

from .freecad_env import preparer

preparer()
import FreeCAD  # noqa: E402
import Part  # noqa: E402

V = FreeCAD.Vector
RECOUVREMENT = 0.3  # un ajout entre de 0,3 mm dans la pièce : il s'y soude vraiment


def boite(x0, x1, y0, y1, z0, z1):
    return Part.makeBox(x1 - x0, y1 - y0, z1 - z0, V(x0, y0, z0))


def cylindre(rayon, z0, z1, x=0.0, y=0.0):
    return Part.makeCylinder(rayon, z1 - z0, V(x, y, z0), V(0, 0, 1))


def cylindre_axe(rayon, depart, direction, longueur):
    return Part.makeCylinder(rayon, longueur, V(*depart), V(*direction))


def prisme(points_xy, z0, z1):
    """Extrusion verticale d'un contour fermé donné par ses points (x, y)."""
    pts = [V(x, y, z0) for x, y in points_xy]
    fil = Part.makePolygon(pts + [pts[0]])
    return Part.Face(fil).extrude(V(0, 0, z1 - z0))


def prisme_plan(points, plan, a0, a1):
    """Extrusion d'un contour dessiné dans un plan : 'yz' (extrudé en x) ou 'xz' (extrudé en y)."""
    if plan == "yz":
        pts = [V(a0, p, q) for p, q in points]
        d = V(a1 - a0, 0, 0)
    else:
        pts = [V(p, a0, q) for p, q in points]
        d = V(0, a1 - a0, 0)
    return Part.Face(Part.makePolygon(pts + [pts[0]])).extrude(d)


def pave_arrondi(lx, ly, z0, z1, rayon=0.0):
    """Pavé centré en x, y, arêtes verticales arrondies (congés). Le rayon est borné tout seul."""
    s = boite(-lx / 2, lx / 2, -ly / 2, ly / 2, z0, z1)
    r = min(rayon, lx / 2 - 0.01, ly / 2 - 0.01)
    if r < 0.05:
        return s
    aretes = [e for e in s.Edges if abs(e.Vertexes[0].Point.x - e.Vertexes[1].Point.x) < 1e-6
              and abs(e.Vertexes[0].Point.y - e.Vertexes[1].Point.y) < 1e-6]
    try:
        f = s.makeFillet(r, aretes)
        return f if f.isValid() and f.Volume > 0 else s
    except Exception:
        return s


def unir(formes):
    formes = [f for f in formes if f is not None]
    s = formes[0]
    for f in formes[1:]:
        s = s.fuse(f)
    try:
        return s.removeSplitter()
    except Exception:
        return s


def profil_queue(tol, matiere, jeu=None, retrait=0.0):
    """Contour (u, v) d'une queue d'aronde : u en travers, v = 0 au plan de jonction, v > 0 vers la tête.

    `jeu=None` : le tenon (mâle), aminci de `retrait` par face, angles de tête chanfreinés.
    `jeu=x` : la mortaise (femelle), agrandie de x par face (flancs et fond).
    Même calcul que `profil_queue` de la macro Jarvis_Rover_V37_Parametrique.
    """
    nw = tol.v("queue_aronde.largeur_col", matiere) / 2.0
    hw = tol.v("queue_aronde.largeur_tete", matiere) / 2.0
    prof = tol.v("queue_aronde.profondeur", matiere)
    pente = (hw - nw) / prof
    o = -retrait if jeu is None else jeu
    dec = o * math.sqrt(1.0 + pente ** 2)
    w0, w1, d = nw + dec, hw + o * pente + dec, prof + o
    if jeu is not None:
        return [(-w0, -1.0), (w0, -1.0), (w0, 0.0), (w1, d), (-w1, d), (-w0, 0.0)]
    c = tol.v("queue_aronde.chanfrein_tete", matiere)
    lf = math.hypot(w1 - w0, d)
    fu, fv = (w1 - w0) / lf * c, d / lf * c
    return [(-w0, -1.0), (w0, -1.0), (w0, 0.0), (w1 - fu, d - fv), (w1 - c, d), (-w1 + c, d), (-w1 + fu, d - fv), (-w0, 0.0)]


def tenon_queue(tol, matiere, z0, z1, pied=1.0):
    """Tenon (dans le plan u, v ; glisse selon z) : aminci aux deux bouts, comme sur les bacs."""
    h, r = tol.v("queue_aronde.entree_hauteur", matiere), tol.v("queue_aronde.entree_elargie", matiere)

    def p(retrait):
        return [(u, v if v > -0.5 else -pied) for u, v in profil_queue(tol, matiere, retrait=retrait)]
    if z1 - z0 <= 2 * h + 0.5:
        return prisme(p(0.0), z0, z1)
    return unir([prisme(p(r), z0, z0 + h), prisme(p(0.0), z0 + h, z1 - h), prisme(p(r), z1 - h, z1)])


def mortaise_queue(tol, matiere, z0, z1, pied=1.0):
    """Volume à retirer pour la mortaise traversante de z0 à z1 (entrées élargies en bas et en haut)."""
    h, r = tol.v("queue_aronde.entree_hauteur", matiere), tol.v("queue_aronde.entree_elargie", matiere)
    jeu = tol.v("queue_aronde.jeu_par_face", matiere)

    def p(j):
        return [(u, v if v > -0.5 else -pied) for u, v in profil_queue(tol, matiere, jeu=j)]
    morceaux = [prisme(p(jeu), z0 - 1.0, z1 + 1.0)]
    if z1 - z0 > 2 * h + 0.5:
        morceaux += [prisme(p(jeu + r), z0 - 1.0, z0 + h), prisme(p(jeu + r), z1 - h, z1 + 1.0)]
    return unir(morceaux)


def emboitement_queue(tol, matiere):
    """Ce qu'une queue d'aronde déclare à la vérification."""
    return [{"cle": k, "valeur": tol.v(k, matiere)} for k in
            ("queue_aronde.jeu_par_face", "queue_aronde.jeu_profondeur", "queue_aronde.angle_flanc_deg")]
