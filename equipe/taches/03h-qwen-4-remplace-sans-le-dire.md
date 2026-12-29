---
statut: validee
pour: testeur
depend-de: 03e
---

# 03h — La carte dit « Qwen 4 », un autre modèle écrit

**PRIORITÉ 1** (carte 03c). Le défaut de la 03b revient par la fenêtre.

**Ce que j'ai fait** : Qwen 4 (`qwen4-code`) réglé comme codeur, et choisi **aussi** dans la liste du haut de Développeur, comme le ferait n'importe qui. Puis la demande dans la discussion ordinaire, « Lancer ».

**Ce que j'ai vu** :
- la carte de mission affiche « Modèle Codeur : qwen4-code:latest » ;
- la mission enregistre `qwen3.6:35b-a3b-coding` comme codeur ;
- dans la discussion, rien ne le dit, ni avant « Lancer » ni après. Seul l'onglet Développeur l'écrit, une fois la mission partie : « Codeur : qwen3.6… à la place du modèle de discussion qwen4-code ».

Un essai. **Attendu** : le modèle affiché avant « Lancer » est celui qui écrit. S'il ne peut pas écrire, c'est dit sur la carte, avant.

**Réussi si** : Qwen 4 choisi pour coder écrit vraiment, que la discussion utilise le même modèle ou un autre ; et le nom affiché sur la carte est toujours celui enregistré par la mission.

## Comment l'essayer

| Faire | Attendu |
| --- | --- |
| Choisir `qwen4-code` pour coder et pour discuter, demander du code dans la discussion | La carte nomme `qwen4-code`, et c'est lui qui écrit |
| Changer le modèle qui code après l'affichage de la carte, puis « Lancer » | La carte donne le nouveau nom ; il faut cliquer une seconde fois. Pareil dans Développeur |
| Une mission avec un modèle remplacé, puis une autre sans | La ligne « à la place de » de la première n'est plus là |

## Journal
- 29/12, 0 h 57 (testeur) : ouverte.
- 29/12, 1 h 02 (testeur) : deuxième mission, discussion sur un autre modèle (`qwen2.5:3b`) : Qwen 4 garde bien sa place, rien n'est remplacé. Mais la ligne « Codeur : qwen3.6… à la place de… » de l'ancienne mission reste affichée en bas de la nouvelle : on croit encore à un remplacement.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code` (une seule branche pour 03e à 03i).
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
- 29/12, 8 h 40 (testeur) : une mission par Développeur : `qwen4-code` affiché avant « Lancer », enregistré, et nommé dans le bilan. À savoir : les autres étapes suivent « Modèle par rôle » (plan par `qwen3-coder:30b`, diagnostic et revue par Ornith), sans que l'écran le dise. Reste : même modèle pour la discussion, et changement de modèle après l'affichage de la carte.
- 29/12, 10 h 15 (testeur), par la fenêtre sur `2ea50590` : **part Windows bonne.** Modèle changé après l'affichage de la carte : elle donne le nouveau nom et demande un second clic (2 sur 2). Plus de ligne « à la place de ». La carte de la discussion ordinaire nomme aussi `qwen4-code`. Pas essayé : `qwen4-code` choisi pour coder **et** pour discuter.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Lu, et essayé à part : le modèle choisi dans « Modèle par rôle » reste celui des étapes de correction, ajout, nouveau projet et document, même contre l'historique ; les nouveaux essais échouent sans le correctif (2 rouges).
  - Nombres de la branche : types bons, style 0 erreur (3 avertissements) ; cœur 7 664 verts, 2 sautés ; bureau 2 146 verts, 17 rouges, 12 sautés. 16 rouges sont les mêmes sur `claude/equipe` sous Linux ; le 17e (`essai.test.ts`, « coupe ce qui est à la Live ») ne vient que de Linux : le chemin `C:\dev\Jarvis` n'y est pas cherché.
  - Reste sous Windows : choisir `qwen4-code` à la fois pour la discussion et pour le code, lancer une mission : la carte doit dire `qwen4-code`, et le bilan le même nom.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
