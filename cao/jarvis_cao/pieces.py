"""Bibliothèque de pièces de base réglables (les « gabarits »).

Chaque gabarit rend ses corps déjà posés comme ils s'impriment (à plat, z = 0 sur le plateau),
ce qu'il emboîte (pour la vérification) et, s'il y a deux pièces, comment elles s'assemblent.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from . import formes as F
from .parametres import ErreurPiece, Param


@dataclass
class Fabrique:
    corps: dict                      # nom -> forme, en position d'impression
    principal: str                   # le corps sur lequel on pose les éléments
    emboitements: list = field(default_factory=list)   # [{cle, valeur}]
    assemblages: list = field(default_factory=list)    # [{nom, a, b, cle, attendu}] : distance mesurée entre a et b
    remarques: list = field(default_factory=list)


@dataclass(frozen=True)
class Gabarit:
    nom: str
    libelle: str
    description: str
    params: list[Param]
    fabriquer: Callable  # (v, tol, matiere) -> Fabrique
    mots: tuple = ()
    axes: tuple = ()     # la dimension qui commande la taille du corps principal en x, y, z


def _P(nom, d, a, b, lib, **k):
    return Param(nom, d, a, b, lib, **k)


def _boite(v, tol, m):
    L, l, h, e, ef, r = v["longueur"], v["largeur"], v["hauteur"], v["epaisseur_paroi"], v["epaisseur_fond"], v["rayon_conge"]
    if L - 2 * e < 4 or l - 2 * e < 4:
        raise ErreurPiece("Boîte : les parois sont trop épaisses pour la taille de la boîte (il ne reste pas de place dedans).")
    if h - ef < 2:
        raise ErreurPiece("Boîte : le fond est trop épais pour la hauteur de la boîte.")
    ext = F.pave_arrondi(L, l, 0, h, r)
    creux = F.pave_arrondi(L - 2 * e, l - 2 * e, ef, h + 1, max(0.0, r - e))
    corps = {"boite": ext.cut(creux)}
    fab = Fabrique(corps, "boite")
    if v["avec_couvercle"] >= 0.5:
        jeu = tol.v("glissant.jeu_par_face", m)
        ec, hl, el = v["epaisseur_couvercle"], v["hauteur_levre"], 1.6
        Li, li = L - 2 * e - 2 * jeu, l - 2 * e - 2 * jeu
        if Li - 2 * el < 2 or li - 2 * el < 2:
            raise ErreurPiece("Boîte : trop petite pour un couvercle emboîtable (la lèvre n'a pas la place).")
        ri = max(0.0, r - e - jeu)
        levre = F.pave_arrondi(Li, li, ec - F.RECOUVREMENT, ec + hl, ri).cut(F.pave_arrondi(Li - 2 * el, li - 2 * el, ec - 1, ec + hl + 1, max(0.0, ri - el)))
        corps["couvercle"] = F.unir([F.pave_arrondi(L, l, 0, ec, r), levre])
        # Assemblage : la lèvre (retournée) dans la boîte ; le jeu se mesure entre la lèvre et la paroi.
        levre_posee = F.pave_arrondi(Li, li, h - hl, h, ri).cut(F.pave_arrondi(Li - 2 * el, li - 2 * el, h - hl - 1, h + 1, max(0.0, ri - el)))
        fab.emboitements.append({"cle": "glissant.jeu_par_face", "valeur": jeu})
        fab.assemblages.append({"nom": "couvercle dans la boîte", "a": levre_posee, "b": corps["boite"], "cle": "glissant.jeu_par_face", "attendu": jeu})
    return fab


def _percages(positions, d, z0, z1):
    return [F.cylindre(d / 2, z0 - 1, z1 + 1, x, y) for x, y in positions]


def _equerre(v, tol, m):
    a, b, w, e, d = v["longueur_a"], v["longueur_b"], v["largeur"], v["epaisseur"], v["diametre_trou"]
    # Aile A à plat sur le plateau (x de 0 à a), aile B debout à x = 0 : rien en surplomb.
    s = [F.boite(0, a, -w / 2, w / 2, 0, e), F.boite(0, e, -w / 2, w / 2, 0, b)]
    if v["avec_nervure"] >= 0.5:
        n = min(a, b) - e
        if n > 3:
            s.append(F.prisme_plan([(e - 0.2, e - 0.2), (e + n * 0.8, e - 0.2), (e - 0.2, e + n * 0.8)], "xz", -e / 2, e / 2))
    forme = F.unir(s)
    if d > 0:
        if d + 4 > w or a - e < d + 4 or b - e < d + 4:
            raise ErreurPiece("Équerre : le trou est trop gros pour la largeur ou la longueur des ailes.")
        decal = w / 4 if v["avec_nervure"] >= 0.5 and w >= 2 * d + 12 else 0.0
        ys = [-decal, decal] if decal else [0.0]
        for y in ys:
            forme = forme.cut(F.cylindre(d / 2, -1, e + 1, e + (a - e) * 0.6, y))
            forme = forme.cut(F.cylindre_axe(d / 2, (-1, y, e + (b - e) * 0.6), (1, 0, 0), e + 2))
    return Fabrique({"equerre": forme}, "equerre")


def _support(v, tol, m):
    w, p, h, e, rb = v["largeur"], v["profondeur"], v["hauteur"], v["epaisseur"], v["hauteur_rebord"]
    # Plaque murale à plat sur le plateau ; la tablette monte debout ; deux goussets sur les bords.
    s = [F.boite(0, h, -w / 2, w / 2, 0, e), F.boite(0, e, -w / 2, w / 2, 0, p)]
    n = min(h, p) - e
    if n > 3:
        for y0 in ((-w / 2, -w / 2 + e), (w / 2 - e, w / 2)) if w >= 4 * e else ((-e / 2, e / 2),):
            s.append(F.prisme_plan([(e - 0.2, e - 0.2), (e + n * 0.85, e - 0.2), (e - 0.2, e + n * 0.85)], "xz", y0[0], y0[1]))
    if rb > 0:
        if p - e - 1.2 * rb < e:
            raise ErreurPiece("Support : le rebord est trop haut pour la profondeur de la tablette.")
        # dessous du rebord en pente : il s'imprime sans support
        s.append(F.prisme_plan([(0.2, p - e - 1.2 * rb), (-rb, p - e), (-rb, p), (0.2, p)], "xz", -w / 2, w / 2))
    forme = F.unir(s)
    d = v["diametre_trou"]
    if d > 0:
        if h - e - n * 0.85 < d + 4 and w < 4 * e + d + 4:
            raise ErreurPiece("Support : pas la place pour un trou de fixation dans la plaque murale.")
        for y in ([-w / 4, w / 4] if w >= 2 * d + 4 * e + 12 else [0.0]):
            forme = forme.cut(F.cylindre(d / 2, -1, e + 1, h - max(d, 6), y))
    return Fabrique({"support": forme}, "support")


def _entretoise(v, tol, m):
    de, di, h = v["diametre_exterieur"], v["diametre_interieur"], v["hauteur"]
    if di > 0 and (de - di) / 2 < tol.regle("epaisseur_mini_mm"):
        raise ErreurPiece(f"Entretoise : la paroi ferait {(de - di) / 2:g} mm, il faut au moins {tol.regle('epaisseur_mini_mm'):g} mm.")
    s = F.cylindre(de / 2, 0, h)
    return Fabrique({"entretoise": s.cut(F.cylindre(di / 2, -1, h + 1)) if di > 0 else s}, "entretoise")


def _attaches(v, tol, m):
    L, l, h = v["longueur"], v["largeur"], v["hauteur"]
    jeu, recul = tol.v("queue_aronde.jeu_par_face", m), tol.v("jonction.recul_par_face", m)
    prof, bloc = tol.v("queue_aronde.profondeur", m), tol.v("queue_aronde.matiere_autour", m)
    tete = tol.v("queue_aronde.largeur_tete", m)
    if L < tete + 2 * (jeu + bloc):
        raise ErreurPiece(f"Attache : il faut au moins {tete + 2 * (jeu + bloc):g} mm de longueur pour garder de la matière autour de la queue d'aronde.")
    if l < prof + jeu + bloc:
        raise ErreurPiece(f"Attache : il faut au moins {prof + jeu + bloc:g} mm de largeur derrière la mortaise.")
    # Plan de jonction nominal y = 0. Mâle côté y < 0, femelle côté y > 0 ; chaque face recule.
    male = F.unir([F.boite(-L / 2, L / 2, -l, -recul, 0, h), F.tenon_queue(tol, m, 0, h, pied=recul + F.RECOUVREMENT)])
    femelle = F.boite(-L / 2, L / 2, recul, l, 0, h).cut(F.mortaise_queue(tol, m, 0, h))
    pose_f = femelle.copy()
    pose_f.translate(F.V(0, 10 + prof, 0))   # sur le plateau : écartées de 10 mm
    emb = F.emboitement_queue(tol, m) + [{"cle": "jonction.recul_par_face", "valeur": recul}]
    return Fabrique({"attache_male": male, "attache_femelle": pose_f}, "attache_male", emb,
                    [{"nom": "mâle dans femelle", "a": male, "b": femelle, "cle": "queue_aronde.jeu_par_face", "attendu": jeu}])


def _plaque(v, tol, m):
    return Fabrique({"plaque": F.pave_arrondi(v["longueur"], v["largeur"], 0, v["epaisseur"], v["rayon_conge"])}, "plaque")


def _bloc(v, tol, m):
    return Fabrique({"bloc": F.pave_arrondi(v["longueur"], v["largeur"], 0, v["hauteur"], v["rayon_conge"])}, "bloc")


def _cylindre(v, tol, m):
    return Fabrique({"cylindre": F.cylindre(v["diametre"] / 2, 0, v["hauteur"])}, "cylindre")


_OUI_NON = dict(unite="oui/non", entier=True)

GABARITS: dict[str, Gabarit] = {g.nom: g for g in [
    Gabarit("boite_couvercle", "Boîte avec couvercle emboîtable", "Boîte ouverte et son couvercle qui s'emboîte sans vis (jeu des réglages d'emboîtement).",
            [_P("longueur", 80, 12, 300, "Longueur"), _P("largeur", 50, 12, 300, "Largeur"), _P("hauteur", 30, 5, 300, "Hauteur"),
             _P("epaisseur_paroi", 2, 0.8, 10, "Épaisseur des parois"), _P("epaisseur_fond", 2, 0.6, 10, "Épaisseur du fond"),
             _P("rayon_conge", 3, 0, 40, "Rayon des congés (coins arrondis)"), _P("avec_couvercle", 1, 0, 1, "Avec couvercle", **_OUI_NON),
             _P("epaisseur_couvercle", 2, 0.8, 10, "Épaisseur du couvercle"), _P("hauteur_levre", 4, 2, 20, "Hauteur de la lèvre du couvercle")],
            _boite, axes=("longueur", "largeur", "hauteur"), mots=("boîte", "boite", "boîtier", "boitier", "bac", "caisse")),
    Gabarit("support", "Support", "Support mural : une plaque qui se fixe, une tablette, deux goussets, un rebord pour retenir.",
            [_P("largeur", 40, 10, 300, "Largeur"), _P("profondeur", 40, 8, 250, "Profondeur de la tablette"), _P("hauteur", 40, 8, 250, "Hauteur de la plaque murale"),
             _P("epaisseur", 3, 1.2, 12, "Épaisseur"), _P("hauteur_rebord", 4, 0, 40, "Hauteur du rebord (0 = sans)"), _P("diametre_trou", 0, 0, 12, "Diamètre des trous de fixation (0 = sans)")],
            _support, axes=("hauteur", "largeur", "profondeur"), mots=("support", "étagère", "tablette", "porte")),
    Gabarit("entretoise", "Entretoise", "Bague ou tube qui tient deux pièces à distance.",
            [_P("diametre_exterieur", 10, 3, 200, "Diamètre extérieur"), _P("diametre_interieur", 4.3, 0, 190, "Diamètre intérieur (0 = pleine)"), _P("hauteur", 10, 1, 300, "Hauteur")],
            _entretoise, axes=("diametre_exterieur", "diametre_exterieur", "hauteur"), mots=("entretoise", "bague", "cale", "rondelle", "tube")),
    Gabarit("equerre", "Équerre", "Équerre à deux ailes, nervure de renfort et trous en option.",
            [_P("longueur_a", 40, 8, 280, "Longueur de l'aile à plat"), _P("longueur_b", 40, 8, 280, "Longueur de l'aile debout"), _P("largeur", 20, 6, 280, "Largeur"),
             _P("epaisseur", 3, 1.2, 12, "Épaisseur"), _P("avec_nervure", 1, 0, 1, "Avec nervure de renfort", **_OUI_NON), _P("diametre_trou", 0, 0, 12, "Diamètre des trous (0 = sans)")],
            _equerre, axes=("longueur_a", "largeur", "longueur_b"), mots=("équerre", "equerre", "cornière")),
    Gabarit("attache_male_femelle", "Attache mâle / femelle", "Deux pièces qui se glissent l'une dans l'autre par une queue d'aronde, aux cotes des bacs du rover.",
            [_P("longueur", 30, 24, 280, "Longueur de chaque pièce"), _P("largeur", 14, 11, 120, "Largeur de chaque pièce"), _P("hauteur", 20, 6, 280, "Hauteur (longueur de glissement)")],
            _attaches, axes=("longueur", "largeur", "hauteur"), mots=("attache", "queue d'aronde", "emboîtement", "glissière")),
    Gabarit("plaque", "Plaque", "Plaque plate, coins arrondis en option.",
            [_P("longueur", 60, 5, 300, "Longueur"), _P("largeur", 40, 5, 300, "Largeur"), _P("epaisseur", 3, 0.8, 50, "Épaisseur"), _P("rayon_conge", 0, 0, 60, "Rayon des congés")],
            _plaque, axes=("longueur", "largeur", "epaisseur"), mots=("plaque", "platine", "semelle")),
    Gabarit("bloc", "Bloc", "Pavé plein, point de départ d'une pièce libre.",
            [_P("longueur", 40, 2, 300, "Longueur"), _P("largeur", 30, 2, 300, "Largeur"), _P("hauteur", 20, 1, 300, "Hauteur"), _P("rayon_conge", 0, 0, 60, "Rayon des congés")],
            _bloc, axes=("longueur", "largeur", "hauteur"), mots=("bloc", "pavé", "cube")),
    Gabarit("cylindre", "Cylindre", "Cylindre plein, point de départ d'une pièce ronde.",
            [_P("diametre", 30, 2, 300, "Diamètre"), _P("hauteur", 20, 1, 300, "Hauteur")],
            _cylindre, axes=("diametre", "diametre", "hauteur"), mots=("cylindre", "rond", "disque", "galet")),
]}
