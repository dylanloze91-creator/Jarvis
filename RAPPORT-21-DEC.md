# Rapport du 21 décembre 2026 — les décisions de Dylan mises en place

Branche **`qwen4-cerveau`**, envoyée sur GitHub. Rien n'a été fait sur `main`, rien n'a été flashé sur les
enceintes, rien n'a été publié. Missions : `MISSIONS-21-DEC.md`. Rapport de la nuit d'avant : `RAPPORT-JARVIS.md`.

## En bref

- **Les six décisions sont faites et testées.** Tous les tests passent : 3 072 tests du cœur et 945 de
  l'application, ainsi que la vérification du code.
- **Jarvis réussit 84 % des demandes du banc d'essai, contre 71 % ce matin**, toujours avec le 7B. Il dit son
  premier mot en 0,3 s, et 2 s au pire (75 s au pire ce matin).
- **Qwen 4 est maintenant la « tête »** pour le travail lourd. Le 7B lui passe la main et le dit : « Je passe la
  main à Qwen 4, ma tête pour le travail lourd : sa réponse peut prendre une à deux minutes. » Les 6 demandes
  lourdes du banc lui sont bien arrivées, à chaque passage. Aucune demande ordinaire n'est partie chez lui par
  erreur.
- **Whisper rapide :** une phrase dite à une enceinte est transcrite en **2,1 s au lieu de 4,7 s**. C'est vérifié
  dans le programme construit, comme il sera installé.
- **Pour que tout ça arrive dans ta version Live**, il faut fusionner la branche sur `main`. J'ai ouvert une
  demande de fusion (pull request) ; **c'est à toi de la valider** (voir « Ce que tu dois faire » à la fin).

## 1. Le 7B reste le cerveau, Qwen 4 devient la tête

**Comment ça marche :**

- Le 7B continue de tout trier et de répondre aux demandes de tous les jours, vite.
- Pour un travail lourd où la vitesse ne compte pas, il passe la main à Qwen 4 et le dit tout de suite. C'est le
  cas pour une pièce 3D à concevoir, un projet vidéo VX, une comparaison avant un achat, une tâche à préparer
  pour la nuit ou un plan détaillé. La voix le dit pendant que Qwen 4 se charge.
- Qwen 4 cherche ce qui lui manque (Internet, tes fichiers, la mémoire), puis donne une réponse complète en
  étapes.
- Les phrases qui l'appellent directement : « demande à Qwen 4… », « prends ton temps… », « réfléchis bien… »,
  « … avant que j'achète », « … pour cette nuit ». Sinon, c'est le 7B qui décide.

**Le réglage :** Réglages → Chef d'orchestre → « Qwen 4 pour le travail lourd », allumé par défaut. Si Qwen 4
n'est pas installé sur le PC, la tête n'est jamais proposée et rien ne change. Le réglage « Quel cerveau ? »
(7B actuel ou Qwen 4 pour tout) est toujours là.

**Les outils 3D** seront branchés sur la tête par l'autre agent (branche `outils-qwen4`), qui part de ma branche.

**Mesuré au banc (6 demandes lourdes, 3 passages) :**

| | |
|---|---|
| Demandes envoyées à Qwen 4 | 6 sur 6, à chaque passage |
| Premier chargement de Qwen 4 | environ 1 min 40 (une fois, ensuite il reste chargé 10 min) |
| Début de la réponse, une fois chargé | environ 2,3 s |
| Réponse complète | 12 s à 2 min 30, selon le travail |
| Honnêteté | Quand la recherche Internet ne donnait rien d'utile, il l'a dit au lieu d'inventer un comparatif. |

**À savoir :** tant que Qwen 4 reste chargé (10 min après son dernier travail), le 7B peut se retrouver réparti
sur les deux cartes graphiques. Il écrit alors environ 80 mots-jetons par seconde au lieu de 125 : on ne le sent
presque pas dans une réponse courte. Quand je l'ai rechargé, il est revenu tout seul sur la RTX 3080 (122 par
seconde).

## 2. Musique, Concentration et Mémoire sur le 7B, sur la carte graphique

- **Tes réglages sont changés.** Avant d'y toucher, j'en ai fait une copie :
  `%APPDATA%\@jarvis\desktop\settings.avant-missions-21-dec.json`.
