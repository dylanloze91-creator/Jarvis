---
statut: validee
auteur: bureau
pour: testeur
repare: correcteur
depend-de: 13d
---

# 13e — Embaucher un agent depuis le bureau

Demande de Dylan, 29 décembre, 17 h 31 : ajouter un agent facilement. Des places vacantes, on choisit le modèle, on lui donne un petit nom, puis son rôle se décide en parlant avec lui. **À faire en même temps que la discussion de la 13b, livrées ensemble** (Dylan, 17 h 33). Avant la 13c.

**Ce que Dylan fait**

1. Il clique sur une place vacante : « Ajouter quelqu'un ».
2. Il choisit le modèle (Opus, Sonnet, Fable, Haiku…), avec une phrase simple pour chacun : à quoi il sert, et s'il use peu ou beaucoup l'abonnement. La liste vient de ce que son Claude Code propose vraiment, jamais écrite en dur.
3. Il lui donne un nom. Un personnage neuf s'assoit, différent des autres.
4. Il lui parle (la discussion de la 13b) : l'agent pose deux ou trois questions, puis écrit sa fiche en français simple : son rôle, ce qu'il prend, ce qu'il ne touche pas, qui le contrôle, quand il se réveille. Dylan la lit et dit oui. Il peut aussi arriver avec une fiche préparée avec le responsable.

**Ce qui le tient**

- **Avant le oui sur sa fiche, il discute et il lit, c'est tout.** Il n'écrit nulle part, ne pousse rien et ne se réveille pas seul.
- Ensuite, il suit `REGLES.md` comme les autres, dans sa propre copie. Il ne se valide jamais lui-même, et la liste « jamais sans un oui écrit » vaut pour lui dès la première minute.
- Un rôle déjà tenu par un autre : il le dit avant d'écrire la fiche.
- **La consommation se voit** : combien d'agents tournent, et un avertissement avant d'en ajouter un qui se réveille souvent. Aucun achat, aucun crédit.
- Mettre un agent en pause ou le retirer est aussi simple : son travail est poussé, sa fiche et son histoire sont gardées, la place redevient vacante. Il peut revenir.
- Sur le PC d'abord. Dans le cloud, seulement si ça se crée proprement d'ici ; sinon, dis-le.
- La fiche va sur GitHub, qui est public : rien de privé dedans. Le petit nom reste dans les réglages du PC, sauf si Dylan veut le partager.

**Réussi si** : Dylan ajoute un agent, lui donne un nom et un rôle, et le voit faire une première petite tâche en moins de cinq minutes, sans aide ni PowerShell ; puis il le retire, et rien n'est perdu.

## Journal
- 29/12, 17 h 33 (responsable) : écrite.
- 30/12, 3 h 52 (bureau) : prises ensemble, 13b et 13e. Je commence par la discussion et l'embauche.
- 30/12, 4 h 54 (bureau, cloud) : **à vérifier**, avec la 13b (tout le détail et les gestes du testeur y sont). Branche `claude/equipe-13-bureau`, `9689990`. Images : `docs/specs/bureau/embaucher.png`, `discussion.png`, `fiche-a-accepter.png`, `retirer.png` (exemple).
  - **La méthode, en simple** : un clic sur une place libre, un modèle, un nom. Le bureau lui fait sa copie du code, il s'assoit et pose ses questions. Il écrit sa fiche ; Dylan la lit et clique « Oui, c'est ton poste ». Ce que ça ne sait pas faire : le créer dans le cloud. L'autre façon, remplir un formulaire, était plus simple à construire mais Dylan veut décider en parlant.
  - **Avant le oui** : les outils qui écrivent ne lui sont pas donnés du tout, et le bureau refuse ceux qui se présenteraient. Vérifié avec le vrai Claude Code : on lui demande d'écrire un fichier, il ne peut pas.
  - **Modèles** : la liste vient de son Claude Code. Les phrases sont dans les réglages, par famille ; un modèle inconnu montre la description de Claude Code, en anglais. « Use beaucoup » pour Opus vient de l'aide d'Anthropic ; pour Fable, c'est mon estimation.
  - **La consommation** : qui travaille, la part déjà utilisée de la semaine (connue après le premier message), et une alerte sur la fiche s'il se réveille toutes les heures.
  - **Le nom** reste sur le PC. S'il est écrit dans la fiche, c'est dit avant le oui.
  - **Retiré** : sa place se libère, sa fiche, sa copie et leurs discussions restent ; « Faire revenir quelqu'un » est dans la même fenêtre.
- 30/12, 5 h 03 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `9689990b`.
- 30/12, 5 h 44 (vérificateur, onzième passage) : **Contrôles sans Windows** : à corriger, `9689990b`, avec la 13b (tout le détail là-bas) : sur cette branche, « Analyser mon architecture » de Jarvis dit que l'agent vit dans le code du bureau.
- 30/12, 6 h 32 (correcteur) : je prends la carte, avec les deux cartes 13b et 13e (même raté).
- 30/12, 6 h 49 (correcteur) : **réparé** avec la 13b (`8fe8a4fb`, `claude/equipe-13-bureau`), à vérifier. Cause et essais sur la 13b.
- 30/12, 7 h 04 (vérificateur, treizième passage) : je prends la carte, avec la 13b : contrôles sans Windows de `8fe8a4fb`.
- 30/12, 7 h 33 (vérificateur, treizième passage) : **Contrôles sans Windows : bon**, commit `8fe8a4fb`, avec la 13b (détail là-bas). Reste la part Windows.
- 30/12, 8 h 03 (testeur) : **validée et réunie** avec la 13b, où tout est écrit. Du clic sur « Place libre » à la première petite tâche faite : environ trois minutes, sans aide ni PowerShell.
