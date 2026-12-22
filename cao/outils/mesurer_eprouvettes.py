"""Mesure le jeu réel des queues d'aronde dans les fichiers STL des éprouvettes du rover V3.7.

    python cao/outils/mesurer_eprouvettes.py [dossier des éprouvettes]

Sert à recouper les valeurs de config/tolerances.json (lues dans la macro) par une mesure dans
les fichiers imprimés. Ne demande que numpy. Méthode : on coupe le mâle et la femelle à mi-hauteur,
on mesure la largeur du tenon et de chaque mortaise à plusieurs profondeurs ; l'écart de largeur
donne le jeu par face, la variation de largeur donne l'angle, la fin du tenon et des mortaises
donne le jeu en profondeur.
"""
import json
import math
import os
import sys

import numpy as np

DOSSIER = r"C:\Users\dylan\OneDrive\Bureau\rover\Jarvis_Rover_V3.7_Impression\stl\1_eprouvettes"
RECUL = 0.2          # JonctionJeu : chaque face de jonction est reculée de 0,2 par rapport au plan nominal
Y_PLAN_MALE = 10.0   # dans le fichier du mâle, le plan de jonction nominal est à y = 10
Z_COUPE = 10.037


def lire_stl(chemin):
    d = np.fromfile(chemin, dtype=np.uint8)
    n = int(np.frombuffer(d[80:84].tobytes(), dtype="<u4")[0])
    rec = np.frombuffer(d[84:84 + 50 * n].tobytes(), dtype=np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]))
    return rec["v"].astype(np.float64)


def coupe(tri, z):
    segments = []
    zs = tri[:, :, 2]
    for t in tri[(zs.min(1) < z) & (zs.max(1) > z)]:
        pts = [p + (q - p) * (z - p[2]) / (q[2] - p[2]) for p, q in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])) if (p[2] - z) * (q[2] - z) < 0]
        if len(pts) == 2:
            segments.append((pts[0][:2], pts[1][:2]))
    return segments


def traversees(segments, y):
    return sorted(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) for p, q in segments if (p[1] - y) * (q[1] - y) < 0)


def fin(segments, x, y0, y1, plein):
    """Profondeur y où la matière commence (mortaise) ou finit (tenon) sur la verticale x."""
    for y in np.arange(y0 + 0.0013, y1, 0.005):   # décalé : les sommets du maillage sont sur des cotes rondes
        xs = traversees(segments, y)
        dedans = any(a < x < b for a, b in zip(xs[::2], xs[1::2]))
        if dedans == plein:
            return float(y)
    return None


def main() -> int:
    dossier = sys.argv[1] if len(sys.argv) > 1 else DOSSIER
    male = coupe(lire_stl(os.path.join(dossier, "Eprouvette_aronde_male.stl")), Z_COUPE)
    femelle = coupe(lire_stl(os.path.join(dossier, "Eprouvette_aronde_femelle.stl")), Z_COUPE)

    def largeur_tenon(v):
        xs = traversees(male, Y_PLAN_MALE + v)
        return xs[-1] - xs[0]
    pente = (largeur_tenon(4.513) - largeur_tenon(1.513)) / 2 / 3.0
    angle = math.degrees(math.atan(pente))
    profondeur_tenon = fin(male, 11.0, Y_PLAN_MALE + 3, Y_PLAN_MALE + 9, plein=False) - Y_PLAN_MALE
    resultat = {"angle_flanc_deg": round(angle, 2), "largeur_col_mm": round(largeur_tenon(0.013) - 2 * pente * 0.013, 2),
                "profondeur_tenon_mm": round(profondeur_tenon, 2), "mortaises": []}
    v = 2.713
    xs = traversees(femelle, v - RECUL)          # dans le fichier de la femelle, y = 0 est la face reculée
    creux = list(zip(xs[1:-1:2], xs[2:-1:2]))     # les vides entre deux pleins
    for k, (a, b) in enumerate(creux, 1):
        jeu = ((b - a) - largeur_tenon(v)) / 2 / math.sqrt(1 + pente ** 2)
        fond = fin(femelle, (a + b) / 2, 3.0, 9.0, plein=True) + RECUL
        resultat["mortaises"].append({"numero": k, "jeu_par_face_mm": round(jeu, 3), "jeu_profondeur_mm": round(fond - profondeur_tenon, 2)})
    print(json.dumps(resultat, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
