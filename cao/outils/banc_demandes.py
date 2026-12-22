"""Banc des dix demandes de Dylan : la réponse du modèle est simulée, tout le reste est vrai
(FreeCAD dessine, la vérification contrôle, OrcaSlicer tranche avec le profil de l'Ender).

    "<python de FreeCAD>" cao/outils/banc_demandes.py <dossier de sortie> [--sans-tranchage]

Écrit `resultats.json` et copie l'image d'aperçu de chaque pièce dans `<dossier>/images/`.
"""
import json
import os
import shutil
import sys
import time

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.normpath(os.path.join(ICI, "..")))

from jarvis_cao.interface import Session  # noqa: E402
from jarvis_cao.outils import commande_pour  # noqa: E402


def jouer(demande: dict, racine: str, trancher: bool) -> dict:
    session = Session(racine=racine)
    debut = time.time()
    reponses, derniere = [], None
    for appel in demande["appels"]:
        commande = commande_pour(appel["outil"], appel["arguments"])
        if commande["commande"] == "valider" and not trancher:
            commande["trancher"] = False
        derniere = session.appeler(commande)
        reponses.append({"outil": appel["outil"], "ok": derniere["ok"], "message": derniere.get("message") or derniere.get("raison")})
        if not derniere["ok"]:
            break
    final = (derniere or {}).get("final") or {}
    attendu = demande["attendu"]
    pret = bool(final.get("pret_a_imprimer"))
    texte = " ".join(str(r["message"]) for r in reponses)
    ecarts = []
    if pret != attendu["pret"]:
        ecarts.append(f"prête = {pret}, attendu {attendu['pret']}")
    if "refus" in attendu and attendu["refus"] not in texte:
        ecarts.append("le refus attendu n'est pas dit")
    if "avertissement" in attendu and attendu["avertissement"] not in texte:
        ecarts.append("l'avertissement attendu n'est pas dit")
    if "remarque" in attendu and attendu["remarque"] not in texte:
        ecarts.append("la remarque attendue n'est pas dite")
    if "elements" in attendu and len((session._etat() or {}).get("elements", [])) != attendu["elements"]:
        ecarts.append("nombre d'éléments")
    if attendu.get("corrigee") and not any(e["correction"] for e in final.get("essais", [])):
        ecarts.append("aucune correction alors qu'une était attendue")
    if attendu.get("sans_support") and trancher and final.get("supports_necessaires"):
        ecarts.append("supports alors qu'aucun n'était attendu")
    return {"id": demande["id"], "phrase": demande["phrase"], "conforme": not ecarts, "ecarts": ecarts, "prete": pret, "reponses": reponses,
            "resume": (derniere or {}).get("message") or (derniere or {}).get("raison"), "essais": final.get("essais"),
            "impression": final.get("impression"), "fichiers": final.get("fichiers"), "taille_mm": final.get("taille_mm"),
            "duree_s": round(time.time() - debut, 1)}


def main() -> int:
    sortie = sys.argv[1]
    trancher = "--sans-tranchage" not in sys.argv
    os.makedirs(os.path.join(sortie, "images"), exist_ok=True)
    with open(os.path.join(ICI, "..", "tests", "demandes_dylan.json"), encoding="utf-8") as f:
        demandes = json.load(f)["demandes"]
    resultats = []
    for d in demandes:
        r = jouer(d, os.path.join(sortie, "pieces"), trancher)
        if r["fichiers"] and r["fichiers"].get("png"):
            image = os.path.join(sortie, "images", d["id"] + ".png")
            shutil.copyfile(r["fichiers"]["png"], image)
            r["image"] = image
        resultats.append(r)
        print(("OK   " if r["conforme"] else "ÉCART"), d["id"], "-", r["resume"], r["ecarts"] or "", flush=True)
    with open(os.path.join(sortie, "resultats.json"), "w", encoding="utf-8") as f:
        json.dump({"tranchage": trancher, "resultats": resultats}, f, ensure_ascii=False, indent=1)
    conformes = sum(r["conforme"] for r in resultats)
    print(f"{conformes} demandes conformes sur {len(resultats)}")
    return 0 if conformes == len(resultats) else 1


if __name__ == "__main__":
    sys.exit(main())
