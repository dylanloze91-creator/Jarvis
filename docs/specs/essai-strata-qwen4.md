# Mission : Qwen 4 plus rapide avec la version 3,25 bits (essai à part)

Écrite par Claude (le chat) le 27 décembre 2026, sur la demande de l'utilisateur. Pour un agent Claude Code
sur le PC Windows. **Un essai et des mesures seulement : Jarvis ne change pas.**

## La question

Aujourd'hui la tête est `qwen4:35b-a3b` dans Ollama (Q4_K_M, 37 Go en tout). Mesuré les 21 et 23 décembre :
23 à 26 jetons/s quand Qwen 4 a la RTX 3080 pour lui, 27 s par réponse entière, 78 s de premier chargement
(`RAPPORT-22-DEC.md` § 6).

Est-ce que la version 3,25 bits, lancée par un moteur qui range mieux le modèle entre la carte et la mémoire
vive, est nettement plus rapide **sans être moins bonne en français et avec les outils de Jarvis** ?

## Ce qu'on sait (lu le 27 décembre, à revérifier sur les pages avant de t'y fier)

- Fichier : `ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF`, version **IQ3_XXS** (3,25 bits, 15,54 Go), Apache 2.0.
  Ses auteurs mesurent 76,08 contre 75,91 pour l'original. Réflexion au maximum, maths, sciences et code :
  **ni le français ni les appels d'outils simples n'ont été mesurés.** C'est ce que cet essai doit combler.
- Il faut aussi la table n-gram : 21,76 Go en Q8_0, 40,96 Go en BF16. Leurs mesures sont en BF16.
- Moteur principal : **Strata** (`Niko1221/Strata`, MIT, Windows, API compatible OpenAI). Sa documentation
  décrit : contexte et experts les plus demandés sur la carte, tous les experts en mémoire vive, table n-gram
  lue sur le SSD.
- Une carte de moins de 8 Go à côté d'une plus grosse n'est pas prise en charge par Strata : **RTX 3080 seule**.
- llama.cpp sait aussi lire ce fichier (prise en charge de Qwen 4 et option `--ple` nécessaires).

## Règles

- Branche `claude/essai-strata`. Pas de fusion, pas de publication. Aucun fichier de `apps/` ni de `packages/`
  modifié. Aucun réglage de Jarvis, aucune variable du serveur Ollama changés, aucun modèle d'Ollama supprimé.
- Tout ce qui est téléchargé va dans `C:\dev\essai-strata` (hors dépôt), sur un SSD. Aucun modèle dans Git.
- Strata est un programme d'un tiers, jeune : lis `docs/INSTALL.md`, `docs/MULTI_GPU.md` et `docs/SAFETY.md`
  (données envoyées ou non). Prends une version numérotée depuis les « releases » officielles, note son numéro
  et son SHA-256. **Pas de script téléchargé et exécuté d'un coup** (`irm … | iex`), pas de droits
  administrateur, pas d'exception à l'antivirus. S'il en demande, arrête-toi et dis-le.
- Serveurs d'essai en `127.0.0.1` seulement, sur des ports libres (pas 11434 à 11436, ni 7860, ni 53124 à 53131).
- Le dépôt est public : ni phrase de l'utilisateur, ni lieu, ni chemin personnel, ni nom de machine dans ce qui
  est commité. Demandes inventées et outils simulés seulement.
- Carte graphique : réserve-la dans `AGENTS-COORDINATION.md` avant, libère-la après. Si un autre agent s'en
  sert, attends. N'arrête que les programmes que tu as lancés.

## Étape 1 — avant de télécharger

Relève : version de Windows et du pilote NVIDIA, mémoire vive libre, type de disque et place libre, version
d'Ollama. Il faut 40 à 60 Go pour les modèles, et garder 50 Go libres après. Si ça ne passe pas, arrête-toi et
donne le chiffre. Sinon écris le total à télécharger, puis continue sans attendre.

## Étape 2 — trois essais, dans cet ordre

| | Moteur | Fichier | Sert à savoir |
|---|---|---|---|
| A | Ollama | `qwen4:35b-a3b` actuel | le point de départ, remesuré le même jour |
| B | Strata | IQ3_XXS 3,25 bits | la proposition |
| C | llama.cpp | **le même** IQ3_XXS | si le gain vient du fichier ou de Strata |

