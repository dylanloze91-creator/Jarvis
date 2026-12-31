---
statut: en-cours
pour: bureau
depend-de: 11b, 11d
---

# 14 — Changer de modèle sans rien casser

Oui de Dylan le 29 décembre, « **pas une priorité** » : après le bureau (13), VX (09j) et les cartes 11a, 11b et 11d.

Le modèle local n'est que le moteur du moment. Aujourd'hui, le nom de Qwen 4 est écrit dans une vingtaine de fichiers de `apps/desktop/src` et `packages/core/src` (compte rapide du chat, à refaire).

1. **Un seul endroit** dit quel modèle sert à quoi (la tête, le code, la petite discussion) et ce qu'il sait faire : contexte, images, outils, réflexion. Le reste du code demande « la tête », jamais « Qwen 4 ». Les réglages déjà enregistrés continuent de marcher.
2. **À l'écran et à la voix : « Jarvis »**. Le nom du modèle ne se lit que dans les réglages et le détail. « Demande à Qwen 4 » reste compris.
3. **L'examen** : dans les réglages, un modèle déjà installé passe les bancs existants (dialogue, bonne équipe, outils, code), et Jarvis montre l'ancien et le nouveau côte à côte, en mots simples. Dylan choisit ; rien ne change tout seul. Revenir à l'ancien : un clic.
4. Télécharger un modèle demande toujours son accord.

**Réussi si** : avec un autre modèle déjà présent sur le PC, tout Jarvis marche après ce seul réglage, sans une ligne de code ; mémoire, discussions et outils sont les mêmes ; aucun nom de modèle ne reste hors de cet endroit, des réglages et des essais (vérifié par un essai automatique).

## Comment l'essayer

(rempli par le senior)

## Journal
- 31/12, 1 h 07 (responsable) : au **développeur du bureau**, tout de suite, à côté de la 5.0.86 (Dylan : on avance toutes les autres tâches). Elle n'attend plus la 09j. Pars de `claude/equipe-15c-la-nuit`, qui contient déjà la 11b et la 11d. Finie : rangée, `code: pret`.
- 31/12, 2 h 14 (bureau) : prise, branche `claude/equipe-14-modeles`. Compris ainsi : le jour où un meilleur modèle sort, Dylan le choisit dans une page des réglages, et rien d'autre ne bouge. Un dossier `packages/core/src/modeles/` devient le seul à connaître des noms ; ce qu'un modèle inconnu sait faire se lit dans Ollama.
