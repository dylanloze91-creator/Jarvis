---
statut: validee
pour: senior
depend-de: 02
---

# 03 — Donner une mission à Qwen sans fenêtre

Le testeur doit pouvoir lancer une vraie mission de Jarvis Développeur depuis une commande. La boucle existe (`main/developer/`, voir `controllerHarness.testkit.ts` et ses essais) : n'en écris pas une seconde.

- Entrée : le projet, la demande, le modèle (`qwen4` d'abord), le dossier où garder les traces.
- Pas de personne devant l'écran : seules les actions dans la copie isolée sont acceptées d'office ; tout ce qui demande plus est refusé et noté.
- Un essai raté peut continuer avec la sortie des tests, plus une **clé du formateur** facultative (un texte court ; un bloc de code y est refusé).
- Les traces suivent `ROLE-TESTEUR.md` (« L'apprenti », points 5 et 6), hors du dépôt.
- Durée maximale par mission.

**Réussi si** : avec un faux modèle, une mission réussie, une ratée puis corrigée et une abandonnée laissent des traces complètes. Le testeur fait ensuite l'essai avec le vrai Qwen 4.

## Ce que j'ai compris

Le testeur donne une demande à Qwen depuis une commande, sans personne devant l'écran, et retrouve ensuite tout ce qui s'est passé. Rien de dangereux ne doit être accepté tout seul, et une réussite ne doit jamais être annoncée à tort. C'est réussi quand une mission réussie, une ratée puis corrigée et une abandonnée laissent chacune des traces complètes.

## Comment l'essayer

Branche `claude/equipe-03-poste-apprenti` (elle contient la 02). Réserver la carte graphique d'abord : la mission décharge les autres modèles du serveur Ollama habituel, comme le fait déjà Jarvis Développeur.

1. `node apps/desktop/scripts/apprenti.mjs --projet <dépôt git> --modele <nom Ollama de Qwen 4> "la demande"`. Attendu : une ligne par étape, puis le verdict et le dossier de la mission.
2. Verdict « à vérifier » : lancer les tests cachés du testeur, puis `--suite <mission>`. Raté : `--suite <mission> --tests sortie.txt`, et si besoin `--cle "où regarder ?"` (une clé avec du code est refusée).
3. `--etat <mission>` montre où on en est ; `--abandon <mission> --raison "…"` arrête et garde tout.

Code de sortie : 0 réussie, 1 pas réussie ou à vérifier, 2 la mission n'a pas pu se faire (Ollama éteint, par exemple : rien n'est compté contre l'apprenti). Durée : 45 min au plus par essai, `--duree` pour changer. Traces : `C:\dev\jarvis-data\apprenti`, un dossier par mission et un par essai (demande, réponses du modèle, cartes refusées, changements, tests, rapport).

**Essayé, toujours avec un faux modèle** : une réussie, une ratée puis corrigée, une abandonnée, la vraie commande, et une mission entière sur un vrai clone de Jarvis (2 min 20, copie isolée effacée après). Types et style à 0 ; cœur 6 292 verts ; bureau 1 817 verts, plus un fichier qui ne se chargeait pas (fins de ligne Windows), corrigé et rejoué vert avec les essais d'à côté (62 sur 62).

**Pas essayé** : le vrai Qwen 4. C'est l'essai du testeur.

**Limites** : les fichiers du cœur, les suppressions et le code sensible sont refusés d'office, donc une mission qui en a besoin échoue. Une clé qui donne la solution avec des mots, sans code, n'est pas repérée. Si des tests ont été modifiés par l'apprenti, c'est signalé et le verdict reste « à vérifier ».

## Journal

- 28/12, senior. Commencée. Branche `claude/equipe-03-poste-apprenti`, qui part de la 02.
- 28/12, senior. Relue deux fois. Fermés : code sensible exécuté sans carte, bogue non réparé compté réussi, tests modifiés passés sous silence, panne comptée comme un échec, durée qui ne coupait pas toujours, copie isolée qui restait sur le disque sous Windows.
- 28/12, 3 h 15 (testeur) : **validée**, avec un défaut à corriger dans la 03a. Vraie mission avec Qwen 4 sur un clone de Jarvis, deux essais (24 et 31 min).
  - Traces complètes, projet d'origine intact, copie isolée effacée après chaque essai.
  - Il a refusé de dire « réussi » : l'apprenti avait changé un essai existant pour qu'il passe. Mes tests cachés ont confirmé (5 sur 7).
  - Le deuxième essai a bien reçu la sortie des tests seule. Pas essayé en vrai : une clé, un abandon, une durée dépassée (vus dans les essais automatiques seulement).
  - Après la fusion : types et style 0 ; cœur 6 292 verts ; bureau 1 817 verts, 3 ratés par délai (`task/sandbox.test.ts`, `phone/pensebete.test.ts`) pendant que le banc tournait à côté ; ces deux fichiers rejoués seuls passent 3 fois sur 3.
- 28/12, 5 h (testeur) : **ma validation avait un trou.** Avec `--modele qwen4-code:latest`, Qwen 4 a raisonné et relu, mais le plan et tout le code ont été écrits par `qwen3.6:35b-a3b-coding`. Le poste reste fusionné ; le défaut est dans la carte 03b.
