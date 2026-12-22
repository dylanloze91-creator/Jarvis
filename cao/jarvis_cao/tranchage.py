"""Tranchage par OrcaSlicer en ligne de commande, avec les préréglages de Dylan (Ender 3 S1 Plus, Klipper).

Les préréglages d'OrcaSlicer sont LUS, jamais modifiés : on en écrit des copies aplaties dans le
dossier de travail (même méthode que l'atelier de Jarvis, `packages/core/src/atelier/orcaPresets.ts`).
Le tranchage tourne sur le processeur.
"""
from __future__ import annotations

import glob
import json
import os
import re
import subprocess


def trouver_orca() -> str | None:
    donne = os.environ.get("JARVIS_ORCA")
    if donne and os.path.isfile(donne):
        return donne
    for base in (os.environ.get("ProgramFiles", r"C:\Program Files"), os.environ.get("ProgramFiles(x86)", ""), os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs")):
        p = os.path.join(base, "OrcaSlicer", "orca-slicer.exe")
        if base and os.path.isfile(p):
            return p
    return None


def _lire_json(chemin: str) -> dict:
    with open(chemin, encoding="utf-8-sig") as f:
        return json.load(f)


def _aplatir(depart: dict, genre: str, index: dict) -> dict:
    chaine, courant, vus = [depart], depart, {depart.get("name")}
    while courant.get("inherits"):
        parent = index.get((genre, courant["inherits"]))
        if parent is None:
            raise RuntimeError(f"Préréglage OrcaSlicer parent introuvable : « {courant['inherits']} ».")
        if parent.get("name") in vus or len(chaine) > 20:
            raise RuntimeError("Les préréglages OrcaSlicer héritent en boucle.")
        vus.add(parent.get("name"))
        chaine.append(parent)
        courant = parent
    plat: dict = {}
    for p in reversed(chaine):
        plat.update(p)
    plat["type"], plat["from"] = genre, "User"
    plat["inherits"] = chaine[1].get("name", "") if len(chaine) > 1 else ""
    return plat


def preparer_presets(sortie: str, racine: str | None = None, changements: dict | None = None) -> dict:
    """Copies aplaties (machine, process, filament) des préréglages choisis dans OrcaSlicer.

    `changements` : réglages d'impression à changer DANS LA COPIE (par exemple couper les supports).
    """
    racine = racine or os.path.join(os.environ.get("APPDATA", ""), "OrcaSlicer")
    if not os.path.isdir(os.path.join(racine, "system")):
        raise RuntimeError(f"Préréglages d'OrcaSlicer introuvables ({racine}). Ouvre OrcaSlicer une fois et choisis ton imprimante.")
    index: dict = {}
    for genre in ("machine", "process", "filament"):
        for f in glob.glob(os.path.join(racine, "system", "*", genre, "**", "*.json"), recursive=True):
            try:
                j = _lire_json(f)
            except Exception:
                continue
            if j.get("name"):
                index.setdefault((genre, j["name"]), j)
    utilisateur: dict = {}
    for genre in ("machine", "process", "filament"):
        for f in glob.glob(os.path.join(racine, "user", "*", genre, "*.json")):
            try:
                j = _lire_json(f)
            except Exception:
                continue
            if j.get("name"):
                utilisateur[(genre, j["name"])] = j
    choisis = {}
    try:
        with open(os.path.join(racine, "OrcaSlicer.conf"), encoding="utf-8", errors="replace") as f:
            conf = f.read()
        presets = json.loads(conf[: conf.rindex("}") + 1]).get("presets", {})
        choisis = {"machine": presets.get("machine"), "process": presets.get("process"), "filament": (presets.get("filaments") or [presets.get("filament")])[0]}
    except Exception:
        pass

    def prendre(genre):
        nom = choisis.get(genre)
        j = utilisateur.get((genre, nom)) or index.get((genre, nom))
        if j is None:  # à défaut : le premier préréglage enregistré par l'utilisateur
            for (g, _), v in utilisateur.items():
                if g == genre:
                    j = v
                    break
        if j is None:
            raise RuntimeError(f"Aucun préréglage OrcaSlicer « {genre} » : ouvre OrcaSlicer et choisis ton imprimante une fois.")
        return _aplatir(j, genre, {**index, **utilisateur})

    machine, process, filament = prendre("machine"), prendre("process"), prendre("filament")
    for j in (process, filament):
        liste = j.get("compatible_printers")
        if isinstance(liste, list) and liste and machine["name"] not in liste:
            j["compatible_printers"] = liste + [machine["name"]]
    for k, v in (changements or {}).items():
        process[k] = v
    os.makedirs(sortie, exist_ok=True)
    chemins = {}
    for genre, j in (("machine", machine), ("process", process), ("filament", filament)):
        chemins[genre] = os.path.join(sortie, f"{genre}.json")
        with open(chemins[genre], "w", encoding="utf-8") as f:
            json.dump(j, f, ensure_ascii=False, indent=1)
    chemins["noms"] = {"machine": machine["name"], "process": process["name"], "filament": filament["name"]}
    chemins["supports_actifs"] = str(process.get("enable_support", "0")) == "1"
    return chemins


def _duree(texte: str) -> int | None:
    parties = re.findall(r"(\d+(?:\.\d+)?)\s*([dhms])", texte or "")
    if not parties:
        return None
    return int(round(sum(float(n) * {"d": 86400, "h": 3600, "m": 60, "s": 1}[u] for n, u in parties)))


def dire_duree(secondes: int | None) -> str:
    if secondes is None:
        return "durée inconnue"
    h, m = secondes // 3600, round(secondes % 3600 / 60)
    return f"{h} h {m:02d}" if h else f"{max(1, m)} min"


def lire_gcode(chemin: str) -> dict:
    """Ce qu'OrcaSlicer a écrit dans le G-code : temps, filament, supports réellement générés."""
    with open(chemin, encoding="utf-8", errors="replace") as f:
        texte = f.read()

    def valeur(cle):
        m = re.search(r"^;\s*" + re.escape(cle) + r"\s*[=:]\s*(.+?)\s*$", texte, re.M)
        return m.group(1) if m else None

    def nombre(t):
        try:
            return float(str(t).split(",")[0])
        except (TypeError, ValueError):
            return None
    supports = len(re.findall(r"^;\s*(?:TYPE|FEATURE):\s*Support", texte, re.M | re.I))
    ponts = len(re.findall(r"^;\s*(?:TYPE|FEATURE):\s*(?:Bridge|Overhang)", texte, re.M | re.I))
    d = _duree(valeur("estimated printing time (normal mode)") or valeur("total estimated time") or "")
    return {"duree_s": d, "duree": dire_duree(d), "filament_g": nombre(valeur("total filament used [g]") or valeur("filament used [g]")),
            "filament_mm": nombre(valeur("filament used [mm]")), "couches": nombre(valeur("total layer number") or valeur("total layers count")),
            "supports_generes": supports > 0, "zones_support": supports, "zones_pont_ou_surplomb": ponts}


def trancher(stl: str, sortie: str, presets: dict, orca: str | None = None, delai_s: int = 600) -> dict:
    """Tranche le STL. Rend {ok, gcode, infos, message}."""
    orca = orca or trouver_orca()
    if not orca:
        return {"ok": False, "gcode": None, "infos": None, "message": "OrcaSlicer est introuvable sur ce PC."}
    os.makedirs(sortie, exist_ok=True)
    for f in glob.glob(os.path.join(sortie, "*.gcode")):
        os.remove(f)
    argv = [orca, stl, "--load-settings", f"{presets['machine']};{presets['process']}", "--load-filaments", presets["filament"],
            "--arrange", "1", "--orient", "0", "--slice", "0", "--outputdir", sortie]
    try:
        r = subprocess.run(argv, capture_output=True, text=True, timeout=delai_s, errors="replace")
    except subprocess.TimeoutExpired:
        return {"ok": False, "gcode": None, "infos": None, "message": "OrcaSlicer a mis trop longtemps."}
    gcodes = sorted(glob.glob(os.path.join(sortie, "*.gcode")))
    if not gcodes:
        fin = (r.stdout + r.stderr).strip().splitlines()[-3:]
        return {"ok": False, "gcode": None, "infos": None, "message": "OrcaSlicer n'a pas pu trancher la pièce. " + " ".join(fin)[:300]}
    return {"ok": True, "gcode": gcodes[0], "infos": lire_gcode(gcodes[0]), "message": "tranché"}
