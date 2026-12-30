---
statut: en-cours
pour: bureau
---

# 13h — Le bureau plus simple à suivre

Demandée par Dylan le 30 décembre, à la voix, après une matinée d'usage : « c'est cool, mais c'est pas très intuitif, pas très facile à suivre ». Ouverte malgré la liste fermée : c'est lui qui la demande. **À faire avant toute autre carte `pour: bureau`.**

## 1. « J'ai terminé » : une notification

Il veut voir qui a fini et qui ne fait plus rien.

- Quand un agent n'a plus rien à faire et s'arrête : une notification Windows, « Le testeur a terminé », et un petit signe sur son personnage. Un clic ouvre le bureau sur lui.
- **Une seule par arrêt.** Un réveil qui ne trouve rien, une pause entre deux étapes, un relancement du bureau : rien. Plusieurs finissent ensemble : une seule notification.
- Ce qui compte comme fini : pour un agent lancé d'ici, sa session s'arrête **et** aucune carte prête ne lui reste ; pour un agent du cloud, la ligne `- **État** : terminé, …` de sa partie de `RAPPORT.md` (`REGLES.md`, « J'ai terminé »). Arrêté par l'abonnement, un accord ou une panne : ce n'est pas « terminé », et c'est dit autrement.
- Pendant un jeu ou la nuit : pas de notification, le signe reste. Une case pour les couper.

## 2. « Attend Dylan » seulement quand c'est vrai

La cause : le bureau lit les demandes dans le texte libre du rapport, toutes les cinq minutes, et l'agent ne les retirait qu'à la fin. Les cartes remises à plus tard étaient marquées `attend-dylan` (corrigé le 30/12 : `quand: plus-tard` ou `annulee`, à lire et à ne montrer nulle part comme une attente).

- Il écrit à un agent, ou répond à son accord : l'attente de cet agent disparaît **tout de suite**, sans lire GitHub. Elle ne revient que si l'agent redemande.
- **« Un mot pour Dylan » disparaît** du bureau. Un agent attend une réponse, ou il n'attend rien.
- Il peut agir sur chaque demande : « Répondre » (agent d'ici) ou « J'ai répondu ». Un seul geste, pas deux boutons qui se ressemblent.
- Lecture plus fréquente quand la fenêtre est regardée, sans dépasser la limite de GitHub sans jeton ; mesure-la avant de choisir.

## 3. Beaucoup moins de texte

- **Sur un personnage** : son poste, et une ligne de cinq mots au plus. Quatre états, reconnaissables à la couleur et à la forme : au travail, attend ta réponse, terminé, arrêté.
- **L'écran principal** répond en trois secondes à : qui travaille, qui a fini, est-ce qu'on m'attend. Le reste est derrière un clic.
- **Une demande** : une phrase. Le texte entier s'ouvre au clic.
- **La fiche** : l'état, la tâche en cours, un bouton. Rapport, journal, missions et horaires repliés.
- **Les échanges** : fermés au départ ; une ligne chacun.
- Ne coupe pas une phrase au milieu pour la faire tenir : montre moins de choses. Aucune fonction d'aujourd'hui ne se perd, elle se range.

## Réussi si

- Sur un faux dépôt, dix situations (au travail, fini, fini à plusieurs, réveil sans rien, attente répondue ici, répondue ailleurs, plus tard, annulée, abonnement épuisé, jeu) montrent le bon état, et la bonne notification ou aucune.
- Deux images avant et après du même moment, regardées par toi : l'écran principal montre au moins moitié moins de mots.
- Le vérificateur, sans mode d'emploi, dit en regardant une seule image qui travaille, qui a fini et qui attend.
- La base d'abord (`REGLES.md`) : les finitions vont dans `equipe/PEAUFINAGE.md`.

## Comment l'essayer

(rempli par le bureau)

## Journal
- 30/12, 11 h 55 (responsable) : écrite. Notification Windows : à essayer par le testeur Windows, le reste sous Linux. La branche part de l'état actuel de `claude/equipe-13-bureau` (13c, pas encore réunie).
- 30/12, 11 h 55 (bureau) : prise.
