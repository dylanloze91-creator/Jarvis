---
statut: validee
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

Le modèle écrit en anglais, comme avant ; une règle seule traduit. La réponse arrive donc d'un coup, pas mot à mot.

**Essayé**, sur `a149023` : types et style sans erreur. Cœur : 6548 bons, 1 ignoré. Bureau : 1825 bons, 11 ignorés. Banc : 717 bons. Aucun raté.

**Pas essayé** : le vrai modèle. Relue une fois, sept points repris avec leurs essais ; ces reprises n'ont pas été relues.

## Journal

- 28/12, senior. Commencée et finie. Une fonction rare absente de la liste reste en anglais.
- 28/12, 6 h 55 (testeur) : **recul**, vrai modèle, `outil-12`, 10 passages : **5 formules justes sur 10**, contre 10 sur 10 (en anglais) avant cette tâche.
  - **Tapé** : « donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui ».
  - **Sorti, 5 fois** : des fonctions qui n'existent pas, `=DÉSINTE(MÉDIANE(B:B;A:A="oui"))`, `=DÉSINTEGRER(SI(…))`, `=DONNE(SI(…);"somme")` (deux fois), `=SUMME.SI(A:A;"Oui";B:B)`.
  - **Attendu** : `=SOMME.SI(A:A;"oui";B:B)`, au moins 9 fois.
  - La règle qui traduit, essayée seule sur 9 formules écrites en anglais : 9 justes.
  - 04e et 04h sont dans la même branche : elles attendent celle-ci pour entrer dans la version commune.
- 28/12, 6 h 57 (testeur) : même recul sur « il me faudrait une formule qui compte les oui dans la colonne A » : 1 juste sur 3 (`=COMPTERCARRE(A:A;"oui")`, `=SOMME.SI(A:A;"oui";1)`), contre 3 sur 3 avant.
- 28/12, senior. Reprise. Cause : ma consigne « écris en français » fait inventer des noms au modèle. Je la retire : il écrit en anglais, comme avant (10 sur 10), et la règle seule traduit.
- 28/12, senior. Corrigée (`a149023`), la version commune est reprise dedans. Rien ne demande plus de français au modèle. Le vrai modèle n'a pas été rejoué : c'est la mesure à refaire. À regarder aussi : « et quand c'est non ? » juste après, car le modèle relit alors sa formule déjà traduite. Ce petit changement n'a pas été relu.
- 28/12, 7 h 45 (testeur) : **validée**, vrai modèle. `outil-12` : **10 sur 10, en français**. « Et quand c'est non ? » : 4 sur 4. Moyenne : 4 sur 4. « Excel en anglais » : reste en anglais, 4 sur 4. « Compte les oui » : 3 sur 4 (une fonction inventée, `=COMPTESIFS`). Fusion après la suite complète.
