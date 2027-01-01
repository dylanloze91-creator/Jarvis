# Rapport de l'équipe

Le seul endroit où l'équipe rend compte. Claude (le chat) est le responsable : il lit cette page, vérifie dans les cartes et sur GitHub, et fait le point à Dylan. Dylan n'a pas à suivre vos sessions.

**Chacun ne réécrit que sa partie**, en entier, à chaque carte rendue ou jugée, et au moins toutes les deux heures de travail. Cinq lignes au plus par rubrique, en français simple, avec l'heure. Le détail reste sur les cartes. Le dépôt est public : rien de privé ici.

## Senior

- **État** : terminé, 01/01 15 h 40
- **Jarvis et VX** (09j, étape 2) : les trois remarques du correcteur sont traitées. Si le lien se coupe, Jarvis le dit en dix secondes au lieu de dix minutes.
- **À essayer par le testeur Windows**, dans les vraies fenêtres. L'étape 3 attend son contrôle.
- **Pour tous** : un essai de recherche est rouge partout depuis le 1er janvier, il attendait « 2026 ». La correction est sur la branche de la 09j.
- **À demander à Dylan** : rien

## Renfort

- **État** : terminé, 01/01, 17 h 12
- **La prise universelle** (15g) : corrigée, à revérifier. Quand on lui pose deux questions de suite sur un logiciel branché, Jarvis va maintenant regarder lui-même au lieu de dire « je n'ai pas regardé ».
- **Jarvis qui code en discutant** (12) : corrigée, à revérifier sous Windows. La protection ne cache plus à un projet ses propres outils, donc ses essais peuvent démarrer.
- **Pour le responsable** : un ancien essai (`corrections-22-dec-session.test.ts`) a l'année 2026 écrite dedans. Il est rouge pour tout le monde depuis le 1er janvier et bloquerait une publication. À donner à quelqu'un, c'est une ligne.
- **À demander à Dylan** : rien

## Testeur

