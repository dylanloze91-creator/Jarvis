---
statut: validee
pour: senior
depend-de: rien
---

# 04d — De petites phrases envoyées à la mauvaise équipe

Trouvé par le testeur le 28 décembre, avec le vrai modèle. Souvent la réponse reste juste, parce que l'équipe se débrouille ; mais c'est plus lent, et parfois à côté.

| Tapé, et ce qui précède | Équipe choisie | Attendu | Fréquence |
| --- | --- | --- | --- |
| « et pour faire de la 3D ? », après « c'est quoi une bonne quantité de ram pour jouer ? » | la tête : « sa réponse peut prendre une à deux minutes » | Conversation | 5 sur 5 |
| « bon je pars sur celle-là, en deux mètres », à propos d'une table | Fichiers (1 fois, il ouvre un PDF qui n'a rien à voir), Internet | Conversation | 5 sur 5 |
| « la moins chère c'est laquelle ? », entre chêne et pin | demande un budget au lieu de répondre (3 sur 5), ou passe à la tête | « le pin » | 4 sur 5 |
| « le dentiste c'est à quelle heure déjà ? », juste après la lecture de l'agenda | Mémoire (réponse juste) | Google ou Conversation | 5 sur 5 |
| « ok et la pièce en cours, montre-moi une photo », pendant une impression | Images, Fichiers ou Conversation (photo prise 4 fois sur 5) | Imprimante | 5 sur 5 |
| « cherche aussi la facture du garage » | Internet (fichier trouvé quand même) | Fichiers | 2 sur 2 |

**Réussi si** : au moins 9 demandes sur 10 à la bonne équipe sur les dix conversations, à chaque passage (28 décembre : 89 %, puis 91 %).

## Ce que j'ai compris

Les petites phrases vont à la bonne équipe. C'est réussi à 9 sur 10.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`.

Changé pour les six phrases du tableau. Une petite phrase qui continue une réponse va à la Conversation, qui peut encore passer la main. À surveiller : « et le chauffage ? » ou « ça donne quoi le match ? » après une discussion ne doivent pas être répondus de mémoire.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **validée et fusionnée.** Demandes de tous les jours : 124 puis 123 sur 126 (123,7 avant). Reste : « il faut combien de couches d'habitude ? » part à la mémoire (2 fois sur 2).
