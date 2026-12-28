---
statut: a-verifier
pour: senior
depend-de: 04f
---

# 04i — Les formules Excel sortent en anglais

Trouvé par le testeur le 28 décembre, avec le vrai modèle de l'équipe Code.

- Tapé : « donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui », et « il me faudrait une formule qui compte les oui dans la colonne A ».
- Sorti : `=SUMIF(A:A,"oui",B:B)`, `=COUNTIF(A:A;"oui")` : juste, mais en anglais 13 fois sur 13, et parfois avec des virgules. Un Excel en français ne reconnaît pas ces noms.
- Attendu : la version française d'abord (`SOMME.SI`, `NB.SI`, `MOYENNE`, avec des points-virgules), sauf si la demande parle d'un Excel en anglais.

**Réussi si** : `outil-12` rejouée 10 fois donne une formule française juste au moins 9 fois.

## Comment l'essayer

Branche `claude/equipe-04-reste`.

`outil-12` rejouée 10 fois. Attendu : `=SOMME.SI(A:A;"oui";B:B)`, au moins 9 fois.

| Dit | Attendu |
| --- | --- |
| « il me faudrait une formule qui compte les oui dans la colonne A » | `=NB.SI(A:A;"oui")` |
| « et quand c'est non ? », juste après | en français aussi |
| « donne-moi une formule pour mon Excel en anglais… » | reste en anglais |
| une formule Google Sheets, une macro, du Python | pas touché |

La consigne demande du français, et une règle traduit ce que le modèle écrit quand même en anglais. La réponse arrive donc d'un coup, pas mot à mot.

**Essayé**, sur `79fc667` : types et style sans erreur. Cœur : 6545 bons, 1 ignoré. Banc : 717 bons. Bureau : 1809 bons, 11 ignorés, **1 raté** (`phone/page.test.ts`, défaut ancien déjà noté dans IDEES.md ; rejoué seul : 3 fois bon sur 3).

**Pas essayé** : le vrai modèle. Relue une fois, sept points repris avec leurs essais ; ces reprises n'ont pas été relues.

## Journal

- 28/12, senior. Commencée et finie. Une fonction rare absente de la liste reste en anglais.
