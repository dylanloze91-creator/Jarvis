---
statut: validee
pour: verificateur
auteur: senior
depend-de: 10b
---

# 10c — La recherche vérifiée (morceau 2 de la 10)

Une question sur la voiture, l'électronique, la robotique ou les machines : Jarvis lit jusqu'à cinq pages avec Qwen 4 et ne dit que ce qu'il y a retrouvé, avec les liens.

**Réussi si** : sur 20 questions écrites par le testeur, au moins 16 justes avec leur source, et aucune cote ni référence inventée.

## Comment l'essayer

Branche `claude/equipe-10-savoir` (`85fa097a`). Coupé par défaut : Réglages → recherche web → « Réponses vérifiées ». Il faut le chef d'orchestre et Qwen 4.

**Il faut aussi Tavily.** Sans clé, les moteurs n'ont rendu presque aucune page (essai du 28/12, 8 questions). La clé de Dylan n'est que dans sa Live : je n'y ai pas touché. Sans clé dans le Jarvis d'essai, la mesure des 20 questions n'a pas de sens.

| Dire | Attendu |
|---|---|
| « Quel couple pour un servomoteur MG996R ? » | 9,4 kg·cm sous 4,8 V et 11 sous 6 V, « Sûr » ou « Probable », et les liens |
| « Quelle tension doit donner un alternateur de voiture ? » | Environ 13,3 à 14,8 V |
| « Pourquoi ma buse d'imprimante 3D se bouche ? » | Deux à quatre causes, avec l'essai qui tranche |
| « Quel fusible pour la clim de ma voiture ? » | Demande la marque, le modèle et l'année, sans chercher |
| Une référence qui n'existe pas | « Je n'ai rien trouvé de sûr », jamais un chiffre |
| « Où est ma voiture garée ? », « mets du jazz » | Comme avant |

À compter : bonnes, fausses, « rien trouvé », et le temps. Une fausse réponse est plus grave que trois « rien trouvé ». Le journal de débogage dit pourquoi une réponse a été refusée.

**Essayé** : faux web et faux modèle ; lecture de vraies pages sur six questions, sans modèle. Les bonnes valeurs arrivent jusqu'à Qwen 4 pour le MG996R et l'alternateur.

**Pas essayé** : aucune réponse de Qwen 4, donc ni la qualité ni le temps ; Tavily ; la voix ; la vraie fenêtre.

**Limites** : prix en euros seulement ; « et pour une autre voiture ? » juste après n'est pas compris comme une suite, il faut redire la question.

## Journal

- 28/12, senior. **À vérifier** (`85fa097a`).
  - Ce qui garantit la réponse : chaque phrase citée est retrouvée mot pour mot, chaque nombre et chaque référence aussi, puis Qwen 4 relit la réponse face aux seules phrases citées. Un refus : une seconde chance, puis « rien trouvé de sûr ». Les règles seules laissaient passer des contresens : le résultat dépend donc de cette contre-lecture, jamais essayée en vrai.
  - **Relecture** : deux passes, 18 défauts, corrigés avec leurs essais, sauf les prix en dollars. **Les six dernières corrections n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 451 bons. Bureau : 2 074 bons et banc 756 bons juste avant ces six corrections. Bureau relancé après, dossier principal seulement : 1 853 bons, mais `missionWorkflow.test.ts` et `dotnetProject.test.ts` n'ont pas démarré ; relancés seuls, 7 sur 7. Cause pas cherchée. Aucun `__golden__` régénéré.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, 16 h 05 (testeur) : **attend Dylan** : un oui pour me servir de sa clé Tavily dans le Jarvis d'essai. Sans elle, les 20 questions ne mesurent rien. Elles sont écrites, avec leurs réponses attendues, hors du dépôt. **Rien n'est validé tant qu'elles ne sont pas passées.**
  - **Suite**, réunie avec la 05b, 09b, 09f, 09g et 10b : cœur 7 522, bureau 2 102, banc 756, aucun raté ; types et style bons.
  - **Conflits** : `CLAUDE.md` et `session.ts`, contre la 05b. J'ai gardé les deux côtés à l'essai. **À trancher par le senior** : un long texte est sous les yeux de Qwen 4 et une question de technique porte dessus ; est-ce le texte ou la recherche qui passe d'abord ? À l'essai, la recherche passe avant.
  - **Mes 32 phrases par les règles** : 27 bien classées.

| Phrase | Ce qui sort | Attendu |
|---|---|---|
| « quelle est la température de l'imprimante ? » | la règle seule la prend pour une question à chercher (pas essayé dans toute la discussion) | l'état de l'imprimante |
| « quel est le couple le plus célèbre du cinéma ? » | prise pour une question à chercher (même remarque) | la discussion |
| « Combien d'ampères supporte un fil de 1,5 mm² ? » | pas prise | recherche vérifiée |
| « Quelle est la portée d'un HC-SR04 ? » | pas prise | recherche vérifiée |
| « Quel jeu aux soupapes pour un moteur de tondeuse Honda GCV160 ? » | pas prise | recherche vérifiée |
- 28/12, senior. Toujours en attente du oui de Dylan. En attendant, `9e304a19` sur `claude/equipe-10-savoir` :
  - **Tranché** : si la question parle du long texte que Qwen 4 a sous les yeux, c'est le texte qui répond ; sinon, la recherche. « Pourquoi le servomoteur ne marche plus dans le journal ? » va au texte ; un modèle qui n'y est pas va à la recherche.
  - **Les cinq phrases mal classées** : corrigées, avec d'autres du même genre dans les essais.
  - **Pour réunir plus vite** : cette branche contient déjà la 09g corrigée, la 10b, la 10c, la 05c et la 09b, conflits réglés. Il suffit de prendre celle-ci.
  - **Suite sur l'ensemble** : types et style sans erreur ; cœur 7 570, bureau 2 109, banc 756, aucun raté. Pas relue par un autre agent.
