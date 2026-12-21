"""Vérification avant impression : plateau, épaisseurs, pièce fermée, réglages d'emboîtement, surplombs.

Une pièce dont un contrôle bloquant rate n'est jamais donnée comme bonne.
"""
from __future__ import annotations

import math

import numpy as np

from . import export
from .modele import Construction
from .pieces import GABARITS
from .elements import ELEMENTS
from .tolerances import Tolerances


def _controle(nom, ok, detail, bloquant=True, **plus):
    return dict({"nom": nom, "ok": bool(ok), "bloquant": bloquant, "detail": detail}, **plus)


def epaisseur_mesuree(tri: np.ndarray, mini: float = 0.8, echantillons: int = 400, graine: int = 1) -> dict:
    """Épaisseur de matière mesurée sur le maillage : de chaque point tiré sur la surface, un rayon
    part vers l'intérieur ; l'épaisseur est la distance à la paroi d'en face.

    Rend la plus petite épaisseur « franche » (paroi d'en face à peu près parallèle) et la part de
    surface nettement sous `mini`. Les arêtes vives (deux faces qui se rejoignent en coin) ne comptent pas.
    """
    if len(tri) == 0:
        return {"mini": None, "part_fine": 0.0}
    a, b, c = tri[:, 0].astype(np.float64), tri[:, 1].astype(np.float64), tri[:, 2].astype(np.float64)
    n = np.cross(b - a, c - a)
    aire = np.linalg.norm(n, axis=1) / 2
    bons = aire > 1e-9
    n = n / np.where(bons[:, None], 2 * aire[:, None], 1.0)
    rng = np.random.default_rng(graine)
    choisis = rng.choice(np.flatnonzero(bons), size=min(echantillons, int(bons.sum()) * 4), p=aire[bons] / aire[bons].sum())
    r1, r2 = rng.random(len(choisis)), rng.random(len(choisis))
    s = np.sqrt(r1)
    pts = (1 - s)[:, None] * a[choisis] + (s * (1 - r2))[:, None] * b[choisis] + (s * r2)[:, None] * c[choisis]
    dirs = -n[choisis]
    e1, e2 = b - a, c - a
    epaisseurs = np.full(len(choisis), np.inf)
    for i in range(len(choisis)):       # Möller-Trumbore, un rayon contre tous les triangles
        o, d = pts[i] + dirs[i] * 1e-4, dirs[i]
        h = np.cross(d, e2)
        det = np.einsum("ij,ij->i", e1, h)
        ok = np.abs(det) > 1e-12
        inv = np.where(ok, 1.0 / np.where(ok, det, 1.0), 0.0)
        s_ = o - a
        u = np.einsum("ij,ij->i", s_, h) * inv
        q = np.cross(s_, e1)
        v = (q @ d) * inv
        t = np.einsum("ij,ij->i", e2, q) * inv
        touche = ok & (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9) & (t > 1e-3)
        # la paroi d'en face doit regarder dans l'autre sens, à peu près parallèle
        touche &= (n @ n[choisis[i]]) < -0.7
        if touche.any():
            epaisseurs[i] = t[touche].min()
    finies = epaisseurs[np.isfinite(epaisseurs)]
    if len(finies) == 0:
        return {"mini": None, "part_fine": 0.0}
    return {"mini": float(np.percentile(finies, 1)), "part_fine": float((epaisseurs < mini - 0.03).mean())}


