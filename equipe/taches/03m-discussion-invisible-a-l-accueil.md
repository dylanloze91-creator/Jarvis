---
statut: validee
pour: testeur
depend-de: 03i
---

# 03m — À l'accueil, la discussion n'a plus de place

**PRIORITÉ 1.** Vu dans la fenêtre d'essai en 1360 × 860, tableau de bord ouvert, page d'accueil.

| À l'écran | Hauteur de la discussion |
| --- | --- |
| Avec la carte « Nouveau : adapte Jarvis à toi en 2 minutes » | **0 pixel** : ni la réponse, ni la carte de mission, ni « Lancer » ne se voient |
| Sans cette carte | 102 pixels, pour 552 de contenu : trois lignes |

Une réponse arrive et on ne le sait pas. Les cartes de confirmation passent peut-être au même endroit : à regarder. Ce n'est pas nouveau dans cette branche, mais ça empêche de se servir de la discussion en grand.

**Réussi si** : dès qu'il y a un message, la discussion prend la place (orbe et tuiles réduites, ou rangées) ; la dernière réponse et une carte de mission entière se voient en 1360 × 860 et à 1100 × 700 ; discussion vide, l'accueil reste celui d'aujourd'hui ; la petite fenêtre ne change pas.

## Comment l'essayer

**Sans Windows (vérificateur)** : relire `Dashboard.tsx` et `dashboard.css` ; l'aperçu se lance avec `npx vite --config vite.ui.config.ts` dans `apps/desktop`, puis `?scene=chat-mission-proposal` et `?scene=google-confirm`.

**Windows (testeur)** :

| Faire | Attendu |
| --- | --- |
| Écrire une demande de code à l'accueil, en 1360 × 860 puis 1100 × 700 | Tuiles rangées, petite orbe en haut, réponse et carte entières avec « Lancer » |
| « Nouvelle conversation » | L'accueil d'avant, avec ses tuiles |
| Une confirmation de Développeur sans aucun message | Elle se voit en entier |
| Petite fenêtre | Comme avant |

## Journal
- 29/12, 10 h 15 (testeur) : ouverte. Image : `C:\dev\jarvis-data\apprenti\03m-discussion-invisible.png`.
- 29/12 (senior) : **à vérifier**, `6f54c674`. Mesuré dans l'aperçu de l'interface, pas dans la vraie fenêtre : la discussion fait 508 pixels en 1360 × 860 et 348 en 1100 × 700 avec une carte de mission, contre 0 avant. Une carte de confirmation se lit en entier, boutons compris, en 1100 × 700.
  - Accueil vide : inchangé, donc toujours serré avec la carte « adapte Jarvis à toi ».
  - **Contrôles sur `6f54c674`** : types, style et `npm run build` sans erreur. Suite complète : cœur 7 664 verts ; bureau 2 162 verts et **2 rouges**, dans des fichiers pas touchés (`grand-contexte-session.test.ts`, délai de 5 s ; `mission/history.test.ts`, verrou de fichier). Rejoués seuls : verts 3 fois sur 3. Relu par un relecteur ; ses défauts sont corrigés, mais ces corrections n'ont pas été relues. Vrai modèle, voix et vraie fenêtre : pas faits.
- 29/12, 11 h 01 (testeur), par la fenêtre sur `6f54c674` : **part Windows bonne.** 1360 × 860 : la discussion fait 566 pixels, la carte de mission se voit en entier avec « Lancer ». 1100 × 700 : 406 pixels, et la zone de saisie reste à l'écran. « Nouvelle conversation » ramène l'accueil et ses tuiles. Petite fenêtre : la discussion s'affiche normalement. Pas essayé : la carte de mission entière en 1100 × 700, la confirmation de Développeur sans message, et la carte « adapte Jarvis à toi », qui n'est plus affichée dans mes données d'essai. Trouvé à côté : carte 03n.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Écran regardé dans l'aperçu (navigateur, 720 × 520 à 1920 × 1000) : dès qu'on se parle la discussion prend la place, « Lancer » et « Autoriser » se voient et se cliquent.
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows : la part du testeur est faite.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
