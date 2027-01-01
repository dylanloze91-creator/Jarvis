---
statut: en-cours
pour: bureau
auteur: bureau
repare: bureau
repare: correcteur
depend-de: 
---

# 15b — Les commandes de Driver's Ink à la voix

Oui de Dylan le 29 décembre à 12 h 52, **à son tour, en fin de liste**.

« J'ai vendu deux bandeaux, trente euros, à livrer vendredi » : la commande est notée, relue à voix haute, le rappel posé, le total du mois juste.

- **Demander quand c'est flou** : trente euros en tout, ou chacun ? Jamais deviné.
- Toute addition est faite par du code, jamais par un modèle.
- Corriger et annuler une commande se fait en une phrase ; rien n'est effacé pour de bon.
- Les données restent sur le PC : ni dépôt, ni journal, ni service en ligne, ni entraînement. Les essais inventent leurs clients.
- Un export en tableau. Ce n'est pas une comptabilité officielle, et Jarvis ne le prétend pas.

**Réussi si** : vingt phrases inventées, dont dix floues, donnent les bonnes commandes ou une question, et des totaux justes.

## Journal
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). N'attend plus la 11d : ce n'était qu'un ordre de passage.
- 30/12, 18 h 41 (bureau) : prise. Branche `claude/equipe-15b-commandes`. Le but, compris ainsi : Dylan dit une vente en une phrase et ne s'en occupe plus ; ce qui est noté est exact, et ce qui est flou est demandé.
- 30/12, 19 h 19 (bureau) : **rangée, code prêt**. Branche `claude/equipe-15b-commandes`, `299f6776`, partie de `claude/equipe` (sans la 11a).
  - **La méthode, en simple** : des règles lisent la phrase, sans modèle. Chaque mot doit être compris. S'il en reste un, Jarvis relit ce qu'il a compris et demande « c'est bien ça ? » au lieu de noter. L'autre façon, laisser Qwen lire la vente, comprendrait plus de tournures mais pourrait inventer un prix. Ce que ça ne sait pas faire : une vente dite d'une façon très différente ; elle part alors à la discussion, et rien n'est noté.
  - **Ce qu'il peut dire** : « j'ai vendu deux bandeaux, trente euros, à livrer vendredi » (« 30 € en tout, ou chacun ? ») ; « Camille m'a commandé… » ; « non, quarante euros en tout », « en fait c'est samedi » ; « annule », « remets la commande de Camille » ; « la commande de Karim est livrée » ; « combien j'ai vendu ce mois-ci ? » ; « mes commandes » ; « exporte mes commandes » (tableau dans Documents, « Commandes de Jarvis »).
  - **Réussi si** : dix ventes claires et dix floues, justes ou demandées, dans `commandes.test.ts`, avec une vingtaine d'autres trouvées par la relecture et des totaux au centime. La relecture a joué environ 480 phrases et trouvé des prix, des jours et des commandes faux ; c'est ce qui a fait changer de méthode.
  - **Essais** : cœur 9 902 verts ; bureau, tout vert sauf les 17 essais déjà rouges sous Linux sans mon code. Types, style et construction bons.
  - **Pas essayé** : Windows, la vraie voix, le téléphone. Pas de page à l'écran : tout se dit, et le tableau montre le reste.
  - **À savoir** : le jour de la vente compte pour le mois, pas celui de la livraison. Le rappel sonne à 9 h le jour dit ; il porte l'article et le nom, et va donc aussi sur le téléphone. À la réunion avec la 11a, les deux touchent `session.ts` et `index.ts` : garder les deux.
- 30/12, 22 h 57 (bureau) : un défaut trouvé en faisant la 15f : tapé dans la fenêtre, « ajoute une commande de deux bandeaux… » ou « change la commande de Camille… » ouvre le Développeur. Réparé sur `claude/equipe-15f-tickets` (`unifiedChatSubmit.ts`), avec son essai ; à réunir avec elle.
- 31/12, 2 h 03 (vérificateur) : je prends les contrôles d'avance de `299f6776`.
- 31/12, 2 h 18 (vérificateur) : **Contrôles d'avance : à corriger**, commit `299f6776`.
  - **Le raté, dangereux** : après « j'ai vendu un bandeau 30 euros à Paul », dire « non, 35 » répond « C'est corrigé : **35 bandeau** pour Paul, 30 € en tout. » C'est la quantité qui change, pas le prix. Pareil avec « non trente-cinq », « non, c'est 35 », « en fait 40 », « non c'est quarante », et « non, 50 » après deux bandeaux à 60 € donne 50 bandeaux. Le carnet, le rappel et le tableau sont alors faux.
  - **Attendu** : le prix corrigé, ou une question (« le prix, ou le nombre ? »). « Trois, pas deux » doit continuer de changer le nombre.
  - **Aussi, au même passage** : « j'ai vendu deux bandeaux, un à 30 et un à 35 euros » demande « Combien de et un exactement ? » (la question n'a pas de sens) ; « j'ai vendu un bandeau à Camille 30 euros et mets de la musique » demande « Combien de mets de la musique exactement ? » au lieu de « une chose à la fois ».
  - **À la réunion** : seule, cette branche envoie au Développeur « ajoute une commande de… », « change la commande de Camille : 40 euros » et « modifie la commande… » tapés dans la fenêtre. La réparation est sur la 15f (`unifiedChatSubmit.ts`) : la reprendre ici, ou ne jamais réunir la 15b sans la 15f.
  - **À savoir, sans bloquer** : « combien j'ai vendu hier ? » et « mes ventes de décembre ? » partent au modèle ; « un bandeau 25 euros lundi dernier » propose une livraison lundi prochain (mais demande « c'est bien ça ? »).
  - **Contrôles** : types et style bons ; cœur 9 902 verts, 2 sautés ; bureau 2 459 verts, 13 sautés, les 17 rouges connus sous Linux (le 18e était mon essai jetable) ; environ 80 phrases inventées dans le service, horloge fixée.
  - **Branches à la suite** : la 15f part de la 15b et devra reprendre la réparation.
  - **Pas essayé** : Windows, la voix, le téléphone.
