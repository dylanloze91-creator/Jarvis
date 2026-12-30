---
statut: validee
pour: testeur
repare: testeur
depend-de: 03o
---

# 03p — Qwen 4 n'écrit rien : la mission s'arrête, et personne ne sait pourquoi

Vu dans la fenêtre d'essai, 29/12, mission 7 (`supports.ts`, un fichier neuf), version avec `b43ed64f`.

Le plan est bon. Qwen 4 travaille 3 min 38, n'écrit aucun fichier, et la mission s'arrête : « Échec : Arrêtée avant la fin : Tâche arrêtée : Le modèle n'a rien modifié... ».

| Constat | Attendu |
| --- | --- |
| Rien ne dit ce que Qwen 4 a fait pendant 3 min 38 : ni ses lectures, ni sa réponse, ni pourquoi il s'est arrêté. Le dossier de la mission n'en garde rien | La fin de sa réponse et le nombre d'actions, gardés avec la mission et lisibles |
| Dix minutes de plan et de tests perdues pour un seul passage vide | Une seconde chance avant d'arrêter, en lui disant qu'aucun fichier n'existe encore. Une seule |
| Trois morceaux de phrase et « ... » à la fin | « Échec : Qwen 4 n'a écrit aucun fichier. Ta copie n'a pas changé. » |

**Bon** : l'échec est annoncé honnêtement et la copie n'est pas touchée.

Vu une fois. La même mission est relancée telle quelle ; la suite est notée ici.

**Réussi si** : avec un faux modèle qui n'écrit rien, puis écrit : la mission va au bout ; rien deux fois : échec clair, avec la fin de sa réponse.

## Comment l'essayer

Branche `claude/equipe-03o-methode`, `fb6c88af`.

**Sans Windows** : `correctionPourRien.test.ts`, faux modèle.

| Cas | Attendu |
| --- | --- |
| Rien d'écrit, puis un fichier | La mission va au bout |
| Rien d'écrit deux fois | « Échec : Qwen 4 n'a écrit aucun fichier, même relancé. Ta copie n'a pas changé. » ; l'étape et le rapport gardent, pour chaque passage, le nombre d'actions et la fin de sa réponse |
| Une carte de confirmation refusée | Pas de seconde chance ; « rien n'est écrit, la carte de confirmation n'a pas été acceptée » |

**Testeur** : rien à provoquer exprès. Relance la mission 7 ; si elle n'écrit encore rien, « Ce que le modèle a fait » dans le rapport dit pourquoi.

## Journal
- 29/12, 13 h 31 (testeur) : ouverte.
- 29/12, 14 h 16 (senior) : **à vérifier**, `fb6c88af`, branche `claude/equipe-03o-methode`.
  - **La cause** : un passage vide arrêtait la mission tout de suite, et la réponse du modèle n'était gardée nulle part. Pourquoi Qwen 4 n'a rien écrit ce jour-là reste inconnu ; la prochaine fois, ce sera lisible.
  - **Contrôles** : suite complète verte (cœur 7 719, bureau 2 172), style et build bons. Une relecture : une écriture refusée passait pour « rien d'écrit » ; corrigé, avec son essai.
  - **Testé en vrai** : PAS FAIT. **Pas couvert** : un nouveau projet fait fichier par fichier garde le message d'avant, sans seconde chance.
- 29/12, 15 h 05 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `fb6c88af`.
- 29/12, 15 h 42 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `fb6c88af`.
  - Types bons, style 0 erreur (3 avertissements) ; cœur 7 718 verts, 2 sautés ; bureau 2 154 verts, 17 rouges, 12 sautés (les 17 rouges de Linux).
  - Les trois cas de la carte passent, et leurs trois essais ratent avec l'ancien `taskFlow.ts`.
  - Reste sous Windows : la mission 7 avec Qwen 4 ; lire « Ce que le modèle a fait » si elle n'écrit rien. La branche part de `b43ed64f`, avec le défaut de la 03g : ne pas la fusionner sans lui réglé.
