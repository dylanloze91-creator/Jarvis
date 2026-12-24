# Audit des outils de Jarvis — 23 décembre 2026

Fait par Claude (chat) en lisant le code de `main` (après la fusion n°4), **sans test réel** sur le PC.
But : savoir si chaque famille a les bons outils (« on ne coupe pas du métal avec un caillou »), ce qui manque, ce qui fait doublon, et préparer les **familles du futur trieur** (CamemBERT, décision de Dylan).
À compléter par un test réel de chaque outil sur le PC (voir la fin).

## Le chemin d'une demande (décidé avec Dylan)
1. Transcription : Whisper (dictée de l'iPhone sur le téléphone). À mettre au banc plus tard : Kyutai (transcription en direct) face à Whisper.
2. Trieur : **CamemBERT**, sur le processeur, entraîné sur ~1000 phrases dans le style de Dylan (dont des phrases mal dictées), rangées par famille. Donne une famille + une note de confiance.
3. Doute : sous un seuil, Jarvis propose 2 choix (« Tu parles de musique ou de ton agenda ? »). Il garde la phrase de départ, y colle la réponse, et envoie **la phrase de départ** au cerveau. Le couple (phrase de départ, famille choisie) va dans un carnet (empreintes, recherche en quelques millisecondes, pas de doublons), consulté avant le trieur. Réentraînement hebdomadaire en journée, gardé seulement s'il fait au moins aussi bien au banc.
4. Le cerveau (Qwen 3.5 4B) ne reçoit **que les outils de la famille choisie**.
5. Travail lourd : Qwen 4.
6. Réponse : enceinte ou téléphone.

## Familles proposées pour le trieur, et état de leurs outils

| Famille | Outils aujourd'hui | Ce qui manque | État |
|---|---|---|---|
| **Conversation** | aucun (normal) | — | OK |
| **PC et applis** | infos système, processus, fenêtre active, erreurs, ouvrir / fermer une appli, capture d'écran, commande, heure | **volume du PC**, mettre en veille / redémarrer / éteindre (aujourd'hui seulement via « commande », risqué), presse-papiers, ouvrir un fichier dans son appli | Incomplet |
| **Fichiers** | chercher, lire, lire un document, chercher dans les documents, indexer, créer un dossier, déplacer, copier, supprimer | **écrire / créer un fichier texte** (n'existe que dans le labo de développement, pas pour Dylan), renommer clairement, compresser, envoyer un fichier au téléphone | Incomplet (manque majeur : écrire) |
| **Internet** | recherche, recherche poussée, lire une page, cours de bourse, transcription YouTube | ouvrir une page dans le navigateur, actualités ; vérifier que la **météo** a bien un outil (seulement une règle trouvée) | Correct |
| **Musique** | Spotify : jouer, pause, reprendre, suivant, précédent, morceau en cours, aléatoire, volume, changer d'appareil | ajouter à la file d'attente, aimer un titre, ajouter à une playlist, chercher sans lancer | Correct |
| **Concentration** | blocage de sites complet (domaines, périodes, session) | — | OK |
| **Mémoire (sur Dylan)** | retenir, chercher, stats, indexer, effacer, 6 outils de personnalisation | **trop d'outils qui se ressemblent pour un 4B** (retenir / personnaliser / règle / oublier / réinitialiser) : à regrouper en 2 ou 3 | À simplifier |
| **Notes** | — | carnet de notes (mission bases du quotidien) | **Absent** |
| **Tâches** | — | listes de choses à faire (mission bases du quotidien) | **Absent** |
| **Rappels et minuteurs** | — | rappels, minuteurs, alarmes (mission bases du quotidien) | **Absent** |
| **Google** | agenda (lire, créer, modifier, supprimer), Gmail (chercher, lire, brouillon, envoyer), Drive (chercher, lire), Docs, Sheets | contacts, pièces jointes | Correct (si le compte est connecté) |
| **Images** | générer, état | **montrer l'image sur le téléphone**, dernières images, refaire / modifier une image | Incomplet |
| **Atelier 3D** | 13 outils CAO (créer, régler, ajouter un élément, vérifier, finaliser, annuler…) | — | Bon |
| **Imprimante 3D** | — (seulement des profils de trancheur) | **lancer une impression, état, pause, annuler, température** (Klipper / Moonraker), surveillance par caméra | **Absent** |
| **Rover** | avancer, tourner, s'arrêter, état, arrêt d'urgence | bras, caméra du rover, retour à la station de charge (le rover n'est pas encore monté) | Plus tard |
| **Enceintes** | afficher sur l'écran de l'enceinte | **volume de l'enceinte**, choisir quelle enceinte parle, annonce sur toutes | Incomplet |
| **Maison** | — | **lumières AwoX (pièce à vivre) et Elgato (bureau)** | **Absent** |
| **Achats** | — (le module Jarvis-achats existe à part, pas branché) | brancher le module : recherche de prix, liste d'achats | À brancher plus tard |
| **Vidéo (VX)** | — (VX est à part) | « monte-moi la vidéo de la pose d'hier » → lancer VX | À brancher plus tard |
| **Code** | une trentaine d'outils de développement | — | Hors trieur du quotidien |

## Doublons et pièges pour un petit cerveau
- **« Commande » (run_command)** peut tout faire : un petit modèle risque de s'en servir à la place du bon outil (ou pour une action dangereuse). À réserver aux cas sans outil dédié, avec confirmation.
- **Chercher** : chercher des fichiers / chercher dans les documents / indexer un dossier / indexer pour la mémoire : quatre outils proches. Garder des noms et des descriptions très distincts.
- **Internet** : recherche / recherche poussée : préciser quand utiliser l'une ou l'autre.
- **Mémoire** : voir plus haut, à regrouper.

## Ordre conseillé
1. Bases du quotidien (déjà en mission) : notes, tâches, rappels et minuteurs, envois vers le téléphone, « Dis Siri, Jarvis ».
2. Écrire un fichier, volume du PC et des enceintes, simplification de la mémoire.
3. Trieur CamemBERT + familles ci-dessus + doute à 2 choix + carnet.
4. Imprimante 3D (Klipper / Moonraker), lumières AwoX / Elgato.
5. Brancher Achats et VX.

## À faire sur le PC (Claude Code)
Tester **chaque outil pour de vrai**, une phrase par outil dans le style de Dylan, et noter dans ce fichier : marche / marche mal / ne marche pas, avec la raison.