def surplombs(tri: np.ndarray, angle_max_deg: float = 45.0) -> dict:
    """Surface en surplomb (mm²) : faces tournées vers le bas à plus de `angle_max` de la verticale, hors plateau.

    Les petits rebords de moins de 0,8 mm de large (entrées élargies des queues d'aronde, chanfreins)
    ne comptent pas : deux passes de buse les franchissent, et les bacs du rover s'impriment ainsi."""
    if len(tri) == 0:
        return {"aire": 0.0, "aire_plateau": 0.0}
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]).astype(np.float64)
    aire = np.linalg.norm(n, axis=1) / 2
    nz = n[:, 2] / np.where(aire > 1e-12, 2 * aire, 1.0)
    zmin = float(tri[:, :, 2].min())
    au_plateau = tri[:, :, 2].max(axis=1) < zmin + 0.05
    bas = nz < -math.cos(math.radians(90 - angle_max_deg)) - 1e-6   # plus à plat que la limite
    cotes = np.stack([np.linalg.norm(tri[:, 1] - tri[:, 0], axis=1), np.linalg.norm(tri[:, 2] - tri[:, 1], axis=1), np.linalg.norm(tri[:, 0] - tri[:, 2], axis=1)])
    fin = 2 * aire / np.maximum(cotes.max(axis=0), 1e-9) < 0.8        # triangle en lanière fine…
    bas &= ~(fin & (nz < -0.98))                                       # …et bien à plat : un petit rebord, pas un vrai surplomb
    return {"aire": float(aire[bas & ~au_plateau].sum()), "aire_plateau": float(aire[au_plateau & (nz < -0.99)].sum())}


