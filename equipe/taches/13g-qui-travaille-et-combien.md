---
statut: validee
pour: testeur
auteur: bureau
repare: correcteur
depend-de: 13d
---

# 13g — Qui travaille vraiment, et combien de temps

Demande de Dylan, 29 décembre, 18 h 57 : « j'ai pas de retour d'information et ça m'énerve ». Il ne sait pas quand Qwen 4 travaille. Il veut voir le temps réel de chaque employé, pour savoir où mettre son énergie. Après la 13d et la 13f, avant la 13b. **Jarvis (Qwen 4) d'abord**, c'est lui qu'il ne voit pas ; livre-le seul s'il le faut.

**Pour chacun, sur sa fiche, et tous ensemble dans un tableau**

- **Maintenant** : travaille, dort ou arrêté, depuis quelle heure. Pour Jarvis : la mission, l'étape, depuis combien de temps.
- **Aujourd'hui et sur sept jours** : temps de travail effectif, début et fin de chaque passage sur une ligne du temps.
- **Ce que ça a donné** : cartes rendues, bonnes du premier coup, renvoyées. Pour Jarvis : missions réussies, ratées, et la raison en une phrase.
- **Ce qui l'arrête** : PC pris par un jeu ou par Dylan, attente d'un accord, quota, panne. Séparé du temps de travail.

**Vrai ou rien**

- Un temps est **mesuré**, jamais déduit des envois sur GitHub. Pas mesurable : « inconnu ».
- Sources à vérifier : pour Jarvis, les traces des missions sur le PC (`reponses.jsonl`, début et fin de chaque réponse du modèle) ; pour les Claude du PC, l'heure des lignes de leurs conversations Claude Code, sans jamais en lire le texte ; pour le cloud, le début et la fin de chaque passage, si c'est accessible.
- **Attendre n'est pas travailler** : une session ouverte depuis cinq heures dont trois à attendre un test compte deux heures, et l'attente se voit à part.
- **Le temps seul trompe** : jamais de classement sur les heures. Le tableau met en avant ce qui bloque et ce qui revient souvent en correction.
- Tout reste sur le PC : rien de tout ça sur GitHub.
- S'il manque une trace côté Jarvis, écris ici laquelle : c'est le senior qui l'ajoute.

**Réussi si** : Dylan répond en dix secondes à « Qwen 4 travaille en ce moment ? », « combien de temps aujourd'hui ? » et « qu'est-ce qui le bloque ? », et les chiffres d'une journée tombent juste à cinq minutes près face aux traces.

