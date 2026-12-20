"""Sorties : STEP et STL (version finale), glTF binaire (aperçu rapide), image PNG (aperçu).

Rien ici n'utilise la carte graphique : l'image est dessinée par matplotlib sur le processeur.
"""
from __future__ import annotations

import json
import os
import struct

import numpy as np

from .freecad_env import preparer

preparer()
import Mesh  # noqa: E402
import MeshPart  # noqa: E402
import Part  # noqa: E402


def triangles(forme, finesse: float = 0.1) -> np.ndarray:
    """Triangles (n, 3, 3) de la forme, en mm. `finesse` = écart maximal à la vraie surface."""
    points, faces = forme.tessellate(finesse)
    if not faces:
        return np.zeros((0, 3, 3), dtype=np.float32)
    p = np.array([(v.x, v.y, v.z) for v in points], dtype=np.float64)
    return p[np.array(faces, dtype=np.int64)].astype(np.float32)


def ecrire_step(forme, chemin: str) -> str:
    forme.exportStep(chemin)
    return chemin


def maillage(forme, finesse: float = 0.05):
    return MeshPart.meshFromShape(Shape=forme, LinearDeflection=finesse, AngularDeflection=0.35, Relative=False)


def ecrire_stl(forme, chemin: str, finesse: float = 0.05):
    """Écrit le STL (binaire) et rend le maillage FreeCAD (pour les contrôles)."""
    m = maillage(forme, finesse)
    m.write(chemin)
    return m


def normales(tri: np.ndarray) -> np.ndarray:
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    longueur = np.linalg.norm(n, axis=1, keepdims=True)
    return n / np.where(longueur > 1e-12, longueur, 1.0)


def ecrire_glb(corps: dict, chemin: str, finesse: float = 0.4, couleurs: dict | None = None) -> dict:
    """Aperçu rapide en glTF binaire (.glb). Un maillage par corps, facettes à plat.

    glTF est en mètres, Y vers le haut : (x, y, z) mm -> (x, z, -y) / 1000. Les cotes en mm sont dans `extras`.
    """
    morceaux, vues, accesseurs, mailles, noeuds, materiaux = [], [], [], [], [], []
    decalage = 0
    total = 0
    palette = [(0.20, 0.62, 0.86, 1.0), (0.93, 0.60, 0.22, 1.0), (0.45, 0.76, 0.42, 1.0)]
    for i, (nom, forme) in enumerate(corps.items()):
        tri = triangles(forme, finesse)
        if len(tri) == 0:
            continue
        n = np.repeat(normales(tri), 3, axis=0)
        p = tri.reshape(-1, 3)
        pos = np.stack([p[:, 0], p[:, 2], -p[:, 1]], axis=1).astype(np.float32) / 1000.0
        nor = np.stack([n[:, 0], n[:, 2], -n[:, 1]], axis=1).astype(np.float32)
        for donnees in (pos, nor):
            brut = donnees.tobytes()
            vues.append({"buffer": 0, "byteOffset": decalage, "byteLength": len(brut), "target": 34962})
            morceaux.append(brut)
            decalage += len(brut)
        a = len(accesseurs)
        accesseurs.append({"bufferView": len(vues) - 2, "componentType": 5126, "count": len(pos), "type": "VEC3",
                           "min": [float(x) for x in pos.min(axis=0)], "max": [float(x) for x in pos.max(axis=0)]})
        accesseurs.append({"bufferView": len(vues) - 1, "componentType": 5126, "count": len(nor), "type": "VEC3"})
        c = (couleurs or {}).get(nom) or palette[i % len(palette)]
        materiaux.append({"name": nom, "pbrMetallicRoughness": {"baseColorFactor": list(c), "metallicFactor": 0.0, "roughnessFactor": 0.8}})
        mailles.append({"name": nom, "primitives": [{"attributes": {"POSITION": a, "NORMAL": a + 1}, "material": len(materiaux) - 1, "mode": 4}]})
        noeuds.append({"name": nom, "mesh": len(mailles) - 1})
        total += len(tri)
    binaire = b"".join(morceaux)
    binaire += b"\x00" * ((4 - len(binaire) % 4) % 4)
    boite = Part.makeCompound(list(corps.values())).BoundBox
    doc = {"asset": {"version": "2.0", "generator": "jarvis_cao"}, "scene": 0, "scenes": [{"nodes": list(range(len(noeuds)))}],
           "nodes": noeuds, "meshes": mailles, "materials": materiaux, "accessors": accesseurs, "bufferViews": vues,
           "buffers": [{"byteLength": len(binaire)}],
           "extras": {"unite_origine": "mm", "taille_mm": [round(boite.XLength, 3), round(boite.YLength, 3), round(boite.ZLength, 3)]}}
    texte = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    texte += b" " * ((4 - len(texte) % 4) % 4)
    with open(chemin, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(texte) + 8 + len(binaire)))
        f.write(struct.pack("<I4s", len(texte), b"JSON"))
        f.write(texte)
        f.write(struct.pack("<I4s", len(binaire), b"BIN\x00"))
        f.write(binaire)
    return {"glb": chemin, "triangles": total, "octets": os.path.getsize(chemin)}


