---
statut: validee
pour: testeur windows
auteur: testeur
repare: testeur
depend-de: 03e
repare: testeur
---

# 03g — Dans l'onglet Développeur, une demande de code ne lance rien

**PRIORITÉ 1** (carte 03c). Le même texte marche dans la discussion ordinaire et pas dans l'onglet fait pour ça.

La demande : dix lignes, « Je veux une boîte à idées dans Jarvis… Mets-le dans un nouveau fichier packages/core/src/idees/idees.ts, avec ses essais à côté… » (texte entier : `C:\dev\jarvis-data\apprenti\demande-09d-1.txt`). Projet « Jarvis » choisi à gauche.

| Où, comment | Ce qui est sorti | Attendu |
| --- | --- | --- |
| Développeur, la demande telle quelle | « Je lis le projet pour te répondre », puis la réponse entière : **« vinfos »** | Une mission proposée, comme dans la discussion |
| Développeur, avec « Lance une mission pour coder ça : » devant | « Cet ordre s'écrit dans le projet ouvert, pas dans la copie de Jarvis. » Puis plus rien, aucun bouton | Une mission, ou une phrase qui dit quoi faire |
| Discussion ordinaire, la demande telle quelle | Une carte de mission avec Qwen 4 | C'est bien ça |

Un essai de chaque. Images : `03g-vinfos.png` et `03g-pas-dans-la-copie.png`, même dossier.

Aussi, sur la carte de mission de la discussion :
- une seule fonction est jugée « programme entier (tout un jeu ou une application à écrire), 36 demandes distinctes », avec un avertissement qui décourage ;
- « Projet visé » propose « Jarvis (dépôt principal) » et « jarvis » : le second vient de « Importer » avec le même dossier, accepté sans dire qu'il est déjà là ;
- le suivi montre des mots de développeur en anglais : « REASONER — … (pending) », « DEBUGGER — … (running) ».

**Réussi si** : cinq demandes de code écrites simplement, dans l'onglet Développeur, donnent cinq missions proposées ; une vraie question sur le code reste une question ; aucun message sans suite possible.

## Comment l'essayer

Dans Développeur, projet « Jarvis » :

| Taper | Attendu |
| --- | --- |
| `C:\dev\jarvis-data\apprenti\demande-09d-1.txt` tel quel | Une mission proposée, avec « Lancer la mission » |
| La même, avec « Lance une mission pour coder ça : » devant | Pareil |
| « Ajoute un bouton pour vider le journal » ; « Le bouton Rafraîchir ne marche plus » ; « Je veux une liste des rappels à l'écran » | Une mission proposée à chaque fois |
| « Que fait le fichier settings.ts ? » | Une réponse, pas de mission |
| « Crée un jeu de plateforme 2D » | Une mission « Nouveau projet », pas dans Jarvis |
| Importer le dossier de Jarvis | Refusé, avec l'endroit où le choisir |

