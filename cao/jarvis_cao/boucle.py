"""La boucle complète : pièce dessinée -> tranchée -> vérifiée -> corrigée si besoin (3 essais au plus).

Dylan ne reçoit qu'une pièce prête à imprimer, avec un résumé ; sinon un refus clair qui dit pourquoi.
"""
from __future__ import annotations

import os
import time

from . import export, tranchage, verification
from . import formes as F
from .elements import ELEMENTS
from .modele import _ranger, construire, copier
from .parametres import ErreurPiece
from .pieces import GABARITS
from .tolerances import Tolerances

import Part  # noqa: E402

MAX_ESSAIS = 3
# Les six façons de poser une pièce : (nom, axe de rotation, angle)
POSES = [("comme dessinée", None, 0), ("retournée", (1, 0, 0), 180), ("sur l'avant", (1, 0, 0), -90), ("sur l'arrière", (1, 0, 0), 90),
         ("sur le côté droit", (0, 1, 0), 90), ("sur le côté gauche", (0, 1, 0), -90)]
SURPLOMB_TOLERE_MM2 = 60.0      # en dessous : de petits ponts (un trou couché), pas besoin de supports
SURPLOMB_PETIT_MM2 = 200.0


def _poser(forme, pose):
    g = forme.copy()
    if pose[1] is not None:
        g.rotate(g.BoundBox.Center, F.V(*pose[1]), pose[2])
    b = g.BoundBox
    g.translate(F.V(-b.Center.x, -b.Center.y, -b.ZMin))
    return g


def meilleure_pose(forme, tol: Tolerances) -> dict:
    """La façon de poser le corps qui demande le moins de supports (à égalité : la plus stable, puis la plus basse)."""
    px, py, pz = tol.plateau
    angle = tol.regle("angle_surplomb_max_deg")
    notes = []
    for i, pose in enumerate(POSES):
        g = _poser(forme, pose)
        b = g.BoundBox
        if not ((b.XLength <= px and b.YLength <= py or b.XLength <= py and b.YLength <= px) and b.ZLength <= pz):
            continue
        s = verification.surplombs(export.triangles(g, 0.2), angle)
        notes.append((round(s["aire"] / 5.0), -round(s["aire_plateau"] / 5.0), round(b.ZLength, 1), i, pose, s["aire"], g))
    if not notes:
        return {"pose": POSES[0], "aire": None, "forme": _poser(forme, POSES[0]), "change": False}
    notes.sort(key=lambda n: n[:4])
    m = notes[0]
    return {"pose": m[4], "aire": m[5], "forme": m[6], "change": m[3] != 0}


def _corriger_description(d: dict, verif: dict, tol: Tolerances) -> tuple[dict, list[str]]:
    """Corrections sûres sur la description : épaisseurs trop fines, jeu demandé hors référence."""
    n, faits = copier(d), []
    conseil = tol.regle("epaisseur_conseillee_mm")
    for x in verif["controles"]:
        if x["nom"] == "epaisseurs_declarees" and not x["ok"]:
            for params, valeurs in [(GABARITS[n["gabarit"]].params, n["parametres"])] + [(ELEMENTS[e["type"]].params, e["parametres"]) for e in n["elements"]]:
                for p in params:
                    if p.nom.startswith("epaisseur") and valeurs[p.nom] < tol.regle("epaisseur_mini_mm"):
                        faits.append(f"{p.libelle} : {valeurs[p.nom]:g} -> {conseil:g} mm (trop fin pour s'imprimer)")
                        valeurs[p.nom] = conseil
        if x["nom"] == "emboitements" and not x["ok"]:
            for cible in [n] + n["elements"]:
                if "jeu_demande" in cible:
                    faits.append(f"jeu demandé {cible.pop('jeu_demande'):g} mm remplacé par le réglage de référence")
    return n, faits


