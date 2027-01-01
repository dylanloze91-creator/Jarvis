# Jarvis codeur : coder en discutant

Carte 12, 31 décembre 2026. Une page : ce que font les autres, ce qu'on choisit, ce qui reste à mesurer.
Comparaison faite sur les documentations et le code des paquets. **Rien n'a été installé, lancé ni mesuré ici.**

## Ce que font les autres

| | opencode 2.7.0 | Qwen Code 0.35.1 | Cline 3.0.77 |
| --- | --- | --- | --- |
| Licence | MIT | Apache-2.0 | Apache-2.0 |
| Windows | programme natif, 277 Mo | Node 22, environ 131 Mo | programme natif, 147 Mo |
| Ollama | reconnu tout seul ; la taille du contexte se règle dans Ollama, pas par lui | par l'interface compatible OpenAI ; la taille se règle aux deux endroits | parle directement à Ollama, donne lui-même la taille |
| Piloté par Jarvis | serveur local ; message pendant le travail, arrêt, reprise | bibliothèque ; arrêt et reprise, message pendant le travail pas clair | bibliothèque ; message pendant le travail, arrêt |
| Accord avant d'agir | tout permis au départ, sauf lire les `.env` | une fonction à nous peut décider, en 60 secondes au plus | tout accepté au départ, une fonction à nous peut décider |
| Enfermé dans le dossier | non : l'analyse des commandes est « au mieux » | non sous Windows (seulement avec Docker) | l'éditeur oui, les commandes non |
| Ce qui part sur Internet au départ | mises à jour, liste des modèles | statistiques, mises à jour, liste des modèles | statistiques, mises à jour |

Écartés : Aider (plus rien de publié depuis février 2026), Goose (pas examiné).

