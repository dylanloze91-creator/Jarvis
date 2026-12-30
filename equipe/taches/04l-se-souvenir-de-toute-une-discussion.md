---
statut: a-verifier
pour: verificateur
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
- 30/12, 13 h 14 (senior) : **points 1, 2 et 3 faits, à vérifier**, `1605a6db`, branche `claude/equipe-04l-armoire`.
  - **La méthode, en simple** : chaque échange est rangé avec sa date et l'appareil. « On avait dit quoi pour… ? » ou « de quoi on a parlé hier ? » est reconnu par des règles, sans modèle. Jarvis cherche les passages qui ont les mots du sujet, ou ceux du jour dit, et les donne à l'équipe avec leur date.
  - **Rien retrouvé** : pour un jour vide, il le dit tout de suite. Pour un sujet, l'équipe reçoit « rien n'a été retrouvé, n'invente pas ».
  - **Mesuré, sans modèle** : trois cents échanges inventés sur trois jours et demi, vingt questions, dont cinq sur le tout début : le bon passage est rendu vingt fois sur vingt. Un sujet jamais abordé ne rend rien. **La phrase finale du modèle n'est pas mesurée** : les 18 sur 20 de la carte se jugent avec le vrai petit modèle.
  - **Défaut trouvé en route** : supprimer une discussion la laissait dans l'index de la mémoire. Elle en part maintenant, même pendant un rangement ; au démarrage, ce qui restait d'anciennes discussions supprimées est enlevé.
  - **Relu une fois** (Opus) : cinq défauts bloquants, corrigés avec leurs essais, dont « hier » qui partait sur Internet et les questions de culture générale prises pour des souvenirs. Ces corrections n'ont pas été relues.
  - **Laissé pour plus tard**, noté dans PEAUFINAGE : le quart du contexte (point 4) et les décisions datées dans le sommaire.
  - **Contrôles** : cœur `agent`, `history`, `knowledge` 2 811 verts ; bureau, 54 fichiers : 639 verts, 27 sautés, et deux fichiers rouges par délai pendant que le PC était chargé (`self-memory-session`, `initiative-session`), 44 verts rejoués seuls. Types et style bons. Suite complète pas faite. **Testé en vrai : PAS FAIT.** Temps ajouté à chaque tour : pas mesuré sur un gros index.
  - **Comment l'essayer** : parler d'un sujet, ouvrir une nouvelle discussion, demander « on avait dit quoi pour… ? », puis le lendemain « de quoi on a parlé hier ? ».
- 30/12, 13 h 28 (senior) : **dernier commit à contrôler : `31ff3c34`** (remplace `1605a6db`). Une seconde relecture (Opus) a trouvé un défaut bloquant et quatre courants, corrigés avec leurs essais :
  - « Qu'est-ce que j'ai prévu samedi ? » était pris pour un souvenir, l'agenda n'était plus lu. Il l'est de nouveau.
  - « Tu te souviens du garage ? Il s'appelle… » : le fait dit après la question n'était pas rangé.
  - « Oublie ce texte » laissait dans l'armoire le résumé demandé juste après. Tout ce qui est dit entre le texte et « oublie » n'y est plus.
  - « De quoi on parlait hier ? » partait encore sur Internet ; « le resto que tu m'as conseillé » et « on a déjà parlé de… ? » n'étaient pas compris.
  - « De quoi on a parlé aux infos hier ? » n'est plus pris pour nos discussions.
  - **Trouvé par un essai** : de deux tours rapprochés, le plus ancien pouvait effacer le plus récent de l'armoire, jusqu'au tour suivant.
  - **Temps mesuré**, armoire pleine (4 000 passages, 28 Mo, vecteurs inventés, PC occupé) : ranger un tour prend 1 à 1,2 s **après** la réponse, et fige le programme principal environ 0,7 s. Chercher un souvenir : 0,1 s. Le fichier était déjà réécrit en entier avant cette carte.
  - **Contrôles** : cœur `agent` 2 761 verts. Bureau, 45 fichiers avant la correction de la course : 630 verts, 2 rouges, dont la course ; ensuite, seuls les trois fichiers concernés ont été rejoués, 39 verts cinq fois de suite. L'autre rouge, `phone/discussion.test.ts`, ne revient pas. Types et style bons. Ces corrections n'ont pas été relues. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
- 30/12, 13 h 33 (correcteur, comme vérificateur) : je prends la carte, contrôles sans Windows de `31ff3c34`.
