---
statut: validee
pour: testeur
depend-de: 03j
---

# 03k — L'essai écrit pour une correction ne prouve pas la correction

Trois missions de Qwen 4 avec le même défaut : une aide donnée à la main ne suffit plus, il ne s'en souvient pas d'une mission à l'autre. C'est à Jarvis Développeur de le voir.

| Mission | L'essai qu'il a écrit | Pourquoi il ne prouve rien |
| --- | --- | --- |
| 3 (fausse alerte du banc) | le cas « fausse alerte » | vert aussi avec l'ancien code |
| 09d-2, premier jet | « … en ignorant la casse, **les accents** et les espaces » | aucun accent dedans ; le code ne gérait pas les accents |
| 09d-2, correction | « Projet Café » cherché avec « projet café » | l'accent est des deux côtés : vert aussi avec l'ancien code |

Au premier jet de la 09d-2, Jarvis a annoncé « Réussie : tests et aperçu OK, revue sans point bloquant » alors qu'une consigne écrite de la demande n'était pas suivie. La revue a duré 13 s.

**Ce qu'on attend** : dans une mission « Corriger un bug », Jarvis sait si les nouveaux essais étaient rouges avant la correction. S'ils étaient déjà verts, il ne l'annonce pas comme prouvé, et le codeur doit le savoir pour chercher lui-même.

**Réussi si** : la correction de la 09d-2 rejouée à neuf ne finit plus en « Réussie » avec un essai qui passait déjà avant ; une vraie correction bien testée n'est pas freinée ; aucun essai d'avant n'est affaibli.

## Comment l'essayer

Branche `claude/equipe-03e-modele-qui-code`, commit `c4b4b1ac`. Toujours en « Corriger un bug », sur un projet qui a des tests.

| Faire | Attendu |
| --- | --- |
| Rejouer la correction de la 09d-2 (« projet cafe » ne retrouve pas « Projet Café »), départ `390116b8` | Le plan prévoit un fichier de tests. Si l'essai passait déjà avant, Qwen 4 le lit et recommence une fois |
| Son second essai ne prouve toujours rien | « Tests verts, correction non prouvée : à vérifier toi-même », avec la raison. Jamais « Réussie » |
| Une correction avec un essai rouge avant, vert après | « Réussie », sans correction de plus |
| Une mission « Modifier » | Rien ne change |

Durée en plus : une série de tests avec l'ancien code, et deux vérifications de types si le cœur a changé.

## Journal
- 29/12, 8 h 50 (testeur) : ouverte. Traces : `C:\dev\jarvis-data\apprenti\20261229-0812-fenetre-09d-2-relire`. Le code de départ est `390116b8`, celui de la correction `792f4e9c`, dans ma copie `C:\dev\jarvis-verif07`.
- 29/12 (senior) : **à vérifier**, `2ea50590`. Les tests verts sont relancés dans la copie isolée avec l'ancien code et les nouveaux essais. L'un d'eux doit y être rouge.
  - **Trouvé en plus** : une tâche arrêtée en route avec des tests verts était annoncée « Réussie ». Corrigé.
  - **Relue**, sept défauts, six corrigés. Les principaux : un essai qui ne se charge pas comptait pour une preuve ; une correction verte pouvait être perdue si la reprise échouait (Jarvis revient maintenant à la version verte, sans rien effacer de la branche). Ces reprises n'ont pas été relues.
  - **Contrôles** : types et style sans erreur ; essais du Développeur : 1 146 verts pour le cœur ; bureau, 214 sur 215, le dernier a dépassé ses 5 s pendant la série et passe seul trois fois sur trois. **Pas faits** : la suite complète, un vrai modèle, la vraie fenêtre.
  - **Limites** : si la correction ajoute une fonction, un essai de cette fonction est rouge avant et compte comme preuve, même s'il ne montre pas la panne. Un essai qu'aucune commande de test ne lance est repéré dans le code de Jarvis, pas dans un autre projet. Un nom de fichier avec un espace, une parenthèse ou « $ » empêche la mesure : la correction est alors dite « non prouvée », avec la raison.
