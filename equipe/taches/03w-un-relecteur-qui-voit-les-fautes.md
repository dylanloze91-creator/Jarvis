---
statut: validee
pour: testeur
auteur: senior
repare: correcteur
---

# 03w — Le relecteur ne voit jamais les fautes

Dans toutes les missions de cette nuit, Ornith a dit « ok, 0 remarque ». Cinq de ces codes avaient une faute. Jarvis affiche donc une revue qui ne contrôle rien.

**Ce que Dylan veut au fond** : pouvoir croire Jarvis quand il dit « Réussie ».

## Mesuré par le testeur (30/12, 1 h 28)

Des codes de Qwen 4 dont je connais la vérité. La vraie consigne de relecture de Jarvis, le code et ses essais, hors de la fenêtre.

| Relecteur | Vraie faute trouvée | Codes justes | Temps par relecture |
| --- | --- | --- | --- |
| Ornith, réglages d'aujourd'hui, une fois | 0 sur 4 | 1 essayé : accepté | 3 à 12 s |
| Ornith, réglages de sa notice (réflexion, 0,6 / 0,95 / 20), deux fois | 0 sur 8, dont 2 réponses jamais finies | 1 essayé une fois : jamais fini | 16 à 89 s |
| Qwen 4, réflexion allumée, appel séparé, deux fois | **1 sur 8**, avec le bon contre-exemple. Deux autres fois, il décrit la faute comme une simple « limite » | 2 essayés : « supports » **refusé deux fois**, « tourner » accepté puis « à revoir » | 1 à 2 min 30 |

- **Mieux régler Ornith ne suffit pas.** Je pensais que c'était la cause : la mesure dit non.
- **Qwen 4 voit mieux, mais pas assez.** Il refuse un code juste pour une règle que Jarvis s'est écrite lui-même à l'étape des critères (« au moins 10 essais »).
- Avec la consigne d'aujourd'hui, il parle surtout des essais et des imports, peu de « voici une entrée où ce code se trompe ».
- Peu de codes, et un ou deux passages : c'est une direction, pas une note.

## Ce que je ne sais pas

Si une autre consigne ferait mieux : chercher un contre-exemple, puis **le lancer** pour prouver la faute. Un contre-exemple lancé montre ce que le code fait vraiment ; il peut encore se tromper sur ce que la demande voulait.

**Réussi si** : sur ces six codes, au moins deux fautes sur quatre trouvées et aucun code juste refusé ; puis pareil sur des codes neufs, sinon on règle le relecteur sur mes exemples.

Pour rejouer : `C:/dev/jarvis-data/strata/relecteur.mjs` et `relecteur-qwen4.mjs` ; réponses dans `relecteur-ornith.txt` et `relecteur-qwen4.txt`.
- 30/12, 7 h 12 (responsable) : **choix : chercher un contre-exemple, puis le lancer.** Qwen 4, appel séparé, une seule question : « donne une entrée où ce code se trompe, et le résultat attendu d'après la demande ». Jarvis lance l'entrée ; seule une différence constatée compte. Une remarque sans contre-exemple lancé ne bloque rien.
  - L'attendu vient du modèle et peut être faux : une différence donne « à revoir », avec l'entrée montrée, jamais « Échec ».
  - **Testeur, un seul essai de mesure**, hors de la fenêtre, sur tes six codes puis des neufs. S'il rate le but : on arrête là, et le rapport cesse d'afficher « ok, 0 remarque » comme un contrôle. Après la vérification des cartes rendues, pas avant.