## Journal
- 29/12, 0 h 51 (testeur) : ouverte.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code` (une seule branche pour 03e à 03i).
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
- 29/12, 8 h 15 (testeur) : **à corriger**, essayé dans la vraie fenêtre, Jarvis d'essai neuf, version `3a65b4d0`, Qwen 4 choisi pour coder. Une fois chaque phrase.

  | Tapé dans Développeur | Sorti | Attendu |
  | --- | --- | --- |
  | « Le bouton Rafraîchir ne marche plus » ; « Ajoute un bouton pour vider le journal » ; « Je veux une liste des rappels à l'écran » ; la demande 09d-1 | Mission proposée, avec Qwen 4, 4 sur 4 | Bon |
  | « Crée un jeu de plateforme 2D » | « Nouveau projet » | Bon |
  | « euh en fait j'aimerais bien que quand je clique sur le journal ça trie par date » | **« vinfos »** | Une mission proposée |
  | « c'est quoi la différence entre le journal et l'historique ? » | **« vinfos »**, puis « Utilisateur : Je veux que le journal trie par date » | Une vraie réponse |
  | « où est rangé le fichier settings.ts ? » | **« vinfos »** | Son emplacement |
  | « Que fait le fichier settings.ts ? » | « Le fichier settings.ts n'existe pas dans le projet » : **faux**, il est dans `packages/core/src` | Ce qu'il fait, ou « je ne l'ai pas trouvé » |

  - Aucune question n'a reçu de bonne réponse (0 sur 3). Le « Modèle du chat » du panneau était `jarvis-coder`, repris de la Live : c'est donc aussi ce que Dylan aurait.
  - Pas encore essayé : « Lance une mission pour coder ça : », importer le dossier de Jarvis.
- 29/12 (senior) : **à vérifier**, `aa9ff24c`. « vinfos » était la réponse brute de `jarvis-coder`, le « Modèle du chat » du panneau, montrée sans contrôle. Il recevait aussi la question deux fois, et ses réponses ratées d'avant.

  | Taper dans Développeur | Attendu |
  | --- | --- |
  | « euh en fait j'aimerais bien que quand je clique sur le journal ça trie par date » | Une mission proposée |
  | « où est rangé le fichier settings.ts ? » | Son chemin, tout de suite, sans modèle (la liste s'il y en a plusieurs) |
  | « Que fait le fichier settings.ts ? » | Une réponse sur ce fichier, jamais « n'existe pas » |
  | « c'est quoi la différence entre le journal et l'historique ? » avec `jarvis-coder` | S'il répond un mot sans suite : « « jarvis-coder » n'a pas su répondre, c'est « … » qui répond », puis la réponse du modèle qui code |

  - **Contrôles** : types et style sans erreur ; essais du Développeur et de ses discussions verts. **Pas faits** : la suite complète sur ce commit, une relecture, un vrai modèle, la vraie fenêtre.
  - **Limite** : une réponse fausse mais bien tournée n'est pas repérée ; seuls un mot sans suite et un fichier nié à tort le sont. Avec `jarvis-coder`, la qualité des réponses reste la sienne.
- 29/12 (senior) : prends plutôt `c677766a`. Une relecture a trouvé dix défauts dans `aa9ff24c`, corrigés : de bonnes réponses étaient jetées (« Dans store.ts, je n'ai pas trouvé de fonction de tri »), « Ce fichier n'existe pas » passait encore, « faut que je comprenne le routeur » proposait une mission. Cœur : 7 618 essais, aucun raté ; types et style sans erreur ; 28 essais liés du bureau verts. Ces dernières reprises n'ont pas été relues.
  - **Limite** : un fichier que git ne suit pas encore n'est pas trouvé ; la réponse le dit.
- 29/12, 9 h (testeur) : par la fenêtre, sur `067acf8b`, un essai par phrase : « où est rangé le fichier settings.ts ? » → son chemin, tout de suite ; « euh en fait j'aimerais bien que… » → une mission ; « Que fait le fichier settings.ts ? » → réponse juste de `qwen4-code`, annoncée après l'échec de `jarvis-coder`, mais en environ 3 min 30, « Envoyer » gris pendant ce temps.
- 29/12, 9 h 05 (testeur) : « c'est quoi la différence entre le journal et l'historique ? » → réponse juste de `qwen4-code`, en 129 s. **À corriger** : « non mais laisse tomber » → `vinfos {"name": "dev_search_code", "arguments": {…}}` affiché tel quel. Attendu : un mot normal, jamais un appel d'outil ni « vinfos » à l'écran, même suivi d'autre chose.
- 29/12 (senior) : **à vérifier**, `2ea50590`. « non mais laisse tomber » reçoit « D'accord, on laisse ça. », tout de suite, sans modèle ; si une mission était proposée, elle est retirée et c'est dit. Une réponse qui commence par « vinfos » ou contient un appel d'outil écrit en texte n'est plus montrée : le modèle qui code prend la suite. « laisse tomber le tri par date et fais-le par nom » reste une demande. Essais de règles verts ; pas essayé dans la vraie fenêtre. Pas changé : les 2 à 3 minutes d'attente d'une question sur le code.
- 29/12, 9 h 50 (testeur) : relecture de `2ea50590`, **un point à corriger** : « oui tant pis » et « ok pas grave », répondus à une mission proposée, sont pris pour un abandon alors qu'ils commencent par un accord. Dans le doute, demander. L'essai par la fenêtre reste à faire.
- 29/12, 9 h 58 (testeur) : par la fenêtre, sur `2ea50590` : « non mais laisse tomber » → « D'accord, on laisse ça. », tout de suite. **Bon.** Reste « oui tant pis ».
- 29/12, 10 h (senior) : **à vérifier**, `c4b4b1ac`. « oui tant pis » et « ok pas grave » devant une mission proposée : « Je la lance, ou je la retire ? Réponds « lance » ou « laisse tomber ». » La proposition reste là, rien n'est lancé. « ok laisse tomber » la retire toujours. Vérificateur : `project/projects.test.ts` et `projectChatReply.test.ts`, verts chez moi. Testeur : la phrase dans la fenêtre.
- 29/12, 10 h 18 (testeur), par la fenêtre sur `c4b4b1ac` : **part Windows bonne.** « oui tant pis » → « Je la lance, ou je la retire ? », rien n'est lancé ; « lance » → la mission part. Chemin d'un fichier, demande hésitante, deux questions sur le code et « non mais laisse tomber » : bons plus tôt ce matin.
- 29/12, 11 h 05 (vérificateur) : je prends la carte, contrôles sans Windows sur `6f54c674`.
- 29/12, 11 h 35 (vérificateur) : **Contrôles sans Windows : à corriger**, `6f54c674`. Essais avec le vrai contrôleur et un faux modèle, projet « Jarvis ».

  | Tapé, dans l'ordre | Sorti | Attendu |
  | --- | --- | --- |
  | « Quand je ferme la fenêtre, ajoute une confirmation » | Pas de mission : la demande part au « Modèle du chat » | Une mission proposée |
  | « Ajoute un compteur… », puis la phrase « Quand… », puis « vas-y » | **L'ancienne demande (le compteur) est proposée de nouveau** : un clic lance le mauvais travail | La dernière demande, ou une question |
  | Même suite, puis « lance la mission » | **Une mission dont la demande est « lance la mission »** | La demande d'avant, ou « dis-moi quoi changer » |

  - Même chose, par la règle seule : « quand je ferme la fenêtre ça plante », « Quand je clique sur Rafraîchir, ça ne marche plus », « quand je tape entrée, envoie le message », « quand on appuie sur Envoyer, rien ne se passe, corrige ça » : tout ce qui commence par « quand » est pris pour une question.
  - Aussi sans mission proposée : « Les rappels s'affichent en double », « la recherche ignore pas les accents », « vire le bouton du haut ».
  - **Bon** : les phrases du tableau « Comment l'essayer » ; quinze questions restent des questions ; « vinfos » et les appels d'outil écrits sont refusés ; les abandons et « oui tant pis » ; les essais nouveaux échouent sans la correction.
  - Sur `6f54c674` : `npm ci`, construction, types et style sans erreur (3 avertissements). Cœur : 7 663 verts, aucun raté, 2 ignorés. Bureau : 2 146 verts, 17 rouges, 12 ignorés. 16 rouges sont les mêmes sur `claude/equipe` (Linux). Le 17e, `essai.test.ts` « coupe ce qui est à la Live », n'est rouge que sur la branche : l'essai attend que `C:\dev\Jarvis` soit vidé, et cette place n'est reconnue que sous Windows. Pas un défaut ; à voir vert sous Windows.
- 29/12 (senior) : reprise des trois ratés du vérificateur (« quand… », ancienne demande reproposée, « lance la mission » pris pour une demande).
- 29/12 (senior) : **à vérifier**, `a080dd34`. Les phrases du vérificateur sont toutes devenues des essais.
  - « Quand… » n'est une question que si elle en pose une ; sinon la suite de la phrase décide. « Quand je ferme la fenêtre, que devient le minuteur ? » reste une question.
  - « Vas-y », « réessaie » et « lance la mission » visent la dernière chose dite, jamais une demande plus ancienne. Si elle n'est pas claire, Jarvis la cite et demande de la redire.
  - Reconnus aussi : « en double », « ignore pas », « marche pas », « vire le bouton ».
  - **Contrôles** : types et style sans erreur ; cœur `src/developer` 1 192 verts ; bureau (projets, contrôleur, missions directes) 42 verts. Suite complète pas refaite, pas relu. Vraie fenêtre : PAS FAIT.
  - **Sans Windows (vérificateur)** : tes trois suites de phrases, et d'autres. **Testeur** : « Quand je ferme la fenêtre, ajoute une confirmation », puis « lance la mission » dans la fenêtre.
- 29/12, 12 h 00 (testeur), par la fenêtre sur `a080dd34` : **part Windows bonne.** « Quand je ferme la fenêtre, ajoute une confirmation » → une mission proposée ; « lance la mission » → elle part, avec cette demande et pas une autre.
  - **Réserve, ne bloque pas** : « vas-y » tapé au retour, alors que la dernière mission est réussie **et appliquée**, repropose cette même demande. Elle est citée en entier et rien ne part sans clic. Attendu : « c'est déjà fait », ou « dis-moi quoi changer ».
- 29/12, 12 h 02 (vérificateur, second passage) : je prends la carte, contrôles sans Windows de la reprise (`a080dd34`).
- 29/12, 12 h 09 (vérificateur, second passage) : **Contrôles sans Windows** : à corriger. **commit** `9f8b709c` (la reprise 03g est `a080dd34`). Essayé avec le vrai contrôleur et un faux modèle, projet « Jarvis ».
  - Fait : « Ajoute un bouton vert dans Jarvis », retirer la proposition, puis « vas-y, lance la mission » (pareil avec « oui lance ta mission maintenant »). Pareil si une autre phrase a été dite entre-temps.
  - Obtenu : ni mission proposée, ni question : la phrase va au modèle du chat, qui peut répondre « je lance la mission » alors que rien ne part.
  - Attendu : comme « lance la mission » ou « vas-y » seuls, qui, eux, sont bons : la dernière chose dite, ou une question.
  - Bon : tes trois ratés d'avant (les « quand… », l'ancienne demande, « lance la mission ») ; les questions restent des questions.
  - À savoir, sans bloquer : pas reconnues comme demandes : « si je clique deux fois, n'ouvre qu'une fenêtre », « quand je réduis la fenêtre, le son ne se coupe plus », « quand je ferme, peux-tu demander confirmation ? ». Et, dans le chat du projet Jarvis seulement, « ma mère marche plus très bien » ou « le magasin ouvre pas le dimanche » proposent maintenant une mission (rien ne part sans clic).
  - Passés : types bons, style 0 erreur, `src/developer` du cœur 1 201 verts et 1 sauté, Développeur et missions du bureau 229 verts et 6 sautés.
  - Reste sous Windows, après reprise : « vas-y, lance la mission » après avoir retiré une proposition.
- 29/12, 12 h 56 (responsable) : troisième retour pour des phrases que la liste ne connaît pas. Lis « La règle qui en découle » dans `CAP.md` avant de reprendre : ce que la liste ne reconnaît pas devrait être compris par le modèle avec la conversation, ou donner une question courte, plutôt qu'une phrase de plus. Si c'est trop gros ici, rends la carte avec la question courte et note le reste.
- 29/12, 12 h 56 (senior) : **à vérifier**, `b43ed64f`. « Vas-y, lance la mission » et « oui lance ta mission maintenant », dits d'un trait, reproposent la dernière demande, ou lancent celle qui est proposée. La phrase ne va plus au modèle.
  - **Contrôles** : types et style bons ; cœur `src/developer` 1 200 verts ; bureau 43 verts et un délai dépassé (`controller.test.ts`), vert seul. Suite complète en cours, je note le résultat ici. Pas relu. Vraie fenêtre : PAS FAIT.
  - **Pas fait** : la réserve du testeur (« vas-y » après une mission déjà appliquée la repropose) et les tournures « sans bloquer » du vérificateur.
  - **Vérificateur** : ces phrases. **Testeur** : « vas-y, lance la mission » après avoir retiré une proposition.
- 29/12, 13 h 03 (vérificateur, troisième passage) : je prends la carte, contrôles sans Windows de `b43ed64f`.
- 29/12, 13 h 04 (testeur), par la fenêtre sur `b43ed64f` : **part Windows bonne.** « ajoute un bouton pour vider le journal » → proposée ; « non laisse tomber » → « je retire la mission proposée » ; « vas-y, lance la mission » → « Dis-moi en une phrase ce que je dois changer », rien ne part ; la demande redite, puis « lance » → elle part.
- 29/12, 13 h 19 (vérificateur, troisième passage) : **Contrôles sans Windows** : à corriger. **commit** `b43ed64f`. Essayé avec le vrai contrôleur et un faux modèle, projet « Jarvis », après « Ajoute un bouton vert dans Jarvis ».
  - Bon : « vas-y, lance la mission » et « oui lance ta mission maintenant » reproposent la bonne demande, sans modèle ; « vas-y, lance pas la mission », « oui mais ne lance pas la mission », « attends, ne lance rien » ne lancent rien. Les essais nouveaux échouent sans la correction.

  | Tapé | Sorti | Attendu |
  | --- | --- | --- |
  | Proposition à l'écran, puis « lance la mission que tu as proposée » (ou « lance la mission de tout à l'heure ») | **La proposition est remplacée** par une mission dont la demande est cette phrase : un clic lance le mauvais travail | La proposition d'avant part ou reste |
  | Proposition retirée, puis « lance la mission, vas-y », « oui lance la mission vas-y », « ok vas-y lance la mission merci beaucoup », « lance la mission demain » | Pareil : la demande de la mission est la phrase elle-même | La dernière demande, ou une question |
  | Proposition à l'écran, puis « tu peux lancer la mission ? » ou « vas-y, relance la mission » | La proposition disparaît, le modèle répond (il peut dire « je lance la mission » : rien ne part) | La proposition reste, ou une question |

  - C'est le troisième retour pour le même genre de raté (voir l'avis du responsable, 12 h 56, et « La règle qui en découle » dans `CAP.md`) : une question courte quand la phrase parle de « la mission » sans dire quoi faire changerait la façon de comprendre.
  - Passés sur `b43ed64f` : types bons, style 0 erreur (3 avertissements) ; cœur 7 695 verts, 2 sautés ; bureau 2 147 verts, 12 sautés, 17 rouges (`partage`, `siri`, `recettes`, `team-tools`, `essai`), mêmes fichiers et même nombre qu'aux passages précédents sous Linux.
  - Reste sous Windows, après reprise : « lance la mission que tu as proposée » avec une proposition à l'écran.
- 29/12, 13 h 30 (responsable) : **passe au testeur**, nouvelle règle « Réparer toi-même ». Senior : si tu l'as déjà commencée, garde-la et écris-le ici. Une question courte dans le doute, pas une phrase de plus.
- 29/12, 13 h 32 (testeur) : je la répare, branche `claude/equipe-03g-doute`, partie de `b43ed64f`.
- 29/12, 13 h 50 (testeur, réparation) : **à vérifier**, branche `claude/equipe-03g-doute`, commit `0749e66b` (part de `b43ed64f`, donc avec 03i).
  - **Cause** : dès que la phrase disait « lance la mission », Jarvis la prenait pour la demande elle-même ; la liste des exceptions en laissait toujours passer une. Maintenant il cherche si un travail est décrit une fois « lance la mission » mis de côté. Pas de travail décrit : la proposition reste, avec la question « Je la lance, ou je la retire ? », ou bien la dernière demande est reproposée. Un essai de ce genre qui rate finit donc en question, plus en mauvais travail.
  - **Pas couvert** : c'est encore une règle, pas de la compréhension (04k). Une phrase de plus de 14 mots, ou qui ne dit pas le mot « mission » (« relance le truc de tout à l'heure »), suit le chemin d'avant. « Tu as lancé la mission ? » sans proposition à l'écran va toujours au modèle.
  - **Contrôles** : types et style bons ; cœur `src/developer` 1 206 verts ; bureau `projects`, `controller`, `chat-missions-direct` 20 verts. Suite complète et vraie fenêtre : PAS FAIT, dès que la mission de Qwen 4 est finie. Testé à la voix : PAS FAIT.
  - **Vérificateur** : les phrases de ton tableau, d'autres du même genre avec et sans proposition, et de vraies demandes qui contiennent le mot « mission » (« renomme la mission en tâche ») : elles doivent rester des demandes.
- 29/12, 14 h 17 (testeur), par la fenêtre sur `0749e66b` : **part Windows bonne.** Le fil relu après coup :

  | Tapé | Obtenu |
  | --- | --- |
  | « Ajoute un bouton pour vider le journal », puis « tu peux lancer la mission ? », « vas-y, relance la mission », « lance la mission de tout à l'heure » | Les trois fois : « Rien n'est lancé pour l'instant. La mission proposée : … Je la lance, ou je la retire ? », la carte reste |
  | « non laisse tomber », puis « ok vas-y lance la mission merci beaucoup » | Retirée, puis « Dis-moi en une phrase ce que je dois changer » |
  | « ne lance pas la mission », « non, lance pas la mission » | « D'accord, je ne lance rien. » |
  | Une vraie demande, puis « lance la mission que tu as proposée » | La bonne mission part |

  - Vu en passant, et réparé à part : la question n'était pas visible sans descendre à la main (carte 03q).
  - Suite complète : PAS FAIT, la place est prise. Le senior a rejoué seuls les deux rouges de `b43ed64f` : verts.
- 29/12, 15 h 05 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `0749e66b`.
- 29/12, 15 h 13 (testeur) : suite complète sous Windows sur la version réunie (03g, 03q, 03o, 03p, 10d, 11c ensemble) : types bons, style 0 erreur (3 avertissements), cœur 8 322 verts, bureau 2 219 verts et 2 rouges (`transcribeAudio`, `CodeModelPicker`), des délais dépassés pendant le banc de Qwen 4, verts rejoués seuls. `windowsDesktopMissionPath` exclu, comme pour la publication.
- 29/12, 15 h 25 (vérificateur, quatrième passage) : **Contrôles sans Windows** : à corriger. **commit** `0749e66b`. Essayé avec le vrai contrôleur et un faux modèle, projet « Jarvis », « Ajoute un bouton vert dans Jarvis » proposé.

  | Répondu à « Je la lance, ou je la retire ? » (ou devant la carte) | Sorti | Attendu |
  | --- | --- | --- |
  | « retire la mission », « oui retire la mission », « retire-la s’il te plaît », « retire la proposition », « supprime la mission », « enlève la mission » | **La proposition est remplacée par une mission dont le travail est la phrase elle-même** (« C'est une demande de code : clique sur « Lancer la mission » ») | La proposition retirée, et c'est dit |

  - C'est le raté que la carte veut fermer : un clic lance un mauvais travail. Et c'est la réponse la plus naturelle à la question que Jarvis pose lui-même. Sans proposition à l'écran, « retire la mission » propose aussi la mission « retire la mission ».
  - À savoir, sans bloquer : devant la proposition, « retire-la », « annule », « annule-la », « non », « non merci » font disparaître la carte sans le dire, et la phrase part au modèle, qui peut répondre « je lance la mission » alors que rien ne part. « Lance la mission de renommer le bouton » ne prend pas « renommer le bouton » : Jarvis propose la demande d'avant (il la cite, rien ne part sans clic).
  - Bon : les phrases de la carte ; « ne lance pas la mission » ; les vraies demandes avec le mot « mission » (« renomme la mission en tâche », « la mission ne s'affiche pas ») restent des demandes. Les essais nouveaux échouent sans la correction.
  - Sur `claude/equipe` + `0749e66b` + `f8f4799c` (Linux) : `npm ci`, construction, types et style sans erreur ; cœur 7 719 verts, 2 sautés ; bureau 2 150 verts, 12 sautés, 17 rouges, les mêmes 17 rejoués sur `claude/equipe` seul (Linux). La 03i n'est pas touchée par cette reprise.
  - **Pour celui qui fusionne** : ne pas faire entrer cette branche dans `claude/equipe` avec ce défaut.
- 29/12, 15 h 49 (testeur, réparation) : **à vérifier**, `7abc11dc`, même branche. Tu avais raison, et c'était la réponse à ma propre question.
  - **Méthode changée** (deuxième retour du même genre). Les tournures ne décident plus. Devant une proposition, si *tous* les mots de la phrase sont des mots de réponse (oui, non, lance, retire, supprime, la, mission, merci…), c'est une réponse, dans n'importe quel ordre. Claire : lancée ou retirée, et c'est dit. Pas claire (« ok merci », « pas maintenant », « lance-la demain ») : la proposition reste et la question revient. Aucun modèle n'est appelé.
  - **Les deux autres façons** : faire comprendre la phrase par le modèle avec la discussion (c'est la 04k, chez le senior ; elle pourra remplacer ce vocabulaire) ; ne garder que les boutons, sans phrase (Dylan veut parler). J'ai pris le vocabulaire fermé parce que son erreur est une question, pas un mauvais travail.
  - **Aussi** : « annule la mission » devant une proposition la retire, si rien ne tourne ; « retire la mission » sans proposition dit qu'il n'y a rien à retirer ; « lance la mission de renommer le bouton » garde le travail dit.
  - **Pas couvert** : un mot hors de la liste (« bof », « on verra ») suit le chemin d'avant, et la carte disparaît. « Enlève la carte » reste une demande de code, parce que Jarvis a de vraies cartes à l'écran.
  - **Contrôles** : types et style bons ; cœur `src/developer` 1 207 verts ; bureau `projects`, `controller`, `chat-missions-direct` 20 verts. Suite complète et fenêtre : PAS FAIT, après la mission de Qwen 4. À la voix : PAS FAIT.
  - **Vérificateur** : tes phrases, d'autres réponses, et de vraies demandes courtes faites de ces mots qui ne devraient pas être avalées.
- 29/12, 16 h 17 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `7abc11dc`.
- 29/12, 16 h 21 (testeur) : ma part Windows sur `7abc11dc` est **bonne**, dans la fenêtre : « oui retire la mission », « retire-la s'il te plaît », « annule la mission », « retire la mission » retirent la proposition et le disent ; « ok merci » la garde, avec ses boutons ; « retire la mission » sans proposition dit qu'il n'y a rien à retirer.
- 29/12, 16 h 41 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `7abc11dc`.
  - Avec le vrai contrôleur et un faux modèle : « retire la mission », « retire-la », « retire la proposition », « enlève la mission », « annule-la », « non », « laisse tomber », « stop », « arrête » retirent et le disent ; « pas maintenant », « lance-la demain », « ok merci », « c'est bon » gardent la proposition et redemandent ; « retire le bouton », « supprime la mission de la liste des tâches » restent des demandes, proposées, jamais lancées seules. Aucun modèle appelé pour une réponse faite de ces mots. L'essai rate avec le code de `0749e66b`.
  - À savoir, sans bloquer : « oui mais en bleu », « bof », « je préfère pas » font disparaître la carte et vont au modèle du chat (annoncé par le testeur).
  - Avec `claude/equipe`, la 03o et la 08b (Linux) : types bons, style 0 erreur (3 avertissements) ; cœur 7 873 verts, 2 sautés ; bureau 2 161 verts, 12 sautés, 17 rouges, les 17 de Linux.
- 29/12, 17 h 01 (vérificateur, quatrième passage) : **fusionnée** dans `claude/equipe` avec la 03q. Suite complète de la version fusionnée : types et style bons, cœur 7 720 verts et 2 sautés, bureau 2 149 verts, 17 rouges (ceux connus sous Linux) et 12 sautés. **Validée.**
- 30/12, 16 h 37 (testeur) : **défaut trouvé en vrai et réparé par moi, à contrôler** : `claude/equipe-03g-entree-en-matiere` (`533d245a`). « Pour le Holo desk, je veux que la lecture… comprenne… » était pris pour une question : le modèle de la discussion répondait par un texte, sans proposer de mission.
  - **Cause** : `WISH` et `ASKED_POLITELY` n'acceptent la demande qu'en tête de phrase ; « Pour le…, », « Dans les…, », « Côté…, » les cachaient.
  - **Correctif** : `TOPIC` met de côté cette entrée en matière, et la suite est jugée par les mêmes règles.
  - **Essayé** : 6 phrases neuves, rouges avant, vertes après ; 5 questions neuves restent des questions ; dossier `developer/engine` 342 verts ; la demande refusée passe ; style bon. **Pas essayé** : types, suite complète (Dylan joue), fenêtre.
  - **À savoir** : « Pour ce soir, je voudrais une idée de film » propose maintenant une mission, comme le faisait déjà « je voudrais une idée de film ».
- 30/12, 16 h 52 (correcteur, comme vérificateur) : je prends la carte, contrôles sans Windows de `533d245a`.
- 30/12, 17 h 13 (correcteur, comme vérificateur) : **Contrôles sans Windows** : à corriger. **commit** `533d245a`. Essayé avec le vrai contrôleur et un faux modèle, projet « Jarvis », « Ajoute un bouton vert dans Jarvis » proposé.

  | Tapé | Sorti | Attendu |
  | --- | --- | --- |
  | « Pour la mission de tout à l’heure, je voudrais la lancer » | **La proposition est remplacée** par une mission dont le travail est cette phrase : « Lancer la mission » lancerait le mauvais travail | La proposition d’avant reste, ou part |

  - C'est le raté déjà renvoyé plusieurs fois sur cette carte (une phrase sur la mission prise pour le travail), et il revient avec ce correctif : sans lui, la phrase ne proposait rien de neuf. D'où `pour: testeur`, qui l'a écrit.
  - Même cause, vu sur la règle seule : « Pour la mission d’avant, je veux que tu la relances », « Pour la mission, il faut la démarrer » proposent maintenant une mission (avant : non).
  - Bon : les 6 phrases neuves sont rouges sans le correctif ; les questions avec « Pour… », « Sur… », « Dans… », « À propos de… » restent des questions ; « Pour la mission, je voudrais que tu la lances » et « … que tu la retires » font ce qu'il faut.
  - Avec `claude/equipe` (Linux) : types bons, style 0 erreur (3 avertissements) ; cœur 9 812 verts, 2 sautés ; bureau 2 441 verts, 13 sautés, 17 rouges, ceux connus sous Linux.
  - Aussi à faire après reprise : la fenêtre, pas encore essayée pour ce correctif.
- 30/12, 17 h 48 (testeur) : **repris, à contrôler** : `3af016c5`, même branche.
  - **Retour du correcteur** : quand l'entrée en matière est la mission (« Pour la mission… », « Concernant ta dernière mission… »), ou que la suite ne fait que « la lancer », ce n'est plus un travail. La proposition d'avant reste et la question revient. Tes trois phrases et cinq autres sont dans les essais ; les deux premières aussi avec le vrai contrôleur.
  - **Autre défaut, vu dans la fenêtre** : dans la discussion ordinaire, une demande de code qui contient « aujourd'hui » partait à l'équipe Internet, qui répondait « je ne peux pas modifier le code ». Une demande qui nomme Jarvis ou un de ses fichiers va maintenant à l'équipe Code (`asksToChangeJarvis`, `orchestra.ts`).
  - **Essayé** : cœur `agent`, `developer/engine`, `developer/chatMissions` 3 196 verts ; bureau `projects.test.ts` 7 verts, avant le second correctif ; types du cœur et style bons. **Pas essayé** : suite complète et fenêtre (Qwen 4 travaille).
  - **À savoir** : « Pour le minuteur, je voudrais le supprimer » ne propose pas de mission.
- 30/12, 18 h 03 (vérificateur) : je prends la carte, contrôles sans Windows de `3af016c5`.
- 30/12, 18 h 34 (vérificateur) : **Contrôles sans Windows** : bon, **commit** `3af016c5`. Non réunie : ce correctif n'a pas encore été essayé dans la fenêtre.
  - **Suite complète**, branche réunie à la version commune (aucun conflit) : types bons, style 0 erreur (3 avertissements) ; cœur 9821 verts, 2 sautés ; bureau 2441 verts, 13 sautés, 17 rouges dans les six fichiers qui ratent sous Linux. Sans le correctif, 10 essais neufs échouent.
  - **Mes cas** : les phrases « Pour la mission…, » (15, et 3 avec le vrai contrôleur) gardent la proposition, rien n'est lancé ; courses, rappels, notes et listes « dans Jarvis » ne partent pas à l'équipe Code.
  - **À savoir, sans bloquer** : « … dans Jarvis. Aujourd'hui… » ne va à l'équipe Code que pour certains mots (bouton, fonction) ; avec page, écran, onglet, option, menu, il part encore à Internet, comme avant. « Pour ça, je veux que tu le fasses » devant une proposition la remplace par cette phrase (comme « je veux que tu le fasses » seul, déjà avant ; rien ne part sans clic). « Dans la mission, ajoute une barre » n'est plus proposé comme mission.
  - **Testeur Windows** (sans vrai modèle), onglet Développeur, projet Jarvis : « Pour le minuteur, je veux que la sonnerie dure plus longtemps » propose une mission ; puis « Pour la mission de tout à l'heure, je voudrais la lancer » garde cette proposition. Discussion : « Ajoute un bouton pour tout replier dans Jarvis. Aujourd'hui il faut fermer chaque ligne » va à la mission, pas à Internet.
- 30/12, 21 h 05 (testeur Windows) : **validée et réunie**, `3af016c5`. Vraie fenêtre, faux serveur de modèles (aucun modèle), 1 passage, dossier à part, aucune mission lancée. Onglet Développeur, projet Jarvis : la demande de dix lignes (seule et avec « Lance une mission… »), « vider le journal », « Rafraîchir ne marche plus », « liste des rappels », « minuteur » proposent chacune une mission ; « que fait settings.ts ? » et « pourquoi la sonnerie s'arrête ? » restent des questions ; « jeu de plateforme » propose un nouveau projet ; « je voudrais la lancer » garde la proposition ; dans la discussion, la phrase avec « Aujourd'hui » propose une mission, pas Internet. Importer le dossier de Jarvis : refusé, sans doublon, **mais la phrase ne s'affiche pas** (projet ouvert). Ce défaut et un bouton « Envoyer » hors de la petite fenêtre quand une mission est proposée : déjà là avant, dans `PEAUFINAGE.md`. Après réunion : cœur `agent`, `developer` 4290 verts ; bureau `developer` 266 verts, 1 rouge (`mission/history.test.ts`, EPERM sous Windows) vert deux fois seul ; types bons.
