---
statut: en-cours
pour: senior
depend-de: 04k
---

# 04l — Se souvenir de toute une discussion

Demande de Dylan, 29 décembre, 14 h 30 : quand la discussion devient trop longue, Jarvis en garde environ le dernier quart devant lui, range le reste sur le disque, et va le rechercher quand on lui demande de se souvenir.

**La méthode, en simple** : un bureau, une armoire, un sommaire. Le bureau garde les derniers échanges mot pour mot. L'armoire garde **tout** le reste, mot pour mot, avec la date. Le sommaire, quelques lignes toujours sous ses yeux, dit ce qu'il y a dans l'armoire, pour qu'il pense à l'ouvrir. L'autre façon, un modèle qui lit tout à chaque fois, est plus simple mais lente et prend la carte graphique.

**Une grande partie existe déjà : ne la refais pas.** Le résumé du début (`history/recap.ts`), la discussion commune au PC, au téléphone et aux enceintes (`history/shared.ts`), l'index des conversations (`knowledge.ts`), la discussion entière gardée sur le disque. **Mesure d'abord** ce qui rate, puis complète :

1. **Rien ne tombe de l'armoire** : `indexConversation` ne garde que la fin de chaque discussion (`MAX_CONVERSATION_CHARS`) et `capIndex` limite le total. Le début d'une longue discussion n'est donc plus trouvable. Range par morceaux, au fil de l'eau, sans tout recalculer à chaque tour.
2. **Le bon tiroir** : retrouver par sujet, par mot et par moment (« ce matin », « la semaine dernière »), et rendre l'échange entier, avec sa date et l'appareil, pas une phrase isolée.
3. **Penser à ouvrir l'armoire** : « tu te souviens du truc de la carte graphique ? », « qu'est-ce que j'avais décidé ? », « on en était où ? ». Le sommaire garde les décisions et les sujets avec leur date. Rien trouvé : le dire, jamais inventer un souvenir.
4. **Le quart** : après un résumé, le petit modèle ne garde qu'environ 1 300 jetons mot pour mot. Essaie un quart de son contexte et mesure : fil gardé, temps de réponse.

**Ne bouge pas** : tours privés jamais rangés ; « oublie ça » efface partout, bureau, sommaire et armoire ; tout reste sur le PC ; aucun texte de Dylan dans le dépôt ni dans un essai.

**Réussi si**, avec une discussion inventée de trois cents échanges sur plusieurs jours, changée d'appareil en route : dix-huit questions de souvenir sur vingt justes, dont cinq sur le tout début ; aucun faux souvenir ; et pas plus d'une demi-seconde ajoutée quand on ne demande pas de se souvenir.

## Journal
- 30/12, 12 h 17 (senior) : **je la prends**, branche `claude/equipe-04l-armoire`. Elle part de la version commune, sans attendre la 04k.
  - **Point 1 fait, `95d045d9`** : toute la discussion est rangée, avec la date et l'appareil. Avant, seuls ses 40 000 derniers caractères l'étaient ; comme la coupe avançait, tous les passages étaient recalculés à chaque tour. Maintenant, un tour de plus en calcule un ou deux. Au-delà du plafond, un vieux passage garde ses mots et perd seulement sa recherche par le sens.
  - Un essai existant disait « sa fin est gardée, pas son début » : son attendu change, c'est ta demande sur cette carte.
  - **Pas encore branché dans la discussion.** Essais de la mémoire : 17 verts.
