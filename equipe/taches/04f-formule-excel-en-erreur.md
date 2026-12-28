---
statut: validee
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

Branche `claude/equipe-04-suites`.

`node tests/banc-cerveau/banc.mjs --cerveau 7b --seulement outil-12 --passages 10 --etiquette essai`

Attendu : une formule juste 10 fois sur 10. Le banc exige maintenant la formule (`SOMME.SI`, `SOMME.SI.ENS`, `SOMMEPROD`…) : un charabia est un raté.

L'équipe Code n'a plus aucun outil quand la phrase demande clairement d'écrire ou d'expliquer du code. À essayer aussi : « comment je fais une somme en Excel » (la réponse), « peux-tu me fermer Excel » (l'équipe PC), « écris un script et enregistre-le sur le Bureau » (les outils de secours restent).

**Limite** : une tournure non prévue garde les outils, donc le risque de charabia d'avant.

**Essayé**, sur `a3bf6ca` : types et style sans erreur. Bureau : 1809 bons, 11 ignorés. Banc : 716 bons. Cœur : 6505 bons, 1 ignoré, **1 raté** (`learning/experienceFamilies.test.ts`, délai de 5 s dépassé pendant la suite ; rejoué seul : 3 fois bon sur 3, branche sans rapport).

**Pas essayé** : le vrai modèle. La dernière correction après relecture n'a pas été relue une fois de plus.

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
- 28/12, senior. Corrigée. Relue trois fois : la première règle allait trop loin (« ferme Excel », « le code wifi »), elle est refaite et resserrée. Un ancien essai (`orchestra-session.test.ts`) attendait les outils de secours pour « écris une fonction… » : il est coupé en deux, cette phrase n'en a plus, « corrige le bug dans mon projet » les garde.
- 28/12, 5 h 35 (testeur) : **validée**, vrai modèle. `outil-12` : formule juste **10 fois sur 10** (2 sur 10 avant). Trois autres demandes à moi (moyenne, compter les oui, script Python), 3 passages : 9 sur 9. « Peux-tu me fermer Excel » ferme Excel 3 sur 3. Règle essayée sur 17 phrases : 16 bonnes ; « tu saurais me faire une formule google sheets qui additionne deux colonnes » garde les outils. À côté : les formules sortent presque toujours en anglais, carte 04i.
