---
statut: validee
pour: testeur
depend-de: 03e
---

# 03f — Développeur : on ne voit pas où écrire, et le dossier validé est oublié

**PRIORITÉ 1** (carte 03c). Deux problèmes à l'ouverture de l'onglet Développeur, même version que la 03e. Images : `C:\dev\jarvis-data\apprenti\03f-champ-invisible.png`.

| Ce que j'ai fait | Ce que j'ai vu | Ce qu'un humain attendait |
| --- | --- | --- |
| Ouvrir Développeur, tableau de bord, fenêtre 1360 × 860 | La liste des 23 modèles et les raccourcis prennent presque tout. Le champ « Décris ce que tu veux… » et « Envoyer » sont **hors de l'écran**. Il faut deviner de replier les deux blocs du haut | Voir tout de suite où écrire, sans rien replier |
| Même chose en petite fenêtre | Pareil : aucun champ visible | Pareil |
| Réglages du panneau : taper ma copie, « Vérifier ce dossier » | Tout est vert. Mais `repoPath` reste vide dans les réglages, et après fermeture la phrase jaune revient : « Choisis et vérifie d'abord la copie de travail ». 2 fois sur 2 | Un dossier vérifié est gardé |
| Lire cette phrase jaune | Elle envoie vers « Réglages → Développeur », qui n'existe pas sous ce nom dans les Réglages | Un bouton qui mène au bon endroit |

**Réussi si** : à l'ouverture, dans les deux tailles de fenêtre, le champ de demande est visible sans rien toucher ; le dossier choisi tient après un redémarrage.

## Comment l'essayer

| Faire | Attendu |
| --- | --- |
| Ouvrir Développeur en 1360 × 860, puis en petite fenêtre (720 × 520) | « Décris ce que tu veux… » et « Envoyer » se voient sans rien replier |
| « Réglages » du panneau, vérifier ta copie, aller à l'accueil, revenir | La copie est gardée, pas de phrase jaune |
| Fermer, rouvrir, lancer une mission depuis la discussion sans ouvrir Développeur | Elle part |
| Répondre aux questions d'une mission après un redémarrage | Les réponses partent |
| Sans copie choisie | Un bouton « Choisir la copie de travail » à côté de la phrase |

