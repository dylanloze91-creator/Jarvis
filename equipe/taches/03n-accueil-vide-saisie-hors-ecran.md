---
statut: validee
pour: testeur
depend-de: 03m
---

# 03n — Accueil vide, petite taille : on ne peut pas écrire à Jarvis

Vu dans la fenêtre d'essai, `6f54c674`, tableau de bord en 1100 × 700, après « Nouvelle conversation ».

L'orbe et les tuiles prennent toute la hauteur. La zone de saisie est à 811 pixels du haut, pour une fenêtre de 700 : **elle est hors de l'écran**, et rien ne défile à cet endroit. Le bouton « Envoyer » non plus ne se voit pas. En 1360 × 860, je n'ai pas mesuré l'accueil vide.

La 03m n'a changé que l'accueil avec des messages : ce défaut existait sans doute avant, mais je n'ai pas mesuré l'ancienne version.

**Réussi si** : discussion vide, en 1100 × 700 et en 1360 × 860, la zone de saisie et « Envoyer » se voient en entier, avec et sans la carte « adapte Jarvis à toi ».

## Comment l'essayer

**Sans Windows (vérificateur)** : relire `dashboard.css` et `Dashboard.tsx`. L'aperçu : `npx vite --config vite.ui.config.ts` dans `apps/desktop`, sans `?scene`.

**Windows (testeur)** : discussion vide, en 1100 × 700 et 1360 × 860, avec et sans la carte « adapte Jarvis à toi ».

| Regarder | Attendu |
| --- | --- |
| Zone de saisie et « Envoyer » | Visibles en entier |
| Tuiles | S'il manque de la place, elles défilent à la molette |
| « C'est parti », « Plus tard », « Ne plus me le proposer » | Sur une ligne, cliquables |

## Journal
- 29/12, 11 h 01 (testeur) : ouverte.
- 29/12 (senior) : **à vérifier**, `07e4da78`, branche `claude/equipe-03e-modele-qui-code`. Dans l'aperçu, avec la carte d'accueil : avant, la saisie finissait à 930 pixels pour 700, et à 924 pour 860. Maintenant 648 et 808 ; aussi visible en 1280 × 720 et 1920 × 1000. L'orbe est plus petite sous 900 pixels de haut.
  - **Limite** : en 1100 × 700 avec la carte, une seule rangée de tuiles se voit, coupée en bas ; les autres défilent.
  - **Contrôles** : types et style sans erreur, 11 essais du bureau liés verts ; suite complète pas refaite, pas relue. Sans la carte d'accueil : pas mesuré. Vraie fenêtre : PAS FAIT.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 38 (testeur), par la fenêtre sur `07e4da78` : **part Windows bonne** sans la carte d'accueil. 1100 × 700 : saisie de 587 à 629 pixels, « Envoyer » visible ; 1360 × 860 : de 747 à 789. Pas essayé : avec la carte « adapte Jarvis à toi », absente de mes données d'essai.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Écran regardé dans l'aperçu avec la carte « adapte Jarvis à toi » : la saisie reste à l'écran en 1100 × 650, 1100 × 700, 1280 × 720, 1360 × 860 et 1920 × 1000.
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows : la vraie fenêtre, sur un profil neuf où la carte « adapte Jarvis à toi » est là.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
