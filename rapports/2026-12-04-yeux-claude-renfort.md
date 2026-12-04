# Les yeux : banc noté de l'examen, puis Claude en renfort pour les photos

4 décembre 2026, branche `claude/yeux-electronique`. Jarvis Test seulement. Rien de publié, pas de fusion,
`CLAUDE.md` non modifié. Ce rapport ne contient que des chiffres : ni photo, ni phrase de l'utilisateur.

## 1. Banc noté de l'examen

L'utilisateur a validé 10 questions (5 d'origine, 5 sur des photos renvoyées). Une photo manque encore.
Banc : `npm run banc:examen --workspace @jarvis/desktop`, 3 passages, vrai chemin « regarder », 22 minutes.

| | gemma3:4b | qwen3-vl:4b-instruct |
| --- | --- | --- |
| Bonnes réponses (sur 30) | 7 | 12 |
| Références lues (sur 12) | 0 | 6 |
| Fausses dites avec assurance | 0 | 3 |
| Fausses dites avec prudence | 3 | 1 |
| Temps par photo, médiane | 18,6 s | 19,4 s |
| Pire temps | 25,1 s | 81,8 s (recherche web) |
| Carte graphique au plus | 5 122 Mo | 5 440 Mo |

Par question, qwen3-vl réussit 3 fois sur 3 : les deux plateaux vides, l'imprimante, la carte nette dont il lit
la référence. Il rate 3 fois sur 3 les six autres : photos sombres ou floues, câblage, soudure, comptage de fils.

Limites de la notation (relecture du premier passage) :

- 3 des 7 bonnes réponses de gemma3 sont un coup de chance de la notation par mots.
- Les fausses réponses dites avec assurance sont sous-comptées des deux côtés : deux n'étaient pas prévues par
  les listes de mots interdits.

Conclusion : `qwen3-vl:4b-instruct` reste le modèle des yeux. Il n'est pas fiable pour juger un câblage ou une
soudure, et il ne sait pas qu'il se trompe.

## 2. Claude en renfort pour les photos

Décision de l'utilisateur le 4 décembre : appel **automatique**, sans carte, borné par un **plafond par mois**.
C'est une différence voulue avec le Développeur et le savoir, où chaque appel demande un clic.

### Ce qui est fait

- Réglage `yeux.claude` (`enabled`, `capPerMonthEur`), facultatif, sans défaut Zod : absent ou coupé, rien ne
  change. `parseSettings({})` ne gagne aucune clé. Case à cocher dans Réglages → Services → Imprimante, sous
  « Les yeux de Jarvis » (Jarvis Test seulement). La clé est celle de Réglages → Développeur → « Claude en
  renfort » (coffre).
- Qui décide : des règles, jamais le modèle local (`packages/core/src/yeux/renfortYeux.ts`).
  - Question de sécurité (soudure, câblage, fil dénudé, court-circuit, mise sous tension) : Claude regarde tout
    de suite, sans passer par le modèle local.
  - Autre question : le modèle local regarde ; s'il dit lui-même qu'il ne voit pas (ou si sa réponse est vide
    ou coupée), Claude regarde ensuite.
  - « Demande à Claude » : Claude regarde.
- Câblage de l'enceinte : Claude lit les fils avec la même consigne, et la comparaison à `config.h` reste du code.
- Modèle : Claude Sonnet 5.5. Sortie bornée à 2 000 jetons.
- Plafond : 2 € par mois si rien n'est réglé. Vérifié avant l'appel (compté large : 5 000 jetons pour la photo),
  coût réel compté après. Registre à part : `userData/yeux/renfort.json`. Registre illisible : pas d'appel.
- Jamais depuis une enceinte. Photo de plus de 3,5 Mo : pas d'envoi.
- Ce qui est dit : sous chaque réponse, « Vu par Claude Sonnet 5.5 : la photo a été envoyée à Anthropic », le
  coût de l'appel et la dépense du mois. Le rappel de sécurité reste ajouté par du code, et une phrase qui
  conseille d'agir reste retirée.
- Quand Claude aurait dû regarder mais ne l'a pas fait (clé absente, plafond, panne) : le modèle local répond,
  et la réponse dit pourquoi et de s'en méfier.
- Apprentissage : un tour regardé par Claude est marqué (`PhotoDiscussion.parClaude`) et retiré de
  l'apprentissage local (`sansReponsesDeClaude`).
- `developer/renfort/renfort.ts`, ajout seul : une demande peut porter des images ; l'appel compté accepte un
  plafond de sortie et le coût des images. Sans image, le corps envoyé est celui d'avant (testé).

### Coût attendu

Estimation, pas une mesure : une photo de 1 600 px coûte environ 1 centime avec Sonnet 5.5 (prix relevés le
27 novembre 2026). Le plafond de 2 € couvre donc de l'ordre de 150 à 200 photos par mois.

### Essais

- `packages/core/src/yeux/renfortYeux.test.ts` : 13 essais (règles, empêchements, appel compté, corps envoyé,
  réglages, apprentissage).
- `apps/desktop/src/main/yeux/claudeYeux.test.ts` : 10 essais dans le vrai regard, avec un faux Ollama, un faux
  Claude et le vrai registre sur le disque.
- **Aucun appel payant n'a eu lieu.** Pas essayé avec le vrai Claude, ni dans la fenêtre, ni sur le téléphone.

### Ce qui reste

- L'utilisateur doit entrer sa clé Anthropic et cocher la case.
- Rejouer l'examen avec le vrai Claude pour mesurer le gain (le banc ne sait pas encore le faire).
- Une réponse fausse dite avec assurance par le modèle local, sur une question qui n'est pas de sécurité, ne
  part pas chez Claude : aucune règle ne peut la repérer.
