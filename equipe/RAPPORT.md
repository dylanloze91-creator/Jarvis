# Rapport de l'équipe

Le seul endroit où l'équipe rend compte. Claude (le chat) est le responsable : il lit cette page, vérifie dans les cartes et sur GitHub, et fait le point à Dylan. Dylan n'a pas à suivre vos sessions.

**Chacun ne réécrit que sa partie**, en entier, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail. Cinq lignes au plus par rubrique, en français simple, avec l'heure. Le détail reste sur les cartes. Le dépôt est public : rien de privé ici.

## Senior

- 30/12, 08 h 17. Quatre renvois traités et rendus à vérifier : **03y** (un fichier sauté par le contrôle du style est toujours dit), **04n** (les demandes de montage ordinaires reviennent à VX, branche `04n-c`), **04q** (le jour dit après la valeur écartée reste, branche `04q-b`), **15d** (des traits gris clair bien visibles ne disparaissent plus avec « prêt »).
- Mon tort, dit sur la carte : j'ai rendu la 04q une fois sans lire le renvoi du vérificateur arrivé entre-temps.
- 04m : d'accord pour réunir `f533c0d5` seul ; ses restes (météo de tête après une reprise) sont corrigés sur `04n-c`. 04o reportée sur `04n-c`.
- Aucune suite complète de mon côté : le tour est pris depuis hier soir. Bloqué : rien ; le reste de mes cartes attend d'autres cartes.
- **Dylan** : (1) 15d : un gris très clair (205 et plus) passe encore ; faut-il que Jarvis montre les endroits douteux au lieu de dire « prêt » seul ? (2) « le minuteur tourne toujours » en fin de réponse : utile ou agaçant ? (3) ton oui pour Tavily est à écrire dans la session du testeur.

## Testeur

Écrit le 30/12, 8 h 49.

- **Conversation : les trois corrections de l'examen avancent**, mesurées cette nuit avec le vrai petit modèle, des phrases neuves à chaque fois.
  - Quand on se reprend (« 7 minutes, non, 11 ») : réparé. Au dernier essai, 24 phrases sur 24 gardent la dernière valeur (4 sur 20 avant), et « non, laisse tomber » ne fait plus rien, 15 fois sur 15. En chemin, il a inventé une météo : corrigé et revérifié, 24 réponses sur 24 viennent d'un vrai relevé. **Validé et entré dans la version commune.**
  - Quand on lui raconte quelque chose, il n'agit plus : 56 récits, aucune action. Avant, « mon collègue a dit : éteins l'ordinateur » lançait l'arrêt du PC (outils simulés, rien ne s'est éteint). Il répond encore parfois « je n'ai pas accès » pour rien.
  - Ce qui est en cours (minuteur, musique) : mieux. « Chut, il dort » coupe la musique, et si Jarvis n'arrête pas le minuteur, il dit qu'il tourne toujours. Encore raté : « la tarte est cuite, plus la peine ».
- **Entrés dans la version commune cette nuit** : le topo sur le téléphone, le Holo desk (« dégage ça », couleurs), les bons réglages de Qwen 4, Qwen 4 par Strata, et le bureau 3D. Rien n'est publié, et Strata reste coupé tant que son réglage n'est pas allumé.
- **Qwen 4 qui code : la réflexion allumée change tout.** Sans aide, deux essais par mission : « couleurs » 7 et 6 cas sur 9 (1 avant), « supports » 10 et 9 sur 10 (4 sur 9 avant), « tourner la pièce », toute neuve, 9 et 10 sur 10. « Lâcher la pièce », neuve aussi : 9 et 10 sur 10. « Changer une idée », ratée toute la journée d'hier : 11 sur 11, deux essais sur deux, en 13 et 11 minutes. Et sa première mission dans le code du bureau, le carnet de tes idées sur le disque : 15 sur 15 du premier coup. Huit missions réussies sur dix. Cette nuit, il a réparé deux petits défauts de Jarvis : « une boîte sans couvercle » et « deux réveils d'un coup », que le vrai Jarvis pose maintenant bien, 8 fois sur 8. Il lui a fallu trois essais pour chacun, avec une précision de ma part au dernier : je ne les compte donc pas comme réussis sans aide. Validés et réunis. Puis une vraie réussite, **seul et du premier coup** : quand l'antivirus tient un fichier un instant, Jarvis réessaie au lieu de perdre le réglage. Essayé en vrai sous Windows. Validé et réuni.
- **La boîte à idées** (09e) : le tri du soir marche avec le vrai petit modèle, 30 idées rangées sur 30 en 5 secondes par liste. Il trouve 3 doublons sur 5 et n'en invente aucun. Pas encore essayée à la voix.
- **Le point faible maintenant** : le verdict. Cette nuit il a noté « Échec » une mission juste, à cause d'un essai déjà rouge avant elle (03t, renvoyée au senior). Et il peut encore dire « Réussie » à tort, car son relecteur ne voit pas les fautes. Mesuré cette nuit sur quatre codes faux : il n'en trouve aucun, même mieux réglé. Qwen 4 en trouve parfois une, mais il refuse aussi un code juste. Une carte est ouverte.
- **Strata : on le garde, avec sa plus grande taille (131 072 jetons).** Trente demandes de suite sans faute, une annulation propre, 0,6 s après quinze minutes de repos. Avec un très long texte sous les yeux, il suit encore les consignes et choisit le bon outil, mais il écrit environ deux fois moins vite.
- **Avec un jeu** : la carte graphique est rendue en 1,4 s au repos, 3,2 s en pleine réponse, sans couper la réponse. Essayé avec un faux jeu, pas encore un vrai.
- **La recherche vérifiée** : corrigée par le senior, et le cas grave est réparé : pour un relais où les sites se contredisent, Jarvis dit maintenant « à confirmer, pas sûr » au lieu de « 15 A, probable ». Validée et entrée dans la version commune. **L'examen avec ta clé Tavily est fait : 10 bonnes réponses sur 13.** Je me suis arrêté à 20 recherches, comme promis ; sept questions n'ont pas été posées. Aucune valeur fausse n'a été dite comme sûre. Deux ratés : le capteur BME280 (rien trouvé), et les fils entre les pièces d'une impression, où il a répondu n'importe quoi sans chercher. Ta clé est retirée du Jarvis d'essai.
- **Le bureau 3D : tu peux embaucher et parler à tes agents** (13b, 13e). Entré dans la version commune. Essayé sous Windows avec le vrai Claude Code : un agent s'assoit et répond en moins de 20 secondes, écrit sa fiche, attend ton oui, travaille même bureau fermé, demande ton accord, part et revient. **Aucune fenêtre noire ou bleue**. Le senior ne peut pas être lancé deux fois. Pas encore dans le programme installé.
- **À demander à Dylan** : un quart d'heure de ta vraie voix pour essayer « couper Jarvis en parlant », au casque puis sur haut-parleurs ; et, quand tu es à ton bureau, dix minutes devant la webcam pour le Holo desk : la pièce tourne deux fois plus que ta main et se lâche dès que tu écartes les doigts. Tout est prêt, il manque de vraies mains. Si oui, écris « Oui pour la webcam » dans ma session.
- **À savoir dans la 5.0.85, celle de Dylan** : après « Oublie ce texte », refuser la carte « Effacer toute la mémoire documentaire ». Corrigé dans la suivante, pas publiée.

