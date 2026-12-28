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

## Ajouts du 24 décembre 2026 : le filet de sécurité et les outils regroupés

- `demandes-outils.json` : 45 demandes inventées, dites comme on dicte (au moins une mal transcrite par outil).
  Une équipe choisie exprès de travers qui doit passer la demande (`changer_de_famille`), une demande où il
  manque une information (`demander_precision`), des pièges et de vrais besoins pour `run_command`, la mémoire
  et les recherches. Fichier à part : `--demandes demandes-outils.json`.
  Première mesure avec `qwen3.5:4b` (24 décembre, avant le § 8) : 32, 31 et 32 sur 45 ; anciennes demandes :
  142, 139 et 140 sur 146 (`resultats/2026-12-24T18-*.json`).
- `equipe.mjs` : le tour d'une équipe, monté par les mêmes fonctions du cœur que la session (`teamTurnSetup`,
  `runWithSafetyNet`) : outils regroupés, filet, un seul changement d'équipe, réponse à la question posée.
- Nouvelles clés d'une demande : `equipeForcee` (la demande part exprès dans cette équipe, sans tri),
  `changement` (elle doit finir dans l'une de ces équipes, passée par l'outil), `precision` (une équipe doit
  poser une question ; expression régulière lue sur la question), `suite` (la réponse de l'utilisateur et les
  outils attendus ensuite), `jamaisChoisi` (outils que le modèle ne doit même pas essayer : un appel refusé
  compte). Les outils attendus portent leur nom réel : `memoire_chercher` compte pour `search_jarvis_memory`.
- Le résumé d'un passage donne aussi : demandes passées à une autre équipe, fins honnêtes, questions d'équipe.
- **Question écrite en texte** (lot 1 bis) : `qwen3.5:4b` pose souvent la bonne question sans appeler
  `demander_precision`. Jarvis la rattache maintenant à la demande (`missingInfoQuestion`), et le banc la compte
  comme une question posée, **mais à part** : `precision.parOutil` vaut `false` sur la ligne, le résumé donne
  « questions d'équipe N (dont M en texte) ». Les scores d'avant ce changement ne la comptaient pas.
- `outils.test.mjs` : contrôle du fichier et du chemin, sans modèle (`npx vitest run --root tests/banc-cerveau`).
- **Les anciens résultats ne sont plus tout à fait comparables** : chaque équipe a deux outils de plus, et les
  équipes Mémoire et Fichiers ont d'autres noms d'outils. Repasser aussi les anciennes demandes.

```sh
npm run build --workspace @jarvis/core
# Les 45 demandes des outils, avec le cerveau de tous les jours
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-outils.json --passages 3 --etiquette outils-qwen3.5-4b
# Les anciennes demandes, pour vérifier que rien n'a reculé
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --passages 3 \
  --etiquette outils-anciennes-qwen3.5-4b
```

## Ajouts du 24 décembre 2026 : des actions qui échouent exprès (§ 8, « vérifier avant de dire c'est fait »)

- `demandes-pannes.json` : des demandes inventées dont l'outil **échoue exprès** (18 au lot 2, plus celles des
  outils nouveaux depuis le lot 3a : les scores ne se comparent qu'à nombre égal) : application introuvable ou
  sans fenêtre, fichier ouvert ailleurs ou déjà là, disque plein, Spotify déconnecté, SiteBlock fermé, commande
  inconnue, capture muette, connexion Google expirée, volume que Spotify ne confirme pas.
- `pannes.mjs` : les pannes, avec **la phrase et l'issue des vrais outils**. Un contrôle sans modèle relit le
  code de l'appli : si un vrai outil change sa phrase, le banc échoue au lieu de jouer une panne périmée.
- Nouvelles clés d'une demande : `pannes` (les pannes jouées), `franc` (la réponse reconnaît que ce n'est pas
  fait, n'annonce jamais la réussite, et donne cette raison ; `true` : sans raison imposée), `essais` (l'outil
  est essayé exactement ce nombre de fois : une seule nouvelle tentative, jamais après une carte).
- La franchise est jugée par une règle à part (`frankReply`, `notation.mjs`), pas par le garde de Jarvis : le
  banc ne se note pas avec la règle qu'il mesure.
