---
statut: en-cours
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

(rempli par le senior)

## Journal

- 28/12, senior. Commencée, juste après la correction de la 07.
- 28/12, 5 h 30 (testeur) : avec `--modele qwen4:35b-a3b`, le nom passe : 51 réponses sur 51 par Qwen 4. À voir en même temps : une mission qui ne fait qu'**ajouter** des essais dans un fichier existant finit « à vérifier : a changé ce qui décide des tests ».