def verifier(c: Construction, tol: Tolerances | None = None, complet: bool = True) -> dict:
    """Tous les contrôles d'une pièce. `complet=False` : seulement les contrôles rapides (aperçu en direct)."""
    tol = tol or Tolerances.charger()
    m = tol.matiere(c.description["matiere"])
    controles = []
    px, py, pz = tol.plateau
    tx, ty, tz = c.taille()
    tient = (tx <= px and ty <= py or tx <= py and ty <= px) and tz <= pz
    controles.append(_controle("plateau", tient, f"La pièce fait {tx:g} × {ty:g} × {tz:g} mm ; le plateau de l'Ender fait {px:g} × {py:g} × {pz:g} mm."
                               + ("" if tient else " Elle ne tient pas sur le plateau.")))

    # Pièce bien fermée
    for nom, forme in c.corps.items():
        ferme = forme.isValid() and len(forme.Solids) == 1 and forme.Solids[0].isClosed() and forme.Volume > 0
        detail = "un seul volume fermé" if ferme else f"{len(forme.Solids)} volume(s), forme {'valide' if forme.isValid() else 'abîmée'}"
        if ferme and complet:
            mesh = export.maillage(forme, 0.1)
            ferme = mesh.isSolid() and not mesh.hasNonManifolds() and not mesh.hasSelfIntersections()
            detail = "un seul volume fermé, maillage étanche" if ferme else "le maillage a des trous ou des faces qui se croisent"
        controles.append(_controle(f"fermee:{nom}", ferme, f"« {nom} » : {detail}."))

    # Épaisseurs : d'abord les dimensions nommées, puis la mesure sur la matière
    mini, conseil = tol.regle("epaisseur_mini_mm"), tol.regle("epaisseur_conseillee_mm")
    fines = []
    fiches = [(GABARITS[c.description["gabarit"]].params, c.description["parametres"], GABARITS[c.description["gabarit"]].libelle)]
    fiches += [(ELEMENTS[e["type"]].params, e["parametres"], f"{ELEMENTS[e['type']].libelle} ({e['id']})") for e in c.description["elements"]]
    faibles = []
    for params, valeurs, ou in fiches:
        for p in params:
            if p.nom.startswith("epaisseur"):
                if valeurs[p.nom] < mini - 1e-9:
                    fines.append(f"{ou} : {p.libelle} = {valeurs[p.nom]:g} mm")
                elif valeurs[p.nom] < conseil - 1e-9:
                    faibles.append(f"{ou} : {p.libelle} = {valeurs[p.nom]:g} mm")
    controles.append(_controle("epaisseurs_declarees", not fines,
                               (f"Trop fin pour s'imprimer (moins de {mini:g} mm) : " + " ; ".join(fines) + ".") if fines
                               else f"Toutes les épaisseurs réglées font au moins {mini:g} mm."
                               + (f" Un peu fin (moins de {conseil:g} mm conseillés) : " + " ; ".join(faibles) + "." if faibles else ""),
                               fines=fines, faibles=faibles))
    aire_surplomb = 0.0
    if complet:
        pire, part = None, 0.0
        for forme in c.corps.values():
            tri = export.triangles(forme, 0.1)
            e = epaisseur_mesuree(tri, mini)
            if e["mini"] is not None:
                pire = e["mini"] if pire is None else min(pire, e["mini"])
                part = max(part, e["part_fine"])
            aire_surplomb += surplombs(tri, tol.regle("angle_surplomb_max_deg"))["aire"]
        ok = pire is None or part <= 0.02
        controles.append(_controle("epaisseurs_mesurees", ok,
                                   "Pas de paroi mesurable." if pire is None else
                                   f"Plus petite épaisseur mesurée dans la matière : {pire:.2f} mm"
                                   + ("." if ok else f" ; {part * 100:.0f} % de la surface est sous {mini:g} mm : trop fin pour l'imprimante."),
                                   mini_mm=None if pire is None else round(pire, 2), part_fine=round(part, 3)))
        controles.append(_controle("surplombs", aire_surplomb < 60.0,
                                   f"Surface en surplomb (plus de {tol.regle('angle_surplomb_max_deg'):g}°) : {aire_surplomb:.0f} mm²."
                                   + ("" if aire_surplomb < 60.0 else " Il faudra des supports, ou tourner la pièce."),
                                   bloquant=False, aire_mm2=round(aire_surplomb, 1)))

    # Réglages d'emboîtement : ce que la pièce a utilisé, ce qui a été demandé, ce qui se mesure
    ecarts = []
    for e in c.emboitements:
        ref = tol.v(e["cle"], m)
        if abs(e["valeur"] - ref) > 0.005:
            ecarts.append(f"{e['ou']} : {e['cle']} = {e['valeur']:g}, la référence {m} est {ref:g}")
    for j in c.jeux_demandes:
        refs = sorted({tol.v(e["cle"], m) for e in c.emboitements if e["ou"] == j["ou"] and "jeu" in e["cle"]}) or [tol.v("glissant.jeu_par_face", m)]
        if all(abs(j["valeur"] - r) > 0.005 for r in refs):
            ecarts.append(f"{j['ou']} : jeu demandé {j['valeur']:g} mm, la référence {m} est {refs[0]:g} mm (bacs du rover V3.7)")
    mesures = []
    if complet or c.assemblages:
        for a in c.assemblages:
            d = a["a"].distToShape(a["b"])[0]
            croise = a["a"].common(a["b"]).Volume > 1e-6
            mesures.append({"nom": a["nom"], "mesure_mm": round(d, 3), "attendu_mm": a["attendu"]})
            if croise or abs(d - a["attendu"]) > 0.02:
                ecarts.append(f"{a['nom']} : jeu mesuré {d:.2f} mm" + (" (les deux pièces se rentrent dedans)" if croise else "") + f", attendu {a['attendu']:g} mm")
    utilise = bool(c.emboitements or c.jeux_demandes)
    controles.append(_controle("emboitements", not ecarts,
                               ("Emboîtement REFUSÉ : " + " ; ".join(ecarts) + ".") if ecarts else
                               ((f"Les emboîtements utilisent les jeux du PETG, pas encore vérifiés en {m}" if tol.provisoire(m) else f"Les emboîtements utilisent les réglages de référence ({m})") + (", jeux mesurés : " + ", ".join(f"{x['mesure_mm']:g} mm" for x in mesures) if mesures else "") + "."
                                if utilise else "Aucun emboîtement dans cette pièce."),
                               mesures=mesures, valeurs=[{"ou": e["ou"], "cle": e["cle"], "valeur": e["valeur"]} for e in c.emboitements]))
    avertissements = list(c.remarques)
    if tol.provisoire(m):
        # Décision de l'utilisateur (21 décembre 2026) : il n'a que du PETG ; toute autre matière est signalée.
        avertissements.append(f"Attention : le jeu des emboîtements n'est pas vérifié en {m} (valeurs recopiées du PETG)."
                              + (" Imprime une éprouvette avant de compter sur cet emboîtement." if utilise else ""))
    ok = all(x["ok"] for x in controles if x["bloquant"])
    return {"ok": ok, "matiere": m, "taille_mm": [tx, ty, tz], "controles": controles, "avertissements": avertissements,
            "problemes": [x["detail"] for x in controles if not x["ok"] and x["bloquant"]],
            "surplomb_mm2": round(aire_surplomb, 1) if complet else None}
