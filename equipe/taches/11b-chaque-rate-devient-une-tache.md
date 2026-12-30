---
statut: en-cours
pour: bureau
depend-de: 11a
---

# 11b — Chaque raté de Jarvis devient une tâche

Choisie par Dylan le 28 décembre au soir. But : plus il se sert de Jarvis, plus Jarvis s'améliore, **sans qu'il ait à expliquer**.

1. **Repérer** : « non, c'est faux », « c'est pas ça », « t'as rien compris », ou le bouton « C'était faux ». Garde la demande, la réponse, les outils appelés, l'équipe choisie, et ce qu'il voulait s'il le dit ensuite. Pas de question en plus. « Non, en jaune » est une retouche, pas un raté ; un vrai changement d'avis non plus.
2. **Partir de l'existant** : le carnet de la 10d, l'apprentissage (`packages/core/src/learning/`) et les changements de famille gardent déjà des morceaux. Un seul endroit à la fin, pas un quatrième.
3. **Trier le soir, sur le PC** : Qwen 4 réunit les ratés qui se ressemblent et compte. Une erreur isolée attend ; une erreur qui revient passe devant.
4. **Corriger** : l'équipe reproduit d'abord le raté avec une phrase **inventée** qui échoue pareil, puis corrige la cause, avec cette phrase comme essai. Pas de règle écrite pour une seule phrase. Pas reproduit : noté, pas deviné.
5. **Le dire** : une ligne dans le mot du matin, « trois ratés corrigés cette semaine », et lesquels.

**Où ça va : Jarvis se répare lui-même** (envie de Dylan, 29 décembre, 13 h 29). Pas dans cette carte, mais prépare la place, par paliers :

1. il repère et trie ses ratés (cette carte) ;
2. l'apprenti essaie de réparer les plus petits dans une copie à part, avec un essai qui rate avant et passe après ;
3. il en répare de plus gros, à mesure que ses réussites le permettent.

Toujours : un autre que lui juge, la version de Dylan ne change que sur son « publie », et Jarvis ne touche jamais à ses propres protections. Le palier 2 commence quand cinq missions de suite ont réussi (03c).

**Ce qui est privé.** Le journal reste sur le PC, visible et effaçable dans les réglages, jamais dans le dépôt. Un tour privé (VX, Imager direct) n'y entre pas. L'équipe est faite de Claude Code : **lire un raté envoie ces phrases chez Anthropic**. Donc, tant que Dylan n'a pas dit oui à ça dans ta session, l'équipe ne reçoit que le résumé fait par Qwen 4, sans ses phrases.

**Réussi si** : sur trente échanges inventés, au moins neuf ratés sur dix sont repérés et aucune simple retouche n'est prise pour un raté ; dix ratés semblables donnent une seule tâche ; un raté effacé dans les réglages disparaît partout. Aucun texte de Claude ne part dans des données d'entraînement.

## Comment l'essayer

(rempli par le senior)

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Construis le repérage, le rangement, l'effacement et le compte, avec des phrases inventées. Le tri du soir par Qwen 4 s'écrit avec un faux modèle ; le vrai essai est pour le testeur, plus tard.
- 30/12, 22 h 57 (bureau) : prise. Branche `claude/equipe-11b-rates`, partie de la 11a (`a-verifier`). Le but, compris ainsi : quand Jarvis se trompe, Dylan le dit une fois, comme ça lui vient, et ça ne se perd plus ; ce qui revient souvent passe devant ; rien de ce qu'il a dit ne sort du PC sans son oui.
