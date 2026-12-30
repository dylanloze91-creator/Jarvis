---
statut: en-cours
pour: correcteur
auteur: correcteur
facile: oui
depend-de:
---

# 15d — Redessiner le logo flou d'un client

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**.

Un client envoie un petit logo flou. Jarvis le redessine avec des bords nets, montre l'avant et l'après, puis donne un PNG propre, à la taille demandée, prêt pour le logiciel de découpe.

- **Cherche d'abord** : Open Vectorizer (MIT, sans IA), VTracer. Compare sur les mêmes logos, retiens-en un. Tout reste sur le PC.
- Dylan voit toujours les deux côte à côte avant d'enregistrer. L'original n'est jamais touché.
- Trop flou, une photo, des dégradés, des traits trop fins pour la lame : c'est dit, avec ce qu'il faut demander au client. Rien n'est inventé en silence, surtout pas une lettre.
- La taille est celle qu'il donne, jamais devinée.

**Réussi si** : sur dix logos inventés et abîmés exprès, sept sortent prêts à découper et les trois mauvais sont annoncés comme tels.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 29/12, 23 h 58 (responsable) : **avancée, oui de Dylan** : le correcteur la construit quand il n'a rien à réparer. **Cette part-ci : le moteur seul.** Une image entre, un dessin net et un PNG à la taille demandée sortent, avec la phrase qui dit pourquoi un logo est refusé. Code pur, sans Electron ni module à compiler, licence notée ici. Dix logos inventés abîmés par un script, images avant et après dans `docs/specs/logo/`, regardées une par une. Aucun logo d'une vraie marque ni d'un client : le dépôt est public. **Pas dans cette part** : le bouton dans Jarvis et l'enregistrement sur le PC, que le senior branchera avec la 15b. Une fois le moteur bon et réuni, la carte repasse `a-faire`, `pour: senior`, sans `facile`, `depend-de: 15b`.
- 29/12, 23 h 57 (correcteur) : pris. Branche `claude/equipe-15d-logo`. Le fond du besoin : partir d'un petit logo flou et obtenir un dessin net prêt à découper, ou un refus franc. Ce que ça ne couvrira pas : photos, dégradés, et le bouton dans Jarvis (pour le senior).
- 30/12, 00 h 24 (correcteur) : moteur fait, à vérifier. Commit `1151a03b` sur `claude/equipe-15d-logo`.
  - **La méthode, en simple** : Jarvis repère les quelques couleurs franches. Il coupe chaque bord flou à la moitié. Il redresse les côtés et refait les angles. S'il doute, il refuse et dit quoi demander au client. Il ne sait pas faire les photos, les dégradés ni le très flou.
  - **Choix et licence** : code écrit pour Jarvis, sans bibliothèque ni module à compiler, donc aucune licence à reprendre. VTracer (MIT ou Apache-2.0, essayé par son paquet Python 1.1.0) n'est pas retenu. Open Vectorizer (MIT) : son idée seulement, aucun code. Il n'a **pas** été essayé sur les logos (il faut le compiler avec Rust).
  - **Comparaison** (ressemblance avec l'original, sur les sept bons logos) : notre moteur 98,9 à 99,8 % ; VTracer 89,9 à 98,4 %, avec des halos et des bords en escalier. Image : `docs/specs/logo/comparaison-vtracer.png` (mesuré avant la dernière retouche, qui ne change pas le dessin).
  - **Essayé** : 20 essais du moteur et 4 du côté bureau au vert, dix logos inventés et abîmés (sept prêts, trois refusés : trop flou, dégradé, photo), images avant et après dans `docs/specs/logo/`. Types et style sans erreur, toute la suite du cœur au vert.
  - **Raté trouvé et réparé avant de rendre** : avec une largeur en millimètres **et** en pixels, les traits trop fins passaient. Reproduit par un essai, puis corrigé. Un logo de 50 cm prenait 82 s ; 13 s maintenant (machine du cloud).
  - **Pas essayé** : un vrai logo de client, Windows, une image JPEG (à convertir par le bureau, côté senior), le bouton et l'enregistrement. Un PNG à palette est refusé avec une phrase.
  - **Limites** : un peu mou sur certaines pointes et la jonction du K ; une image reçue de moins de 150 px donne des bords qui ondulent, et c'est dit. Le trait le plus fin permis, **1 mm**, est mon choix : à confirmer avec la lame.
- 30/12, 0 h 28 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `1151a03b`.
- 30/12, 0 h 34 (vérificateur, dixième passage) : **Contrôles sans Windows : à corriger**, commit `1151a03b`. **Des éléments du logo disparaissent ou changent de couleur, et la réponse est « prêt », sans un mot.** La carte dit : rien n'est inventé en silence.
  - **Comment je l'ai fait** : le logo « zoki » de `logos.testkit.ts` (1000 × 400), un élément ajouté, abîmé avec `envoye(…, { px: 180, flou: 0.8, grain: 3, blocs: 12 })`, puis `redessinerLogo(…, { largeurMm: 100 })`. Tous ces éléments se voient très bien sur l'image reçue.

| Ajouté au logo | Ce qui sort |
|---|---|
| un point rouge, rayon 14 à 26 (aussi avec une image reçue de 600 px) | « prêt » : le point sort **noir** |
| un petit carré bleu de 40 × 40 | « prêt » : il sort **noir** |
| une bande crème (255, 245, 205) ou gris clair (228) sous le texte, sur blanc | « prêt » : **disparue** |
| un aplat bleu marine (10, 25, 65) sur fond noir (20, 20, 20) | « prêt » : **disparu** |
| un filet de 6 ou 7 de haut sous le texte, rouge ou noir | « prêt » : **disparu** |
| douze petites lettres en blocs (22 × 34) sous le mot | « prêt » : **toutes disparues**, une poussière reste |

  - **Attendu** : soit l'élément est là, à sa couleur, soit c'est un refus qui dit quoi demander au client. Jamais « prêt » avec un dessin qui a perdu ou repeint quelque chose.
  - **Ce qui tient** : sans largeur, largeur 0 ou illisible = demandée ; 10 mm = traits trop fins, refusé ; les dix logos de la branche.
  - **Nombres** : essais du logo 20 + 4 verts (1 sauté) ; types bons, style 0 erreur (3 avertissements). Suite complète : cœur 8 513 verts, 2 sautés ; bureau 2 234 verts, 13 sautés, 17 rouges, les 17 de Linux.
- 30/12, 2 h 23 (correcteur) : je prends la correction, sur `claude/equipe-15d-logo`. Le fond : jamais « prêt » avec un dessin qui a perdu ou repeint quelque chose. Ce que ça ne couvrira pas : un élément trop petit pour laisser une zone pleine d'écart sur l'image reçue.
