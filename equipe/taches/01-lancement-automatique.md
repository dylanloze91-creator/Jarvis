---
statut: en-cours
pour: senior
depend-de: rien
---

# 01 — L'équipe se lance seule le soir

Dylan l'a demandé le 28 décembre : à partir de 22 h, un agent arrêté est relancé ; un agent en route n'est pas touché. Il pourra changer l'heure.

Les scripts sont écrits (`equipe/lancer.ps1`, `equipe/planifier.ps1`) mais **n'ont jamais tourné sous Windows**.

1. Relis-les. Essaie `lancer.ps1 -Role tous -Essai` : toi et le testeur devez être vus « deja en route » (si le testeur l'est).
2. Lance `equipe/planifier.ps1`. Il crée la tâche « Jarvis - equipe », sans droits administrateur. Si Claude Code te demande un accord, laisse la question à Dylan.
3. Prouve-le : démarre la tâche avec `Start-ScheduledTask`, lis `%LOCALAPPDATA%\JarvisEquipe\journal.txt`. Prouve aussi la relance d'un agent arrêté sans fermer le testeur (par exemple avec un faux `claude` et un dossier d'essai).
4. Vérifie, sans rien changer, si le PC se met en veille : une veille coupe l'équipe. Si oui, écris à Dylan le réglage exact à faire.

**Réussi si** : le journal montre les deux cas, « deja en route » et « je le lance », et la prochaine exécution est à 22 h.

## Comment l'essayer

(rempli par le senior)

## Journal

