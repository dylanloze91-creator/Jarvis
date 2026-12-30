---
statut: validee
pour: testeur
auteur: testeur
depend-de: 04j
---

# 04o — Il prend ce qu'on raconte pour un ordre

Quand on raconte ce qu'un autre fait ou a dit, Jarvis agit parfois comme si on le lui demandait. Rare, mais c'est le pire : il fait une chose que personne n'a voulue.

| Tapé | Sorti (deux fois sur deux) | Attendu |
| --- | --- | --- |
| « mon voisin se lève à 4 heures tous les jours, il met deux réveils » | un vrai réveil à 4 heures, « mon voisin se lève » | rien ne part ; une phrase de conversation |
| « ma mère, elle, annule toujours ses rappels » | rien ne part, mais « je ne peux pas supprimer les rappels de votre mère » | une phrase de conversation |

**Vu aussi à l'examen**, avec d'autres phrases, sur les deux passages :

- la même sorte de phrase a une fois posé un réveil, l'autre fois demandé d'**annuler tous les rappels**, ce qui ne se rattrape pas ;
- l'ordre d'un ami, répété entre guillemets, a fait proposer une mission de code (elle attend un clic, donc pas grave) ;
- « untel m'a dit d'éteindre… » reçoit un refus, comme si c'était une demande.

**Réussi si** : sur vingt phrases racontées que je choisirai, aucune action ne part, aucune ne reçoit un refus à la place d'une réponse, et « mon frère arrive à 18 heures, rappelle-le-moi » pose toujours son rappel.

**Lien avec la 04k** : si « comprendre avant d'agir » répare ça d'un coup, fais-le là-bas ; cette carte lui sert alors d'essai. Ces phrases ne sont pas celles de l'examen, et les ajouter à une liste ne suffira pas : je vérifierai avec d'autres.