Conditions égales : 3080 seule, même contexte (8 192, 32 768, puis 51 200), réflexion coupée, même température et même
plafond de jetons, un seul modèle chargé, ordre des demandes identique. Même table n-gram pour B et C. Pour A,
un second serveur Ollama lancé par toi avec ses propres variables (comme `ollamaSplit.ts`) laisse celui de
l'utilisateur intact. Note chaque écart que tu ne peux pas supprimer.

Si Strata refuse ce fichier, essaie la version la plus proche qu'il propose et **dis-le en tête du rapport**. Si
C demande plus d'une heure de mise au point, saute-le et dis-le.

## Étape 3 — les mesures (3 passages)

1. **Vitesse** : chargement à froid (après un redémarrage du moteur ; précise si Windows avait encore le fichier
   en mémoire), temps avant le premier mot, jetons/s, réponse entière, lecture d'un long texte (environ 6 000
   jetons). Avec et sans l'accélération MTP si elle existe.
   **Objectif de l'utilisateur : 50 000 jetons de contexte.** Pour chaque taille : ça démarre ou non, mémoire de la
   carte, vitesse, et temps avant le premier mot avec un contexte rempli aux trois quarts (premier message, puis
   message suivant). Cache trois informations inventées au début, au milieu et à la fin : le modèle les retrouve-t-il ?
2. **Place** : mémoire de la carte, mémoire vive prise et restante, lectures du disque pendant une réponse. Le PC
   reste-t-il utilisable ? Le cerveau de tous les jours tient-il en même temps sur la 2060 ?
3. **Qualité** : `demandes-lourdes.json` (6) et `demandes.json` (56) de `tests/banc-cerveau`, outils simulés,
   Qwen 4 partout. Compte : bon outil, arguments valides, réussite, français correct, boucles d'outils sans fin
   (défaut déjà connu de Qwen 4), réponses cassées. Ajoute les demandes de `tests/banc-outils-3d` si FreeCAD est là.
4. **Solidité** : 30 demandes à la suite, une annulation au milieu, une demande après 15 minutes de repos.

**Les outils sont déjà écrits** dans `tests/essai-strata/`, essayés sans vrai modèle (`npx vitest run --root
tests/essai-strata`, après la construction du cœur). Corrige-les si le vrai moteur se comporte autrement, et dis-le.

- `adaptateur.mjs` : traduit Ollama ↔ API OpenAI. `--moteur http://127.0.0.1:<port> --modele <nom> --port 11500`, puis
  `--ollama http://127.0.0.1:11500` au banc. `GET /compteurs` dit si le moteur réfléchit alors que c'est coupé.
- `contexte.mjs` : 8 192, 32 768 et 51 200 jetons, trois codes cachés, message suivant. `--serveur … --modele … --etiquette A`.
- `verdict.mjs` : applique les seuils de l'étape 4. Une mesure absente ne vaut jamais « bon ».

Vérifie d'abord l'adaptateur avec A (Ollama a aussi une API OpenAI, sur le même port) : il doit retrouver les scores du banc normal,
sinon c'est l'adaptateur que tu mesures.

Prépare aussi `C:\dev\essai-strata\a-l-aveugle.md`, **hors dépôt** : 6 demandes lourdes, les réponses mélangées
sous « 1 », « 2 », « 3 », la clé dans un autre fichier. L'utilisateur dira laquelle il préfère.

## Étape 4 — le verdict, avec des seuils fixés d'avance

**« On le branche »** seulement si B remplit tout :

- réponse entière au moins **2 fois plus rapide** que A (médiane) ;
- pas plus de **2 demandes réussies de moins** que A sur les 62, et pas plus de réponses cassées ;
- chargement à froid pas plus long que A ;
- aucun plantage, au moins 8 Go de mémoire vive libres, rien d'envoyé hors du PC.

Si C fait aussi bien que B à 15 % près, conseille **C** : un moteur plus établi, plus simple à garder.
Sinon : « on ne le branche pas », avec la raison. Ne change pas les seuils après avoir vu les chiffres.

## À rendre

- `rapports/<date>-essai-strata.md`, en français simple : le verdict en une phrase, un tableau A / B / C, ce qui a
  raté, ce qui n'a pas été vérifié. Chiffres bruts en `.json` à côté.
- Si le verdict est bon : une demi-page sur ce qu'il faudrait changer dans Jarvis (tête seulement, repli sur
  Ollama si le moteur ne répond pas, libération de la carte avant Imager). **Ne le code pas.**
- La commande pour tout effacer (moteur et modèles d'essai). Ne supprime rien toi-même.
- Commit, push de la branche, registre à jour, carte libérée.
