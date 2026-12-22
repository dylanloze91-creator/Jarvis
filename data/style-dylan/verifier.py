"""Contrôle du recueil de phrases « style Dylan » (format, outils connus, doublons, nombre).

    python data/style-dylan/verifier.py                 # tout le recueil (au moins 500 phrases)
    python data/style-dylan/verifier.py rover.jsonl 60  # un seul fichier, au moins 60 phrases
"""
import glob
import json
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
CATEGORIES = ["maison_musique", "pc_fichiers", "developpement", "modelisation_3d_impression", "drivers_ink", "rover", "questions_generales", "plusieurs_etapes"]
OUTILS_EXISTANTS = """spotify_play spotify_pause spotify_resume spotify_next spotify_previous spotify_set_volume spotify_set_shuffle spotify_transfer spotify_current_track
get_system_info list_processes get_active_window get_system_errors search_files read_file create_folder move_file copy_file delete_file open_application close_application
take_screenshot run_command get_current_time web_search web_research fetch_page youtube_transcript get_stock_quote remember_jarvis search_jarvis_memory
set_jarvis_personalization add_jarvis_personalization_rule get_jarvis_personalization search_documents index_folder google_gmail_search google_gmail_read google_gmail_draft
google_gmail_send google_calendar_list google_calendar_create google_drive_search google_docs_create google_sheets_read google_sheets_append generer_image images_etat
proposer_mission rover_status rover_move rover_turn rover_stop rover_emergency_stop rover_release_emergency siteblock_start_focus siteblock_stop_focus siteblock_get_status""".split()
OUTILS_3D = """cao_catalogue cao_creer_piece cao_lire_dimensions cao_changer_dimension cao_changer_matiere cao_ajouter_element cao_deplacer_element cao_regler_element
cao_retirer_element cao_annuler cao_retablir cao_verifier_piece cao_finaliser_piece""".split()
OUTILS_PREVUS = "imprimante_etat imprimante_lancer imprimante_pause imprimante_annuler imprimante_temperature rappel_creer".split()
OUTILS = set(OUTILS_EXISTANTS + OUTILS_3D + OUTILS_PREVUS + ["aucun"])
CHAMPS = {"id", "categorie", "phrase", "mal_transcrite", "intention", "outil", "parametres", "source"}


def cle(texte: str) -> str:
    return re.sub(r"[^a-z0-9àâäçéèêëîïôöùûüÿœ]+", " ", texte.lower()).strip()


def lire(chemin: str) -> tuple[list[dict], list[str]]:
    lignes, erreurs = [], []
    with open(chemin, encoding="utf-8") as f:
        for n, brut in enumerate(f, 1):
            if not brut.strip():
                continue
            try:
                j = json.loads(brut)
            except json.JSONDecodeError as e:
                erreurs.append(f"{os.path.basename(chemin)}:{n} JSON illisible ({e})")
                continue
            ou = f"{os.path.basename(chemin)}:{n} ({j.get('id')})"
            manque = CHAMPS - set(j)
            if manque:
                erreurs.append(f"{ou} champs absents : {sorted(manque)}")
                continue
            if j["categorie"] not in CATEGORIES:
                erreurs.append(f"{ou} catégorie inconnue : {j['categorie']}")
            if j["outil"] not in OUTILS:
                erreurs.append(f"{ou} outil inconnu : {j['outil']}")
            if not isinstance(j["parametres"], dict):
                erreurs.append(f"{ou} parametres doit être un objet")
            if not re.fullmatch(r"[a-z0-9_]+", str(j["intention"])):
                erreurs.append(f"{ou} intention pas en snake_case : {j['intention']}")
            if len(str(j["phrase"]).split()) < 2 or not str(j["mal_transcrite"]).strip():
                erreurs.append(f"{ou} phrase ou version mal transcrite vide")
            if cle(j["phrase"]) == cle(j["mal_transcrite"]):
                erreurs.append(f"{ou} la version mal transcrite est identique à la phrase")
            if "etapes" in j:
                if j["categorie"] != "plusieurs_etapes" or not isinstance(j["etapes"], list) or not 2 <= len(j["etapes"]) <= 4:
                    erreurs.append(f"{ou} etapes : 2 à 4 étapes, catégorie plusieurs_etapes seulement")
                else:
                    for e in j["etapes"]:
                        if not isinstance(e, dict) or e.get("outil") not in OUTILS - {"aucun"} or not isinstance(e.get("parametres"), dict):
                            erreurs.append(f"{ou} étape mal écrite : {e}")
                    if j["etapes"] and isinstance(j["etapes"][0], dict) and j["etapes"][0].get("outil") != j["outil"]:
                        erreurs.append(f"{ou} outil doit être celui de la première étape")
            elif j["categorie"] == "plusieurs_etapes":
                erreurs.append(f"{ou} il manque etapes")
            lignes.append(j)
    return lignes, erreurs


def main() -> int:
    fichiers = [os.path.join(ICI, sys.argv[1])] if len(sys.argv) > 1 else sorted(glob.glob(os.path.join(ICI, "*.jsonl")))
    minimum = int(sys.argv[2]) if len(sys.argv) > 2 else 500
    toutes, erreurs = [], []
    for f in fichiers:
        lignes, e = lire(f)
        toutes += lignes
        erreurs += e
    vus, ids = {}, set()
    for j in toutes:
        k = cle(j["phrase"])
        if k in vus:
            erreurs.append(f"doublon : {j['id']} et {vus[k]}")
        vus[k] = j["id"]
        if j["id"] in ids:
            erreurs.append(f"id en double : {j['id']}")
        ids.add(j["id"])
    if len(toutes) < minimum:
        erreurs.append(f"{len(toutes)} phrases, il en faut au moins {minimum}")
    par_categorie = {}
    for j in toutes:
        par_categorie[j["categorie"]] = par_categorie.get(j["categorie"], 0) + 1
    for e in erreurs[:60]:
        print("ERREUR", e)
    print(f"{len(toutes)} phrases, {len({j['intention'] for j in toutes})} intentions, {len({j['outil'] for j in toutes})} outils ; par catégorie : {par_categorie}")
    print("OK" if not erreurs else f"{len(erreurs)} erreur(s)")
    return 0 if not erreurs else 1


if __name__ == "__main__":
    sys.exit(main())
