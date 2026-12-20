"""Les outils que le modèle (Qwen 4) appelle, et la commande de la porte d'entrée que chacun déclenche.

La même table existe côté Jarvis (`packages/core/src/cao/outils.ts`) ; un essai vérifie qu'elles sont d'accord.
"""
from __future__ import annotations

# nom de l'outil -> (commande, valeurs ajoutées d'office)
OUTILS = {
    "cao_catalogue": ("catalogue", {}),
    "cao_creer_piece": ("creer", {"borner": True}),
    "cao_lire_dimensions": ("lire_dimensions", {}),
    "cao_changer_dimension": ("changer_dimension", {}),
    "cao_changer_matiere": ("changer_matiere", {}),
    "cao_ajouter_element": ("ajouter_element", {}),
    "cao_deplacer_element": ("deplacer_element", {}),
    "cao_regler_element": ("regler_element", {}),
    "cao_retirer_element": ("retirer_element", {}),
    "cao_annuler": ("annuler", {}),
    "cao_retablir": ("retablir", {}),
    "cao_verifier_piece": ("verifier", {}),
    "cao_finaliser_piece": ("valider", {}),
}


def commande_pour(outil: str, arguments: dict | None) -> dict:
    if outil not in OUTILS:
        raise KeyError(f"Outil inconnu : {outil}")
    commande, fixes = OUTILS[outil]
    return {**(arguments or {}), **fixes, "commande": commande}