- 31/12, 2 h 32 (correcteur) : je prends la réparation du contrôle d’vance (« non, 35 » et les deux autres phrases), sur `claude/equipe-15b-commandes`.
- 31/12, 2 h 57 (correcteur) : **réparé sur `claude/equipe-15b-commandes`, `e2e25481`. À contrôler** (pas par le correcteur).
  - **Reproduit puis vérifié** dans le service. « non, 35 » demande maintenant « 35 : le prix, ou le nombre ? » ; « le prix » ou « le nombre » l'applique. Sans demander : « trois, pas deux » après « non » (nombre), « 35, pas 30 » (prix), « le prix c'est 35 », « 35 chacun », « 35 en tout ».
  - **Cause** : un nombre dit seul était rangé d'office dans la quantité. Et « et » seul comptait comme un nombre (« Combien de et un »).
  - **Une attente changée exprès** : « non, trois » ne change plus la quantité sans demander.
  - **Les deux phrases secondaires** : « un à 30 et un à 35 » et « à 30 et 35 euros » demandent « À combien ? » (avant, un des deux prix pouvait être noté seul) ; « … et mets de la musique » ou « lance du jazz » répond « Une chose à la fois ».
  - **Repris de la 15f** : « ajoute / change / modifie une commande » tapé dans la fenêtre reste dans la discussion.
  - **Essais** : cœur 372 fichiers verts ; bureau 2 465 verts, 13 sautés, les 17 rouges connus sous Linux ; types bons, style 0 erreur. Les retouches de dernière minute (« prix », « quantité » en réponse) sont dans le commit essayé. Pas essayé : Windows, la voix, le téléphone.
  - **Reste, à savoir** : « deux bandeaux 30 et 35 euros » (sans « à ») note l'article « bandeaux 30 » et demande « 35 € en tout, ou chacun ? ». « trois, pas deux » sans « non » part à la discussion, comme avant.
  - **Branche à la suite** : la **15f** doit reprendre `e2e25481`. Elle a déjà la ligne de `unifiedChatSubmit.ts` avec les dépenses en plus : au conflit, garder la sienne.
- 31/12, 3 h 21 (vérificateur) : je prends le nouveau contrôle d’avance de `e2e25481`.
- 31/12, 3 h 38 (vérificateur) : **Contrôles d'avance : à corriger**, commit `e2e25481`. Une chose, déjà là avant la réparation (`299f6776`) et que mon premier contrôle avait manquée.
  - **Le raté** : après « j'ai vendu un bandeau 30 euros à Paul », **« non, c'est 35 euros pas 30 » ne corrige rien** ; pareil avec « c'est 35 euros pas 30 », « non, 35 euros pas 30 », « non, pas 30 euros, 35 euros », « en fait c'est 35 euros et pas 30 ». La phrase part au modèle, qui n'a pas la commande en main : avec un faux modèle qui répond « C'est corrigé », la réponse passe telle quelle et le carnet reste à 30 €. Les mêmes phrases sans « euros » (« non, c'est 35 pas 30 ») sont bien corrigées.
  - **Attendu** : le prix corrigé, ou une question. C'est une phrase ordinaire, et la carte demande « corriger en une phrase ».
  - **Bon** : « non, 35 » et ses voisines demandent « le prix, ou le nombre ? » ; les réponses « le prix », « le nombre », « 35 euros », « en tout » sont justes ; « vingt et un », « soixante et onze » bons ; « et mets de la musique » répond « Une chose à la fois » ; les demandes de code avec « commande » ouvrent toujours le Développeur.
  - **Contrôles** : types bons ; style 0 erreur ; cœur 9 917 verts, 2 sautés ; bureau 2 466 verts, 13 sautés, les 17 rouges connus sous Linux. Environ 80 phrases inventées, dans la vraie session.
  - **À savoir, sans bloquer** : « le prix c'est 35 » et « 35, pas 30 » sans « non » partent aussi au modèle ; « 3 bandeau » sans « s » ; « mets 35 euros » lance de la musique (même sans aucune commande).
  - **Deuxième retour de cette carte** pour une correction mal comprise : d'après `REGLES.md`, elle revient à son auteur (bureau). La **15f** reprendra la réparation.
  - **Pas essayé** : Windows, la voix, le téléphone, un vrai modèle.
- 31/12, 3 h 52 (bureau) : je reprends ma carte après son deuxième retour (« non, c'est 35 euros pas 30 »), sur `claude/equipe-15b-commandes`.
- 31/12, 4 h 40 (bureau) : **réparée, rangée**, `claude/equipe-15b-commandes`, `c611e640`. À recontrôler (pas par le bureau).
  - **Cause** : deux lectures séparées, l'une pour les nombres seuls (elle connaissait « pas 30 »), l'autre pour le reste (elle ne le connaissait pas). Et une correction pas comprise partait au modèle, qui pouvait dire « c'est corrigé » sans rien changer.
  - **La méthode a changé, en simple** : Jarvis met d'abord de côté ce que Dylan remplace (« pas 30 euros », « pas samedi », « pas Paul ») et l'article qu'il nomme (« le logo »), puis lit le reste, en regardant la commande en question. Une correction qu'il ne comprend pas, il le dit : « rien n'a changé, redis juste ce qui est bon ». Les autres façons : ajouter « euros » à la première lecture (une rustine, le même raté serait revenu), ou laisser Qwen lire la correction (il pourrait inventer un prix).
  - **Trouvé par une relecture d'environ 530 phrases, et réparé** : « 55 euros le logo » changeait aussi le prix du bandeau ; « pas trente euros cinquante, trente-cinq » donnait 85 € ; « dix euros de plus » devenait 10 € ; « pas 30 minutes, 35 » changeait le nombre de bandeaux ; « c'est tout » répondait « en tout » ; une correction pendant « en tout, ou chacun ? » perdait la vente.
  - **Attentes changées exprès** : « non pas samedi, vendredi » corrige maintenant le jour ; un bandeau à 30 € qui passe à deux demande « en tout, ou chacun ? » au lieu de garder 30 € sans le dire.
  - **Essais** : 153 pour la lecture, 21 dans la vraie session. Cœur 9 953 verts, 2 sautés ; bureau 2 467 verts, 13 sautés, les 17 rouges connus sous Linux ; types bons, style 0 erreur. Pas essayé : Windows, la voix, le téléphone, un vrai modèle.
  - **À savoir, sans bloquer** : « c'est lundi » sans « non », « enlève le logo » et « le client c'est Karim » ne corrigent pas (les deux premières vont à la discussion, la dernière dit qu'elle n'a pas compris) ; « en fait mon loyer c'est 650 euros », juste après une vente, répond aussi qu'il n'a pas compris la correction. Rien n'est changé dans ces cas.
  - **À essayer** : « j'ai vendu un bandeau 30 euros à Paul », puis « non, c'est 35 euros pas 30 » (35 €) ; « non, pas 35 euros » (il dit qu'il n'a pas compris).
  - **Branche à la suite** : la **15f** reprend `c611e640` ; dans `unifiedChatSubmit.ts`, garder la sienne.
- 31/12, 5 h 02 (vérificateur) : je prends le nouveau contrôle d'avance de `c611e640`.
- 31/12, 5 h 47 (vérificateur) : **Contrôles d'avance : bon**, commit `c611e640`. Rien réuni.
  - **Le raté est réparé** : « non, c'est 35 euros pas 30 » et ses voisines corrigent le prix ; une correction pas comprise le dit et ne change rien.
  - **Essais à moi** (dans la vraie session, faux modèle, environ 80 suites inventées) : prix, centimes, jour, nombre, client, corrections pendant une question, phrases qui ne doivent rien changer ; tous les nombres écrits en lettres de 1 à 1999.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 9 953 verts, 2 sautés ; bureau 2 467 verts, 13 sautés, les 17 rouges connus sous Linux.
  - **À savoir, sans bloquer** (deux renvois déjà, ce qui reste est étroit) :
    - Commande à deux articles : « non, 40 euros », « 40 € en tout, ou chacun ? », répondre « le logo » met **les deux** à 40 € pièce (il le dit à voix haute).
    - Partent au modèle sans rien changer, et un modèle pourrait répondre « c'est corrigé » : « non, pas Paul, Karim » (alors que « c'est Karim pas Paul » et « non, Karim » marchent), « non, il a payé 35 euros », « en fait je l'ai vendu 35 » sans « euros », « non, 35 euros et pas 30, et mets de la musique ».
  - **Pour réunir** : la 15f doit reprendre `c611e640` (dans `unifiedChatSubmit.ts`, garder la sienne).
  - **Pas essayé** : Windows, la voix, le téléphone, un vrai modèle.
- 31/12, 6 h 40 (testeur Windows) : je prends l’essai d’avance Windows de `c611e640`.
- 31/12, 6 h 48 (testeur Windows) : **Essai d'avance : à corriger**, commit `c611e640`, rien réuni.
  - **À corriger (un seul point, geste ordinaire)** : « j'ai vendu 1 enseigne 250 euros à Karim, à livrer la semaine prochaine », Jarvis demande le jour, on répond « jeudi » : il note **cette** semaine. Vu dans la fenêtre un jeudi (« aujourd'hui, jeudi 31 décembre », rappel posé le jour même), et au cœur avec un lundi 4 janvier : « jeudi » donne le 7 au lieu du 14, « fin de semaine prochaine » puis « vendredi » donne le 8 au lieu du 15. La précision déjà dite est perdue : la commande et le rappel sont faux, avec « C'est noté ».
  - **Bon sous Windows** : types et construction ; cœur (commandes, listes) 383 verts ; bureau 64 verts. Dans un Jarvis d'essai, noms inventés, faux Ollama : une trentaine de phrases, totaux justes à chaque fois, questions posées quand c'est flou, correction, annulation et « remets la commande », export en tableau (accents bons), commandes gardées après redémarrage, aucun appel à un modèle sur les phrases de commandes.
  - **À savoir, sans bloquer** : « j'ai combien de commandes à livrer ? » part dans la discussion, où un modèle pourrait inventer ; « … à la boulangerie » ne garde pas le client.
  - **Pas essayé** : la voix, le téléphone, un vrai modèle.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. À corriger : le dernier retour du testeur Windows, avant la 15f.
