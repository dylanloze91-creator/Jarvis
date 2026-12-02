# Essais de « l'assistant qui sait » : 2 décembre 2026

Jarvis Test seulement. La Live n'est pas touchée, rien n'est publié, rien n'est installé par-dessus ton Jarvis Test. Les essais ont tourné dans une copie d'essai avec ses propres données (`C:\dev\jarvis-data\essais\savoir-1202\`, hors dépôt). Toutes les questions et la fiche « mon monde » sont inventées : aucune phrase ni donnée de toi n'est dans le dépôt.

## 1. En bref

- La fusion de `claude/assistant-qui-sait` dans `claude/dev` est faite (sans conflit). Types, style, essais et construction sont verts.
- 110 questions posées à l'écrit, plus 10 reposées pour le carnet, plus 14 rejouées après corrections.
- **Les calculs, le carnet et « ce qui ne doit pas changer » marchent.**
- **La recherche sur Internet n'est pas prête à te servir telle quelle** : les moteurs gratuits se sont bloqués en cours de route, et quand ils répondaient, une réponse sur 80 était « Sûr ».
- Sept défauts de Jarvis trouvés et corrigés, chacun avec son essai. Les moteurs étant restés bloqués, **la plupart des corrections n'ont pas pu être revues en conditions réelles avec une recherche** : elles sont vérifiées par leurs essais et, pour trois d'entre elles, sur de vraies pages lues sans moteur.
- Installateurs fabriqués, non installés : `Jarvis-Test-Setup-5.1.0-test.9.exe` et `Jarvis-Setup-5.0.82.exe`.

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

Conséquence : avec les moteurs gratuits, « l'assistant qui sait » tient une trentaine de questions, puis répond « je n'ai rien pu lire sur Internet ». Cette phrase est juste. Avec ta clé Tavily dans les réglages de Jarvis Test, ce blocage devrait disparaître ; je ne l'ai pas essayé.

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
- **La recherche avec une clé Tavily.**

## 9. Ce que tu dois essayer toi-même

### Dans Jarvis Test

Installateur : `C:\dev\Jarvis-nuit\apps\desktop\release-test\Jarvis-Test-Setup-5.1.0-test.9.exe`.

1. Mets ta clé Tavily dans les réglages de recherche, active le chef d'orchestre et « L'assistant qui sait », remplis ta fiche.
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
- Rejouer les 80 questions de recherche avec une clé, pour avoir de vrais chiffres après corrections.
- Deux messages d'erreur sans gravité pendant la suite d'essais sous Windows (renommage d'un fichier temporaire sous charge) : aucun essai n'échoue.

## RAPPORT DE VÉRIFICATION

| Contrôle | Résultat |
| --- | --- |
| Lancement (`npm run build`) | FAIT, réussi |
| Types (`npm run typecheck`) | FAIT, 0 erreur |
| Style (`npm run lint`) | FAIT, 0 erreur |
| Essais (`npm test`) | FAIT : cœur 3 818 réussis, 1 ignoré ; bureau 1 152 réussis, 8 ignorés ; aucun échec |
| Essais de la branche Live 5.0.82 | FAIT : cœur 3 062 réussis ; bureau 936 réussis, 8 ignorés ; aucun échec |
| Secrets | FAIT : aucune clé écrite ni lue ; aucune clé dans la copie d'essai |
| Fichiers figés (`__golden__`) | non régénérés ; `parseSettings({})` ne gagne aucune clé |
| Relecture | FAIT |
| Installateur Jarvis Test | FAIT, `5.1.0-test.9`, non installé |
| Installateur Live | FAIT, `5.0.82`, non installé, non publié |
| Essayé en vrai dans la copie d'essai, à l'écrit | FAIT (134 questions) |
| Testé en vrai (à la voix, sur le PC) | **PAS FAIT** |
| Essayé avec une clé de recherche | PAS FAIT |
| Vrai Claude appelé | NON, jamais |
