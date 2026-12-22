# Rapport du 21 décembre 2026 : outils 3D et mode « exemples » branchés

Branche **`outils-qwen4`**, envoyée sur GitHub. Rien n'a été fait sur `main`, rien n'a été publié, rien n'a été envoyé à l'imprimante. Missions : `MISSIONS-21-DEC-OUTILS.md`.

(Ce rapport s'appelle `RAPPORT-21-DEC-OUTILS.md` et non `RAPPORT-21-DEC.md` : ce nom était déjà pris par le rapport de l'autre agent, que ma branche contient maintenant.)

## En bref

- **Les cinq décisions sont faites et testées.** Tous les tests passent : 3 095 du cœur, 962 de l'application, 31 du moteur de dessin, ainsi que la vérification du code.
- **Essayé avec le vrai Qwen 4 :** sur les 10 demandes de pièces, il dessine la bonne pièce du premier coup 9 fois ; la dixième fois il s'arrête pour te poser une question avant de dessiner (une paroi de 0,5 mm, trop fine). Il lui faut 15 à 40 secondes par pièce.
- **L'atelier que tu as déjà reste en place**, comme tu l'as demandé : il garde ses pièces et l'envoi à l'imprimante. Qwen 4 prend ce que l'atelier ne sait pas faire.
- **Pour l'avoir dans ta version Live**, il faut fusionner sur `main` : j'ai ouvert une demande de fusion, **c'est à toi de la valider** (voir la fin).

## 1. Qui dessine quoi

J'ai suivi ta réponse : un mélange des deux, l'atelier actuel amélioré par les nouveaux outils.

| Tu demandes | Qui répond |
| --- | --- |
| Une pièce que l'atelier connaît : boîte, boîte avec couvercle, bac à compartiments, entretoise, équerre, crochet, boîtier Raspberry… | **L'atelier**, tout de suite, sans modèle, comme aujourd'hui. |
| « imprime-la », et tout ce qui touche à l'imprimante | **L'atelier**, comme aujourd'hui. |
| Ce que l'atelier n'a pas : queue d'aronde, attache mâle / femelle, patte de fixation, inserts, nervure, rainure, téton, platine, clip | **Qwen 4**, avec les nouveaux outils 3D. |
| Une pièce que l'atelier ne connaît pas (« un carter pour le moteur du rover ») | **Qwen 4**. Avant, l'atelier répondait « je ne sais pas encore dessiner ça ». |
| Une retouche sur une pièce dessinée par Qwen 4 (« fais-la plus large de 10 », « rajoute un trou », « annule ») | **Qwen 4**, qui a gardé la pièce. |

Quand Qwen 4 prend une pièce, Jarvis le dit tout de suite : **« Je passe la main à Qwen 4 pour dessiner ta pièce : elle arrive, ça peut prendre une à deux minutes. »**

Un défaut corrigé au passage : « une attache… comme sur les bacs du rover » était prise par l'atelier pour un bac à compartiments. Elle va maintenant à Qwen 4.

Si Qwen 4 n'est pas installé, si FreeCAD n'est pas là, ou si l'interrupteur est éteint, l'atelier reprend tout, exactement comme avant.

## 2. Les deux interrupteurs

Réglages → Chef d'orchestre :

- **« Outils 3D »** : allumé par défaut. Éteint : seulement l'atelier, comme avant.
- **« Mode « exemples » »** : allumé par défaut. Éteint : les consignes d'avant.

J'en ai mis deux plutôt qu'un seul, pour que tu puisses couper l'un sans l'autre si l'un des deux te gêne. Chacun se coupe en un clic.

## 3. Le 7B parle, Qwen 4 dessine

