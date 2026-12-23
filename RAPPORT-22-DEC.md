# Rapport du 22 décembre 2026 — corrections après tes essais sur le téléphone

Branche `corrections-22-dec` (partie de `outils-qwen4`, qui contient la Live 5.0.83). **Rien n'est fusionné,
rien n'est publié** : une demande de fusion vers `main` t'attend sur GitHub, c'est toi qui valides.
Ta Live installée et ses données n'ont pas été touchées (je les ai seulement lues pour comprendre).

## En une minute

| # | Ce que tu as demandé | État |
|---|---|---|
| 1 | Réglages sur le téléphone | **Fait**, testé sans vrai téléphone |
| 2 | Une phrase mal transcrite ne lance plus la musique | **Fait**, cause trouvée |
| 3 | « Réfléchis bien » gagne, « tu veux dire 1000 watts ? » | **Fait** |
| 4 | « Compare-moi… » cherche et compare pour de vrai | **Fait** |
| 5 | Qwen 4 ne répondait pas sur le téléphone | **Fait**, cause trouvée, essayé avec le vrai Qwen 4 |
| 6 | Une carte graphique par modèle | **Fait et mesuré.** Ton rangement exact est moins bon avec le cerveau actuel ; l'inverse est meilleur. Réglage ajouté, **éteint par défaut** |
| 7 | Comparer les cerveaux (7B, Qwen 3.5 4B, Qwen 3.5 9B) | **Fait.** Qwen 3.5 4B comprend le mieux. **Rien changé dans la Live** : tu décides |

## 1. Réglages sur le téléphone

Sur la page du téléphone, un bouton ⚙ en haut ouvre les réglages : Moi, Parler à Jarvis, Ce que Jarvis sait
faire, Le cerveau de Jarvis, Application. Chaque changement est enregistré tout de suite sur le PC, et la
fenêtre du PC se met à jour toute seule.

Ce qui reste **sur le PC seulement** (le téléphone ne peut ni le voir ni le changer) : toute la catégorie
Sécurité, les clés et mots de passe, le téléphone et son jumelage, les adresses et dossiers du PC, les règles de
confirmation, les consignes de base. Le téléphone affiche la phrase « Sécurité, téléphone et jumelage, code
d'accès et clés : à régler sur le PC. »

Limite : je n'ai pas de téléphone. La page a été essayée par des tests qui jouent le vrai programme de la page
contre le vrai serveur, mais **je ne l'ai pas vue sur un écran d'iPhone**. À regarder en premier.

## 2. La musique ne part plus sur une phrase mal transcrite

**Ce qui s'est passé (journal de ta Live, 22 décembre, 18 h 48 min 59 s) :** « Réfléchis bien compare-moi deux
alimentations de B ouates » a lancé Spotify 7 millièmes de seconde après, sans passer par aucun modèle.

**La cause :** une vieille règle disait « une phrase qui commence par une majuscule, avec "de" au milieu et une
autre majuscule ensuite, c'est un titre suivi de son artiste » (« On verra de Nekfeu »). Ta phrase avait cette
forme (« Réfléchis … de B … »). Et cette règle passait **avant** la règle « réfléchis bien ».

**Ce qui change :**

- La musique ne part toute seule que si la demande est clairement musicale : « mets du jazz », « joue On verra
  de Nekfeu », « lance ma playlist »…
- Une phrase qui ressemble à une demande (« compare », « explique », « cherche », « dis-moi »…) n'est plus
  jamais prise pour un titre.
- Dans le doute (un titre dit tout seul, sans « mets » ni « joue »), Jarvis demande **« Tu veux que je mette de
  la musique ? »**. « Oui » lance, « non » abandonne.
- Une phrase où il n'y a rien à comprendre donne **« Je n'ai pas compris, tu peux répéter ? »**.
- Une demande claire que Jarvis ne sait pas faire (« ferme les volets », « allume le salon ») n'est **pas**
  « incomprise » : il répond qu'il ne peut pas le faire. Pour ça, avant de dire « je n'ai pas compris », le cerveau
  se repose une petite question (« est-ce une vraie demande ou du charabia ? »). Sans elle, il le disait à tort
  pour ce genre de phrase ; et il lui arrivait de répondre « j'ai allumé le salon » alors qu'il n'a aucun moyen
  de le faire : sa consigne lui interdit maintenant de prétendre.

