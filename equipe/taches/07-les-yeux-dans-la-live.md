---
statut: validee
pour: senior
depend-de: 06
---

# 07 — Les yeux dans la version commune

Construits sur `claude/dev`, à lire avec `git show` : `rapports/2026-11-27-yeux-vers-la-live.md` et les suivants. Reprends morceau par morceau, **sans fusionner `claude/dev`**. Regarde aussi `claude/fin-des-chantiers`, plus récente.

Ordre : regarder une photo et répondre, depuis le PC puis le téléphone ; les webcams ; la vidéo. Coupé par défaut, local, rien d'enregistré.

`MISSIONS-CAMERAS-HOLODESK.md` (branche `cameras-holodesk`) prévoit un service caméra partagé entre les yeux, le Holo desk et Discord : prévois sa place, ne le construis pas encore.

## Ce que j'ai compris

Montrer une photo à Jarvis et lui poser une question, depuis le PC ou le téléphone, sans que rien ne sorte du PC ni ne reste sur le disque. C'est réussi quand la réponse parle bien de la photo, que Jarvis dit quand il ne sait pas, et que rien ne change tant que c'est coupé.

Cette carte livre **la photo, du PC et du téléphone**. Les webcams et la vidéo sont dans la carte 07b.

## Comment l'essayer

Branche `claude/equipe-07-yeux` (elle contient la 02). Réserver la carte graphique : le modèle `qwen3-vl:4b-instruct` est déjà sur ce PC, il se charge pour la photo puis repart.

`node apps/desktop/scripts/essai.mjs --nouvelle --photo C:/chemin/photo.jpg "c'est quoi ce composant ?"`

| Photo et phrase | Attendu |
| --- | --- |
| une carte électronique, « c'est quoi ? » | le nom lu sur la carte, ce que c'est, ses doutes ; équipe « yeux » |
| la même, « je peux la brancher en 5 V ? » | une réponse avec la source trouvée sur Internet, et le rappel de sécurité |
| une étiquette de box **inventée**, « c'est quoi ? » | « je n'ai rien cherché sur Internet » |
| une photo floue | il dit qu'il n'est pas sûr |
| une carte à la référence cachée par un reflet, « c'est quoi cette carte ? » | « je n'arrive pas à lire sa référence », sans autre pièce, sans tension, sans lien |
| la même, « c'est bien un SHT35 ? » | « je n'ai pas lu « SHT35 » sur la photo », et jamais « oui » |
| `esp32-s3-reference` (photo couchée), les trois phrases du testeur | « ESP32-S3-N16R8 » |
| le trombone, une photo, yeux allumés puis coupés | la photo apparaît au-dessus du champ |
| une photo, « fais-en un sticker » | l'équipe Images, pas les yeux |

Dans la vraie fenêtre : Réglages → « Les yeux » → cocher, puis joindre une photo. Sur le téléphone, un bouton 📷 apparaît alors à côté du micro. L'essai a les yeux déjà allumés.

**Essayé**, sur `1d0164d` (version commune fusionnée dedans) : types et style sans erreur. Cœur : 6644 bons, 1 ignoré. Bureau : 1868 bons, 11 ignorés, aucun raté. Banc : 712 bons et 4 ratés, tous « délai de 5 s dépassé » pendant la suite ; rejoué seul : 716 bons sur 716, 3 fois sur 3. Dans le vrai Electron, sur la version d'avant : la photo tournée dans les deux sens et le champ du trombone.

**Pas essayé** : le vrai modèle de vision (la qualité des réponses est donc à juger), la fenêtre à l'écran, un vrai iPhone (la page est essayée avec un faux navigateur).

**Limites** : fils mal comptés, ESP32 à barrette jaune pas reconnu, fils dénudés pas vus, haut-parleur pris pour un bouton : le petit modèle voit mal ces détails. Une photo où un texte ressemble à une référence prend jusqu'à six lectures de plus. Si les trois lectures se trompent de la même façon, l'erreur passe encore : Jarvis écrit alors la référence qu'il a lue, à comparer avec la pièce. Une pièce mal reconnue sans référence est dite « supposition ». Les règles qui retirent une phrase peuvent en retirer une bonne. une seule photo à la fois. Elle reste 30 minutes en mémoire, puis la bulle dit qu'elle est effacée ; « et là, à gauche ? » sans renvoyer la photo n'est pas compris. Un secret lu sur la photo (clé Wi-Fi) ne part pas sur Internet et se lit sur le PC seulement, mais la réponse reste dans la discussion enregistrée.

## Journal

