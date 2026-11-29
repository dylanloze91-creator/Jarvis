# 29 novembre 2026 : corrections faites dans le nuage (PC éteint)

Agent Corrections, § 0 bis point 1 de la feuille de route. Le PC était éteint : pas d'Ollama, pas de carte graphique, pas de Windows. **Rien n'a été essayé sur le matériel, rien n'est fusionné dans `main`, rien n'est publié.** La branche `claude/assistant-qui-sait` n'a pas été touchée.

## 1. Fusions dans `claude/dev` (Jarvis Test)

| Branche | Ce qui est entré | Conflits |
| --- | --- | --- |
| `claude/developpeur-facile-etape3` | 4 commits : plan coché, « où en est mon appli ? », « mes applis », Claude en renfort | `CLAUDE.md` et `AGENTS-COORDINATION.md` seulement : deux sections ajoutées en même temps, gardées toutes les deux |
| `claude/atelier-restes` | 5 commits : cotes par défaut « à vérifier », mesures de l'utilisateur avant Internet, banc de la recherche des cotes en vrai | mêmes deux fichiers, même solution |
| `claude/yeux-etape-1` | les 10 commits de travail qui manquaient (le reste y était déjà) : veille permanente des impressions, vidéo dans la fenêtre et sur l'iPhone, câblage de l'enceinte comparé à `config.h`, image trop sombre, rapports | aucun |

Aucun choix difficile : rien n'a été perdu. Dans le fichier de coordination, deux anciennes lignes « en cours » en double (déjà marquées « terminé » plus haut) ont été retirées.

## 2. Contrôles de `claude/dev`

- `npm install` : il a fallu sauter le téléchargement facultatif d'onnxruntime pour CUDA (réseau du nuage) et installer Electron à part. Sans effet sur le code.
- Types : OK. Style : OK.
- Essais : cœur **3 452 réussis**, 2 ignorés ; bureau **1 133 réussis**, 8 ignorés (les « preuves en vrai » de Jarvis Développeur, qui demandent Ollama et Windows, et deux essais propres à Windows). Aucun échec. Les essais .NET n'ont pas échoué (ignorés sans le SDK).

## 3. Corrections faites (avec essais)

### a. Jarvis vers Claude (fournisseur Anthropic du chat)

Fichier `packages/core/src/providers/anthropic.ts`, essais `anthropic.test.ts` (9, avec un faux `fetch`, aucun vrai appel).

Vérifié dans la documentation d'Anthropic (référence de l'API à jour au 3 novembre 2026, et table de prix relevée le 27 novembre dans `renfort.ts`) :

- **Modèles** : la liste vient maintenant de la table du renfort (Haiku 5.5, Sonnet 5.5, Opus 5.5). Défaut : **Sonnet 5.5** (avant : Sonnet 4.5).
- **`temperature` n'est plus envoyée** : les modèles de 2026 la refusent (erreur 400), comme `top_p`, `top_k` et `thinking`. C'était la panne.
- La réflexion est toujours active sur ces modèles et compte dans le nombre de jetons : un tour qui en demandait 4 ou 12 (tri, « est-ce à moi qu'on parle ? ») aurait été coupé avant le premier mot. Plancher à 1 024 jetons, et effort « bas » pour ces petites demandes.
- **Pendant un échange d'outils**, Claude exige de retrouver ses blocs de réflexion tels quels : Jarvis les garde en mémoire (jamais sur le disque) et les renvoie.
- Une conversation ne finit plus par un message de Jarvis (refusé aussi en 400).
- Un refus de Claude (filtres de sécurité) est dit en français, sans lancer d'outil.

`chat-unchanged.test.ts` et `ollama-unchanged.test.ts` sont verts sans régénération.

### b. La veille des impressions ne coupe plus le Codeur

Fichier `apps/desktop/src/main/gpuReservation.ts`, essais `gpuReservation.test.ts` (7).

La veille savait déjà attendre : avant chaque photo, elle lit la table partagée `C:\dev\jarvis-data\coordination\gpu.json`. Jarvis ne s'y inscrivait pas. Maintenant, **tant qu'une mission calcule** (Développeur ou Développeur facile), Jarvis tient cette table, la renouvelle toutes les 2 minutes et la rend à la fin. La veille prend sa photo et attend pour l'analyser. Un essai charge le vrai programme de la veille et vérifie qu'il refuse de prendre la carte.

Ce qui ne change pas : une mission qui attend tes réponses ne garde pas la carte (ça peut durer des heures) ; Jarvis ne retire jamais la réservation vivante d'un autre et ne décharge rien ; sans dossier `jarvis-data`, rien n'est écrit. Windows seulement.

## 4. Live 5.0.82 (`claude/live-5082`)

Types OK, style OK ; essais cœur **3 061 réussis**, bureau **936 réussis**, aucun échec. Rien de changé sur cette branche.

Restent à faire sur le PC :

1. fabriquer l'installateur (`bash release.sh` seulement quand tu diras « publie » ; sinon `npm run package:win` pour l'essayer sans le publier) ;
2. essayer en vrai : modèles libérés après dix minutes sans usage (la carte graphique doit redescendre) ; les phrases de l'atelier corrigées le 27 novembre (« je souhaiterais que tu me fasses un… », « Raspberry Pie V », « où est le fichier ») ;
3. décider s'il faut mettre dans la Live les deux corrections du jour (voir § 5).