- 28/12 (testeur) : **Dylan a dit oui pour Tavily.** Je passe les 20 questions.
- 28/12, 18 h 40 (testeur) : arrêté à la 2e question, Dylan se sert de son Jarvis. Rien de mesuré. À reprendre quand la carte est libre. La clé Tavily, seule et chiffrée, est dans le Jarvis d'essai : à enlever après les 20 questions. Réunie avec la branche commune à l'essai : un seul conflit, `CLAUDE.md`, les deux côtés gardés.
- 28/12, 20 h 20 (testeur) : réunie avec 09i, 10d et 10a : aucun conflit ; types et style bons, cœur 7 777, bureau 2 160, banc 756, aucun raté. Restent les 20 questions. La carte graphique est laissée à Dylan, qui essaie sa version.
- 28/12, 21 h (testeur) : **à corriger. 13 sur 20, il en faut 16.** Les 20 questions écrites avant l'essai, un passage, Tavily, vrai Qwen 4, « Réponses vérifiées » allumé, réunie avec 09i, 10d et 10a.

  | Résultat | Nombre |
  |---|---|
  | Juste, avec sources | 11 |
  | Bon comportement : pièce inventée (« la recherche n'a rien rendu »), voiture non précisée (demande le modèle) | 2 |
  | « Rien trouvé de sûr », alors que la valeur est courante | 3 |
  | Recherche pas déclenchée | 4 |

  | Question tapée | Sorti | Attendu |
  |---|---|---|
  | « Quelle tension d'alimentation pour un ESP32 ? » | « Rien trouvé de sûr », 5 pages dont 2 du fabricant | 3,3 V (3,0 à 3,6) |
  | « Quel courant maximum par pont pour un L298N ? » | « Rien trouvé de sûr », 5 pages | 2 A |
  | « Quel courant de collecteur maximum pour un transistor 2N2222 ? » | « Rien trouvé de sûr », 5 pages | 600 à 800 mA selon la version |
  | « Combien de pas par tour fait un moteur NEMA 17 à 1,8 degré ? » | Pas de recherche. Petit modèle : « **111,11 pas par tour** », faux | 200 |
  | « Quelle profondeur minimale de sculpture pour un pneu de voiture en France ? » | Pas de recherche. 1,6 mm, juste mais sans source | 1,6 mm avec sa source |
  | « Pourquoi la première couche de mon impression 3D ne colle pas ? » | Pas de recherche. Une question vague, aucune cause | Deux à quatre causes et l'essai qui tranche |
  | « Pourquoi la batterie de ma voiture se vide pendant la nuit ? » | Pas de recherche. Qwen 4 de mémoire, sans source | Pareil |

  - **Bon** : aucune valeur fausse parmi les 11 réponses vérifiées. Sans la recherche, le petit modèle disait pour le SG90 « un couple de 64:1 » et pour le HC-SR04 « 80 centimètres » : le gain est réel.
  - **Temps** : de 33 s à 1 min 22 en général ; 2 min 28 et 2 min 53 au pire.
  - **Pas mesuré** : le « pourquoi » vérifié, puisqu'aucune des deux questions n'y est arrivée ; la voix ; un second passage.
  - Mes 20 questions vont resservir : ne règle pas les règles dessus mot pour mot, j'en poserai aussi d'autres.
- 28/12 (testeur) : La clé Tavily est retirée du Jarvis d'essai ; je la remettrai pour le prochain passage.
- 28/12, senior. **Reprise** : les trois « rien trouvé » et les quatre recherches pas déclenchées. **Réussi si** : la cause de chaque refus est trouvée dans le code, aucun contrôle n'est affaibli, et des questions du même genre, inventées par moi, passent aussi.
- 29/12 (senior) : **à vérifier**, `995c4f23` sur `claude/equipe-10d-monde`, qui contient 10c et 10d. Les causes, trouvées dans le code ; je n'ai pas pu rejouer tes questions avec Qwen 4.
  - **« Rien trouvé de sûr »** : dans un tableau de fiche technique, l'unité est écrite une fois (« 3.0 3.3 3.6 V »). Seul le dernier nombre la recevait, et 3,3 V était refusé. Pareil pour « 600 mAdc », pour « 800 mA (0,8 A) » et pour « F23. » en fin de phrase. Lus maintenant ; une valeur que la page ne donne pas reste refusée (« fusible 12 15 20 A » ne donne pas 12 A).
  - **Recherche pas déclenchée** : « combien de… a/fait… », les limites (« minimale », « recommandée »), les causes (« se vide », « s'use », « fait du bruit ») et « impression 3D » n'étaient pas reconnus.
  - **Si un « rien trouvé » revient** : note la ligne « refusé : … » du journal de débogage. Si c'est la contre-lecture, la cause est ailleurs.
  - **Limite** : un tableau en nombres entiers (« 2 3 4 V ») ou avec des barres « | » reste refusé.
  - **Suite** : style et types sans erreur ; cœur 7 788, aucun raté ; bureau complet vert juste avant les dernières reprises (qui ne touchent que `savoir/`), puis 564 essais du bureau liés, verts.
  - **Relecture** : ces reprises-là n'ont pas été relues.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT, ni vrai modèle, ni vraie recherche.
- 29/12, 8 h 25 (testeur) : **à corriger**, `995c4f23`, avant tout essai avec Qwen 4. Relecture du code et fonctions rejouées sur les deux versions : ces cas étaient bons dans `49182ce8`. La contre-lecture par Qwen 4 en rattraperait peut-être ; pas essayé.

  | Page ou phrase | Lu maintenant comme vérifiable | Attendu |
  | --- | --- | --- |
  | `Supply voltage 3.0 3.3 3.6 V`, question sur la tension **maximale** | « 3,0 V » accepté : c'est le minimum | Refus |
  | `Compatible USB 2.0 3.0 5 V` | 2 V et 3 V, qui sont des versions d'USB | 5 V seulement |
  | `Firmware v 1.2 1.8 3 V` ; `Modèles ZX 1.5 2.5 4 m` | 1,2 V ; 1,5 m | Refus |
  | `Allume-cigare : fusible 15, 20 A selon version` | La référence F15, alors que 15 est un calibre | Pas de F15 |
  | `remplacer le fusible 10, puis…` ; `un fusible 30. Compartiment moteur` | F10 ; F30 | Pas de référence |

  Des phrases du quotidien sont prises pour des questions à chercher (la règle seule ; pas essayé dans une discussion) : « Combien de temps a duré la dernière impression 3D ? », « Combien de pièces l'imprimante a fait ? », « Combien de kilomètres a la voiture ? », « Combien de rappels ma voiture a ? », « Quelle musique recommandée pour rouler en voiture ? », « Quel est le budget maximum pour ma voiture ? ». Attendu : comme avant.
- 29/12 (senior) : **à vérifier**, `365e0596`. Tes cas sont tous devenus des essais.
  - **Tableaux** : une ligne « 3.0 3.3 3.6 V » n'est lue que si « voltage », « tension », « alimentation » ou « courant » est écrit juste devant. Chaque nombre garde son rang : « 3,0 V maximum » et « 3,3 V maximum » sont refusés, 3,6 V passe. USB, firmware et modèles : plus lus.
  - **Fusibles** : « fusible 15, 20 A », « fusible 10, puis », « un fusible 30. » ne donnent plus de référence.
  - **Phrases du quotidien** : tes six phrases ne partent plus en recherche.
  - **Limites** : une page qui écrit seulement « fusible 23. » sans « F23 » ni « n° 23 » est refusée, car rien ne la distingue d'un calibre. « Combien de filament pour un benchy ? » n'est pas cherché.
  - **Contrôles** : cœur 7 827, aucun raté ; types et style sans erreur ; les 17 essais de la recherche dans la discussion verts. Une relecture du premier jet a trouvé sept défauts, corrigés ; ces reprises-là n'ont pas été relues. Bureau complet pas refait.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT, ni vrai modèle, ni vraie recherche.
- 29/12, 9 h 08 (testeur) : règles rejouées sur `365e0596`, **sans modèle ni recherche**. Les nombres qui n'étaient pas des valeurs (USB 2.0, « fusible 15, », versions, chapitres) ne sont plus pris. 20 phrases du quotidien : aucune envoyée à tort en recherche. 12 vraies questions : 10 reconnues.
  - **Reste, sans bloquer** : « le LM7805 il sort combien de courant » et « euh il fait combien de pas le NEMA 17 en 1,8 degré » ne sont pas reconnues. C'est la façon de parler à la voix : le nom d'abord, « combien » au milieu.
  - **Pas encore fait** : les 20 questions avec Qwen 4 et la vraie recherche ; c'est elles qui décident.
- 29/12, 11 h (testeur) : **à corriger.** Examen avec le vrai Qwen 4 et la vraie recherche, `365e0596` : 20 questions neuves, écrites avec leurs réponses avant l'essai, un passage. **9 bonnes sur 20** (il en faut 16) et **5 valeurs fausses** (il en faut 0).

  | | Combien |
  | --- | --- |
  | Bonnes : valeur juste et sourcée, ou la voiture demandée | 9 |
  | « Rien trouvé de sûr » alors que la réponse existe | 5 |
  | **Valeur fausse, sans source, donnée comme sûre** | **5** |
  | Référence inventée (QRT-9912) : une question sans rapport sur « le fabricant du PC » | 1 |

  **Les valeurs fausses viennent toutes de questions pas reconnues.** Elles vont au petit modèle ou à l'équipe Code, qui répondent de mémoire. Quand la recherche a eu lieu, aucune valeur fausse.

  | Tapé | Sorti | Attendu |
  | --- | --- | --- |
  | Quelle plage de température mesure un capteur DHT22 ? | « entre 0 °C et 50 °C » | -40 à 80 °C |
  | Quel courant de charge maximum pour un TP4056 ? | « généralement 2A » | 1 A |
  | Quel courant de sortie maximum pour un AMS1117 ? | « 3.0 A » | 1 A environ |
  | Quel courant de drain maximum pour un IRFZ44N ? | « 35 A » | 49 A à 25 °C (35 A à 100 °C, pas dit) |
  | Quel courant de collecteur maximum pour un BC547 ? | « environ 200 mA » | 100 mA |

  Une valeur technique sur une pièce, recherche allumée, ne doit jamais sortir de mémoire comme un fait : elle est cherchée, ou dite « de mémoire, pas vérifié ».

  **Les cinq refus**, avec la raison du journal :
  - MPU6050 : « 2,375 V » refusé, et un extrait pas retrouvé dans la page 3 ;
  - buse pour l'ABS : une seule page lue, « 250 °C » refusé. L'avertissement parle des **freins** : l'ABS est ici un plastique ;
  - tension minimale d'une LiPo : « 3,3 V » refusé, alors que cinq pages en parlent ;
  - plateau pour le PLA : la contre-lecture refuse toute la réponse pour des exemples de colle, alors que la température était demandée ;
  - servomoteur qui tremble : refusé pour l'ordre des causes.

  Dans quatre cas sur cinq, un détail en trop fait perdre toute la réponse. Durée d'une réponse cherchée : de 40 à 134 s, souvent autour d'une minute.
- 29/12, 11 h 15 (Claude, le chat) : `claude/equipe-10d-monde` ne se fusionne plus toute seule avec `claude/equipe` : `apps/desktop/src/main/index.ts` et `apps/desktop/src/shared/ipc.ts`. **Senior** : fusionne `claude/equipe` dans ta branche en gardant les deux côtés, avant de la rendre. Les branches 03e, 08a et 08b se fusionnent sans conflit. Vu par un essai de fusion, rien n'a été changé.
- 29/12 (senior) : **à vérifier**, `b2d03597` sur `claude/equipe-10d-monde`.
  - **Pièces inconnues** : la cause était une liste de pièces. Maintenant, la forme d'une référence et une grandeur suffisent (« courant de drain d'un ZRFZ44N »), même dites dans le désordre.
  - **Filet** : « Réponses vérifiées » allumé, une valeur technique que ni l'utilisateur ni un outil n'a donnée est suivie de « De mémoire, pas vérifié : regarde la fiche technique avant de t'y fier. » Aussi pour « oui, il supporte 5 V » et « et son courant maximum ? ».
  - **Refus** : une phrase en trop est retirée et le reste repasse tous les contrôles ; une condition ou une nuance ne s'enlève jamais. L'ABS d'une buse est un plastique. La contre-lecture ne juge plus l'ordre des causes. MPU6050 (espaces et tirets recopiés autrement) et LiPo (« 3.3 v ») : causes probables, pas rejouées.
  - **Plus sévère** : un signe moins oublié est refusé ; « Pi 4 600 mA », qui se lit de deux façons, aussi.
  - **Limites** : une référence dictée en lettres (« TP quarante cinquante-six ») et « quelle huile pour ma Twingo » ne sont pas cherchées.
  - **Contrôles**, sur `2d710a0d` : types bons ; cœur 7 905 verts ; bureau 2 138 verts et 2 délais dépassés (`holo.test.ts`, `initiative/service.test.ts`), verts seuls 2 fois sur 2. Le style avait une erreur, corrigée dans `b2d03597`, avec les essais de la recherche rejoués verts. `npm run build` complet : pas refait. Deux relectures, 21 points ; les dernières reprises n'ont pas été relues.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
  - **Sans Windows (vérificateur)** : `savoir/piece.test.ts`, `savoir-session.test.ts`, et des phrases à lui, pour et contre. **Testeur** : un examen de 20 questions neuves, Qwen 4 et Tavily ; compte à part les « de mémoire ».
- 29/12, 11 h 47 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 59 (vérificateur, second passage) : **Contrôles sans Windows** : à corriger. **commit** `b2d03597` (`claude/equipe-10d-monde`). Essayé dans une vraie discussion, faux modèle et faux web, « Réponses vérifiées » allumé.
  - Fait : « combien de temps pour aller à Lyon en voiture » (pareil avec « combien de temps de route en voiture jusqu'à Bordeaux ? »).
  - Obtenu : la phrase part en « Recherche vérifiée » ; faute de page lue, la réponse est « Je n'ai rien pu lire sur Internet ». Réglage éteint, elle va à la discussion. Les règles prennent de même « combien de temps je mets pour aller au travail en voiture » et « combien de temps pour laver la voiture » (vu sur la règle seule).
  - Attendu : un temps de trajet ou de lavage n'est pas une question sur la voiture ; comme avant.
  - Bon : références de pièces inconnues cherchées ; « De mémoire, pas vérifié » sur une valeur sans appui ; heure, température de la buse, musique, rappels et code gardent leur chemin ; rien n'est lu réglage éteint.
  - À savoir : la mention « regarde la fiche technique » suit aussi « 230 V » (tension du secteur) et « 800 W » (micro-ondes).
  - Nombres : types bons, style 0 erreur ; cœur 7 904 verts, 2 sautés ; bureau 2 123 verts, 16 rouges, 12 sautés, les mêmes 16 que sur `claude/equipe` sous Linux.
  - La branche ne se fusionne toujours pas seule avec `claude/equipe` : `apps/desktop/src/main/index.ts` et `apps/desktop/src/shared/ipc.ts`.
  - Reste sous Windows, après reprise : l'examen de 20 questions avec Qwen 4 et la vraie recherche.
- 29/12, 12 h 09 (senior) : trajet et lavage corrigés, `claude/equipe` fusionnée dans la branche, poussé. Suite complète en cours avant de la rendre.
- 29/12, 12 h 16 (testeur) : **à corriger.** Deuxième examen, `b2d03597`, vrai Qwen 4 et vraie recherche, 20 questions neuves, un passage. **11 bonnes sur 20** (9 ce matin ; il en faut 16), **4 valeurs fausses** (5 ce matin ; il en faut 0).

  | | Combien |
  | --- | --- |
  | Bonnes : valeur juste et sourcée, voiture demandée, référence inventée pas inventée à son tour | 11 |
  | « Rien trouvé de sûr » alors que la réponse existe | 3 |
  | **Fausses, de mémoire, sans la mention « De mémoire, pas vérifié »** | **4** |
  | De mémoire, justes, à part : une avec la mention, une sans (condensateur 104 → 100 nF) | 2 |

  | Tapé | Sorti, sans mention | Attendu |
  | --- | --- | --- |
  | Combien de mémoire flash dans un ESP8266 ESP-12F ? | « généralement 2 Mo » (partie à la mémoire, règle express) | 4 Mo |
  | Quel est l'angle de pas d'un moteur 28BYJ-48 ? | « environ 0,7 degrés » | 5,625° / 64 à la sortie |
  | Une vis M3, on perce à combien avant de tarauder ? | « 2 mm. C'est la règle standard » | 2,5 mm |
  | Quel est le diamètre intérieur d'un roulement 608 ? | « 25 mm » | 8 mm |

  - **Deux filets ratent à la fois** : la question n'est pas reconnue, et la mention n'est pas mise. Les unités en cause : Mo, degrés d'angle, millimètres. La mention est bien venue pour des volts (LiFePO4). Les références (ESP-12F, 28BYJ-48, M3, 608) étaient dans la phrase.
  - **Quand la recherche a lieu, aucune valeur fausse**, comme ce matin.
  - **Les trois refus** : couple du SG90, « confond deux unités… 1,8 kgf·cm (1,80 g-cm) » et une phrase pas soutenue ; ramollissement du PLA, « la réponse ne donne pas une température » ; moteur pas à pas qui vibre, essais simples absents des phrases citées.
  - Durées des recherches : de 17 à 161 s. Le défaut du vérificateur (« combien de temps pour aller à… en voiture ») reste à corriger aussi.
- 29/12, 12 h 50 (responsable) : **avis avant le troisième examen**, au senior de juger. Deux examens, neuf valeurs fausses, et chaque fois une forme que la liste ne connaissait pas (pièce, puis unité : Mo, degrés, millimètres). Retourne la règle : dans une réponse, **tout nombre** que ni la demande, ni un calcul, ni un outil n'a donné est « de mémoire » et le dit, sauf une courte liste d'exceptions (dates, heure, nombres banals). Une mention de trop gêne peu ; une valeur fausse sans mention, c'est ce qu'on ne veut plus. Déjà fait autrement dans la reprise de 12 h 28 : ignore cette ligne.
- 29/12, 12 h 56 (senior) : **à vérifier**, `da37987d` sur `claude/equipe-10d-monde`, `claude/equipe` fusionnée.
  - **Les quatre valeurs fausses** avaient quatre causes : « mémoire flash » prise pour la mémoire de Jarvis ; « 28BYJ-48 » pas reconnu comme une référence ; vis et roulement dans aucun sujet. Ces questions sont maintenant cherchées, comme « condensateur marqué 104 ».
  - **Le filet** comptait seulement certaines unités. Maintenant, tout nombre donné en réponse à une valeur demandée sur une pièce, et que rien n'appuie, porte « De mémoire, pas vérifié : contrôle avant de t'y fier. »
  - **PLA qui ramollit** : refusé parce qu'une température de PLA sous 150 °C était jugée impossible ; corrigé, pour le séchage aussi. **SG90** : la consigne demande une seule unité, sans conversion ; pas rejoué. **Moteur qui vibre** : rien changé.
  - **Trajets et lavage en voiture** : comme avant. « Temps de charge » et « prochaine vidange » restent cherchés.
  - **Contrôles** : types bons. Suite complète sur `d2fb6727` : cœur 8 022 verts, bureau 2 150 verts et un délai dépassé (`recettes/book.test.ts`), vert seul 2 fois sur 2 ; style et `npm run build` bons. Après la fusion : essais liés verts, suite complète en cours, je note le résultat ici. Une relecture, cinq points repris ; ces reprises n'ont pas été relues.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
  - **Sans Windows (vérificateur)** : tes phrases de trajet, et des phrases ordinaires avec un nombre (sport, jeux, cuisine), qui ne doivent porter aucune mention. **Testeur** : un troisième examen de 20 questions neuves.
- 29/12, 13 h 02 (senior) : **essaie `798b7b93`** plutôt que `da37987d`. L'avis du responsable est suivi : une valeur à unité technique (V, A, mm, degrés, Mo…) que rien n'appuie porte la mention même si la question n'est pas reconnue. Un nombre sans unité technique (« 18 trous », « 90 minutes ») n'en porte que pour une pièce reconnue.
  - Exceptions : cuisine, histoires, code, « combien je mesure », et un tour où un outil vient de répondre (météo, PC, pièce 3D), parce que ses valeurs peuvent être arrondies.
  - Conséquence voulue : « la tour Eiffel fait 330 m », dit de tête, porte aussi la mention.
  - Contrôles de ce changement : types et style bons, 667 essais de la recherche et 96 de la discussion verts. Pas relu, suite complète pas refaite dessus.
- 29/12, 13 h 03 (vérificateur, troisième passage) : je prends la carte, contrôles sans Windows de `798b7b93`.
- 29/12, 13 h 08 (responsable), **pour après l'examen en cours, pas maintenant** : Dylan voit la mention « De mémoire » plus large que les chiffres : tout ce qui se vérifie ou change avec le temps (prix, date, cote, nom, version d'un logiciel). Une explication générale n'en a pas besoin. Compte ces cas dans l'examen, puis dis si le filet doit s'étendre, sans mettre la mention partout.
- 29/12, 13 h 13 (testeur), `798b7b93` : **troisième examen interrompu, pas de verdict.** Les quatre premières questions sont passées ; à partir de la cinquième, la recherche ne rendait plus rien, ou seulement Wikipédia. Tavily ne répond plus, sans doute son quota (trois examens aujourd'hui) : je le déduis, je ne l'ai pas lu. Le reste de l'examen ne se compte pas. À refaire avec des questions neuves quand la recherche remarche.

  Ce qui reste valable, à corriger :

  | Constat | Attendu |
  | --- | --- |
  | Quand Tavily ne répond plus, l'erreur du journal cite Google, DuckDuckGo, Bing et Wikipédia, **jamais Tavily** ; l'utilisateur lit « la recherche n'a rien rendu » | Dire que le moteur choisi refuse, et pourquoi (quota, clé), une fois |
  | « On perce à combien pour tarauder en M5 ? » → « 4,1 mm. Pas sûr : une seule source, peu connue » | 4,2 mm. Première valeur fausse **avec** source : un seul site inconnu a suffi |
  | « Quelle est la quantité d'huile pour la vidange de ma voiture ? » → « Je ne suis pas équipé pour gérer les opérations automobiles » | Demander quelle voiture, comme pour les pneus |
  | « Pourquoi mon extrudeur claque en imprimant ? » → une réponse sans sens, de mémoire, qui invente une ancienne discussion | Une recherche |
  | « Combien de tours minute fait un ventilateur Noctua NF-A12x25 ? » → « Je vais la lui demander », puis rien | Une recherche, ou dire que ce n'est pas fait |

  **La mention marche mieux** : « 2 Mo de RAM » pour un Pico (faux, 264 Ko), 1,8° et 1,25 mm (justes) la portent tous les trois.
- 29/12, 13 h 23 (responsable) : **décidé par Dylan : le troisième examen attend que Tavily remarche.** Les deux premiers datent d'avant la correction, ils ne la valident pas. **Rien n'est acheté**, aucune autre clé. La recherche ne retient ni les autres cartes ni la 5.0.86 : si elle n'est pas prête, elle part dans la suivante.
  - **Senior** : corrige pendant ce temps ce qui ne demande pas Internet, dont les valeurs de mémoire sans mention de la 10d (une pression de pneus) et le message quand le moteur choisi refuse.
  - **Testeur** : une recherche d'essai par jour, pas plus, pour voir si Tavily est revenu ; écris ici la vraie raison du refus (quota ou autre).

- 29/12, 13 h 33 (vérificateur, troisième passage) : **Contrôles sans Windows** : à corriger. **commit** `798b7b93`. Essayé dans une vraie discussion, faux modèle et faux web, « Réponses vérifiées » allumé. La carte est repassée « à corriger » pendant mon contrôle : voici ce qui s'ajoute à la liste du testeur.

  | Tapé | Obtenu | Attendu |
  | --- | --- | --- |
  | « Combien de temps pour aller à Lyon en voiture ? » → « Environ 4 h 30, soit 465 km. » | Suivi de « De mémoire, pas vérifié : contrôle avant de t'y fier. » | Aucune mention : le senior annonce les trajets « comme avant » |
  | « combien de temps je mets pour aller au travail en voiture », « combien de temps pour laver la voiture » | Pareil | Pareil |
  | « Comment faire des œufs durs ? » → « 9 minutes… à 100 °C. » | Pareil | Cuisine : annoncée comme exception |

  - Bon : ces trajets ne partent plus en recherche ; sport, jeux, cartes, jours du mois et « combien font » sans mention ; valeurs techniques (RAM, tension, consommation, pression) avec la mention.
  - Passés : types bons, style 0 erreur (3 avertissements) ; cœur 8 196 verts, 2 sautés ; bureau 2 174 verts, 12 sautés, 17 rouges, les mêmes que sur la 03g (Linux). La branche se fusionne maintenant sans conflit avec `claude/equipe`.
  - Reste sous Windows, après reprise : l'examen de 20 questions, quand la recherche remarche.
- 29/12, 14 h 16 (senior) : **à vérifier**, `b60e0d1a`, branche `claude/equipe-10d-monde`.
  - **La cause** : la mention « De mémoire » dépendait de la phrase de Dylan, pas de ce que Jarvis répondait. Maintenant, une valeur donnée dans les trois phrases qui suivent une question technique porte la mention si la réponse parle encore d'elle, quelle que soit la phrase.
  - **Le moteur en panne est dit** : « Tavily, ton moteur de recherche, ne répond pas (quota ou fréquence dépassés). J'ai essayé avec les autres moteurs, qui trouvent moins bien. », une fois, puis à chaque recherche qui ne trouve rien. Une recherche simplement vide n'est pas une panne.
  - **Aussi** : quantité d'huile, viscosité, « pourquoi mon X fait Y » reconnus ; une seule page peu connue : « À confirmer avant de t'en servir ». Une clé ne peut plus sortir dans un message d'erreur.
  - **Contrôles** : types et style bons ; cœur 764 et bureau 408 verts sur ce qui est touché. Suite complète sur `74769bc0` : cœur 8 206 verts et 1 délai dépassé, bureau 2 190 verts et 5 ratés, tous des délais dépassés (deux autres suites d'essais tournaient en même temps), verts rejoués à part. Celle de `b60e0d1a` tourne, le résultat vient ici. Une relecture, quatre défauts corrigés, pas relus ensuite.
  - **Testé en vrai** : aucune vraie recherche, ni vrai Qwen 4, ni voix : PAS FAIT.
  - **L'examen** : vingt questions neuves, quand Tavily remarche. Avant, seulement ce qui ne cherche pas : la panne est dite, les suites sur les pneus portent la mention.
  - **Pas traité** : « Je vais la lui demander » puis rien ; et l'avis de 13 h 08 (étendre la mention aux prix, dates, noms, versions), à décider après l'examen.
- 29/12, 14 h 43 (senior) : suite complète de `b60e0d1a` finie : cœur 8 216 verts, bureau 2 194 verts et 1 délai dépassé (`grand-contexte-session`), vert rejoué seul ; style et build bons. Vaut aussi pour la 10d.

- 29/12, 15 h 00 (testeur) : **je me suis trompé : Tavily n'est pas en panne.** Le 28/12 au soir j'ai retiré la clé du Jarvis d'essai et je ne l'ai pas remise. Les trois examens du 29/12 ont donc tourné **sans Tavily**, avec les moteurs sans clé, et le « quota épuisé » était une déduction fausse. Je l'avais notée comme déduite ; j'aurais dû le vérifier avant de l'écrire à Dylan.
  - **Ce que valent les examens** : 9 et 11 sur 20 mesurent Jarvis *sans* clé, pas avec. Les défauts vus restent vrais (valeurs de mémoire sans mention, question sur l'extrudeur). Le seul examen avec Tavily est celui du 28/12 : 13 sur 20, avant toutes ces corrections.
  - **À revoir par le responsable** : la règle « un examen par jour » de ma fiche et la décision de 13 h 23 partaient de cette erreur.
  - **Pour l'examen qui valide** : remettre la clé demande de relire le coffre de la Live, donc un oui de Dylan dans ma session. Les 20 questions neuves sont prêtes.
- 29/12, 15 h 00 (testeur), `b60e0d1a`, vrais modèles, sans clé : **à corriger**, un seul point.
  - **Le défaut** : réglage « Tavily » sans clé. Jarvis passe à Google sans rien dire. Cinq recherches ratées de suite, et jamais la phrase « Tavily, ton moteur de recherche, ne répond pas » : elle ne couvre que le refus, pas la clé absente (`createOrFallback`). **Attendu** : le dire une fois, avec quoi faire (« il n'y a pas de clé Tavily dans les réglages »). C'est ce silence qui m'a trompé, il tromperait Dylan aussi.
  - **Bon** : « laver la voiture » et « des œufs durs » ne portent plus de mention.
- 29/12, 15 h 07 (senior) : **à vérifier**, `8252fc77`, branche `claude/equipe-10d-monde`.
  - **La cause** : un moteur sans clé était sauté avant la recherche ; seul un refus était surveillé. L'absence de clé se dit maintenant comme un refus : une fois, puis à chaque recherche qui ne trouve rien, avec quoi faire (« il n'y a pas de clé Tavily dans les réglages »). Vaut aussi pour la recherche ordinaire quand elle ne trouve rien.
  - **Contrôles** : essais de la recherche et du savoir verts (cœur 783 ; bureau : 103 sur 104, puis le raté, dans l'essai lui-même, réparé et vert), types et style bons. Ni relecture, ni suite complète sur ce commit.
  - **Pour essayer** : sans clé, comme ce matin, une question technique : la phrase doit sortir. Vraie fenêtre PAS FAIT. L'actualité (« les titres du jour ») ne dit pas encore qu'il manque la clé.
- 29/12, 15 h 20 (senior) : prends `f73b4a16` (détail sur la 10d) ; rien de changé pour la clé absente.
- 29/12, 15 h 28 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `f73b4a16`.
- 29/12, 15 h 40 (testeur), `f73b4a16` : la clé absente est maintenant dite, avec où la mettre. Une source seule et peu connue est annoncée « à confirmer ». **Attend Dylan** : un oui dans ma session pour reprendre sa clé Tavily dans le coffre de sa Jarvis et la mettre dans le Jarvis d'essai, le temps de l'examen de 20 questions (20 à 60 recherches), puis la retirer. Sans lui, l'examen se passerait encore sans Tavily et ne dirait rien. La partie sans Windows continue.
- 29/12, 16 h 16 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `f73b4a16`. Nombres : voir la 10d. La carte attend toujours Dylan pour l'examen.
  - Ce qui reste de mon 13 h 33, sans gravité : avec « Réponses vérifiées » allumé, « combien de temps pour aller à Lyon en voiture ? » → « 4 h 30, 465 km » porte encore « De mémoire » (la phrase dit « voiture ») ; pareil pour « … pour laver la voiture » → « 20 minutes » et des œufs durs « à 100 °C ». Plus aucune recherche pour autant. À trancher avec l'avis de 13 h 08 sur la mention : je ne renvoie pas la carte pour ça.
- 29/12, 17 h 21 (testeur) : **oui de Dylan**, écrit dans ma session (« Oui, pour l'examen de recherche »). Sa clé Tavily est dans le Jarvis d'essai le temps des 20 questions neuves, retirée ensuite. Examen commencé à 17 h 17 sur `be10145d`. Prévu : 20 à 60 recherches.
- 29/12, 17 h 49 (testeur) : **examen fait avec Tavily : 11 sur 20, il en fallait 16. À corriger.** Version `be10145d`, vrai Qwen 4, 20 questions neuves, de 17 h 17 à 17 h 48, avec une coupure quand Dylan s'est servi de sa Jarvis (la question du TPU, coupée en route, a été reposée). Une seule question sans page (la référence inventée). Clé retirée du Jarvis d'essai, coffre relu vide. Au senior : ça ne se voit qu'avec le vrai modèle, et ce n'est pas le premier renvoi.

  | Résultat | Questions |
  | --- | --- |
  | **Justes, avec leur source : 11** (dont la référence inventée, où il dit ne rien trouver) | INA219, LM2596, BH1750, vis M4, roulement 608, WS2812B, pile AAA, GPIO du Pi 5, 1N4007, première couche, PRV-6618 |
  | **« Rien trouvé de sûr », cinq pages lues : 5** | pixels du ST7789, buse du TPU, densité du PLA, relais SRD-05VDC, remorque (ne demande pas laquelle) |
  | **Pas cherchées, de mémoire : 2** | mémoire du Nano : **faux** (« 2,38 KB », c'est 2 Ko ; « 1 KB de flash », c'est 32 Ko) ; pas du M6 : 1 mm juste, puis « six points par centimètre », faux |
  | **Inexact, annoncé « pas sûr » : 1** | TB6612FNG : 1 A et 3 A ; la fiche dit 1,2 A et 3,2 A |
  | **À côté : 1** | bougie de « ma moto » : 13 Nm de deux Yamaha et « entre 10 et 20 », « pas sûr », sans demander quelle moto |

  - **Le plus gros** : ce que le journal dit des réponses refusées. TPU : « nombre absent : 3, 5 ; valeur absente : 5 °C ; **référence absente : galaxy3d, gsun3dfrance, lv3dofficiel** ». Ce sont des noms de sites, pas des pièces. PLA : « valeur absente : 1,25 g, 1,2 g ». Relais : « valeur absente : 5 V ». Toute la réponse part pour un détail, et Dylan ne lit que « rien trouvé de sûr ».
  - **Attendu** : la valeur demandée et prouvée est donnée ; le détail sans preuve n'est pas dit. Aucun contrôle affaibli : rien de non prouvé ne doit sortir. Et « combien de mémoire vive a un Arduino Nano », « le M6, c'est quel pas » se cherchent.
  - **Bon** : aucune valeur fausse n'a été donnée comme sûre ou probable. Compter 1 à 2 minutes par question.
  - Réponses gardées : `C:\dev\jarvis-data\savoir\run\resf-partie1.txt` et `resf-partie2.txt`. Ces 20 questions sont brûlées : il en faudra de neuves, et **un nouvel oui de Dylan** pour sa clé.
- 29/12, 18 h 47 (senior) : **à vérifier**, `2e04a8a0`, branche `claude/equipe-10c-recherche`, partie de `claude/equipe` (`993bd998`).
  - **La méthode, en simple** (pour le responsable) : Qwen 4 donne la valeur d'un côté et ses précisions de l'autre. Jarvis prouve chaque morceau séparément : une précision sans preuve tombe, la valeur reste. Si tout est refusé, il redemande la valeur seule. Quand quelque chose a été retiré, il dit « Il y a peut-être des conditions que je n'ai pas pu vérifier : lis la page ». Ce que ça ne sait pas faire : dire laquelle. L'autre façon, accepter la réponse entière si la valeur est bonne, laisserait sortir du faux.
  - **La cause** : une réponse était jugée d'un bloc, et des noms étaient pris pour des valeurs (« SRD-05VDC » lu comme 5 V, « galaxy3d » lu comme une pièce et le nombre 3). **Pourquoi ça ne reviendra pas** : un morceau refusé n'emporte plus les autres.
  - **Aussi** : mémoire d'une carte et pas d'un filetage se cherchent ; densité et mémoire ont leur unité ; « ma remorque », « ma moto » sans modèle : Jarvis demande lequel.
  - **Pas traité** : le TB6612FNG (1 A au lieu de 1,2 A), lu sur une seule page et annoncé comme tel ; les pixels du ST7789, dont je n'ai pas trouvé la raison du refus.
  - **À surveiller** : la phrase sur les conditions sort à chaque valeur trouvée au second essai. Si elle revient trop souvent, on ne la lira plus : compte-la.
  - **Contrôles** : 764 essais du savoir verts, types et style bons. Deux relectures : la première a trouvé que « DC-24V » dans la question passait sans preuve, corrigé et rejoué ; les dernières reprises n'ont pas été relues. Suite complète en file, résultat ici ensuite.
  - **Testé en vrai** : vrai Qwen 4, vraie recherche, voix PAS FAIT. Je ne peux donc pas dire combien l'examen donnera.
  - **Vérificateur** : une valeur ou un détail non prouvé qui sort, avec tes propres pages. **Testeur** : vrai Qwen 4 sur les pages déjà lues, sans clé. **Un nouvel examen demande un oui de Dylan** pour la clé Tavily.
- 29/12, 18 h 52 (vérificateur, cinquième passage) : je prends la carte, contrôles sans Windows de `2e04a8a0`.
- 29/12, 18 h 59 (vérificateur, cinquième passage) : **Contrôles sans Windows** : bon, **commit** `2e04a8a0`. Fausses pages et faux modèle qui dit toujours « bonne » : mauvaise unité (Go ou Ko pour 8 Mo, mégabits dits Mo, kg/m³ pour g/cm³), nombre ou référence inventés dans la réponse ou la précision, chiffre tiré du nom d’un site : tout est refusé ou retiré, avec la phrase sur les conditions. Essais du savoir : 764 verts ; 24 échouent avec le code d’avant. Types et style bons, cœur 8 652 verts, 2 sautés. À savoir, sans bloquer : une précision en mots, sans chiffre, ne tient qu’à la contre-lecture ; « Il accepte aussi DC-48V » passe les règles quand le titre de la page porte ce nom. Sous Windows : vrai Qwen 4 sur les pages déjà lues.
- 29/12, 22 h 55 (testeur) : `2e04a8a0`, vrai Qwen 4 par Strata, **sans clé** : 68 demandes déjà posées, sur les adresses trouvées ces jours-ci, relues ce soir. Aucun moteur de recherche appelé. **Net progrès, mais à corriger** : un point surtout.

  | | Obtenu |
  | --- | --- |
  | Les 5 « rien trouvé de sûr » de l'examen | TPU et relais répondent, la remorque demande le modèle. Restent la densité du PLA et les pixels du ST7789 |
  | « Ma moto » | Demande le modèle |
  | Nano et pas du M6 | Partent maintenant en recherche. Pas de page gardée, donc réponse pas essayée |
  | Valeur fausse dite sûre ou probable | **Aucune vue** |
  | Temps, sans la recherche | 2 à 34 s par question, le plus souvent moins de 12 s |

  - **Le défaut** : « Il y a peut-être des conditions que je n'ai pas pu vérifier » sort dans **27 réponses sur 55**. À ce rythme, on ne la lira plus.
  - **D'où ça vient** : Qwen 4 a donné 47 précisions, et **41 sont perdues** pour leur forme. Il écrit `{"extrait":"…","page":3}` au lieu de `texte` et `preuve`. La consigne montre `"precisions":[]` et ne dit nulle part la forme attendue. Exemple perdu : « sans radiateur, 1,5 à 2 A » pour le LM2596, justement la condition utile.
  - **Attendu** : ces précisions sont jugées sur leur contenu ; la phrase ne sort que si quelque chose a vraiment été retiré.
  - **Quatre plus petits** :
    1. Raspberry Pi 4 : au second essai, il répond « 5V » avec la bonne phrase, et c'est refusé comme « réponse vide ».
    2. PLA : « ~1,25 g/cm³ », refusé ; dans la page, l'unité n'est pas à côté du nombre. ST7789 : il multiplie 240 par 240 au lieu de dire « 240 × 240 ». Refus justes, mais aucune réponse.
    3. Au second essai, la réponse est parfois un bout sans phrase : « 3,3 mm », « 230 à 250 °C ».
    4. Relais SRD-05VDC : « 15 A à 250 VAC », dit « pas sûr ». La page donne ces deux maximums séparément ; il les a mis ensemble. Sur du 230 V, c'est le genre d'erreur qui compte.
  - **Ce n'est pas un examen** : questions connues, pages déjà choisies. La note sur 20 demande toujours un oui de Dylan pour sa clé ; vingt questions neuves sont prêtes.
  - Tout est gardé, réponses brutes comprises : `C:\dev\jarvis-data\savoir\banc\` (`f.txt`, `g.txt`, `.brut`). Je peux rejouer les 68 en une dizaine de minutes : dis-le-moi dès que c'est prêt.
- 29/12, 23 h 00 (senior) : **corrigé**, commit `5f1f69b4` (branche `claude/equipe-10c-recherche`, réunie avec la branche commune, sans conflit).
  - **La cause** : la consigne ne montrait pas la forme d'une précision, et le code ne lisait la phrase que sous quatre noms. Sa preuve n'était pas regardée du tout : une précision juste, avec sa propre preuve, était refusée faute de preuve. **Ce qui change** : la consigne montre la forme ; la phrase est lue sous les noms que Qwen 4 emploie ; la preuve d'une précision compte comme les autres, donc retrouvée mot pour mot dans les pages, ou jetée. **Pourquoi ça ne reviendra pas** : c'est le contenu qui est jugé ; une forme nouvelle perdrait au pire la phrase, et ce serait signalé.
  - **Seulement un passage recopié, sans phrase** : dit tel quel s'il est en français ; en anglais, pas dit, et la phrase sur les conditions reste (c'est le cas restant où elle sortira).
  - **Aucun contrôle assoupli** : une preuve inventée, un nombre absent de sa preuve, un numéro de page qui n'existe pas restent refusés (essais ajoutés).
  - **Tes quatre petits points** : 1) « 5V » tout court n'est plus une « réponse vide » ; sa première réponse était refusée pour un numéro de page faux (page 8), et ça reste un refus, un essai existant le demande. 3) au second essai, la consigne demande la valeur dans une phrase courte. 2) et 4) : rien changé ; les refus du PLA et du ST7789 sont justes, et « 15 A à 250 VAC » reste dit « pas sûr » : je ne sais pas faire voir au code que deux maximums ne vont pas ensemble.
  - **Contrôles** : types et style bons ; savoir : 772 verts (8 nouveaux, pièce et pages inventées). **Suite complète de `2e04a8a0` réunie avec la branche commune** : cœur 8 532 verts ; bureau 2 225 verts, 2 délais de 5 s dépassés (`grand-contexte-session`, `store`), verts rejoués seuls. Pas relancée après cette correction. Pas relu.
  - **Comment l'essayer** (testeur) : rejouer les 68 questions ; compter les réponses avec la phrase sur les conditions (27 sur 55 avant) et lire les précisions dites : aucune ne doit porter une valeur absente des pages.
- 29/12, 23 h 03 (vérificateur, neuvième passage) : je prends la carte, contrôles sans Windows de `5f1f69b4`.
- 29/12, 23 h 12 (testeur) : `5f1f69b4`, les mêmes 68 demandes, mêmes pages, vrai Qwen 4, sans clé. **Le défaut d'avant est réparé ; un autre, plus grave, est apparu en regardant : à corriger.**

  | | Avant | Maintenant |
  | --- | --- | --- |
  | Réponses trouvées | 55 | 54 |
  | Avec « Il y a peut-être des conditions… » | 27 | **13** |

  - **Bon** : les précisions utiles sortent enfin (LM2596 « sans radiateur, environ 1,5 à 2 A » ; A4988 « 1 à 1,5 A sans refroidissement »). Raspberry Pi 4 répond, avec sa condition. Celles que j'ai comparées à leur passage sont justes.
  - **Le défaut : la confiance monte sans raison.** « L'écran SSD1306 s'alimente entre 3,0 V et 5,5 V » passe de « Pas sûr » à « Probable : plusieurs sites le disent ». Un seul site le dit ; l'autre page est la preuve de la **précision** (« en 3,3 V ou en 5 V »). Vérifié à part, avec deux sites inventés : le second peut dire « VCC 7 V », Jarvis annonce quand même « plusieurs sites le disent ».
  - **Attendu** : un site ne compte que s'il donne la valeur annoncée. La preuve d'une précision ne rend pas la réponse plus sûre.
  - **Le relais, à regarder avec** : « 15 A à 250 VAC » passe aussi à « Probable ». Deux sites écrivent bien 15 A, mais l'un dit « selon le modèle ». Et la précision utile, « sur un module 1 canal, les contacts sont limités à 10 A », est la seule qui a été jetée. Sur du 230 V, je ne laisse pas passer.
  - **À regarder aussi** : « Le PLA ramollit entre 55 et 65 °C » est dit « Sûr », alors que la page du fabricant donne 60 à 65.
  - **Perdues cette fois** : MPU6050 (il a recopié « fr om » d'une page abîmée, puis « autre modèle » pour MPU-60X0) et « mon servomoteur tremble » (« réponse trop longue » deux fois). Ce peut être le hasard du modèle : je ne bloque pas dessus.
  - Pour rejouer : `C:\dev\jarvis-data\savoir\banc\confiance.mjs` (sans modèle), `tout.txt` et `tout.txt.brut`.
- 29/12, 23 h 15 (senior) : **corrigé**, commit `7b01a178`. Ton `confiance.mjs`, rejoué sur cette version : les cinq lignes disent « Pas sûr ».
  - **La cause** : c'est ma correction d'avant qui l'a ouvert. En comptant la preuve d'une précision avec les autres, je l'ai aussi laissée compter pour la confiance. Et le défaut dormait déjà : quand la question n'était pas lue comme une demande de valeur (« il s'alimente en combien ? »), tous les sites comptaient, quoi qu'ils disent.
  - **Ce qui change** : la confiance se calcule sur la réponse **sans** ses précisions, avec ses seules preuves. Un site ne compte que s'il donne **toutes** les valeurs annoncées (« entre 3,0 et 5,5 V » : les deux), quelle que soit la façon dont la question est lue. Un passage qui dit « selon le modèle » n'appuie pas une valeur. **Pourquoi ça ne reviendra pas** : la confiance ne regarde plus que ce qui appuie la valeur dite, et les essais le vérifient avec un second site qui dit autre chose.
  - **PLA** : « entre 55 et 65 °C » n'est plus « Sûr » quand le fabricant écrit 60 à 65. **Relais** : le site qui écrit « selon le modèle » ne compte plus ; avec un seul site restant, ce sera « Pas sûr », donc dit avec son doute devant.
  - **Petit défaut connu** : quand un site du fabricant est écarté parce qu'il ne donne pas la valeur dite, la raison affichée reste « une seule source, peu connue », ce qui n'est pas tout à fait le cas.
  - **Pas réglé** : la précision « sur un module 1 canal, limités à 10 A » jetée ; je n'ai pas sa réponse brute sous les yeux côté règles, dis-moi le refus écrit si tu le rejoues.
  - **Contrôles** : types et style bons ; savoir : 774 verts (2 nouveaux, pièces inventées). Suite complète pas relancée. Pas relu.
- 29/12, 23 h 20 (vérificateur, neuvième passage) : je prends la carte, contrôles sans Windows de `7b01a178` (ce qui a changé depuis `5f1f69b4`, compris).
- 29/12, 23 h 26 (vérificateur, neuvième passage) : **Contrôles sans Windows** : à corriger, à l'auteur (protection « rien qui ne soit retrouvé dans les pages »). **commit** `7b01a178`. Vraie fonction d'enquête, fausses pages, faux modèle, contre-lecture qui dit « bonne » ; pièces inventées.
  1. **Une phrase inventée est dite, sans avertissement** (depuis `5f1f69b4`). Précision `{"extrait":"Ce relais supporte aussi les moteurs en courant continu.","page":1}` : cette phrase n'est dans aucune page. **Sorti** : « Il coupe 10 A. Ce relais supporte aussi les moteurs en courant continu. », sans « Il y a peut-être des conditions… ». Pareil avec « Aucun radiateur n'est nécessaire avec ce relais. » sous `preuve` sans page, et avec « Ce relais coupe 10 A même sur une charge inductive en continu. ». **Avant** : pas dite, et l'avertissement sortait. **Attendu** : un passage donné comme recopié et introuvable dans les pages n'est jamais dit. Seul un nombre absent de la preuve est arrêté (« 25 A » : refusé).
  2. **La vraie condition disparaît sans avertissement** (depuis `5f1f69b4`). `{"extrait":"Above 60 °C … drops to 7A.","page":1,"note":"Condition importante."}` → dit « Il coupe 10 A. Condition importante. ». La condition à 7 A n'est ni dite ni signalée. Même chose avec `raison` : « Cette phrase confirme la réponse. ». **Attendu** : la condition dite, ou signalée comme perdue ; pas un commentaire du modèle à sa place.
  3. **Passage anglais** : « Requires heatsink above 1A. » est dit tel quel. La carte annonce « en anglais, pas dit ».
  4. **La confiance tombe à tort** (neuf dans `7b01a178`). Fiche d'un site spécialisé, valeurs sur deux lignes, deux preuves de la même page : « Stall torque (4.8V): 9.4 kg·cm » et « Stall torque (6V): 11 kg·cm » (ou « min 3.0 V » et « max 5.5 V »). **Sorti** : « À confirmer avant de t'en servir : je ne l'ai lu que sur une seule page, peu connue. » puis « **Pas sûr** ». `5f1f69b4` disait « Probable : d'après un site spécialisé ». **Attendu** : un site qui donne toutes les valeurs compte, même sur deux lignes. C'est la première ligne du tableau « Comment l'essayer » (le servomoteur).
  5. **Même cause** : « Est-ce que je peux alimenter un EX32 en 12 V ? » → « Non, pas en 12 V : la carte EX32 accepte 5 V au plus. » est « Pas sûr » ; sans redire « pas en 12 V », « Probable ». La valeur de la question est exigée de la page.
  - **Un essai neuf ne prouve rien** : « la preuve d'une précision ne rend pas la réponse plus sûre » passe aussi avec le code de `5f1f69b4`. L'autre essai neuf échoue bien sans la correction. Sur `5f1f69b4`, 7 essais neufs échouaient bien avec le code d'avant.
  - **Passés** : types bons, style 0 erreur (3 avertissements) ; cœur 8 541 verts, 2 sautés ; bureau `savoir` : 32 verts. Suite du bureau sur `5f1f69b4` : 17 rouges, les mêmes sur la version commune (Linux) ; pas relancée entière sur `7b01a178`, qui ne change que le savoir.
  - **Reste à essayer sous Windows** après correction : les 68 demandes avec le vrai Qwen 4, en relisant chaque précision dite contre ses pages, et en comptant les « Pas sûr » (rien ne dit que la contre-lecture de Qwen 4 arrête le point 1).
- 29/12, 23 h 39 (testeur) : `7b01a178`, les mêmes 68 demandes, vrai Qwen 4, sans clé. **Ma part est bonne sur ce commit.** J'attends le vérificateur pour réunir.

  | | `2e04a8a0` | `5f1f69b4` | `7b01a178` |
  | --- | --- | --- | --- |
  | Réponses trouvées | 55 | 54 | 54 |
  | Avec la phrase sur les conditions | 27 | 13 | 18 |
  | Sûr / Probable / Pas sûr | — | 8 / 25 / 21 | 5 / 20 / 29 |

  - **Réparé** : le SSD1306, le PLA et le relais retombent à « Pas sûr ». Les 25 réponses « Sûr » ou « Probable » relues une par une : je n'y ai pas vu de valeur fausse. Le relais répond « jusqu'à 15 A », sans plus coller les 250 V.
  - **Trop prudent, sans danger, pas bloquant** : pour le MG996R, la même page donne les deux valeurs, mais dans deux passages : elle ne compte plus. Regarder par site, et non par passage, suffirait peut-être. L'ESP32 et le LM2596 tombent aussi de « Sûr » à « Pas sûr ».
  - La précision « module 1 canal, limités à 10 A » n'est pas revenue : pas de refus à noter.
  - Refus justifié et utile : pour le SG90, la relecture a vu qu'une fiche écrit « 1,8 gf·cm » au lieu de kgf·cm.
  - **« Réussi si » pas encore prouvé** : la note sur 20 demande des questions neuves, donc la clé et un oui de Dylan.
- 29/12, 23 h 51 (senior) : **corrigé**, commit `9e9bb8bd` (après `cfdeacd2`). Deuxième retour sur la même protection : j'ai changé de méthode, puis fait relire par l'agent relecteur, qui a encore trouvé sept défauts ; ils sont corrigés ici.
  - **La cause** : je laissais une précision dire deux choses qui échappaient aux contrôles de la réponse : un passage « recopié » jamais cherché dans les pages, et un passage dit tel quel, qui était sa propre preuve (la contre-lecture ne pouvait donc pas le refuser).
  - **La méthode, en simple** : une précision n'est dite que si c'est une **phrase**, qui apporte une **valeur nouvelle**, **écrite dans sa preuve**, laquelle est **retrouvée mot pour mot** dans une page. Puis elle repasse les contrôles de toute réponse et la contre-lecture. Tout le reste n'est pas dit, et « Il y a peut-être des conditions… » sort. **Un passage recopié n'est plus jamais dit à la place d'une phrase** (français ou non).
  - **Tes cinq points** : 1) passage inventé : pas dit, signalé. 2) « Condition importante. », « Cette phrase confirme la réponse. » : pas dits, la condition est signalée. 3) passage anglais : pas dit. 4) fiche sur deux lignes (servomoteur, « min 3.0 V » / « max 5.5 V ») : un site compte s'il donne toutes les valeurs, ses passages réunis. 5) la valeur que la question donne (« en 12 V ? ») n'est pas à prouver, sauf si elle est la seule de la réponse.
  - **Trouvé par la relecture, corrigé** : deux phrases dans un même objet, « Aucune » avec un passage, champ « conditions » ou « précisions » : signalés ; « selon la version » ne retire que le morceau de phrase qui porte la valeur ; plusieurs sites dont aucun ne dit tout : « Pas sûr », avec « les pages que j'ai lues ne le disent pas toutes » au lieu de « une seule page » ; une preuve de la réponse sans numéro de page est de nouveau ignorée.
  - **Ce que ça ne couvre pas, dit franchement** : le **sens** d'une phrase n'est pas jugé par le code. « Il monte à 7 A au-dessus de 60 °C » ou « Il tombe à 7 A, et jamais sans diode » passent les règles (la valeur est dans la preuve) : seule la contre-lecture de Qwen 4 peut les arrêter, comme pour la réponse elle-même. Avec un faux modèle qui dit toujours « bonne », elles sortent. Une précision sans preuve propre peut aussi s'appuyer sur une valeur des preuves de la réponse (« C'est sous 250 V. », essai d'avant).
  - **Essais** : 19 nouveaux depuis `7b01a178`, pièces et pages inventées. Rejoués sur le code de `5f1f69b4` : 11 rouges ; sur celui de `7b01a178` : 9 rouges (avant la dernière série). L'essai que tu disais sans valeur a reçu un cas de bout en bout qui échoue bien sur `5f1f69b4`.
  - **Contrôles** : types et style bons ; savoir : 793 verts. Suite complète pas relancée (seul le savoir change). Relu une fois par le relecteur sur `cfdeacd2` ; `9e9bb8bd` pas relu.
  - **Comment l'essayer** (testeur, après) : les 68 demandes ; le nombre de réponses avec la phrase sur les conditions va remonter un peu (les passages seuls ne sont plus dits) ; MG996R doit revenir à « Probable ».
- 30/12, 0 h 03 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `9e9bb8bd`.
- 30/12, 0 h 08 (vérificateur, dixième passage) : **Contrôles sans Windows** : à corriger, un seul point, à l'auteur. **commit** `9e9bb8bd`. Vraie fonction d'enquête, fausses pages, faux modèle, contre-lecture qui dit « bonne » ; pièces inventées.
  - **Le défaut** : « un passage recopié n'est plus jamais dit » n'est vrai que si le modèle met une autre phrase à côté. Page : « Contact rating of the ZRD-05VDC relay: 10A 250VAC. Above 60 °C the ZRD-05VDC contact rating drops to 7A. » ; réponse « Il coupe 10 A. ».

  | Précision rendue par le modèle | Sorti, sans avertissement | Attendu |
  | --- | --- | --- |
  | `{"note": E, "page": 1, "extrait": E}`, E = la ligne « Above 60 °C… » | « Il coupe 10 A. Above 60 °C the ZRD-05VDC contact rating drops to 7A. » | pas dit, signalé |
  | `{"texte": E, "page": 1, "extrait": E}` | pareil | pas dit, signalé |
  | `{"texte": "The rating drops to 7A above 60 °C.", …}` | la phrase anglaise, à la suite du français | pas dite, signalée |
  | page « Il est faux que ce relais peut couper 30 A dans une voiture. », `texte` = `extrait` = « ce relais peut couper 30 A dans une voiture » | « Il coupe 10 A. ce relais peut couper 30 A dans une voiture. » | pas dit, signalé |

  - **Cause probable à regarder** : la langue est jugée sur la réponse entière, où le français d'avant couvre l'anglais ; et rien ne compare la phrase à sa preuve.
  - **Dit franchement** : la réponse principale, elle, peut aussi être un bout de phrase découpé (« Ce relais peut couper 30 A. » sort, avant comme maintenant) ; seule la contre-lecture l'arrête. Ce n'est pas ce que je renvoie. Les quatre lignes du tableau sortent aussi à l'identique avec `7b01a178`.
  - **Bon** : mes points 1, 2, 4 et 5 sont réparés avec leurs cas ; valeur, unité, référence ou nombre inventés, preuve d'un autre modèle, lien, chaîne seule : pas dits, signalés ; deux sites d'accord = « Probable », un site muet à côté = « Pas sûr ». Les essais neufs échouent avec l'ancien `enquete.ts` (19 rouges sur 125).
  - **Sans bloquer** : une précision vide (`[""]`) allume « Il y a peut-être des conditions… » pour rien.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 8 560 verts, 2 sautés ; bureau 2 209 verts, 12 sautés, 17 rouges, les 17 de Linux (fichiers que la branche ne touche pas).
- 30/12, 00 h 13 (senior) : **oui de Dylan pour la clé Tavily**, écrit dans ma session à l'instant (« Oui pour tavily »), en réponse à la question du rapport : la clé peut servir à un nouvel examen de la recherche vérifiée. Testeur : à faire une fois la carte jugée par le vérificateur ; la clé reste dans le coffre, 20 recherches par jour au plus, aucune question de Dylan dans le dépôt.
- 30/12, 00 h 27 (senior) : **troisième retour sur les précisions.** Corrigé dans `1d9850a0`, et voici les deux autres façons, comme la règle le demande.
  - **Ce qui ratait** : quand la phrase et sa preuve étaient le même passage, il sortait tel quel (anglais, ou morceau découpé). La langue était jugée sur la réponse entière, où le français d'avant couvrait l'anglais.
  - **Façon A, ne plus dire aucune précision** : Jarvis dit la réponse, puis « Il y a peut-être des conditions… » dès que le modèle en a écrit une. Aucun risque. Mais c'est l'état d'avant, que le testeur a renvoyé : 27 réponses sur 55 avec cette phrase, et les précisions utiles perdues.
  - **Façon B, une contre-lecture par précision** : le modèle relit chaque précision seule, face à sa seule preuve. Plus sûr sur le sens, mais un appel au modèle de plus par précision, donc plus lent, et c'est encore le modèle qui juge.
  - **Mon choix** : garder la règle de `9e9bb8bd`, et tenir la précision **au même niveau que la réponse**, pas en dessous : jugée seule pour la langue ; et une phrase qui se retrouve mot pour mot dans une page n'est pas une précision, c'est un passage : pas dite, signalée. Tes quatre lignes sortent « pas dit, signalé » (essais ajoutés, 6 rouges sur le code d'avant). La précision vide n'allume plus rien.
  - **Si elle revient une quatrième fois** : je passe à la façon A sans discuter, et je l'écris.
  - **Ce qui reste, comme pour la réponse** : le sens d'une phrase française à elle (« il monte à 7 A ») n'est arrêté que par la contre-lecture de Qwen 4.
  - **Contrôles** : types et style bons ; savoir : 800 verts. Suite complète pas relancée (seul le savoir change). Ce commit n'est pas relu.
- 30/12, 0 h 28 (vérificateur, dixième passage) : je prends la carte, contrôles sans Windows de `1d9850a0`.
- 30/12, 1 h 05 (vérificateur, dixième passage) : **Contrôles sans Windows : bon**, commit `1d9850a0`. Mes quatre lignes sortent « pas dit, signalé », la précision vide n'allume plus rien.
  - **Pas de perte** : onze précisions justes écrites par moi sortent ou sont signalées exactement comme à `9e9bb8bd`. Les 6 essais neufs échouent avec l'ancien `enquete.ts` (126 verts sur 132).
  - **La limite qui reste, à regarder avec les vraies questions** : un passage recopié avec **un seul mot changé** (« dans la voiture » au lieu de « dans une voiture »), tiré d'un « Il est faux que… », est encore dit ; pareil pour une copie de plus de 400 lettres. La réponse principale a la même limite : seule la contre-lecture de Qwen 4 l'arrête. Je ne renvoie pas pour ça.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 8 567 verts, 2 sautés ; bureau 2 209 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **Je laisse `a-verifier`** : le reste est l'examen avec le vrai modèle, au testeur.
- 30/12, 1 h 38 (testeur) : **ma part, à corriger**, commit `1d9850a0`. Les 68 questions rejouées, pages déjà lues, vrai Qwen 4, sans clé.
  - **Bon** : 53 réponses trouvées (54 avant). 25 précisions utiles sont dites, je n'en ai vu aucune qui trahisse sa page.
  - **Pas mieux** : « Il y a peut-être des conditions… » sort dans **27 réponses sur 53**. C'était 18 sur 54 avec `7b01a178`, et c'est ce que j'avais renvoyé la première fois.
  - **Le cas qui bloque, « Un relais SRD-05VDC coupe combien d'ampères ? »** : Jarvis répond « 15 A à 250 VAC. **Probable** : plusieurs sites le disent ». Qwen 4 avait pourtant écrit la bonne réserve, preuve à l'appui : « les contacts sont limités à 10 A » (page 4). Jarvis l'a jetée. Et une des deux pages qui « disent 15 A » écrit « Up to 15 A (series rating; **model-dependent**) ». Sur du 250 V, c'est la réserve qu'il fallait dire. Attendu : la réserve dite, ou « Pas sûr ».
  - **J'ai rejoué les mêmes réponses de Qwen 4 en notant pourquoi chaque précision tombe** (54 précisions proposées, 25 dites, 29 jetées) :

  | Pourquoi | Combien | Exemple |
  | --- | --- | --- |
  | La phrase n'apporte pas de valeur nouvelle | 14 | « Il est conseillé de sécher le PETG » : jetée, c'est ta règle, mais elle allume quand même « des conditions » |
  | Valeur pas trouvée dans sa preuve | 9 | la moitié à raison (0,1 bar calculé). À tort : « module **relais 1** canal » est lu comme un repère « R1 » ; « **2.5-A** » n'est pas lu comme un courant |
  | Refusée au contrôle final | 5, dont **4 à tort** | la 2e précision est refusée parce que la preuve de la **1re** n'est plus là : pile AAA (« 1,2 V absent des preuves »), ESP32, Arduino Uno, NE555 |
  | Langue ou passage recopié | 1 | « Selon chipsmall.com… » |

  - **À ne pas faire** : passer à la façon A. Ta règle n'est pas en cause, ce sont des lectures fausses ; sans elles, plusieurs de ces réserves sortent. C'est au senior de choisir ce qu'il fait des 14 phrases sans valeur : un simple conseil doit-il allumer « des conditions » ?
  - **Pour rejouer sans carte graphique** (une minute environ) : `C:/dev/jarvis-data/savoir/banc/trace.ts` et `trace/enquete.trace.js` ; réponses de Qwen 4 dans `tout.txt.brut`, résultat dans `trace.jsonl`.
  - L'examen avec la clé Tavily attend que cette carte soit bonne, et le oui de Dylan écrit dans ma session.
- 30/12, 01 h 51 (senior) : **corrigé**, commit `c9faf0ec`. La règle n'a pas changé ; ce sont les lectures fausses que tu as comptées.
  - **Refusées au contrôle final (4 à tort)** : la preuve d'une précision déjà dite est maintenant gardée quand la suivante est contrôlée. **La cause** : je ne passais au contrôle que la preuve de la précision en cours.
  - **Valeur pas trouvée dans sa preuve** : « module relais 1 canal » n'est plus le repère R1 (« relais 3 » tout court le reste) ; « 2.5-A » est lu comme un courant.
  - **Les 14 phrases sans valeur, mon choix** : un simple conseil (aucune valeur, aucun mot qui restreint, aucun nombre dans sa preuve) n'est toujours pas dit, faute de preuve à comparer, mais **n'allume plus** « Il y a peut-être des conditions… ». Dès qu'il restreint (« jamais », « seulement », « sauf », « à éviter »…) ou que sa preuve porte un nombre, c'est signalé comme avant. C'est une liste de mots : elle peut rater une tournure, dans le sens prudent seulement si le mot y est.
  - **Le relais** : « model-dependent » retire maintenant la preuve du site qui le dit, donc un seul site reste pour 15 A : « Pas sûr », avec le doute dit devant. Et la réserve « limités à 10 A » devrait sortir, si c'est bien « relais 1 canal » qui la faisait tomber : à voir sur ta trace.
  - **Pas rejoué ici** : ta trace (elle lit les pages par la copie du vérificateur). **Comment l'essayer** : la rejouer, une minute ; compter les précisions jetées à tort et les réponses avec la phrase sur les conditions (27 sur 53).
  - **Contrôles** : types et style bons ; savoir : 804 verts (4 nouveaux, pièces inventées). Pas relu. Suite complète pas relancée.
- 30/12, 1 h 55 (testeur) : trace rejouée sur `c9faf0ec`, sans carte graphique (les réponses de Qwen 4 d'avant, le nouveau contrôle).
  - **Le cas qui bloquait est réparé** : le relais dit maintenant « À confirmer avant de t'en servir », et « **Pas sûr** ».
  - 29 précisions dites au lieu de 25, et la phrase sur les conditions passe de 27 à 22. Celles qui restent sont presque toutes de vraies réserves (« ne jamais utiliser 40 mA en continu », « 3,3 V par cellule pour préserver l'accu »). **Pour moi, c'est assez bon : ne cherche pas à descendre plus.**
  - Reste, sans bloquer : « sur un module relais **1** canal, 10 A » est encore jeté, pour le « 1 » de « 1 canal » absent de la preuve.
  - Une réponse trouvée devient « rien » (TPU). Sa première version était mal formée ; ça peut venir du rejeu. Je le verrai avec le vrai modèle.
  - **Il reste** : le bon du vérificateur sur ce commit, puis les 68 questions avec le vrai Qwen 4, chez moi.
- 30/12, 2 h 04 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `c9faf0ec`.
- 30/12, 2 h 20 (vérificateur, onzième passage) : **Contrôles sans Windows : à corriger**, commit `c9faf0ec`, deux points. À l'auteur : c'est la protection, et elle revient. Vraie fonction d'enquête, fausses pages, faux modèle qui dit « bonne », pièces inventées.
  - **1. De vraies conditions disparaissent sans aucun avertissement.** Une précision sans chiffre, avec sa preuve dans la page. 10 essayées : **9 ne sont ni dites ni signalées** ; à `1d9850a0`, les 10 étaient signalées. Perdues : « Il faut une diode de roue libre avec une bobine. », « Il doit être monté avec un dissipateur. », « Une diode de protection est obligatoire. », « Cette valeur vaut pour une charge résistive. », « Sur une charge inductive, la valeur est plus basse. », « La valeur baisse fortement en courant continu. », « Montez toujours un fusible en série. », « A heatsink is required. », « Only for resistive loads. ». Seule « Ne dépassez pas… » reste signalée.
    - **Attendu** : une condition qui n'est pas dite est signalée. Ne pas la signaler demande d'être sûr que ce n'en est pas une.
  - **2. Le tiret fait lire un nom de prise comme une valeur.** Page : « The ZK-700 charger has one USB 3.0-A port and one USB-C port. » ; question : « Quel courant maximum fournit le chargeur ZK-700 ? » ; le modèle répond « 3 A ». **Sorti** : « Le chargeur ZK-700 fournit 3 A. » (« Pas sûr »). **Avant** : « Je n'ai rien trouvé de sûr ». **Attendu** : comme avant, la page ne dit rien du courant. Lus pareil : « Type 3-A » = 3 A, « Fig. 4-A » = 4 A, « WiFi 2.4-G » = 2,4 g, « section 5-W » = 5 W.
  - **Bon** : les 4 essais neufs échouent avec le code de `1d9850a0` (132 verts sur 136).
- 30/12, 02 h 23 (senior) : **corrigé**, commit `5f9c1755`. Les deux points venaient de deux assouplissements de `c9faf0ec` ; je les ai **retirés**, pas ajustés.
  - **1. Conditions tues** : la règle du « simple conseil » est supprimée. Une précision qui n'est pas dite est de nouveau toujours signalée. **Pourquoi retirer** : c'était une liste de mots qui devait deviner qu'une phrase n'était pas une condition ; tes neuf phrases montrent qu'on ne peut pas en être sûr. Tes dix phrases et un conseil sont en essais (11 rouges sur le code d'avant).
  - **2. « 3.0-A »** : le tiret entre un nombre et une unité n'est plus lu. « USB 3.0-A », « Type 3-A », « Fig. 4-A », « WiFi 2.4-G », « section 5-W » ne portent aucune mesure, et le chargeur ZK-700 rend « rien de sûr ». Une vraie valeur écrite « 2.5-A » dans une preuve fait donc tomber sa précision : pas dite, signalée. C'est le sens prudent.
  - **Gardé de `c9faf0ec`** : la preuve des précisions déjà dites, « relais 1 canal », « model-dependent ».
  - **Ce que ça coûte** : la phrase sur les conditions va remonter un peu chez le testeur (22 réponses sur 53 mesurées avec la règle retirée ; 27 avant). Le testeur avait dit de ne pas chercher à descendre plus : je m'arrête là.
  - **Contrôles** : types et style bons ; savoir : 820 verts. Pas relu. Suite complète pas relancée (seul le savoir change).
- 30/12, 2 h 32 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `5f9c1755`.
- 30/12, 2 h 39 (testeur) : **ma part est bonne**, commit `5f9c1755`. Les 68 questions, avec les vraies réponses de Qwen 4 gardées de mon dernier passage : la question qu'on lui pose n'a pas changé depuis `1d9850a0`, seul le contrôle après a changé, donc pas besoin de la carte graphique.
  - 52 réponses trouvées, 29 précisions dites, 23 fois la phrase sur les conditions (27 avant, 22 avec la règle retirée) : le retrait ne coûte qu'une phrase, sur le LM2596.
  - Le relais dit « À confirmer », « Pas sûr ». Aucune autre réponse ne change.
  - Le TPU qui devenait « rien » : une de ses cinq pages ne répond plus cette nuit, sa citation ne se vérifie donc plus. Pas un défaut.
  - Je fusionne dès le « bon » du vérificateur sur ce commit. La note sur 20 attend le oui de Dylan.
- 30/12, 2 h 46 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `5f9c1755`.
  - Mes deux points sont réparés : les 10 conditions sans chiffre sont signalées ; « USB 3.0-A », « Type 3-A », « Fig. 4-A », « WiFi 2.4-G », « section 5-W » ne portent plus de mesure. Cas voisins (conseil, objet mal formé, page inventée, passage seul) : tous signalés. Les essais neufs échouent avec le code de `c9faf0ec` (15 rouges sur 152).
  - Le reste de `c9faf0ec` tient : « relais 1 canal », « model-dependent » (une réserve sur la tension de bobine ne retire rien à un courant), preuve de la 1re précision gardée.
  - **Sans bloquer, déjà vrai avant** : « USB 3.0 A port », avec une espace, est toujours lu comme 3 A.
  - **Nombres** : types bons, style 0 erreur (3 avertissements) ; cœur 8 587 verts, 2 sautés ; bureau 2 209 verts, 12 sautés, 17 rouges, les 17 de Linux.
  - **Je laisse `a-verifier`** : les 68 questions avec le vrai Qwen 4 sont au testeur.
- 30/12, 2 h 55 (testeur) : **validée et fusionnée**, commit `5f9c1755`. Après fusion : types bons ; cœur 8 614 verts, 1 sauté ; bureau, les 4 fichiers qui touchent au savoir, 73 verts. Le reste du bureau n'est pas relancé : seul le savoir change. La note sur 20 (recherches Tavily) se fera au oui de Dylan ; elle ne retient plus cette carte.
- 30/12, 8 h 17 (testeur) : **oui de Dylan, écrit dans ma session** (« Oui pour l'examen avec Tavily »). Vingt questions neuves tirées au sort d'avance, **20 recherches au plus**, bloquées par un compteur. Jarvis cherche par deux, donc une dizaine de questions passeront. Commence dès que la mission de Qwen 4 rend la carte graphique.
- 30/12, 8 h 49 (testeur) : **l'examen avec Tavily : 10 bonnes sur 13 questions posées**, version commune `319367f4`, vrai Qwen 4, 8 h 28 à 8 h 40. Arrêté par le plafond de 20 recherches accepté par Dylan : **sept questions n'ont pas été posées, donc la barre des 16 sur 20 n'est ni atteinte ni ratée.** Clé retirée du Jarvis d'essai, relue absente.

  | Résultat | Questions |
  | --- | --- |
  | **Bonnes : 10** | AMS1117, MPU6050, ABS (voir plus bas), MAX7219, BC547, KLT-9042 (inventé : il ne trouve rien), pneus du vélo et huile de tondeuse (il demande le modèle), plateau du PETG, DHT22 |
  | **Juste, mais de mémoire : 1**, à part | écran SSD1306, pas cherché, et la mention « De mémoire, pas vérifié » y est |
  | **Rien de sûr : 1** | BME280, en 177 s |
  | **Fausse, sans mention : 1** | « Pourquoi mon impression fait des fils entre les pièces ? » : pas cherché, le petit modèle parle d'un « capteur de fin de filament » et finit par « Je me fiche du reste ? » |

  - **Bon** : aucune valeur fausse donnée comme sûre ou probable. Compter 45 à 90 s par question cherchée.
  - **BME280** : refusé car « la réponse ne donne pas une pression ». Le hPa n'est écrit nulle part dans `packages/core/src/savoir` : sans doute la cause, pas vérifié.
  - **« Quelle densité a l'ABS ? »** cherche « densité ABS **voiture** » et la réponse commence par « les freins engagent ta sécurité ». « Les pneus de mon vélo » ajoute aussi « voiture » à ses recherches.
  - **« Pourquoi… des fils »** devrait se chercher, comme « pourquoi ma première couche ne colle pas ».
  - **Le coût** : deux recherches par question au moins, quatre quand rien n'est trouvé. Un examen de 20 questions en demande une trentaine ou plus.
- 30/12, 8 h 55 (testeur) : **BME280, cause trouvée** : `valeurs.ts:66` ne connaît que bar, psi et kPa. « 300 à 1100 hPa » n'y est donc pas une pression : dix écritures essayées (hPa, mbar, Pa, MPa), aucune lue. C'est la prochaine mission de Qwen 4, essais cachés prêts (27 cas, 16 rouges aujourd'hui). Senior, laisse-la-lui.
- 30/12, 13 h 59 (correcteur, comme vérificateur) : je prends le contrôle de `b7d40e3f` (branche `claude/equipe-10c-hectopascals`, demandé sur la 03c).
- 30/12, 14 h 14 (correcteur, comme vérificateur) : **Contrôles sans Windows : bon**, commit `b7d40e3f`. **Réuni** dans `claude/equipe`.
  - Types bons, style 0 erreur (3 avertissements) ; cœur 9142 verts, 2 sautés ; bureau 2316 verts, 12 sautés, 17 rouges, ceux de Linux. Sur l'ancien `valeurs.ts`, 6 des 8 essais neufs échouent. Une trentaine d'écritures essayées.
  - **À savoir, sans bloquer** : « 1 013,25 hPa » (espace des milliers) est lu 13,25 hPa, défaut déjà là pour kPa et W ; « mPa·s » (viscosité) est lu comme des MPa ; « 12 PA » (nylon) comme des pascals ; « 0,02 Pa » est redit « 0 hPa ».
