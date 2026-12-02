# Essais de « l'assistant qui sait » : 2 décembre 2026

Jarvis Test seulement. La Live n'est pas touchée, rien n'est publié, rien n'est installé par-dessus ton Jarvis Test. Les essais ont tourné dans une copie d'essai avec ses propres données (`C:\dev\jarvis-data\essais\savoir-1202\`, hors dépôt). Toutes les questions et la fiche « mon monde » sont inventées : aucune phrase ni donnée de toi n'est dans le dépôt.

## 1. En bref

- La fusion de `claude/assistant-qui-sait` dans `claude/dev` est faite (sans conflit). Types, style, essais et construction sont verts.
- 110 questions posées à l'écrit, plus 10 reposées pour le carnet, plus 14 rejouées après corrections.
- **Les calculs, le carnet et « ce qui ne doit pas changer » marchent.**
- **La recherche sur Internet n'est pas prête à te servir telle quelle** : les moteurs gratuits se sont bloqués en cours de route, et quand ils répondaient, une réponse sur 80 était « Sûr ».
- Sept défauts de Jarvis trouvés et corrigés, chacun avec son essai. Les moteurs étant restés bloqués, **la plupart des corrections n'ont pas pu être revues en conditions réelles avec une recherche** : elles sont vérifiées par leurs essais et, pour trois d'entre elles, sur de vraies pages lues sans moteur.
- Installateurs fabriqués, non installés : `Jarvis-Test-Setup-5.1.0-test.10.exe` et `Jarvis-Setup-5.0.82.exe`.
- **Suite du même jour (§ 11)** : « Recopier depuis Jarvis Live » recopie maintenant aussi tes clés, et les 80 questions de recherche ont été rejouées avec les réglages recopiés de la Live (recherche Tavily). Les moteurs ne bloquent plus : 69 réponses sur 80 au lieu de 37. Mais à la lecture, seulement 29 répondent vraiment bien, et 2 des 3 « Sûr » sont à côté de la question.

## 2. Ce qui a été fait, dans l'ordre

1. Avant tout `git fetch` : `C:\dev\Jarvis-nuit` et les deux copies sous `.claude\worktrees` étaient propres, rien à pousser.
2. Fusion de `claude/assistant-qui-sait` dans `claude/dev` (avance rapide, 9 commits).
3. Coordination : Jarvis Test, Ollama et la carte graphique réservés ; `gpu.json` tenu pendant les essais et rendu à la fin.
4. Copie d'essai : chef d'orchestre et « L'assistant qui sait » activés, voix coupée, fiche inventée (une voiture, une imprimante 3D, un traceur de découpe, deux cartes électroniques, un projet). Aucune clé Anthropic : le vrai Claude n'a jamais été appelé.
5. Première passe de 110 questions (version `5.1.0-test.7`), corrections, seconde passe sur 14 questions (version `5.1.0-test.8`).

## 3. Les chiffres de la première passe

### Par famille de questions

| Famille | Posées | Sûr | Probable | Pas sûr | « Rien de sûr » | Moteurs muets |
| --- | --- | --- | --- | --- | --- | --- |
| Voiture | 20 | 0 | 4 | 12 | 2 | 2 |
| Électronique | 20 | 1 | 1 | 9 | 1 | 8 |
| Robotique | 20 | 0 | 0 | 7 | 1 | 12 |
| Machines | 20 | 0 | 0 | 3 | 0 | 17 |
| **Total recherche** | **80** | **1** | **5** | **31** | **4** | **39** |
| Calculs | 21 | réponses exactes : 21 sur 21 | | | | |
| Ce qui ne doit pas changer | 6 | 6 sur 6 | | | | |
| Claude sans clé | 3 | 3 sur 3 (phrase honnête, aucun appel) | | | | |

- **Pastille** : « Savoir · recherche vérifiée » pour les 80 questions de recherche, « Savoir · calcul exact » pour les calculs, et les pastilles d'avant pour le reste (Horloge, Calcul, Internet, Bourse, Conversation). La question de l'atelier n'a pas de pastille : c'est le comportement de l'atelier, inchangé.
- **Temps** des 37 réponses trouvées : 9 s au plus court, 34 s au milieu, 85 s au plus long. Les calculs et le carnet répondent en moins d'une seconde. Quand les moteurs sont muets, Jarvis met de 3 à 36 s à le dire.
- **Lecture des 37 réponses par moi** : environ 15 ne répondaient pas vraiment à la question (voir § 5). Elles étaient presque toutes marquées « Pas sûr », ce qui est honnête, mais ce ne sont pas des réponses.

### La valeur est-elle bien dans la page citée ?

J'ai rechargé moi-même chaque page citée et cherché l'extrait retenu : 86 extraits.

| Résultat | Nombre |
| --- | --- |
| Extrait retrouvé dans la page | 52 |
| Retrouvé à un ou deux mots près (apostrophes, signes) | 9 |
| Page que je n'ai pas pu recharger (le site refuse, HTTP 403) | 13 |
| PDF (mon outil de contrôle ne les relit pas) | 11 |
| Extrait non retrouvé | 1 |

Jarvis ne cite donc pas de phrase inventée. Le défaut n'est pas là : il est dans le choix de la phrase (§ 5).

### Les pages et les PDF rejetés, et pourquoi

Le code ne gardait aucune trace des pages écartées. J'ai ajouté un journal (`logs/savoir.jsonl` dans le dossier de données) : requêtes, pages écartées avec la raison, propositions jetées, extraits retenus. La question elle-même n'y est pas écrite.

Pages écartées avant lecture (190) :

| Raison | Nombre |
| --- | --- |
| « mur anti-robot » | 103, dont 58 pages de Wikipédia écartées à tort (corrigé) |
| le site refuse (HTTP 403 ou 410) | 37 |
| ne parle pas assez de la question | 32 |
| contenu non lisible | 6 |
| PDF fait d'images, sans texte | 4 |
| page vide sans JavaScript | 3 |
| page non reçue | 2 |
| PDF non téléchargé (trop gros ou refusé) | 1 |
| ne nomme pas le modèle de la fiche | 1 |
| déjà deux pages lues sur ce site | 1 |

Les sites qui refusent le plus : forums et vendeurs de pièces auto (caradisiac, oscaro, mister-auto, norauto, feu vert), eBay, RS.

Pages lues (159) : le modèle local a fait 158 propositions, 82 gardées, 76 jetées :

| Raison du rejet | Nombre |
| --- | --- |
| extrait introuvable dans la page | 28 |
| valeur illisible | 18 |
| valeur absente de l'extrait | 16 |
| extrait trop court ou trop long | 14 |

Niveau des 86 extraits retenus : 70 « site » (peu sûr), 11 officiel, 4 spécialisé, 1 forum. C'est pour cela qu'il n'y a presque jamais « Sûr ».

## 4. Les moteurs de recherche gratuits bloquent

Sur 282 requêtes de la première passe, **142 n'ont rendu aucun résultat**. Les 30 premières questions ont eu des résultats ; ensuite presque plus rien. À la seconde passe, 37 requêtes sur 50 sont revenues vides. Je n'ai rien contourné et je n'ai pas utilisé de clé.

Conséquence : avec les moteurs gratuits, « l'assistant qui sait » tient une trentaine de questions, puis répond « je n'ai rien pu lire sur Internet ». Cette phrase est juste. Avec ta clé Tavily dans les réglages de Jarvis Test, ce blocage devrait disparaître. Essayé ensuite : voir § 11, il disparaît.

## 5. Ce qui rate

1. **Des réponses qui ne répondent pas.** Le modèle local écrivait « ce n'est pas décrit dans l'extrait » au lieu de ne rien proposer, et cette phrase partait comme réponse, parfois avec « Probable ». Corrigé (§ 6).
2. **Le titre d'une page pris pour une preuve** (une page de vente « … au meilleur prix » gardée comme fait). Corrigé.
3. **Les mots à deux sens.** Une question sur la buse d'une imprimante a reçu une page sur l'oiseau ; une question sur un montage électronique a reçu des pages sur des ponts routiers. Marqué « Pas sûr », mais faux. **Pas corrigé** : il faudrait que la page parle du domaine de la question, pas seulement de son mot.
4. **Une valeur vraie, mais pas la bonne.** Pour la pression des pneus, Jarvis a retenu « 0,2 bar », qui est ce qu'on ajoute en charge. Pour une question de batterie, il a retenu l'intensité d'un alternateur. La valeur est bien dans la page, elle ne répond pas à la question. **Pas corrigé.**
5. **Presque jamais « Sûr ».** Une seule fois sur 80 (le site du fabricant). Les pages lues sont surtout des sites ordinaires ; les sites sérieux refusent la lecture ou donnent des PDF en images.
6. **Le fusible de la climatisation** : cinq pages lues donnaient le même numéro, toutes les propositions étaient jetées. Corrigé.
7. **Une page mal décodée** (lettres accentuées remplacées par « � » sur un vieux forum). Pas corrigé.

## 6. Ce qui a été corrigé (un essai par correction)

| Défaut | Correction | Vérifié en vrai ? |
| --- | --- | --- |
| Aucune trace des pages rejetées | Journal des recherches `logs/savoir.jsonl` | oui, tout ce rapport s'appuie dessus |
| Numéro de fusible écrit seul (« 30 », sans « F ») jeté | Accepté s'il est écrit comme repère dans l'extrait, ou s'il ouvre une ligne de tableau sans y être une mesure ; « 15 A » reste un courant | oui : trois pages sur trois gardent le même numéro |
| Wikipédia écartée comme « mur anti-robot » (le mot « captcha » est dans son code) | Un mur est une page presque vide : une page longue n'en est pas un | oui : la page se lit |
| Extrait exact jeté pour une apostrophe droite ou une espace avant un point | Comparaison tolérante sur ces deux points seulement ; un mot changé reste jeté | par ses essais |
| « La page ne le dit pas » gardé comme réponse | Rejeté à la lecture et à la rédaction ; une vraie réponse négative (« ne fournit pas assez de courant ») reste acceptée | oui : 9 propositions jetées pour cette raison à la seconde passe |
| Titre de page gardé comme preuve | Rejeté | oui : 2 fois à la seconde passe |
| Caractères chinois dans une phrase française | La phrase du modèle est remplacée par la valeur ou par l'extrait | par ses essais |
| « d&rsquo;ajouter » affiché tel quel | Apostrophes, guillemets et signes courants décodés | par ses essais |
| Un essai de la réservation de carte échouait sous Windows | Fins de ligne du script ramenées avant de le charger | oui |

Seconde passe (14 questions rejouées) : 9 sans aucun résultat des moteurs, 3 « rien de sûr » au lieu d'une fausse réponse (c'est mieux), 2 encore fausses à cause des mots à deux sens. La question du fusible n'a pas pu être rejouée avec une recherche.

Outil ajouté pour comprendre un raté sans solliciter les moteurs : `npm run banc:savoir-lecture --workspace @jarvis/desktop` (on lui donne la question et les adresses des pages).

## 7. Ce qui marche

- **Calculs** : 21 sur 21, avec la formule écrite. Quand une donnée manque, Jarvis la demande, puis calcule. Une demande impossible est expliquée.
- **Carnet** : les 10 questions reposées ont reçu la réponse du carnet, sans recherche, en moins d'une seconde, avec « pas encore confirmée par toi ». « C'était faux » relance bien la recherche (11 fois sur 11).
- **Ce qui ne doit pas changer** : l'heure, le calcul, l'atelier, la météo, la bourse et la conversation gardent leur chemin d'avant.
- **Claude sans clé** : Jarvis dit qu'aucune clé n'est réglée et où la mettre. Aucune carte, aucun appel.
- **Avertissements de sécurité** : carburant, freins, airbag, cric, 230 V et batteries au lithium portent leur phrase d'avertissement en tête.

## 8. Ce qui n'a pas été essayé

- **Le faux Claude dans la copie d'essai** : l'application empaquetée n'a pas de prise pour un faux Claude. La carte « Demander à Claude ? », le refus depuis l'enceinte et l'absence dans l'apprentissage sont couverts par les essais automatiques (verts), pas à la main.
- **La question « laquelle ? » avec deux voitures dans la fiche** : non faite, les moteurs étaient bloqués.
- **La voix et l'enceinte** : rien, tout a été fait à l'écrit.
- La recherche avec une clé Tavily n'était pas essayée à ce moment-là : elle l'a été ensuite (§ 11).

## 9. Ce que tu dois essayer toi-même

### Dans Jarvis Test

Installateur : `C:\dev\Jarvis-nuit\apps\desktop\release-test\Jarvis-Test-Setup-5.1.0-test.10.exe`.

1. Réglages → Application → « Recopier depuis Jarvis Live » : tes réglages et tes clés (dont Tavily) arrivent, Jarvis Test redémarre. Spotify et Google restent à reconnecter. Puis active « L'assistant qui sait » et remplis ta fiche.
2. Pose **tes vraies questions** : une par domaine (ta voiture, ton imprimante, ton électronique). Regarde la pastille, le mot Sûr / Probable / Pas sûr, et ouvre la page citée pour voir si la valeur y est.
3. Pose une question dont tu connais la réponse : c'est le meilleur contrôle.
4. Repose la même question : le carnet doit répondre tout de suite. Dis « c'était faux » sur une mauvaise réponse et repose-la.
5. Un calcul à la voix (une résistance de LED, une autonomie de batterie).
6. **À l'enceinte** : une question de savoir. La réponse doit être courte, sans la liste des sources, et Claude ne doit jamais être proposé.
7. Si tu veux essayer Claude : une clé Anthropic dans Réglages → Développeur → « Claude en renfort », puis une question introuvable. La carte doit apparaître avant tout appel.

### La Live 5.0.82

Installateur : `C:\dev\Jarvis-live-5082\apps\desktop\release\Jarvis-Setup-5.0.82.exe` (fabriqué par `npm run package:win`, jamais `release.sh`, rien de publié, pas de tag). Il vient de `claude/live-5082` telle qu'elle était le 27 novembre : **les corrections du 29 novembre et celles d'aujourd'hui n'y sont pas**. Types, style et essais de cette branche sont verts sur ce PC. Le programme de l'enceinte livré dedans reste le 5.0.80.

À essayer après l'avoir installé à la main :

1. Laisse Jarvis dix minutes sans rien lui demander : la carte graphique doit se libérer (le modèle de discussion disparaît de `ollama ps`), et la souris ne doit plus saccader.
2. Redemande quelque chose : le modèle se recharge seul, en quelques secondes.
3. Ferme Jarvis : ses modèles doivent être libérés.
4. Atelier : une demande polie et longue de boîtier, un nom de carte mal transcrit, « où est le fichier » après une pièce (le dossier doit s'ouvrir), une demande de support dictée avec une faute de Whisper.
5. Une enceinte : réveil, question, réponse, comme avant.
6. Si tout va bien, dis « publie ».

## 10. Ce qui reste

- Les mots à deux sens et les valeurs « vraies mais à côté » (§ 5, points 3 et 4).
- Les 80 questions de recherche ont été rejouées avec une clé (§ 11) : ce qui reste à corriger y est listé.
- Deux messages d'erreur sans gravité pendant la suite d'essais sous Windows (renommage d'un fichier temporaire sous charge) : aucun essai n'échoue.

## 11. Suite du 2 décembre : recopier depuis la Live, puis les 80 questions avec la clé

### « Recopier depuis Jarvis Live » recopie aussi les clés

**Le défaut.** Le bouton existait, mais le coffre des clés n'arrivait jamais : son journal disait « illisible ». Chaque Jarvis (Live, Test) ferme son coffre avec sa propre clé de chiffrement, rangée dans son dossier et protégée par ta session Windows. Jarvis Test ne pouvait donc pas ouvrir le coffre de la Live.

**La correction** (`apps/desktop/src/main/liveVault.ts`, `liveCopy.ts`, `packages/core/src/editionCopy.ts`). Quand le coffre de la Live ne s'ouvre pas avec la clé de Test, Jarvis Test demande à Windows d'ouvrir la clé de la Live (même session Windows, sans mot de passe), ouvre le coffre en mémoire, et le referme avec sa propre clé. Rien n'est écrit en clair, ni sur le disque ni dans un journal. Le dossier de la Live est lu, jamais écrit. Si Windows refuse, on retombe sur la phrase d'avant (« entre tes clés à nouveau »). Les jetons Spotify et Google ne sont toujours pas recopiés.

**Essais.** 6 essais automatiques nouveaux (lecture de la clé, coffre ouvert avec la bonne clé et refusé avec une mauvaise, clé effacée de la mémoire, refus de Windows, coffre déjà lisible copié tel quel). **En vrai** dans la copie d'essai : le bouton a recopié les réglages et le coffre, le journal dit « coffre recopié (rouvert avec la clé de Live, refermé avec celle de Test) », Jarvis Test a redémarré avec la recherche Tavily de la Live.

Ce que la copie d'essai contient maintenant : tes réglages et ta mémoire recopiés de la Live. Ils sont dans `C:\dev\jarvis-data\essais\savoir-1202\donnees3`, hors du dépôt. La fiche « mon monde » et les questions sont restées inventées. Aucune clé Anthropic de renfort n'y est : le vrai Claude n'a pas été appelé.

### Les 80 questions de recherche rejouées (version `5.1.0-test.10`)

Environ 190 recherches ont été faites avec ta clé Tavily (à déduire de ton quota du mois).

| Famille | Posées | Sûr | Probable | Pas sûr | « Rien de sûr » | Moteurs muets |
| --- | --- | --- | --- | --- | --- | --- |
| Voiture | 20 | 1 | 5 | 11 | 3 | 0 |
| Électronique | 20 | 1 | 3 | 13 | 3 | 0 |
| Robotique | 20 | 0 | 3 | 13 | 4 | 0 |
| Machines | 20 | 1 | 2 | 16 | 1 | 0 |
| **Total** | **80** | **3** | **13** | **53** | **11** | **0** |
| Première passe, pour comparer | 80 | 1 | 5 | 31 | 4 | 39 |

- **Les moteurs** : 187 requêtes, **aucune vide** (142 vides sur 282 à la première passe). 1 036 résultats reçus.
- **Pastille** : « Savoir · recherche vérifiée » 78 fois, « Savoir · carnet » 2 fois (deux questions déjà posées pendant l'essai de fumée : le carnet a répondu en moins d'une seconde).
- **Temps** : 29 s au plus court, environ 53 s au milieu, 228 s au plus long (une seule au-dessus de 131 s). C'est plus long qu'à la première passe (34 s au milieu) : il y a maintenant toujours des pages à lire.
- **Pages** : 378 lues (316 sites ordinaires, 27 spécialisés, 20 forums, 15 officiels), dont 28 PDF. 234 écartées avant lecture.
- **Le modèle local** : 377 propositions, 174 gardées, 203 jetées.

Pages écartées (234) :

| Raison | Nombre |
| --- | --- |
| ne parle pas assez de la question | 116 |
| le site refuse (HTTP 403, 404, 410, 429, 5xx) | 37 |
| page non reçue | 25 |
| page vide sans JavaScript | 15 |
| mur anti-robot | 14 |
| PDF non téléchargé (refusé, trop gros ou trop lent) | 9 |
| PDF fait d'images, sans texte | 7 |
| contenu non lisible, page illisible | 6 |
| ne nomme pas le modèle de la fiche | 5 |

PDF : 28 lus, 31 écartés (12 hors sujet, 9 non téléchargés, 7 en images, 3 qui ne nomment pas le modèle de la fiche).

Propositions jetées (203) : extrait introuvable dans la page 50, valeur illisible 45, extrait trop court ou trop long 45, « la page ne répond pas » 28, valeur absente de l'extrait 27, extrait qui n'est que le titre 8.

**La valeur est-elle dans la page citée ?** 171 extraits recontrôlés par moi : 132 retrouvés, 8 à un ou deux mots près, 17 dans des PDF (non relus par mon outil), 11 pages que je n'ai pas pu recharger, **4 non retrouvés** (1 à la première passe). À regarder.

### Ce que valent les 80 réponses, lues une par une

| Famille | Répond bien | Vague ou à moitié | À côté ou faux | Rien de sûr |
| --- | --- | --- | --- | --- |
| Voiture | 6 | 4 | 7 | 3 |
| Électronique | 10 | 2 | 5 | 3 |
| Robotique | 2 | 4 | 10 | 4 |
| Machines | 11 | 5 | 3 | 1 |
| **Total** | **29** | **15** | **25** | **11** |

C'est mon jugement, sans réponse de référence : à prendre comme un ordre de grandeur.

Ce qui rate encore, par ordre de gravité :

1. **« Sûr » donné à tort, 2 fois sur 3.** Une question de consommation a reçu la tension d'alimentation, lue sur le site du fabricant, donc « Sûr ». Une question de fusible a reçu une ligne qui parle d'autre chose. « Sûr » juge la source, pas le fait que la phrase réponde à la question.
2. **Les mots à deux sens** (toujours pas corrigé) : un montage électronique a reçu une page sur le traitement de l'eau ; un régulateur de tension, une page sur un régulateur de pression ; un calculateur de moteur, un outil de cote de voiture, marqué « Probable ».
3. **Une valeur vraie, mais pas la bonne** (toujours pas corrigé) : le fusible de la climatisation est donné avec la valeur d'une autre ligne alors que le bon repère avait été gardé ; un couple et un courant de moteur faux d'un facteur 3 ou 4, marqués « Probable » ; un prix de machine industrielle pour une question de particulier.
4. **Une réponse en chinois** citée telle quelle (la phrase du modèle est bien remplacée, mais par un extrait que tu ne peux pas lire).
5. **11 « rien de sûr »** sur des questions simples (brochage d'un régulateur courant, pression des pneus, prix d'une carte), alors que les moteurs avaient des résultats : les propositions ont toutes été jetées.

Ce qui va mieux : plus aucun « moteur muet » ; les machines (11 bonnes réponses, 0 à la première passe faute de résultats) ; les avertissements de sécurité toujours en tête ; « Pas sûr » reste le mot le plus fréquent, ce qui est honnête vu ce qui précède.

**Mon avis** : avec la clé, la recherche trouve toujours quelque chose, mais un peu plus d'une réponse sur trois répond vraiment. Le prochain travail n'est plus les moteurs : c'est de vérifier que la phrase retenue répond à la question posée (points 1 à 3), avant de s'en servir pour de bon.

## RAPPORT DE VÉRIFICATION

| Contrôle | Résultat |
| --- | --- |
| Lancement (`npm run build`) | FAIT, réussi |
| Types (`npm run typecheck`) | FAIT, 0 erreur |
| Style (`npm run lint`) | FAIT, 0 erreur |
| Essais (`npm test`) | FAIT : cœur 3 818 réussis, 1 ignoré ; bureau 1 152 réussis, 8 ignorés ; aucun échec |
| Essais après la correction du coffre (`5.1.0-test.10`) | FAIT : cœur 3 819 réussis, 1 ignoré ; bureau 1 156 réussis, 8 ignorés, **1 échec sous charge** (journal de mission, sans rapport avec la correction), vert 3 fois de suite relancé seul |
| Essais de la branche Live 5.0.82 | FAIT : cœur 3 062 réussis ; bureau 936 réussis, 8 ignorés ; aucun échec |
| Secrets | FAIT : aucune clé écrite dans le dépôt, un journal ou ce rapport. Depuis la suite (§ 11), le coffre de la Live est lu (jamais écrit) et la copie d'essai, hors dépôt, contient tes clés refermées avec sa propre clé |
| Fichiers figés (`__golden__`) | non régénérés ; `parseSettings({})` ne gagne aucune clé |
| Relecture | FAIT |
| Installateur Jarvis Test | FAIT, `5.1.0-test.10`, non installé |
| Installateur Live | FAIT, `5.0.82`, non installé, non publié |
| Essayé en vrai dans la copie d'essai, à l'écrit | FAIT (134 questions, puis 82 avec la clé de recherche) |
| « Recopier depuis Jarvis Live » essayé en vrai | FAIT, dans la copie d'essai |
| Testé en vrai (à la voix, sur le PC) | **PAS FAIT** |
| Essayé avec une clé de recherche | FAIT (§ 11) |
| Vrai Claude appelé | NON, jamais |