def boucle_complete(description: dict, dossier: str, tol: Tolerances | None = None, trancher: bool = True, max_essais: int = MAX_ESSAIS) -> dict:
    tol = tol or Tolerances.charger()
    os.makedirs(dossier, exist_ok=True)
    debut = time.time()
    d = copier(description)
    essais, poses_voulues, changements_orca, sans_supports = [], {}, {}, False
    resultat = {"ok": False, "pret_a_imprimer": False, "essais": essais, "fichiers": {}, "impression": None, "description": d}
    for n in range(1, max_essais + 1):
        essai = {"essai": n, "problemes": [], "correction": None}
        essais.append(essai)
        try:
            c = construire(d, tol)
        except ErreurPiece as e:
            essai["problemes"].append(str(e))
            resultat["resume"] = f"Pièce refusée : {e}"
            return resultat
        verif = verification.verifier(c, tol)
        resultat["verification"] = verif
        if not verif["ok"]:
            essai["problemes"] += verif["problemes"]
            d2, faits = _corriger_description(c.description, verif, tol)
            if faits and n < max_essais:
                essai["correction"] = "; ".join(faits)
                d = d2
                continue
            resultat["resume"] = "Pièce refusée : " + " ".join(verif["problemes"])
            return resultat
        d = c.description
        resultat["description"] = d
        # Pose sur le plateau : chaque corps comme il s'imprime le mieux
        corps, surplomb, tournes = {}, 0.0, []
        for nom, forme in c.corps.items():
            if nom in poses_voulues:
                p = poses_voulues[nom]
                corps[nom] = p["forme"]
                surplomb += p["aire"] or 0.0
                if p["change"]:
                    tournes.append(f"« {nom} » posé {p['pose'][0]}")
            else:
                corps[nom] = forme
                surplomb += verification.surplombs(export.triangles(forme, 0.2), tol.regle("angle_surplomb_max_deg"))["aire"]
        if poses_voulues:
            corps = _ranger(corps, c.principal, {}, tol.plateau) if len(corps) > 1 else corps
        ensemble = Part.makeCompound(list(corps.values()))
        base = os.path.join(dossier, "piece")
        fichiers = {"step": export.ecrire_step(ensemble, base + ".step"), "stl": base + ".stl"}
        export.ecrire_stl(ensemble, fichiers["stl"])
        fichiers["glb"] = export.ecrire_glb(corps, base + ".glb", finesse=0.1)["glb"]
        fichiers["png"] = export.ecrire_png(corps, base + ".png", titre=d["nom"])
        resultat["fichiers"] = fichiers
        resultat["pose"] = tournes
        b = ensemble.BoundBox
        resultat["taille_mm"] = [round(b.XLength, 2), round(b.YLength, 2), round(b.ZLength, 2)]
        tranche = None
        if trancher:
            try:
                presets = tranchage.preparer_presets(os.path.join(dossier, "_orca"), changements=changements_orca)
                tranche = tranchage.trancher(fichiers["stl"], os.path.join(dossier, "tranche"), presets)
            except RuntimeError as e:
                presets, tranche = None, {"ok": False, "message": str(e), "infos": None, "gcode": None}
            if not tranche["ok"]:
                essai["problemes"].append(tranche["message"])
                resultat["resume"] = "Pièce dessinée et vérifiée, mais PAS tranchée : " + tranche["message"]
                return resultat
            fichiers["gcode"] = tranche["gcode"]
            resultat["impression"] = dict(tranche["infos"], surplomb_mm2=round(surplomb, 1), profil=presets["noms"], supports_coupes=sans_supports)
        supports = bool(tranche and tranche["infos"]["supports_generes"])
        if supports or surplomb >= SURPLOMB_TOLERE_MM2:
            essai["problemes"].append(f"surplombs : {surplomb:.0f} mm²" + (", le trancheur a mis des supports" if supports else ""))
            if n < max_essais:
                # 1re correction : mieux poser la pièce. 2e : couper les supports si le reste est petit.
                # Une queue d'aronde s'imprime debout, comme sur les bacs du rover : on ne la couche jamais.
                debout = any(e["cle"].startswith("queue_aronde") for e in c.emboitements)
                if not poses_voulues and not debout:
                    nouvelles = {nom: meilleure_pose(f, tol) for nom, f in c.corps.items()}
                    if any(p["change"] for p in nouvelles.values()):
                        poses_voulues = nouvelles
                        essai["correction"] = "pièce tournée pour s'imprimer avec moins de supports : " + ", ".join(
                            f"« {k} » {p['pose'][0]}" for k, p in nouvelles.items() if p["change"])
                        continue
                if supports and surplomb < SURPLOMB_PETIT_MM2 and not sans_supports:
                    changements_orca, sans_supports = {"enable_support": "0"}, True
                    essai["correction"] = "supports coupés (dans la copie du profil) : il ne reste que de petits ponts que l'imprimante sait franchir"
                    continue
        # Fini : prête, avec ou sans supports
        resultat["ok"] = resultat["pret_a_imprimer"] = True
        resultat["supports_necessaires"] = supports
        resultat["duree_calcul_s"] = round(time.time() - debut, 1)
        resultat["resume"] = _resume(d, resultat, verif, essais)
        return resultat
    resultat["resume"] = f"Pièce refusée après {max_essais} essais : " + " ; ".join(essais[-1]["problemes"])
    return resultat


def _resume(d, r, verif, essais) -> str:
    t = r.get("taille_mm") or verif["taille_mm"]
    lignes = [f"« {d['nom']} » est prête à imprimer ({d['matiere']}) : {t[0]:g} × {t[1]:g} × {t[2]:g} mm sur le plateau."]
    imp = r.get("impression")
    if imp:
        g = f"{imp['filament_g']:.0f} g" if imp.get("filament_g") is not None else "quantité inconnue"
        lignes.append(f"Impression : environ {imp['duree']}, {g} de filament, " + ("AVEC supports." if r.get("supports_necessaires") else "sans support."))
    else:
        lignes.append("Pas tranchée (tranchage non demandé).")
    emb = next((x for x in verif["controles"] if x["nom"] == "emboitements"), None)
    if emb and emb.get("valeurs"):
        lignes.append(emb["detail"])
    corrections = [e["correction"] for e in essais if e["correction"]]
    if corrections:
        lignes.append(f"Corrigée toute seule en {len(essais)} essais : " + " ; puis ".join(corrections) + ".")
    for a in verif["avertissements"]:
        lignes.append("Attention : " + a)
    return " ".join(lignes)
