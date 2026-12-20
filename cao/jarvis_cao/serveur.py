"""Service au long cours : une commande JSON par ligne sur l'entrée, une réponse JSON par ligne sur la sortie.

    "<python de FreeCAD>" -m jarvis_cao.serveur

FreeCAD reste chargé : un changement de dimension revient avec son aperçu en bien moins d'une seconde.
Une ligne `{"commande": "quitter"}` (ou la fin de l'entrée) arrête le service.
Un champ `ref` dans la commande est recopié dans la réponse (pour apparier question et réponse).
"""
from __future__ import annotations

import io
import json
import sys


def servir(entree=None, sortie=None) -> None:
    entree = entree or io.TextIOWrapper(sys.stdin.buffer, encoding="utf-8")
    sortie = sortie or io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", newline="\n")
    vrai_stdout, sys.stdout = sys.stdout, sys.stderr     # rien d'autre que nos réponses sur la sortie
    try:
        from .interface import Session
        session = Session()
        sortie.write(json.dumps({"ok": True, "pret": True, "commandes": Session.commandes()}, ensure_ascii=False) + "\n")
        sortie.flush()
        for ligne in entree:
            ligne = ligne.strip()
            if not ligne:
                continue
            try:
                commande = json.loads(ligne)
            except json.JSONDecodeError as e:
                reponse = {"ok": False, "raison": f"Ligne illisible (JSON attendu) : {e}"}
            else:
                if isinstance(commande, dict) and commande.get("commande") == "quitter":
                    break
                reponse = session.appeler(commande) if isinstance(commande, dict) else {"ok": False, "raison": "Une commande est un objet JSON."}
                if isinstance(commande, dict) and "ref" in commande:
                    reponse["ref"] = commande["ref"]
            sortie.write(json.dumps(reponse, ensure_ascii=False, default=str) + "\n")
            sortie.flush()
    finally:
        sys.stdout = vrai_stdout


if __name__ == "__main__":
    servir()