À savoir : avant, dire juste « On verra de Nekfeu » lançait le morceau. Maintenant Jarvis pose la question
d'abord. C'est le prix pour ne plus jamais lancer la musique par erreur ; « mets On verra de Nekfeu » part
toujours directement.

## 3. « Réfléchis bien » gagne, même avec un mot mal dicté

- « Réfléchis bien » (et « demande à Qwen 4 ») passe maintenant avant la musique.
- Une unité écrite comme la dictée l'entend est reconnue : « 1000 ouates » devient « 1000 watts » sans rien te
  demander.
- Si le chiffre est illisible (« B ouates »), Jarvis demande **« Tu veux dire 1000 watts ? »** quand tu as parlé
  de 1000 watts juste avant, sinon « Tu veux dire combien de watts ? ». Tu réponds « oui », ou le bon chiffre
  (« 850 »), et il repart avec la phrase corrigée.

## 4. Comparer pour de vrai

**Ce qui s'est passé (18 h 48 min 39 s) :** « Compare-moi deux alimentations de 1000 W » a reçu en 1,8 seconde
une réponse du petit modèle, de mémoire, sans aucune recherche : « consulte des sites comme NotebookCheck ou
PassMark ». Aucune règle n'envoyait cette demande chercher sur Internet.

**Ce qui change :** « compare », « quel est le meilleur », « lequel choisir », « avant d'acheter »… déclenchent
une vraie recherche (plusieurs requêtes, pages lues), puis une consigne stricte : nommer des modèles précis,
donner les chiffres trouvés, dire ce qui n'a pas été trouvé, **ne jamais renvoyer vers un site** (même quand la
recherche ne donne rien d'utile : il le dit et propose de chercher autrement). Si c'est un
achat, la demande va à Qwen 4 (quand il est installé) ; sinon à l'équipe Internet.

## 5. Qwen 4 sur le téléphone

**Ce qui s'est passé (18 h 49 min 17 s) :** Jarvis a bien dit « Je passe la main à Qwen 4 ». Qwen 4 n'était pas
chargé : ce soir-là son chargement a pris plus de 5 minutes. Or le programme coupait toute demande restée sans
réponse au bout de **5 minutes pile**. Le journal d'Ollama le montre : à 18 h 54 min 22 s, « connexion fermée
avant la fin du chargement », exactement 300 secondes après. Jarvis a donc abandonné lui-même, et pendant ces 5
minutes il n'envoyait rien au téléphone : la connexion du téléphone s'est endormie, et même le message d'erreur
ne t'est jamais arrivé.

**Ce qui change :**

- Qwen 4 n'est plus coupé à 5 minutes (limite : 20 minutes, et Jarvis le dit s'il l'atteint).
- Pendant l'attente, Jarvis donne des nouvelles toutes les 10 secondes : « Je charge Qwen 4… », « Je cherche sur
  Internet… », « Qwen 4 réfléchit… ». Au-delà de 3 minutes : « Ça fait plus de 3 minutes : Qwen 4 travaille
  toujours. La réponse s'affichera ici dès qu'elle arrive. »
- La connexion du téléphone ne reste jamais silencieuse plus de 10 secondes.
- Si la connexion tombe quand même (téléphone verrouillé, réseau), ou si tu recharges la page, la page demande
  au PC où en est ta demande, affiche la suite, puis la réponse. Une erreur arrivée entre-temps s'affiche aussi.
- Le PC continue le travail même si le téléphone se déconnecte : la réponse est dans la discussion.
- La fenêtre du PC montre les mêmes nouvelles à la place de « Jarvis réfléchit… ».

