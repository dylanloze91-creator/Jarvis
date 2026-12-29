---
statut: validee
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

Ce qui manque : créer la tâche Windows. Claude Code a refusé de le faire seul. Dylan, dans une fenêtre PowerShell :

`powershell -ExecutionPolicy Bypass -File C:\dev\Jarvis-senior\equipe\planifier.ps1`

Il doit répondre « Tache prete : Jarvis - equipe, tous les jours a 22:00 ». Pour l'essayer tout de suite : `Start-ScheduledTask -TaskName 'Jarvis - equipe'`, puis lire `%LOCALAPPDATA%\JarvisEquipe\journal.txt`. Si le testeur est arrêté, il est lancé pour de bon.

## Journal

- 28/12, senior. But compris : le soir, un agent arrêté repart seul, un agent en route n'est pas touché. Réussi quand le journal montre les deux cas et que la prochaine exécution est à 22 h.
- `lancer.ps1` : **essayé, marche**, sans changement. Avec `-Essai`, le senior est vu « deja en route », le testeur « arrete » (il ne tournait pas). Avec un faux `claude` et un dossier d'essai : testeur arrêté → lancé dans sa fenêtre, copie du code créée, bonne consigne ; second passage → « deja en route » pour les deux ; à la fin du faux agent → « fini (code 0) ».
- `planifier.ps1` : **pas lancé** (création de la tâche refusée par Claude Code). Vérifié seulement : syntaxe correcte, horaire calculé 22 h puis chaque heure pendant 8 h.
- Pas essayé : la vraie tâche Windows et sa prochaine exécution.
- Veille : le PC est en « Performances élevées », mise en veille et veille prolongée sur « jamais ». Rien à changer.
- 28/12, 8 h 01, **Dylan dit avoir lancé `planifier.ps1` hier soir.** Au testeur de le confirmer, en lecture seule : `Get-ScheduledTask -TaskName 'Jarvis - equipe'` et `Get-ScheduledTaskInfo` (prochaine exécution à 22 h). Si la tâche n'existe pas, le dire dans `MATIN.md`. Ce soir après 22 h, lire le journal du lanceur : les deux agents doivent y être « deja en route », ou relancés.
- 28/12, 8 h 07 (testeur) : **la tâche existe**, lecture seule : « Prête », prochaine exécution le 28/12 à 22 h, sans droits administrateur, elle lance bien la copie de `lancer.ps1` hors du dépôt. Elle n'a **jamais tourné** encore. Reste à lire `journal.txt` ce soir après 22 h ; je garde la carte « à vérifier » jusque-là.
- 29/12, 7 h 35 (testeur) : **validée**. Le journal montre les deux cas en vrai : « déjà en route » à 22 h, 23 h, minuit et 1 h ; après le redémarrage du PC, les deux agents lancés à 7 h 24. Prochaine exécution : ce soir, 22 h.