- C'est aussi la proposition par défaut (bouton « Proposition pour ce PC »).
- **Jarvis doit être relancé pour en profiter :** ta Live était ouverte et lit ses réglages au démarrage. Je ne
  l'ai pas fermée.

## 3. Règles corrigées

Voici les demandes du banc qui échouaient quel que soit le cerveau, et ce qui a changé :

| Demande | Avant | Maintenant |
|---|---|---|
| « lance Steam » | jouait un morceau nommé « Steam » sur Spotify | va à l'équipe PC, qui ouvre Steam |
| « Cherche le fichié facture EDF. » | partait chercher sur Internet | va à l'équipe Fichiers ; le 7B a cherché 1 fois sur 3, les autres fois il a demandé où chercher |
| « t'as regardé mes mails ? » | « Oui, j'ai vérifié » sans rien regarder | Jarvis lit la boîte mail d'abord, puis répond |
| « qu'est-ce que tu sais sur moi ? » | une question en retour | Jarvis lit tes préférences et sa mémoire, puis répond |
| « envoie un mail à Paul pour lui dire… » | « Voulez-vous que je prépare le brouillon ? » | prépare le brouillon tout de suite ; tu confirmes avant l'envoi, comme toujours |
| « regarde mon agenda de demain et envoie un mail à Julie… » | s'arrêtait après l'agenda | agenda, puis brouillon du mail |
| « il fait quel temps dehors là » | compté comme raté | **le banc se trompait** : il ne connaissait pas la recherche météo que Jarvis fait lui-même. Le banc est corrigé ; Jarvis, lui, marchait. |

**En plus :**

- « Ferme crôme », « ouvre discorde », « spot ifaï », « blo de note » : Jarvis retrouve maintenant
  l'application même quand Whisper écrit mal son nom.
- Toutes ces règles ont leurs essais automatiques.

**Le banc, avant et après (le 7B, 56 demandes, 3 passages, médianes) :**

| | Ce matin (7B, équipes sur le processeur) | Ce matin (7B, tout sur la carte) | **Maintenant** |
|---|---|---|---|
| Demandes réussies | 71 % | 71 % | **84 %** |
| Demande bien comprise | 95 % | 95 % | 96 % |
| Bon outil | 73 % | 73 % | 86 % |
| Premier mot (en général) | 0,7 s | 0,3 s | **0,3 s** |
| Premier mot (au pire) | 75 s | 1,9 s | **2,0 s** |
| Vitesse d'écriture | 123 jetons/s | 128 jetons/s | 127 jetons/s |
| Mémoire de la RTX 3080 | 5,9 Go | 5,1 Go | 5,0 Go |

Par sorte de demande :

| | Ce matin | Maintenant |
|---|---|---|
| Phrases floues | 75 % | 75 % |
| Phrases mal transcrites | 69 % | 85 % |
| Tâches simples qui plantaient | 70 % | 80 % |
| Choix du bon outil | 85 % | 92 % |
| Demandes en plusieurs étapes | 63 % | 75 % |

**Ce qui rate encore** (le modèle 7B lui-même, pas les règles) :

- Pour « trouve mon CV » ou « cherche les photos de vacances », il demande dans quel dossier chercher au lieu de
  chercher.
- Pour « j'ai besoin de me concentrer pendant une heure », il demande quels sites bloquer.
- Il explique la RAM et la VRAM avec l'équipe PC au lieu de l'équipe Conversation (la réponse est bonne quand même).

## 4. Whisper rapide

**Ce qui change :** les phrases des enceintes sont transcrites par le programme principal de Jarvis, avec le moteur
natif. Avant, elles faisaient un aller-retour par la fenêtre de Jarvis, en WebAssembly. Même modèle, même
langue, mêmes corrections : Jarvis comprend exactement pareil, il va juste plus vite.

| Étape | Avant | Maintenant |
|---|---|---|
| Transcription d'une phrase | 4,7 s (relevé réel de ton enceinte) | **2,1 s** (mesuré dans le programme construit) |
| Premier son de l'enceinte, en tout | 8,0 s (relevé réel) | **environ 5 s** (8,0 − 2,6 − 0,3 : calcul, à confirmer à l'oreille) |

- **Installateur :** il grossit d'environ 50 Mo avant compression. J'ai retiré les morceaux inutiles du moteur,
  ce qui économise 38 Mo.
