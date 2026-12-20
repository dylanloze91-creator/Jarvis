"""LA porte d'entrée, la même pour tout le monde (Qwen 4 aujourd'hui, Holodesk demain).

    session = Session()
    session.appeler({"commande": "creer", "gabarit": "boite_couvercle", "parametres": {"longueur": 100}})
    session.appeler({"commande": "changer_dimension", "nom": "largeur", "delta": 10})
    session.appeler({"commande": "ajouter_element", "type": "patte_fixation", "face": "droite"})
    session.appeler({"commande": "annuler"})
    session.appeler({"commande": "valider"})

Chaque commande rend un dictionnaire : `ok`, un `message` en français simple, l'état de la pièce
(`piece`) et, après un changement, l'aperçu rapide (`apercu.glb`). Un changement qui casserait
la pièce est refusé et la pièce reste comme elle était. Voir INTERFACE-HOLODESK.md.
"""
from __future__ import annotations

import json
import os
import re
import time
import unicodedata

from . import export, verification
from .boucle import boucle_complete
from .elements import ELEMENTS
from .modele import ALIAS_FACES, FACES, construire, copier, normaliser
from .parametres import ErreurPiece
from .pieces import GABARITS
from .tolerances import Tolerances

RACINE_PAR_DEFAUT = os.environ.get("JARVIS_CAO_DOSSIER") or r"C:\dev\jarvis-data\cao"
_ICI = os.path.dirname(os.path.abspath(__file__))
DOSSIER_VIGNETTES = os.path.normpath(os.path.join(_ICI, "..", "catalogue"))


def _slug(texte: str) -> str:
    t = unicodedata.normalize("NFKD", texte).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")[:40] or "piece"


