---
statut: a-faire
pour: bureau
depend-de: 13, 13d
---

# 13b — Le bureau devient le poste de pilotage

Demande de Dylan, 29 décembre, midi : se servir de tous ses agents depuis le bureau, sans PowerShell. Après la 13 (le bureau montre l'état réel).

**À livrer en premier : répondre aux demandes** (Dylan, 29 décembre, 17 h 26). Aujourd'hui, pour dire oui à un agent, il doit retrouver sa session. Le bureau montre déjà les demandes ; il doit pouvoir y répondre là.

- Cliquer sur la demande, ou sur celui qui l'attend : la demande **en entier**, un champ pour répondre, un bouton. Les boutons « Oui » et « Non » seulement si la question s'y prête.
- La réponse arrive **dans la vraie session de cet agent**. C'est ce qui lui donne la valeur d'un « oui écrit de Dylan dans ta session » (`REGLES.md`) : tapée par lui, envoyée par un clic, jamais préremplie, jamais à la voix pour cette liste.
- **Jamais par GitHub** : le dépôt est public, une réponse peut être privée, et un accord lu sur une carte n'en est pas un.
- Ensuite, la demande dit « répondu, pas encore lu », puis « lu ». Pas arrivée : c'est dit, avec le texte gardé. Elle ne disparaît que quand l'agent l'a reçue.
- Un agent du cloud qu'on ne peut pas joindre d'ici : un lien ouvre sa conversation, et c'est écrit.

**L'idée centrale : le personnage reste, la conversation change.** Un personnage, c'est un nom, une tête, un caractère, un poste (sa fiche `equipe/ROLE-…`), ses tâches et ce qu'il a fait. La conversation ou le modèle derrière peut finir, être remplacé ou recommencer à neuf : pour Dylan, c'est toujours le même employé.

- **Cliquer sur un personnage** : ce qu'il fait, sa tâche, ses derniers résultats ; le **lancer**, l'**arrêter**, le **relancer**, lui **parler**.
- **Lui parler, au clavier et à la voix** (oui de Dylan, 29 décembre, 12 h 49) : le clavier d'abord, la voix ensuite. On parle au personnage choisi, et son nom reste affiché : pas d'ordre donné au mauvais. Reprends l'écoute et la voix locales de Jarvis au lieu d'en refaire. Le micro ne s'ouvre que sur un geste de Dylan, se voit quand il est ouvert, et se coupe à la fermeture. Un accord de la liste « jamais sans un oui écrit » ne se donne pas à la voix.
- **Une reprise invisible** : une nouvelle conversation relit la fiche, la carte en cours et un court résumé, puis continue. S'il a perdu quelque chose, le bureau le dit ; il ne fait pas semblant.
- **Jamais deux fois le même** : reprends le lanceur de la carte 01 et son verrou, n'en écris pas un second.
- **Arrêter** demande une confirmation si un travail n'est pas poussé, et laisse le temps de le pousser.
- **Sur le PC et dans le cloud** : dis pour chacun ce qui est vraiment possible depuis l'appli. Un agent du cloud qui ne se pilote pas d'ici s'ouvre par un lien.
- **Jarvis passe par Jarvis** : le bureau ne parle jamais directement au modèle local (principe du 29 décembre). Une seule façon de donner un ordre à l'équipe, partagée avec la 11a.
- **La liste « jamais sans un oui écrit »** de `REGLES.md` ne bouge pas. Une demande d'accord s'affiche en entier avant le bouton, et le bureau n'accepte jamais à sa place.
- Le bureau fermé, les agents lancés continuent.

**À vérifier avant de coder**, sources officielles à l'appui sur la carte : comment lancer, reprendre et suivre une conversation Claude Code depuis un autre programme avec l'abonnement de Dylan, et ce que les conditions permettent.

**Réussi si** : Dylan lance, questionne et arrête le senior depuis le bureau, sans PowerShell ; la conversation du senior est remplacée par une neuve, et il reprend la même tâche sans que Dylan ait rien à réexpliquer.

## Journal
- 29/12, 17 h 25 (responsable) : un poste de plus dans l'équipe, le correcteur (`ROLE-CORRECTEUR.md`) : il lui faudra un personnage.