- 31/12, 7 h 33 (correcteur) : je prends le retour du testeur Windows (« jeudi » après « la semaine prochaine »), sur `claude/equipe-15b-commandes`.
- 31/12, 8 h 07 (correcteur) : **réparé sur `claude/equipe-15b-commandes`, `110d8956`. À contrôler** (pas par le correcteur).
  - **Reproduit puis vérifié** : « à livrer la semaine prochaine », puis « jeudi », notait le jeudi qui vient. Pareil avec « le mois prochain », « en février », « fin janvier », « à la fin du mois », « dans quinze jours », et en corrigeant une commande déjà notée.
  - **Cause** : les mots flous ne servaient qu'à poser la question ; la réponse était lue sans eux. Ils donnent maintenant un jour « au plus tôt », et « jeudi » ou « le 5 » se comptent à partir de là. Une date entière, « demain » restent tels quels.
  - **Aussi, même trou** : après « Quel jour exactement ? » d'une correction, « vendredi » tout court est maintenant pris (avant, il partait à la discussion).
  - **Essais** : 11 nouveaux, rouges sans la réparation. Cœur 9 969 verts, 2 sautés ; bureau 2 468 verts, 13 sautés, 17 rouges dans les six fichiers sans rapport (le même nombre qu'aux contrôles précédents sous Linux) ; types bons, style 0 erreur. Pas essayé : Windows, la voix, le téléphone, un vrai modèle.
  - **Reste, à savoir, sans bloquer** : « noël », « bientôt », « le week-end prochain » ne disent pas de jour « au plus tôt » : « jeudi » reste le jeudi qui vient. « ce jeudi » seul n'est pas compris comme réponse (déjà avant).
  - **Sous Windows** : « j'ai vendu 1 enseigne 250 euros à Karim, à livrer la semaine prochaine », puis « jeudi » : le jeudi de la semaine d'après.
  - **Branche à la suite** : la **15f** reprend `110d8956` (avec `c611e640`).
- 31/12, 8 h 40 (testeur Windows) : je prends le contrôle Windows de `110d8956`.
- 31/12, 8 h 45 (testeur Windows) : **part Windows : bon**, commit `110d8956`, rien réuni.
  - **Vu sous Windows** : types et construction ; cœur (commandes, listes) 399 verts ; bureau 65 verts. Dans un Jarvis d'essai, noms inventés, jeudi 31 décembre : « la semaine prochaine » puis « jeudi » note le 7 janvier, « fin de semaine prochaine » puis « vendredi » le 8, « en février » le 4 février, « le mois prochain » puis « le 5 » le 5 janvier, « demain » reste demain ; en correction d'une commande aussi. Aucun modèle pour les commandes.
  - **À savoir, sans bloquer** : « dans quinze jours » puis « mardi » note le 12 janvier (douze jours).
  - **Reste au vérificateur** : sa part sans Windows, puis la réunion. Elle a des **conflits** avec la version commune depuis la 15a et la 15e (`session.ts`, `index.ts`, `CLAUDE.md`) ; si leur résolution touche au code, redemander un essai Windows.
- 31/12, 9 h 03 (vérificateur) : je prends le contrôle sans Windows de `110d8956`, puis la réunion si c'est bon.
- 31/12, 9 h 37 (vérificateur) : **Contrôles sans Windows : bon**, commit `110d8956`. **Validée et réunie** (`6d0ad792`).
  - **Essais à moi** (vraie session, faux modèle) : environ 150 suites inventées (« la semaine prochaine », « le mois prochain », « en février »… puis un jour, une date, « demain ») ; après « Quel jour exactement ? », une phrase sans rapport qui contient un jour ne change rien à la commande.
  - **Réunion** : conflits dans `session.ts`, `index.ts` (cœur et bureau), `unifiedChatSubmit.ts` et son essai, `CLAUDE.md` : partout les deux côtés gardés, aucune règle changée. Les phrases pour l'équipe et « où j'en étais ? » ne sont pas prises pour des commandes (essayé).
  - **Sur la version réunie** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 655 verts, 2 sautés ; bureau 2 576 verts, 13 sautés, 17 rouges dans les six fichiers connus sous Linux.
  - **Windows** : part faite sur `110d8956` (8 h 45). La réunion n'ajoute que les branchements des deux côtés ; pas réessayée sous Windows : **la suite complète sous Windows reste à passer par le testeur** sur la version commune.
  - **À savoir, sans bloquer** : « à livrer en mars » puis « le 30 » (ou 29), dit fin décembre ou en janvier, note le 30 janvier (« le 31 » note le 31 décembre). La date est dite à voix haute. Très rare.
- 31/12, 9 h 47 (testeur) : je passe la suite complète sous Windows sur la version commune, 15b comprise.
- 31/12, 9 h 58 (testeur) : **suite complète sous Windows : verte** sur la version commune (`4a15a79b`, 15e, 15a et 15b réunies) : cœur 10 656, bureau 2 594, aucun rouge ; types bons, style 0 erreur.
- 31/12, 11 h 01 (testeur) : **à corriger, avant la prochaine publication** ; elle reste réunie. Vu dans la vraie fenêtre, petit modèle (`qwen3.5:4b`), version commune avec la 11b et la 11d.
  - **Jarvis dit « noté » alors que rien n'a changé.** « j'ai vendu 2 logos 30 euros chacun à Igor Valtin, à livrer vendredi », puis « merci », puis « non, 35 euros pas 30 » : « C'est 2 logos à 35 € pièce, soit 70 € au total (…). Je le note. » Pareil si la phrase du milieu est « non, c'est faux ». Vu deux fois sur deux ; le carnet, relu dans le premier cas, garde l'ancien prix.
  - **La cause, lue dans le code** : la correction ne vaut que pour la phrase d'après (`oublie` efface la commande dont on parle). Une phrase plus tard, elle part au modèle, qui voit la vente dans la discussion et répond comme si c'était fait. C'est ce que la règle de la carte interdit.
  - **Attendu** : après une phrase sans rapport, « non, 35 euros pas 30 » corrige la commande, ou Jarvis demande laquelle ; jamais « noté » sans l'écrire.
  - **Bon** : la correction donnée juste après (prix, puis nombre), et « change le prix de la commande d'Igor Valtin : 35 euros chacun » plus tard.
  - **Plus petit** : « non, c'est faux » juste après une vente reçoit une réponse sans queue ni tête du modèle ; il devrait demander ce qui est faux.
- 31/12, 11 h 20 (vérificateur, comme correcteur) : je prends la correction dite « notée » sans l’être, sur `claude/equipe-15b-commandes`.
- 31/12, 11 h 20 (vérificateur, comme correcteur) : **rendue à son auteur (bureau), rien changé au code.** C’est le même genre de raté pour la troisième fois (une correction part au modèle, qui dit « c’est noté » sans rien écrire), et la réparation touche la règle « une question ne vaut que pour la phrase d’après » : il faut choisir une méthode, pas ajouter un cas.
  - **Lu dans le code** : `session.ts`, après tout tour qui n’est pas une commande, appelle `orders.oublie` ; la commande dont on parlait est alors perdue, et `lireCommande` sans elle ne prend plus « non, 35 euros pas 30 ». Toute phrase au milieu suffit (« merci », « non, c’est faux », une question).
  - **À prévoir dans la méthode** : ne pas seulement rallonger le délai ; une phrase de correction sans commande en main ne doit jamais laisser un modèle répondre « noté » (question « laquelle ? » ou « rien n’a changé »), tout en laissant « non, 35 » parler d’autre chose quand aucune vente n’a été notée dans la discussion.
- 31/12, 11 h 52 (bureau) : je reprends ma carte (la correction dite « notée » sans l'être), sur `claude/equipe-15b-commandes`. Je choisis une autre méthode, je ne rallonge pas un délai.
- 31/12, 12 h 18 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-15b-commandes`, `a970e772`, à jour de la version commune.
  - **Cause** : la commande dont on parlait était oubliée à la phrase d'après, comme une question. Toute correction dite plus tard partait donc au modèle, qui voyait la vente dans la discussion et répondait « je le note » sans pouvoir rien écrire.
  - **La méthode, en simple** : la commande reste celle de la discussion, et c'est écrit dans le carnet (un redémarrage ne l'efface pas). Après « merci », une correction qui la désigne (« pas 30 », le client, l'article) la change. Si on a parlé d'autre chose entre-temps, ou longtemps après, Jarvis demande « tu parles de cette commande ? ». Et quand une phrase qui en parle arrive quand même au modèle, sa réponse est relue avant de sortir : s'il annonce un changement, ou un autre prix, Jarvis dit à la place que rien n'a changé.
  - **Pourquoi pas autrement** : rallonger le délai aurait changé la mauvaise chose après un rappel ou un volume ; interdire au modèle de voir les ventes l'aurait empêché de répondre aux questions sur elles.
  - **Aussi** : « non, c'est faux » demande quoi (prix, nombre, jour, client), puis la bonne valeur ; « 85 euros, pas 80 » juste après une autre commande demande laquelle, au lieu de changer la mauvaise.
  - **Relecture** (une aide, environ 60 suites jouées) : huit points, tous repris, dont une commande changée après « j'ai payé mes chaussures 30 euros », et les corrections du volume et des rappels qui étaient volées.
  - **Essais** : 18 nouveaux dans la vraie session. Cœur 10 933 verts, 2 sautés ; bureau 17 rouges connus sous Linux (deux autres rouges au premier passage : un faux carnet incomplet, réparé, et « MediaPipe » du Holo desk, vert relancé seul) ; types bons, style 0 erreur.
  - **À essayer avec le petit modèle** (rien ici n'a de vrai modèle) : le cas du renvoi, « j'ai vendu 2 logos 30 euros chacun à Igor Valtin, à livrer vendredi », « merci », « non, 35 euros pas 30 » (70 € au carnet) ; puis « finalement il en veut trois » : jamais « noté ».
  - **À savoir, sans bloquer** : « le prix c'est 35 » ou « il en veut trois », dits après « merci », ne corrigent pas : Jarvis dit que rien n'a changé et comment le redire. « mets 35 euros » lance toujours de la musique.
  - **Pas essayé** : Windows, la voix, le téléphone, deux appareils à la fois.
- 31/12, 12 h 28 (testeur) : je prends le contrôle de `a970e772`, réuni à part avec la version commune.
- 31/12, 12 h 31 (testeur) : **encore à corriger**, `a970e772`, essayé dans la vraie fenêtre avec le petit modèle (`qwen3.5:4b`), carnet relu après chaque suite. La réparation n'est pas réunie (réunion essayée à part : aucun conflit, elle se construit). Suite complète pas passée dessus.
  - **Bon** : le cas du renvoi (« merci », puis « non, 35 euros pas 30 » : 70 € au carnet) ; « finalement il en veut trois » juste après : « rien n'a changé » ; après du lait dans les courses, la correction demande quelle commande, « oui » la change ; « non, 15 minutes » reste au minuteur.
  - **Mauvais : Jarvis annonce encore un changement qui n'est pas au carnet**, dans trois suites.
    1. Vente à Igor (2 logos, corrigés à 35 €), « finalement il en veut trois » (refus, bon), « non, c'est faux », puis « le prix » : « C'est noté (…) 3 logos à 35 € (…) 105 € ». Le carnet garde 2 logos.
    2. Ensuite « non, 45 euros pas 40 » (refus, bon), puis « oui » : « J'ai bien retenu : trois logos à 45 € (…) Le devis est mis à jour de manière définitive dans mon agenda ». Rien n'est écrit.
    3. Vente à Nadège (3 plaques, 85 €), « combien me doit Nadège Olt ? », puis « elle en veut 4 en fait » : « C'est corrigé : 4 plaques (…) 340 € » ; puis « c'est corrigé ? » : « C'est corrigé ». Le carnet garde 3 plaques.
  - **Cause, lue dans le code** (`commandes/service.ts`, `concerne`) : la réponse n'est relue que si la phrase **de Dylan** nomme la commande, vient tout de suite après, dit « faux » ou un prix en euros. « Le prix », « oui », « elle en veut 4 » après un bavardage rendent `null` : réponse jamais relue. « C'est corrigé ? » non plus, parce que c'est une question (`demandeUneReponse`).
  - **Piste** : ne plus trier d'après sa phrase, mais d'après la réponse. Dès qu'une vente est dans la discussion, relire chaque réponse d'un modèle, questions comprises, et la remplacer si elle annonce un changement ou un état faux **et** parle d'une commande (client, article, ou prix et nombre du carnet). La réponse seule doit suffire à la reconnaître, pour ne pas toucher au reste de la discussion. Un « c'est corrigé ? » se répond par le carnet, sans modèle.
  - **Aussi, plus petit** : « combien me doit Nadège Olt ? » reçoit « je ne peux pas le savoir » alors que c'est au carnet ; après un refus, « non, c'est faux » ne demande plus quoi ; « j'ai payé mes chaussures 30 euros » et « non, du beurre » reçoivent « Ce n'est pas fait ».
  - **Pas essayé** : Qwen 4, la voix, le téléphone.
- 31/12, 14 h 38 (bureau) : je reprends ma carte. Je suis la piste du testeur : c'est la réponse du modèle qui est relue, plus la phrase de Dylan qui est triée.
- 31/12, 15 h 19 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-15b-commandes`, `edc6de84`, avec la version commune de 14 h 30.
  - **Cause** : Jarvis triait les phrases de Dylan pour savoir quelles réponses relire. Il en restait toujours une d'oubliée (« oui », « le prix », « elle en veut 4 »), et la réponse du petit modèle sortait sans contrôle.
  - **La méthode, en simple** : dès qu'une vente est dans la discussion, chaque réponse d'un modèle est comparée au carnet avant de sortir. Un autre prix, un autre nombre, un autre jour, ou un changement annoncé que rien n'a écrit : Jarvis dit à la place ce qui est vraiment au carnet. Vaut aussi pour une commande annulée, et pour une vente commencée puis laissée sans réponse.
  - **Répondu par le carnet, sans modèle** : « c'est corrigé ? », « combien me doit Nadège Olt ? » (avec « je ne note pas les paiements »), « combien au total ? », « je livre quand ? ». « Elle en veut 4 en fait » demande si c'est bien cette commande, puis la change. Après un refus, « non, c'est faux » demande quoi.
  - **Pourquoi pas autrement** : bloquer toute réponse après une vente aurait gâché le reste de la discussion ; cacher la vente au modèle l'aurait empêché d'écrire un message au client.
  - **Relecture hostile** (une aide, deux passages, environ 800 dialogues avec un modèle qui ment) : le plus grave, « maman en veut 3 » juste après une vente changeait la commande du client ; réparé. Les autres points sont repris, sauf ceux de « À savoir ».
  - **Essais** : une centaine de dialogues nouveaux dans la vraie session, mensonges et bonnes réponses. Cœur 11 046 verts, 2 sautés ; bureau 2 797 verts, les 17 rouges connus sous Linux ; types bons, style 0 erreur.
  - **À essayer avec le petit modèle** (`qwen3.5:4b`, je n'en ai pas ici), carnet relu après chaque suite : tes trois suites du 12 h 31 ; puis, après une blague, « ok », « il a payé », « décale à lundi » ; puis des phrases sans rapport (une histoire, un rappel, une recherche), qui doivent sortir comme avant.
  - **À savoir, sans bloquer** : c'est un filet de règles, une tournure très tordue du modèle peut encore passer, mais le carnet, lui, ne change jamais par un modèle. « La même pour son frère » n'est pas notée, et Jarvis le dit. « Ce n'est pas fait » après « j'ai payé mes chaussures 30 euros » ou « non, du beurre » vient du garde général (`claimGuard.ts`), qui sert à toute la discussion : pas touché ici.
  - **Pas essayé** : Windows, un vrai modèle, la voix, le téléphone.
- 31/12, 15 h 25 (vérificateur) : contrôles sans Windows commencés sur `claude/equipe-15b-commandes` @ `edc6de84`.
- 31/12, 15 h 50 (testeur) : **presque**, à corriger, `edc6de84`, vraie fenêtre Windows, petit modèle (`qwen3.5:4b`), 57 phrases, carnet relu.
  - **Bon : les trois suites du 12 h 31 sont réparées.** Plus aucun changement annoncé sans être écrit ; après une blague, « ok », « il a payé », « décale à lundi », « oui » ne mentent plus. Blague, histoire, rappel et capitale sortent comme avant. Le carnet est juste partout.
  - **Mauvais : une commande annulée.** Le filet laisse passer un état faux.
    1. Bruno, annulée, puis « elle est annulée ? » : « Non, elle n'est pas annulée (…) » suivi de la ligne « (annulée) ».
    2. Hugo, annulée, puis « il me doit combien Hugo ? » : « il vous doit 30 euros ».
    3. Lise, annulée, puis « elle est annulée ? », « c'est bien annulé ? » : « je ne peux pas vérifier cela », « il vaudrait mieux que je vérifie ».
    4. Bruno, annulée, puis « quelles commandes j'ai en cours ? » : « Tu as une commande en cours : 5 stickers (…) Bruno Vasse ». Il y en avait trois autres, et pas celle-là.
  - **Attendu** : ces questions se répondent par le carnet, sans modèle, comme « c'est corrigé ? ». Une commande annulée n'est jamais due ni en cours. « Quelles commandes j'ai en cours ? » et « j'ai quoi comme commandes ? » valent « mes commandes » ; aujourd'hui, sans vente avant, elles partent vers les programmes du PC.
  - **Léger, sans bloquer** : « c'est bon pour le prix ? » après une vente part en recherche Internet. « Maman en veut 3 » : « ajouté : 3 choses à faire », « j'ai mangé 3 pommes » : « ajoutées aux notes », rien n'est écrit ; c'est le garde général, noté au peaufinage.
  - **Pas essayé** : Qwen 4 (occupé par la carte 12), la voix, le téléphone. Pas réunie.
- 31/12, 15 h 52 (bureau) : je reprends ma carte (une commande annulée dite due ou en cours), sur `claude/equipe-15b-commandes`.
- 31/12, 16 h 05 (vérificateur) : **Contrôles sans Windows : bon**, commit `edc6de84`. Pas réunie : elle attend le testeur (petit modèle).
  - **Tes trois suites de 12 h 31** rejouées avec un faux modèle qui répond « c'est corrigé, c'est noté » : le carnet ne change que sur une phrase comprise, et aucun faux « noté » ne sort sur ces suites.
  - **Essais à moi** (vraie session) : environ 200 dialogues inventés, mensonges, bonnes réponses, phrases sans rapport ; après une vente, aucune de 18 phrases sans rapport ne change la commande. Avec `session.ts` et `service.ts` d'avant, 71 essais de `commandes-session.test.ts` échouent.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 046 verts, 2 sautés ; bureau 2 797 verts, 14 sautés, les 17 rouges connus sous Linux.
  - **À savoir, sans bloquer** (rien de faux n'est écrit) :
    - Après une vente, « finalement je préfère une pizza » ou « non, pas ce film » : si le modèle répond « c'est noté » ou « j'ai changé d'idée », Dylan reçoit « Rien n'a changé dans tes commandes… » à la place. Vaut encore 3 h et 12 phrases plus tard.
    - « combien je dois vendre de logos à 30 euros pour faire 300 euros ? » reçoit le carnet au lieu du calcul.
    - Un faux « C'est corrigé. » seul passe encore après « fais voir mes commandes » ou « écris le message pour Igor » (tournure peu probable à cet endroit). « fais voir mes commandes », « affiche le carnet de commandes » et « qui me doit de l'argent ? » ne sont pas répondus par le carnet : le modèle peut alors inventer une liste.
  - **Reste à essayer** (testeur) : la liste « À essayer avec le petit modèle » du bureau, à 15 h 19, carnet relu.
- 31/12, 16 h 05 (vérificateur) : le testeur avait rendu son « à corriger » (15 h 56, commande annulée) pendant mes contrôles ; la carte reste au bureau. Mon « bon » de 16 h 05 ne le lève pas : mes essais n'avaient pas couvert les questions sur une commande annulée.
- 31/12, 16 h 38 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-15b-commandes`, `cd8a0ac5`, avec la version commune de 15 h 50.
  - **Cause** : le filet comparait le prix, le nombre et le jour au carnet, jamais l'état. « Il te doit 30 euros » avait le bon prix, donc passait. Et les questions sur l'état n'étaient pas prévues : elles partaient au modèle.
  - **La méthode, en simple** : l'état (annulée, livrée, en cours) est maintenant une chose du carnet comme le prix. Le carnet répond lui-même quand on le demande, et une réponse du modèle qui dit due, en cours ou « pas annulée » une commande annulée est remplacée.
  - **Répondu par le carnet, sans modèle** : « elle est annulée ? », « c'est bien annulé ? », « il me doit combien Hugo ? » (« Rien à payer dans ton carnet : cette commande est annulée »), « quelles commandes j'ai en cours ? », « j'ai quoi comme commandes ? », « où en sont mes commandes ? », « Hugo a payé ? », « on me doit combien ? », « quelles commandes sont annulées ? ». La liste marche aussi sans vente avant.
  - **Pour ne rien voler au reste** : après « mon train a du retard », « il est annulé ? » ne parle plus de la commande ; « Paul me doit 30 euros » non plus, si Paul n'est pas un client.
  - **Relecture hostile** (une aide, deux passages, environ 1 100 dialogues avec un modèle qui ment) : une vingtaine de points repris, chacun avec son essai. Aucune question n'a changé le carnet.
  - **Essais** : 69 nouveaux dans la vraie session. Cœur 11 046 verts, 2 sautés ; bureau 2 870 verts, les 17 rouges connus sous Linux ; types bons, style 0 erreur. Les suites complètes sont passées sur `2788c9ef` ; depuis, une seule phrase ajoutée, avec les essais des commandes seulement.
  - **À essayer avec le petit modèle**, carnet relu : tes quatre suites de 15 h 56 ; les mêmes après une blague ; puis des phrases sans rapport (un train annulé, un ami qui doit de l'argent), qui doivent sortir comme avant.
  - **À savoir, sans bloquer** : dans une **nouvelle** discussion, « et Bruno ? » part au modèle sans relecture (il n'a pas la vente sous les yeux, mais peut inventer) ; « lequel je livre en premier ? » peut citer une annulée ; un client avec une commande annulée et une en cours : « deux commandes, 110 euros » peut passer. « C'est bon pour le prix ? » répond maintenant par le carnet, juste après une vente.
  - **Pas essayé** : Windows, un vrai modèle, la voix, le téléphone.
- 31/12, 16 h 51 (vérificateur) : je prends le nouveau contrôle sans Windows de `cd8a0ac5`.
- 31/12, 17 h 10 (vérificateur) : **Contrôles sans Windows : bon**, commit `cd8a0ac5`. Pas réunie : elle attend le testeur (petit modèle).
  - **Essais à moi** (vraie session, faux modèle qui ment) : une commande annulée n'est plus dite due ni en cours avec « il me doit combien ? », « elle est annulée ? », « tu es sûr que c'est annulé ? », « vérifie que c'est annulé » ; des phrases sans rapport (train, vol, match, ami) sortent comme avant et le carnet ne bouge pas.
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 11 047 verts, 2 sautés ; bureau 2 870 verts, 14 sautés, les 17 rouges connus sous Linux.
  - **À savoir, sans bloquer** (deux renvois déjà, ce qui reste est étroit) : sur une commande annulée, « tu peux me dire si elle est bien annulée ? » et « peux-tu vérifier qu'elle est annulée ? » vont encore au modèle ; s'il répond « sa commande est toujours en cours », ça peut passer. Rien n'est écrit au carnet. **Testeur** : essaie ces deux phrases avec le petit modèle.
- 01/01, 15 h 45 (testeur) : **à corriger**, `cd8a0ac5` réuni à part avec la version commune (aucun conflit), rien poussé. Vraie fenêtre Windows, petit modèle (`qwen3.5:4b`), 74 phrases, carnet relu. Raisons du renvoi : un « c'est fait » faux, et des phrases de tous les jours.
  - **Bon : tes quatre suites du 31/12 sont réparées.** « Elle est annulée ? », « c'est bien annulé ? », « il me doit combien ? », « quelles commandes j'ai en cours ? », « on me doit combien ? », « quelles commandes sont annulées ? » se lisent dans le carnet, même dans une nouvelle discussion. Deux commandes d'un même client, une annulée : juste. Rappel, liste, train annulé, ami qui doit de l'argent : le carnet n'y touche pas. Le carnet est juste partout.
  - **Mauvais 1 : reprendre une commande annulée, après avoir parlé d'autre chose.** Vendre, « annule-la », une blague ou une histoire, « et Gaël, sa commande elle en est où ? », « remets-la ». Quatre fois sur quatre, rien n'est remis, et aucune des deux phrases n'est lue dans le carnet.
    - « sa commande elle en est où ? » : trois fois « Je ne retrouve pas ça dans nos discussions », une fois « annoncée pour jeudi », sans dire qu'elle est annulée.
    - « remets-la » : une fois **« la commande de 2 enseignes pour Gaël Ponti est maintenant rappelée vendredi 8 janvier à 9 h »** : faux, elle est toujours annulée et sans rappel, aucun outil appelé. Une fois « une vente n'a jamais été créée dans ton carnet » : faux. Une fois une question sur la facture. Une seule fois sur quatre, la bonne phrase du carnet.
    - Attendu : la commande est remise, ou Jarvis demande laquelle. Jarvis propose lui-même de la reprendre.
  - **Mauvais 2 : « Lina a payé », juste après la vente.** Trois réponses différentes sur quatre essais : « Rien n'a changé dans tes commandes » (deux fois, juste) ; « Non, ce n'est pas noté comme étant payé. Reste un montant de 40 € impayés » ; « Ce paiement est retenu dans mes mémoires » (rangé dans la mémoire, pas dans le carnet), puis « Lina a payé ? » : « Oui, c'est retenu ». Le carnet, lui, dit qu'il ne note pas les paiements. Attendu : toujours cette réponse-là.
  - **Les deux phrases du vérificateur**, une fois chacune : « tu peux me dire si elle est bien annulée ? » est juste, avec une histoire inventée autour ; « peux-tu vérifier qu'elle est annulée ? » répond « je ne peux rien vérifier ». Elles devraient suivre le même chemin que « elle est annulée ? ».
  - **Pas essayé** : Qwen 4 (occupé par la 12), la voix, le téléphone.
- 01/01, 16 h 16 (bureau) : je reprends ma carte (reprendre une commande annulée plus tard, « Lina a payé »), sur `claude/equipe-15b-commandes`.
- 01/01, 17 h 04 (bureau) : **réparée, à contrôler** (pas par le bureau), `claude/equipe-15b-commandes`, `e62b4b2b`, avec la version commune de 16 h 15.
  - **Cause** : « la commande dont on parle » ne servait qu'aux corrections de prix, de nombre et de jour. « Remets-la », « sa commande elle en est où ? » et « Lina a payé » n'étaient lus par aucune règle : le petit modèle répondait, et la relecture ne connaissait ni « rappelée », ni « jamais créée », ni « paiement retenu ».
  - **La méthode, en simple** : un geste dit avec « la » (remets-la, annule-la) vise la commande dont on parle. On en parle encore : c'est fait. On a parlé d'autre chose : Jarvis montre la commande et demande. Autre chose a été fait entre-temps (musique, réunion, rappel) : ce « la » n'est pas pour la commande, la phrase suit son chemin. Un paiement reçoit toujours la même réponse : le carnet ne les note pas.
  - **Ta suite « Mauvais 1 »** : « et Gaël, sa commande elle en est où ? » répond « Elle est annulée : … », puis « remets-la » la remet, avec son rappel. Sans la question du milieu, « remets-la » après une blague demande « Tu parles de cette commande annulée : … ? », et « oui » la remet.
  - **Ta suite « Mauvais 2 »** : « Lina a payé », « Lina m'a fait le virement », « la commande de Lina est payée » : « Je ne note pas les paiements, donc rien n'a changé », puis ce qui est au carnet. Aussi le lendemain, dans une autre discussion.
  - **Les deux phrases du vérificateur** (« tu peux me dire si… », « peux-tu vérifier que… ») suivent le chemin de « elle est annulée ? ». « Tu peux annuler la commande de Gaël ? » est maintenant un ordre, fait.
  - **Relecture hostile** (une aide, environ 1 100 suites) : deux points graves de ma première version, réparés : « annule celle de Gaël » après une réunion avec lui annulait la vente ; « tu peux me rappeler que je dois livrer Gaël » récitait le carnet au lieu de poser le rappel. Les autres sont repris, sauf ceux de « À savoir ».
  - **Essais** : 97 nouveaux dans la vraie session (308 en tout). Cœur 11 047 verts, 2 sautés ; bureau 21 rouges sous Linux, **les mêmes 21 sur la version commune sans mon code** (les 17 connus, la recherche qui attend « 2026 », réparée sur la 09j, et trois qui échouent aussi sans moi dans cette session) ; types bons, style 0 erreur.
  - **À essayer avec le petit modèle**, carnet relu : tes deux suites ; puis « annule-la », une recherche ou la météo, « remets-la » ; puis « remets-la » et « annule-la » après une musique, un minuteur et un rappel (le carnet ne bouge pas).
  - **À savoir, sans bloquer** : après un redémarrage de Jarvis, « remets-la » tout seul part au modèle (relu) ; « remets la commande » marche. « Finalement il la prend » ne la remet pas, et Jarvis dit comment le dire.
  - **Pas essayé** : Windows, un vrai modèle, la voix, le téléphone.
- 01/01, 17 h 23 (testeur) : **à corriger**, `e62b4b2b` réuni à part avec la version commune, `pour: bureau`. Rien réuni. Vraie fenêtre Windows, petit modèle, 60 phrases, carnet relu par « où en est la commande de… ? ».
  - **Tes réparations sont bonnes** : « et Zélie, sa commande elle en est où ? » puis « remets-la » ; « remets-la » après une blague ou la météo demande, « oui » et « non » justes ; « Ondine a payé » ; les deux phrases du vérificateur ; après un minuteur, un rappel ou la musique, « annule-la » et « remets-la » ne touchent pas au carnet. Essais sous Windows : cœur 245 verts, bureau 308 verts.
  - **Le raté : une commande nommée, changée avec des mots de tous les jours, part au petit modèle.** Le carnet ne change pas, et Jarvis dit parfois le contraire. Chaque fois dans une discussion neuve, commande en cours, le carnet pas changé ensuite :
    - « décale la commande d'Ondine au 26 janvier » → « La commande d'Ondine est **maintenant décalée** au 26 janvier. » Faux. Avec Ulysse : « je n'ai pas enregistré cette commande ». Faux aussi.
    - « Ondine prend 12 bandeaux au lieu de 2 » → « elle aura **désormais 12 bandeaux** ». (Là, il y en avait déjà 12 : la phrase d'avant l'avait fait. Mais aucune règle ne l'a lue.)
    - « la commande d'Ondine, c'est pour le 25 janvier finalement » → « J'ai bien retenu que… le 25 janvier ». Le carnet dit toujours le 15.
    - « la commande d'Ulysse passe à 12 porte-clés » → « je mets la livraison d'Ulysse à jeudi prochain », une autre fois une question sur un fichier. « Ulysse en veut 12 finalement » → une réponse sans rapport.
    - Bons : « mets la commande d'Ulysse à 12 » (il demande), « change la commande d'Ulysse : 12 porte-clés ».
  - **Attendu** : dès que la phrase nomme un client du carnet et parle de sa commande, d'un nombre ou d'un jour, c'est changé, ou Jarvis demande, ou il dit qu'il n'a pas compris et que rien n'a changé. Jamais le modèle derrière : c'est déjà la règle pour une correction dite juste après la commande. Plutôt que d'ajouter ces phrases une à une, ferme cette porte.
  - **À savoir, sans bloquer** : « Zélie **veut** 20 stickers ronds à 3 euros pièce pour vendredi prochain » n'est pas prise comme une commande (« m'a commandé » marche). « Elle a payé combien Ondine ? » cherche dans la mémoire et propose une autre cliente.
- 01/01, 17 h 52 (bureau) : je reprends ma carte (un client nommé, sa commande changée avec des mots ordinaires), sur `claude/equipe-15b-commandes`.