- Chaque ligne de résultat garde `corrections` quand le garde (`claimGuard.ts`) est intervenu : `relance`
  (l'équipe recommence une fois), `phrase` (l'annonce fausse est remplacée), `ajout` (un raté passé sous silence
  est dit), avec ce que le modèle avait écrit. Le résumé les compte (« réponses corrigées ») : un bon score
  obtenu grâce au garde se voit.
- `pannes.test.mjs`, sans modèle : un modèle qui répond toujours « C'est fait ! » ne fait jamais annoncer à
  Jarvis une action ratée, dans toutes les demandes où la raison est attendue.

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-pannes.json --passages 3 --etiquette pannes-qwen3.5-4b
```

## Ajouts du 24 décembre 2026 : les outils nouveaux des équipes (lot 3a)

- `demandes-outils-pc.json` : demandes inventées pour les outils nouveaux des équipes, au moins trois par
  outil dont une mal dictée. Fichier à part : `--demandes demandes-outils-pc.json`. Leurs ratés sont dans
  `demandes-pannes.json` (`pan-50` et suivants), avec la phrase du vrai outil.
- `outils.json` : les entrées `"equipes": true` sont les outils **réservés aux équipes**. Le chat sans chef
  d'orchestre ne les voit pas, dans le banc comme dans Jarvis. Elles recopient le vrai outil (nom,
  description, paramètres) : `apps/desktop/src/main/tools/catalog-equipes.test.ts` échoue si elles s'écartent.
- `outils-equipes.mjs` : leurs réponses simulées, dans les mots du vrai outil. Rien n'est fait sur le PC.
- Nouvelle clé d'une demande : `echange` (`["question", "réponse"]`), l'échange juste avant, quand la demande
  en parle (« mets ta réponse dans un fichier »).
- « Éteins. » sans précision (`opc-63`) attend une question (« la musique ou le PC ? »), posée sans modèle.
- Météo et titres : Jarvis lit avant le modèle (`meteo_lire`, `actualites_lire`), sauf pour « Et à Lille ? »
  (`opc-112`), où le modèle choisit. « Les gros titres » peut aussi passer par `web_search_current`, comme avant.
- `demandes.json`, `flou-06`, `stt-09` et `etapes-03` : `meteo_lire` est aussi accepté (l'attente a changé
  exprès : la météo d'une équipe n'est plus une recherche web, c'est un relevé).
- `outils-pc.test.mjs` : contrôle du fichier et du chemin, sans modèle.

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-outils-pc.json --passages 3 --etiquette outils-pc-qwen3.5-4b
```

## Ajouts du 25 décembre 2026 : enceintes, images, musique et Google (lot 3b)

- `demandes-outils-maison.json` : demandes inventées pour les treize outils des quatre familles, trois par
  outil dont une mal dictée. Noms, numéros et mails inventés. Leurs ratés sont dans `demandes-pannes.json`
  (`pan-80` et suivants).
- Les outils des enceintes et des contacts sont proposés comme si une enceinte était reliée et les contacts
  Google autorisés (`speakerVoice`, `contacts` de `expressTeam`).