class Session:
    def __init__(self, racine: str | None = None, tolerances: Tolerances | None = None):
        self.racine = racine or RACINE_PAR_DEFAUT
        self.tol = tolerances or Tolerances.charger()
        self.dossier: str | None = None
        self.historique: list[dict] = []    # [{action, quand, description}]
        self.index = -1
        self.construction = None
        self.dernier_final: dict | None = None

    # ── état ────────────────────────────────────────────────────────────────────────────────
    @property
    def description(self) -> dict | None:
        return self.historique[self.index]["description"] if self.index >= 0 else None

    def _exiger(self) -> dict:
        if self.description is None:
            raise ErreurPiece("Aucune pièce en cours : commence par « creer ».")
        return copier(self.description)

    def _etat(self) -> dict | None:
        d, c = self.description, self.construction
        if d is None or c is None:
            return None
        g = GABARITS[d["gabarit"]]
        b = c.corps[c.principal].BoundBox
        params = {p.nom: p for p in g.params}
        axes = []
        for i, nom in enumerate(g.axes):
            p = params[nom]
            actuel = (b.XLength, b.YLength, b.ZLength)[i]
            axes.append({"axe": "xyz"[i], "dimension": nom, "taille_mm": round(actuel, 3),
                         "min_mm": round(actuel + p.mini - d["parametres"][nom], 3), "max_mm": round(min(actuel + p.maxi - d["parametres"][nom], self.tol.plateau[i]), 3)})
        return {
            "nom": d["nom"], "gabarit": d["gabarit"], "libelle": g.libelle, "matiere": d["matiere"], "dossier": self.dossier,
            "dimensions": [p.fiche(d["parametres"][p.nom]) for p in g.params],
            "elements": [{"id": e["id"], "type": e["type"], "libelle": ELEMENTS[e["type"]].libelle, "face": e["face"], "position": e["position"],
                          "orientation": e["orientation"], "dimensions": [p.fiche(e["parametres"][p.nom]) for p in ELEMENTS[e["type"]].params],
                          "accroches": c.poses.get(e["id"], {}).get("accroches", {})} for e in d["elements"]],
            "corps": list(c.corps), "taille_plateau_mm": c.taille(),
            "taille_piece_mm": [round(b.XLength, 3), round(b.YLength, 3), round(b.ZLength, 3)], "axes": axes,
            "volume_imprimante_mm": list(self.tol.plateau),
            "version": self.index + 1, "peut_annuler": self.index > 0, "peut_retablir": self.index < len(self.historique) - 1,
        }

    def _apercu(self) -> dict:
        t = time.perf_counter()
        r = export.ecrire_glb(self.construction.corps, os.path.join(self.dossier, "apercu.glb"))
        r["ms"] = round((time.perf_counter() - t) * 1000)
        return r

    def _enregistrer(self) -> None:
        with open(os.path.join(self.dossier, "piece.json"), "w", encoding="utf-8") as f:
            json.dump({"index": self.index, "historique": self.historique}, f, ensure_ascii=False, indent=1)

    def _appliquer(self, description: dict, action: str, borner: bool = False, remarques: list | None = None) -> dict:
        """Essaie le changement ; s'il donne une pièce valide il entre dans l'historique, sinon rien ne bouge."""
        t = time.perf_counter()
        c = construire(description, self.tol, borner)
        rapide = verification.verifier(c, self.tol, complet=False)
        if not rapide["ok"]:
            raise ErreurPiece(" ".join(rapide["problemes"]))
        self.historique = self.historique[: self.index + 1] + [{"action": action, "quand": time.strftime("%Y-%m-%dT%H:%M:%S"), "description": c.description}]
        self.index += 1
        self.construction = c
        self.dernier_final = None
        ms_dessin = round((time.perf_counter() - t) * 1000)
        apercu = self._apercu()
        apercu["ms_total"] = ms_dessin + apercu["ms"]
        self._enregistrer()
        notes = list(dict.fromkeys(list(remarques or []) + c.remarques + rapide["avertissements"]))  # sans redite
        return {"ok": True, "message": action + (" " + " ".join(notes) if notes else ""), "piece": self._etat(), "apercu": apercu, "remarques": notes}

    # ── commandes ───────────────────────────────────────────────────────────────────────────
    def appeler(self, commande: dict) -> dict:
        """Exécute une commande. Ne lève jamais : une erreur revient comme {ok: False, raison}."""
        nom = str((commande or {}).get("commande", "")).strip().lower()
        f = getattr(self, "_c_" + nom, None) if re.fullmatch(r"[a-z_]+", nom) else None
        if f is None:
            return {"ok": False, "raison": f"Commande inconnue : « {nom} ». Commandes : {', '.join(self.commandes())}."}
        try:
            return f(commande)
        except ErreurPiece as e:
            return {"ok": False, "raison": str(e), "piece": self._etat()}
        except (KeyError, TypeError, ValueError) as e:
            return {"ok": False, "raison": f"Commande mal écrite : {e}", "piece": self._etat()}
        except Exception as e:  # FreeCAD n'a pas su dessiner : la pièce d'avant reste en place
            return {"ok": False, "raison": f"Je n'arrive pas à dessiner ça ({type(e).__name__}). La pièce n'a pas changé.", "detail": str(e)[:300], "piece": self._etat()}

    @classmethod
    def commandes(cls) -> list[str]:
        return sorted(k[3:] for k in dir(cls) if k.startswith("_c_"))

    def _c_catalogue(self, _):
        def vignette(genre, nom):
            p = os.path.join(DOSSIER_VIGNETTES, genre, nom + ".png")
            return p if os.path.isfile(p) else None
        return {"ok": True,
                "pieces": [{"gabarit": g.nom, "libelle": g.libelle, "description": g.description, "mots": list(g.mots), "image": vignette("pieces", g.nom),
                            "dimensions": [p.fiche(p.defaut) for p in g.params]} for g in GABARITS.values()],
                "elements": [{"type": e.nom, "libelle": e.libelle, "description": e.description, "mots": list(e.mots), "image": vignette("elements", e.nom),
                              "creuse": e.creuse, "face_conseillee": e.face_conseillee, "position_conseillee": list(e.position_conseillee),
                              "accroches": list(e.accroches({p.nom: p.defaut for p in e.params})),
                              "dimensions": [p.fiche(p.defaut) for p in e.params]} for e in ELEMENTS.values()],
                "faces": list(FACES), "matieres": ["PETG", "ASA", "PA-CF"]}

    def _c_creer(self, c):
        description = c.get("description") or {k: c[k] for k in ("nom", "gabarit", "matiere", "parametres", "elements", "jeu") if k in c}
        propre, _ = normaliser(description, bool(c.get("borner")))
        dossier = os.path.join(self.racine, f"{time.strftime('%Y%m%d-%H%M%S')}-{_slug(propre['nom'])}")
        base, n = dossier, 2
        while os.path.exists(dossier):
            dossier = f"{base}-{n}"
            n += 1
        ancien = (self.historique, self.index, self.construction, self.dossier)
        os.makedirs(dossier)
        self.historique, self.index, self.construction, self.dossier = [], -1, None, dossier
        try:
            return self._appliquer(description, f"Pièce créée : {propre['nom']}.", bool(c.get("borner")))
        except Exception:
            self.historique, self.index, self.construction, self.dossier = ancien
            try:
                os.rmdir(dossier)
            except OSError:
                pass
            raise

    def _c_ouvrir(self, c):
        dossier = str(c["dossier"])
        with open(os.path.join(dossier, "piece.json"), encoding="utf-8") as f:
            j = json.load(f)
        construction = construire(j["historique"][int(j["index"])]["description"], self.tol)
        self.dossier, self.historique, self.index, self.construction = dossier, j["historique"], int(j["index"]), construction
        return {"ok": True, "message": "Pièce rouverte.", "piece": self._etat(), "apercu": self._apercu()}

    def _c_lire_dimensions(self, _):
        self._exiger()
        return {"ok": True, "piece": self._etat()}

    def _cible(self, d: dict, nom: str):
        """« largeur » (la pièce) ou « patte_fixation_1.largeur » (un élément) -> (valeurs, Param, libellé)."""
        if "." in nom:
            ident, nom = nom.split(".", 1)
            e = self._element(d, ident)
            params, valeurs, ou = ELEMENTS[e["type"]].params, e["parametres"], ELEMENTS[e["type"]].libelle
        else:
            params, valeurs, ou = GABARITS[d["gabarit"]].params, d["parametres"], GABARITS[d["gabarit"]].libelle
        p = next((x for x in params if x.nom == nom), None)
        if p is None:
            raise ErreurPiece(f"{ou} : dimension inconnue « {nom} ». Dimensions possibles : {', '.join(x.nom for x in params)}.")
        return valeurs, p, ou

    def _c_changer_dimension(self, c):
        d = self._exiger()
        valeurs, p, _ = self._cible(d, str(c["nom"]))
        voulu = float(c["valeur"]) if c.get("valeur") is not None else valeurs[p.nom] + float(c["delta"])
        nouveau = p.borner(voulu)
        borne = abs(nouveau - voulu) > 1e-9
        if borne and c.get("borner") is False:
            raise ErreurPiece(f"{p.libelle} = {voulu:g} {p.unite} est hors limites ({p.mini:g} à {p.maxi:g}).")
        if abs(nouveau - valeurs[p.nom]) < 1e-9:
            return {"ok": True, "message": f"{p.libelle} est déjà à {nouveau:g} {p.unite}" + (f" (limites : {p.mini:g} à {p.maxi:g})." if borne else "."),
                    "piece": self._etat(), "bornee": borne, "inchangee": True}
        valeurs[p.nom] = nouveau
        r = self._appliquer(d, f"{p.libelle} : {nouveau:g} {p.unite}." + (f" (limite atteinte, demandé {voulu:g})" if borne else ""))
        r["bornee"] = borne
        return r

    def _c_changer_dimensions(self, c):
        d = self._exiger()
        faits = []
        for nom, valeur in dict(c["valeurs"]).items():
            valeurs, p, _ = self._cible(d, str(nom))
            valeurs[p.nom] = p.borner(float(valeur))
            faits.append(f"{p.libelle} : {valeurs[p.nom]:g} {p.unite}")
        return self._appliquer(d, " ; ".join(faits) + ".")

    def _c_changer_taille(self, c):
        """Pour le Holo desk existant (`redessiner(cotesMm)`) : trois cotes hors tout de la pièce, en mm."""
        d = self._exiger()
        g = GABARITS[d["gabarit"]]
        b = self.construction.corps[self.construction.principal].BoundBox
        actuel = (b.XLength, b.YLength, b.ZLength)
        params = {p.nom: p for p in g.params}
        vus, bornee = set(), False
        for i, voulu in enumerate(c["taille_mm"]):
            nom = g.axes[i]
            if nom in vus or abs(float(voulu) - actuel[i]) < 1e-6:
                continue
            vus.add(nom)
            cible = d["parametres"][nom] + float(voulu) - actuel[i]
            d["parametres"][nom] = params[nom].borner(cible)
            bornee |= abs(d["parametres"][nom] - cible) > 1e-9
        if not vus:
            return {"ok": True, "message": "La pièce a déjà cette taille.", "piece": self._etat(), "bornee": False, "inchangee": True}
        r = self._appliquer(d, "Taille changée." + (" (limite atteinte)" if bornee else ""))
        r["bornee"] = bornee
        return r

    def _c_changer_matiere(self, c):
        d = self._exiger()
        d["matiere"] = self.tol.matiere(c["matiere"])
        return self._appliquer(d, f"Matière : {d['matiere']}.")

    def _c_ajouter_element(self, c):
        d = self._exiger()
        e = {k: c[k] for k in ("type", "face", "position", "orientation", "parametres", "id", "jeu") if k in c and c[k] is not None}
        d["elements"].append(e)
        propre, _ = normaliser(d)
        dernier = propre["elements"][-1]
        r = self._appliquer(propre, f"{ELEMENTS[dernier['type']].libelle} ajouté(e) sur la face « {dernier['face']} ».")
        r["id"] = dernier["id"]
        return r

    def _element(self, d: dict, ident: str) -> dict:
        e = next((x for x in d["elements"] if x["id"] == ident), None)
        if e is None:
            raise ErreurPiece(f"Élément inconnu : « {ident} ». Éléments posés : {', '.join(x['id'] for x in d['elements']) or 'aucun'}.")
        return e

    def _c_deplacer_element(self, c):
        d = self._exiger()
        e = self._element(d, str(c["id"]))
        if c.get("face") is not None:
            e["face"] = ALIAS_FACES.get(str(c["face"]).lower(), str(c["face"]).lower())
        if c.get("position") is not None:
            e["position"] = list(c["position"])
        if c.get("deplacement") is not None:
            if any(isinstance(p, str) for p in e["position"]):
                raise ErreurPiece("Cet élément est calé sur un bord (« bas », « haut »…) : donne une position [u, v] en mm pour le déplacer.")
            e["position"] = [e["position"][0] + float(c["deplacement"][0]), e["position"][1] + float(c["deplacement"][1])]
        if c.get("orientation") is not None:
            e["orientation"] = float(c["orientation"])
        return self._appliquer(d, f"{ELEMENTS[e['type']].libelle} déplacé(e).")

    def _c_regler_element(self, c):
        d = self._exiger()
        e = self._element(d, str(c["id"]))
        e["parametres"] = dict(e["parametres"], **dict(c["parametres"]))
        return self._appliquer(d, f"{ELEMENTS[e['type']].libelle} réglé(e).", borner=c.get("borner", True) is not False)

    def _c_retirer_element(self, c):
        d = self._exiger()
        e = self._element(d, str(c["id"]))
        d["elements"].remove(e)
        return self._appliquer(d, f"{ELEMENTS[e['type']].libelle} retiré(e).")

    def _aller(self, index: int, message: str):
        construction = construire(self.historique[index]["description"], self.tol)
        self.index, self.construction, self.dernier_final = index, construction, None
        self._enregistrer()
        return {"ok": True, "message": message, "piece": self._etat(), "apercu": self._apercu()}

    def _c_annuler(self, _):
        self._exiger()
        if self.index <= 0:
            raise ErreurPiece("Il n'y a rien à annuler.")
        return self._aller(self.index - 1, f"Annulé : « {self.historique[self.index]['action']} »")

    def _c_retablir(self, _):
        self._exiger()
        if self.index >= len(self.historique) - 1:
            raise ErreurPiece("Il n'y a rien à rétablir.")
        return self._aller(self.index + 1, f"Rétabli : « {self.historique[self.index + 1]['action']} »")

    def _c_revenir(self, c):
        self._exiger()
        n = int(c["version"])
        if not 1 <= n <= len(self.historique):
            raise ErreurPiece(f"Version inconnue : {n}. Il y a {len(self.historique)} versions.")
        return self._aller(n - 1, f"Retour à la version {n}.")

    def _c_historique(self, _):
        self._exiger()
        return {"ok": True, "version": self.index + 1,
                "historique": [{"version": i + 1, "action": h["action"], "quand": h["quand"], "courante": i == self.index} for i, h in enumerate(self.historique)]}

    def _c_apercu(self, c):
        self._exiger()
        r = {"ok": True, "apercu": self._apercu(), "piece": self._etat()}
        if c.get("image"):
            r["apercu"]["png"] = export.ecrire_png(self.construction.corps, os.path.join(self.dossier, "apercu.png"), titre=self.description["nom"])
        return r

    def _c_verifier(self, c):
        if c.get("description") is not None:   # vérifier une description sans toucher à la pièce en cours
            v = verification.verifier(construire(c["description"], self.tol), self.tol)
        else:
            self._exiger()
            v = verification.verifier(self.construction, self.tol)
        return {"ok": True, "valide": v["ok"], "verification": v,
                "message": "La pièce est bonne à imprimer." if v["ok"] else "Pièce refusée : " + " ".join(v["problemes"])}

    def _c_valider(self, c):
        """Version finale : STEP + STL + image + tranchage, avec la boucle de correction (3 essais au plus)."""
        d = self._exiger()
        dossier = os.path.join(self.dossier, f"final-v{self.index + 1}")
        r = boucle_complete(d, dossier, self.tol, trancher=c.get("trancher", True) is not False)
        if r["ok"] and r["description"] != self.description:
            self._appliquer(r["description"], "Corrigée par la vérification avant impression.")
        self.dernier_final = r
        reponse = {"ok": r["ok"], "message": r["resume"], "final": {k: v for k, v in r.items() if k != "description"}, "piece": self._etat()}
        if not r["ok"]:
            reponse["raison"] = r["resume"]
        return reponse
