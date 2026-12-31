---
statut: validee
code: pret
controle: bon
pour: verificateur
auteur: bureau
depend-de: 15b
repare: correcteur
---

# 15f — Lire les tickets et les factures en photo

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**. Pour Driver's Ink, avec les commandes de la 15b : ce qui rentre, ce qui sort.

Une photo depuis le téléphone : Jarvis lit le fournisseur, la date, le total et la TVA, les montre à côté de la photo, et range la dépense après son oui.

- **Cherche d'abord** : PaddleOCR-VL, petit et local. Compare-le à ce que « Les yeux » savent déjà lire avant d'ajouter un modèle ; un téléchargement attend son oui.
- **Un montant n'est jamais deviné** : illisible ou douteux, il est demandé. Les additions sont faites par du code, et un total qui ne tombe pas juste se voit.
- Le même ticket photographié deux fois est repéré.
- La photo est gardée avec la dépense, sur le PC seulement. Rien dans le dépôt, les journaux ni l'entraînement. Les essais inventent leurs tickets.
- Un export en tableau. Ce n'est pas une comptabilité officielle ; dis-lui de garder les originaux.

**Réussi si** : sur vingt tickets inventés, froissés ou mal éclairés compris, aucun montant faux n'est enregistré sans question.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Construis le rangement, les additions, le doublon, la question quand un montant est douteux, et la lecture par « Les yeux » derrière une prise. La comparaison avec PaddleOCR-VL demande un téléchargement : pas faite, note-la.
- 30/12, 22 h 23 (bureau) : prise. Branche `claude/equipe-15f-tickets`, partie de la 15b (`code: pret`). La 11b et la 11d attendent : la 11a est chez le correcteur. Le but, compris ainsi : une photo de ticket devient une dépense juste, ou une question ; jamais un montant deviné.
- 30/12, 22 h 57 (bureau) : **rangée, code prêt**. Branche `claude/equipe-15f-tickets`, `f2de7983`, partie de la 15b (`299f6776`) réunie avec `claude/equipe` de 22 h 25. À contrôler après la 15b.
  - **La méthode, en simple** : les yeux de Jarvis, déjà là, recopient la photo deux fois, la seconde un peu recadrée. Le code compare, cherche le montant sur la bonne ligne et refait le compte (hors taxes plus TVA, somme des articles). Un désaccord, et Jarvis demande. Ce que ça ne sait pas faire : un ticket sans taxe ni détail ne peut pas être vérifié par le calcul ; Jarvis le dit et lui demande de bien regarder. L'autre façon, PaddleOCR-VL, demande un téléchargement : **pas comparée**, la place est prête pour la brancher (`LireTicket`).
  - **Ce qu'il peut dire** : une photo avec « range ce ticket », « note cette facture » ; puis « oui », « 42,90 », « la date c'est hier », « laisse tomber ». Plus tard : « combien j'ai dépensé ce mois-ci ? », « ce qui rentre et ce qui sort », « annule la dernière dépense », « exporte mes dépenses ». Rien n'est rangé sans son oui.
  - **Réussi si** : 27 tickets inventés, dont des lectures fausses, dans `depenses.test.ts` : aucun total faux n'est proposé sans question ou sans « regarde-le bien ». La relecture a trouvé onze défauts (un « merci » qui rangeait, une phrase ordinaire qui changeait une dépense, un sous-total pris pour le total…), réparés avec leurs essais.
  - **Essais** : cœur 10 084 verts ; bureau, tout vert sauf les 17 déjà rouges sous Linux. Types, style et construction bons (sans les fichiers de voix).
  - **Pas essayé, et c'est le plus important** : la vraie lecture d'une photo. **Pour le testeur, avec Ollama** : vingt tickets dessinés, froissés, sombres ou de travers, sont dans `tests/banc-tickets` avec la commande dans le `README.md`. Bon si « faux » est vide partout. Pas essayé non plus : Windows, le téléphone.
  - **À savoir** : « Les yeux » doivent être allumés. Les photos vont dans la sauvegarde de Jarvis. Cette branche corrige aussi la 15b : « change la commande de Camille : 40 euros », tapé dans la fenêtre, ouvrait le Développeur.