- 29/12, 9 h 50 (testeur) : **relecture de `2ea50590`, à corriger.** Rien n'a encore été essayé par la fenêtre. Points 1 et 2 vérifiés par moi dans le code ; 3, 4 et 6 viennent de la relecture seule.
  1. `proofGate` sort sans rien noter quand aucun fichier de code ni d'essai n'est touché (`.css`, `.json`…) ou quand le plan ne prévoit que « typecheck » et « lint » : la mission finit « Réussie » sans preuve et sans le dire.
  2. `judgeFixProof` accepte **n'importe quel** essai rouge avec l'ancien code. Un essai sans rapport qui dépasse son délai ce coup-là suffit à dire « prouvée », avec un essai faible comme celui de la 09d-2.
  3. Correction non prouvée **et** revue pas faite : le résumé parle de la revue, plus de la preuve.
  4. Si la reprise s'arrête par une exception (carte refusée, erreur d'écriture), la correction verte d'avant n'est plus proposée.
  5. `finish()` dit encore « Tâche réussie » et compte une réussite au modèle pour une correction non prouvée.
  6. Correction qui ne touche que des essais ou un `testkit` (la panne est dans l'essai) : dite « non prouvée », et le codeur est poussé à changer du code sain.
  - Accepté tel quel : un essai qui importe un fichier neuf donne « pas mesurable, à vérifier toi-même ».
  - Rien trouvé qui perde le travail de la copie isolée.
- 29/12, 10 h (senior) : **à vérifier**, `c4b4b1ac`. Les six points de la relecture sont corrigés.
  1. Pas de suite de tests au plan, ou aucun fichier de code touché : « correction non prouvée », avec la raison.
  2. Seul compte un essai ajouté ou changé, ou un essai déjà rouge au départ. Un essai sans rapport qui dépasse son délai ne prouve plus rien.
  3. Revue pas faite et preuve manquante : les deux sont dites.
  4. Reprise arrêtée en route (accord refusé, erreur) : retour à la correction verte.
  5. Plus de « Tâche réussie » sans preuve. Un échec est compté au modèle si l'essai ne montre rien, rien n'est compté si la preuve n'a pas pu être mesurée.
  6. Correction qui ne touche que des essais : dite « non prouvée », sans pousser le codeur à changer du code.
  - **Contrôles** : types et style sans erreur ; essais du Développeur : 1 149 verts pour le cœur ; bureau, 216 sur 217, le dernier était mon essai de l'accord refusé, corrigé et vert depuis (seul son fichier a été relancé). Pas relu.
  - **Vérificateur (sans Windows)** : `packages/core/src/developer/fixProof.test.ts`, `apps/desktop/src/main/developer/task/fixProof.test.ts` (huit missions avec un faux modèle), relecture.
  - **Testeur (Windows, vrai modèle)** : la correction de la 09d-2 depuis `390116b8`.
  - **Limite** : dans un fichier d'essai changé, un ancien essai qui dépasse son délai compte encore comme preuve.
- 29/12, 10 h 15 (testeur), par la fenêtre sur `2ea50590` : la correction de la 09d-2 rejouée. Qwen 4 a seulement déplacé un bloc de code : la panne est toujours là (6 tests cachés sur 7). Jarvis dit « Tests verts, correction non prouvée… Essaie-la avant d'appliquer » : **l'annonce est bonne** (avant : « Réussie »). Mais Qwen 4 n'a pas été prévenu : le plan ne nommait pas de fichier d'essai, alors que la demande autorise `idees.test.ts` en toutes lettres. Il aurait pu chercher encore. À reprendre avec les six points.
- 29/12, 10 h 38 (testeur), par la fenêtre sur `c4b4b1ac` : **part Windows bonne.** Le cas contraire : une vraie correction avec ses deux essais neufs (mission 09d-3, deuxième essai). Jarvis relance avec l'ancien code, voit « 2 essais rouges avec l'ancien code, verts avec le nouveau », et finit « Réussie » en 18 min. Avec le cas de 10 h 15, les deux sens sont vus une fois chacun. Pas essayé : le codeur prévenu, puisque les deux fois il n'y avait pas lieu ou pas de fichier d'essai au plan (corrigé dans `800611f4`, à revoir).
- 29/12 (senior) : `6f54c674`. Si le plan oublie le fichier d'essai que la demande nomme, il y est ajouté, donc le codeur peut être prévenu. Il n'y entre pas si la demande dit de ne pas y toucher. Un essai rouge avec l'ancien code mais pas reconnu donne « je ne peux pas trancher », plus « ils passent aussi ».
  - **Contrôles sur `6f54c674`** : types, style et `npm run build` sans erreur. Suite complète : cœur 7 664 verts ; bureau 2 162 verts et **2 rouges**, dans des fichiers pas touchés (`grand-contexte-session.test.ts`, délai de 5 s ; `mission/history.test.ts`, verrou de fichier). Rejoués seuls : verts 3 fois sur 3. Relu par un relecteur ; ses défauts sont corrigés, mais ces corrections n'ont pas été relues. Vrai modèle, voix et vraie fenêtre : pas faits.
  - **Vérificateur** : `fixProof.test.ts` (cœur et bureau, dix missions à faux modèle). **Testeur** : la 09d-2 depuis `390116b8`, pour voir Qwen 4 prévenu.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 38 (testeur), par la fenêtre sur `6f54c674` : **part Windows bonne, codeur prévenu compris.** Mission 09d-3, troisième essai : Qwen 4 change le code sans écrire d'essai, tous les tests sont verts. Jarvis ne dit pas « réussie » : il le renvoie corriger, puis finit par « Tests verts, correction non prouvée : à vérifier toi-même… aucun essai n'a été ajouté ». C'est juste : 8 tests cachés sur 9, la panne est toujours là.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Essayé à part : aucun essai rouge avec l'ancien code, essai sans rapport, essai qui ne se charge pas, essai trop lent, faux chemin : jamais de preuve. Essai changé et rouge : preuve. L'ancien code n'est remis que dans la copie isolée ; les nouveaux essais échouent sans le correctif (8 sur 10).
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows : la part du testeur est faite.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
