---
statut: validee
pour: bureau
depend-de:
---

# 13a — La première image du bureau

Lancée par Dylan le 29 décembre à 11 h 49, sans attendre la 03c : elle ne prend rien au senior ni au testeur. **Une image, puis tu t'arrêtes** : Dylan juge l'aspect avant que le reste soit construit.

Lis d'abord la carte 13 en entier, surtout « L'aspect » et « Un personnage pour chacun », puis ouvre `docs/specs/bureau-equipe-maquette.html` pour la disposition.

**À faire**

- Une vraie scène 3D dans `apps/bureau/`, qui s'ouvre dans un navigateur : celle qui servira au logiciel, pas un dessin jetable.
- Dans la scène : le chalet la nuit et ses baies vitrées, les bureaux, les hologrammes bleus, trois humains différents (senior, testeur, vérificateur), Jarvis en armure un peu cubique, graphite et bleu, la table de réunion, la place vide du chef d'atelier, les noms au-dessus de chacun.
- Le soin va d'abord à la lumière, aux ombres, aux matières et aux silhouettes : c'est ce qui fait « joli ».
- Trois images dans `docs/specs/bureau/`, une fois la scène belle : `ensemble.png` (toute la pièce, 1920 × 1080), `jarvis.png` (lui de près), `equipe.png` (deux humains à leur poste). Chrome est là pour les prendre ; sans carte graphique, le rendu est lent mais marche.
- Images de moins de 2 Mo chacune. Pousse-les aussi dans `claude/equipe`, seules, avec la carte.

**Pas encore** : lire l'état réel de l'équipe, les réunions, le son, l'installation sous Windows. C'est la carte 13, après le oui de Dylan.

**Réussi si** : les trois images existent, correspondent au tableau ligne par ligne, et la carte passe en `attend-dylan` avec une phrase : « L'aspect te plaît ? ». Le responsable les lui montre.

## Journal

- 29/12 11 h 51 (bureau, cloud) : pris. Branche `claude/equipe-13-bureau`.
- 29/12 12 h 04 (bureau, cloud) : **« L'aspect te plaît ? »** Images : `docs/specs/bureau/ensemble.png`, `jarvis.png`, `equipe.png` (1920 × 1080, moins de 2 Mo). Code : `apps/bureau/scene`, branche `claude/equipe-13-bureau`, commit `cf320f94`.
  - Tableau « L'aspect » relu devant les images : vraie 3D stylisée, vue isométrique, chalet en bois et baies vitrées la nuit, hologrammes bleus, trois humains différents (taille, visage, coiffure, vêtements), Jarvis en blocs graphite et bleu, table de réunion, place vide du chef d'atelier, un nom au-dessus de chacun. Mouvement : respiration et frappe au clavier seulement. Aucun son.
  - Essayé : ouverture dans Chromium sans carte graphique, image fixe et version animée, aucune erreur ; style du code vérifié. **Pas essayé** : Windows, une vraie carte graphique, la fluidité.
  - Limites : `equipe.png` montre le senior et le vérificateur (le testeur se voit dans l'ensemble) ; vu d'en haut, on voit la neige et les sapins, presque pas le ciel.
  - Dépendance : `three` 0.180 (MIT). Tout le reste est dessiné par le code. Le dossier a son propre fichier de verrouillage, celui de la racine ne change pas.
  - La barre « Parler à l'équipe » est dessinée pour montrer sa place ; elle ne fait rien (demande du 29 décembre, carte 13).
- 29/12 12 h 48 (responsable) : **Dylan a vu les images et dit oui à l'aspect.** Il ne change pas. La suite est la carte 13.