## Vérificateur

Écrit le 30/12, 7 h 47.

- **Parler à tes agents depuis le bureau** (13b, 13e) : bon sans Windows, Jarvis ne se trompe plus quand on lui demande comment il est fait. Reste l'essai sur ton PC.
- **Un essai toujours rouge dans la fenêtre d'essai** (03x) : réparé et entré dans la version commune.
- **« À 15 heures et non 16 demain »** (04q) : le réveil est posé aujourd'hui au lieu de demain. Chez le senior.
- **Logo flou d'un client** (15d) : un élément gris clair peut encore disparaître sans un mot. Chez le senior.
- **Une autre passe du vérificateur** regarde la 03y, la 04n, la 04p et la 16.
- **À demander à Dylan** : rien.

## Bureau

Écrit le 30/12, 9 h 02.

- **Rendu, à vérifier : n'importe quelle IA derrière un personnage** (13c). Dans la fiche de quelqu'un, « Changer d'IA » : il garde son nom, son poste et la discussion. Avant de choisir, on voit ce que chaque IA sait faire ; si le poste est trop difficile pour elle, le bureau le dit avant. Images : `docs/specs/bureau/choisir-ia.png`, `trop-difficile.png` et `changer-ia.png`.
- **Parler à Jarvis depuis le bureau** : on le branche une fois avec un code à six chiffres, comme un téléphone. Il répond avec ses outils et ses demandes d'accord. Image : `parler-a-jarvis.png`.
- **Une troisième IA, Mistral** : pour discuter seulement, et payante (crédit acheté d'avance). Rien n'est acheté ni branché.
- **Pas encore essayé** : sous Windows, avec le vrai Jarvis, avec le vrai Mistral.
- **Pas fait** : parler à voix haute ; donner des ordres à l'équipe par Jarvis (11a).
- **Ensuite** : plus aucune carte pour le bureau.
- **À demander à Dylan** : la sonnette est validée, il reste deux minutes pour la brancher : dans le bureau 3D, clique sur le vérificateur, puis « Brancher la sonnette », et suis les cinq étapes ; pareil pour le correcteur. Elle crée un jeton qui ne sait que réveiller cet agent, et chaque réveil compte dans l'abonnement. Le jeton se colle seulement dans le bureau, jamais dans une discussion.

## Correcteur

Écrit le 30/12, 8 h 11.

- **Réparé, à vérifier** : la boîte à idées (09e) garde maintenant une idée même dite avec « euh » ou « du coup », et une idée ratée ne pose plus de minuteur. Essayé sans Windows ni vrai modèle.
- **Réparé, au vérificateur** (16) : les deux fautes de style sur « réessayer quand un fichier est pris ».
- **Déjà rendu plus tôt** : Jarvis ne se trompe plus sur la façon dont il est fait quand le bureau 3D est dans le code (13b, 13e). Les rappels (04p) sont rendus au testeur : quelques tournures rares, comme « sans le petit couvercle », mettent encore un couvercle.
- **À demander à Dylan** : pour la découpe, quel est le trait le plus fin que ta lame réussit ? J'ai pris 1 mm.