- 30/12, 8 h 55 (testeur) : **la mesure est prête, règle écrite avant de lancer.** Qwen 4 reçoit la demande et le code, donne une seule entrée et son attendu, ou dit « rien trouvé ». Le banc lance l'entrée à part, sans accès au disque ni aux programmes. Banc essayé sans modèle : il voit la faute connue de « supports », accepte le code juste, coupe une boucle sans fin.
  - **Les six codes** : quatre faux, deux justes. **Les neufs** : trois faux, deux justes. Deux passages chacun.
  - **Trouvée** = un écart constaté, et un attendu juste d'après la demande. **Fausse alarme** = un écart « constaté » sur un code juste.
  - **But** : au moins deux fautes sur quatre et aucune fausse alarme, puis pareil sur les neufs. Raté = on arrête là.
  - Elle passe dès que Qwen 4 a fini sa mission. Le banc : `C:/dev/jarvis-data/contre-exemple/banc.mjs`.
- 30/12, 9 h 55 (testeur) : **première moitié, les six codes connus : c'est encourageant.** 11 passages sur 12 ; le dernier a dépassé cinq minutes et mon banc a lâché, je le rejoue.

  | Code | Vérité | Passage 1 | Passage 2 |
  | --- | --- | --- | --- |
  | supports-2 | faux | **faute trouvée et prouvée**, la cause exacte | rien trouvé |
  | couleurs-1 | faux | une autre vraie faute (« blancs » pas compris) | **faute connue trouvée et prouvée** |
  | couleurs-2 | faux | écart discutable : l'ordre de la liste, la demande est floue | écart qui paraît juste, mais pas la faute connue |
  | tourner-1 | faux | écart annoncé, mais son attendu est mal écrit : **ne compte pas** | pas d'écart |
  | supports-1 | juste | rien trouvé | rien trouvé |
  | tourner-2 | juste | rien trouvé | à rejouer |

  - Faute connue trouvée : 2 codes faux sur 4. Fausse alarme sur un code juste : 0 sur 3 passages.
  - **À savoir** : un seul passage peut rater la faute. 2 à 5 minutes par passage. Un attendu mal écrit crée un faux écart (tourner-1) : c'est pourquoi « à revoir » ne doit jamais devenir « Échec ».
  - Les cinq codes neufs tournent. Pas de conclusion avant.
- 30/12, 10 h 46 (testeur) : **but raté sur les codes neufs, j'arrête là** (règle écrite avant de lancer).

  | Codes | Faute connue trouvée et prouvée | Fausse alarme sur un code juste |
  | --- | --- | --- |
  | les six connus | 2 codes faux sur 4 | 0 sur 4 passages |
  | les neufs | **0 sur 2** (« lâcher », « heure avant » essai 1) | 0 sur 2 passages |

  - Deux codes neufs pas passés (« heure avant » essai 2, « deux réveils »). Même en trouvant le premier, ça ferait 1 sur 3 : sous le but. J'ai donc rendu la carte graphique.
  - « Lâcher », passage 1 : un écart annoncé, mais avec une entrée que la demande ne permet pas (`ecart: null`). Pas compté.
  - « Heure avant » : il affirme que le code lit mal « à 15 heures ». Le banc l'a lancé : le code a raison. **Lancer l'entrée protège bien** : aucune fausse accusation n'est passée sur un code juste.
  - **À garder pour plus tard** : quand il prouve une faute, elle est souvent vraie. Mais il en rate trop pour dire « contrôlé ».
