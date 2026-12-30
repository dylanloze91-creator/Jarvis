---
statut: a-faire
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
