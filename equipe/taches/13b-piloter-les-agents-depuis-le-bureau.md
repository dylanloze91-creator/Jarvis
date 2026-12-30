---
statut: en-cours
pour: bureau
depend-de: 13, 13d, 13f, 13g
---

# 13b — Le bureau devient le poste de pilotage

Demande de Dylan, 29 décembre, midi : se servir de tous ses agents depuis le bureau, sans PowerShell. Après la 13 (le bureau montre l'état réel).

**Ce que Dylan veut au fond** (29 décembre, 17 h 31, après avoir ouvert le bureau sur son PC) : **ne plus jamais voir une fenêtre PowerShell**. Parler à chaque agent comme dans PowerShell, mais dans le bureau 3D. Quelque chose peut tourner derrière, tant qu'il ne le voit pas.

**À livrer en premier : la discussion**

- Cliquer sur un personnage ouvre sa **vraie discussion** : ce qu'il a écrit, ce qu'il fait en ce moment en une ligne simple, un champ pour lui écrire. Il répond là, au fil de l'eau. Le détail technique reste replié.
- **Une demande pour Dylan est un message de cette discussion** : lue en entier, il peut répondre, ou d'abord demander « ça veut dire quoi ? ». « Oui » et « Non » en boutons seulement si la question s'y prête.
- Une autorisation que Claude Code demande s'affiche pareil : l'action exacte, puis accepter ou refuser. Jamais acceptée d'office.
- Une réponse tapée par lui et envoyée d'un clic dans la vraie session de l'agent vaut son « oui écrit dans ta session » (`REGLES.md`). Jamais préremplie ; pas à la voix pour cette liste.
- **Jamais par GitHub** : le dépôt est public, et un accord lu sur une carte n'en est pas un.
- « Envoyé », puis « lu ». Pas arrivé : c'est dit, et son texte est gardé.
- Aucune fenêtre noire ou bleue, même une seconde, au lancement comme ensuite.

**Pistes lues par le responsable** (documentation officielle de Claude Code, 29 décembre ; rien d'essayé, à confirmer) :

- `claude -p` avec `--output-format stream-json` et `--input-format stream-json`, ou l'Agent SDK : la même chose que PowerShell, sans fenêtre, avec la reprise d'une session par son numéro (`--resume`) et les demandes d'autorisation rendues au programme ([headless](https://code.claude.com/docs/en/headless)). N'utilise pas `--bare` : il ignore l'abonnement et `CLAUDE.md`.
- Connecté avec l'abonnement, ça compte dans ses limites habituelles, sans facture en plus ([aide](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)). Vérifie qu'aucune clé API n'est prise à la place : elle, elle serait facturée.
- Les agents du cloud : `claude -p --cloud <session>` dépose un message dans leur conversation. Vérifie comment lire la réponse ; sinon, un lien.
- La connexion passe par Claude Code lui-même : l'appli ne lit ni ne garde aucun jeton. Pour d'autres personnes un jour (13c), relis les conditions : chacun son compte ([règles](https://code.claude.com/docs/en/legal-and-compliance)).
- **Jamais deux programmes sur la même session.** Le passage se fait un agent à la fois : sa fenêtre PowerShell se ferme proprement, travail poussé, puis le bureau reprend. Le testeur en dernier : Qwen 4 travaille avec lui.
- Le bureau fermé, les agents continuent : il faut donc un petit programme derrière, sans fenêtre, que le bureau retrouve en se rouvrant.

**Avec la 13e, livrées ensemble** (Dylan, 17 h 33) : ajouter un agent et lui parler, c'est le même morceau. Un seul passage prend les deux cartes, par exception à « une carte à la fois ».

**Première preuve à donner, avant tout le reste** : sous Windows, une place libre, un modèle, un petit nom ; le nouvel agent s'assoit, Dylan lui écrit et il répond, sans aucune fenêtre. Un agent neuf ne risque rien du travail des autres. Le testeur l'essaie avant qu'on touche au senior.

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
- 29/12, 17 h 35 (responsable) : la discussion passe en premier, à la place d'un simple champ de réponse (Dylan).
- 30/12, 3 h 52 (bureau) : prises ensemble, 13b et 13e. Je commence par la discussion et l'embauche.
