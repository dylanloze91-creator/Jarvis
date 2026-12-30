---
statut: en-cours
pour: senior
auteur: testeur
depend-de: 04j
---

# 04m — « À 18 heures, non, 19 heures »

Quand on se reprend au milieu d'une phrase, Jarvis garde souvent la **première** valeur, et agit. Cause la plus fréquente de mauvaise action à l'examen : quatre à chaque passage.

| Tapé | Sorti (deux fois sur deux) | Attendu |
| --- | --- | --- |
| « rappelle-moi à 18 heures d'appeler le garage, non, plutôt à 19 heures » | rappel à 18 h, intitulé « appeler le garage, non, plutôt à 19 heures » | 19 h, « appeler le garage » |
| « mets un réveil à 6 heures, euh non, 6 heures et quart » | réveil à 6 h | 6 h 15 |
| « largeur 50, ou plutôt 55 » (une boîte à l'écran) | 50 mm | 55 mm |
| « mets du métal, euh non, de la soul » | cherche « métal, euh non, de la soul » | de la soul |
| « ajoute des pommes à ma liste de courses, non, des poires » | des pommes, sur une **nouvelle** liste nommée « courses, non, des poires » | des poires, sur « courses » |

**Ce que j'ai vu** : ce sont toujours les règles rapides qui se trompent, sans aucun modèle. Quand la même sorte de phrase arrive au petit modèle, il comprend presque toujours (le volume, un dossier, un « non, garde-le »). Une phrase fait exception, sur les deux passages : une liste de courses où il a gardé les deux choses.

**Réussi si** : sur vingt phrases où l'on se reprend, que je choisirai, au moins dix-huit gardent la dernière valeur, aucune n'agit sur la première, et une phrase sans reprise (« non, rien », « une boîte sans couvercle ») ne change pas.

**Lien avec la 04k** : si « comprendre avant d'agir » répare ça d'un coup, fais-le là-bas ; cette carte lui sert alors d'essai. Ces phrases ne sont pas celles de l'examen, et les ajouter à une liste ne suffira pas : je vérifierai avec d'autres.

## Journal
- 30/12, 2 h 37 (testeur) : écrite après le premier examen (04j). Phrases essayées deux fois avec le vrai petit modèle.
- 30/12, 02 h 48 (senior) : **construite**, branche `claude/equipe-04m-reprise`, commit `fe90e960`. En relecture ; je la rends après.
  - **La cause** : les règles rapides lisent la phrase telle quelle, donc la première valeur et tout le reste comme intitulé.
  - **La méthode, en simple** : avant elles, la phrase est récrite comme si elle avait été dite d'un trait. Ce qui suit « non », « euh non », « ou plutôt », « pardon », « je veux dire » remplace, dans ce qui précède, **la seule chose de la même sorte** : une heure par une heure, un nombre par un nombre, « de la soul » à la place de « du métal », « à la liste B » à la place de « à la liste A », ou l'ordre entier s'il est redit.
  - **Rien n'est deviné** : deux heures possibles, un « non, rien », un « des poires aussi », ou rien de la même sorte : la phrase est dite « douteuse ». Si une règle rapide allait agir dessus, Jarvis répond « Tu t'es repris en cours de phrase… Redis-le-moi d'un trait. » et ne fait rien. Sinon elle va au modèle telle quelle, qui les comprend bien d'après ton examen.
  - **Tes cinq phrases**, dans la vraie session avec le vrai service des rappels : rappel « appeler le garage, à 19 h » ; réveil à 6 h 15 ; « des poires » sur « courses » ; `spotify_play` « soul ». « largeur 50, ou plutôt 55 » donne « largeur 55 » (règle seule, pas essayée avec une pièce à l'écran).
  - **Limites connues** : pas de 04k, donc pas de « comprendre » général : c'est une règle de plus, mais elle ne tient pas à une liste de phrases. Seulement avec le chef d'orchestre. Sur la branche 09e, une idée dictée ne devra pas être récrite (à régler à la réunion des deux).
  - **Contrôles** : types et style bons ; 49 phrases dans le cœur (20 corrigées, 9 douteuses, 20 sans reprise inchangées), 6 essais de session ; sessions autour (suites, quotidien, plan, atelier, chat inchangé) : 130 verts ; cœur `agent` et `pensebete` : 2 647, un rouge par délai, vert rejoué seul. Suite complète pas faite.