## 5. Décisions pour toi

1. **Mettre ces deux corrections dans la Live 5.0.82 ?** Elles ne sont que dans Jarvis Test. La correction Claude dépend de la table du renfort, qui n'existe pas dans la Live : il faudrait l'y recopier. La réservation de la carte servirait aussi aux missions de Jarvis Développeur dans la Live. Mon avis : oui pour les deux, après un essai dans Test.
2. **Modèle par défaut quand tu choisis Claude dans les réglages** : j'ai gardé le niveau Sonnet (Sonnet 5.5, 2 $ / 10 $ par million de jetons). Opus 5.5 est plus fort et deux fois plus cher. Ton choix dans les réglages reste prioritaire.
3. **Deux Jarvis ouverts (Live et Test)** : celui qui est au repos peut encore décharger le 7B de l'autre (point 8 du rapport du 27 novembre). La même table `gpu.json` pourrait le régler. Pas fait aujourd'hui.

## 6. Au rallumage du PC, dans l'ordre

1. **Avant tout `git fetch`, regarde le travail non poussé des copies** :
   - `C:\dev\Jarvis-nuit` ;
   - `C:\dev\Jarvis\.claude\worktrees\atelier` et `C:\dev\Jarvis\.claude\worktrees\yeux` (et toute autre copie sous `.claude\worktrees`).
   Dans chacune : `git status` et `git log --oneline @{u}..` (commits non poussés). S'il y a quelque chose, le pousser sur sa branche avant de continuer.
2. Puis dans chaque copie : `git fetch`. Le dossier principal `C:\dev\Jarvis` doit reprendre `claude/dev` (`git pull` sur `claude/dev`, sans `--force` ni `reset --hard`).
3. Vérifier que la ligne « Ressource GPU / Ollama » de `AGENTS-COORDINATION.md` est « libre » et qu'aucun `gpu.json` périmé ne traîne.
4. Jarvis Test : `npm install`, `npm run build`, puis l'installateur de Jarvis Test (comme le 27 novembre, version `5.1.0-test.6` ou suivante).
5. Essais dans Jarvis Test :
   - une mission de Développeur facile **pendant une impression** : le journal de la veille doit dire « carte graphique prise par Jarvis (mission…) : l'analyse attend », et la mission doit aller au bout sans « modèle encore chargé » ;
   - Claude dans le chat (seulement si tu as une clé et que tu le veux : appels payants) : une question simple, puis une demande qui utilise un outil (« quelle heure est-il ? ») ;
   - les restes de l'atelier et la vidéo des yeux, selon leurs rapports (`rapports/2026-11-27-atelier-restes.md`, `rapports/2026-11-27-yeux-vers-la-live.md`).
6. Live 5.0.82 : installateur et essais du § 4 ; publication seulement sur « publie ».

---

RAPPORT DE VÉRIFICATION

Lancement (`npm run build`) : build du cœur OK ; build complet du bureau non lancé (fait par `typecheck` pour les types ; l'empaquetage demande Windows)
Types (`npm run typecheck`) : OK sur `claude/dev` et sur `claude/live-5082`
Style (`npm run lint`) : OK sur les deux branches
Tests (`npm test`) : `claude/dev` cœur 3 452 réussis / 2 ignorés, bureau 1 133 réussis / 8 ignorés ; `claude/live-5082` cœur 3 061 / 2 ignorés, bureau 936 / 8 ignorés ; aucun échec
Secrets : OK (aucune clé ; les essais utilisent une fausse clé et un faux `fetch`)
Relecture : faite (fusions, fournisseur Anthropic, réservation de la carte)
Fichiers modifiés : `packages/core/src/providers/anthropic.ts` (+ essais), `apps/desktop/src/main/gpuReservation.ts` (nouveau, + essais), `apps/desktop/src/main/index.ts`, `chatMission/hub.ts`, `developer/controller.ts`, `CLAUDE.md`, `AGENTS-COORDINATION.md`, ce rapport
À corriger : rien de connu ; § 5 à décider
Testé en vrai (à la voix, sur le PC) : PAS FAIT (PC éteint)