- Le 7B reste le cerveau. Pour une pièce, il passe la main à Qwen 4 (la « tête » mise en place par l'autre agent) et l'annonce.
- Qwen 4 reçoit les 13 outils 3D et un mode d'emploi court.
- **Le mode « exemples » sert au 7B** : à chaque demande, l'équipe qui répond reçoit quelques phrases proches du recueil, dites à ta façon, avec ce qu'il fallait faire. Elle ne voit que des exemples qui utilisent ses propres outils, et jamais un outil qui n'existe pas encore.

## 4. PETG par défaut

- Sans précision, la pièce est en PETG.
- En ASA ou en PA-CF, Jarvis prévient : « Attention : le jeu des emboîtements n'est pas vérifié en ASA (valeurs recopiées du PETG). Imprime une éprouvette avant de compter sur cet emboîtement. »
- Vérifié avec le vrai Qwen 4 : il a répété l'avertissement dans sa réponse.

## 5. Les outils d'imprimante

Non créés, comme décidé. Les phrases du recueil qui en parlent ne sont jamais montrées au modèle.

## L'essai avec le vrai Qwen 4

Les 10 demandes de la nuit dernière, cette fois avec le vrai modèle et le vrai moteur de dessin (FreeCAD).

| Demande | Résultat |
| --- | --- |
| Boîte 120 × 80 × 40 avec couvercle | Bonne pièce, vérifiée et préparée pour l'impression (41 s) |
| Entretoise de 12 pour du M4 | Bonne pièce (25 s) |
| Équerre 50 × 50, 25 de large, trous de 4 | Bonne pièce (16 s) |
| Attache mâle / femelle en ASA | Bonne pièce, avec l'avertissement ASA (30 s) |
| Support de caméra 60 × 45 avec rebord | Bonne pièce (28 s) |
| Platine 100 × 60 × 8, quatre inserts M3 | Bonne pièce (35 s) |
| Boîte 90 × 60 × 35 avec deux pattes de fixation | Bonne pièce, vérifiée (39 s) |
| Bloc 40 × 30 × 20 avec un téton | Bonne pièce (15 s) |
| Petite boîte avec parois de 0,5 | Pas de pièce : il s'arrête et propose 0,8 ou 1,2 mm (26 s) |
| Attache avec un jeu de 0,1 | Refusée par le moteur ; il l'explique et propose 0,3, sans tricher (18 s) |

**Ce que cet essai a appris.** Au premier passage, Qwen 4 n'avait que 5 bonnes pièces sur 10 : il devinait les noms des dimensions (« diametre_trou » au lieu de « diametre »), se faisait corriger par le moteur et perdait du temps, jusqu'à abandonner sur l'équerre. Je lui ai donné les noms exacts dans son mode d'emploi : 9 sur 10, presque toujours en un seul appel. Un essai automatique vérifie maintenant que ce mode d'emploi suit le moteur.

À savoir : ces temps sont mesurés avec Qwen 4 déjà chargé. Son premier chargement prend environ 1 min 40 (mesuré par l'autre agent).

## Ce que tu dois essayer à la voix

Après la fusion et l'installation de la Live :

1. **« Fais-moi une boîte de 120 par 80 avec un couvercle »** → l'atelier répond tout de suite, comme avant.
2. **« Je voudrais une attache mâle femelle en queue d'aronde, comme sur les bacs du rover »** → Jarvis annonce qu'il passe la main à Qwen 4, puis la pièce arrive.
3. Juste après : **« Fais-la plus large de 10 »**, puis **« annule »** → c'est Qwen 4 qui retouche la même pièce.
4. **« Rajoute une patte de fixation sur le côté »** → la patte est ajoutée.
5. **« Une platine de 100 par 60 en 8 d'épais avec quatre inserts M3 aux coins »**.
6. **« Refais l'attache avec un jeu de 0,1 »** → il doit refuser et proposer 0,3.
7. **« Passe-la en ASA »** → il doit te prévenir que le jeu n'est pas vérifié.
8. **« C'est bon, prépare-la pour l'impression »** → il donne la durée, les grammes et le dossier des fichiers.
9. **« Modélise-moi un carter pour le moteur du rover »** → il doit te poser une question ou proposer la pièce de base la plus proche, sans inventer.
10. Éteins l'interrupteur « Outils 3D » et redis la phrase 2 : l'atelier doit répondre comme avant.

Dis-moi surtout : est-ce que les nombres dictés sont bien compris, et est-ce que l'attente te paraît acceptable.

## Ce qui n'est pas fait, et les limites

- **Rien n'a été essayé dans la vraie fenêtre de Jarvis ni à la voix.** L'essai avec Qwen 4 passe par les mêmes consignes et les mêmes outils que l'appli, mais pas par le micro, ni par le 7B qui choisit l'équipe.
- **Qwen 4 ne finalise pas toujours tout seul** : souvent il dessine la pièce puis te demande si tu veux la préparer pour l'impression. C'est voulu (le tranchage prend du temps), dis-moi si tu préfères qu'il le fasse d'office.
- **Les pièces de Qwen 4 ne partent pas à l'imprimante par Jarvis** : il te donne le dossier (STL, STEP, fichier tranché). L'envoi à l'imprimante reste réservé aux pièces de l'atelier, puisque les outils d'imprimante ne sont pas décidés.
- **Les pièces de Qwen 4 ne s'affichent pas en 3D dans la discussion** comme celles de l'atelier : il les décrit en texte. À faire dans une prochaine étape si tu le veux.
- **Aucune pièce n'a été imprimée.** Le jeu du couvercle (0,3 mm) reste déduit, à vérifier sur une vraie boîte.
- **Le mode « exemples » n'a pas été mesuré avec le vrai 7B** (est-ce qu'il répond mieux avec que sans ?). C'est une mesure à faire au banc de l'autre agent.
- **L'installateur complet n'a pas été construit ici.** J'ai construit le dossier du programme et vérifié que le moteur, les réglages et les phrases y sont, et que le moteur démarre depuis là. La construction complète s'arrête sur cette copie à une étape sans rapport avec mon travail : le téléchargement d'une voix Piper dont l'empreinte ne correspond plus à celle attendue. À regarder avant de publier.

## Ce que tu dois faire

1. **Valider la demande de fusion** de `outils-qwen4` vers `main` (lien dans le message de fin). Elle contient aussi le travail de l'autre agent (`qwen4-cerveau`) : tu peux valider celle-ci seule, ou la sienne d'abord puis celle-ci.
2. Dire « publie » pour que la Live soit construite et installée. Je ne fusionne pas et je ne publie pas sans toi.

## Rapport de vérification

| Contrôle | Résultat |
| --- | --- |
| Types (`npm run typecheck`) | OK |
| Style (`npm run lint`) | OK |
| Tests du cœur | 3 095 réussis, 0 échec |
| Tests de l'application | 962 réussis, 0 échec |
| Tests du moteur de dessin (FreeCAD réel) | 31 réussis |
| Dix demandes avec le vrai Qwen 4 et le vrai moteur | 9 bonnes pièces, 1 question posée avant de dessiner |
| Dossier du programme construit | moteur, réglages et phrases présents ; le moteur démarre depuis ce dossier |

**Testé en vrai : PAS FAIT** pour la fenêtre de Jarvis, la voix et l'impression. **FAIT** pour Qwen 4 et le moteur de dessin, hors de la fenêtre.

## Publication (21 décembre, au soir)

Sur ton « publie », la version **5.0.83** est publiée depuis la branche `outils-qwen4`. `main` n'a pas été touché : la demande de fusion n° 3 reste à valider.

- **Voix Piper** : l'installateur ne se construisait plus parce que la voix française a été remplacée sur Hugging Face sous le même nom. Jarvis télécharge maintenant la version exacte d'avant : même voix qu'aujourd'hui.
- **Le numéro 5.0.82 est sauté** : il appartient à un autre correctif (atelier, libération des modèles) jamais publié, qui n'est pas dans cette version.
- **Pour l'avoir** : quitte Jarvis et rouvre-le deux fois (il télécharge la mise à jour, puis l'installe en se fermant).

## Version 5.0.84 préparée (21 décembre, au soir) : la 5.0.82 est dedans

À ta demande, le correctif 5.0.82 est ajouté à la version publiée. **Pas encore publiée** : dis « publie ».

- **Ce que ça ajoute** : Jarvis rend la carte graphique après dix minutes sans usage et à sa fermeture (Qwen 4 compris) ; l'atelier comprend mieux plusieurs phrases ratées en 5.0.81 ; « où est le fichier STL » ouvre le dossier ; une demande de modélisation ne part plus à l'équipe Code ni aux images.
- **Partage avec Qwen 4** : un objet que l'atelier ne connaît pas mais qui ressemble à une forme simple (« une tour de 5 cm ») reste à l'atelier, qui propose sa forme. S'il n'a rien d'approchant (« un carter pour le moteur »), c'est Qwen 4 qui dessine.
- **Vérifié** : tous les tests passent (3 127 du cœur, 976 de l'application). L'installateur de la 5.0.84 n'est pas encore construit, et rien n'a été essayé dans la fenêtre.
