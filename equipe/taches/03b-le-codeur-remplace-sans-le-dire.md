---
statut: validee
pour: senior
depend-de: rien
---

# 03b — Le modèle de code choisi est remplacé sans le dire

Vu par le testeur le 28 décembre, dans les traces de l'apprenti. **À faire avant les autres : tant que c'est là, on ne sait pas ce que vaut Qwen 4 en code.**

- Tapé : `apprenti.mjs --modele qwen4-code:latest …` (deux essais).
- Sorti : `reponses.jsonl` : objectif, architecture et relecture par `qwen4-code:latest` ; **plan, modification et correction par `qwen3.6:35b-a3b-coding`** (29 réponses sur 42, puis 33 sur 41). Rien à l'écran, dans le rapport ni dans `mission.json` ne le dit.
- Attendu : le modèle demandé écrit le code. S'il ne peut pas, la mission s'arrête et le dit ; jamais un autre à sa place en silence.
- D'où ça vient, d'après le code : `MissionWorkflow.start` (`creationCoder`) et `modelFitsSixGb` (`roleModelRouting.ts`). `qwen4-code` n'a pas « a3b » dans son nom, il est donc jugé trop gros. Ce PC a aussi une carte de 10 Go.
- La Live passe par le même code : un Codeur choisi par Dylan dans « Modèle par rôle » peut être remplacé de la même façon. Là, une phrase est prévue dans la discussion ; à vérifier.

**Réussi si** : un essai montre que `--modele` est respecté pour toutes les étapes, ou refusé avec une phrase ; et le verdict écrit quel modèle a fait quoi.

## Comment l'essayer

Branche `claude/equipe-03b-codeur-demande`.

`node apps/desktop/scripts/apprenti.mjs --projet C:/dev/mon-projet --modele qwen4-code:latest "la demande"`

| Essai | Attendu |
| --- | --- |
| `--modele qwen4-code:latest` | une ligne « modèle : qwen4-code:latest, N réponse(s) (étapes) », et aucune autre ; `modeles.json` dans les traces dit pareil |
| `--modele qwen4-code` (sans `:latest`) | rien ne part : « Le modèle demandé « qwen4-code » n'est pas dans Ollama » |
| dans la fenêtre, `qwen4-code` choisi pour le rôle Codeur | il est gardé |
| dans la fenêtre, un modèle choisi puis retiré d'Ollama | le panneau de la mission dit lequel écrit à sa place |

**Essayé**, sur `c5260f8` : types et style sans erreur. Cœur : 6385 bons, 1 ignoré. Bureau : 1824 bons, 11 ignorés. Banc : 713 bons. Aucun raté. Le nouvel essai échoue bien sans la correction.

**Pas essayé** : le vrai modèle, le panneau à l'écran.

**À refaire à neuf** : la mission `20261228-0103-…` contient du code écrit surtout par `qwen3.6:35b-a3b-coding`. Ses résultats ne comptent pas pour `qwen4-code`, et `--suite` repartirait de ce code.

## Journal

- 28/12, senior. Commencée, juste après la correction de la 07.
- 28/12, 5 h 30 (testeur) : avec `--modele qwen4:35b-a3b`, le nom passe : 51 réponses sur 51 par Qwen 4. À voir en même temps : une mission qui ne fait qu'**ajouter** des essais dans un fichier existant finit « à vérifier : a changé ce qui décide des tests ».
- 28/12, senior. Finie. Cause : `qwen4-code` n'a pas « a3b » dans son nom, il était jugé trop gros. Il est maintenant reconnu par sa famille Ollama ; `qwen3-coder:30b` aussi. Si un autre modèle répond quand même, l'essai n'est pas compté et son code n'est pas gardé. Relue une fois : rien de grave, deux points repris (modèle choisi mais absent, modèle énorme), pas relus ensuite.
- 28/12, 6 h 50 (testeur) : `--modele qwen4-code` (sans `:latest`) : refusé avec la phrase prévue. Mission entière sous le nom `qwen4-code:latest` en cours : c'est elle qui dira qui écrit.
- 28/12, 7 h 10 (testeur) : **validée**, vrai modèle. Mission entière avec `--modele qwen4-code:latest` : 26 réponses sur 26 par lui, de l'objectif à la relecture, écrit à l'écran et dans `modeles.json`. Pas essayé : le panneau à l'écran. Fusion après la suite complète.