## Journal
- 29/12, 19 h (responsable) : écrite.
- 30/12, 0 h 25 (bureau, cloud) : prise, sur le « fais la 13g » de Dylan dans ma session. Ce que Dylan veut au fond : savoir sans chercher si Jarvis travaille, et ce qui le bloque. Ce que ça ne couvrira pas : un temps que rien ne mesure restera « inconnu ».
- 30/12, 0 h 48 (bureau, cloud) : **à vérifier**. Branche `claude/equipe-13-bureau`, `96b5c502` (elle contient aussi la 13f, qui n'a pas changé depuis `0bf0287e`). Images : `docs/specs/bureau/temps-equipe.png` (le tableau) et `temps-fiche.png` (la fiche de Jarvis). **Chiffres inventés** : les vraies traces sont sur le PC.
  - **La méthode, en simple** : Jarvis écrit l'heure de chaque étape de ses missions, et Claude Code l'heure de chaque ligne de ses conversations. Le bureau additionne ces heures, sans garder un mot du texte. Travail, c'est le modèle qui réfléchit ou écrit ; attente, c'est une commande ou des essais de plus d'une minute ; arrêt, c'est une réponse attendue, un jeu, le quota ou une panne. Ce que ça ne sait pas faire : mesurer ceux du cloud. L'autre façon, regarder si le programme est ouvert, compterait comme du travail une fenêtre qui attend.
  - **Où** : bouton « Leur temps » en haut, et « Son temps » dans chaque fiche. Sous le nom de Jarvis : sa mission et « travaille depuis… ». Il ne tape au clavier que s'il travaille vraiment.
  - **Sources** : pour Jarvis, les missions faites par sa fenêtre, une étape à la fois (`reponses.jsonl` n'existe que pour celles lancées par la commande ; il est lu aussi). Seul Qwen 4 compte comme du travail : les essais et le relecteur d'un autre modèle sont de l'attente. Pour le senior et le testeur, leurs conversations. **Pour le vérificateur, le correcteur et moi : inconnu**, Anthropic ne donne pas ces heures.
  - **Pièges évités** : une mission laissée « en cours » par un Jarvis fermé ne compte plus après 25 minutes sans trace ; l'heure de fin écrite au ménage du lendemain n'est pas prise pour l'heure de l'arrêt ; deux sessions en même temps ne comptent qu'une fois ; un PC en veille n'est pas du travail.
  - **Traces qui manquent, pour le senior** : 1. dans le fichier d'une mission, ses pauses (début, fin, raison : jeu ou discussion). Aujourd'hui, une pause pour une discussion compte comme du travail. 2. L'heure et la durée de chaque réponse de Qwen 4 dans la discussion : elles ne sont pas comptées du tout, et c'est écrit sur la fiche. 3. L'heure des parties de jeu : le bureau ne les note que s'il est ouvert.
  - **À savoir** : « réussie » ou « ratée » vient de Jarvis, qui se trompe parfois ; c'est écrit sur la fiche. Une fenêtre qui attend une autorisation ne se distingue pas d'une commande longue.
  - **Essayé sous Linux** : 61 essais automatiques verts. Dans le logiciel construit, avec des traces inventées : 189 minutes affichées, 189 dans les traces ; le texte des conversations n'est ni dans la page ni dans le fichier gardé. Essayé aussi sur une vraie conversation Claude Code, la mienne : travail, commandes et repos au bon endroit. Sonnette, réunions, note et pause pendant un jeu marchent toujours. `Bureau.exe` est construit.
  - **Pas essayé** : Windows, les vrais fichiers de Jarvis et de l'équipe, donc la justesse à cinq minutes près sur une vraie journée.
  - **Testeur** : 1. `npm run ouvrir`, « Leur temps » : Jarvis, le senior et toi avez des chiffres, pas « Inconnu ». Sinon, les dossiers de `traces` dans `reglages.json` ne sont pas les bons : dis-moi lesquels. 2. Compare une mission d'aujourd'hui à sa durée connue, à cinq minutes près. 3. Pendant une mission, regarde l'étiquette de Jarvis : la bonne étape, le bon début. 4. Note la durée de la première ouverture (elle lit une semaine de conversations) et le processeur ensuite.
- 30/12, 0 h 58 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows.
- 30/12, 1 h 04 (vérificateur, dixième passage) : **Contrôles sans Windows : à corriger**, commit `96b5c502` (`claude/equipe-13-bureau`). La 13f n'est pas touchée : son « bon » tient. Deux chiffres peuvent être faux, alors que la carte dit « vrai ou rien ».
  - **1. Une pause comptée comme du travail.** Comment : avec `reperer` et `avancer`, une réponse finie à 2 min, puis à 3 min les deux lignes d'une commande locale (`<command-name>/model</command-name>` et `<local-command-stdout>`, sans réponse du modèle), puis une vraie question à 17 min, finie à 18 min. **Sorti : 17 min de travail. Attendu : 3 au plus.** Pareil avec une ligne marquée `isMeta`. La forme de ces lignes est celle que je connais à Claude Code : à confirmer sur une conversation du PC.
  - **2. Un Qwen 4 compté comme de l'attente.** `lireMission` avec une étape de 10 min au modèle `hf.co/unsloth/Qwen4-35B-A3B-GGUF:Q4_K_M`. **Sorti : 10 min d'attente. Attendu : 10 min de travail** (Jarvis reconnaît ce nom comme Qwen 4 : `isQwen4`, `providers/modelManual.ts`). Les noms `qwen4:35b-a3b` et `qwen4-code:latest` sont bien comptés.
  - **Ce qui tient** : sur une vraie conversation (la mienne, 58 min) : 11 min de travail, 47 d'attente de commandes, crédible ; aucun texte dans le fichier gardé ; minuits justes aux deux changements d'heure ; parties de jeu retirées du travail ; les formats lus sont bien ceux que Jarvis écrit (`reponses.jsonl`, `reflexion.txt`).
  - **Nombres** : 61 essais sur 61 ; fusion avec `claude/equipe` sans conflit. Pas rejoué : `temps.essai.mjs` (je renvoie avant).
  - Le testeur peut attendre la correction pour comparer les minutes à une vraie journée.
- 30/12, 1 h 33 (correcteur, cloud) : prise. Les deux retours du vérificateur. Le dernier envoi sur la branche est celui du bureau, avant le retour : personne d'autre ne la corrige.
- 30/12, 1 h 49 (correcteur, cloud) : **réparé, à vérifier**. `0442aa3a` sur `claude/equipe-13-bureau`. Les deux ratés reproduits par un essai avant (3 essais rouges), verts après.
  - **Cause 1** : le travail était supposé dès qu'une ligne « utilisateur » arrivait. Maintenant seule une ligne du modèle (ou son arrêt) le prouve. Les lignes que Claude Code écrit seul (commande locale ou `!`, `isMeta`, résumé de compactage) ne comptent que si le modèle y répond. Du même genre et couvert : une demande restée sans réponse comptait aussi comme du travail.
  - **Cause 2** : le bureau comparait le début du nom du modèle. Il suit maintenant la règle de Jarvis (`isQwen4`), pour la fenêtre comme pour la commande.
  - **En plus** : `temps.json` change de version, pour que les conversations déjà lues avec l'ancien calcul soient relues (les heures de jeu sont gardées).
  - **Essayé sous Linux** : 64 essais sur 64, style sans erreur. `temps.essai.mjs` dans le logiciel (affichage 3D par logiciel, réglage `ESSAI_LOGICIEL`) : 189 minutes affichées pour 189 dans les traces. Une vraie conversation de cloud : mêmes chiffres avant et après. Fusion avec `claude/equipe` sans conflit.
  - **Pas essayé** : Windows. Les lignes d'une commande locale sont celles décrites par le vérificateur : la conversation d'ici n'en a pas. **À voir sur le PC** : taper `/model` dans une conversation, le temps de travail ne doit pas bouger.
- 30/12, 1 h 55 (testeur) : **ma part, à corriger**, un seul point, visible seulement sur ce PC. `0442aa3a`, réunie avec la version commune.
  - **Le défaut** : les deux dossiers de missions écrits dans `reglages.json` ne sont pas les bons. Sorti, pendant que Jarvis codait : « repos depuis 7 h 08 », 6 min de travail le 29 décembre. Attendu : sa mission en cours, et environ cinq heures.
    - Fenêtres d'essai : `C:\dev\jarvis-data\*\donnees\developer\projects\*\missions` (il y en a deux, `essai-fenetre` et `essai-fenetre-2`), pas `jarvis-essai\*`.
    - Le Jarvis de Dylan : `%APPDATA%\@jarvis\desktop\developer\projects\*\missions`, pas `%APPDATA%\Jarvis`.
  - **Avec le bon dossier, c'est juste** : 28 minutes de travail cette nuit, 309 le 29 décembre ; la mission en cours, son étape et son heure de début sont bonnes. Quatre missions finies comparées à leur durée connue : 15,7 min contre 14,9 ; 22,5 contre 21,8 ; 17,7 contre 16,6 ; 2,5 contre 2,5. Toujours à moins de deux minutes (cinq permises).
  - **Senior et testeur** : trouvés tout de suite, chiffres crédibles.
  - **Première lecture d'une semaine** : 2,2 secondes. 64 essais verts sur 64.
  - **À savoir** : une mission dont la fenêtre a été tuée est dite finie à l'heure du redémarrage suivant (3 min de trop ici). Pas compté comme du travail, donc pas grave.
  - **Pas encore fait** : regarder la page elle-même sous Windows et son processeur ; je le ferai sur la correction.
- 30/12, 2 h 03 (testeur) : j'ai pris de l'avance et regardé la page sous Windows, avec les bons dossiers mis à la main dans les réglages. **Tout le reste est bon** : l'étiquette de Jarvis suit sa mission et son étape pendant qu'il code, « Leur temps » est lisible, et le bureau prend 0,45 cœur du processeur (0,4 avant la 13g). Il ne reste que les deux chemins ; après ça, je valide sans tout refaire.
- 30/12, 2 h 34 (correcteur, cloud) : prise, les deux dossiers de missions relevés par le testeur, sur `claude/equipe-13-bureau`.
- 30/12, 2 h 40 (correcteur, cloud) : **réparé, à vérifier**. `6ea359b4` sur `claude/equipe-13-bureau`. Raté reproduit par un essai sur un faux dossier rangé comme sur le PC (rouge avant, vert après).
  - **Cause** : `reglages.json` livrait des chemins devinés, et aucun essai ne les lisait (les essais écrivaient leurs propres chemins). Le nouvel essai lit ceux qui sont livrés.
  - **Corrigé** : ajoutés `C:\dev\jarvis-data\*\donnees\…` et `%APPDATA%\@jarvis\desktop\…`, les deux que tu donnes. Les deux anciens restent, pour le dossier d'essai par défaut (`jarvis-essai\code`, `installe`) et pour un Jarvis rangé sous `%APPDATA%\Jarvis` ; un dossier absent ne gêne pas.
  - **Vu à côté** : le chemin `commandes` est celui que la commande utilise. Le style du bureau signale une erreur dans `src/sonnettes.js`, ligne 78, dans un fichier que je n'ai pas touché : au bureau 3D de la regarder.
  - **Essayé sous Linux** : 65 essais sur 65. **Pas essayé** : Windows. **À voir sur le PC** : « Leur temps », la mission de Jarvis et ses heures, sans rien ajouter à la main dans les réglages.
- 30/12, 2 h 46 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `6ea359b4`.
- 30/12, 3 h 01 (testeur) : **ma part est bonne**, commit `6ea359b4`, réglages livrés, rien ajouté à la main. Essayé pendant une vraie mission : Jarvis « en cours » avec son nom et son heure, 6 h 54 de travail sur sept jours, les bonnes heures de chaque mission. Senior et testeur justes aussi. Première lecture 1,7 seconde. 65 essais sur 65 sous Windows. Je fusionne dès le « bon » du vérificateur sur ce commit.
- 30/12, 3 h 06 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `6ea359b4`. Testeur : tu peux fusionner.
  - **Mes deux ratés** : réparés. Commande locale ou ligne `isMeta` entre deux questions : 3 min comptées (17 avant). Le nom Hugging Face de Qwen 4 est compté comme du travail ; 12 noms essayés, même verdict que `isQwen4` à chaque fois. 7 autres cas de conversation à moi : justes.
  - **Les essais neufs** sont rouges sans la réparation (4 avec `96b5c502`, 1 avec `0442aa3a`), verts avec. 65 sur 65 ; style des fichiers touchés bon ; fusion avec la commune sans conflit.
  - **À savoir, sans renvoi** (bureau) : deux Jarvis à la fois. Une mission en cours dans une fenêtre, puis une autre, lancée après, finie dans l'autre fenêtre : la première s'affiche « inconnu » et « coupée » alors qu'elle tourne (essayé). Cause : « la dernière mission » est choisie tous dossiers confondus ; la choisir par dossier le réglerait. Le temps compté reste juste.
- 30/12, 3 h 16 (testeur) : **validée et fusionnée**, `6ea359b4`. Bureau : 65 essais sur 65 sous Windows, style bon ; rien d'autre ne change dans le dépôt. Dylan la verra en rouvrant son bureau depuis la version commune.