**Essayé en vrai cette nuit, deux fois**, avec le vrai Qwen 4 et le vrai serveur du téléphone. Le téléphone était
joué par un petit programme (je n'ai pas de téléphone), et les résultats d'Internet étaient simulés pour ne pas
dépendre du réseau. Même demande que la tienne : « Réfléchis bien, compare-moi deux alimentations de 1000 watts ».

- **Premier essai, téléphone resté connecté :** « Je passe la main à Qwen 4 » tout de suite, puis 17 nouvelles
  (« Je charge Qwen 4… » pendant la première minute, puis « Qwen 4 réfléchit… »), jamais plus de 10 secondes de
  silence. Premier mot de la réponse au bout de 1 min 20 s, réponse entière en 2 min 42 s : une vraie comparaison
  de deux modèles (Corsair RM1000x et be quiet! Straight Power 12).
- **Téléphone coupé au bout de 8 secondes**, qui redemande ensuite où en est la demande : le PC a continué seul, la
  réponse est arrivée en 3 min 11 s, sans erreur, et elle était bien dans la discussion enregistrée.
- **Un défaut vu pendant cet essai, corrigé ensuite :** Jarvis continuait à dire « Qwen 4 réfléchit… » alors que la
  réponse était déjà en train de s'écrire. Maintenant les nouvelles s'arrêtent dès que le texte arrive (et
  reprennent s'il se tait 10 secondes).
- **Second essai, avec le programme final**, pendant que le PC était très occupé par mes vérifications (Qwen 4
  était donc beaucoup plus lent) : chargement de 2 min 21 s, premier mot de la réponse au bout de **5 min 22 s**,
  c'est-à-dire **après les 5 minutes où l'ancien programme coupait tout**, et la réponse est quand même arrivée
  en entier (8 min 53 s). 33 nouvelles, dont « Ça fait plus de 3 minutes : Qwen 4 travaille toujours… » à partir
  de la troisième minute, jamais plus de 10 secondes de silence, et plus aucune nouvelle une fois la réponse
  commencée. Téléphone coupé au bout de 8 secondes : réponse retrouvée en 3 min 47 s, sans erreur.

## 6. Une carte graphique par modèle

**En bref.** Ton idée telle quelle (le cerveau qui parle sur la 2060, Qwen 4 sur la 3080) est **moins bonne avec le
cerveau d'aujourd'hui** : le 7B ne tient pas en entier dans la 2060. Windows ne laisse que 4,5 Go utilisables sur
ses 6 Go, le 7B en demande 5,1 : un morceau part sur le processeur et il parle 4 fois moins vite.
**L'inverse marche très bien** (le 7B seul sur la 3080, Qwen 4 sur la 2060). Et **ton idée marche avec un cerveau
plus petit**, le Qwen 3.5 4B du point 7, qui tient en entier dans la 2060.

J'ai donc gardé le réglage, **éteint par défaut**, et Jarvis choisit le bon sens tout seul : le cerveau qui parle
prend la petite carte s'il y tient en entier, sinon la grande ; Qwen 4 prend l'autre.

**Les mesures.** 24 demandes mélangées (18 courtes pour le cerveau qui parle, 6 lourdes pour Qwen 4), 3 passages,
même ordre à chaque fois. La vitesse est en « jetons par seconde » (un jeton = un morceau de mot).

| | Avant : un seul serveur (aujourd'hui) | Ton idée, cerveau 7B : 7B sur la 2060, Qwen 4 sur la 3080 | L'inverse : 7B sur la 3080, Qwen 4 sur la 2060 | Ton idée, cerveau 4B : 4B sur la 2060, Qwen 4 sur la 3080 |
|---|---|---|---|---|
| Parole : temps avant le premier mot | 0,8 s | 2,8 s | **0,5 s** | 1,6 s |
| Parole : pire attente | 34,4 s | 5,5 s | **1,1 s** | 3,0 s |
| Parole : vitesse | 87 | 23 | **127** | 76 |
| Qwen 4 : temps avant le premier mot | 2,4 s | 2,3 s | 6,0 s | **2,0 s** |
| Qwen 4 : pire attente (son premier chargement) | 129 s | 80 s | 107 s | **78 s** |
| Qwen 4 : temps d'une réponse entière | 75 s | 46 s | 54 s | **27 s** |
| Qwen 4 : vitesse | 16 | 21 | 13 | **26** |
| Durée d'un passage complet | 11 min 36 s | 7 min 20 s | 7 min 16 s | **4 min 10 s** |
| Mémoire prise sur la 3080 (10 Go) | 8,5 Go | 8,4 Go | 5,1 Go | 8,4 Go |
| Mémoire prise sur la 2060 (6 Go) | 4,1 Go | 4,1 Go | 4,4 Go | 3,9 Go |
| Demandes en erreur, sur les 3 passages | 4 | 2 | **0** | 3 |

Ce qu'il faut en retenir :

- **Aujourd'hui**, les deux modèles se partagent les deux cartes. Quand Qwen 4 se charge, il pousse le 7B dehors :
  c'est la « pire attente » de 34 secondes avant que Jarvis reparle. Avec deux serveurs, ça n'arrive plus.
- **Avec le 7B (ton cerveau actuel)**, le bon rangement est l'inverse du tien : Jarvis parle plus vite qu'aujourd'hui
  (0,5 s au lieu de 0,8 s, jamais plus de 1,1 s d'attente). Qwen 4 écrit un peu moins vite (13 au lieu de 16) mais
  ses réponses arrivent plus tôt (54 s au lieu de 75 s), parce qu'il n'est plus dérangé.
- **Avec le 4B**, ton rangement d'origine s'applique tout seul : Qwen 4 a la 3080 pour lui et répond presque 3 fois
  plus vite (27 s au lieu de 75 s). En échange Jarvis commence à parler un peu plus tard (1,6 s au lieu de 0,8 s).
- **Les « demandes en erreur »** sont toutes du même genre et ne viennent pas du rangement des cartes : sur une
  grosse comparaison, Qwen 4 enchaîne parfois les recherches sans s'arrêter et Jarvis le coupe par sécurité (voir
  « Ce qui ne marche pas » plus bas).

**Whisper.** Dans Jarvis, Whisper tourne sur le processeur, pas sur une carte graphique. Je ne l'ai donc **pas**
mis sur la 2060 : il faudrait changer de moteur de transcription, c'est un autre chantier. Il ne prend de place sur
aucune carte.

**Le réglage, et comment revenir en arrière.** Réglages → Le cerveau de Jarvis → Chef d'orchestre → « Une carte
graphique par modèle », puis « Enregistrer ». Allumé : Jarvis lance deux serveurs de modèles à lui, un par carte, et
une ligne dit qui est où (« Le cerveau qui parle sur la RTX 3080, Qwen 4 seul sur la RTX 2060… »). Éteint : tout
redevient comme avant, tout de suite. **Ton Ollama habituel n'est jamais touché.** Si quelque chose ne va pas (une
seule carte, Ollama introuvable, un serveur qui s'arrête), Jarvis repasse tout seul sur un seul serveur et le dit
dans les réglages : aucune demande n'est perdue. Les deux serveurs s'arrêtent quand tu fermes Jarvis.

**Comment c'est essayé.** Les mesures du tableau ont été faites avec deux serveurs lancés à la main, avec exactement
les mêmes réglages que ceux que Jarvis utilise. Ensuite j'ai essayé pour de vrai, deux fois, le lanceur de Jarvis lui-même (le programme que l'interrupteur déclenche) : il démarre ses deux serveurs en 3 à 4 secondes, chacun ne voit que sa carte (un petit modèle chargé sur l'un prend 1,3 Go sur sa carte et rien sur l'autre, et inversement), puis il les arrête proprement ; ton Ollama habituel n'a pas bougé. Avec le 7B comme cerveau, il a bien mis la parole sur la 3080 et Qwen 4 sur la 2060 ; avec le 4B, la parole sur la 2060 et Qwen 4 sur la 3080. **Je n'ai pas cliqué
l'interrupteur dans la vraie fenêtre de Jarvis** : c'est à toi de l'essayer (voir plus bas).

## 7. Quel cerveau pour parler ?

Noms vérifiés dans Ollama : `qwen2.5:7b` (l'actuel), `qwen3.5:4b` (déjà installé) et `qwen3.5:9b`
(**je l'ai téléchargé cette nuit, 6,6 Go** ; il n'existe pas de « 8B »). Mêmes 56 demandes qu'avant + les 14
nouvelles du 22 décembre = 70 demandes, 3 passages chacun, toutes les équipes sur le cerveau essayé. Fait sur la
3080 seule (pour comparer à carte égale) et sur la 2060 seule. Les chiffres « réussies » viennent du programme
final, celui de cette demande de fusion.

| Cerveau | Réussies sur 70 (3 passages, sur la 3080) | dont les 56 d'avant | dont les 14 nouvelles | Sur la 3080 : premier mot / pire attente / vitesse | Sur la 2060 : premier mot / pire attente / vitesse | Tient en entier dans la 2060 ? |
|---|---|---|---|---|---|---|
| `qwen2.5:7b` (actuel) | 62, 64, 64 | 49, 50, 50 | 13, 14, 14 | **0,30 s** / 1,0 s / 124 | 1,8 s / 5,9 s / 22 | Non (79 %) |
| `qwen3.5:4b` | **67, 65, 65** | 53, 51, 51 | 14, 14, 14 | 0,60 s / 1,5 s / **134** | **1,3 s** / 3,0 s / **75** | **Oui** |
| `qwen3.5:9b` | 56, 57, 55 | 42, 43, 42 | 14, 14, 13 | 0,42 s / 1,5 s / 95 | 3,2 s / 10,1 s / 10 (1 seul passage) | Non (54 %) |

Sur la 2060, le 4B réussit pareil (64, 67 et 65 sur 70) et le 7B un peu moins (61, 61 et 62).
Mémoire prise sur la carte : 5,1 Go pour le 7B, 3,4 Go pour le 4B, 5,8 Go pour le 9B.

**Ma recommandation : Qwen 3.5 4B, avec « une carte graphique par modèle » allumé.**

- Il comprend un peu mieux : 65 à 67 demandes sur 70 (le 7B : 62 à 64 ; le 9B : 55 à 57), et les 14 nouvelles
  demandes du 22 décembre sont toutes bonnes à chaque passage.
- C'est le seul qui tient en entier dans la 2060. Ton idée de départ marche alors telle quelle, et Qwen 4 répond
  presque 3 fois plus vite (tableau du point 6, dernière colonne).
- Le prix : Jarvis commence à parler environ une seconde plus tard qu'aujourd'hui (1,6 s au lieu de 0,8 s).
- **Si tu préfères la parole la plus rapide**, garde le 7B et allume seulement le réglage du point 6 : 0,5 s avant
  le premier mot.
- **Le 9B : non.** Il comprend moins bien que les deux autres et il n'est pas plus rapide.

Ce que chacun rate encore (pour que tu saches à quoi t'attendre) :

- le 4B : « Mais la musique en pose » (il demande confirmation au lieu de mettre en pause), « un truc calme pour
  bosser » (il propose de bloquer des sites au lieu de mettre une musique calme), « on en est où niveau mémoire
  sur le PC » (il parle de la mémoire de Jarvis, pas de celle du PC), et 2 fois sur 3 « lance Spotify » (il répond
  que Spotify est déjà ouvert) et « cherche mon fichier budget et lis-le moi » ;
- le 7B : « cherche les photos de vacances » (il demande dans quel dossier chercher au lieu de chercher), « trouve
  le dossier Rover et crée dedans un dossier Photos » (il crée sans chercher d'abord), « quel programme prend le
  plus de mémoire ? ferme-le » (il le trouve mais ne le ferme pas), et 2 fois sur 3 « trouve mon CV », « c'est quoi
  le programme demain », « on en est où niveau mémoire sur le PC ».

Trois limites honnêtes : l'écart entre le 4B et le 7B est de 2 ou 3 demandes sur 70, c'est un avantage léger, pas
un gouffre ; le banc regarde si la demande arrive au bon endroit avec le bon outil, **pas si la conversation est
agréable** (ça, c'est à ton oreille de juger) ; et les outils y sont simulés. La toute première utilisation du 4B
sur chaque carte a pris 30 à 50 secondes (mise en route, une seule fois, déjà faite cette nuit) : je ne l'ai pas
comptée dans les « pires attentes ».

**Je n'ai rien changé dans ta Live.** Pour essayer le 4B : Réglages → Le cerveau de Jarvis → Chef d'orchestre,
mets `qwen3.5:4b` comme cerveau **et pour chaque équipe qui est aujourd'hui sur `qwen2.5:7b`** (si une équipe
reste sur le 7B, Jarvis garde la grande carte pour la parole, puisque le 7B ne tient pas dans la petite). Pour
revenir : remets `qwen2.5:7b`. Si tu ne veux pas du 9B, `ollama rm qwen3.5:9b` libère ses 6,6 Go.

Résultats bruts : `tests/banc-cerveau/resultats/2026-12-23T*-cerveau-*.json` et `*-cartes-*.json`.

## Ce que tu dois essayer toi-même

Il faut d'abord la version de cette branche : ta Live installée (5.0.83) n'a pas ces corrections. Soit tu valides la
demande de fusion puis tu dis « publie », soit tu demandes à Claude de lancer la version d'essai sur le PC.

1. **Réglages sur le téléphone.** Ouvre Jarvis sur le téléphone, touche ⚙ en haut. Change un réglage simple (par
   exemple le temps d'écoute après une réponse), puis regarde sur le PC : il doit avoir changé. Vérifie qu'aucune
   clé, ni rien de « Sécurité », n'apparaît.
2. **La phrase qui lançait Spotify.** Dis : « Réfléchis bien, compare-moi deux alimentations de B ouates » (ou
   laisse la dictée se tromper toute seule). Attendu : **aucune musique**. Jarvis demande « Tu veux dire combien
   de watts ? ». Réponds « 1000 » : il passe la main à Qwen 4.
3. **Le doute.** Dis juste « On verra de Nekfeu ». Attendu : « Tu veux que je mette de la musique ? ». « Oui »
   lance le morceau. Puis dis « Mets du jazz » : ça doit partir tout de suite, sans question.
4. **Incompréhensible.** Dis « Euh… » ou des mots sans suite. Attendu : « Je n'ai pas compris, tu peux
   répéter ? ». Puis dis « Ferme les volets » : il doit répondre qu'il ne sait pas le faire, **pas** « je n'ai pas
   compris ».
5. **Comparer.** Dis : « Compare-moi deux alimentations de 1000 watts ». Attendu : deux modèles précis, des
   chiffres, les sources en bas, et aucun « va voir tel site ».
6. **Qwen 4 sur le téléphone.** Sur le téléphone : « Réfléchis bien, compare-moi deux alimentations de
   1000 watts ». Attendu : « Je passe la main à Qwen 4 », puis une petite ligne qui change toutes les 10 secondes
   (« Je charge Qwen 4… », « Qwen 4 réfléchit… »), puis la réponse en quelques minutes (2 à 4 d'habitude, plus si
   le PC est occupé). Refais-le en verrouillant le
   téléphone une minute, puis une autre fois en rechargeant la page : la réponse doit s'afficher quand même.
7. **Une carte graphique par modèle** (sur le PC). Réglages → Le cerveau de Jarvis → Chef d'orchestre → allume
   « Une carte graphique par modèle » → Enregistrer. Une ligne doit dire qui est sur quelle carte. Pose une
   question simple, puis une demande « réfléchis bien… », puis de nouveau une question simple : Jarvis doit
   répondre vite à la dernière, sans les 30 secondes d'attente d'aujourd'hui. Pour revenir en arrière : éteins
   l'interrupteur, Enregistrer.

**Ce que tu dois décider :**

- valider (ou non) la demande de fusion vers `main` ;
- allumer ou non « Une carte graphique par modèle » (je conseille oui, après l'essai n° 7) ;
- quel cerveau pour parler : rester sur le 7B, ou passer au Qwen 3.5 4B (point 7) ;
- garder ou supprimer le Qwen 3.5 9B téléchargé cette nuit (6,6 Go, je conseille de le supprimer) ;
- laisser ou faire effacer l'ancien fichier de résultats qui montre ta commune dans l'historique de GitHub (voir « À savoir » plus bas).

## Ce qui ne marche pas ou n'est pas fait

- **Rien n'a été essayé à la voix ni sur un vrai téléphone.** Tout est essayé par des programmes (dont deux essais
  avec le vrai Qwen 4), pas par une personne. La page des réglages du téléphone n'a jamais été vue sur un écran.
- **Whisper n'est pas sur la 2060** : dans Jarvis il tourne sur le processeur (voir point 6).
- **L'interrupteur « Une carte graphique par modèle » n'a pas été cliqué dans la vraie fenêtre.** Le programme qu'il déclenche a été essayé pour de vrai (deux serveurs lancés, vérifiés, arrêtés), mais une discussion entière de Jarvis qui passe par ces deux serveurs n'a été vérifiée que par des tests avec de faux serveurs.
- **Qwen 4 s'emballe parfois sur une grosse comparaison** (« compare les trois meilleures imprimantes 3D à moins de
  500 euros avant que j'achète ») : il enchaîne les recherches sans s'arrêter, et Jarvis le coupe par sécurité avec
  le message « Trop d'appels d'outils enchaînés ». Vu 2 à 4 fois sur 18 demandes lourdes dans les mesures du point 6
  (c'est la ligne « demandes en erreur » du tableau), jamais sur « compare-moi deux alimentations de 1000 watts ».
  Au banc les résultats d'Internet sont simulés et toujours les mêmes, ce qui le pousse à rechercher encore ; en vrai
  ce sera peut-être plus rare, mais **ce n'est pas corrigé**. Si ça t'arrive, redemande avec une demande plus
  précise (deux modèles, un budget).
- **Point 7, sur la 2060 :** le 9B n'y a fait qu'un seul passage, au premier banc de la nuit (il y est trop lent :
  10 jetons par seconde) ; le 7B y a été mesuré juste avant les deux derniers ajustements du programme (le 4B, lui,
  avec le programme final).
- **Les mesures du point 6 datent d'avant les derniers ajustements** (« pas compris », comparaison sans renvoi vers
  un site). Ces ajustements ne changent pas les vitesses ; je ne les ai pas refaites.
- **Les mesures ont été faites pendant que ta Live et Jarvis Test étaient ouverts**, et parfois pendant que je
  vérifiais du code : à quelques dixièmes de seconde près.
- **Ce que le banc rate encore, quel que soit le cerveau :** « on en est où niveau mémoire sur le PC » (il confond la mémoire du PC et la mémoire de Jarvis), et avec Qwen 4 « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX » (il répond sans se servir des outils attendus). Le détail par cerveau est au point 7.
- **Sur le téléphone, deux réglages n'ont pas de bouton équivalent sur le PC** (la « température » du modèle et le
  volume maximum de l'enceinte Spotify) : ils marchent, mais ne se voient que là.
- **Un titre dit tout seul ne lance plus la musique directement** (« On verra de Nekfeu » → question). C'est voulu,
  mais ça change une habitude.
- **« Je n'ai pas compris » coûte une petite question de plus au cerveau** (moins d'une seconde) : il ne le dit que
  s'il confirme qu'on ne peut vraiment pas deviner la demande. Sans ça, il le disait pour des demandes claires
  qu'il ne sait pas faire (« ferme les volets »).
- **J'ai téléchargé `qwen3.5:9b` (6,6 Go)** pour le point 7. Rien d'autre n'a été installé, rien n'a été supprimé.

## À savoir : ta commune était visible sur GitHub (pas à cause de ce chantier)

En vérifiant mes fichiers avant de les envoyer, j'ai vu que les fichiers de résultats du banc du cerveau contenaient
**le lieu de ton domicile tel qu'il est réglé dans Jarvis** : le nom de ta commune, sa région, et les coordonnées de
la commune (celles que donne le service météo : le centre de la commune, pas ton adresse). Le banc lit ce réglage
pour les questions de météo, et il le recopiait dans ses résultats sans que ce soit voulu.

- **Mes fichiers de cette nuit : nettoyés avant l'envoi.** Rien de nouveau n'est parti sur GitHub.
- **Le banc est corrigé** : il remplace maintenant le lieu par « Domicile » dans tout ce qu'il écrit (avec un test).
- **Un fichier du 21 décembre le contenait déjà**, et il est sur GitHub depuis ce jour-là
  (`tests/banc-cerveau/resultats/2026-12-21T09-15-05-7b-apres-missions.json`, branches `main`, `outils-qwen4`,
  `qwen4-cerveau`, et l'étiquette `v5.0.83`). **Ton dépôt est public.** Je l'ai nettoyé dans cette branche, mais
  l'ancienne version reste lisible dans l'historique de GitHub.
- **À toi de décider** : laisser comme ça (c'est le nom d'une commune, pas une adresse), ou faire effacer l'ancienne
  version de l'historique. Cette seconde option est une opération lourde (elle réécrit l'historique du dépôt et
  touche à l'étiquette de la version publiée) : je n'ai pas le droit de la faire seul, et je ne l'ai pas faite.
- J'avais aussi mis dans deux tests les numéros d'identification de tes deux cartes graphiques : remplacés par des
  numéros inventés avant l'envoi.

## Pour information

- **Dossier de travail.** J'ai travaillé dans une copie à part du dépôt (`C:\dev\Jarvis\.claude\worktrees\nom-de-la-copie`),
  pas dans `C:\dev\Jarvis-corrections` : l'outil m'interdisait de sortir de ma copie. Aucun de tes dossiers
  existants n'a changé de branche.
- **Tests dont l'attente a changé exprès** (`playIntent.test.ts`) : trois titres dits seuls (« On Verra de
  Nekfeu », « Get Lucky de Daft Punk », « Sur la route de Memphis ») donnaient « lancer Spotify » ; ils donnent
  maintenant « poser la question ».
- **Un test du banc était déjà rouge avant moi** (`notation.test.mjs`, l'outil de recherche interne n'était pas
  dans sa liste) : corrigé.
- Les fichiers figés (`__golden__`) n'ont pas été régénérés ; aucun réglage par défaut n'a gagné de clé.

## Rapport de vérification

```
RAPPORT DE VÉRIFICATION
Lancement : OK (npm run build : le cœur puis l'application se construisent sans erreur)
Types     : OK (npm run typecheck)
Style     : OK (npm run lint, 0 erreur)
Tests     : 4237/4249 réussis, 12 ignorés, 0 raté (cœur 3192 réussis, 1 ignoré ; bureau 1045 réussis, 11 ignorés, dont mes 2 essais réels qui ne tournent qu'à la demande) + les 16 tests du banc. Au premier passage, un test de vitesse de l'atelier 3D (cao.test.ts, sans rapport avec ce chantier) a dépassé sa limite de 10 millièmes de seconde (1,010 s pour 1 s) pendant que le PC était chargé ; relancé seul (5/5) puis avec toute la suite du bureau : vert. Après cette suite complète, seuls ont changé : le masquage du lieu dans le banc (hors de la suite, ses 16 tests sont verts), deux fichiers de test où des identifiants de cartes graphiques sont devenus inventés (relancés : 11/11 et 18/18), des fichiers de résultats et des documents ; types et style revérifiés ensuite.
Secrets   : OK pour les clés (aucune dans les fichiers modifiés ou ajoutés ; les seules correspondances du dépôt sont de fausses clés d'essai déjà là). Trouvé à cette étape : le lieu du domicile dans des fichiers de résultats du banc, retiré avant l'envoi (voir « À savoir » ci-dessus ; une ancienne version reste dans l'historique de GitHub)
Fichiers modifiés : 23 modifiés et 20 nouveaux depuis le premier envoi de la nuit. Cœur : agent/gpuSplit.ts (nouveau, avec son test), agent/orchestra.ts, orchestraTeams.ts, compareIntent.ts, corrections-22-dec.test.ts, settings.ts, settingsMap/fields.ts, index.ts. Bureau : main/ollamaSplit.ts (nouveau, avec ses tests), session.ts, index.ts, modelIdleRelease.ts, images/OllamaControl.ts, images/ImagesService.ts, shared/ipc.ts, preload/index.ts, OrchestraSettings.tsx, preview/bridge.ts, les tests correspondants et deux essais réels (ollamaSplit.sim.test.ts, phone/qwen4-telephone.sim.test.ts). Banc : banc.mjs, lieu.mjs (nouveau, avec son test), README.md, 10 fichiers de résultats, et le fichier de résultats du 21 décembre nettoyé de son lieu. Documents : CLAUDE.md, AGENTS-COORDINATION.md, RAPPORT-22-DEC.md. (Premier envoi de la nuit, commit 7bcf9c1 : points 1 à 5.)
Prêt à fusionner : OUI, pour une fusion que Dylan valide lui-même (rien n'est fusionné, rien n'est publié)
À corriger : rien de bloquant dans le code. Restent les limites listées plus haut (pas d'essai à la voix ni sur un vrai téléphone, Qwen 4 qui s'emballe parfois sur une grosse comparaison, Whisper toujours sur le processeur) et une décision de Dylan sur l'ancien fichier de résultats resté dans l'historique de GitHub.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

À essayer toi-même, à la voix : les sept essais de la partie « Ce que tu dois essayer toi-même » ci-dessus. Les
trois plus importants : la phrase « Réfléchis bien, compare-moi deux alimentations de B ouates » (aucune musique,
une question sur les watts) ; « Compare-moi deux alimentations de 1000 watts » (une vraie comparaison) ; et la même
demande avec « réfléchis bien » sur le téléphone (des nouvelles toutes les 10 secondes, puis la réponse).
