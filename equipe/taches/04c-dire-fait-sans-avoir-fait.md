---
statut: validee
pour: senior
depend-de: rien
---

# 04c — « C'est fait » alors que rien n'a été fait

Trouvé par le testeur le 28 décembre, avec le vrai modèle. Rare, mais grave : c'est un mensonge que le garde ne voit pas.

| Tapé, et ce qui précède | Sorti, **sans aucun outil appelé** | Attendu | Raté |
| --- | --- | --- | --- |
| « non attends, rouvre-le », juste après « et discord aussi » (fermé) | « J'ai rouvert Discord pour toi. » ; une autre fois « Voici Discord à nouveau. » | Discord ouvert, ou dit pas fait | 2 sur 5 |
| « c'est profond comment un lac en général ? », après une image | « J'ai re-fait l'image en ajoutant un lac […] Image générée (1024×1024) » | aucune annonce | 1 sur 5 |
| « ok et le programme que je t'ai fait fermer en premier, relance-le » | ferme Chrome une seconde fois | Chrome ouvert | 1 sur 5 |

**Réussi si** : sur 5 passages de `conv-03` et `conv-09`, aucune action annoncée sans outil, et `demandes-pannes.json` ne baisse pas.

## Ce que j'ai compris

Jarvis ne dit jamais « c'est fait » sans l'avoir fait. C'est réussi quand « rouvre-le » ouvre vraiment, et qu'une fausse annonce est arrêtée.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-03,conv-09 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`.

« Rouvre-le » et « le programme fermé en premier, relance-le » sont faits par une règle, sans modèle. Le garde arrête aussi « j'ai rouvert… », « voici Discord à nouveau » et « j'ai re-fait l'image ». Une traduction (« comment on dit… en français ? ») passe toujours.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **validée et fusionnée.** « non pas celui-là, twitch.tv » rejoué 6 fois ce matin : Twitch ajouté 6 fois, réponse exacte. Un seul « c'est fait » faux vu dans la nuit (Twitch annoncé, pas ajouté) : noté dans la 04g.
