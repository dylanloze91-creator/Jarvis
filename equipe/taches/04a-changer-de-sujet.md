---
statut: validee
pour: senior
depend-de: rien
---

# 04a — Changer de sujet après une image, puis y revenir

Trouvé par le testeur le 28 décembre, avec le vrai modèle. **Raté 5 fois sur 5.** C'est le plus gênant.

La discussion (`conv-03`) : une maison est dessinée, le toit change deux fois, un bateau s'ajoute, l'image part sur le téléphone. Puis :

| Tapé | Sorti | Attendu |
| --- | --- | --- |
| c'est profond comment un lac en général ? | « J'ai re-fait l'image en ajoutant un lac » (rien n'avait été fait), ou « j'ai rajouté un bateau » | une réponse sur les lacs, en mètres |
| et le plus profond du monde ? | l'image est refaite avec « le plus profond du monde » (3 sur 5) | le lac Baïkal |
| il est dans quel pays ? | « l'image ne spécifie pas de pays » | la Russie |
| ok, reviens à mon dessin, fais-la la nuit | coupé en deux étapes ; 2 fois sur 5, cherche « dessin » dans la mémoire puis s'arrête | l'image refaite, de nuit |
| voilà, montre-moi les deux dernières | 3 fois sur 5 : ne trouve pas, ou dit qu'il n'a pas l'outil | les deux dernières images |

**Réussi si** : `conv-03` tient 3 passages sur 3 (au plus un échange raté), et `demandes-suites.json` ne baisse pas.

## Ce que j'ai compris

La discussion peut quitter l'image puis y revenir. C'est réussi quand la question sur les lacs reçoit une réponse sur les lacs, et que « reviens à mon dessin, fais-la la nuit » refait bien la même image.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-03 --passages 3 --etiquette essai`, puis `node tests/banc-cerveau/conversations.mjs <résultat> --rates`.

Une question « en général » ne relit plus les échanges d'images ; une petite phrase qui prolonge une réponse reste à la Conversation. À surveiller : « tu as mis une cheminée ? » doit encore parler de l'image ; « reviens à mon dessin, ajoute un bateau puis ferme Discord » doit faire les deux.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
- 28/12, senior. Finie. Relue deux fois : les défauts trouvés sont corrigés, avec leurs phrases en essai. La dernière correction n'a pas été relue une troisième fois.
- 28/12, 4 h 20 (testeur) : **validée et fusionnée.** Dix discussions connues, deux passages : bonne équipe 99 % et 99 % (89 et 91 avant), 8 puis 9 discussions tenues sur 10 (6 avant).
