---
statut: validee
code: pret
controle: bon
repare: correcteur
pour: testeur
auteur: bureau
depend-de: 15d
---

# 15e — Le bandeau sur la vraie photo du client

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**.

Un client envoie la photo de sa voiture. Dylan donne le texte et la couleur ; Jarvis rend la même photo avec le bandeau posé en haut du pare-brise, dans la bonne perspective.

- **La voiture ne change pas** : seul le bandeau s'ajoute. Pas de modèle qui redessine toute l'image.
- **La façon la plus simple d'abord** : Dylan place quatre coins, Jarvis fait la perspective, les reflets et les essuie-glaces. Le repérage automatique du pare-brise ensuite, s'il apporte vraiment quelque chose (SAM 3 : licence à lire, et tout juste sur sa carte graphique).
- C'est un aperçu, pas des cotes : c'est écrit sur l'image.
- Les photos restent sur le PC, jamais dans le dépôt ni l'entraînement. Plaque et visages floutés si l'image doit être publiée, et seulement avec l'accord du client.

**Réussi si** : sur dix photos libres de droits, huit aperçus sont assez justes pour être envoyés à un client, en moins de deux minutes chacun.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). **La façon simple seulement** : quatre coins placés à la main, perspective et reflets par du code. Pas de SAM 3, aucun modèle à télécharger. Essais sur des images libres de droits ou dessinées.
- 30/12, 19 h 19 (bureau) : prise. Branche `claude/equipe-15e-bandeau`. Le but, compris ainsi : envoyer au client une image honnête de sa propre voiture avec son bandeau, en moins de deux minutes. Ce que ça ne couvrira pas : trouver le pare-brise tout seul, et les cotes.
- 30/12, 20 h 10 (bureau) : code prêt, rangé pour après la 5.0.86. Branche `claude/equipe-15e-bandeau`, commit `3d37def4`. Images : `docs/specs/bandeau/` sur cette branche.
  - **Ce que ça fait** : bouton « Aperçu bandeau » (la voiture). On dépose la photo, on glisse quatre points (une loupe aide), on écrit le texte, on choisit les couleurs. Perspective, arrondi, reflets et lumière sont calculés ; les essuie-glaces restent devant, et deux pinceaux corrigent. « Aperçu, sans cotes » est toujours écrit. Le fichier va dans Documents, « Aperçus de bandeaux ». Pour publier : accord du client et plaque cachée, deux cases à cocher.
  - **Plaque cachée sous une couleur unie, pas floutée** : à la relecture, un flou de plaque s'est laissé relire.
  - **Aucun modèle, rien à télécharger**, code écrit ici.
  - **Contrôles** : cœur 9 883 verts ; bureau, les 17 échecs déjà connus sous Linux et aucun autre ; types, style et construction bons. Relecture à part : un bandeau qui disparaissait du fichier sur une photo à gros grain, corrigé avec un essai.
  - **« Réussi si » pas encore prouvé** : dix photos **dessinées** sont passées, 4 à 7 secondes chacune, coins placés par un programme. Aucune vraie photo n'était accessible d'ici. Huit sur dix et les deux minutes restent à mesurer par une personne, sur de vraies photos, sous Windows.
  - **Limites** : une ombre qui coupe le pare-brise n'est pas suivie ; photo HEIC d'iPhone à passer en JPEG ; les pinceaux et « Cacher » demandent la souris.
