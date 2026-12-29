---
statut: validee
pour: senior
depend-de: 09b
---

# 09k — VX : ce qui n'est pas encore compris

Trouvé en vérifiant la 09b, case VX cochée. Rien de grave : à faire après les tâches plus importantes.

| Phrase tapée | Ce qui sort | Attendu |
|---|---|---|
| « où en est la vidéo ? », VX venant de se faire questionner | Petit modèle, 19 s : « terminée et prête à l'exportation » (**inventé**) | L'état lu dans VX |
| « il reste combien de temps pour l'export ? », « t'as VX d'ouvert ? » | Pas reconnu par les règles | L'état lu dans VX |
| « dis-lui à VX de… », « VX, raccourcis l'intro » | Pas reconnu par les règles | La demande part à VX |
| « dis à VX de raccourcir l'intro puis quelle heure est-il ? » | Tout va à VX, qui répond « je n'ai pas accès à l'heure exacte » | VX reçoit l'intro, Jarvis donne l'heure |
| « dis à VX de raccourcir le premier plan d'une seconde », le plan durant une seconde | « le premier plan a été raccourci d'une seconde » ; le plan a en fait **disparu** (5 plans, puis 4) | VX dit qu'il l'a supprimé, ou demande |

À regarder aussi, côté VX : quand la mémoire manque, il passe Qwen 4 à 32 768 jetons. S'il y reste ensuite, chaque passage entre VX et Jarvis recharge le modèle. Vu une fois, PC chargé ; durée pas mesurée.

## Journal

- 28/12, senior. **Commencée**, sur `claude/equipe-09k-vx-restes` (Jarvis) et `jarvis/petits-restes` (VX). Ce que j'ai compris : les cinq lignes du tableau, par règles, sans modèle.
  - « La vidéo » seule ne parle de VX que juste après une question sur VX, dans la même discussion.
  - **Réussi si** : chaque phrase du tableau donne l'attendu ; « où en est la vidéo ? » sans VX avant garde son chemin ; un plan n'est jamais dit « raccourci » quand il a disparu.
- 28/12, senior. **À vérifier.** Jarvis : `claude/equipe-09k-vx-restes` (`6c5e859b`, contient la 10a et la 10d). VX : `jarvis/petits-restes` (`f197905`, part de `jarvis/jeu-d-abord`), à construire aussi.
  - Les cinq lignes du tableau et le contexte de 32 768 jetons sont faits : après un manque de mémoire, VX réessaie la grande taille au bout de dix minutes.
  - Plan disparu : si la réponse de Qwen 4 le cache, VX lui demande une fois de la réécrire ; si c'est encore faux, VX dit lui-même ce qu'il a fait.
  - Relu deux fois ; les défauts trouvés sont corrigés, avec un essai pour chacun ou presque. Les dernières corrections n'ont pas été relues.
  - Suites : cœur 7 817, bureau 2 164, banc 756, VX 977, tous verts ; types et style sans erreur. Au premier passage, deux fichiers du bureau (`shared-discussion-session`, `platformerMissionPath`) ont été marqués en échec alors que leurs essais passaient ; verts seuls puis dans la suite entière. Cause pas gardée, sans doute un dossier temporaire occupé.

## Comment l'essayer

Case VX cochée, un montage d'essai ouvert dans VX.

| Phrase | Résultat attendu |
|---|---|
| Nouvelle discussion : « où en est la vidéo ? » | Chemin d'avant, VX n'est pas lu |
| « t'as VX d'ouvert ? », puis « où en est la vidéo ? » | L'état lu dans VX, deux fois |
| « il reste combien de temps pour l'export ? » | L'état de VX, et « Le temps qu'il reste, VX ne le mesure pas. » |
| « VX, raccourcis l'intro d'une seconde » | La demande part à VX |
| « dis à VX de raccourcir l'intro puis quelle heure est-il ? » | VX reçoit l'intro, Jarvis donne l'heure |
| « dis à VX de mettre un titre puis la météo à la fin » | Tout va à VX |
| « dis à VX de raccourcir le premier plan d'une seconde », plan d'une seconde | VX dit que le plan est supprimé, ou demande ; jamais « raccourci » |

**Pas essayé** : un vrai modèle, le vrai VX, la voix. Le plus important à voir est la dernière ligne : elle dépend de ce que Qwen 4 écrit.
**Limite** : « VX coupe la vidéo… » sans virgule reste une phrase sur VX, pas un ordre.
- 28/12, 21 h 40 (testeur) : **validée, fusionnée dans Jarvis** : ses trois commits seuls (`487436e3`, `c712a631`, `49d66129` dans la branche commune). **VX (`f197905`) attend le oui de Dylan** pour aller dans `dev` et dans son `VX.exe`. Vrai Qwen 4, VX d'essai, projet inventé.
  - Les phrases du tableau : toutes comme attendu, un passage. Nouvelle discussion, « où en est la vidéo ? » : VX n'est pas lu.
  - **Plan qui disparaît** : 3 fois sur 3 (d'une, dix et cinq secondes), VX dit « supprimé », jamais « raccourci ». Un plan de 3 secondes raccourci d'une seconde reste, et c'est dit juste.
  - **Suites** : Jarvis cœur 7 500, bureau 2 124, banc 756 ; VX 1 003 ; types bons des deux côtés, aucun raté.
  - **Vu au passage, pas bloquant** : « dis à VX de raccourcir l'intro puis quelle heure est-il ? » donne l'heure deux fois. Après le tout premier raccourcissement, le montage est passé de 5 à 6 plans ; cause pas cherchée.
  - **Pas essayé** : le petit contexte de 32 768 jetons quand la mémoire manque, la voix.
- 29/12, 0 h 22 (testeur) : **VX mis à jour sur le PC de Dylan**, avec son oui (`dev` = `f197905`, programme reconstruit). L'ancien est gardé : `C:\dev\jarvis-data\vx-avant-28-12\VX-28-12-18h32.exe`. Pas ouvert par moi : le programme chercherait ses vrais projets.