## Journal
- 29/12, 0 h 51 (testeur) : ouverte.
- 29/12, 0 h 57 (testeur) : conséquence de l'oubli du dossier : après un redémarrage, « Envoyer les réponses » d'une mission en attente ne fait rien, avec seulement la phrase jaune en haut. La mission est bloquée tant que le dossier n'est pas vérifié à nouveau.
- 29/12, 1 h (testeur) : même avec le dossier écrit à la main dans les réglages, une mission lancée depuis la discussion après un redémarrage est refusée tant qu'on n'est pas repassé par « Vérifier ce dossier ».
- 29/12, 1 h 02 (testeur) : l'oubli arrive aussi **sans redémarrer** : aller à l'accueil et revenir dans Développeur suffit, et mes quatre réponses aux questions ne sont pas parties. Un dossier écrit dans les réglages est remis à vide par Jarvis lui-même. Revérifier puis répondre sans quitter la page marche.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code` (une seule branche pour 03e à 03i).
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
- 29/12, 8 h 12 (testeur) : par la fenêtre : champ et « Envoyer » visibles en 720 × 520 et en 1360 × 860 sans rien replier ; la copie vérifiée tient après un redémarrage, plus de phrase jaune ; sans copie, le bouton « Choisir la copie de travail » est là. Reste : mission depuis la discussion et réponses aux questions après un redémarrage.
- 29/12, 9 h (testeur) : **un défaut**, sur la branche à jour. Si la copie choisie est en 5.0.85 et Jarvis en 5.0.86, Développeur s'ouvre sur ses réglages avec « Choisis et vérifie d'abord la copie de travail » (3 démarrages sur 3), alors qu'elle est choisie. La vraie raison (« Copie en 5.0.85, plus ancienne que le Jarvis installé ») n'est écrite que plus bas, dans les réglages. Dylan y aura droit à chaque nouvelle version. Attendu : la phrase jaune dit la vraie raison et quoi faire. Copie mise à jour : tout est normal après redémarrage. Image : `C:\dev\jarvis-data\apprenti\03f-jaune-revient.png`.
- 29/12 (senior) : **défaut corrigé**, `2ea50590`. La phrase jaune dit « Ta copie de travail est choisie (…), mais elle ne convient pas : Copie en 5.0.85, plus ancienne que le Jarvis installé (5.0.86). Mets-la à jour (git pull)… » et les réglages ne s'ouvrent plus tout seuls dans ce cas. Une fois la copie à jour, refaire la demande suffit, sans redémarrer. À essayer : copie en retard d'une version, puis mise à jour Jarvis ouvert. Essai automatique vert pour la phrase ; pas vu à l'écran.
- 29/12, 9 h 50 (testeur) : relecture de `2ea50590`, **un point à vérifier et corriger** : après la mise à jour de la copie, Jarvis ouvert, « Analyser », une question sur le code et « Installer » liraient encore l'ancien contrôle (`guard(true)`, `controller.ts`) et rediraient « refais ta demande ». La discussion et les missions, elles, relisent la copie. L'essai par la fenêtre reste à faire.
- 29/12, 9 h 58 (testeur) : par la fenêtre, sur `2ea50590` : copie en 5.0.85, la phrase dit la vraie raison et quoi faire ; copie mise à jour Jarvis ouvert, la demande passe sans redémarrer. **Bon.** Reste le point de la relecture (« Analyser », questions, « Installer »).
- 29/12, 10 h (senior) : **à vérifier**, `c4b4b1ac`. Le point de la relecture était vrai : « Analyser », les questions sur le code, « Installer », le banc réel et les propositions gardaient l'ancien contrôle. Ils relisent maintenant une copie refusée. Vérificateur : `controller.test.ts` (copie mise à jour Jarvis ouvert, puis « Analyser »), vert chez moi. Testeur : la même chose dans la fenêtre.
- 29/12, 10 h 18 (testeur), par la fenêtre sur `c4b4b1ac` : **part Windows bonne.** Copie en 5.0.85 : la vraie raison s'affiche ; mise à jour Jarvis ouvert : une question sur le code et une mission passent sans redémarrer, la phrase jaune disparaît. « Analyser » n'a pas de bouton dans la vue simple : pas essayé, l'essai de `controller.test.ts` en tient lieu. Une mission lancée depuis la discussion ordinaire part aussi.
- 29/12, 11 h 05 (vérificateur) : je prends la carte, contrôles sans Windows sur `6f54c674`.
- 29/12, 11 h 35 (vérificateur) : **Contrôles sans Windows : bon**, `6f54c674`.
  - Sur `6f54c674` : `npm ci`, construction, types et style sans erreur (3 avertissements). Cœur : 7 663 verts, aucun raté, 2 ignorés. Bureau : 2 146 verts, 17 rouges, 12 ignorés. 16 rouges sont les mêmes sur `claude/equipe` (Linux). Le 17e, `essai.test.ts` « coupe ce qui est à la Live », n'est rouge que sur la branche : l'essai attend que `C:\dev\Jarvis` soit vidé, et cette place n'est reconnue que sous Windows. Pas un défaut ; à voir vert sous Windows.
  - Les essais nouveaux de `controller.test.ts` échouent sans la correction. Essai à moi, faux modèle : une mission restée sur ses questions, contrôleur neuf sans « Vérifier ce dossier », les réponses partent et la tâche va au bout, comme sans redémarrage.
  - **Reste sous Windows** : lancer une mission qui pose des questions ; fermer Jarvis ; rouvrir ; « Envoyer les réponses » sans rien revérifier ; la mission doit repartir.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
