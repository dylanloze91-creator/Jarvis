# Comment Holodesk se branchera sur les outils 3D

Ce document explique, pour la personne (ou l'agent) qui fera Holodesk, comment appeler la boucle de modélisation 3D. Rien n'est à modifier dans cette boucle : Holodesk s'y branche.

## L'idée en trois phrases

1. **Une seule porte d'entrée** pour tout le monde : Qwen 4 aujourd'hui (à la voix), Holodesk demain (avec les mains). On lui envoie une petite commande, elle rend la pièce à jour.
2. **Deux vitesses** : un **aperçu rapide** (fichier 3D léger `.glb`, environ 0,3 seconde) à chaque changement, pour l'affichage en direct pendant que Dylan manipule ; et la **version finale** (STEP + STL + tranchage OrcaSlicer) seulement quand il valide.
3. **La pièce reste toujours imprimable** : un changement qui la casserait est refusé, et la pièce reste comme elle était. Chaque changement est gardé dans un historique, on peut annuler.

## Où est le code

| Quoi | Où |
| --- | --- |
| La porte d'entrée (Python, FreeCAD sans fenêtre) | `cao/jarvis_cao/interface.py`, classe `Session`, méthode `appeler(commande)` |
| Le service qui reste allumé (une commande JSON par ligne) | `cao/jarvis_cao/serveur.py` |
| Le lanceur côté Jarvis (Node) | `apps/desktop/src/main/cao/serviceCao.ts`, classe `ServiceCao` |
| Les gestes de Holodesk déjà traduits en commandes | `packages/core/src/cao/holodesk.ts`, fonction `pontHoloCao(porte)` |
| Les outils de Qwen 4 (les mêmes commandes, à la voix) | `packages/core/src/cao/outils.ts` et `apps/desktop/src/main/tools/cao.ts` |
| Les réglages d'emboîtement | `config/tolerances.json` |
| Les images de la boîte à outils | `cao/catalogue/elements/*.png` et `cao/catalogue/pieces/*.png` |

## Démarrer le service

Depuis Jarvis (TypeScript) :

```ts
import { ServiceCao } from './cao/serviceCao.js';
import { pontHoloCao } from '@jarvis/core';

const service = new ServiceCao({ dossierMoteur: 'C:/dev/Jarvis-outils/cao' });
const holo = pontHoloCao(service);          // les gestes, prêts à l'emploi
```

Ou à la main, pour essayer (le Python est celui livré avec FreeCAD) :

```
cd C:\dev\Jarvis-outils\cao
"%LOCALAPPDATA%\Programs\FreeCAD_1.1.4-Windows-x86_64-py311\bin\python.exe" -m jarvis_cao.serveur
```

Le service écrit d'abord une ligne `{"ok": true, "pret": true, ...}`. Ensuite : une commande JSON par ligne en entrée, une réponse JSON par ligne en sortie. Un champ `ref` mis dans la commande est recopié dans la réponse. `{"commande": "quitter"}` l'arrête.

## Les commandes

Toutes rendent `ok` (vrai ou faux), un `message` en français, et `piece` (l'état complet). Si `ok` est faux, `raison` dit pourquoi et la pièce n'a pas changé.

| Commande | Ce qu'on envoie | Ce que ça fait |
| --- | --- | --- |
| `catalogue` | rien | Les pièces de base et les éléments de la boîte à outils : nom, dimensions réglables avec minimum et maximum, points d'accroche, image d'aperçu. |
| `creer` | `gabarit`, `parametres`, `matiere`, `elements` | Crée une pièce. |
| `lire_dimensions` | rien | Les dimensions de la pièce (nom, valeur, min, max) et les éléments posés. |
| `changer_dimension` | `nom` + `valeur` **ou** `delta` | Change une dimension. Au-delà de la limite, la valeur s'arrête à la limite et la réponse porte `bornee: true`. Pour un élément : `"patte_fixation_1.largeur"`. |
| `changer_taille` | `taille_mm: [x, y, z]` | Les trois cotes hors tout d'un coup (c'est le « redessiner » du Holo desk actuel). Parois, trous et éléments gardent leur taille. |
| `ajouter_element` | `type`, `face`, `position: [u, v]`, `orientation`, `parametres` | Pose un élément de la boîte à outils. Rend son `id`. |
| `deplacer_element` | `id` + `face`, `position`, `deplacement: [du, dv]` ou `orientation` | Le déplace ou le tourne. |
| `regler_element` | `id`, `parametres` | Change ses cotes. |
| `retirer_element` | `id` | Le retire. |
| `annuler`, `retablir`, `revenir` (`version`) | | Historique. |
| `historique` | rien | La liste des versions, avec ce qui a changé et quand. |
| `apercu` | `image: true` si on veut aussi un PNG | Réécrit l'aperçu rapide. |
| `verifier` | rien | Contrôle complet : plateau, épaisseurs, pièce fermée, emboîtements, surplombs. |
| `valider` | rien | **Version finale** : STEP + STL + image + tranchage, avec corrections automatiques (3 essais au plus) et un résumé. Plusieurs secondes. N'envoie rien à l'imprimante. |

### Les faces et les positions

- Faces : `dessus`, `dessous`, `avant`, `arriere`, `gauche`, `droite`.
- `position: [u, v]` : en millimètres depuis le centre de la face. `u` va en travers, `v` vers le haut (ou vers l'arrière pour le dessus). On peut aussi écrire `"bas"`, `"haut"`, `"gauche"`, `"droite"`, `"centre"` : l'élément se cale alors contre ce bord.
- `orientation` : rotation de l'élément sur sa face, en degrés.
- Chaque élément posé rend ses **points d'accroche** (`accroches`) en millimètres, par exemple `base`, `trou`, `bout` pour une patte de fixation : c'est là que la main peut l'attraper.

### Ce que contient `piece`

```json
{
  "nom": "Boîte", "gabarit": "boite_couvercle", "matiere": "PETG", "version": 3,
  "peut_annuler": true, "peut_retablir": false,
  "dimensions": [{ "nom": "largeur", "valeur": 60, "min": 12, "max": 300, "unite": "mm", "libelle": "Largeur" }],
  "taille_piece_mm": [100, 60, 30],
  "axes": [{ "axe": "y", "dimension": "largeur", "taille_mm": 60, "min_mm": 12, "max_mm": 300 }],
  "volume_imprimante_mm": [300, 300, 300],
  "elements": [{ "id": "patte_fixation_1", "type": "patte_fixation", "face": "droite", "position": [0, "bas"],
                 "dimensions": [], "accroches": { "trou": [59, 0, 1.5] } }]
}
```

`axes` dit, pour chaque côté de la pièce, quelle dimension le commande et jusqu'où on peut l'étirer : c'est ce qu'il faut pour afficher la cote en rouge quand la main tire trop loin.

Après un changement, la réponse contient aussi `apercu` : `{ "glb": "C:\\dev\\jarvis-data\\cao\\…\\apercu.glb", "ms_total": 290 }`. Le fichier `.glb` est du glTF standard (en mètres, axe Y vers le haut ; la taille en millimètres est dans `extras.taille_mm`).

## Exemple complet : un geste

Dylan a une boîte à l'écran. Il attrape une patte de fixation dans la boîte à outils, la pose sur le côté, tire la boîte pour l'élargir, puis valide à la voix.

```ts
const holo = pontHoloCao(service);

// 1. La pièce à afficher à l'ouverture
let piece = await holo.piece();               // tailleMm, minimum, maximum, volume, glb…

// 2. Il pose une patte de fixation sur la face de droite, en bas
const pose = await holo.poser('patte_fixation', 'droite', [0, -13]);
if (pose.ok) afficher(pose.piece.glb);        // l'aperçu rapide

// 3. Il la fait glisser de 10 mm
await holo.deplacer(pose.id, { position: [10, -13] });

// 4. Pendant qu'il étire : « largeur + 10 mm », autant de fois que le geste avance
const r = await holo.etirer('largeur', 10);
if (r.ok) afficher(r.piece.glb);
else dire(r.raison);                          // la pièce n'a pas bougé

// 5. Il s'est trompé
await holo.annuler();

// 6. Il valide (à la voix ou par un bouton, jamais par un geste) : version finale
const fin = await service.appeler({ commande: 'valider' }, { long: true });
dire(fin.message);                            // « … est prête à imprimer : 2 h 10, 52 g, sans support. »
```

Les mêmes lignes, vues du service (une commande par ligne) :

```json
{"commande": "creer", "gabarit": "boite_couvercle", "parametres": {"longueur": 100, "largeur": 60, "hauteur": 30}}
{"commande": "ajouter_element", "type": "patte_fixation", "face": "droite", "position": [0, "bas"]}
{"commande": "changer_dimension", "nom": "largeur", "delta": 10}
{"commande": "annuler"}
{"commande": "valider"}
```

## Brancher le Holo desk qui existe déjà

Un premier Holo desk existe sur la branche `claude/holo-desk` (suivi des mains par MediaPipe, deux webcams, gestes pincer / tourner / étirer). **Je ne l'ai pas modifié.** Je l'ai lu pour que la porte d'entrée lui convienne. Aujourd'hui il parle à l'ancien atelier (OpenSCAD) par `HoloService` (`apps/desktop/src/main/holo/holoService.ts`) ; pour le brancher ici il suffit de remplacer trois appels :

| Dans le Holo desk actuel | À remplacer par |
| --- | --- |
| `piece()` : la pièce, `tailleMm`, `minimum`, `maximum`, `volume`, `peutAnnuler` | `pontHoloCao(service).piece()` : mêmes noms de champs. L'aperçu arrive en `.glb` au lieu d'un STL en octets. |
| `redessiner(cotesMm)` quand la main lâche | `pontHoloCao(service).redessiner(cotesMm)` |
| `annuler()` | `pontHoloCao(service).annuler()` |

Ce qui est nouveau par rapport à lui : étirer une dimension nommée pendant le geste (`etirer`), la boîte à outils (`poser`, `deplacer`, `retirer`), `retablir`, et les limites par côté données à l'avance.

Une chose à prévoir de son côté : sa visionneuse lit un STL ; il faudra soit lui apprendre à lire le `.glb`, soit demander le STL de l'aperçu (petit ajout possible dans `export.py`).

## Ce qui est garanti, et testé

- Le geste simulé « largeur + 10 mm » envoyé 20 fois de suite : l'aperçu suit à chaque fois (le fichier `.glb` annonce la même taille que la pièce), toujours en moins d'une seconde, et la pièce reste valide. Au-delà de 300 mm elle s'arrête à la limite et le dit.
- Patte de fixation sur une boîte : ajoutée, déplacée, agrandie, changée de face, retirée ; la pièce reste imprimable à chaque étape ; « annuler » la fait revenir.
- Un changement qui casserait la pièce (un trou qui sortirait de la face, un jeu d'emboîtement hors référence) est refusé sans rien changer.
- Aucun geste n'imprime : `valider` n'est pas dans `pontHoloCao`, et rien ici n'envoie quoi que ce soit à l'imprimante.

Essais : `cao/tests/test_cao.py` (moteur), `packages/core/src/cao/cao.test.ts` et `apps/desktop/src/main/tools/cao.test.ts` (côté Jarvis).

## Ce qui n'est pas fait

- Aucun essai avec de vraies mains ni de vraies caméras : tout est simulé.
- L'aperçu est écrit dans un fichier ; pour un affichage à 30 images par seconde pendant un geste continu, il faudra n'envoyer une commande que lorsque la cote a changé d'au moins 1 mm (un aperçu prend environ 0,3 s).
- La pièce en cours vit dans la mémoire du service : une seule pièce à la fois. Elle est aussi enregistrée sur le disque (`piece.json` dans son dossier) et se rouvre avec `{"commande": "ouvrir", "dossier": "…"}`.
