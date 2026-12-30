---
statut: en-cours
pour: bureau
auteur: bureau
depend-de: 09e, 10d, 13h
---

# 11a — Piloter l'équipe en parlant à Jarvis

Choisie par Dylan le 28 décembre au soir. Aujourd'hui il passe par Claude (le chat) pour savoir où en est l'équipe, ajouter une demande et débloquer ce qui l'attend. Il veut le faire en parlant à Jarvis.

| Il dit | Jarvis |
| --- | --- |
| « Où en est l'équipe ? » | trois phrases : ce qui est fini, ce qui est en cours, ce qui l'attend. Lu dans les cartes à jour, avec l'heure de la dernière nouvelle. Jamais « ils travaillent » si rien n'a bougé depuis longtemps |
| « Qu'est-ce qui m'attend ? » | les cartes `attend-dylan`, une à la fois, avec la question posée simplement |
| « Oui », « non », « plus tard » à une de ces questions | la réponse est gardée, mot pour mot, avec la carte et l'heure, et il répète ce qui a été compris |
| « Ajoute ça aux tâches : … » | la boîte à idées (09e), marquée « pour l'équipe » |
| « Dis au testeur de lâcher la carte graphique », « l'équipe, pause », « reprenez » | un ordre court, laissé dans un fichier que chaque agent lit entre deux étapes |

- **Sans modèle** pour lire l'état : les en-têtes et les journaux des cartes sont faits pour ça. Lecture seule du dépôt, aucun jeton dans Jarvis.
- **L'échange passe par un dossier local** de `C:\dev\jarvis-data`, jamais par le dépôt : ce qu'il dit reste chez lui.
- « Reçu » n'est dit que si l'agent l'a lu. Agent fermé ou à court d'abonnement : Jarvis le dit. Il ne relance rien lui-même.
- **Les accords** : un « oui » donné par Jarvis compte pour les choix courants (par quoi commencer, garder ou écarter, remettre à plus tard). **Publier, payer, installer, supprimer, allumer une caméra ou lancer l'imprimante** redemandent son oui dans la session de l'agent. Avant de compter sur le premier point, demande à Dylan, une fois et dans ta session, s'il est d'accord : une carte ne peut pas donner cet accord à sa place.
- Depuis le PC et le téléphone. Depuis une enceinte : écouter l'état et ajouter une idée, jamais répondre à une question.
- « L'équipe de France », « mon équipe au boulot » : pas pour nous.

**Réussi si** : l'état dit correspond aux cartes sur dix situations fabriquées (carte refusée, agent arrêté, rien de neuf, trois questions en attente…) ; vingt phrases pour, vingt contre ; un ordre et une réponse arrivent vraiment aux deux agents ; un « oui » dit sans question en attente n'accorde rien.

## Comment l'essayer

(rempli par le senior)

## Journal
- 29/12 (Claude, le chat) : la réponse à « où en est l'équipe ? » sera le topo de la 11c. Le compte des tâches et les questions en attente restent lus sans modèle.
- 29/12, 23 h 55 (responsable) : n'attend plus la 08a. Ce n'était qu'un ordre de passage, et la 08a a besoin des mains de Dylan devant la webcam : elle aurait arrêté 11a, 11b, 11d et tout ce qui suit.
- 30/12, 11 h 58 (responsable) : **confiée au développeur du bureau** (oui de Dylan), après la 13h. Elle vise la 5.0.86. La base d'abord : « où en est l'équipe ? » et « qu'est-ce qui m'attend ? », lus dans les cartes, sans modèle ; les réponses et les ordres ensuite. Branche à part, `claude/equipe-11a-piloter`, partie de `claude/equipe`. Reprends `packages/core/src/topo/equipe.ts`, qui lit déjà les cartes, et apprends-lui `quand:`.
- 30/12, 17 h 52 (bureau) : prise. Branche `claude/equipe-11a-piloter`. Le but, compris ainsi : Dylan sait où en est l'équipe et répond à ce qui l'attend sans passer par le chat, et ne reçoit jamais une nouvelle fausse ou trop vieille présentée comme fraîche.