- 31/12, 3 h 13 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `f2de7983`.
- 31/12, 3 h 30 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, commit `f2de7983`. Lectures de tickets inventées (espèces, remise, deux lectures différentes, TVA) et réponses à « je range ? » essayées ; types et style bons ; cœur 10 084 verts ; bureau, les 17 rouges connus sous Linux seulement ; tickets dessinés, noms inventés. **Pas vu** : la vraie lecture d'une photo, Windows, le téléphone.
  - Limite, pas bloquante : une deuxième photo envoyée avant d'avoir répondu à la première remplace le premier ticket sans le dire.
  - **Pour réunir** : cette branche doit reprendre `e2e25481` (réparation de la 15b).
- 31/12, 4 h 13 (testeur Windows) : **Essai d'avance : bon dans la petite fenêtre**, commit `f2de7983`, rien réuni. Jarvis d'essai sous Windows, sans modèle : les « lectures » du ticket étaient écrites par moi dans un faux serveur ; tickets dessinés, dossiers à part.
  - **Vu** : rien n'est rangé avant « oui » ; la même photo est repérée ; deux lectures différentes = question sur le total ; « merci » et « oui » sans montant ne rangent rien ; un total illisible est demandé ; « laisse tomber » ne garde rien ; total du mois juste ; tableau exporté correct ; « annule la dernière dépense » la garde au carnet ; aucun nom de fournisseur dans les journaux.
  - **À corriger avant de réunir, mais pas propre à cette carte** : dans la **grande** fenêtre, la photo jointe est perdue à l'envoi, « range ce ticket » part à la discussion (voir mon rapport).
  - **Pas essayé** : la vraie lecture d'une photo (testeur, avec le modèle), le téléphone, la voix.
- 31/12, 6 h 47 (testeur) : je prends l'essai d'avance avec le vrai modèle, `f2de7983`.
- 31/12, 6 h 57 (testeur) : **Essai d'avance avec le vrai modèle des yeux : à corriger, un seul point**, `f2de7983`, rien réuni. `qwen3-vl:4b-instruct` sur la 2060, 10 à 14 s par ticket (54 s le premier, chargement compris).
  - **Les vingt tickets du banc : aucun montant, TVA ni date faux.** 16 prêts à ranger, 4 totaux demandés par prudence alors qu'ils étaient bien lus.
  - **Quinze tickets à moi, plus durs** (délavé à 22 %, presque noir, en biais, taché ou déchiré sur le total, pourboire, acompte, deux TVA, cumul de fidélité, péage minuscule) : quatorze bons. Total caché ou déchiré : demandé, jamais deviné. Le cumul de 245 €, pris pour le total par le modèle, est arrêté par le contrôle.
  - **À corriger : un avoir est proposé comme une dépense.** Ticket « AVOIR, Retour lampe -24,90, TOTAL -24,90 €, Remboursé sur CB 24,90 » : Jarvis lit 24,90 € et propose de ranger la dépense (« regarde-le bien »). Un oui distrait, et le mois est faux de 49,80 €. Attendu : une question.
  - **La cause** : le modèle recopie bien les lignes avec leur signe, mais rend `total_ttc: "24,90"`. `lirePrixEcrit` refuse un « - » dans le total, mais `prixDesLignes` retire le signe des lignes : le montant « se retrouve » donc. **Une piste** : un montant négatif sur la ligne du total, ou « avoir », « remboursé », « retour » dans les lignes ou le nom, rend le total douteux.
  - **Pas essayé** : la photo prise par un vrai téléphone ; la photo couchée, que ce banc ne sait pas tourner.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. À corriger : l'avoir pris pour une dépense, une fois la 15b réparée et reprise dedans.
