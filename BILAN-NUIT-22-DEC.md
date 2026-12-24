# Bilan des nuits du 22 au 24 décembre

**État au 24 décembre, 6 h.** Les quatre chantiers de la nuit du 22 sont finis. Deux missions ajoutées le 23 (une seule voiture pour le configurateur, Qwen 4 monteur pour VX) sont finies aussi. La mission « bases du quotidien » de Jarvis, demandée le 23 au soir, est faite à moitié et continue. Le travail a été coupé plusieurs fois par la limite d'utilisation de Claude, puis repris.

Rien n'a été publié (ni boutique, ni Instagram, ni TikTok, ni nouvelle version de Jarvis), rien n'a été acheté, rien n'a été supprimé.

## Ce qui a été retrouvé après la coupure de courant du 21 décembre

Rien n'a été supprimé ni écrasé. Tout ce qui n'était pas envoyé a d'abord été mis à l'abri sur une branche `sauvegarde/coupure-22-dec`, dans chaque dépôt concerné, puis repris.

- **Jarvis** : rien de perdu, tout était déjà sur GitHub.
- **Configurateur** : 51 fichiers modifiés jamais enregistrés (les trois voitures 3D, des captures, un rapport commencé). Repris et terminé.
- **VX** : 3 enregistrements locaux jamais envoyés, les rushs déjà triés, 2 montages déjà faits. Repris.
- **Achats** : seulement le journal d'attente de la carte graphique. L'examen n'avait pas commencé.

## Chantier 1 — Jarvis, corrections du 22 : FINI, fusionné par Dylan, installé sur son PC

- **Fait** : les 7 points de la mission, demande de fusion n° 4 validée par Dylan le 23. Sa Live est en 5.0.84, installée depuis un installateur fabriqué sur le PC. **Rien n'est publié sur GitHub.** Le cerveau et les équipes sont sur `qwen3.5:4b`, « Une carte graphique par modèle » est allumé. Détail dans `RAPPORT-22-DEC.md`.
- **Ce qui ne marche pas** : « lance Steam » ouvre un autre programme et Jarvis dit que Steam est ouvert (défaut ancien). Spotify est déconnecté. Rien n'a été essayé à la voix, aux enceintes, ni sur le vrai téléphone.
- **À décider par Dylan** : dire « publie » pour publier la 5.0.84 ; faire corriger « lance Steam » ; reconnecter Spotify ; garder ou supprimer `qwen3.5:9b`. Vie privée : un ancien fichier de résultats montre encore la commune du domicile dans l'historique du dépôt public ; l'effacer demande de réécrire l'historique, c'est oui ou non.

## Chantier 2 — Configurateur Driver's Ink : la Kiri '86 seule, FINI

- **Fait** : une seule voiture, la « Kiri '86 » de Daniel Zhabotinsky (licence CC BY 4.0, son nom est affiché sous la voiture). Choix « Où le coller ? » pour le sticker Instagram et le cache-plaque, plusieurs stickers visibles ensemble, silhouette de secours réparée, 13 captures, rapport en tête de `RAPPORT-CONFIGURATEUR.md`. 123 tests réussis. Envoyé sur `dev`. Rien publié sur Shopify.
- **Ce qui ne marche pas** : la vue « plusieurs stickers » est un aperçu, le panier ne reçoit que le sticker en cours ; un pseudo trop long déborde de la custode (un message le dit) ; sans 3D, seul le bandeau a un dessin de voiture.
- **Pas essayé** : un vrai téléphone, le vrai thème Shopify, Safari et Firefox.
- **À décider par Dylan** : le prix et la quantité pour « les deux custodes » (aujourd'hui le prix d'un seul sticker) et pour « avant et arrière » ; ajouter ou non l'étape « Logo » au cache-plaque ; le choix affiché à l'ouverture du cache-plaque.

## Chantier 3 — VX, Qwen 4 monteur : FINI, 2 vidéos sur 3

