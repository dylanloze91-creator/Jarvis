"""Essais du moteur CAO. À lancer avec le Python de FreeCAD :

    "<FreeCAD>/bin/python.exe" -m unittest discover -s cao/tests -t cao

Aucun modèle d'IA, aucune carte graphique : la réponse du modèle est simulée (demandes_dylan.json).
"""
import json
import os
import struct
import tempfile
import unittest

from jarvis_cao import export, tranchage, verification
from jarvis_cao.boucle import boucle_complete
from jarvis_cao.elements import ELEMENTS
from jarvis_cao.interface import Session
from jarvis_cao.modele import construire
from jarvis_cao.outils import OUTILS, commande_pour
from jarvis_cao.parametres import ErreurPiece
from jarvis_cao.pieces import GABARITS
from jarvis_cao.tolerances import MATIERES, Tolerances

TOL = Tolerances.charger()
ICI = os.path.dirname(os.path.abspath(__file__))


def controle(v, nom):
    return next(x for x in v["controles"] if x["nom"] == nom)


class Reglages(unittest.TestCase):
    def test_valeurs_des_bacs_v37(self):
        self.assertEqual(TOL.v("queue_aronde.jeu_par_face"), 0.3)
        self.assertEqual(TOL.v("jonction.recul_par_face"), 0.2)
        self.assertAlmostEqual(TOL.v("queue_aronde.angle_flanc_deg"), 30.26, places=2)
        self.assertEqual(TOL.plateau, (300.0, 300.0, 300.0))

    def test_une_colonne_par_matiere_et_une_source_partout(self):
        for cle, fiche in TOL.donnees["valeurs"].items():
            for m in MATIERES:
                self.assertIn(m, fiche, f"{cle} : colonne {m} absente")
            self.assertTrue(fiche.get("source"), f"{cle} : source absente")

    def test_asa_et_pacf_sont_signales_comme_recopies(self):
        self.assertFalse(TOL.provisoire("PETG"))
        self.assertTrue(TOL.provisoire("ASA"))
        self.assertTrue(TOL.provisoire("pa-cf"))
        with self.assertRaises(ValueError):
            TOL.matiere("bois")


class Bibliotheque(unittest.TestCase):
    def test_chaque_piece_de_base_est_bonne_a_imprimer(self):
        for nom in GABARITS:
            with self.subTest(nom):
                v = verification.verifier(construire({"gabarit": nom}, TOL), TOL)
                self.assertTrue(v["ok"], v["problemes"])

    def test_chaque_dimension_a_un_nom_un_minimum_et_un_maximum(self):
        for fiche in list(GABARITS.values()) + list(ELEMENTS.values()):
            for p in fiche.params:
                self.assertLess(p.mini, p.maxi, f"{fiche.nom}.{p.nom}")
                self.assertTrue(p.mini <= p.defaut <= p.maxi, f"{fiche.nom}.{p.nom}")
                self.assertRegex(p.nom, r"^[a-z_]+$")

    def test_chaque_element_se_soude_ou_creuse_proprement(self):
        base = construire({"gabarit": "bloc"}, TOL).corps["bloc"].Volume
        for nom, el in ELEMENTS.items():
            with self.subTest(nom):
                c = construire({"gabarit": "bloc", "elements": [{"type": nom}]}, TOL)
                forme = c.corps["bloc"]
                self.assertEqual(len(forme.Solids), 1)
                self.assertTrue(forme.isValid())
                if nom == "attache_femelle":
                    self.assertNotAlmostEqual(forme.Volume, base, delta=1)
                elif el.creuse:
                    self.assertLess(forme.Volume, base - 1)
                else:
                    self.assertGreater(forme.Volume, base + 1)
                self.assertIn("base", c.poses[c.description["elements"][0]["id"]]["accroches"])

    def test_dimension_hors_limites_refusee_ou_bornee(self):
        with self.assertRaises(ErreurPiece):
            construire({"gabarit": "plaque", "parametres": {"longueur": 5000}}, TOL)
        c = construire({"gabarit": "plaque", "parametres": {"longueur": 5000}}, TOL, borner=True)
        self.assertEqual(c.description["parametres"]["longueur"], 300)
        self.assertTrue(c.remarques)
        with self.assertRaises(ErreurPiece):
            construire({"gabarit": "plaque", "parametres": {"longeur": 50}}, TOL)

    def test_element_dans_le_vide_refuse(self):
        with self.assertRaises(ErreurPiece):   # au milieu du trou de l'entretoise : pas de matière
            construire({"gabarit": "entretoise", "elements": [{"type": "cylindre", "face": "dessus", "position": [0, 0], "parametres": {"diametre": 2}}]}, TOL)
        with self.assertRaises(ErreurPiece):
            construire({"gabarit": "bloc", "elements": [{"type": "trou", "face": "dessus", "position": [500, 0]}]}, TOL)