- 29/12, 16 h 17 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `7160023a`.
- 29/12, 16 h 21 (testeur) : **bon en vrai**, sans rien provoquer. Mission 7 de zéro, Qwen 4 n'a rien écrit : seconde chance donnée, puis le compte des actions des deux passages est affiché dans la fenêtre. C'est ce qui a fait trouver la 03r.
- 29/12, 16 h 41 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `7160023a` (ce qui a changé depuis `fb6c88af` ne touche que la vérification des cas ; les essais de la 03p sont verts). Avec `claude/equipe`, la 03g et la 08b : types bons, style 0 erreur (3 avertissements) ; cœur 7 873 verts, 2 sautés ; bureau 2 161 verts, 12 sautés, 17 rouges, les 17 de Linux.
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `6ff4bed8`.
- 29/12, 18 h 58 (vérificateur, cinquième passage) : **Contrôles sans Windows** : bon, **commit** `6ff4bed8` (ses essais sont verts dans la suite du cœur, 8 652 verts). Même branche que la 03o, renvoyée : à fusionner avec elle.
- 30/12, 1 h 13 (vérificateur, dixième passage) : **Contrôles sans Windows** : bon, **commit** `90f4887b` (la branche de la 03t, qui porte la 03p réunie avec la commune ; réunion relue, ses essais sont verts dans la suite).
- 30/12, 12 h 44 (testeur) : **même mal, au plan cette fois, vu deux fois le 30/12** (3080 et machine louée) : aucun plan, et une raison fausse, « Aucun critère requis n'a été observé ». Je le répare moi-même, branche `claude/equipe-03p-plan-relance` : la relance peut relire des fichiers puis doit répondre, et la vraie raison est affichée. Essais en cours, rien d'envoyé.
- 30/12, 12 h 51 (testeur) : **plan raté, réparé par moi, à contrôler par un autre** : branche `claude/equipe-03p-plan-relance`, `5a82e45a`, partie de `claude/equipe` (sans la 03o).
  - **Fait** : la relance d'un plan illisible peut relire des fichiers pendant deux tours, puis le troisième se fait sans outil, pour qu'il réponde. Un arrêt sans aucun essai lancé dit sa vraie raison (`evidence.ts`).
  - **Mesuré ici** : types bons, style bon sur les fichiers touchés, `evidence` et `toolLoop` 22 verts, `taskWorkflow` 8 verts. Sur l'ancien code, deux des trois nouveaux essais échouent ; le troisième (toujours pas de plan) passait déjà.
  - **Pas fait** : la suite complète, ni un essai avec le vrai Qwen 4.
- 30/12, 13 h 01 (vérificateur, dix-huitième passage) : je prends la carte, contrôles sans Windows de `5a82e45a`.
- 30/12, 13 h 33 (vérificateur, dix-huitième passage) : **Contrôles sans Windows : bon**, commit `5a82e45a`. Non fusionnée : le reste demande le vrai Qwen 4 (`pour: testeur`).
  - **Essayé avec un faux modèle**, dix conduites à la relance : plan tout de suite, même fichier relu sans fin, écriture tentée, fichier absent, chemin hors du dépôt, du texte au lieu du plan, JSON cassé, réponse vide. La relance n'a que les trois outils de lecture, le troisième tour est sans outil, rien n'est écrit, et l'arrêt dit sa raison.
  - **Sans la correction**, un essai neuf du bureau et celui du cœur sont rouges. Suite complète avec la version commune : types bons, style 0 erreur, cœur 9 135 verts, bureau 2 318 verts, 12 sautés, 17 rouges, ceux de Linux.
  - **Pas essayé** : Windows, vrai modèle.
- 30/12, 14 h 21 (responsable) : **elle passe, à réunir** avec la 03o, même version essayée.
- 30/12, 14 h 46 (testeur) : **le défaut est revenu avec la version d'avant** (`7b77bfe7`, sans la réparation) : mission 8, 14 h 37, arrêtée au plan en 1,9 min. À la relance, Qwen 4 écrit « Let me quickly check what exists » et rend un tour sans plan ; Jarvis dit encore « Aucun critère requis n'a été observé ». C'est le cas que répare `5a82e45a`. Relancée à 14 h 46 avec la réparation.
- 30/12, 15 h 11 (testeur) : mission 8 relancée avec la réparation : plan rendu du premier coup en 23 s. **La relance n'a donc pas servi** : la réparation n'est toujours pas vue avec le vrai Qwen 4, mais elle n'a rien gêné.
- 30/12, 15 h 59 (testeur) : **réunie dans `claude/equipe`**, avec la 03o (nombres de la suite sur la 03o). À savoir : la relance du plan n'a pas encore été vue avec le vrai Qwen 4 ; les deux missions lancées avec elle ont rendu leur plan du premier coup.
