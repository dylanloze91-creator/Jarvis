---
statut: a-verifier
pour: verificateur
repare: testeur
depend-de: 03o
---

# 03r — Qwen 4 relit les mêmes fichiers sans jamais écrire

Branche `claude/equipe-03r-tourne-en-rond`, `e96b5ecb`, partie de `7160023a` (03o et 03p dedans).

**Vu** (fenêtre, 29/12, 15 h 57, mission 7 de zéro) : « Qwen 4 n'a écrit aucun fichier, même relancé », deux passages. Grâce à la 03p, le journal montre pourquoi : au premier, quatre fois les trois mêmes fichiers ; au second, 24 recherches « CLAUDE.md » de suite.

**Ce que Dylan veut au fond** : une demande claire donne du code. **Pas couvert** : un Qwen 4 qui écrit, mais faux.

**La méthode, en simple**
1. Qwen 4 avait une petite table de travail : en ouvrant le quatrième fichier, Jarvis retirait le premier, et il allait le rechercher. Sa table est quatre fois plus grande (65 536 jetons, seulement sur un PC de 64 Go).
2. S'il refait plus de trois fois la même demande sans rien écrire, Jarvis ferme les lectures : il ne peut plus qu'écrire. Dès qu'il a écrit, tout se rouvre.
3. S'il s'entête encore, la boucle s'arrête, et le rapport dit pourquoi.
4. Avant la mission, Jarvis cherchait dans le code des mots de la phrase (« Pour », « Il », « Seulement »…). Il ne cherche plus que ce qui a la forme d'un nom de code.

**Mesuré** (vrai modèle, même texte de 10 467 jetons) : 16 384 → 279 jetons/s lus, 9,0 écrits ; 65 536 → 220 et 8,7 ; 131 072 → 180 et 9,0. Carte et mémoire ensemble : 37,0, 37,3 et 37,8 Go. J'ai pris le milieu : assez pour ces fichiers, lecture moins ralentie.

- 29/12, 16 h 21 (testeur, réparation) : **à vérifier**. Cœur `src/developer` et `src/vitesse` : 1 303 verts ; bureau `models`, `task`, `mission` : 121 verts ; types et style bons. Suite complète : PAS FAIT. Vrai Qwen 4 : mission 7 relancée de zéro à 16 h 20, résultat ici ensuite.
  - **Vérificateur** : une relecture utile ne doit pas être coupée (même fichier relu après une écriture, autres lignes du même fichier) ; les corrections (`fix`) ont la même règle ; rien ne change sans `writeTools`.
- 29/12, 16 h 42 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `e96b5ecb`.
- 29/12, 17 h 07 (testeur) : **vrai Qwen 4, dans la fenêtre : bon.** Mission 7 de zéro : chaque fichier lu une fois, `supports.ts` écrit au premier passage, 3 min 45 après le début de l'écriture. Avant, rien en dix minutes. Aucune recherche de « Pour » ou « Il ». La mission rate ensuite pour une autre raison : carte 03s. **Pas vu en vrai** : la fermeture des lectures, il n'en a pas eu besoin.
