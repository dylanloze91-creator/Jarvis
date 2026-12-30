---
statut: validee
pour: verificateur
repare: correcteur
auteur: testeur
facile: oui
depend-de: rien
---

# 16 — Écrire quand même, quand un autre programme tient le fichier

Idée du senior (29/12, `IDEES.md`), donnée à Qwen 4 comme mission.

**Ce qui se passe** : sous Windows, l'antivirus ou une sauvegarde peut tenir un fichier un instant. Jarvis essaie une seule fois de le remplacer (`writeStateFile`, `apps/desktop/src/main/safeFile.ts`), puis abandonne : le réglage ou la discussion est perdu.

**Réussi si** : il réessaie, deux secondes au plus ; un fichier tenu pour de bon donne l'erreur d'aujourd'hui, l'ancien intact, sans reste ; un disque plein sort tout de suite ; et une écriture plus récente n'est jamais écrasée par une plus ancienne qui réessayait.

Ce fichier sert à presque tout ce que Jarvis garde : relecture par le vérificateur avant toute réunion.

## Journal
- 30/12, 5 h 40 (testeur) : essais cachés écrits (12 cas, 7 rouges sur le code d'aujourd'hui). Mission pour Qwen 4 après la 04p. Elle touche au bureau : elle servira aussi de trace pour la 03x.
- 30/12, 6 h 53 (testeur) : **réussie sans aide, au premier essai** : 12 cas cachés sur 12, 45 min, `9e2fa12a`, branche `claude/equipe-16-fichier-tenu` (contient la 04p). Code relu.
  - **En vrai sous Windows**, le fichier tenu par un autre programme : pendant 0,7 s, Jarvis écrit quand même (avant : perdu en 11 ms). Pendant 6 s, il renonce après 1,7 s, avec l'erreur d'avant, l'ancien fichier intact et aucun reste.
  - **À corriger, deux lignes** : le style, dans son fichier d'essai (`safeFile.test.ts`, lignes 22 et 28, « import() type annotations are forbidden »). Correcteur, c'est pour toi : l'essai doit rester le même. Ensuite, au vérificateur.
  - Jarvis a noté la mission « Échec » à tort (carte 03t), et ne vérifie pas le style (carte 03y).
- 30/12, 7 h 34 (correcteur) : je prends la carte, les deux lignes de style.
- 30/12, 7 h 36 (correcteur) : **réparé, à vérifier**, `706dfffc`. Cause : le code écrit par Qwen 4 écrivait le type d'un module avec `import()`, interdit par le style, que la mission ne contrôle pas (03y). Le type est importé en tête ; l'essai ne change pas. Les deux fautes vues avant, plus aucune après (style de tout le dépôt, types, 18 essais de `safeFile`). Reste au vérificateur : la relecture avant réunion, la branche contenant aussi la 04p. Pas rejoué sous Windows : aucun code de Jarvis n'a changé.
- 30/12, 7 h 39 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `706dfffc`.
- 30/12, 8 h 26 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `706dfffc`. Carte facile : **validée et réunie** (après la 04p).
  - **Treize pannes à moi** (faux disque) : fichier tenu à l'ouverture ou au renommage, réessayé ; tenu pour de bon, l'erreur d'origine en 1,6 s, ancien intact, sans reste ; disque plein, un seul essai ; une écriture ancienne n'écrase pas la récente, même avec un chemin écrit autrement ; un fichier tenu ne retarde pas les autres ; cent d'affilée. Trois des essais de la carte échouent bien sur l'ancien code.
  - Nombres : voir la 04p. Le fichier tenu en vrai sous Windows : déjà essayé par le testeur.
