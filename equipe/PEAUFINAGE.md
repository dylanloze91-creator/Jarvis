# Peaufinage : les réglages pour plus tard

Demande de Dylan, 30 décembre : les bases d'abord, stables ensemble ; les détails ensuite, petit à petit. Une ligne par détail : le numéro de la carte, ce qu'on voit, où est le travail déjà fait. Personne n'y prend du travail avant que Dylan le demande. Rien de dangereux ni de cassé ici : ça, on le répare tout de suite. Le dépôt est public : aucune phrase personnelle.

- **08a, Holo desk** : la profondeur quand l'autre main est vue d'abord, et les images abîmées de la webcam de gauche ; essais sur la branche du senior, `7c361a8d`.
- **09e, boîte à idées** : une question posée après « une idée : … » est parfois rangée au lieu de recevoir une réponse.
- **10, recherche vérifiée** : l'examen a donné 10 bonnes réponses sur 13 ; la barre des 16 sur 20 n'est pas mesurée.
- **13h, bureau** : une notification quand Jarvis finit ses missions ; « carte 13h » peut se lire comme une heure ; la fiche d'un agent pas encore piloté d'ici garde quatre lignes d'explication au-dessus de son bouton.
- **04l, mémoire des discussions** : garder un quart du contexte mot pour mot après un résumé (`history/recap.ts`, à mesurer avec le vrai modèle) ; noter les décisions avec leur date dans le sommaire.
- **15d, logo flou** : un contour très clair ou de la même teinte que la forme, de moins de 2 à 3 pixels, n'est pas vu.
- **04l, mémoire des discussions** : quand l'index est plein, le ranger fige Jarvis environ 0,7 s après chaque réponse ; écrire seulement ce qui change au lieu de tout le fichier.
- **13h, bureau** : « À demander à Dylan : rien à te demander » s’affiche « Attend ta réponse ».
- **15d, logo flou** : un logo simple sur fond transparent est dit « à vérifier » sans raison ; à régler avant de brancher le moteur dans Jarvis.
- **13c, bureau** : l'accord donné depuis le bureau, à essayer avec le Jarvis de tous les jours, avec Dylan.
- 30/12 (testeur) : minuteur en cours, « c'est pas encore cuit » ou « c'est pas encore prêt » en lance un deuxième au lieu de laisser courir ou de demander « je rajoute du temps ? » ; « le gâteau est sorti du four » lance une recherche Internet. Vu avec le vrai petit modèle, déjà vrai avant la 04n.
- 13h (testeur Windows, 30/12) : `tests/conversation.test.mjs`, « le réveil part une fois » n'attend que 40 ms : rouge sur le PC occupé, vert avec plus de temps. Attendre le message plutôt qu'une durée.
- **04l, oublier** : « oublie la terrasse » tout court, « oublie le nom de mon garagiste » et « oublie tout ce que je t'ai dit » vont encore au modèle, qui n'efface rien ; un exemple déjà mis de côté pour l'apprentissage local reste.
- **08c, couleurs du Holo desk** : « l’intérieur » seul en réponse à la question, « enlève la couleur de l’intérieur » et une couleur par défaut pour « montre-moi où il faudra des supports » ; aujourd’hui Jarvis redemande.
- **08c, couleurs du Holo desk** : un fichier illisible est dit « trop de détails » quand on demande l’intérieur ; une seconde demande pendant un calcul le recommence.
- 09e, à la voix (testeur Windows, 30/12) : les deux idées dites sont gardées ; texte 8 à 9 s après la fin de la phrase (31 s la première fois), sur le PC avec la voix sur le processeur.
- 08c (contrôle, 30/12) : « non plutôt l'intérieur en rouge », « colorie tout en rouge » et « sans les couleurs » ne sont pas compris par les couleurs du Holo desk.
- 08c (testeur Windows, 30/12) : Holo desk fermé, « mets l'intérieur en jaune » part chez Spotify (déjà avant la carte). Et le dessous d'une pièce ne se voit qu'en la tournant avec les mains.
- **Jarvis Développeur** (testeur, 30/12) : « Appliquer » refusé parce que la copie n'est sur aucune branche ne dit rien à l'écran ; la phrase existe dans l'état du programme, mais la fenêtre ne la montre pas.
- 03g (testeur Windows, 30/12) : importer le dossier de Jarvis avec un projet ouvert est refusé **sans rien dire** (la phrase ne s'affiche que sans projet).
- Développeur, fenêtre 720 × 520 (testeur Windows, 30/12) : quand une mission est proposée, « Envoyer » sort sous le bas de la fenêtre (mesuré : 528 à 560 pour 520 de haut). Entrée marche. La règle des 03e à 03j dit qu'il doit rester visible.
- **03w, relecteur** (testeur, 30/12) : il peut dire « contredit la demande » en citant une contrainte ajoutée par le plan de Qwen 4 (`missionWorkflow.ts` lui donne les critères du plan). Lui faire citer les mots de la demande elle-même, et vérifier qu'ils y sont.
- **03g, « ajoute un onglet dans Jarvis »** (testeur, 30/12) : ne propose pas encore de mission (onglet, option, écran, page, menu, icône, raccourci, réglage). Code de Qwen 4 sur `claude/equipe-03g-mots-de-jarvis` (`c208bee8`) ; à corriger avant : un rappel, une note ou une liste qui cite un de ces mots devient une mission.
- **Deux essais trop pressés** (testeur, 30/12) : `history.test.ts` (« un déplacement dont le retrait ne revient pas… », 80 ms pour le disque) et `vx/tourQwen4.test.ts` (« celui qui enchaîne les demandes… », 5 s) : rouges dans la suite complète sur le PC chargé, verts trois fois sur trois rejoués seuls.
- 30/12 (09j, VX) : si le plan retiré était au début (ou à la fin) et que Dylan en a glissé un autre à cette place, « Annuler » remet l’ancien devant (ou derrière) : le plan glissé n’est plus tout à fait en tête (ou en queue). Rien n’est perdu.
- **04l, souvenirs cités** (senior, 30/12) : ce que Jarvis a conseillé dans une autre discussion ne se retrouve plus ; un message de plus de 2 200 caractères rangé avant la 04l ne ressort que par son début ; avec un seul mot commun, la phrase citée peut être à côté de la question ; une phrase dite sur une enceinte est citée « tu m'as dit », même si c'était quelqu'un d'autre.
- **04l, oublier** (senior, 30/12) : « oublie ce que je t'ai dit sur la terrasse » peut emporter un ancien échange où seul Jarvis en parlait.
- **04l, souvenirs cités** (senior, 30/12) : « on s'est mariés quand ? », « il a coûté combien le canapé ? », « je suis garé où ? » ne retrouvent pas un fait dit avec d'autres mots ; après « non, c'est faux, c'est… », l'ancienne phrase est citée aussi, après la nouvelle.
- **04l, tournures sans « mon » ni « j'ai »** (testeur, 31/12) : « elle répète où la chorale ? », « on signe quand chez le notaire ? », « le portail il fait quelle largeur ? », « ils sont où les passeports ? » ne sont pas cherchées dans les discussions ; « il s'appelle comment mon jardinier ? » cite « j'aime bien le jardin ».
- **Carte graphique inventée** (testeur, 31/12) : « quelle carte graphique j'ai dans mon pc ? » : le petit modèle invente (« NVIDIA intégrée à ton i7 ») ou dit qu'il n'y a pas accès. Déjà vrai avant la 04l.
