---
statut: en-cours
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

## Comment l'essayer

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`. Le modèle ne tourne que chez le testeur : sans modèle, joue la même discussion avec un faux modèle.

(rempli par le senior)

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