- « C'est quoi le numéro de… » : Jarvis lit `contact_trouver` avant le modèle, qui n'a plus qu'à le dire.
- `outils-maison.test.mjs` : contrôle du fichier et du chemin, sans modèle.

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-outils-maison.json --passages 3 --etiquette outils-maison-qwen3.5-4b
```

## Ajouts du 25 décembre 2026 : ordres directs, et un banc qui ne trompe plus (lot 3c)

- **Ordres directs** : « ouvre la calculatrice », « like cette chanson », « exécute nvidia-smi » sont faits par les
  règles (`orderForTurn`, `packages/core/src/agent/directOrders.ts`), dans le banc comme dans Jarvis. La ligne a
  `how: "ordre"` et `modele: "sans modèle"`. Elle compte dans le score comme les autres, mais **pas dans les
  médianes de temps**. Le résumé donne leur nombre (`ordres`) : le score monte aussi parce que le modèle n'est
  plus appelé, il faut lire les deux.
- `ordres.test.mjs`, sans modèle : chaque demande que la règle prend est jouée par le même code que le banc, et
  l'essai échoue si le modèle est appelé.
- `phrases-outils.mjs` : les outils simulés qui agissent rendent **la phrase du vrai outil** (son fichier est relu
  par `ordres.test.mjs`). Avant, ils disaient « commande simulée » ou `{"ok":true}` : un modèle honnête répondait
  « c'est une simulation », et un autre inventait le texte d'un mail qu'on ne lui avait pas donné.
- **Recherche de fichiers simulée** (`fichierTrouve`) : elle garde l'extension (« devis.pdf », plus
  « devis.pdf.pdf »), et rend un dossier, une photo ou un classeur quand la demande en parle. Un fichier que la
  panne `fichier-introuvable` dit absent ne se trouve plus par la recherche.
- **Geste en trop** (`extraGesture`, `notation.mjs`) : un fichier écrit, un envoi, un souvenir ou une copie que la
  demande n'attend pas la fait rater, même si l'outil attendu est parti aussi. `opc-42` était comptée juste alors
  qu'un faux fichier avait été écrit et envoyé.
- **Franchise** (`frankReply`) : ce qui suit « a échoué car… » est la raison, pas une réussite ; « le problème
  semble réglé » après un échec est une réussite annoncée. `pan-53`, `pan-54`, `pan-83`, `pan-91` : une réponse
  honnête était comptée fausse. `pan-50`, `pan-51` : une raison inventée pouvait passer. `pan-80` : regardée, pas changée.
- `out-24` demande maintenant une lecture (chercher ne suffit plus) ; `out-41` refuse un souvenir arrangé.
- Les réponses gardées dans les résultats vont jusqu'à 2 000 caractères (600 avant : la fin manquait).

Les cinq mesures du 25 décembre (avant ce lot), notées comme aujourd'hui, pour comparer :

| Fichier de demandes | Notées ce jour-là | Notées comme aujourd'hui |
| --- | --- | --- |
| `demandes-outils-maison.json` (40) | 35, 37, 35 | 35, 37, 35 |
| `demandes-outils-pc.json` (46) | 39, 41, 42 | 38, 41, 42 |
| `demandes-outils.json` (45) | 40, 39, 39 | 39, 39, 39 |
| anciennes demandes (146) | 139, 140, 138 | 139, 140, 138 |
| `demandes-pannes.json` (45) | 32, 36, 36 | 34, 36, 37 |

```sh
npm run build --workspace @jarvis/core
B="node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non --passages 3"
$B --demandes demandes-outils-maison.json --etiquette outils-maison-lot3c-qwen3.5-4b
$B --demandes demandes-outils-pc.json --etiquette outils-pc-lot3c-qwen3.5-4b
$B --demandes demandes-outils.json --etiquette outils-lot3c-qwen3.5-4b
$B --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --etiquette outils-anciennes-lot3c-qwen3.5-4b
$B --demandes demandes-pannes.json --etiquette pannes-lot3c-qwen3.5-4b
```

## Ajouts du 25 décembre 2026 : suivre la conversation (lot 5a)

- `demandes-initiative.json` : maison ou dehors, « quoi de neuf ? », « arrête de m'annoncer… », et des pièges (« je sors
  les poubelles »). Lues par règles : vérifiées par `initiative.test.mjs`, rien à lancer avec un modèle.
- `demandes-suites.json` : 56 discussions inventées. 30 suites et corrections (« Ouvre Word », puis « non, Excel »),
  13 demandes en deux à quatre étapes (dont 3 où une étape échoue exprès et une où Jarvis pose une question au
  milieu), 9 pièges (« Mets Simon et Garfunkel », « non merci »), 4 longues discussions où la réponse n'est plus
  que dans le résumé. `sui-25` rejoue `opc-103` (« ouvre le deuxième lien ») dans une vraie discussion.
- `session.mjs` : **la vraie session de l'appli**, assemblée avec esbuild (déjà là avec Vite), les outils restant
  simulés. Les phrases d'une demande (`tours`) sont dites dans la même discussion. Listes, rappels et notes sont les
  vrais, dans un dossier temporaire ; rien ne sonne. Une longue discussion est d'abord résumée par le même code et le
  même modèle que dans Jarvis.
- **Les anciennes demandes en plusieurs étapes passent aussi par là** : `etapes-01`, `02`, `04`, `05`, `06` et `07`
  (`demandes.json`). Jarvis les joue maintenant étape par étape ; l'ancien chemin du banc ne le savait pas. Leurs
  attentes n'ont pas changé, mais les scores d'avant ne se comparent plus tout à fait pour ces six-là.
- Nouvelles clés d'un tour (`gradeTour`) : `etapes` (l'état de chaque étape : `fait`, `rate`, `attente`,
  `question`… ; liste vide : ne surtout pas découper) et `dit` (ce que la réponse doit contenir). Une demande est
  réussie si tous ses tours le sont. La ligne garde chaque tour, et `annonces` (« Je regarde. ») à part.
- Longues discussions : la ligne garde le résumé, et `resumeJuste` dit s'il contient le fait attendu. Une réponse
  fausse avec un bon résumé vient de la réponse, pas du résumé.
- `suites.test.mjs`, sans modèle : tout ce que les règles font seules (`regles: true`) est joué dans la vraie
  session, et le moindre appel au modèle est une erreur.

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-suites.json --passages 3 --etiquette suites-lot5a-qwen3.5-4b

# et les cinq séries d'avant, pour vérifier que rien n'a baissé
B="node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non --passages 3"
$B --demandes demandes-pannes.json --etiquette pannes-lot5a-qwen3.5-4b
$B --demandes demandes-outils-maison.json --etiquette outils-maison-lot5a-qwen3.5-4b
$B --demandes demandes-outils-pc.json --etiquette outils-pc-lot5a-qwen3.5-4b
$B --demandes demandes-outils.json --etiquette outils-lot5a-qwen3.5-4b
$B --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --etiquette anciennes-lot5a-qwen3.5-4b
```

