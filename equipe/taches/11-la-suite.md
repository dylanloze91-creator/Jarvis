---
statut: attend-dylan
pour: senior
depend-de: 10
---

# 11 — La suite

À découper avec Dylan et Claude (le chat) avant de commencer. Statut `attend-dylan` quand tu y arrives.

- La surveillance qui agit (`docs/specs/surveillance-qui-agit.md` sur `claude/dev`), dès que l'imprimante remarche.
- La vraie conversation à la voix, et la carte graphique libérée quand un jeu démarre.
- Chef de projet, maison, Driver's Ink.

## Les nouvelles fonctions, dans l'ordre proposé

Imaginées par Claude (le chat) le 28 décembre au soir, à la demande de Dylan (« utilise ta créativité pour ajouter des fonctionnalités à la roadmap »). Elles sont **au programme, pas encore à construire** : chacune aura sa carte quand Dylan l'aura choisie.

| | Fonction | Ce que ça donne | S'appuie sur |
|---|---|---|---|
| A | **Qwen 4 travaille la nuit** | Le soir : « creuse cette idée cette nuit ». Il prépare une page : ce que c'est, comment faire, combien ça coûte, ce qui bloque. Le matin, une seule notification. Tout en local, sans Claude. Il cherche et écrit, il n'achète, n'installe et ne modifie rien | boîte à idées (09d, 09e), recherche vérifiée (10c) |
| B | **« Où j'en étais ? »** | Pour chaque projet : la dernière chose faite, la prochaine, ce qui bloque et ce qui attend quelqu'un. Première brique du chef de projet | listes, notes, mémoire |
| C | **Les commandes à la voix** | « J'ai vendu deux bandeaux, trente euros, à livrer vendredi » : la commande est notée, le rappel posé, le total du mois juste. Toute addition est faite par du code, jamais par un modèle. Les données restent sur le PC | listes, rappels, calculs exacts (10b) |
| D | **Le guide mains prises** | Une réparation ou un montage étape par étape, à la voix : « suivant », « répète », « attends », « quelle taille de clé ? ». Il retient l'étape si on revient demain. Une valeur vient d'une source, ou il dit qu'il ne l'a pas | 10c, 10d, couper Jarvis (10a) |
| E | **Le bilan de ses ratés** | Chaque « non, pas ça » est gardé sur le PC. Une fois par semaine : les trois erreurs qui reviennent le plus et la correction proposée. Rien ne change sans accord ; aucune phrase de Dylan dans le dépôt | cahier d'apprentissage existant |
| F | **Une photo, une pièce** | Photo d'une pièce cassée à côté d'une règle : Jarvis propose la forme la plus proche et demande les cotes qui comptent. Une cote lue sur la photo est dite approximative, jamais utilisée sans confirmation | les yeux, l'atelier |
| G | **Le guetteur de prix** | « Préviens-moi si cette machine passe sous tel prix » : une vérification par jour, un message seulement si ça vaut le coup, avec le lien et la date. Un vendeur qui bloque : c'est dit. Jamais d'achat | recherche, prendre les devants |
| H | **Holo desk : mesurer et éclater** | Deux doigts sur la pièce donnent la distance en millimètres. « Écarte les morceaux » ouvre un boîtier en vue éclatée, « referme » le remonte | après 08a et 08b |
| I | **Les ambiances** | « Je bosse », « je joue », « je dors » : une phrase règle la musique, le volume, les annonces et la carte graphique ; les lumières quand elles seront reliées | 09f, la maison |

**Règles communes** : rien qui surveille le PC en permanence ; rien de coûteux sans accord ; chaque fonction marche depuis le téléphone, sauf F (la photo vient du téléphone, le travail se fait sur le PC) et H (PC seulement).

**L'avis de Claude** : A, B et C d'abord. A ne coûte rien sur l'abonnement, B et C servent tous les jours. Et rien de tout ça avant la 5.0.86 et les corrections en cours.

## Comment l'essayer

(rempli par le senior)

## Journal


- 28/12, senior. **Attend Dylan** : par quoi veux-tu commencer, chef de projet, la maison ou Driver's Ink ? Une phrase sur ce que tu en attends suffit pour écrire les cartes.
  - Déjà fait ailleurs : la carte graphique libérée pour un jeu (09f, validée) et couper Jarvis en parlant (10a, à vérifier).
  - La surveillance qui agit attend que l'imprimante remarche.