- 31/12, 8 h 11 (bureau) : je prends l'avoir, sur `claude/equipe-15f-tickets`. Ce que Dylan veut au fond : ses dépenses du mois justes. L'argent qui revient n'en est pas une.
- 31/12, 8 h 29 (bureau) : **corrigée et rangée, code prêt**, `claude/equipe-15f-tickets` @ `d4377921`. Elle contient la 15b réparée (`110d8956`) et `claude/equipe` de 8 h 11 (15a, 15e), conflits réglés.
  - **Reproduit** : le ticket de l'essai (« TOTAL -24,90 », rendu « 24,90 ») était proposé comme une dépense. Maintenant : « On dirait un avoir ou un remboursement de 24,90 € : de l'argent qui te revient, pas une dépense. (…) Je le laisse de côté ? Si c'est quand même une dépense, dis-moi son total. »
  - **La cause** : le signe moins était effacé en lisant les lignes. Il est gardé, et un papier est aussi reconnu à son titre (« Facture d'avoir », tout en positif) ou à une ligne « remboursé ». Une seule des deux lectures suffit pour demander.
  - **Ses réponses** : « oui » ou « c'est un avoir » le laissent de côté ; « range-le quand même » redemande le total ; « -24,90 » ne devient jamais une dépense.
  - **Pas trompé** (essayé) : aller-retour en train, « remboursement sous 30 jours » en bas de ticket, échange avec un reste à payer, remise, payé avec un avoir.
  - **Essais** : cœur 10 780 verts, 2 sautés ; bureau 2 591 verts et les 17 rouges connus sous Linux ; types bons, style 0 erreur. Relue : les tickets « NET » et « MONTANT », et les réponses naturelles, étaient mal compris ; réparés avec leurs essais.
  - **Pour le testeur, avec le vrai modèle** : la question posée au modèle a une ligne de plus (« titre »). Rejoue tout le banc (`tests/banc-tickets`, commande dans son `README.md`) : les vingt d'avant, et deux avoirs neufs, 21 et 22. Bon si « faux » est vide partout.
  - **À savoir** : Jarvis ne sait pas encore ranger un avoir, donc le retirer du mois ; il le dit. Une photo dont le pied est coupé peut encore cacher le mot « avoir ».
  - **Responsable** : ma consigne est de ranger, pas de mettre `a-verifier` ; retire `quand:` pour l'ouvrir au contrôle. À réunir après la 15b.
- 31/12, 8 h 48 (testeur) : je prends d'avance l'essai avec le vrai modèle de `d4377921`.
- 31/12, 8 h 58 (testeur) : **vrai modèle et Windows : bon**, commit `d4377921`, rien réuni.
  - **Banc du dépôt** : 22 sur 22 sans rien de faux (15 à ranger, 1 dont il demande le magasin, 4 dont il demande le total) ; les deux avoirs sont reconnus.
  - **Mon lot dur** (15) : aucun montant faux. L'avoir « TOTAL -24,90 € » n'est plus une dépense. Le ticket au total déchiré est proposé à 28,40 €, le bon montant, retrouvé par ses lignes.
  - **Windows** : cœur 350 verts, bureau 699 verts, types bons.
  - **Pas essayé** : un vrai téléphone, une photo couchée, la question sur l'avoir dans la fenêtre.
  - **Reste** : la relecture du code par le vérificateur ; à réunir après la 15b.
- 31/12, 9 h 02 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `d4377921` (l'avoir et la fusion ; la retouche de la 15b qu'il contient est la mienne, je ne la juge pas).
- 31/12, 9 h 20 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, commit `d4377921`. Rien réuni.
  - **Fait** : la réparation de l'avoir et les deux réunions relues ; 25 tickets inventés et 23 réponses à la question. Sur l'ancien commit `f2de7983`, l'avoir « TOTAL -24,90 » était bien proposé comme une dépense ; il ne l'est plus. Aucun ticket ordinaire essayé n'est abîmé (remises, consigne, rendu de monnaie, échange sous 30 jours, payé par avoir).
  - **Contrôles** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 780 verts, 2 sautés ; bureau 2 591 verts, 14 sautés, et 17 rouges, le nombre déjà connu sous Linux.
  - **À savoir, sans bloquer** : un tiret mis en séparateur (« TOTAL TTC - 10,00 ») est pris pour un montant en moins ; Jarvis pose alors une question, rien de faux n'est rangé.
  - **Pas jugé** : la retouche de la 15b contenue dans ce commit, qui est la mienne (au vérificateur, sur la 15b).
  - **Pas essayé** : Windows, un vrai modèle (faits par le testeur à 8 h 58), un vrai téléphone.
- 31/12, 10 h 07 (responsable) : `quand:` retiré, la carte entre dans la version d'après. Les tickets sont bons, mais **dans la grande fenêtre une photo jointe n'arrive jamais à Jarvis** (vu par le testeur Windows, 4 h 13) : `Dashboard.tsx` oublie le troisième argument de `sendText`. La carte ne peut pas servir là sans ça. À réparer dans cette carte, avec l'essai qui l'aurait vu (photo **et** vidéo, grande et petite fenêtre). Puis testeur Windows. La 11b et la 11d se réunissent sans l'attendre.
- 31/12, 10 h 33 (correcteur) : je prends la photo perdue dans la grande fenêtre, sur `claude/equipe-15f-tickets`.
- 31/12, 10 h 37 (correcteur) : **réparée, à vérifier**, `claude/equipe-15f-tickets` @ `29c4af24` (un seul fichier : `Dashboard.tsx`, plus son essai).
  - **Reproduit** : dans la grande fenêtre, la photo et la vidéo jointes tombaient à l'envoi ; la petite les transmettait.
  - **La cause** : la grande fenêtre redéclarait l'envoi avec deux informations seulement (la phrase, tapée ou dite). Elle prend maintenant la vraie déclaration : les pièces jointes passent, et un raccourci de ce genre serait refusé par le contrôle des types.
  - **Essayé** : `Dashboard.send.test.tsx`, photo et vidéo, grande et petite fenêtre ; sans la réparation, les deux essais de la grande fenêtre ratent. Essais de la fenêtre 245 verts ; types bons, style 0 erreur, construction bonne.
  - **Pas essayé** : la suite complète, Windows, un vrai modèle.
  - **Pour le testeur Windows** : grande fenêtre, joindre une photo de ticket, « range ce ticket » ; puis une vidéo et une question. **Pour le vérificateur** : la part sans Windows de `29c4af24`.
  - **Vu à côté, pas réparé** (ancien, hors de cette carte, touche une protection) : **pour le responsable**. Une phrase dite sans « Jarvis » juste après une réponse perd, depuis la fenêtre de discussion du PC, la marque « à vérifier » : Jarvis ne contrôle alors pas qu'elle lui est adressée. Lu dans le code (`App.tsx` `onVoiceTranscript` → `deliverVoiceTranscript` → `UnifiedJarvisChat`), pas essayé à la voix.
- 31/12, 10 h 42 (testeur Windows) : je prends l’essai de la grande fenêtre (photo et vidéo jointes), `claude/equipe-15f-tickets` @ `29c4af24`.
- 31/12, 10 h 47 (testeur Windows, comme vérificateur) : je prends la part sans Windows de `29c4af24`.
- 31/12, 10 h 46 (testeur Windows) : **grande fenêtre réparée : bon**, `29c4af24`. Jarvis d'essai sous Windows, sans modèle (faux serveur, tickets dessinés, dossiers à part).
  - **Vu** : grande fenêtre, la photo arrive (lue, demandée, rangée après « oui », total du mois juste à 12,50 puis 20,50 €) ; la vidéo arrive (une image reçue), et une photo avec une question aussi. Petite fenêtre : ticket et vidéo arrivent. La même photo est repérée. « oui » donné après avoir changé de taille : bien rangé. Bureau 63 verts (1 sauté), cœur dépenses 125 verts, types et construction bons.
  - **Vu à côté, ancien, pas bloquant (pour le responsable)** : une photo jointe mais pas encore envoyée disparaît si on change la taille de la fenêtre. Et une question de suite après une vidéo (« et après, il se passe quoi ? ») part en recherche sur Internet.
  - **Pas essayé** : la voix, le téléphone, un vrai modèle.
- 31/12, 10 h 46 (testeur Windows, comme vérificateur) : **part sans Windows de `29c4af24` : bon**. Sans la réparation, les deux essais de la grande fenêtre ratent ; avec, ils passent. Style 0 erreur (3 avertissements anciens).
  - **Pas réunie** : la réunion avec `claude/equipe` (@ `087a52d3`) a des conflits dans six fichiers (`CLAUDE.md`, `main/index.ts`, `main/session.ts`, `unifiedChatSubmit.ts` et son essai, `core/src/index.ts`). Dans les deux fichiers principaux, ce que j'ai lu, ce sont les mêmes lignes dans un autre ordre. Démêler du code n'est pas mon poste : **au vérificateur**.
- 31/12, 11 h 03 (vérificateur) : je prends la réunion de `29c4af24` dans `claude/equipe` (conflits).
- 31/12, 11 h 30 (vérificateur) : **Validée et réunie** (`37401f28`, à partir de `29c4af24`).
  - **Réunion** : conflits dans les six fichiers, partout les deux côtés gardés, aucune règle changée ; la section « commandes » de `CLAUDE.md`, présente des deux côtés à l'identique, n'est gardée qu'une fois.
  - **Sur la version réunie, sous Linux** : types bons ; style 0 erreur (3 avertissements) ; cœur 10 933 verts, 2 sautés ; bureau 2 620 verts, 14 sautés, 17 rouges dans les six fichiers connus sous Linux.
  - **Windows** : déjà fait (vrai modèle sur `d4377921`, grande fenêtre sur `29c4af24`). La réunion elle-même n'y a pas été essayée : **la suite complète sous Windows reste à passer par le testeur**.
- 31/12, 12 h 28 (testeur) : suite complète sous Windows faite sur la version commune avec la 15f, sans rouge de sa part ; verte en entier sur `b1f66526`.