- **Fait** : VX ne choisit plus rien à la place de Qwen 4. Qwen 4 regarde les rushs, mesure, propose, regarde un brouillon et valide ; s'il échoue, rien n'est monté et VX le dit. 878 tests réussis, envoyé sur `dev`, rapport en tête de `RAPPORT-VX.md`.
- **Vidéos** : la 1 (Yamaha) et la 3 (découpe du vinyle) sont faites par Qwen 4 seul et acceptées par le contrôle. Elles sont dans Google Drive, dossier « DK Montage\Videos pretes ». Les trois vidéos de la nuit du 22, choisies par Claude, sont rangées dans le sous-dossier `anciens` avec « choisi-par-claude » dans le nom.
- **Ce qui ne marche pas** : la vidéo 2 (vitre Instagram) n'est **pas faite**, après trois essais. Sur la vidéo 1, le lettrage est coupé sur les bords à plusieurs endroits. Qwen 4 n'est pas encore régulier : sur 8 essais, 2 vidéos acceptées, 1 refusée, 5 fois rien de monté. Aucun essai avec musique.
- **À décider par Dylan** : refaire ou non la vidéo 1 pour le cadrage ; redonner un essai à la vidéo 2 ; garder ou non la règle « montage accepté au dernier tour mais pas validé = rien n'est monté » ; assouplir ou non les limites (15 tours, 3 refus).

## Chantier 4 — Achats : FINI

- **Fait** : l'examen à l'aveugle avec Qwen 4, mêmes 6 demandes, sans aucune aide. Lancé à la main le 24 à 1 h 21 (la tâche Windows de 23 h s'était arrêtée sans rien produire), fini à 5 h 39. Résultats bruts dans `RESULTATS-BRUTS-QWEN4.md`, non retouchés ; comparaison à la fin de `ANALYSE.md`. Tout est sur `dev`.
- **Résultat** : Qwen 4 réfléchit beaucoup mieux (aucune référence inventée ; à mon avis 5 demandes correctes sur 6, contre 1 au premier examen).
- **Ce qui ne va pas** : il est trop lent (4 h 17 pour les 6 demandes, 19 à 87 minutes chacune) et il en fait trop (9 ou 13 pièces quand on en demande 2). Deux défauts du code, non corrigés : les avertissements « au-dessus du budget » n'apparaissent jamais dans la liste, et « introuvable » s'affiche aussi pour un produit trouvé mais plus cher que prévu.
- **À décider par Dylan** : faire corriger ces défauts ; garder Qwen 4 pour les achats comme travail de fond (la liste arrive 20 à 60 minutes plus tard) ou vouloir une réponse rapide avec un modèle plus petit et moins fiable.

## Chantier 5 — Jarvis, les bases du quotidien : À MOITIÉ, la suite est en cours

- **Fait et envoyé** (branche `bases-quotidien`) : les listes de choses à faire, les rappels, minuteurs et réveils, le carnet de notes. Ces demandes sont comprises par des règles, sans modèle. Visibles sur le PC et sur la page du téléphone. Les notifications des rappels sur le téléphone sont écrites aussi. Détail et phrases à essayer dans `RAPPORT-BASES-QUOTIDIEN.md`.
- **En cours** : afficher sur le téléphone les images et les fichiers que Jarvis produit ; le raccourci Siri (mode d'emploi pour le construire à la main, puisqu'il n'y a pas de Mac) ; puis la demande de fusion, que Dylan validera.
- **Pas encore fait** : l'essai avec les vrais modèles (il passera après, la carte graphique est libre). **Rien n'a été essayé à la voix, sur une enceinte ni sur un vrai iPhone.** Le programme des enceintes a été préparé mais pas installé.

## Mission vue, pas commencée

`MISSIONS-OUTILS-MANQUANTS.md` est arrivée sur la branche `bases-quotidien` dans la nuit (lumières, Roomba, imprimante 3D, notifications ntfy, mémoire de la conversation…). Elle dit « à faire après les bases du quotidien » et n'a pas été demandée à Claude Code : rien n'a été commencé. Il suffit de dire « fais les outils manquants ».
