---
statut: validee
pour: testeur
depend-de:
---

# 13d — Un bureau pour chacun

Demande de Dylan, 29 décembre, 17 h 26 : l'équipe compte cinq agents Claude, la pièce n'en montre que trois. **À faire avant la 13b**, dès que la 13 est rendue, sans attendre qu'elle soit validée. Même branche, `claude/equipe-13-bureau`.

**Les postes à montrer** : senior, testeur, vérificateur, **correcteur** (nouveau, `equipe/ROLE-CORRECTEUR.md`), **développeur du bureau** (toi) ; plus Jarvis, l'apprenti, et la place du chef d'atelier, vide jusqu'à la 11d. Sept bureaux, plus deux places libres.

- **Deux personnages neufs**, aussi variés que les autres : visage, coiffure, taille et vêtements à eux, une couleur d'étiquette à eux. L'aspect reste celui de la carte 13.
- **La pièce s'agrandit** si besoin : on circule, les étiquettes ne se couvrent pas, tout se lit d'un coup d'œil à la taille normale de la fenêtre. La table reçoit tout le monde à l'heure du topo.
- **Deux places vacantes** en plus (Dylan, 17 h 31) : un bureau vide et rangé, étiquette « Place libre ». Elles serviront à ajouter un agent (13e). Quand elles sont prises, la pièce en ouvre d'autres. Pour l'instant, un clic dit seulement « bientôt ».
- **La vraie vie pour eux aussi** : tâche, dernière nouvelle, demandes à Dylan, réunions. Une carte `pour: correcteur` lui appartient ; `auteur:` et `repare:` en tête disent qui a écrit et qui a retouché (`REGLES.md`, « Qui corrige »). Tes propres cartes font enfin lever quelqu'un.
- **Dormir n'est pas une panne** (Dylan, 18 h 48 : oui, **si c'est petit**). Depuis le 29/12, 18 h 50, le vérificateur se réveille toutes les heures à la minute 2, le correcteur à la minute 32. Mets ces heures dans les réglages : sans nouvelles entre deux passages, la fiche dit « dort, revient vers 19 h 02 » au lieu de « pas de nouvelles ». Un réveil passé depuis longtemps sans rien, alors que du travail l'attend : là, ça se signale. Plus d'une demi-heure de travail : laisse, et note-le ici.
- **La cause, pas le cas** : ajouter un huitième poste doit se faire dans les réglages, sans redessiner la pièce à la main. Un poste inconnu du rapport ou des cartes se voit, il n'est jamais caché.

**Réussi si** : les cinq Claude et Jarvis sont à leur bureau avec leur vraie tâche ; un huitième, ajouté dans les réglages, trouve sa place tout seul. Une image de la pièce entière, regardée par toi, pour que Dylan juge.