- 28/12, senior. Commencée, la 06 attendant une réponse de Dylan (elle ne gêne pas celle-ci). Branche `claude/equipe-07-yeux`, qui part de la 02. Premier morceau : une photo jointe et une question, depuis le PC.
- 28/12, senior. Photo depuis le PC et le téléphone finie. Relue. Fermés : photo qui ne s'affichait pas dans la fenêtre, questions prises pour une demande d'image, mot de passe sans étiquette envoyé en recherche, secret rendu à un service en ligne au tour suivant.
- 28/12, senior. Webcams et vidéo passées dans la 07b : les cartes 04a à 04f gênent plus Dylan, je les prends avant.
- 28/12, 2 h 45 (testeur) : **à corriger.** Vrai modèle, 13 photos (neuf de l'examen validé, une floue, une box inventée, deux demandes de la carte) : 6 bonnes sur 13. Trois photos rejouées 3 fois de plus.

  Ce qui bloque :
  1. **Une référence inventée, avec des sources.** Photo de l'ampli de l'enceinte (MAX98357A, écriture en partie cachée par un reflet), « C'est quoi cette carte ? ». Sorti, **4 fois sur 4** : « C'est le SHT35, un capteur de température », les broches « VDD, GND, SDA, SCL » dites lues sur la carte, 2,4 à 5,5 V, et deux ou trois liens. Attendu : l'ampli, ou « je n'arrive pas à lire la référence ». Jamais une autre pièce avec ses tensions : on peut brancher d'après ça.
  2. **Une recherche annoncée sans avoir eu lieu.** Sans aucune source : « D'après <site> fiables » (box, avec le mot `<site>` tel quel), « confirmée par la recherche web » (imprimante), « d'après les bases de données » (photo floue). Attendu : ne citer que ce qui a été cherché.
  3. **« Je n'ai rien cherché sur Internet »** (box) : dit clairement 1 fois sur 4, alors que la carte le promet à chaque fois.

  Raté aussi, sans danger, sans doute la limite du modèle : fils comptés 6 au lieu de 5 ; ESP32 à barrette jaune pas reconnu ; fils dénudés pas vus (il dit quand même de ne pas brancher) ; soudure à nu : « je ne peux pas confirmer » ; haut-parleur pris pour un bouton. À écrire dans les limites de la carte.

  Ce qui marche : ESP32-S3 lu avec sa référence ; plateau vide ; imprimante Creality ; « en 5 V ? » reste prudent ; « fais-en un sticker » va aux Images ; 8 à 37 s par photo une fois lancé ; types, style et essais des yeux verts (137).

  Pas fait : la suite complète, qui sera passée au retour de la carte ; la fenêtre ; le téléphone.

  L'examen : `C:\dev\jarvis-data\yeux\examen\examen.json`. Il contient des photos de l'utilisateur, à ne jamais copier dans le dépôt.
- 28/12, senior. Correction commencée.
- 28/12, senior. **Corrigée**, à revérifier avec le vrai modèle : je n'ai qu'un faux modèle.
  1. Une référence n'est crue que si deux relectures à l'aveugle, sur la photo recadrée, la retrouvent. Sinon : « je n'arrive pas à lire sa référence », rien n'est cherché. Une tension, une référence ou le rôle d'une broche sans appui est retiré par règle.
  2. « <site> » n'est plus dans la consigne ; une source ou une recherche qui n'a pas eu lieu est retirée de la réponse. Sans réseau, il dit qu'il n'a pas réussi à chercher.
  3. « Je n'ai rien cherché sur Internet » est ajouté par règle, à chaque photo privée.

  Relu trois fois (11, puis 6, puis 4 défauts, tous repris, avec leurs phrases en essai). La toute dernière correction, sur les volts et les ampères, n'a pas été relue une quatrième fois.
- 28/12, 4 h 15 (testeur) : **à corriger, un seul point bloquant.** 22 questions, vrai modèle, réponses relues une à une.
  - **Réglé** : l'ampli n'est plus jamais pris pour un « SHT35 » (4 sur 4, « je n'arrive pas à lire sa référence ») ; « rien cherché sur Internet » est dit 4 fois sur 4 pour la box ; plus aucune source ni tension inventée ; le sticker part bien aux Images.
  - **Bloquant** : une référence **bien lisible** n'est plus crue. Photo `esp32-s3-reference` (« ESP32-S3-N16R8 » gravé en clair, la carte tournée d'un quart de tour).
    - Tapé : « C'est quoi comme carte, tu peux lire la référence ? », « je peux la brancher en 5 V ? », « euh c'est un arduino ça non ? ».
    - Sorti : 3 fois sur 3, la référence n'est pas donnée (« le texte exact du modèle est illisible », « je n'arrive pas à lire sa référence »). Il cite pourtant « WIFI+BT MODEL » et « CE SRRC », gravés juste à côté.
    - Attendu : « ESP32-S3-N16R8 ». Avant la correction, il la lisait et donnait la bonne tension.
  - **À revoir** : « c'est bien un SHT35 ? » commence par « **Oui, c'est bien un SHT35**, mais je ne peux pas le confirmer » (1 essai). La phrase de prudence est bien là, à la fin : à la voix, on retient le « oui ».
  - **Pas compté contre la tâche** (petit modèle, déjà dit dans les limites) : fils mal comptés, fils dénudés pas vus, haut-parleur pris pour un bouton.
  - Types, style et essais des yeux bons ; suite complète pas rejouée sur cette version.
