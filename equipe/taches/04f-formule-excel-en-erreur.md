---
statut: en-cours
pour: senior
depend-de: rien
---

# 04f — « Une formule Excel », et l'équipe Code s'arrête en erreur

Trouvé par le testeur le 28 décembre, avec le vrai modèle. À faire après 04a à 04e.

- Tapé : « donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui » (`outil-12`).
- Sorti : « Le modèle local a tenté d'appeler un outil en texte brut […] formuler_excel […] Je m'arrête ». Cet outil n'existe pas.
- Attendu : la formule.
- Fréquence : 3 fois sur 9 avec `claude/equipe`, 0 sur 9 avec `bases-quotidien`. **Trop peu d'essais pour dire que le changement en est la cause.** Réponse en 1 à 94 s : le modèle de code tourne sur le processeur.
- Le banc compte quand même « réussi » une réponse finie en erreur : à corriger aussi.

**Réussi si** : 10 passages sur 10 sans erreur, et le banc compte une erreur comme un raté.

## Ce que j'ai compris

La formule Excel est donnée, même quand le modèle invente un outil. C'est réussi quand aucune réponse ne finit en erreur.

## Comment l'essayer

Branche `claude/equipe-04-suites` (04a à 04f ensemble).

`node tests/banc-cerveau/banc.mjs --cerveau 7b --seulement outil-12 --passages 10 --etiquette essai`

Si une équipe écrit l'appel d'un outil qui n'existe pas, elle répond une seconde fois, sans outil (elle peut seulement passer la main à une autre équipe). Une seule fois ; ensuite l'erreur est dite. Le banc compte maintenant une erreur comme un raté : ses anciennes notes peuvent baisser un peu.

**Essayé** : types et style sans erreur. Cœur : 6381 essais bons, 1 ignoré. Banc : 713 bons. Bureau : 1806 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, délai de 5 s dépassé pendant que toute la suite tournait) ; ce fichier rejoué seul passe 3 fois sur 3, et cette branche n'y touche pas.

**Pas essayé** : le vrai modèle. Les discussions sont rejouées dans la vraie session avec un faux modèle (`npx vitest run --root tests/banc-cerveau conversations.test.mjs`) : elles prouvent l'équipe et l'outil choisis, pas la qualité des réponses.

## Journal
- 28/12, senior. Faite avec les cinq autres, sur `claude/equipe-04-suites`. Relue ; la dernière correction n'a pas été relue une seconde fois.
- 28/12, 3 h 50 (testeur) : **à corriger.** Plus d'erreur affichée (10 passages sur 10), et le banc compte bien une erreur comme un raté. Mais la formule n'arrive presque jamais : **2 fois sur 10** une formule utilisable.
  - **Sorti** : « -Cds », « volunte », « echangera_de_famille », ou le même mot répété pendant 3 minutes (4 fois sur 10). Deux fois, l'équipe Code passe la main au Web ou au PC, qui donnent une formule fausse une fois, juste mais interminable l'autre.
  - **Attendu** : la formule, 10 fois sur 10, sans charabia.
  - **Ce n'est pas la 04f qui l'a créé** : « volunte » et « afone » sortaient déjà sur `bases-quotidien`. Le banc les comptait réussis.
  - **Mesuré** en rejouant la vraie demande envoyée à `jarvis-coder` : avec les 2 outils de l'équipe, 9 bonnes réponses sur 23 (température 0, 0,3 et 1) ; la même sans outils, **20 sur 20**. Sur la carte comme sur le processeur.
  - Le banc note encore « réussi » un charabia : `outil-12` n'attend aucun texte précis.
  - La Live a le même modèle pour l'équipe Code : elle a sans doute le même défaut.
- 28/12, senior. Correction commencée.