def ecrire_png(corps: dict, chemin: str, taille_px: int = 640, finesse: float = 0.15, titre: str | None = None) -> str:
    """Image d'aperçu en trois quarts, dessinée sur le processeur (petit moteur à tampon de profondeur)."""
    from PIL import Image, ImageDraw

    S = taille_px * 2                                  # dessiné en double puis réduit : bords lissés
    palette = [(0.20, 0.62, 0.86), (0.93, 0.60, 0.22), (0.45, 0.76, 0.42)]
    az, el = np.radians(32.0), np.radians(28.0)
    # Repère de la vue : d = vers l'œil, r = droite de l'image, h = haut de l'image
    d = np.array([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)])
    r = np.cross(np.array([0.0, 0.0, 1.0]), d)
    r /= np.linalg.norm(r)
    h = np.cross(d, r)
    lumiere = np.array([-0.30, -0.45, 0.84])
    lots = []
    for i, forme in enumerate(corps.values()):
        tri = triangles(forme, finesse).astype(np.float64)
        if len(tri):
            lots.append((tri, np.array(palette[i % len(palette)])))
    image = np.full((S, S, 3), 255, dtype=np.uint8)
    if lots:
        pts = np.concatenate([t.reshape(-1, 3) for t, _ in lots])
        pr, ph = pts @ r, pts @ h
        cr, ch = (pr.min() + pr.max()) / 2, (ph.min() + ph.max()) / 2
        echelle = S * 0.86 / max(pr.max() - pr.min(), ph.max() - ph.min(), 1e-6)
        prof = np.full((S, S), -np.inf)
        for tri, couleur in lots:
            n = normales(tri.astype(np.float32)).astype(np.float64)
            eclat = 0.38 + 0.62 * np.clip(n @ lumiere, 0, 1)
            X = (tri @ r - cr) * echelle + S / 2
            Y = S / 2 - (tri @ h - ch) * echelle
            Z = tri @ d
            for k in np.flatnonzero(n @ d > 1e-6):     # seulement les faces tournées vers l'œil
                x, y, z = X[k], Y[k], Z[k]
                x0, x1 = max(int(np.floor(x.min())), 0), min(int(np.ceil(x.max())), S - 1)
                y0, y1 = max(int(np.floor(y.min())), 0), min(int(np.ceil(y.max())), S - 1)
                if x1 < x0 or y1 < y0:
                    continue
                aire = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
                if abs(aire) < 1e-9:
                    continue
                gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
                w0 = ((x[1] - gx) * (y[2] - gy) - (x[2] - gx) * (y[1] - gy)) / aire
                w1 = ((x[2] - gx) * (y[0] - gy) - (x[0] - gx) * (y[2] - gy)) / aire
                w2 = 1.0 - w0 - w1
                zz = w0 * z[0] + w1 * z[1] + w2 * z[2]
                zone = prof[y0:y1 + 1, x0:x1 + 1]
                dedans = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4) & (zz > zone)
                zone[dedans] = zz[dedans]
                image[y0:y1 + 1, x0:x1 + 1][dedans] = np.clip(couleur * eclat[k] * 255, 0, 255).astype(np.uint8)
        # contours : là où la profondeur saute, un trait sombre (lisible même pour une pièce d'une seule couleur)
        fond = ~np.isfinite(prof)
        p2 = np.where(fond, prof[~fond].min() - 50 if (~fond).any() else 0, prof)
        saut = np.zeros_like(fond)
        seuil = 0.6
        saut[1:, :] |= np.abs(p2[1:, :] - p2[:-1, :]) > seuil
        saut[:, 1:] |= np.abs(p2[:, 1:] - p2[:, :-1]) > seuil
        saut[:-1, :] |= saut[1:, :]
        saut[:, :-1] |= saut[:, 1:]
        image[saut] = (image[saut] * 0.35).astype(np.uint8)
    img = Image.fromarray(image).resize((taille_px, taille_px), Image.LANCZOS)
    if titre:
        ImageDraw.Draw(img).text((taille_px / 2, taille_px - 18), titre, fill=(60, 60, 60), anchor="mm")
    img.save(chemin)
    return chemin