class Verification(unittest.TestCase):
    def test_jeu_mesure_entre_male_et_femelle(self):
        for m in MATIERES:
            v = verification.verifier(construire({"gabarit": "attache_male_femelle", "matiere": m}, TOL), TOL)
            mesure = controle(v, "emboitements")["mesures"][0]
            self.assertAlmostEqual(mesure["mesure_mm"], TOL.v("queue_aronde.jeu_par_face", m), places=2)
            self.assertTrue(v["ok"])
            self.assertEqual(bool(v["avertissements"]), m != "PETG")

    def test_jeu_du_couvercle(self):
        v = verification.verifier(construire({"gabarit": "boite_couvercle"}, TOL), TOL)
        self.assertAlmostEqual(controle(v, "emboitements")["mesures"][0]["mesure_mm"], 0.3, places=2)

    def test_jeu_demande_hors_reference_refuse(self):
        for d in ({"gabarit": "attache_male_femelle", "jeu": 0.1},
                  {"gabarit": "bloc", "elements": [{"type": "attache_male", "face": "droite", "parametres": {"jeu": 0.5}}]},
                  {"gabarit": "boite_couvercle", "parametres": {"jeu_par_face": 0.05}}):
            v = verification.verifier(construire(d, TOL), TOL)
            self.assertFalse(v["ok"])
            self.assertIn("REFUSÉ", " ".join(v["problemes"]))
        v = verification.verifier(construire({"gabarit": "attache_male_femelle", "jeu": 0.3}, TOL), TOL)
        self.assertTrue(v["ok"])

    def test_reglage_modifie_dans_le_fichier_suivi_par_les_pieces(self):
        donnees = json.loads(json.dumps(TOL.donnees))
        donnees["valeurs"]["queue_aronde.jeu_par_face"]["PETG"] = 0.4
        donnees["valeurs"]["queue_aronde.jeu_profondeur"]["PETG"] = 0.4
        autre = Tolerances(donnees, "essai")
        v = verification.verifier(construire({"gabarit": "attache_male_femelle"}, autre), autre)
        self.assertAlmostEqual(controle(v, "emboitements")["mesures"][0]["mesure_mm"], 0.4, places=2)
        # la même pièce, jugée avec les vrais réglages, est refusée
        self.assertFalse(verification.verifier(construire({"gabarit": "attache_male_femelle"}, autre), TOL)["ok"])

    def test_trop_grand_pour_le_plateau(self):
        v = verification.verifier(construire({"gabarit": "bloc", "parametres": {"longueur": 300, "largeur": 300, "hauteur": 5},
                                              "elements": [{"type": "patte_fixation", "face": "droite"}]}, TOL), TOL)
        self.assertFalse(controle(v, "plateau")["ok"])
        self.assertFalse(v["ok"])

    def test_epaisseur_mesuree_dans_la_matiere(self):
        tri = export.triangles(construire({"gabarit": "plaque", "parametres": {"epaisseur": 2}}, TOL).corps["plaque"])
        self.assertAlmostEqual(verification.epaisseur_mesuree(tri)["mini"], 2.0, places=1)
        import Part
        import FreeCAD
        feuille = export.triangles(Part.makeBox(40, 40, 0.4, FreeCAD.Vector(0, 0, 0)))
        self.assertGreater(verification.epaisseur_mesuree(feuille)["part_fine"], 0.5)

    def test_surplomb_vu(self):
        c = construire({"gabarit": "bloc", "elements": [{"type": "bloc", "face": "droite", "position": [0, 0], "parametres": {"largeur": 8}}]}, TOL)
        v = verification.verifier(c, TOL)
        self.assertFalse(controle(v, "surplombs")["ok"])
        self.assertTrue(v["ok"])     # pas bloquant : la boucle tournera la pièce ou mettra des supports