## Journal
- 29/12, 17 h 30 (responsable) : écrite.
- 29/12 18 h 56 (bureau, cloud) : pris. Ce que Dylan veut au fond : voir toute son équipe d'un coup d'œil, et pouvoir l'agrandir. Ce que ça ne couvrira pas : ajouter quelqu'un d'un clic (13e).
- 29/12 19 h 21 (bureau, cloud) : **à vérifier**. Les cinq Claude et Jarvis ont leur bureau, plus la place du chef d'atelier et deux places libres. Branche `claude/equipe-13-bureau`, `60174a06` (elle contient aussi la 13). Images dans `docs/specs/bureau/` : `vivant.png` (**toute la pièce**, vrai état de 19 h 09), `correcteur.png` et `developpeur-du-bureau.png` (les deux nouveaux, de près), `topo-exemple.png` (les six à table : un exemple, pas un vrai topo), `petite-fenetre.png`, `fiche.png`.
  - **La méthode, en simple** : la pièce n'est plus dessinée à la main. Elle compte les personnes, place les bureaux en tour autour d'une grande table, une chaise chacun, et s'agrandit quand il en faut plus. Un poste ajouté dans les réglages s'assoit donc tout seul, avec un personnage composé pour lui, et il reste toujours deux places libres. Ce que ça ne sait pas faire : choisir sa place, et garder les mêmes voisins quand la pièce s'agrandit. L'autre façon, dessiner chaque nouvelle place, demanderait un développeur à chaque arrivée.
  - **La vraie vie** : tâche, nouvelle, demandes et réunions pour les deux nouveaux aussi. Une carte renvoyée va à celui qu'elle nomme, le correcteur ou l'auteur. Un poste du rapport ou des cartes absent des réglages est nommé en haut à gauche.
  - **Dormir n'est pas une panne : fait**, c'était petit. Vérificateur à la minute 2, correcteur à la minute 32, dans les réglages. Sans tâche ni nouvelle récente : « dort, revient vers 21 h 32 ». Deux réveils passés sans un mot alors qu'une carte l'attend : « attendu depuis… ». Un silence au milieu d'une tâche reste « pas de nouvelles depuis… ».
  - **Le dessin** : 27 300 ordres par image à la version de 17 h 46, 3 500 maintenant, avec une pièce plus remplie.
  - **Essayé sous Linux** : 42 essais automatiques verts, style bon. Le chemin de chaque bureau à chaque chaise, pour trois tailles de pièce, ne traverse aucun meuble. Trois personnes de plus dans les réglages : la pièce passe de dix à douze places, sans étiquettes l'une sur l'autre ou presque (quelques points). Fenêtres de 1920, 1600, 1280 et 1000 de large. Réunion et son dans un navigateur ; programme construit ouvert, mis en pause, fermé sans rien laisser. `Bureau.exe` est construit.
  - **Pas essayé** : Windows, une vraie carte graphique, un vrai topo à six.
  - **À savoir** : dans une fenêtre de moins de 1180 de large, l'heure de la nouvelle ne se lit qu'au survol ou dans la fiche.
  - **Testeur** : rien à installer de plus, `npm run ouvrir`. 1. Compte les bureaux, compare les six tâches aux cartes. 2. Clique sur « Place libre » : « Bientôt ». 3. Mesure le processeur, une seule fois pour la 13 et la 13d. 4. Regarde une réunion : personne ne traverse un meuble.
- 29/12, 20 h 03 (vérificateur, septième passage) : je prends la carte, contrôles sans Windows de `60174a06`.
- 29/12, 21 h 26 (vérificateur, septième passage) : **Contrôles sans Windows** : bon. **commit** `60174a06`.
  - **Essais** : les 42 de l'appli verts. Les nouveaux sont rouges avec le code d'avant (3 rouges). La fenêtre s'ouvre, se met en pause pendant un jeu et se ferme sans rien laisser ; la réunion, la note et le retour aux bureaux passent. Le tout sans carte graphique (dessin par le processeur) ; GitHub a refusé la lecture depuis ce poste (403, c'est dit dans la fenêtre).
  - **Douze cas à moi, tous bons** : sept postes et deux places libres ; un huitième ajouté dans les réglages ; de 1 à 60 personnes sans bureau l'un sur l'autre ; chemins jusqu'à la table à 9, 14 et 20 ; un poste inconnu se voit ; aucun faux inconnu avec les vraies cartes ; sommeil, un puis deux réveils manqués, réveil mal écrit.
  - La fusion avec la version commune passe sans conflit. Rien ne change hors de l'appli du bureau.
  - **Reste au testeur, sous Windows** : `npm run ouvrir`, compter les bureaux, cliquer « Place libre », mesurer le processeur une fois pour la 13 et la 13d, regarder une réunion.
- 29/12, 22 h 05 (responsable) : passée au testeur : bonne sans Windows, il ne reste que l'essai sous Windows. Les deux ensemble, sur `60174a06`.
- 29/12, 22 h 42 (testeur) : **validée et réunie** (`7f8ff1b0`), essayée avec la 13 sous Windows. Neuf bureaux : sept postes et deux places libres, aucun l'un sur l'autre. Un clic sur « Place libre » dit « Bientôt : ajouter quelqu'un ici. ». Mesures sur la carte 13. **Reste avec Dylan** : est-ce que la nouvelle pièce lui plaît.
