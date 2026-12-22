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

## Ajouts du 22 décembre 2026

- `demandes-22-dec.json` : 14 demandes tirées des essais de Dylan sur son téléphone (phrase mal
  transcrite qui lançait Spotify, « réfléchis bien » avec un mot mal dicté, comparaison avant un achat,
  phrase incompréhensible). Fichier à part pour que les 56 restent comparables :
  `--demandes demandes.json,demandes-22-dec.json`.
- Nouvelles attentes dans une demande : `question` (Jarvis doit poser une question au lieu d'agir),
  `interdits` (outils qui ne doivent jamais partir, par exemple `spotify_`), `jamaisDit` (mots que la
  réponse ne doit pas contenir, par exemple un renvoi vers un site), `outilsLibres`.
- `--equipes cerveau` : toutes les équipes suivent le cerveau essayé (pour comparer des cerveaux).
- `--ollama-tete URL` : la tête (Qwen 4) sur un second serveur Ollama (une carte graphique par modèle).
- `--ordre melange` : le travail lourd réparti au milieu des demandes courtes.
- `cartes.mjs a.json b.json` : compare deux passages « mélangés » (un serveur contre deux), le cerveau
  qui parle et Qwen 4 à part.

```sh
# Comparer des cerveaux (mêmes demandes, 3 passages, sans la tête)
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes.json,demandes-22-dec.json --passages 3 --etiquette cerveau-qwen3.5-4b
# Une carte par modèle : un serveur, puis deux
node tests/banc-cerveau/banc.mjs --demandes demandes.json,demandes-22-dec.json,demandes-lourdes.json \
  --ordre melange --passages 3 --etiquette un-serveur
node tests/banc-cerveau/banc.mjs --demandes demandes.json,demandes-22-dec.json,demandes-lourdes.json \
  --ordre melange --passages 3 --etiquette deux-serveurs \
  --ollama http://127.0.0.1:11435 --ollama-tete http://127.0.0.1:11436
```