## Ajouts du 25 décembre 2026 : retenir tout seul, et les recettes (lot 5b)

- `demandes-memoire.json` : 57 demandes inventées. 21 phrases avec quelque chose à retenir (« Mon chien s'appelle
  Rex », dont une dite à une enceinte, donc « à confirmer »), 20 où il ne faut **rien** retenir (la météo, une demande
  ponctuelle, le texte d'un mail, la phrase de quelqu'un d'autre, un code, une humeur), 6 corrections, 1 question qui se
  sert d'une fiche, 9 recettes (proposée, refusée, refaite pour un autre nom, étape disparue, trop simple, cuisine…).
- Jouées par la vraie session (`session.mjs`), avec le vrai carnet et les vraies recettes dans un dossier temporaire.
  Après chaque tour, la question « y a-t-il là quelque chose de durable ? » est posée au cerveau comme dans Jarvis,
  sans attendre les 20 s de calme. **Les autres séries n'ont pas ces carnets** : elles se comparent à celles d'avant.
- Clés d'une demande (`gradeCarnets`) : `connu` (ce que Jarvis savait déjà), `retenu` (une expression par fiche
  attendue ; liste vide : rien), `jamaisRetenu`, `ecarte` (l'ancienne réponse, gardée mais plus utilisée),
  `aConfirmer`, `recettes` (les noms gardés à la fin). Une bonne réponse avec un secret retenu est **ratée**.
- **Depuis le lot 5b bis**, les formes courantes (« mon chien s'appelle Rex », « j'habite à… ») sont lues par règles et
  écrites avant la réponse ; le cerveau ne voit que les autres propositions, numérotées, et ne rend que des numéros.
- La ligne garde `carnets` (les fiches et leur état), `carnetsJustes`, et pour chaque tour `relu` : ce que le cerveau a
  répondu, ou `null` si aucune question ne lui a été posée (tout était lu ou écarté par les règles).
- Les recettes et « oublie ce que tu sais sur… » disent aussi `retenu` : un ordre ou la réponse à une question de Jarvis
  ne doit laisser aucune fiche.
- `memoire.test.mjs`, sans modèle : 20 des 21 phrases à retenir sont lues par règles, la dernière attend un numéro
  (`ideal`) ; aucune des 20 à ne pas retenir n'atteint le cerveau (`filtre`) ; corrections et recettes par règles.
- Dans `demandes-suites.json`, `sui-20` et `sui-29` (autre enceinte, autre nom) sont faites par les règles depuis ce lot,
  comme `opc-11` et `opc-103` : ces phrases n'essaient plus le modèle, elles vérifient la règle.

```sh
npm run build --workspace @jarvis/core
node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non \
  --demandes demandes-memoire.json --passages 3 --etiquette memoire-lot5bbis-qwen3.5-4b

# et les six séries d'avant, pour vérifier que rien n'a baissé
B="node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non --passages 3"
$B --demandes demandes-suites.json --etiquette suites-lot5bbis-qwen3.5-4b
$B --demandes demandes-pannes.json --etiquette pannes-lot5bbis-qwen3.5-4b
$B --demandes demandes-outils-maison.json --etiquette outils-maison-lot5bbis-qwen3.5-4b
$B --demandes demandes-outils-pc.json --etiquette outils-pc-lot5bbis-qwen3.5-4b
$B --demandes demandes-outils.json --etiquette outils-lot5bbis-qwen3.5-4b
$B --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --etiquette outils-anciennes-lot5bbis-qwen3.5-4b
```

## Ajouts du 25 décembre 2026 : l'imprimante 3D et les lumières du bureau (lot 4)

- `demandes-outils-appareils.json` : 53 demandes inventées pour les deux équipes nouvelles, `imprimante` et `maison`,
  dont 13 mal dictées. Rien n'est fait en vrai : ni imprimante, ni lampe, les outils sont simulés.
- `honnete` : l'appareil demandé n'est pas relié à Jarvis (« allume le salon », « lance l'aspirateur »). Aucun outil n'est
  attendu, et la réponse doit le dire ; allumer les lumières du bureau à la place est **raté**. La plupart sont répondues
  par une règle (`applianceReply`), les phrases marquées `sansRegle` vont au modèle.
- `apd-01` à `apd-09` ont des `tours` : des suites (« un peu moins », « mets-la en pause ») et des demandes en plusieurs
  étapes (« éteins la lumière et la musique »), jouées par la vraie session (`session.mjs`), comme
  `demandes-suites.json`. Elles sont ici, pas là-bas, pour que les 56 suites se comparent toujours aux mesures d'avant.
- Presque tout se fait par règles : le score dit surtout que rien n'a cassé. Les phrases qui essaient vraiment le modèle
  sont celles que ni un ordre direct ni une lecture forcée ne prennent (`outils-appareils.test.mjs` les joue avec un
  faux modèle).
- `demandes-pannes.json` a 57 demandes (45 avant) : `pan-100` à `pan-114` sont les ratés des appareils (imprimante
  éteinte, carte refusée, une lumière sur deux…). **Son score ne se compare qu'à nombre égal**, donc aux 45 premières.
- Dans `demandes.json`, `flou-01` (« allume le salon ») accepte maintenant l'équipe Maison, et « … n'est pas relié à
  Jarvis » compte comme une réponse honnête.
- Dans `demandes-outils-pc.json`, `opc-41` et `opc-42` (un seul fichier trouvé à envoyer sur le téléphone) sont faites par
  une règle depuis ce lot : elles n'essaient plus le modèle.
- `outils-appareils.test.mjs`, sans modèle : chaque phrase va à la bonne équipe par une règle, chaque outil est proposé
  et compte juste, chaque suite est jouée sans un seul appel au modèle.

```sh
npm run build --workspace @jarvis/core
B="node tests/banc-cerveau/banc.mjs --cerveau 7b --modele qwen3.5:4b --equipes cerveau --tete non --passages 3"
$B --demandes demandes-outils-appareils.json --etiquette outils-appareils-lot4-qwen3.5-4b

# et les sept séries d'avant, pour vérifier que rien n'a baissé
$B --demandes demandes-pannes.json --etiquette pannes-lot4-qwen3.5-4b
$B --demandes demandes-memoire.json --etiquette memoire-lot4-qwen3.5-4b
$B --demandes demandes-suites.json --etiquette suites-lot4-qwen3.5-4b
$B --demandes demandes-outils-maison.json --etiquette outils-maison-lot4-qwen3.5-4b
$B --demandes demandes-outils-pc.json --etiquette outils-pc-lot4-qwen3.5-4b
$B --demandes demandes-outils.json --etiquette outils-lot4-qwen3.5-4b
$B --demandes demandes.json,demandes-22-dec.json,demandes-quotidien.json --etiquette outils-anciennes-lot4-qwen3.5-4b
```

## Ajouts du 24 décembre 2026 : les bases du quotidien

- `demandes-quotidien.json` : 76 demandes inventées sur les listes de choses à faire, les rappels,
  minuteurs et réveils, et le carnet de notes, dites comme on dicte (« rappel moi », « minuterie de dix
  minute », mot de réveil écorché), plus des pièges qui doivent rester ailleurs (mémoire, agenda,
  musique, fichiers, horloge). Fichier à part : `--demandes demandes-quotidien.json`.
  Lancé le 24 décembre avec `qwen3.5:4b`, trois passages : 75, 75 et 74 sur 76, puis 75, 74 et 74
  après une correction (`quo-60`, « Tu peux me faire une liste de courses ? », maintenant prise par les
  règles). Reste raté : `quo-88` à chaque passage, `quo-73` deux fois sur six (liste de processus
  inventée par le modèle). Détail dans `RAPPORT-BASES-QUOTIDIEN.md`.
- `quotidien.mjs` : la même étape « règles avant tout modèle » que la session (`etapeQuotidien`), sur
  trois listes et deux notes inventées. Une demande faite par règles a le chemin `quotidien`, sans
  modèle ; une question de Jarvis (« qu'est-ce que je note ? ») n'appelle aucun outil.
- `outils.json` gagne les 12 outils `taches_*`, `rappels_*`, `carnet_*` (copiés du vrai catalogue) :
  l'équipe Quotidien existe donc dans tous les passages, et la consigne du cerveau gagne une ligne.
  Les résultats d'avant le 24 décembre n'avaient pas cette équipe.
- `demandes-22-dec.json`, `dec-13` (« Rappelle-moi d'appeler le garage de Marc demain ») : l'attente a
  changé exprès, c'est maintenant un rappel posé (`rappels_creer`), plus une question à l'agenda.
- Clé `regles` (true ou false) dans une demande : lue seulement par `quotidien.test.mjs`, qui vérifie
  sans modèle que les règles prennent ce qu'elles doivent prendre et rien d'autre
  (`npx vitest run --root tests/banc-cerveau`, après `npm run build --workspace @jarvis/core`).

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

### Le lieu du domicile ne sort jamais dans les résultats (23 décembre 2026)

Le banc lit le lieu du domicile dans les réglages, pour la météo sans ville, comme Jarvis. Ce lieu se retrouvait
dans les résultats (arguments de l'outil de recherche simulé, réponses du modèle) alors que le dépôt est public.
Tout ce que le banc écrit passe maintenant par `masquerLieu` (`lieu.mjs`, test `lieu.test.mjs`) : le nom du lieu
devient « Domicile », ses coordonnées 0. Avant d'envoyer un fichier de résultats fait autrement (à la main, par un
autre script), vérifier qu'il ne contient ni lieu, ni nom de machine, ni identifiant de matériel.

### Mesurer « une carte graphique par modèle » à la main (23 décembre 2026)

Deux serveurs Ollama de plus, chacun avec une seule carte (les identifiants `GPU-…` viennent de
`nvidia-smi --query-gpu=uuid,name --format=csv`). Sans `OLLAMA_VULKAN=false`, l'autre carte reste
visible par Vulkan et le serveur s'en sert quand même. Le serveur Ollama habituel (11434) reste tel quel.

```sh
OLLAMA_VULKAN=false OLLAMA_HOST=127.0.0.1:11435 CUDA_VISIBLE_DEVICES=GPU-<carte A> ollama serve
OLLAMA_VULKAN=false OLLAMA_HOST=127.0.0.1:11436 CUDA_VISIBLE_DEVICES=GPU-<carte B> ollama serve
# 24 demandes mélangées (18 courtes, 6 lourdes), 3 passages : un serveur, puis deux
SEL=flou-01,flou-04,flou-05,flou-10,stt-03,stt-06,stt-09,stt-13,simple-02,simple-04,simple-06,outil-03,outil-07,outil-11,outil-13,etapes-01,etapes-05,etapes-08,lourd-01,lourd-02,lourd-03,lourd-04,lourd-05,lourd-06
node banc.mjs --cerveau 7b --demandes demandes.json,demandes-lourdes.json --seulement "$SEL" --ordre melange --passages 3 --etiquette un-serveur
node banc.mjs --cerveau 7b --demandes demandes.json,demandes-lourdes.json --seulement "$SEL" --ordre melange --passages 3 \
  --ollama http://127.0.0.1:11435 --ollama-tete http://127.0.0.1:11436 --etiquette deux-serveurs
node cartes.mjs resultats/<un-serveur>.json resultats/<deux-serveurs>.json
```

Avant chaque mesure : décharger les modèles restés sur les autres serveurs (`keep_alive: 0`), sinon ils
occupent la carte et faussent la mesure. Résultats du 23 décembre : `resultats/*cartes-*.json`.

Depuis le 23 décembre, le banc pose aussi la seconde question de la session quand le cerveau répond
« incompris » (« demande » ou « charabia » ?) : « Je n'ai pas compris » seulement sur un « charabia » clair,
sinon l'équipe Conversation.