class Sorties(unittest.TestCase):
    def test_step_stl_glb_png(self):
        c = construire({"gabarit": "boite_couvercle"}, TOL)
        with tempfile.TemporaryDirectory() as d:
            export.ecrire_step(c.assemblee(), os.path.join(d, "p.step"))
            m = export.ecrire_stl(c.assemblee(), os.path.join(d, "p.stl"))
            r = export.ecrire_glb(c.corps, os.path.join(d, "p.glb"))
            export.ecrire_png(c.corps, os.path.join(d, "p.png"), taille_px=160)
            self.assertIn("ISO-10303-21", open(os.path.join(d, "p.step"), encoding="latin-1").read(200))
            self.assertGreater(m.CountFacets, 100)
            with open(os.path.join(d, "p.glb"), "rb") as f:
                magie, version, longueur = struct.unpack("<4sII", f.read(12))
                taille_json, genre = struct.unpack("<I4s", f.read(8))
                doc = json.loads(f.read(taille_json))
            self.assertEqual((magie, version, genre), (b"glTF", 2, b"JSON"))
            self.assertEqual(longueur, os.path.getsize(os.path.join(d, "p.glb")))
            self.assertEqual(len(doc["meshes"]), 2)
            self.assertEqual(doc["extras"]["taille_mm"], c.taille())
            self.assertGreater(r["triangles"], 100)
            self.assertEqual(open(os.path.join(d, "p.png"), "rb").read(4), b"\x89PNG")


