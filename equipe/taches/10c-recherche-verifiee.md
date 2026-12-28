---
statut: a-verifier
pour: senior
depend-de: 10b
---

# 10c — La recherche vérifiée (morceau 2 de la 10)

Une question sur la voiture, l'électronique, la robotique ou les machines : Jarvis lit jusqu'à cinq pages avec Qwen 4 et ne dit que ce qu'il y a retrouvé, avec les liens.

**Réussi si** : sur 20 questions écrites par le testeur, au moins 16 justes avec leur source, et aucune cote ni référence inventée.

## Comment l'essayer

Branche `claude/equipe-10-savoir` (`85fa097a`). Coupé par défaut : Réglages → recherche web → « Réponses vérifiées ». Il faut le chef d'orchestre et Qwen 4.

**Il faut aussi Tavily.** Sans clé, les moteurs n'ont rendu presque aucune page (essai du 28/12, 8 questions). La clé de Dylan n'est que dans sa Live : je n'y ai pas touché. Sans clé dans le Jarvis d'essai, la mesure des 20 questions n'a pas de sens.

| Dire | Attendu |
|---|---|
| « Quel couple pour un servomoteur MG996R ? » | 9,4 kg·cm sous 4,8 V et 11 sous 6 V, « Sûr » ou « Probable », et les liens |
| « Quelle tension doit donner un alternateur de voiture ? » | Environ 13,3 à 14,8 V |
| « Pourquoi ma buse d'imprimante 3D se bouche ? » | Deux à quatre causes, avec l'essai qui tranche |
| « Quel fusible pour la clim de ma voiture ? » | Demande la marque, le modèle et l'année, sans chercher |
| Une référence qui n'existe pas | « Je n'ai rien trouvé de sûr », jamais un chiffre |
| « Où est ma voiture garée ? », « mets du jazz » | Comme avant |

À compter : bonnes, fausses, « rien trouvé », et le temps. Une fausse réponse est plus grave que trois « rien trouvé ». Le journal de débogage dit pourquoi une réponse a été refusée.

**Essayé** : faux web et faux modèle ; lecture de vraies pages sur six questions, sans modèle. Les bonnes valeurs arrivent jusqu'à Qwen 4 pour le MG996R et l'alternateur.

**Pas essayé** : aucune réponse de Qwen 4, donc ni la qualité ni le temps ; Tavily ; la voix ; la vraie fenêtre.

**Limites** : prix en euros seulement ; « et pour une autre voiture ? » juste après n'est pas compris comme une suite, il faut redire la question.

## Journal

- 28/12, senior. **À vérifier** (`85fa097a`).
  - Ce qui garantit la réponse : chaque phrase citée est retrouvée mot pour mot, chaque nombre et chaque référence aussi, puis Qwen 4 relit la réponse face aux seules phrases citées. Un refus : une seconde chance, puis « rien trouvé de sûr ». Les règles seules laissaient passer des contresens : le résultat dépend donc de cette contre-lecture, jamais essayée en vrai.
  - **Relecture** : deux passes, 18 défauts, corrigés avec leurs essais, sauf les prix en dollars. **Les six dernières corrections n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 451 bons. Bureau : 2 074 bons et banc 756 bons juste avant ces six corrections. Bureau relancé après, dossier principal seulement : 1 853 bons, mais `missionWorkflow.test.ts` et `dotnetProject.test.ts` n'ont pas démarré ; relancés seuls, 7 sur 7. Cause pas cherchée. Aucun `__golden__` régénéré.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