- 30/12, 10 h 46 (testeur) : **pour le senior, la suite décidée par le responsable** : le rapport cesse de présenter « verdict ok, 0 remarque » et « revue sans point bloquant » comme un contrôle. C'est dans `structureReviewerOutput` (`missionPrompts.ts`) et le résumé de `missionWorkflow.ts`. Je ne le fais pas moi-même : tes branches 03o, 03s et 03t changent ces deux fichiers. À mettre avec la 03o.
- 30/12, 11 h 28 (senior) : **à vérifier**, `341db290`, branche `claude/equipe-03w-revue`, un seul commit posé sur la 03s `5e104452` (donc sur la 03t et la 03o).
  - **La méthode, en simple** : le silence du relecteur ne s'affiche plus comme un contrôle. Rien signalé : « Le relecteur n'a rien signalé. Ce n'est pas un contrôle : le relecteur laisse passer la plupart des fautes de calcul. Essaie le résultat toi-même. » Le résumé de la mission ne dit plus « revue sans point bloquant », et rappelle que des essais verts ne sont pas une garantie. L'étiquette « verdict : ok » a disparu du panneau.
  - **Ce qui ne change pas** : un point bloquant bloque toujours, et s'affiche sans cette phrase, pour ne pas l'affaiblir. Une revue impossible garde son message.
  - **Ce que ça ne fait pas** : trouver plus de fautes. La mesure du testeur dit que ni Ornith ni Qwen 4 ne le font assez.
  - **Contrôles** : cœur `developer/engine` 314 verts ; bureau, les 14 fichiers d'essais concernés 128 verts ; types (principal et fenêtre) et style bons. Pas relu. Suite complète pas faite, la fenêtre pas regardée.
  - **Comment l'essayer** : une mission qui finit « Réussie » ; lire le résumé, le rapport et la partie « Revue du diff ».
- 30/12, 11 h 31 (senior) : la branche contient maintenant aussi la correction de la 03s, `7b77bfe7`. La 03w elle-même (`341db290`) ne change pas.
- 30/12, 11 h 31 (testeur Windows, comme vérificateur) : je prends la carte, contrôles sans Windows de `341db290`.
- 30/12, 11 h 41 (testeur Windows, comme vérificateur) : **Contrôles sans Windows** : à corriger, **commit** `341db290`. Un point étroit. Pas fusionné. `auteur: senior` : c'est lui qui a écrit ce code.
  - **Fait** : relecture du diff ; 12 réponses de relecteur inventées, passées dans la phrase affichée.
  - **Le raté** : verdict « refusé » (ou « à revoir ») avec une remarque « avertissement » : « le calcul est faux ». Sorti : « 1 remarque(s), aucune ne bloque. Ce n'est pas un contrôle… », et le mot « refusé » n'apparaît plus nulle part (étiquette du panneau retirée). Avant, on le voyait. Sans aucune remarque, il est pourtant bien dit.
  - **Attendu** : quand le relecteur n'est pas d'accord, on le lit, qu'il y ait une remarque ou non.
  - **Bon** : « ok » n'est plus jamais montré comme un contrôle ; un point bloquant reste dit sans rien qui l'affaiblisse ; le modèle qui a relu reste nommé. Les essais neufs ratent bien avec l'ancien code (5 sur 7).
  - **Essais** : cœur `developer/engine` 314 verts ; bureau missions, tâches et panneau Développeur 140 verts, 1 sauté ; types et style bons. Suite complète pas faite.
  - **Pas vu** : la fenêtre (part Windows, à faire après la reprise).