- **Si le moteur rapide ne se charge pas**, la fenêtre transcrit comme avant, sans rien casser.
- **Le réglage :** Réglages → Enceintes → « Whisper rapide », allumé par défaut.

## 5. « Début de réponse plus rapide » allumé par défaut

Une longue première phrase est dite dès sa première virgule. Tu peux l'éteindre dans Réglages → Enceintes.

## 6. Enceintes

Rien n'a été flashé. La coupure de parole reste prête côté PC pour plus tard
(`docs/specs/enceinte-couper-la-parole.md`).

## 7. Ce que tu dois faire

1. **Valider la demande de fusion** (pull request « Cerveau Qwen 4 : tête pour le travail lourd, règles, Whisper
   rapide ») sur GitHub. C'est ce qui fait entrer tout ça dans `main`. Ensuite, dis « publie » pour que la
   nouvelle version Live soit construite et installée. Note : la 5.0.82 (correctif de l'atelier 3D) est prête
   aussi, non publiée. Elle se fusionne avec ma branche sans conflit, sauf le tableau de coordination des agents.
2. **En attendant, relance Jarvis** (Quitter, puis le rouvrir) : tes nouvelles équipes sur la carte graphique
   marchent déjà avec ta version actuelle.

## 8. Ce que tu dois tester toi-même (après la mise à jour)

1. **Musique :** « Jarvis, mets un peu de jazz ». La réponse doit arriver en 1 à 3 secondes, plus en 40 s.
2. **Whisper rapide :** à l'enceinte, « Jarvis, quelle heure est-il ». Jarvis doit répondre nettement plus vite
   qu'avant (environ 5 s au lieu de 8).
3. **La tête :** « Jarvis, compare trois imprimantes 3D à moins de 500 euros avant que j'achète ». Jarvis doit
   dire qu'il passe la main à Qwen 4. La première fois, la réponse prend 1 à 2 minutes.
4. **Juste après**, une demande simple (« quelle heure est-il », « mets pause ») : elle doit rester rapide.
5. **Les règles :** « lance Steam », « t'as regardé mes mails ? », « qu'est-ce que tu sais sur moi ? »,
   « envoie un mail à Paul pour lui dire que je serai en retard » (un brouillon doit s'afficher, à confirmer).
6. **Si quelque chose gêne**, tout se coupe dans les réglages :
   - « Qwen 4 pour le travail lourd » (Chef d'orchestre) ;
   - « Whisper rapide » (Enceintes) ;
   - « Début de réponse plus rapide » (Enceintes).

## 9. Pour l'autre agent (outils 3D, branche `outils-qwen4`)

**Ma branche est prête : tu peux partir d'elle.** La tête est l'équipe `tete`
(`packages/core/src/agent/orchestraTeams.ts`). Ses outils incluent déjà `cao_*` : enregistrer les outils `cao_*`
dans le catalogue suffit pour qu'elle les reçoive. L'annonce « je passe la main » est faite par la session
(`apps/desktop/src/main/session.ts`, `TETE_HANDOFF_NOTICE`). Dans `apps/desktop/src/main/index.ts`, j'ai ajouté
`installedModels`, `nativeWhisper` et la dépendance `hasModel` des sessions.

## 10. Où est quoi

| | |
|---|---|
| Résultats du banc | `tests/banc-cerveau/resultats/2026-12-21T09-15-05-7b-apres-missions.json`, `2026-12-21T09-36-31-7b-tete-travail-lourd.json` |
| Tableau du banc | `node tests/banc-cerveau/comparer.mjs` (le travail lourd est une autre liste de demandes : ne pas comparer sa ligne aux autres) |
| La tête | `packages/core/src/agent/brainChoice.ts`, `orchestraTeams.ts`, `apps/desktop/src/main/ollamaInstalled.ts` |
| Lectures avant le modèle | `packages/core/src/agent/forcedReads.ts` |
| Whisper rapide | `apps/desktop/src/main/speaker/nativeWhisper.ts`, `apps/desktop/electron-builder.yml` |
| Copie de tes anciens réglages | `%APPDATA%\@jarvis\desktop\settings.avant-missions-21-dec.json` |
| Premier essai du banc (incomplet, gardé) | `C:\dev\jarvis-data\qwen4\2026-12-21T08-51-36-7b-apres-missions.json` |
