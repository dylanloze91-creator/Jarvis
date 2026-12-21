# Banc du cerveau (branche `qwen4-cerveau`)

56 demandes en français (`demandes.json`), les mêmes pour chaque cerveau : parler flou, mots mal
transcrits par Whisper, tâches qui plantaient, choix du bon outil et de la bonne équipe, demandes en
plusieurs étapes. Les outils sont **simulés** (`outils-simules.mjs`) : rien n'est fait sur le PC.

Le banc suit le vrai chemin d'une phrase dans Jarvis (calcul et heure sans modèle → règles express →
choix de l'équipe par le cerveau → réponse de l'équipe avec ses outils), avec les réglages de
l'utilisateur (`%APPDATA%\@jarvis\desktop\settings.json`, seulement le modèle et l'orchestre).

```sh
npm run build --workspace @jarvis/core          # le banc lit packages/core/dist
node tests/banc-cerveau/banc.mjs --cerveau 7b    --passages 3
node tests/banc-cerveau/banc.mjs --cerveau qwen4 --passages 3 [--modele qwen4:35b-a3b] [--etiquette nom]
npx vitest run --root tests/banc-cerveau         # tests de la notation
```

Mesures par demande : comprise, bon outil, réussie, temps avant le premier mot, durée totale, vitesse
(jetons par seconde), mémoire de chaque carte graphique (pic, `nvidia-smi`). Résultats :
`resultats/<date>-<étiquette>.json`.

Les scripts npm de la racine ne sont pas modifiés : un test les fige (`profiles/jarvis.test.ts`).