class PorteDEntree(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = Session(racine=self.tmp.name, tolerances=TOL)

    def tearDown(self):
        self.tmp.cleanup()

    def ok(self, commande):
        r = self.s.appeler(commande)
        self.assertTrue(r["ok"], r.get("raison"))
        return r

    def test_patte_sur_une_boite_ajouter_deplacer_regler_retirer(self):
        """L'essai demandé : ajoute une patte de fixation sur une boîte, déplace-la, change sa taille, retire-la."""
        depart = self.ok({"commande": "creer", "gabarit": "boite_couvercle"})["piece"]
        r = self.ok({"commande": "ajouter_element", "type": "patte_fixation", "face": "droite"})
        ident = r["id"]
        self.assertEqual(len(r["piece"]["elements"]), 1)
        self.assertGreater(r["piece"]["taille_piece_mm"][0], depart["taille_piece_mm"][0] + 10)
        trou = r["piece"]["elements"][0]["accroches"]["trou"]
        r = self.ok({"commande": "deplacer_element", "id": ident, "position": [12, "bas"]})
        self.assertAlmostEqual(r["piece"]["elements"][0]["accroches"]["trou"][1], trou[1] + 12, places=2)
        r = self.ok({"commande": "regler_element", "id": ident, "parametres": {"longueur": 30, "largeur": 24}})
        self.assertAlmostEqual(r["piece"]["taille_piece_mm"][0], depart["taille_piece_mm"][0] + 30, places=1)
        self.assertTrue(self.ok({"commande": "verifier"})["valide"])        # la pièce reste imprimable
        r = self.ok({"commande": "deplacer_element", "id": ident, "face": "gauche"})
        self.assertEqual(r["piece"]["elements"][0]["face"], "gauche")
        r = self.ok({"commande": "retirer_element", "id": ident})
        self.assertEqual(r["piece"]["elements"], [])
        self.assertEqual(r["piece"]["taille_piece_mm"], depart["taille_piece_mm"])
        self.assertEqual(self.ok({"commande": "annuler"})["piece"]["elements"][0]["face"], "gauche")

    def test_geste_largeur_plus_10_vingt_fois(self):
        """Le geste simulé de Holodesk : « largeur + 10 mm » envoyé 20 fois de suite."""
        r = self.ok({"commande": "creer", "gabarit": "boite_couvercle", "parametres": {"largeur": 50}})
        durees, largeurs = [], []
        for _ in range(20):
            r = self.ok({"commande": "changer_dimension", "nom": "largeur", "delta": 10})
            piece = r["piece"]
            largeur = next(d["valeur"] for d in piece["dimensions"] if d["nom"] == "largeur")
            largeurs.append(largeur)
            if not r.get("inchangee"):
                durees.append(r["apercu"]["ms_total"])
                # l'aperçu suit : le fichier glTF dit la même taille que la pièce
                with open(r["apercu"]["glb"], "rb") as f:
                    f.read(12)
                    n, _ = struct.unpack("<I4s", f.read(8))
                    self.assertEqual(json.loads(f.read(n))["extras"]["taille_mm"], piece["taille_plateau_mm"])
                self.assertEqual(piece["taille_piece_mm"][1], largeur)
        self.assertEqual(largeurs[:5], [60, 70, 80, 90, 100])
        self.assertEqual(largeurs[-1], 250)
        self.assertLess(max(durees), 1000, f"aperçu trop lent : {max(durees)} ms")
        self.assertTrue(self.ok({"commande": "verifier"})["valide"])
        # et au-delà de la limite : la pièce s'arrête au maximum et le dit, elle ne casse pas
        for _ in range(8):
            r = self.ok({"commande": "changer_dimension", "nom": "largeur", "delta": 10})
        self.assertEqual(next(d["valeur"] for d in r["piece"]["dimensions"] if d["nom"] == "largeur"), 300)
        self.assertTrue(r["bornee"])
        self.assertTrue(self.ok({"commande": "verifier"})["valide"])

    def test_historique_annuler_retablir_revenir(self):
        self.ok({"commande": "creer", "gabarit": "plaque"})
        self.ok({"commande": "changer_dimension", "nom": "longueur", "valeur": 100})
        self.ok({"commande": "changer_dimension", "nom": "longueur", "valeur": 150})
        self.assertEqual(self.ok({"commande": "annuler"})["piece"]["dimensions"][0]["valeur"], 100)
        self.assertEqual(self.ok({"commande": "annuler"})["piece"]["dimensions"][0]["valeur"], 60)
        self.assertFalse(self.s.appeler({"commande": "annuler"})["ok"])
        self.assertEqual(self.ok({"commande": "retablir"})["piece"]["dimensions"][0]["valeur"], 100)
        self.ok({"commande": "changer_dimension", "nom": "largeur", "valeur": 80})     # une nouvelle branche efface « rétablir »
        self.assertFalse(self.s.appeler({"commande": "retablir"})["ok"])
        h = self.ok({"commande": "historique"})["historique"]
        self.assertEqual(len(h), 3)
        self.assertEqual(self.ok({"commande": "revenir", "version": 1})["piece"]["dimensions"][0]["valeur"], 60)
        # tout est sur le disque : une autre session rouvre la pièce où elle en était
        autre = Session(racine=self.tmp.name, tolerances=TOL)
        r = autre.appeler({"commande": "ouvrir", "dossier": self.s.dossier})
        self.assertTrue(r["ok"])
        self.assertEqual(r["piece"]["version"], 1)
        self.assertTrue(r["piece"]["peut_retablir"])

    def test_un_changement_qui_casse_la_piece_est_refuse_sans_rien_changer(self):
        self.ok({"commande": "creer", "gabarit": "bloc"})
        r = self.ok({"commande": "ajouter_element", "type": "trou", "face": "dessus", "position": [15, 0]})
        avant = self.s.description
        refus = self.s.appeler({"commande": "changer_dimension", "nom": "longueur", "valeur": 10})    # le trou sortirait de la face
        self.assertFalse(refus["ok"])
        self.assertEqual(self.s.description, avant)
        self.assertFalse(self.s.appeler({"commande": "ajouter_element", "type": "attache_male", "face": "droite", "jeu": 0.1})["ok"])
        self.assertEqual(self.s.description, avant)
        self.assertFalse(self.s.appeler({"commande": "regler_element", "id": "inconnu", "parametres": {}})["ok"])
        self.assertFalse(self.s.appeler({"commande": "__init__"})["ok"])
        self.assertFalse(self.s.appeler({"commande": "n_importe_quoi"})["ok"])
        self.assertEqual(r["piece"]["version"], 2)

    def test_changer_taille_pour_le_holo_desk_existant(self):
        self.ok({"commande": "creer", "gabarit": "boite_couvercle"})
        r = self.ok({"commande": "changer_taille", "taille_mm": [100, 50, 45]})
        self.assertEqual(r["piece"]["taille_piece_mm"], [100, 50, 45])
        valeurs = {d["nom"]: d["valeur"] for d in r["piece"]["dimensions"]}
        self.assertEqual(valeurs["epaisseur_paroi"], 2)          # les parois gardent leur taille
        self.assertEqual([a["dimension"] for a in r["piece"]["axes"]], ["longueur", "largeur", "hauteur"])
        r = self.ok({"commande": "changer_taille", "taille_mm": [900, 50, 45]})
        self.assertTrue(r["bornee"])
        self.assertEqual(r["piece"]["taille_piece_mm"][0], 300)

    def test_catalogue_complet_avec_vignettes(self):
        c = self.ok({"commande": "catalogue"})
        types = {e["type"] for e in c["elements"]}
        for voulu in ("patte_fixation", "equerre", "bloc", "cylindre", "trou", "trou_fraise", "trou_insert", "rainure", "nervure", "attache_male", "attache_femelle", "clip"):
            self.assertIn(voulu, types)
        for e in c["elements"]:
            self.assertTrue(e["image"] and os.path.isfile(e["image"]), f"vignette absente : {e['type']}")
            self.assertTrue(e["dimensions"] and e["accroches"])
        for g in ("boite_couvercle", "support", "entretoise", "equerre", "attache_male_femelle"):
            self.assertIn(g, {p["gabarit"] for p in c["pieces"]})

    def test_a_la_voix_les_memes_elements_par_les_outils(self):
        """« rajoute une patte de fixation sur le côté » : l'appel d'outil simulé de Qwen 4 passe par la même porte."""
        self.ok(commande_pour("cao_creer_piece", {"gabarit": "boite_couvercle"}))
        r = self.ok(commande_pour("cao_ajouter_element", {"type": "patte_fixation", "face": "côté"}))
        self.assertEqual(r["piece"]["elements"][0]["face"], "droite")
        self.assertEqual({c for c, _ in OUTILS.values()} - set(Session.commandes()), set())


class Matiere(unittest.TestCase):
    """Décision du 21 décembre 2026 : PETG par défaut ; ASA et PA-CF préviennent que le jeu n'est pas vérifié."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = Session(racine=self.tmp.name, tolerances=TOL)

    def tearDown(self):
        self.tmp.cleanup()

    def test_petg_par_defaut_sans_avertissement(self):
        r = self.s.appeler({"commande": "creer", "gabarit": "attache_male_femelle"})
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["piece"]["matiere"], "PETG")
        self.assertNotIn("pas vérifié", r["message"])

    def test_asa_et_pacf_previennent(self):
        r = self.s.appeler({"commande": "creer", "gabarit": "attache_male_femelle", "matiere": "ASA"})
        self.assertTrue(r["ok"], r)
        self.assertIn("pas vérifié en ASA (valeurs recopiées du PETG)", r["message"])
        self.assertIn("éprouvette", r["message"])
        r = self.s.appeler({"commande": "changer_matiere", "matiere": "PA-CF"})
        self.assertIn("pas vérifié en PA-CF", r["message"])
        r = self.s.appeler({"commande": "changer_matiere", "matiere": "PETG"})
        self.assertNotIn("pas vérifié", r["message"])
        v = self.s.appeler({"commande": "changer_matiere", "matiere": "ASA"})
        v = self.s.appeler({"commande": "verifier"})
        self.assertIn("pas encore vérifiés en ASA", controle(v["verification"], "emboitements")["detail"])


class ModeDEmploiDeLaTete(unittest.TestCase):
    """Les noms de dimensions écrits dans les consignes de la tête (Qwen 4) sont ceux du moteur."""

    def test_noms_des_consignes(self):
        import re
        chemin = os.path.join(ICI, "..", "..", "packages", "core", "src", "cao", "aiguillage.ts")
        texte = open(chemin, encoding="utf-8").read()
        for debut, table in (("'- gabarits : ", GABARITS), ("'- éléments : ", ELEMENTS)):
            ligne = next(l.strip() for l in texte.splitlines() if l.strip().startswith(debut))
            blocs = [b.strip() for b in ligne[len(debut):].split(" ; ")]
            for nom, fiche in table.items():
                bloc = next((b for b in blocs if re.match(rf"(?:[a-z_]+ et )?{nom}(?: et [a-z_]+)? \(", b)), None)
                self.assertIsNotNone(bloc, f"« {nom} » manque dans les consignes de la tête")
                dedans = bloc[bloc.index("(") + 1:]
                connus = {p.nom for p in fiche.params}
                for dimension in connus:
                    self.assertRegex(dedans, rf"\b{dimension}\b", f"{nom} : « {dimension} » oubliée dans les consignes")
                inventees = set(re.findall(r"\b[a-z]+_[a-z_]+\b", dedans)) - connus
                self.assertEqual(inventees, set(), f"{nom} : dimension inconnue du moteur")


class Boucle(unittest.TestCase):
    def test_piece_mal_posee_tournee_toute_seule(self):
        d = {"gabarit": "bloc", "nom": "Bloc à téton", "elements": [{"type": "cylindre", "face": "droite", "position": [0, 0], "parametres": {"diametre": 10, "hauteur": 12}}]}
        with tempfile.TemporaryDirectory() as dossier:
            r = boucle_complete(d, dossier, TOL, trancher=False)
            self.assertTrue(r["pret_a_imprimer"])
            self.assertEqual(len(r["essais"]), 2)
            self.assertIn("tournée", r["essais"][0]["correction"])
            self.assertEqual(r["taille_mm"][2], 52)          # le téton pointe vers le haut
            for f in ("step", "stl", "glb", "png"):
                self.assertTrue(os.path.isfile(r["fichiers"][f]))

    def test_corrections_puis_refus_si_rien_a_faire(self):
        with tempfile.TemporaryDirectory() as dossier:
            r = boucle_complete({"gabarit": "attache_male_femelle", "jeu": 0.1}, dossier, TOL, trancher=False)
            self.assertTrue(r["pret_a_imprimer"])
            self.assertIn("réglage de référence", r["essais"][0]["correction"])
            self.assertLessEqual(len(r["essais"]), 3)
            r = boucle_complete({"gabarit": "bloc", "parametres": {"longueur": 300, "largeur": 300}, "elements": [{"type": "patte_fixation", "face": "droite"}, {"type": "patte_fixation", "face": "avant"}]},
                                dossier, TOL, trancher=False)
            self.assertFalse(r["ok"])
            self.assertIn("refusée", r["resume"])
            self.assertFalse(r["pret_a_imprimer"])

    def test_queue_d_aronde_jamais_couchee(self):
        with tempfile.TemporaryDirectory() as dossier:
            r = boucle_complete({"gabarit": "attache_male_femelle"}, dossier, TOL, trancher=False)
            self.assertTrue(r["pret_a_imprimer"])
            self.assertEqual(r["pose"], [])

    @unittest.skipUnless(tranchage.trouver_orca() and os.path.isdir(os.path.join(os.environ.get("APPDATA", ""), "OrcaSlicer", "system")), "OrcaSlicer absent")
    def test_tranchage_reel_avec_le_profil_de_l_ender(self):
        with tempfile.TemporaryDirectory() as dossier:
            r = boucle_complete({"gabarit": "entretoise", "nom": "Entretoise"}, dossier, TOL)
            self.assertTrue(r["pret_a_imprimer"], r["resume"])
            self.assertGreater(r["impression"]["duree_s"], 30)
            self.assertGreater(r["impression"]["filament_g"], 0.1)
            self.assertFalse(r["supports_necessaires"])
            self.assertTrue(os.path.isfile(r["fichiers"]["gcode"]))
            self.assertIn("sans support", r["resume"])


class DemandesDeDylan(unittest.TestCase):
    def test_les_dix_demandes_sans_tranchage(self):
        import sys
        sys.path.insert(0, os.path.join(ICI, "..", "outils"))
        import banc_demandes
        with open(os.path.join(ICI, "demandes_dylan.json"), encoding="utf-8") as f:
            demandes = json.load(f)["demandes"]
        self.assertGreaterEqual(len(demandes), 10)
        with tempfile.TemporaryDirectory() as d:
            for demande in demandes:
                with self.subTest(demande["id"]):
                    r = banc_demandes.jouer(demande, d, trancher=False)
                    self.assertTrue(r["conforme"], r["ecarts"])


if __name__ == "__main__":
    unittest.main()
