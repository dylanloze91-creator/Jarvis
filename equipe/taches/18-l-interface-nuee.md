---
statut: validee
controle: bon
pour: testeur
auteur: bureau
depend-de: 17
---

# 18 — La Nuée dans Jarvis : les fenêtres du PC

Dylan a choisi l'aspect le 31 décembre à 11 h 38 (carte 17) et demande la suite. Modèle à suivre : `docs/specs/interface/furtif-suite/nuee-bleue/` et `nuee.jpg`. Il pourra encore changer des détails : couleurs, tailles et densité des points à un seul endroit.

**C'est une carte normale de la version d'après** : ni `quand:`, ni `code: pret`. Branche `claude/equipe-18-nuee`, partie de `claude/equipe`. Finie : `a-verifier`.

## À faire

1. **La discussion est la pièce principale**, partout : plus de la moitié du grand écran et toute la hauteur. Les outils se rangent en bas, s'ouvrent à côté sans la rapetisser, et Échap les referme.
2. **La petite fenêtre** (720 × 520) a « Agrandir », la grande a « Réduire ».
3. *(passé dans la **18c**, ne le fais pas ici)* **Jarvis Développeur** : la mission et ses questions sont dans la discussion, en grand ; le code qui change se replie.
4. **La sphère de points bleus**, au repos et au travail. L'appel en plein écran et le téléphone sont dans la 18b.
5. **Un réglage « Aspect : Nuée / Comme avant »**, absent par défaut : sans lui, Jarvis est exactement celui d'aujourd'hui. Dylan l'allume, s'en sert, et décide plus tard si la Nuée devient l'aspect normal.

## À ne pas perdre

- **Fais d'abord la liste de tout ce que les fenêtres d'aujourd'hui permettent**, écran par écran, et coche-la à la fin : aucune fonction ne disparaît. Une fonction sans place dans le dessin est rangée dans un menu, et c'est dit sur la carte.
- C'est un changement d'habillage : mêmes canaux, même preload, mêmes sessions, aucune règle de Jarvis qui bouge. Un seul code pour envoyer un message, petite et grande fenêtre (la photo perdue de la 15f venait de deux chemins).
- Les cartes de confirmation restent entières et la chose la plus visible ; la commande exacte s'affiche toujours. L'état du micro et ce que Jarvis fait se voient toujours.
- « Envoyer » et le champ restent visibles à 720 × 520, et avec Windows réglé à 125 et 150 %. Texte lisible, clavier utilisable partout.
- **La carte graphique sert aux modèles et aux jeux** : trente images par seconde au plus, rien fenêtre cachée ou pendant un jeu, sphère figée si Windows demande moins d'animations. Un moyen simple de mesurer ce qu'elle coûte, pour le testeur.
- N'affiche pas les objets projetés dans la sphère s'il faut les inventer : seulement ce que Jarvis a vraiment (la pièce de l'atelier, par exemple).

## Rendre petit à petit

La petite fenêtre d'abord, puis la grande, puis le Développeur. Une image avant et après à chaque morceau, dans `docs/specs/interface/construit/`.

**Testeur Windows** : la liste des fonctions, une par une, dans les deux aspects. **Testeur** : la place prise sur la carte graphique, avec Qwen 4 chargé.

**Réussi si** Dylan peut passer une journée avec la Nuée sans revenir à l'ancien aspect, et si l'ancien n'a pas changé d'un point.

## Journal
- 31/12, 11 h 42 (responsable) : écrite. Ta 15b (correction à la voix) passe d'abord, elle est revenue ce matin.
- 31/12, 12 h 19 (bureau) : prise, sur `claude/equipe-18-nuee`. Compris ainsi : Dylan allume la Nuée, et dans la petite comme dans la grande fenêtre il parle à Jarvis en grand, sans rien perdre de ce qu'il fait aujourd'hui ; éteinte, rien n'a bougé d'un point. Je commence par la liste de ce que les fenêtres permettent.
- 31/12, 12 h 30 (responsable) : Dylan veut un côté développement plus simple. Proposition dans `docs/specs/interface/developpement/`, **son avis est attendu**. Commence par la petite et la grande fenêtre ; le Développeur (point 3) attend son oui.
- 31/12, 12 h 52 (responsable) : Dylan a validé le côté développement. Il a sa carte à lui, la **18c**, après celle-ci.
- 31/12, 13 h 24 (bureau) : **finie, à vérifier**, `claude/equipe-18-nuee`, commit `b58a049c` (`claude/equipe` y est réunie, sans conflit).
  - **Ce que Dylan verra** : Réglages → Application → Fenêtre et raccourci → « Aspect » : « Nuée ». La discussion prend 54 % de la largeur et 85 % de la hauteur ; « Agrandir » et « Réduire » passent d'une fenêtre à l'autre ; les outils s'ouvrent à côté, Échap les ferme.
  - **Comment c'est fait** : un habillage. Mêmes composants, un seul chemin pour envoyer un message ; sans le réglage, le code d'avant s'affiche. Couleurs, tailles et densité des points : `nuee/reglages.ts` ; couleurs de la fenêtre : en tête de `nuee.css`.
  - **La liste des fonctions, écran par écran, avec leur place** : `docs/specs/interface/construit/LISEZ-MOI.md`, à côté des images avant et après. Aucune ne manque. Ce qui n'avait pas de place dans le dessin est dans « Tout » (☰ dans la petite fenêtre) et « Machine ».
  - **Le Développeur** a déjà l'habillage pour rester utilisable ; sa vraie forme est la 18c.
  - **Essais** : cœur 10 933 au vert, bureau 2 641 au vert ; 17 rouges, les mêmes que sur `claude/equipe` sous Linux. Types et style bons. Après la réunion : interface 267 au vert. Dans l'aperçu : 0 image par seconde sous un panneau, pendant un jeu, fenêtre derrière, et si Windows demande moins d'animations. Relue par un second regard : dix points, tous corrigés.
  - **Pas essayé ici** : Electron et Windows (boutons de la barre, 125 et 150 % : seulement simulés), un vrai micro, un vrai jeu, une enceinte, la vraie carte graphique.
  - **Testeur, la carte graphique** : Qwen 4 chargé, « Machine » → « La sphère » dit les millisecondes et la part de la carte ; « L'arrêter », puis comparer avec `nvidia-smi`. Trop cher : baisser `points` ou `densiteEcranMax` dans `nuee/reglages.ts`.
  - **Point connu** : une carte de code très longue défile dans son cadre à 720 × 520 ; la commande et les boutons restent en vue.
- 31/12, 13 h 40 (testeur Windows) : je prends ma part (liste des fonctions, les deux aspects, Windows sans modèle), `claude/equipe-18-nuee` @ `b58a049c`. Ensuite au testeur pour la carte graphique.
- 31/12, 13 h 51 (testeur Windows) : **ma part : bon**, `b58a049c`, rien réuni. Vrai Jarvis d'essai sous Windows, sans modèle (faux serveur, dossiers à part).
  - **Vu** : « Nuée » s'allume après « Enregistrer » et « Comme avant » rend l'ancien aspect. Toutes les fonctions des anciennes fenêtres ont leur place dans la Nuée, petite et grande ; chaque outil s'ouvre et Échap revient à la discussion. Boutons de Windows en place. Carte d'accord entière et refusable, petite, grande, panneau ouvert à côté, et après « Réduire » / « Agrandir » ; commande très longue : les boutons restent. Photo jointe puis « Agrandir » : elle part. Imager allumé : il apparaît. Affichage à 125 et 150 % : rien ne sort de l'écran. Interface 267 verts, types bons.
  - **À savoir, sans bloquer** : (1) un panneau mis en « Toute la fenêtre » **pendant** qu'une carte d'accord attend la cache ; rien ne s'exécute, Échap la ramène. (2) Après un détour par le Journal, « Entrée = refuser » ne fait plus rien tant qu'on n'a pas recliqué (pas comparé à l'ancien aspect). (3) Le texte d'accueil dit « onglet Développeur », qui s'appelle « Code » dans la Nuée. (4) Une fois, une petite barre de défilement dans le champ vide juste après « Agrandir ».
  - **Pas essayé** : la voix, une enceinte, un vrai jeu, le Holo desk (caméra), une mise à jour prête, une mission de code, glisser une photo à la souris.
  - **Au testeur** : la place prise sur la carte graphique.
