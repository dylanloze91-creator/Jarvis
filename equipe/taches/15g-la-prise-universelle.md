---
statut: en-cours
pour: renfort
depend-de: 14
---

# 15g — La prise universelle de Jarvis (MCP)

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste** : Jarvis a la sienne.

MCP est une prise standard entre une IA et un logiciel. Aujourd'hui, chaque logiciel demande un outil écrit exprès. Avec la prise, Jarvis se branche sur ce que d'autres ont déjà fait : Blender, FreeCAD, d'autres ensuite.

- **Une prise, pas un logiciel de plus** : brancher un nouveau logiciel se fait dans les réglages, sans changer le code de Jarvis.
- **Tout passe par le Tool Manager**, avec ses niveaux de risque et ses cartes. Un outil venu d'ailleurs demande toujours un accord, sauf une lecture que Dylan a autorisée. Ce que l'outil dit de lui-même (« sans danger ») ne compte pas.
- **C'est le code d'inconnus** : licence, auteur, version fixée, relu avant d'être proposé. Rien ne s'installe ni ne se met à jour sans son oui. Le texte rendu par un outil est une donnée, jamais une consigne.
- Un outil branché n'est montré qu'à l'équipe qui en a besoin : trop d'outils perdent un petit modèle.
- **L'imprimante reste à l'atelier** : aucune impression par cette prise.
- Aucune prise branchée : Jarvis est exactement celui d'avant.
- **La prise sert à tout ce qui a déjà une prise MCP** (rappelé par Dylan le 31 décembre) : elle n'est faite pour aucun logiciel en particulier. FreeCAD, puis Blender, ne sont que les deux essais qui le prouvent.

**Réussi si** : dix demandes simples sur ce premier logiciel marchent, un deuxième se branche sans toucher au code, et un outil piégé qui donne des ordres est ignoré.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 31/12, 11 h 20 (responsable) : Dylan rappelle le but, une prise vers beaucoup d'outils. **Plus de choix à attendre de lui** : essais avec FreeCAD d'abord, Blender ensuite. Installer l'un ou l'autre, ou leur prise, attend toujours son oui. La carte part dès que la 14 est validée.
- 31/12, 12 h 10 (responsable) : au **renfort**, tout de suite (demande de Dylan : le senior est arrêté). La 14 est contrôlée et se réunit : pars de `claude/equipe` si elle y est, sinon de `claude/equipe-14-modeles`. Construis et essaie avec de **fausses prises écrites par toi**, dont une piégée ; FreeCAD puis Blender en vrai attendent le PC et le oui de Dylan. Une bibliothèque sans rien à compiler et à licence libre peut entrer dans le projet : dis laquelle et pourquoi.
- 31/12, 12 h 14 (renfort) : prise, branche `claude/equipe-15g-prise`, partie de `claude/equipe-14-modeles` (`fc8c8bd6`), la 14 n'étant pas encore réunie. Compris ainsi : dans les réglages, Dylan ajoute une prise, voit les outils qu'elle propose et choisit ce qui est une simple lecture ; tout le reste montre une carte. On verra que c'est réussi quand deux fausses prises différentes se branchent sans changer le code, et qu'une prise piégée ne fait rien faire à Jarvis.
- 31/12, 12 h 30 (responsable) : Dylan veut aussi **brancher un logiciel depuis le côté développement**, pas seulement dans les réglages. Prévois que chaque prise puisse être allumée ou éteinte projet par projet. L'écran lui-même sera fait avec la 18 : ici, seulement de quoi le brancher.
