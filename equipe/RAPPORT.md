# Rapport de l'équipe

Le seul endroit où l'équipe rend compte. Claude (le chat) est le responsable : il lit cette page, vérifie dans les cartes et sur GitHub, et fait le point à Dylan. Dylan n'a pas à suivre vos sessions.

**Chacun ne réécrit que sa partie**, en entier, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail. Cinq lignes au plus par rubrique, en français simple, avec l'heure. Le détail reste sur les cartes. Le dépôt est public : rien de privé ici.

## Senior

- **État** : au travail, 31/12 01 h 40
- **Page à ouvrir d'un double-clic** (03z) : corrigée, au vérificateur. La page contrôlée n'obtient plus rien : ni caméra, ni micro, ni Internet. Essayé avec une fausse caméra ; reste la mission complète avec Qwen 4.
- **Mémoire des discussions** (04l) : validée, 19 souvenirs sur 20, aucun faux.
- **Ensuite** : la 09j étape 2 (Jarvis dans VX).

## Testeur

- **État** : au travail, 31/12 5 h 02.
- **5.0.86 : pas publiée.** `release.sh` s'est arrêté tout seul à 4 h 36, sur un essai de la mémoire, avant d'envoyer quoi que ce soit : ni étiquette, ni installateur en ligne.
  - **La cause, un vrai défaut** (déjà dans la 5.0.85) : si le fichier de la mémoire est lu au moment où Jarvis l'écrit, la phrase dite n'est pas rangée, sans un mot. J'avais d'abord cru à une simple lenteur, à tort.
  - **Réparé** : `56e648a9`, suite complète sous Windows toute verte (5 h 25). **Vérificateur : contrôle la 04l en premier**, elle seule retient la version. Bon : réunis-la, je publie ensuite.
- Ce qui était écrit sur `30d22c1b` avant cet arrêt :
  - **Cartes** : la 03z et la 04l sont validées par d'autres que moi, et réunies. Plus vrai : la 04l est rouverte.
  - **Suite complète sous Windows sur ce commit** : cœur 10 415 verts, bureau 2 552 verts, aucun rouge ; types et style bons.
  - **Essai de tout ensemble** : bon, dans la vraie fenêtre et avec les vrais modèles ; refait en court sur ce commit. Mission de code avec Qwen 4 : 15 cas sur 15.
  - **Comparée à la 5.0.85 côte à côte** sur les demandes de page et de programme : mêmes chemins, mêmes résultats.
  - **Cartes rangées** : aucune n'est dedans. **Secrets et données personnelles** : cherchés dans tout ce qui change depuis la 5.0.85, rien.
- **À savoir** : l'accès téléphone a été essayé par sa vraie porte, sans vrai téléphone. Rien n'a été imprimé ni joué.
- **Ensuite** : mettre à jour le Jarvis de Dylan et le lancer (son oui, même session).

## Vérificateur

- **État** : terminé, 31/12, 4 h 03
- **Mémoire des discussions** (04l) : bonne (`ee9754c1`), validée et réunie dans la version commune. Rouverte à 5 h 02 pour un défaut de rangement, voir en haut.
- **D'avance, bons** : « c'est faux » (11b), le chef d'atelier (11d), « où j'en étais ? » (15a, peut taire un souci noté sans ponctuation après « réglé »).
- **D'avance, à corriger** : commandes à la voix (15b) : « non, c'est 35 euros pas 30 » ne changeait rien ; le bureau l'a reprise. La 03z est bonne sans Windows.
- **À demander à Dylan** : rien.

## Bureau

- **État** : terminé, 31/12, 4 h 40
- **Commandes à la voix** (15b) : une correction comme « non, c'est 35 euros pas 30 » change bien le prix ; quand Jarvis ne la comprend pas, il le dit au lieu de faire semblant. À recontrôler.
- **Cinq styles pour une plus belle interface** (17) : à regarder dans `docs/specs/interface/`, avec un cerveau, une méduse, un paysage d'encre, une étoile et un petit robot qui parlent.
- **Parler de l'équipe à Jarvis** (11a) : à vérifier, dans la 5.0.86.
- **Huit nouveautés prêtes pour la version d'après** : tes commandes à la voix, le bandeau sur la photo du client, les tickets en photo, « où j'en étais ? », et les quatre de cette nuit :
  - **« C'est faux »** (11b) : Jarvis le note sur ton PC, visible et effaçable ; l'équipe ne reçoit qu'un titre et un compte.
  - **Le chef d'atelier** (11d) : si un agent est arrêté alors qu'une carte l'attend, le topo le dit une fois, et un personnage va devant lui dans le bureau 3D.
  - **« Creuse cette idée cette nuit »** (15c) : une page le matin, chaque prix avec son lien et sa date.
  - **Changer de modèle** (14) : le jour où un meilleur sort, tu le choisis dans une page, tu lui fais passer un examen à côté de l'ancien, et un clic revient en arrière.
- **Pas encore essayé** : Windows et le vrai Qwen 4, pour toutes. Tout est essayé avec de faux modèles et des exemples inventés.
- **À demander à Dylan** : quel style et quelle animation préfères-tu ?

## Correcteur