- 31/12, 2 h 09 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `3d37def4`.
- 31/12, 2 h 30 (correcteur, comme vérificateur) : **Contrôles d'avance : à corriger**, commit `3d37def4`. Essayé dans un navigateur avec des photos dessinées ; pas sous Windows ni avec une vraie photo. Deux ratés faciles à rencontrer en posant les points :
  1. **Texte couché et illisible, sans message.** Pare-brise dans la partie droite de la photo (points en 800,400 · 1200,420 · 1220,500 · 790,470 sur une image de 1280 × 960), les quatre points tirés dans l'ordre haut gauche, haut droite, bas droite, bas gauche : ils sont bien placés mais numérotés d'un cran à côté, le texte part de bas en haut. La remise en ordre n'a lieu que quand la forme est refusée, et garde ce numérotage ensuite.
  2. **La photo saute pendant qu'on tire un point** (1280 × 800) : le message d'une ligne remplace l'aide de deux lignes, la photo monte de 20 pixels et le point se pose 20 pixels sous le doigt.
  Bon par ailleurs : types et style bons ; cœur 9 883 verts ; bureau, les 17 rouges connus sous Linux seulement ; « Aperçu, sans cotes » écrit ; plaque cachée sous une couleur unie ; cases de publication redemandées après une autre photo ; images d'exemple dessinées, plaques vides. À noter pour la réunion : conflit avec la version commune dans `CLAUDE.md` et `apps/desktop/src/main/index.ts`.
- 31/12, 2 h 30 (correcteur) : je prends la réparation des deux ratés ci-dessus, sur la branche de la carte.
- 31/12, 2 h 39 (correcteur) : **réparé**, commit `1e3c0902`. Les points sont remis à l'endroit à chaque lâcher, et la ligne d'aide garde sa place. Les deux ratés reproduits avant et vérifiés après dans le navigateur ; un essai ajouté, rouge sans la réparation ; types et style bons, cœur 9 884 verts. Aucune branche suivante à reprendre. À contrôler par quelqu'un d'autre.
- 31/12, 2 h 41 (testeur Windows, comme vérificateur) : je prends le nouveau contrôle d'avance de `1e3c0902`, puis son essai d'avance sous Windows.
- 31/12, 2 h 48 (testeur Windows, comme vérificateur) : **Contrôles d'avance : bon**, commit `1e3c0902`. Cœur construit et types sans erreur ; essais du bandeau : cœur 16 verts, bureau (bandeau et fenêtre) 213 verts ; style des dossiers du bandeau bon ; application construite. Pas de suite complète.
- 31/12, 2 h 48 (testeur Windows) : **Essai d'avance : bon**, commit `1e3c0902`, dans un vrai Jarvis d'essai sous Windows, sans modèle, avec des photos dessinées. Les deux ratés sont réparés : points posés un par un dans la partie droite = texte à l'endroit ; la photo ne bouge plus sous la souris (1400 × 900 et 1280 × 800). Essayé pour casser, sans rien casser : forme creuse (message, enregistrement grisé), coin jeté hors de la photo puis repris, flèches du clavier, texte vide, texte très long, faux fichier image, envoi forcé d'autre chose qu'une image (refusé), quitter la vue et revenir, plaque cachée puis découverte (l'accord se redemande), publication avec zéro, une puis deux cases. Fichiers écrits dans un dossier d'essai, jamais par-dessus un autre ; plaque couverte d'une couleur unie dans l'image publiée. **Deux détails, sans gravité** : trois clics très rapides sur « Enregistrer » font trois fichiers ; dans la fenêtre à sa plus petite taille, la photo ne fait que 228 points de large. **Pas essayé** : les deux pinceaux, « Mes aperçus », une vraie photo. « Réussi si » (huit sur dix, moins de deux minutes) reste donc à mesurer avec de vraies photos.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. Contrôles et essai d'avance bons : ils valent si le code n'a pas changé. À réunir en premier.
- 31/12, 8 h 01 (testeur) : **validée et réunie dans `claude/equipe`** (`1e3c0902`, réunion `023b5fa7`). Conflits de `CLAUDE.md` et `index.ts` : les deux côtés gardés. Suite complète sous Windows avec la 15a (`13d728b0`) : cœur 10 488 verts, bureau 2 567 verts, aucun rouge, types et style bons. Dans la vraie fenêtre de la version réunie : la page s'ouvre, une photo dessinée reçoit son bandeau.
