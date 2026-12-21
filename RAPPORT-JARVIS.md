# Rapport de la nuit — cerveau Qwen 4, délais des enceintes, couper la parole

Nuit du 20 au 21 décembre 2026. Branche **`qwen4-cerveau`**, envoyée sur GitHub. Rien n'a été fait sur `main`.
Rien n'a été flashé sur les enceintes.

## En bref

- **Qwen 4 est installé et marche avec Jarvis.** Un nouveau réglage permet de choisir entre le cerveau
  actuel (le 7B) et Qwen 4. Si on ne touche à rien, Jarvis fonctionne exactement comme avant.
- **Mon avis : on ne bascule pas sur Qwen 4 pour l'instant.** Il comprend un peu mieux, mais il met
  3 à 5 fois plus de temps avant de dire son premier mot (3 s au lieu de 0,7 s, et environ 10 s sur
  l'enceinte au lieu de 4 s). Pour un assistant à la voix, c'est trop lent.
- **Le vrai gain rapide est ailleurs :** aujourd'hui, les équipes Musique, Concentration et Mémoire
  tournent sur le processeur avec de petits modèles. Elles mettent 5 à 75 secondes à répondre (« mets un
  peu de jazz » : 42 à 67 s sur l'enceinte). Passées sur la carte graphique avec le 7B, la qualité ne
  bouge pas et la pire attente tombe de **75 s à 2 s** (mesuré cette nuit, 3 passages).
- **Couper la parole à Jarvis :** tout est prêt côté PC et testé en simulation (le son s'arrête
  3 millièmes de seconde après l'ordre). Il reste à modifier les enceintes : tout est écrit, rien n'est flashé.
- **Le cerveau actuel était cassé en arrivant :** le fichier du modèle `qwen2.5:7b` manquait sur le
  disque (aussi `qwen2.5-coder:14b` et `qwen3.8`). Je l'ai retéléchargé. Si Jarvis répondait mal ou pas du
  tout ces derniers jours, c'était probablement ça.

## 1. Qwen 4 installé

| | |
|---|---|
| Modèle | Qwen 4 35B-A3B, version `qwen4:35b-a3b` d'Ollama (compression Q4_K_M) |
| Taille | 37 Go en tout. Ollama ne propose que cette compression pour Qwen 4. |
| Moteur | Ollama 0.40.23 (déjà assez récent : Qwen 4 demande 0.40.21) |
| Où il tourne | 8,5 Go sur la RTX 3080, le reste en mémoire vive (RAM) |
| Premier chargement | 1 min 15 à 1 min 50 (ensuite il reste chargé 30 min) |

La version « ~20 Go » demandée existe chez Unsloth (UD-IQ4_XS, 20,5 Go **plus** une table de 11,5 Go),
mais elle ne se lance qu'avec llama.cpp, pas avec Ollama, que Jarvis utilise. Au total elle ne serait
pas plus légère. Je ne l'ai pas installée.

**Le réglage :** Réglages → Chef d'orchestre → « Quel cerveau ? » : « 7B actuel » ou « Qwen 4 ».
Avec Qwen 4, toutes les équipes passent sur Qwen 4. Revenir au 7B remet vos équipes comme avant.
(Dans le fichier : `orchestra.cerveau: "qwen4"` ; absent = 7B.)

### Les 3 répartitions de Qwen 4 essayées

| Répartition | Résultat |
|---|---|
| Normale (Ollama partage entre les deux cartes et la RAM) | marche, 16 mots/s, 1er mot en 4,3 s |
| Remplir davantage les cartes (marge réduite) | **ne démarre pas** : plus de place sur la carte |
| **RTX 3080 seule** (la 2060 n'est pas utilisée) | **la meilleure** : 23 mots/s, 1er mot en 3,1 s, même qualité |

La 2060 ralentit plus qu'elle n'aide : les échanges entre les deux cartes coûtent plus que la place gagnée.
Pour garder ce réglage, il faut ajouter une variable Windows (voir « À faire par Dylan »).

## 2. Les tests

### Les tests qui existaient

| | Avant mes changements | Après |
|---|---|---|
| Tests du cœur (`packages/core`) | 3 044 réussis | 3 061 réussis (17 nouveaux) |
| Tests de l'application | 926 réussis | 933 réussis (7 nouveaux), plus 1 simulation lancée à la main |
| Vérification du code (typecheck, lint) | OK | OK |

Ces tests n'utilisent pas de vrai modèle : ils donnent le même résultat avec le 7B et avec Qwen 4.
Pendant que les téléchargements tournaient, 3 tests ont échoué parce que le PC était trop chargé (temps
dépassé). Relancés seuls, ils passent.

### Le banc d'essai (nouveau, `tests/banc-cerveau/`)

56 demandes en français, les mêmes pour chaque cerveau, en 5 familles : parler flou (« allume le
salon », « mets un peu de musique »), mots mal transcrits comme Whisper les écrit (« Ouvre spot ifaï »,
« Ferme crôme »), tâches qui plantaient (ouvrir une appli, chercher un fichier, lancer Spotify), choix du
bon outil, demandes en plusieurs étapes. Les outils sont simulés : rien n'a été fait sur le PC.
Chaque réglage a été passé **3 fois**. Les chiffres sont la médiane des 3 passages.

| | 7B actuel | Qwen 4 (normal) | Qwen 4 (3080 seule) | 7B, toutes les équipes sur la carte |
|---|---|---|---|---|
| Demandes réussies | 71 % | 77 % | 75 % | 71 % |
| Demandes comprises | 95 % | 93 % | 95 % | 95 % |
| Bon outil choisi | 73 % | 77 % | 75 % | 73 % |
| Premier mot (médiane) | 0,7 s | 4,3 s | 3,1 s | **0,3 s** |
| Premier mot (pire cas) | 75 s | 11 s | 9,3 s | **1,9 s** |
| Choix de l'équipe | 0,1 s | 1,8 s | 1,3 s | 0,1 s |
| Vitesse d'écriture | 123 mots/s | 16 mots/s | 23 mots/s | 128 mots/s |
| Premier chargement | 5 s | 1 min 50 | 1 min 15 | 14 s |
| Mémoire RTX 3080 | 5,9 Go | 8,4 Go | 8,5 Go | 5,1 Go |
| Mémoire RTX 2060 | 0 | 2,1 Go | 0 | 0 |

(« mots/s » : en fait des morceaux de mots, les « jetons ».)

Par famille de demandes (réussies) :

| | 7B | Qwen 4 (3080 seule) |
|---|---|---|
| Parler flou | 75 % | 58 % |
| Mal transcrit | 69 % | 77 % |
| Tâches qui plantaient | 70 % | 80 % |
| Bon outil | 85 % | 85 % |
| Plusieurs étapes | 63 % | 75 % |

Temps avant le premier mot selon l'équipe (médiane) :

| Équipe | 7B (réglages actuels) | Qwen 4 (3080 seule) |
|---|---|---|
| Conversation, Internet, Google, PC, Fichiers | 0,4 à 0,7 s | 1,8 à 4,6 s |
| Musique (petit modèle sur le processeur) | 4,9 s | 2,7 s |
| Concentration (petit modèle sur le processeur) | 15,9 s | 3,9 s |
| Mémoire (petit modèle sur le processeur) | **75 s** | 2,9 s |

**Ce que ça veut dire :** Qwen 4 comprend mieux les mots mal transcrits et les demandes en plusieurs
étapes. Mais il est lent sur tout ce qui va vite aujourd'hui. Il ne gagne que sur les équipes qui
tournent sur le processeur, et ce problème-là se règle autrement : la dernière colonne, c'est le même 7B
avec Musique, Concentration et Mémoire passées sur la carte graphique. Même qualité, premier mot en
0,3 s, et la pire attente tombe de 75 s à 2 s.

La différence de réussite entre le 7B (71 %) et Qwen 4 (75 à 77 %) représente 2 à 3 demandes sur 56.
C'est réel mais petit : ça ne compense pas 3 secondes d'attente en plus à chaque phrase.

Après la correction « ouvrir une application » (plus bas), les deux demandes concernées réussissent
avec le 7B (vérifié sur un passage : « Ouf le blo de note », « ouvre Discorde » → Bloc-notes et Discord ouverts).

### Deux erreurs trouvées par le banc, corrigées

- « c'est quoi le programme demain » partait chercher sur Internet au lieu de regarder l'agenda Google.
- « Ouf le blo de note » (Ouvre le Bloc-notes mal transcrit) ou « ouvre Discorde » partaient aux
  équipes Mémoire ou Fichiers, qui ne savent pas ouvrir une application. Une nouvelle règle les envoie
  directement à l'équipe PC.

## 3. Délais des enceintes

J'ai ajouté une simulation complète, sans la carte : une fausse enceinte envoie une phrase dite par
Piper (une autre voix que celle de Jarvis) au vrai serveur des enceintes → Whisper → le vrai chef
d'orchestre → Piper → retour du son. Chaque étape est chronométrée. 8 phrases × 3 tours par essai.

Ce que vous vivez aujourd'hui (journal réel de vos enceintes, 50 phrases) : **8 s** avant le premier
son, dont **4,7 s de transcription** par Whisper.

| Étape (médiane) | 7B avant | 7B après | Qwen 4 avant | Qwen 4 après |
|---|---|---|---|---|
| Attente de la fin de phrase (enceinte) | 0,65 s | 0,65 s | 0,65 s | 0,65 s |
| Transcription (Whisper) | 2,1 s | 2,1 s | 2,1 s | 2,1 s |
| Cerveau → premier texte | 0,9 s | 0,8 s | 5,3 s | 4,3 s |
| Voix de la première phrase (Piper) | 0,9 s | 0,9 s | 0,7 s | 1,3 s |
| **Premier son** | **4,2 s** | **3,9 s** | 9,9 s | 8,6 s |
| Pire cas | 67 s (jazz, équipe Musique sur le processeur) | 42 s (idem) | 13,6 s | 10,7 s |

« Après » = le nouveau réglage **« Début de réponse plus rapide »** (Réglages → Enceintes) : une longue
première phrase est dite dès sa première virgule, sans attendre le point. Gain : 0,3 s avec le 7B,
1,3 s avec Qwen 4. Il est éteint par défaut ; je conseille de l'allumer.

Ce qui était déjà en place et que j'ai vérifié : la réponse est dite phrase par phrase dès que la
première est prête, les modèles restent chargés (« Garder Jarvis éveillé », préchauffage au mot
« Jarvis »), Piper reste lancé en permanence, le son part en petits morceaux.

**La plus grosse perte restante, c'est Whisper :** 4,7 s dans l'application contre 2,1 s quand il tourne
directement dans le programme principal (mesuré cette nuit, mêmes fichiers). Je ne l'ai pas branché :
il faudrait ajouter au programme d'installation le moteur `onnxruntime-node` (plusieurs centaines de Mo),
qui en a été retiré exprès. C'est à décider (voir les questions).

Côté enceinte (à flasher plus tard, écrit dans `docs/specs/enceinte-couper-la-parole.md`) :
attendre 500 ms de silence au lieu de 650 ms, envoyer la voix pendant qu'on parle au lieu d'après,
et envoyer la durée de l'écoute au PC pour mesurer le trajet complet.

## 4. Couper la parole à Jarvis

**Côté PC : fait et testé.**
- Quand l'enceinte entend « Jarvis » ou « stop » pendant qu'elle parle, elle prévient le PC. Le son
  s'arrête tout de suite (3 millièmes de seconde en simulation) et la réponse en cours est annulée.
- La nouvelle phrase est écoutée. Le début de l'enregistrement contient souvent la fin de ce que Jarvis
  disait (son écho dans la pièce). Le PC le reconnaît et le retire, même avec les fautes de Whisper.
- « Jarvis, stop » ou « tais-toi » : Jarvis se tait et l'enceinte se rendort.
- 14 tests vérifient tout ça. Une enceinte non modifiée ne change pas de comportement.

**Côté enceinte : à faire, rien n'est flashé.** Aujourd'hui l'enceinte coupe son micro quand elle parle,
donc elle ne peut pas entendre « Jarvis ». Les changements sont décrits précisément dans
`docs/specs/enceinte-couper-la-parole.md`. Les principaux :
1. Annulation d'écho : la carte compare ce qu'elle joue avec ce qu'elle entend, pour ne pas s'entendre
   elle-même.
2. Garder le mot de réveil actif pendant qu'elle parle.
3. Prévenir le PC et enchaîner sur la nouvelle phrase.

**La fenêtre du PC** coupait déjà Jarvis dès qu'on parle pendant sa réponse. Je n'y ai pas touché.

## 5. Ce que Dylan doit tester lui-même

1. **Le 7B remarche** : dire « Jarvis, quelle heure est-il » puis « Jarvis, raconte-moi une blague ».
2. **Choix du cerveau** : Réglages → Chef d'orchestre → « Quel cerveau ? » → « Qwen 4 ». Poser 3 ou 4
   questions et juger si l'attente est supportable. La première réponse prend environ 1 min 30, le
   temps de charger Qwen 4. Revenir sur « 7B actuel » ensuite.
3. **Pour Qwen 4 sur la 3080 seule** (seulement si vous le gardez) : ajouter la variable d'environnement
   Windows `CUDA_VISIBLE_DEVICES=0`, puis quitter et relancer Ollama. Ça s'applique à tous les modèles.
4. **Mon conseil le plus utile** : Chef d'orchestre → passer les équipes Musique, Concentration et Mémoire
   sur « qwen2.5:7b » / « carte graphique ». Puis dire « Jarvis, mets un peu de jazz » : la réponse doit
   arriver en quelques secondes au lieu de 40.
5. Allumer « Début de réponse plus rapide » dans les réglages des enceintes et écouter si la voix
   reste naturelle (elle fait une petite pause à la première virgule).
6. Quand les enceintes seront reflashées : les essais de coupure de parole sont décrits à la fin de
   `docs/specs/enceinte-couper-la-parole.md`.

## 6. Questions pour Dylan (rien de bloquant)

- Whisper plus rapide (−2,5 s par phrase) contre un programme d'installation plus gros : on le fait ?
- Voulez-vous que je passe Musique, Concentration et Mémoire sur le 7B par défaut ? Je ne l'ai pas fait
  dans vos réglages : je n'ai pas touché à vos fichiers.

## 7. Ce qui s'est passé sur le PC cette nuit

- **Steam** mettait à jour des jeux et prenait toute la connexion (téléchargements à 0,1 Mo/s). Je l'ai
  fermé ; il faudra le relancer.
- **Les deux Jarvis ouverts** (Jarvis et Jarvis Test) sont restés ouverts : je n'ai pas eu le droit de les
  fermer. Ils ont pu charger des modèles pendant les mesures. C'est pour ça que chaque mesure a été faite
  3 fois et que j'ai gardé la médiane.
- **Ollama** : un deuxième serveur Ollama, sur un autre port, a servi à tester « 3080 seule », puis a été
  arrêté. Le vôtre n'a pas été modifié ni redémarré.
- **Disque** : Qwen 4 prend 37 Go (`ollama rm qwen4:35b-a3b` pour le retirer).

## 8. Où est quoi

| | |
|---|---|
| Choix du cerveau | `packages/core/src/agent/brainChoice.ts` |
| Banc d'essai | `tests/banc-cerveau/` (mode d'emploi dans `README.md`), résultats dans `resultats/` |
| Simulation des enceintes | `apps/desktop/src/main/speaker/simulation.sim.test.ts`, résultats dans `tests/enceinte-chrono/` |
| Couper la parole | `packages/core/src/speaker/bargeIn.ts`, `apps/desktop/src/main/speaker/server.ts` |
| Changements de l'enceinte (à flasher) | `docs/specs/enceinte-couper-la-parole.md` |