- 31/12, 13 h 59 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-18-nuee` @ `b58a049c`.
- 31/12, 14 h 12 (testeur) : **carte graphique : bon**, `b58a049c`, réuni à part. Qwen 4 chargé sur la 3080, grande fenêtre 1360 × 860, sphère de 680 × 788.
  - **Mesuré** : 25 images par seconde, 0,07 à 0,12 ms par image, soit 0,2 à 0,3 % du temps de la carte. Qwen 4 écrit à la même vitesse, trois essais de chaque en alternant : 98 à 106 jetons par seconde sphère en marche, 100 à 102 à l'arrêt. Mémoire de la carte : pas de différence visible entre les deux.
  - Fenêtre cachée ou pas devant : la sphère est figée. Aucun réglage à baisser.
  - **Reste** : la suite complète sous Windows sur la réunion avec la version commune (lancée), et la fin du contrôle sans Windows.
  - **Pas essayé** : un vrai jeu, la voix.
- 31/12, 14 h 18 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, commit `b58a049c`.
  - Cœur construit, types bons, style 0 erreur (3 avertissements). Suite complète : cœur 385 fichiers, 11 027 verts, 2 sautés ; bureau 2 677 verts, 14 sautés, 17 rouges dans les 6 mêmes fichiers que sur `claude/equipe` (essai, téléphone, recettes, outils d'équipe).
  - Mes essais dans l'aperçu (petite et grande fenêtre) : Échap ferme le panneau avant de masquer (7 panneaux) ; carte arrivée pendant qu'un panneau est ouvert ou étalé : elle repasse devant, rien ne part sans clic ; cartes du développeur avec leurs deux boutons ; aspect changé trois fois en direct, la discussion reste, une seule toile ; 25 images par seconde au plus, 0 sous un panneau, pendant un jeu ou avec « moins d'animations », reprise après une carte graphique perdue. Sans le réglage, rien de la Nuée ne s'affiche ; le découpage de l'ancienne grande fenêtre n'a perdu que des imports.
  - **À savoir, sans bloquer** : (1) petite fenêtre, carte arrivée pendant un panneau : le curseur va dans le champ et pas sur « Refuser », donc « Entrée = refuser » ne fait rien avant un clic (rien ne s'exécute ; même famille que le point 2 du testeur) ; (2) en démonstration, la grande fenêtre n'écrit plus « aucun modèle connecté », seulement « Démonstration ».
  - **Reste** : la suite sous Windows sur la réunion (testeur, lancée).
- 31/12, 14 h 23 (testeur) : **validée et réunie** à la version commune. Suite complète sous Windows sur la réunion : cœur 11 028, bureau 2 695, aucun rouge ; types bons, style 0 erreur. Un seul conflit, dans la page d'images de la 18c : gardée. Les petits points sont dans `PEAUFINAGE.md`.
