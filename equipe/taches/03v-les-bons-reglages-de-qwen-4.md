---
statut: a-faire
pour: senior
depend-de:
---

# 03v — Les bons réglages de Qwen 4

**PRIORITÉ 1, ce soir** (Dylan, 29 décembre, 19 h 05). À faire avant la 05d. Aucune autre réparation de la méthode avant : la 03o et la 03s attendent le résultat.

**La cause probable des ratés, lue dans le code** : `codeProvider.ts` envoie `think: false` à tout modèle de code, et `toolLoop.ts` comme `complete()` une température de 0. C'était un réglage de novembre pour de vieux modèles qui remplissaient leur place de réflexion ; Qwen 4 en a hérité. Sa [fiche](https://huggingface.co/unsloth/Qwen4-35B-A3B) dit le contraire : réflexion pour coder et pour les outils, et moins de réflexion finit en ratés et en essais refaits. La température 0 est une cause connue de [boucles](https://www.artificialignorance.net/qwen4-looping-fix-repetition-endless-thinking/).

| Usage | Réflexion | temperature | top_p | top_k | min_p | presence_penalty |
| --- | --- | --- | --- | --- | --- | --- |
| Coder, planifier, corriger, relire | allumée, niveau « high » | 1.0 | 0.95 | 20 | 0 | 0 |
| Réponse courte dans la discussion | coupée | 0.7 | 0.8 | 20 | 0 | 1.5 |

- **Vérifie d'abord dans une trace** ce qui part vraiment (`think`, `temperature`), et écris-le ici.
- **De la place pour réfléchir** : les plafonds d'étape (`STEP_LIMITS`) comptent aussi la réflexion ; sans ça on retombe sur la panne de novembre, rien d'écrit. Réflexion et réponse se comptent à part, et une réflexion sans fin s'arrête avec une phrase claire.
- **Garder sa réflexion d'un tour à l'autre** dans une même boucle d'outils (`preserve_thinking`, allumé d'origine).
- La réflexion ne sort jamais dans la réponse, le JSON, un fichier ni la voix. Elle se garde dans les traces de la mission.
- **Des réglages par modèle**, pas en dur pour tous : les autres modèles gardent les leurs, et le chat sans chef d'orchestre ne change pas.
- Les règles qui comptaient sur des réponses identiques (température 0) : cherche-les et dis lesquelles.

**Réussi si** (testeur, vrai Qwen 4) : la mission 8 (couleurs) refaite de zéro, PC au calme, mêmes tests cachés, fait nettement mieux que 1 sur 9 ; puis la 7 et une mission neuve. Deux essais de chaque, un seul peut être de la chance. Durées notées.

## Journal
- 29/12, 19 h 10 (responsable) : écrite.