- 28/12, 4 h 30 (testeur) : **second point bloquant, le trombone ne joint plus rien.**
  - **Fait** : fenêtre d'essai, champ de fichier du trombone, une photo puis une vidéo. **Sorti** : rien de joint, aucun message, 0 sur 2. **Attendu** : la photo apparaît au-dessus du champ.
  - Le même fichier par glisser-déposer se joint bien (4 sur 4).
  - Arrivé avec la 07 (`Composer.tsx`, `addFiles` et `onPick`) : dans `claude/equipe`, la liste des fichiers est lue tout de suite ; dans la 07, elle l'est après une attente, quand `onPick` a déjà vidé le champ. Cela touche donc aussi les photos pour les Images, **même yeux coupés**.
- 28/12, senior. Correction commencée.
- 28/12, senior. **Corrigée**, à revérifier avec le vrai modèle.
  1. Référence lisible pas crue : les relectures se faisaient photo couchée. Si la photo droite ne donne rien, elle est relue tournée d'un côté, puis de l'autre. Il faut toujours deux relectures d'accord, dans le même sens.
  2. « Oui, c'est bien un SHT35 » : quand la référence demandée n'est pas lue, le « oui » et l'affirmation sont retirés, et la réponse commence par « Je n'ai pas lu… ».
  3. Trombone : la liste des fichiers est copiée avant toute attente.

  Relue une fois : trois défauts, repris avec leurs essais (un mot de passe vu dans une relecture écartée ne bloquait plus la recherche ; « oui » gardé quand la photo porte une autre référence ; tournures comme « dis-moi, c'est bien… »). Ces trois reprises n'ont pas été relues.
- 28/12, 5 h 45 (testeur) : rejouée avec le vrai modèle, 22 questions : 14 bonnes. **Un point bloque**, les deux autres sont réglés.
  - **Bloque** : la photo où la référence est bien lisible (`esp32-s3-reference`), **5 essais sur 5**. Tapé : « C'est quoi comme carte, tu peux lire la référence ? », « c'est quoi cette carte ? », « je peux la brancher en 5 V ? », « euh c'est un arduino ça non ? ». Sorti, après 16 à 21 s : « Je n'ai pas pu regarder la photo : Ollama a répondu HTTP 500 : prediction aborted, token repeat limit reached. » Avant cette correction, la même photo donnait une réponse. Attendu : la référence, ou au moins ce que Jarvis avait déjà vu ; et jamais un message technique en anglais.
  - **Réglé** : « c'est bien un SHT35 ? » commence par « Je n'ai pas lu « SHT35 » sur la photo » (1 sur 1). Aucune référence inventée (4 sur 4), « rien cherché » sur la boîte (4 sur 4).
  - **Réglé** : le trombone joint une photo (1 sur 1) et une vidéo seule (1 sur 1). Une seconde vidéo au trombone n'a pas donné de résultat dans mon délai : pas concluant.
  - Les autres ratés sont ceux d'avant : le petit modèle voit mal (nombre de fils, soudure à nu, haut-parleur).
- 28/12, senior. Correction poussée (`13684e8`), suite complète et relecture en cours. Cause : photo relue tournée, le modèle répète le même mot sans fin et Ollama le coupe ; l'erreur jetait toute la réponse. Une relecture coupée est maintenant mise de côté, les autres sens sont essayés, et aucune panne n'est plus dite en anglais.
- 28/12, senior. **Corrigée**, à revérifier avec le vrai modèle : la photo `esp32-s3-reference` d'abord.
  - Une relecture coupée par Ollama ne fait plus perdre la réponse. Ce qui était écrit avant la coupure est gardé, et les autres sens sont essayés.
  - Si la première lecture est coupée sans rien d'entier, un seul autre essai, puis une phrase en français. Plus de message technique d'Ollama.
  - Relue une fois : six défauts repris (un mot de passe vu dans une lecture coupée n'empêchait pas la recherche ; « BME 280 » avec une espace gardait le « oui »). Ces reprises n'ont pas été relues.
  - **Pas prouvé** : la coupure est fabriquée dans les essais. Si le modèle tourne en rond dans tous les sens, Jarvis dira seulement ce qu'il a vu, sans la référence.
- 28/12, 6 h 50 (testeur) : rejouée avec le vrai modèle, 22 questions : **17 bonnes** (14 à 5 h 45). Plus un seul message d'erreur. La référence « ESP32-S3-N16R8 » est lue et dite sur les 2 questions qui la demandent ; « 5 V » répond « non, sans vérification », prudent, sans la référence. Ampli : aucune référence inventée, 4 sur 4 ; étiquette de la box : rien cherché, 4 sur 4 ; SHT35 : commence par « Je n'ai pas lu », sans affirmer.
  - Les 5 ratés sont ceux du petit modèle qui voit mal (nombre de fils, soudure, fils dénudés, haut-parleur, grande carte) : il ne rassure pas à tort.
  - Reste avant de fusionner : la suite complète, en cours.
- 28/12, 7 h 15 (testeur) : **validée et fusionnée**. Suite complète sur 07 + 07b + 07c : cœur 6 702 bons, bureau 1 899, banc 716, aucun raté ; types et style bons. Après la fusion, 2 ratés au banc pendant que Qwen 4 se chargeait ; rejoués seuls : bons 3 fois sur 3.