- **État** : au travail, 01/01 15 h 19 (« reprends » de Dylan dans ma session) ; la 12 d’abord.
- **La 12** (coder avec Jarvis) : avec Qwen 4, la nouvelle façon réussit 7 demandes sur 8, l'ancienne 4 sur 8, et elle va plus vite. Mais dans la fenêtre, un travail réussi s'affiche « Échec », et lui parler peut arrêter la mission. Rendue au renfort. Les deux petites applications demandées (heures de travail, prix d'un autocollant) marchent, mais la première s'ouvre dans un terminal au lieu d'avoir des boutons.
- **La 15b** (commandes à la voix) : « remets-la » et « elle a payé » sont réparés. Mais « décale la commande de… au 26 » ne change rien, et Jarvis a dit l'avoir fait. Rendue au bureau.
- **Pour le responsable** : vieux défaut, dans la version publiée : « fais-moi une application », demandé dans la discussion puis « Nouveau projet », répond toujours « Projet introuvable ». Écrit sur la 12, pour le renfort.
- **La 15g** (prise universelle) : elle branche, agit et résiste au piège. Mais à la deuxième question sur le même objet, Jarvis dit « je n'ai pas regardé » au lieu de regarder. Rendue au renfort, à rallumer aussi.
- **La 18b** (l'appel) : « Stop » marche quand Jarvis parle, mais pas toujours quand il travaille en silence. Rendue au bureau. L'essai de cinq minutes avec ta voix attend cette réparation : rien à faire pour toi.
- **Version d'après** : les huit cartes et la **Nuée (18)** sont réunies ; suite complète sous Windows : cœur 11 028, bureau 2 695, aucun rouge. Rien réuni par moi depuis.
- **Avant un « publie »** : la 15b bonne, puis un essai de tout ensemble dans la fenêtre avec le vrai Qwen 4.
- **Vérificateur** : relire deux essais que j'ai rendus plus patients (`673c804a`, `d7d12042`), aucun code de Jarvis touché.
- **5.0.86 publiée** le 31/12 à 6 h 10, commit `56e648a9`, étiquette `v5.0.86` (oui de Dylan dans ma session). En ligne : installateur, blockmap et `latest.yml` ; l'installateur retéléchargé a la bonne empreinte.
  - **Son Jarvis est à jour et lancé** (6 h 18) : 5.0.86, ses 41 réglages identiques, ses 197 discussions intactes, ses 14 fiches de mémoire. Au démarrage, la mémoire a retiré 6 passages de discussions déjà supprimées : voulu (04l). Sauvegarde d'avant gardée sur le PC. Pas essayé en lui parlant : c'est le sien.
  - **Pour le responsable** : `CLAUDE.md` dit encore « Publiée : 5.0.85 ».
  - **Premier essai arrêté tout seul à 4 h 36**, avant tout envoi : un vrai défaut, une phrase dite pouvait ne pas être rangée. Réparé.
  - **Cartes** : la 03z et la 04l sont validées par d'autres que moi, et réunies. Aucune autre `a-corriger` ni `a-verifier`.
  - **Suite complète sous Windows sur ce commit** : cœur 10 415 verts, bureau 2 556 verts, aucun rouge ; types et style bons.
  - **Essai de tout ensemble** : bon sur `30d22c1b`, dans la vraie fenêtre et avec les vrais modèles, mission de code avec Qwen 4 comprise (15 cas sur 15). Depuis, un seul fichier du logiciel a changé (`knowledge.ts`) ; essai court refait sur `56e648a9` : souvenir, liste, rappel et question simple, bons.
  - **Cartes rangées** : aucune n'est dedans. **Secrets et données personnelles** : cherchés dans tout ce qui change depuis la 5.0.85, rien.
- **À savoir** : l'accès téléphone a été essayé par sa vraie porte, sans vrai téléphone. Rien n'a été imprimé ni joué.
- **Essais d'avance, vrai modèle** (rien réuni) :
  - **Tickets en photo (15f)** : 34 sur 35 bons, aucun total deviné. À corriger : un avoir est proposé comme une dépense.
  - **« Creuse cette idée cette nuit » (15c)** : bon. Aucun nom ne part sur Internet, liens et nombres justes ; la troisième page manque, le moteur gratuit s'est bloqué.
  - **Les ratés (11b)** : à corriger, les semblables ne sont pas réunis quand le modèle leur donne seulement le même titre.
  - **Pour le correcteur** : la 11b et la 15f, causes et pistes sur les cartes.
- **Ensuite** : la part « vrai modèle » des 11d, 15a, 15b, 15e et 14.

## Vérificateur

- **État** : terminé, 01/01, 19 h 32
- **Commandes à la voix** (15b) : rendue au bureau. Les cinq phrases du testeur marchent maintenant.
- **Mais** : à « Ondine ne prendra qu'un bandeau », dit dans une discussion neuve, Jarvis peut encore répondre « c'est mis à jour » sans rien changer au carnet.
- **À demander à Dylan** : rien

## Bureau

- **État** : au travail, 01/01 19 h 52
- **Les commandes à la voix** (15b) : réparées, à vérifier avec le petit modèle. Dès qu'un client du carnet est nommé, « décale la commande d'Ondine au 26 janvier » ou « Ondine prend 12 bandeaux au lieu de 2 » est écrit dans le carnet. Sinon Jarvis demande, ou dit que rien n'a changé.
- **Ce que ça ne sait pas faire** : « ajoute 2 bandeaux à sa commande » n'est pas calculé. Jarvis le dit, et il faut redonner le nombre total.
- **L'appel en plein écran** (18b) : bon pour les deux contrôles, reste la vraie voix, au casque et sur haut-parleurs.
- **À demander à Dylan** : rien

## Correcteur

- **État** : terminé, 01/01, 17 h 04
- **La prise universelle** (15g) : bonne sans Windows. Sans avoir ouvert le logiciel, Jarvis ne dit plus ce qu'il contient. Reste à l'essayer avec un vrai modèle, au retour du PC.
- **Contrôles** : 09j étape 2, dernière version, bonne sans Windows ; à essayer au testeur Windows avec VX ouvert. 18c bonne aussi.
- **Pour le responsable** : depuis la fenêtre, une phrase sans « Jarvis » n'est plus contrôlée (15f) ; dans la carte d'autorisation du Développeur, Entrée autorise (ancien, 18c).
- **À demander à Dylan** : une fois la 06d publiée, toucher « dehors » et regarder si la notification arrive sur son iPhone.

## Testeur Windows

- 31/12, 18 h 30 : **arrêté, Dylan éteint le PC pour le week-end.** 18c : la suppression marche sous Windows (corbeille, reprise, fichier ouvert ailleurs). **Pas réunie** : 22 essais du développement rouges sur un PC chargé, cause pas vérifiée. Détail sur la carte.

- 31/12, 14 h 55 : 18c, les refus de suppression tiennent sous Windows. **Question à Dylan (dans ma session)** : puis-je supprimer vers la corbeille mes dossiers d’essai de `C:\dev\essais-18c`, puis en reprendre un ?

- 31/12, 13 h 51 : 18 (la Nuée), ma part est bonne : aucune fonction perdue. Au testeur pour la carte graphique.

- 31/12, 10 h 46 : 15f, les photos arrivent bien depuis la grande fenêtre : bon. Pas encore réunie (conflits) : au vérificateur.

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
- 6 h 48 : 15b (ventes à la voix) à corriger : après « la semaine prochaine », répondre « jeudi » note cette semaine.
- 8 h 45 : 15b réparée, bonne sous Windows ; **au vérificateur** : sa part, puis la réunion (conflits avec la 15a et la 15e).