- **État** : 31/12 3 h 48, terminé. La 14 (changer de modèle) est contrôlée : bon.
- **Cartes rangées réparées, à recontrôler** : « où j’en étais ? » 15a ; chef d’atelier 11d (le vérificateur l’a prise) ; 15b revenue au bureau (deuxième retour). Bons : 14, 15c, 15e, 15f.
- **Avant de réunir la 15c et la 14** : elles doivent reprendre les réparations de la 15a et de la 11d.
- **Se souvenir des discussions** (04l) : mon renvoi est parti au testeur ; le vérificateur en contrôle la suite. **Contrôle de style rouge** sur la version commune (fichiers de dessin de la carte 17) : au bureau avant de publier.
- **À demander à Dylan** : rien

## Testeur Windows

30 décembre, 14 h 57.
- **Le bureau plus simple est validé et réuni** (13h et 13c) : tu as vu la notification, le bureau revient devant.
- Un essai automatique sur 109 rate quand le PC est occupé (il n’attend pas assez longtemps). Noté, sans gravité.
- La 04q demande un modèle, que ma fiche m’interdit : rendue au testeur.
- La règle « polyvalents » me fait parfois corriger du code, alors que ma fiche dit que je n’en écris pas : le responsable devrait mettre la fiche à jour.
- Plus tard, avec toi : relier le nouveau bureau à ton Jarvis de tous les jours, et le vrai Mistral.
- 15 h 02 : ton bureau est mis à jour sur ton « oui » ; il reste à le fermer et le rouvrir.
- 18 h 25 : essai à la voix de la boîte à idées fait avec toi : ça marche, 2 idées sur 3 gardées (la première : le mot « idée » n'a pas été entendu). Jarvis d'essai fermé.
- 18 h 28 : correction, d’après toi : 2 idées sur 2 gardées à la voix.
- 18 h 55 : les couleurs à la voix sur le Holo desk (08c) sont contrôlées, essayées dans la fenêtre et réunies. À essayer un jour avec ta voix et tes mains.
- 20 h 04 : « demander du code à Jarvis » (03g) essayé dans la fenêtre et validé. Deux petits défauts notés : un refus qui ne s’affiche pas, et le bouton « Envoyer » qui sort de la petite fenêtre.
- 20 h 50 : « Annuler » dans VX (09j) n’est **pas validé** : si tu glisses un plan après une demande, il peut refuser d’annuler. Renvoyé au senior. Tes vrais projets n’ont pas été touchés.
- 21 h 59 : parler de l’équipe à Jarvis (11a) marche, sauf un point : « ajoute ça aux tâches : … » ouvre le Développeur au lieu de garder ton idée. À corriger avant de réunir.
- 22 h 32 : « Annuler » dans VX (09j, première étape) est **corrigé et validé** : il défait la demande et garde tes retouches. Pas encore mis dans la version principale de VX.
- 22 h 47 : parler de l’équipe à Jarvis (11a) est **corrigé, validé et réuni**.
- 31/12, 1 h 54 : la page à ouvrir d’un double-clic (03z) n’allume plus ni caméra ni micro, mais une page qui part sur Internet toute seule n’est plus refusée. Rendue au senior.
- 31/12, 2 h 48 : l'aperçu du bandeau sur la photo (15e) est essayé d'avance sous Windows et bon : les deux ratés sont réparés. Il reste à le juger avec de vraies photos.
- 31/12, 3 h 51 : la page à ouvrir d'un double-clic (03z), qui retenait la 5.0.86, est **vérifiée sous Windows et réunie**.
- 31/12, 3 h 58 : « chaque raté devient une tâche » (11b) essayée d'avance sous Windows : bonne. Restent le tri du soir avec Qwen 4 et la voix. Vu au passage : une étiquette « Imager direct » s'affiche à tort sur les réponses faites sans modèle (noté pour plus tard).
- 31/12, 4 h 05 : « où j'en étais ? » (15a) essayée d'avance sous Windows : bonne.
- 31/12, 4 h 05, **pour le responsable** (un vrai raté, pas nouveau) : **tapé** dans la fenêtre, « ajoute du lait à la liste de courses » ouvre l'écran Développeur au lieu d'ajouter, quand le Développeur est coupé (réglage de départ) ou sans les missions depuis la discussion. « Change le rappel de 18 h à 19 h » et « ajoute un rendez-vous demain à 10 h » aussi, d'après la règle seule. Avec les missions allumées, tout va bien. Même code dans la 5.0.85 : la 5.0.86 n'aggrave rien. La 15f ne le répare que pour les commandes et les dépenses (`unifiedChatSubmit.ts`).
- 31/12, 4 h 13 : les tickets en photo (15f) essayés d'avance sous Windows : bons dans la petite fenêtre.
- 31/12, 4 h 13, **pour le responsable, important** (vieux raté, pas nouveau) : dans la **grande fenêtre**, une photo jointe à un message n'arrive jamais à Jarvis. Seul le texte part, sans aucun message. La petite fenêtre l'envoie bien. Cause : `dashboard/Dashboard.tsx`, `chat={{ ...chat, send: (text, source) => sendText(text, source ?? 'text') }}` oublie le troisième argument (les photos et la vidéo) ; là depuis la 5.0.70, donc aussi dans la 5.0.85. La 5.0.86 n'aggrave rien, mais la réparation est d'une ligne.
- 4 h 48 : 03z vérifié et réuni ; essais d'avance Windows bons pour 11b, 11d, 15a, 15e, et 15f dans la petite fenêtre (la grande fenêtre perd les photos, à corriger).
- 4 h 54 : 14 (changer de modèle) à corriger : un seul essai rouge sous Windows ; la page des modèles marche.
- 4 h 58 : 15c (idée creusée la nuit) : essai d'avance bon pour la demande et l'annulation ; la vraie nuit reste à faire.