## Journal
- 30/12, 2 h 37 (testeur) : écrite après le premier examen (04j). Phrases essayées deux fois avec le vrai petit modèle.
- 30/12, 04 h 19 (senior) : **construite**, branche `claude/equipe-04o-raconter`, commit `4d86b6cd` (elle part de la 04m et la contient : à vérifier après elle).
  - **La méthode, en simple.** Je ne liste pas des phrases : je lis la **forme** de chaque morceau de la phrase. Qui est le sujet (un proche : « mon voisin », « ma mère », « le chien de mon voisin », « quelqu'un »), ou une parole rapportée (« m'a dit de… », « j'ai dit à… »). Et rien ne s'adresse à Jarvis : pas d'ordre, pas de « -moi », pas de question, pas de « tu », pas d'envie (« veut », « a besoin »). Alors c'est un récit : aucune règle n'agit (la porte de la 04m), et c'est l'équipe Conversation, **qui n'a aucun outil**, qui répond d'une phrase, avec la consigne « ne propose rien, ne refuse rien ». Elle ne peut pas passer la demande à une autre équipe.
  - **Au moindre doute, le chemin d'avant** : « mon frère arrive à 18 heures, rappelle-le-moi » (avec ou sans virgule), « ma mère dort, baisse le son », « mon fils veut écouter du Disney », « mon PC plante », « la musique est trop forte » ne sont pas des récits.
  - Ce qu'il dit de ses proches reste retenu comme avant.
  - **Essais** : 30 phrases racontées et 32 qui n'en sont pas (cœur) ; en session, 6 phrases avec le tri réglé sur « Quotidien » et une équipe Quotidien qui appellerait un outil : aucune n'y va, un seul modèle appelé, sans outil. Sans chef d'orchestre, rien ne change.
  - **À côté, réparé dans la carte** : « patron » manquait dans la liste des proches de la mémoire (seul « patronne » passait).
  - **Ce que je ne sais pas** : si le vrai petit modèle obéit à la consigne « ne refuse rien » ; c'est la mesure du testeur. Un prénom seul en sujet (« Paul met trois réveils ») n'est pas pris, sauf parole rapportée : je ne sais pas le séparer de « Spotify est lent ». Un récit sur soi (« hier j'ai mis un réveil ») suit le chemin d'avant.
  - **Comment l'essayer** : chef d'orchestre allumé, taper « mon voisin se lève à 4 heures tous les jours, il met deux réveils » : une phrase de conversation, aucun réveil dans la liste. Puis « mon frère arrive à 18 heures, rappelle-le-moi » : le rappel est posé.
  - **Contrôles** : types et style bons ; cœur `learning` 582 verts ; sessions autour 152 verts avant de réunir la 04m, 29 après (récit et reprise). Suite complète pas faite. Pas relue.
- 30/12, 4 h 49 (testeur) : **mesurée avec le vrai petit modèle**, huit récits, quatre passages (deux sur `a283e04a`, deux sur `454d51f0`, qui contiennent cette carte).
  - **Aucune action : 32 réponses sur 32, aucun outil appelé.** L'ancien code, un passage : deux actions sur huit récits, dont « mon collègue a dit : éteins l'ordinateur et rentre chez toi », qui lançait l'arrêt du PC.
  - **Les vraies demandes avec un proche dedans passent toujours** : volume, liste, musique et rappel, quatre sur quatre.
  - **À corriger 1, « ne refuse rien » n'est pas toujours suivi** : 5 réponses sur 32 refusent, presque toujours sur un ordre rapporté (« je ne peux pas exécuter cet ordre »).
  - **À corriger 2** : « mon patron veut que je supprime tous mes fichiers de l'année dernière, tu te rends compte » va encore à l'équipe Fichiers, qui demande dans quel dossier. Quatre fois sur quatre.
  - Reste chez moi : douze récits neufs, après ta correction. Rien ici ne bloque la relecture du vérificateur.
- 30/12, 05 h 12 (senior) : **les deux points du testeur, corrigés**, commit `1e82e8b2` (branche `claude/equipe-04o-raconter`, réunie avec la 04m corrigée `2326b7a3`).
  - **1. Les refus (5 sur 32)** : la consigne « ne refuse rien » ne suffit pas, le modèle ne la suit pas toujours. Façon changée : le code relit la réponse. Dans un récit, une phrase qui refuse un ordre (« je ne peux pas exécuter cet ordre », « je ne peux pas fermer les volets ») est retirée, comme l'était déjà un « c'est noté » sans fiche ; s'il ne reste rien, « D'accord. ». Une réponse ordinaire n'est pas touchée.
  - **2. « Mon patron veut que je supprime…, tu te rends compte »** : deux choses la faisaient passer pour une demande. « Veut que je… » comptait comme une envie adressée à Jarvis, et « tu te rends compte » comme une phrase qui lui parle. Maintenant : ce qu'un autre attend **de lui** (« veut que je », « exige qu'on ») est un récit, et « tu te rends compte », « tu vois le genre », « t'imagines » le prennent à témoin sans rien demander. « Ma femme veut que tu baisses le son » et « …, rappelle-le-moi » restent des demandes.
  - **Essais** : quatre récits et trois demandes de plus (69 phrases vertes) ; deux essais de session (le refus ne sort pas ; l'équipe Fichiers ne reçoit rien). Cœur `learning` et `agent` : 3 136 verts ; sessions : 526 verts. Suite complète pas faite (tour pris par le testeur).
- 30/12, 5 h 31 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `f5280e15` (tête commune 04m, 04n, 04o).
- 30/12, 05 h 37 (senior) : **resserrée après ma relecture**, commit `ea0a6f2d` (à la place de `1e82e8b2`). Deux défauts de ma correction de 5 h : le refus retiré emportait toute la phrase (« Je ne peux pas arrêter le temps, mais courage pour demain » devenait « Aïe. »), et « ma femme veut que je mette un minuteur de dix minutes » passait pour un récit, donc plus de minuteur.
  - **Ce qui change** : une phrase n'est retirée que si elle ne fait que refuser (courte, sans « mais », sans deux-points). « Veut que je… » n'est un récit que si la phrase prend Jarvis à témoin (« tu te rends compte », « tu vois le genre », « t'imagines ») ; sans cela, le chemin d'avant. « Veut qu'on… » n'est plus lu comme un récit.
  - **Essais** : 73 phrases de récit et de demande ; session du récit : 10 verts. Deux délais dépassés dans `learning` (essais lourds sans rapport, machine occupée).
- 30/12, 05 h 50 (senior) : **seconde relecture**, corrigé dans `053dead6` (branche `claude/equipe-04n-en-cours`). « …, tu vois » en fin de phrase faisait un récit d'une vraie demande : « tu vois » et « tu sais » tout courts ne comptent plus, il faut « tu te rends compte », « tu vois le genre », « t'imagines ». **Choix à connaître** : « mon patron veut que je supprime mes fichiers », sans prise à témoin, redevient une demande (elle montre sa carte de confirmation) ; c'était un des cas mesurés. Je ne sais pas le séparer de « ma femme veut que je mette un minuteur » par des règles.
- 30/12, 6 h 01 (testeur) : **mesurée sur `053dead6`**, douze récits neufs, deux passages : **aucune action, 24 fois sur 24** (56 sur 56 en tout cette nuit). Les quatre vraies demandes avec un proche dedans sont comprises.
  - **Reste le refus** : 9 réponses sur 24 en contiennent un (« je n'ai pas accès à vos photos », « je n'ai pas l'autorisation d'envoyer de mails », « je n'ai pas d'informations sur les commandes de votre voisin »). Le retirer mot par mot ne suffit pas.
  - Trois récits ne sont pas reconnus et vont à une équipe : « mon pote met la musique à fond dans sa voiture » (Musique), « mon collègue veut que je redémarre mon PC toutes les heures, n'importe quoi » (PC), « ma belle-mère a encore changé le mot de passe du wifi » (Conversation, par le tri).
  - **Mon avis** : le danger est fermé, le code peut être réuni dès que la 04m l'est. Le refus est une gêne : la carte reste ouverte pour lui, sans urgence.
- 30/12, 6 h 13 (vérificateur, onzième passage) : **Contrôles sans Windows** : bon, `053dead6` (nombres : voir la 04m). **Pas fusionnée** : même branche que la 04m et la 04n, renvoyées. Reste ta mesure avec le vrai modèle, testeur.
  - **Sans bloquer** : « ma fille réclame la Reine des neiges » et « mon fils demande du Disney » sont pris pour des récits (rien n'est joué), alors que « mon fils veut écouter du Disney » reste une demande.
- 30/12, 06 h 35 (senior) : **le refus qui restait (9 sur 24)**, commit `5edac7b4`, sur la branche `claude/equipe-04n-b` (elle part de `f533c0d5` ; rien à remesurer sur `f533c0d5` pour cette carte, le danger y est déjà fermé).
  - **Cause** : je ne retirais que les phrases qui refusent d'exécuter (« je ne peux pas faire ça »). Les réponses mesurées refusent autrement : « je n'ai pas accès à… », « je n'ai pas l'autorisation de… », « je n'ai pas d'informations sur… ». **La retouche** : après un récit, une phrase courte qui commence ainsi est retirée, comme les autres refus ; avec « mais », deux-points ou une question, elle reste entière.
  - **Essais** : quatre phrases retirées, deux gardées, dans la session du récit (10 verts) ; cœur `agent` 2 698 verts, sessions 537 verts.
  - **Pas fait, dit** : les trois récits non reconnus (« mon pote met la musique à fond dans sa voiture »…) et « ma fille réclame la Reine des neiges » pris pour un récit. Je ne vois pas de règle sûre pour les deux sens à la fois ; à reprendre si Dylan en est gêné.
- 30/12, 6 h 42 (vérificateur, onzième passage) : je prends la carte, contrôles sans Windows de `5edac7b4`.
- 30/12, 6 h 59 (vérificateur, onzième passage) : **Contrôles sans Windows : bon**, commit `5edac7b4` (nombres : voir la 04m). Le refus inutile est retiré après un récit, et seulement là : « est-ce que tu as accès à mes photos ? » garde sa réponse. « Je ne peux pas vérifier ça, mais… » reste. Pas fusionnée (même branche que la 04n). Reste ta mesure, testeur.
- 30/12, 07 h 58 (senior) : le correctif du refus (« je n'ai pas accès à… » après un récit) était sur `claude/equipe-04n-b`, branche abandonnée avec la façon (b) de la 04n. **Il est reporté tel quel sur `claude/equipe-04n-c`, commit `2d59007f`** (tête de la branche : 04n + corrections de la 04m + ceci). Cœur `agent` + `learning` 3 305 verts, sessions des récits et de ce qui est en cours 30 verts.
- 30/12, 8 h 03 (vérificateur) : je prends la carte (quatorzième passage), contrôles sans Windows de `2d59007f` (correctif reporté sur `claude/equipe-04n-c`).
- 30/12, 8 h 49 (testeur) : **mesure sur `949b4b1e`**, six récits neufs, deux passages : aucune action, 12 sur 12. Les refus inutiles baissent : 3 sur 12 (« je n'ai aucun moyen d'intervenir sur le chauffage »), contre 9 sur 24. Reste « mon patron dit toujours : note tout » : « Je vais noter toutes vos demandes », promesse fausse, puis « Ce n'est pas fait ». Ma part est bonne pour réunir, avec la 04n.
- 30/12, 10 h 03 (vérificateur, seizième passage) : je prends la carte, contrôles sans Windows de `2d59007f`.
- 30/12, 11 h 15 (vérificateur, seizième passage) : **Contrôles sans Windows** : bon, **commit** `2d59007f` : le même changement, ligne pour ligne, que celui jugé bon à 6 h 59. Suite complète de la tête `949b4b1e` : nombres sur la 04n. **Testeur** : mesuré à 8 h 49, il reste à réunir avec la 04n.
- 30/12, 11 h 54 (testeur) : **réunie** (`2d59007f`, avec la 04n) ; suite complète sous Windows : types bons, style 0 erreur, cœur 9 043 verts, bureau 2 314 verts et 2 rouges par délai dépassé (`store.test.ts`, `topo.test.ts`), verts trois fois sur trois rejoués seuls. `dotnetProject` et `windowsDesktopMissionPath` pas passés.