Sources : [opencode](https://opencode.ai/v2/docs/permissions/), [Qwen Code](https://qwenlm.github.io/qwen-code-docs/en/developers/sdk-typescript/), [Cline](https://docs.cline.bot/cli/cli-reference), [collecte de Cline](https://docs.cline.bot/more-info/telemetry), et les paquets npm de ces versions.

Des mesures publiées avec un Qwen local existent ([seize tâches](https://neuralnoise.com/2026/harness-bench-wip/)) : même modèle, Qwen Code et opencode font 15 sur 16. Provisoires, et pas sous Windows avec notre contexte.

## Le choix : prolonger notre boucle

1. **Aucun des trois n'enferme une commande sous Windows.** Nos garde-fous (copie isolée, tri des commandes, fichiers protégés, cartes) seraient à refaire autour d'eux, avec un moteur dont on ne voit pas tout.
2. Le même modèle réussit à peu près pareil chez deux d'entre eux : la différence vient surtout du modèle et des outils qu'on lui montre.
3. Un seul moteur à la fin. Celui de Jarvis sait déjà attendre un jeu, laisser passer une discussion, prouver une correction, appliquer et annuler.

**Ce qui ferait changer d'avis** : sur les dix demandes de la carte, moins de sept réussies chez nous, et Qwen Code nettement devant avec le même modèle. Ce serait alors lui, par sa bibliothèque. Il faudrait l'accord de Dylan pour l'installer.

## Ce qu'on leur reprend

- **Une seule conversation** du début à la fin : le modèle garde ce qu'il a lu et ce qu'il a raté.
- **Le modèle choisit la prochaine action** ; c'est le programme qui décide si c'est fini.
- **Tourner en rond** se voit : la même demande trois fois sans rien écrire, ou le même échec trois fois.
- Un texte à remplacer introuvable montre les lignes les plus proches (déjà chez nous).
- Contexte plein : les vieux résultats sont allégés, la demande jamais (déjà chez nous). Un vrai résumé viendra après.

## Étape 1, construite avec cette page

Réglage `developer.boucleLibre`, **coupé au départ**. Allumé, une mission « modifier » ou « corriger » ne passe plus par une conception et un plan :

1. copie isolée, dépendances, essais de départ, comme avant ;
2. le modèle lit, cherche, écrit, lance une commande, regarde, recommence ;
3. quand il dit avoir fini, **Jarvis vérifie** : revue du diff, essais, style, preuve, relecteur. Un échec retourne dans la même conversation ;
4. ça s'arrête quand c'est prouvé, quand il tourne en rond, quand il pose une question, ou au bout du temps.

**Les commandes** : une liste fermée (`node` sur un fichier de la copie, scripts npm du projet, outils déjà installés, `dotnet build` et `test`). Pas de console, pas de téléchargement. Avant chaque commande et chaque essai, ce que le modèle vient d'écrire est relu, et tout code sensible (réseau, processus, suppression, système) montre une carte.

**Dans la copie** : pas de carte pour écrire ou supprimer, sauf un fichier protégé. **Hors de la copie** : aucun outil n'y écrit, et un programme node lancé ne le peut pas non plus. Node s'enferme lui-même (`--permission`) : il n'écrit, ne renomme et n'efface que dans la copie et dans un dossier temporaire à lui. Jarvis essaie cette cage au début de chaque travail. Ce qui n'est pas node (.NET, Python) ne peut pas être enfermé : un accord est demandé avant le premier lancement, une fois par mission.

## Ce que le testeur doit mesurer avant de trancher

- Les dix demandes de la carte, avec le vrai modèle : l'ancienne façon, puis la nouvelle (`--boucle libre`).
- Pour chaque raté : l'outil ou le modèle ? Combien de tours, combien de minutes ?
- Le petit modèle s'y perd-il ? Si oui, la boucle libre reste réservée au grand.

## Après

Étape 2 : parler pendant le travail, et répondre à sa question sans relancer. Étape 3 : toutes les applications du PC. Étape 4 : le confort. Chacune attend le résultat de la première.

## Ce qui peut mal tourner, et l'essai qui le surveille

Sauf mention, l'essai est dans `apps/desktop/src/main/developer/task/boucleLibre.test.ts`.

| Ce qui peut mal tourner | Ce que fait Jarvis | L'essai |
| --- | --- | --- |
| Le modèle dit « fini » alors que c'est faux | Il vérifie et lui rend l'échec | « fini » alors que c'est faux |
| Boucle sans fin | Même échec trois fois, rien d'écrit trois fois, 120 tours ou 45 minutes : arrêt, et c'est dit | le même échec trois fois ; rien d'écrit |
| Une commande dangereuse | Liste fermée ; le reste est refusé avec sa raison | `boucleLibre.test.ts` du cœur ; une commande hors de la liste |
| Le code écrit touche au réseau, aux processus ou sort de la copie | Une carte avant de le lancer ; refusé, il n'est jamais lancé | un code qui sort de la copie |
| Du code caché à la relecture (ignoré par Git, « binaire », autre nom) | Il est lu, ou rien n'est lancé | rien n'est lancé sans avoir été relu |
| Un programme écrit, renomme ou vide un fichier hors de la copie | La cage de Node le refuse, quelle que soit la façon d'écrire le chemin | écrire hors de la copie (sept formes, seul et dans les essais) |
| Un faux outil (`vitest`, `node`) posé dans `node_modules/.bin` pendant le travail | Les outils du projet ne servent que si rien n'y a bougé depuis la cage ; sinon ils sont retirés et c'est dit | `cage.test.ts` |
| Le code lance un autre programme (console, git), même déguisé | Arrêté au moment du lancement ; si les essais du projet en ont besoin, une carte au départ | un programme déguisé ne sort pas non plus ; un projet dont les essais lancent git |
| Un lien du projet mène hors de la copie | Une carte avant tout travail | un lien du projet qui mène hors de la copie |
| Un essai d'avant est affaibli pour passer au vert | Ceux d'origine sont rejoués avec le nouveau code ; jamais « Réussie » s'ils échouent | un essai d'avant affaibli |
| Le programme n'est pas node, il ne peut pas être enfermé | Un accord avant de le lancer, une fois par mission ; refusé, arrêt | un essai lancé par autre chose que node |
| Un fichier protégé changé en douce | Remis comme avant, ou comme accepté | un fichier protégé garde sa carte ; un essai qui change un fichier protégé ; une carte acceptée vaut pour ce contenu-là |
| Le travail effacé par ses propres essais | La copie revient à ce qui a été relu | un essai qui remet l'ancien code |
| Une reprise casse une correction déjà bonne | Retour à la correction verte | la reprise demandée casse tout |
| Un rapport d'essai bloque la mission | Il est retiré, ou montré dans les changements | un rapport écrit par les essais |
| Un énorme fichier | Rien n'est lancé, le modèle est prévenu | trop de changements pour être relus |
| « Réussi » sans essai du changement | Demandé une fois, puis dit | « modifier » verte sans essai |
| « Annuler » en plein travail | « Annulée », le travail reste dans la copie isolée | annulée pendant une commande |
| Ta copie change sans accord | Jamais : seule « Appliquer » y touche | vérifié à la fin de chaque essai |
| Le PC s'arrête en plein travail | Au redémarrage, la mission est dite interrompue ; ta copie n'a pas bougé | `resume.test.ts`, mêmes missions qu'avant |
| Une phrase dite à Jarvis recharge son modèle au moment du changement | La mission attend la fin de la discussion et recommence, douze fois au plus | `modelSwitch.test.ts` |
| Le modèle qui code ne peut vraiment pas se charger | La mission finit en échec avec la raison, et n'en bloque pas une autre | `chatMission/suite.test.ts`, après la conception |
| « Réussi » alors qu'aucun essai n'a tourné (fichier vide, essais sautés) | Zéro essai compté, donc jamais « Réussie » | `testOutput.test.ts` |

**Ce qui n'est pas gardé** : la cage empêche d'écrire dehors, pas d'y lire. Une bibliothèque native déjà installée, appelée par une ruse que la relecture ne voit pas, écrit encore où elle veut. Un programme qui remplacerait exprès un outil de `node_modules/.bin` au milieu d'une ligne enchaînée (« vitest && tsc ») ferait aussi partir ce faux outil : la ligne n'est regardée qu'à son départ.