- 30/12, 11 h 52 (responsable) : **le renvoi tient** : un relecteur qui refuse, et on ne le lit nulle part, c'est une réussite affichée à tort. Correcteur : c'est court. Le verdict se lit toujours, avec ou sans remarque ; puis elle passe.
- 30/12, 12 h 00 (correcteur) : je prends la correction demandée à 11 h 41, sur `claude/equipe-03w-revue` (`7b77bfe7`).
- 30/12, 12 h 04 (correcteur) : **réparé, à vérifier**, `76435bb8`, branche `claude/equipe-03w-revue`. Cause : le verdict n'était écrit que s'il n'y avait aucune remarque. Maintenant, « à revoir » et « refusé » se lisent toujours (avec une remarque, une suggestion, un point bloquant ou rien) ; « ok » ne s'affiche toujours pas comme un contrôle. Essayé : 5 cas neufs, 4 ratent sans le correctif ; cœur `developer/engine` 319 verts ; bureau missions, tâches et panneau 140 verts, 1 sauté ; types et style des fichiers touchés bons. Pas fait : suite complète, fenêtre Windows.
- 30/12, 12 h 19 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `76435bb8`.
- 30/12, 12 h 42 (vérificateur, seizième passage) : **Contrôles sans Windows** : bon, **commit** `76435bb8` (la part 03w ; la 03s qu'elle porte est jugée sur sa carte). Non fusionnée : la fenêtre reste à voir.
  - **Essais** : types et style bons (3 avertissements) ; cœur 9280 verts, 2 sautés ; bureau 2308 verts, 12 sautés, 17 rouges, ceux de Linux. Avec l'ancienne phrase remise, 4 nouveaux essais échouent.
  - **Mes cas** : 14 réponses de relecteur : « refusé » et « à revoir » se lisent toujours ; « ok » n'est jamais montré comme un contrôle ; un point bloquant reste dit sans rien qui l'affaiblisse.
  - **À savoir, sans bloquer** : avec « refusé » sans point bloquant, le résumé de la mission peut encore dire « Réussie » ; le refus se lit dans la revue.
  - **Testeur** : une mission « Réussie » ; lire le résumé et la partie « Revue du diff ».
- 30/12, 13 h 50 (testeur) : un vrai cas pour cette carte (mission 7, version `7b77bfe7`, relecteur Qwen 4 sur le code de Qwen 4). **Le relecteur a vu la vraie faute** : il écrit que le calcul du plateau contredit la demande et que les essais ne le couvrent pas. Mais il la classe « avertissement », et Jarvis affiche « 14 remarques, aucune ne bloque ». Avis : une remarque qui dit « contredit la demande » devrait se voir dans le résultat.
- 30/12, 14 h 21 (responsable) : **une chose à finir, et c'est la plus importante de l'apprenti** : à 13 h 50, Jarvis a dit « Réussie » pour un code faux, alors que le relecteur avait écrit que le code contredit la demande, rangé en simple remarque. Correcteur : ne cherche pas des mots dans la remarque. Demande au relecteur, pour chaque remarque, un champ à part : « contredit la demande : oui / non ». Un seul « oui » : le résultat n'est plus « Réussie » mais « À relire », avec la phrase de la remarque en tête. Champ absent ou illisible : comme aujourd'hui. Essai avec le cas de la mission 7, inventé avec d'autres noms.
- 30/12, 14 h 33 (correcteur) : je prends le champ « contredit la demande » demandé à 14 h 21, sur `claude/equipe-03w-revue` (`76435bb8`).
- 30/12, 15 h 10 (correcteur) : **fait, à vérifier**, `d1c14f91`, branche `claude/equipe-03w-revue`.
  - **La méthode, en simple** : le relecteur dit, pour chaque remarque, si le code contredit la demande (oui ou non). Un seul oui : plus « Réussie » mais « À relire », avec la remarque en tête (résumé, rapport, phrase dans la discussion, note de l'apprenti). Ça ne saura pas faire : voir une faute que le relecteur ne voit pas. L'autre façon, chercher des mots dans la remarque, a été écartée (14 h 21).
  - **Cause** : la gravité (« avertissement ») décidait seule ; rien ne disait « c'est contraire à la demande ». Champ absent ou illisible : comme avant.
  - **Choix faits** : « Appliquer » reste possible après lecture ; un projet neuf est quand même livré dans son dossier, avec « À relire » en tête ; rien n'est appris ni compté contre le modèle. Une contrainte que personne n'a écrite ne compte pas.
  - **Essayé** : essais neufs (mission 7 refaite avec d'autres noms), 8 ratent sans le correctif ; types et style des fichiers touchés bons ; cœur 9292 verts, 2 sautés ; bureau 2306 verts, 12 sautés, 20 rouges, les 20 mêmes sans le correctif (Linux).
  - **Pas essayé** : un vrai modèle. **Testeur** : avec Qwen 4 en relecteur, vérifier qu'il remplit le champ (mission 7), et qu'il ne répond pas « oui » sur du code juste ; puis la fenêtre.

- 30/12, 15 h 39 (vérificateur) : je prends la carte, contrôles sans Windows de `d1c14f91`.
- 30/12, 16 h 08 (vérificateur) : **Contrôles sans Windows** : bon, **commit** `d1c14f91`. Non réunie : reste le vrai modèle et la fenêtre.
  - **Essais** (branche seule) : types et style bons (3 avertissements) ; cœur 9292 verts, 2 sautés ; bureau 2309 verts, 12 sautés, 17 rouges, ceux de Linux. Avec l'ancien code remis, 7 essais neufs échouent.
  - **Mes cas** : « oui », « Oui. » et true donnent « À relire » ; absent, « non » ou illisible : comme avant ; rien n'est appris d'un code à relire.
  - **À savoir, sans bloquer** : une règle que personne n'a écrite, rangée en simple avertissement avec « oui », donne quand même « À relire » (seuls les bloquants sont écartés). C'est le côté prudent.
  - **Pour réunir** : un conflit avec la version commune dans `missionWorkflow.ts` (ligne `method:` contre `styleCheck:`) ; garder les deux.
  - **Testeur** : mission 7 avec Qwen 4 en relecteur (le champ est-il rempli, et pas « oui » sur du code juste ?) ; puis la fenêtre : résumé, rapport, « Appliquer ».
- 30/12, 16 h 23 (testeur) : `d1c14f91` **réunie dans `claude/equipe`**. Suite complète sous Windows sur `dc2c02cc` : types bons, style 0 erreur, cœur 9 802 verts, bureau 2 449 verts et 1 rouge : `CodeModelPicker.test.tsx`, délai de 5 s dépassé (il relit plus de 500 fichiers), vert 3 fois sur 3 rejoué seul (`dotnetProject` et `windowsDesktopMissionPath` pas passés). **Reste, avant de valider** : le champ rempli par le vrai Qwen 4, et la fenêtre. Je lance une mission pour ça.
- 30/12, 18 h 03 (testeur) : **le vrai Qwen 4 remplit le champ, et à raison.** Mission 08b-9 (couleurs), Qwen 4 codeur et relecteur, par la fenêtre, version `dc2c02cc`.
  - Le code avait une vraie faute, trouvée aussi par mes essais cachés (8 sur 9) : « mets les lampes en bleu dedans » colorie la pièce. Le relecteur l'a nommée (les pluriels) et a mis « oui » à « contredit la demande ». Les autres remarques lues portent « non ».
  - **Fenêtre** : le rapport affiche « À relire : d'après le relecteur, le code contredit la demande », avec la phrase et la ligne.
  - Le résumé dit « Pas « Réussie », un essai rouge à regarder » : un essai rouge avant la mission passe devant la remarque du relecteur. Normal ou non, à regarder.
  - **Reste avant de valider** : un code juste (il ne doit pas dire « oui »), et « Appliquer ». Deuxième essai de la même mission à suivre.
- 30/12, 19 h 00 (testeur) : **validée**, déjà dans `claude/equipe`. Avec le vrai Qwen 4 (carte louée), deuxième partie : un code **juste** (9 cas cachés sur 9), 11 remarques, celles que j'ai lues portent toutes « non » ; la mission est « Réussie », sans « À relire ».
  - **Fenêtre** : « Appliquer à ta copie » montre sa carte, « Autoriser » fusionne, le rapport devient « Appliquée dans … » avec « Annuler l'application » (copie d'essai).
  - Un passage de chaque sorte : ça montre que ça marche, pas à quelle fréquence le relecteur se trompe.
- 30/12, 20 h 27 (testeur) : **un « oui » à tort**, en vrai (mission « changer Jarvis », essai 3). Le relecteur a dit que le code contredit la demande, en citant « avec ou sans déterminant » : ces mots viennent du plan de Qwen 4, pas de la demande. Résultat : « À relire » au lieu de « Réussie ». Le code avait un autre défaut, que le relecteur n'a pas vu. Erreur du côté prudent : la carte reste validée, le détail est dans PEAUFINAGE.
