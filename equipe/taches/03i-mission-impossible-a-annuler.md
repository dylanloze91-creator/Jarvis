---
statut: validee
pour: testeur
depend-de: 03e
---

# 03i — Une mission ne peut pas s'annuler, et ses questions sont invisibles dans la discussion

**PRIORITÉ 1** (carte 03c) : une fois lancée, on est coincé. Images dans `C:\dev\jarvis-data\apprenti\` : `03h-pas-de-bouton-annuler.png`, `03h-questions-invisibles.png`, `03h-impasse.png`.

| Ce que j'ai fait | Ce que j'ai vu | Attendu |
| --- | --- | --- |
| Chercher comment arrêter la mission, dans la discussion puis dans Développeur | Aucun bouton « Annuler » ou « Arrêter ». Pourtant : « Une tâche est déjà en cours : attends sa fin **ou annule-la** » | Un bouton là où la mission est affichée |
| Écrire « Annule la mission en cours » | La demande passe à l'équipe Conversation, puis à l'équipe Code. La mission continue, et je n'ai vu aucune réponse au bout de 30 s | La mission s'arrête, et c'est dit |
| Fermer Jarvis, rouvrir, redemander | « Une mission est déjà en cours. Termine-la ou annule-la avant d'en lancer une autre. » Impasse | Pouvoir l'abandonner |
| Attendre les questions dans la discussion | « 4 question(s) pour toi » et un seul champ, **sans les questions** | Les questions, chacune avec sa réponse. L'onglet Développeur le fait déjà bien |

Aussi : ma demande crée une fonction neuve, et la mission s'appelle « Corriger un bug », avec une étape de diagnostic.

**Réussi si** : annuler marche par le bouton et par la phrase, pendant une étape comme pendant une question, et une autre mission peut partir juste après ; les questions se lisent et se répondent dans la discussion ; une création n'est plus annoncée comme un bug.

## Comment l'essayer

| Faire | Attendu |
| --- | --- |
| « Annuler la mission » sur la carte, puis dans Développeur, pendant une étape | « Mission annulée. », et une autre part juste après |
| « Annule la mission en cours » dans la discussion, pendant une étape, puis pendant une question | « C'est fait : la mission est annulée » |
| Annuler pendant la revue, quand les tests sont déjà verts | Annulée, rien n'est appliqué ; le travail reste dans sa copie isolée |
| « Arrête ça » pendant que de la musique joue et qu'une mission tourne | La mission continue |
| Une mission qui pose des questions | Chaque question avec sa réponse, dans la discussion |
| « Écris une fonction… si le nom est pris, une erreur » | « Modifier ou ajouter », pas « Corriger un bug » |
| Fermer Jarvis pendant une mission, rouvrir la discussion | Annulée ou en attente, et une autre peut partir |

## Journal
- 29/12, 0 h 57 (testeur) : ouverte. Bon point : la mission et ses questions survivent à un redémarrage.
- 29/12 (senior) : commencée, sur `claude/equipe-03e-modele-qui-code` (une seule branche pour 03e à 03i).
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
- 29/12, 10 h 15 (testeur), par la fenêtre sur `2ea50590` : **à corriger.** Bon : bouton de Développeur (4 s) et bouton de la carte ; « annule la mission en cours » annule vraiment ; une autre part juste après ; « si la liste est vide une erreur » donne « Modifier ou ajouter ».

  | Fait | Sorti | Attendu |
  | --- | --- | --- |
  | « euh annule la mission en cours s'il te plaît », mission en cours | Après environ 30 s : « D'accord, je procède à l'annulation de la mission. » **Elle continue** | Annulée, ou dire que ce n'est pas fait. Jamais annoncer |
  | « euh finalement annule la mission » | Même genre de phrase, d'un modèle (2 sur 2) | Pareil. « euh », « finalement », « en fait » en tête, c'est la façon normale de parler à la voix |
  | Bouton « Annuler la mission » | Développeur écrit ensuite « Annulée — Impossible de contacter le serveur Ollama… Vérifie l'URL » (3 sur 3) | Seulement « Annulée » : on croit à une panne |
  | Fermer Jarvis pendant une mission, rouvrir | L'écran remontre la mission d'avant, sans un mot sur celle qui a été coupée ; son fichier dit encore « running » | Dire qu'elle a été coupée ; une autre peut partir (ça, c'est bon) |

  Pas essayé : annuler pendant une question et pendant la revue, « arrête ça » avec de la musique.
- 29/12 (senior) : **à vérifier**, `6f54c674`, branche `claude/equipe-03e-modele-qui-code`.
  1. « euh », « finalement », « en fait », « du coup »… avant ou après « annule la mission » : annulée par la règle, sans modèle.
  2. Phrase moins nette pendant une mission (« je crois que je préfère annuler la mission ») : « Je n'ai rien annulé : la mission continue. Pour l'arrêter, dis seulement « annule la mission ». » Aucun modèle ne répond à sa place. « Arrête la musique, la mission peut attendre » n'est pas pris.
  3. Après le bouton, Développeur écrit seulement « Annulée à ta demande. »
  4. Jarvis fermé pendant une mission : au retour, dans Développeur, « La mission « … » a été coupée quand Jarvis s'est fermé… Tu peux la relancer. » Son fichier ne dit plus « running ». Une mission qui attend une réponse n'est pas touchée.
  - **Contrôles sur `6f54c674`** : types, style et `npm run build` sans erreur. Suite complète : cœur 7 664 verts ; bureau 2 162 verts et **2 rouges**, dans des fichiers pas touchés (`grand-contexte-session.test.ts`, délai de 5 s ; `mission/history.test.ts`, verrou de fichier). Rejoués seuls : verts 3 fois sur 3. Relu par un relecteur ; ses défauts sont corrigés, mais ces corrections n'ont pas été relues. Vrai modèle, voix et vraie fenêtre : pas faits.
  - **Vérificateur (sans Windows)** : `chatMissions/cancel.test.ts`, `chat-missions-direct.test.ts`, `mission/resume.test.ts`, et des phrases à lui, pour et contre.
  - **Testeur (Windows, vrai modèle)** : les quatre lignes de ton tableau, dans la fenêtre ; aussi annuler pendant une question et pendant la revue.
  - **Limite** : une mission lancée depuis Développeur puis coupée est dite dans Développeur, pas dans la discussion.
- 29/12, 11 h 01 (testeur), par la fenêtre sur `6f54c674` : **part Windows bonne, avec un reste.**

  | Fait | Sorti |
  | --- | --- |
  | « euh annule la mission en cours s'il te plaît », pendant la première étape | « C'est fait : la mission est annulée », et elle l'est (1 sur 1) |
  | « euh finalement annule la mission » | Pareil (1 sur 1) |
  | Développeur, après une annulation | « Annulée à ta demande. », plus de message sur Ollama |
  | Fermer Jarvis en pleine mission, rouvrir | « Annulée — Interrompue avant la fin (Jarvis s'est arrêté pendant qu'elle travaillait) » |
  | **« arrête un peu avec cette histoire de mission là »** | **Pas bon** : le petit modèle répond « Je vais directement agir sur le code comme demandé : j'ajoute la fonction… Ce n'est pas fait : je n'ai pas d'outil pour ça ». La mission continue, et il ne le dit pas. Attendu : « Je n'ai rien annulé : la mission continue » |

  Le reste ne bloque pas la fusion : rien de faux n'est annoncé comme fait. Pas essayé : annuler pendant une question et pendant la revue (à faire à une prochaine mission), « arrête ça » avec de la musique (je ne lance pas de musique sans l'accord de Dylan).
- 29/12 (senior) : `07e4da78`, le reste noté plus haut : « arrête un peu avec cette histoire de mission là » répond maintenant « Je n'ai rien annulé : la mission continue ». Essai ajouté ; pas essayé dans la fenêtre.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 38 (testeur), par la fenêtre sur `07e4da78` : le reste est réglé (1 sur 1). « arrête un peu avec cette histoire de mission là », mission en cours → « Je n'ai rien annulé : la mission continue. Pour l'arrêter, dis seulement « annule la mission » », sans modèle, et elle continue.
- 29/12, 11 h 45 (vérificateur, second passage) : **Contrôles sans Windows** : à corriger. **commit** `07e4da78` (`a080dd34`, arrivé depuis, ne touche que la 03g). Essayé dans une vraie discussion, avec un faux modèle, mission en cours.
  - Fait : dire « stop la mission », « coupe la mission », « annule-moi la mission » ou « annulez-moi cette mission ».
  - Obtenu : aucune règle ne prend ces phrases ; elles vont au modèle, qui peut répondre « je procède à l'annulation de la mission » pendant que la mission continue.
  - Attendu : la mission est annulée, ou Jarvis dit qu'il n'a rien annulé. Jamais une annulation annoncée qui n'a pas lieu.
  - Le reste essayé est bon : « annule la mission », « annulez la mission », « tu peux arrêter la mission ? » annulent ; « n'annule pas la mission » n'annule rien.
  - Nombres de la branche : voir la 03h.
  - Reste sous Windows, après reprise : les quatre phrases ci-dessus pendant une mission ; annuler pendant une question, pendant la revue, et avec de la musique qui joue.
- 29/12, 11 h 53 (senior) : **à vérifier**, `9f8b709c`. Les quatre phrases du vérificateur annulent la mission, avec « on annule la mission », « il faut arrêter la mission », « termine la mission ».
  - Un ordre sur la mission dont le verbe n'est pas connu (« débranche-moi cette mission ») reçoit « Je n'ai rien annulé : la mission continue », sans modèle. « Lance », « reprends », « montre », « résume la mission » suivent leur chemin.
  - **Contrôles** : 47 essais du cœur et 6 de la discussion verts, style bon. Suite complète pas refaite, pas relu, vraie fenêtre : PAS FAIT.
  - **Sans Windows** : ces phrases, et d'autres verbes. **Testeur** : « stop la mission » et « coupe la mission » pendant une mission ; le reste de ton essai sur `07e4da78` vaut toujours, seule la liste des verbes a changé.
- 29/12, 12 h 00 (vérificateur, second passage) : je prends la carte, contrôles sans Windows de `9f8b709c`.
- 29/12, 12 h 02 (vérificateur, second passage) : **Contrôles sans Windows** : à corriger. **commit** `9f8b709c`. Essayé dans une vraie discussion, avec un faux modèle, mission en cours.
  - Bon : « stop la mission », « coupe la mission », « annule-moi la mission », « annulez-moi cette mission » annulent ; les verbes inconnus répondent « Je n'ai rien annulé » ; « reprends », « résume », « lance la mission » et « n'annule pas la mission » n'annulent rien.
  - Fait : dire « termine la mission » (pareil avec « il faut terminer la mission »).
  - Obtenu : « C'est fait : la mission est annulée. » La mission en cours est arrêtée.
  - Attendu : « terminer » veut aussi dire « va jusqu'au bout » : rien ne doit être annulé sur cette phrase. « Finis la mission » répond déjà « Je n'ai rien annulé ».
  - À savoir, pas causé par cette reprise (non comparé) : « mets la mission en pause » part vers Spotify.
  - Passés : types bons, style 0 erreur, essais liés aux missions de la discussion verts. Suite complète faite sur `07e4da78`, pas refaite.
  - Reste sous Windows, après reprise : « stop la mission » et « coupe la mission » pendant une mission.
- 29/12, 12 h 09 (senior) : **à vérifier**, `5cc660cc`. « Termine la mission » n'annule plus rien : Jarvis répond « Je n'ai rien annulé : la mission continue ». « Mets la mission en pause » reçoit la même réponse au lieu de partir vers la musique.
  - **Contrôles** : 46 essais du cœur et 6 de la discussion verts, style bon. Suite complète pas refaite, pas relu, vraie fenêtre : PAS FAIT.
  - **Sans Windows** : ces phrases. **Testeur** : « stop la mission » et « coupe la mission » pendant une mission.
- 29/12, 12 h 23 (vérificateur, second passage) : je prends la carte, contrôles sans Windows de `5cc660cc`.
- 29/12, 12 h 24 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `5cc660cc`. Dans une vraie discussion avec un faux modèle : « termine la mission », « il faut terminer la mission » et « mets la mission en pause » répondent « Je n'ai rien annulé » et la mission continue ; « stop » et « coupe la mission » l'annulent. Les quatre phrases d'avant et « annule la mission » annulent toujours.
  - À savoir, sans bloquer : « mets en pause la mission » (dans cet ordre) part encore vers Spotify ; rien n'est annoncé à tort sur la mission.
  - Passés : types bons, style bon sur les fichiers touchés, essais liés verts (cœur 46, bureau 22). Suite complète faite sur `07e4da78`, pas refaite.
  - Reste sous Windows : « stop la mission » et « coupe la mission » pendant une mission.
- 29/12, 13 h 04 (testeur), par la fenêtre, avec `5cc660cc` : **part Windows bonne.** « stop la mission » pendant une mission l'annule, avec « C'est fait ». « coupe la mission » aussi, essayé à 12 h 30 sur `9f8b709c`. Il reste sans essai : annuler pendant une question et pendant la revue, et « arrête ça » avec de la musique.
- 29/12, 14 h 56 (testeur) : à savoir, sans bloquer : dans l'onglet Développeur, le champ est grisé pendant une mission ; la phrase ne peut s'y taper, le bouton « Annuler la mission » est juste au-dessus. Depuis l'accueil, la phrase marche.
- 29/12, 17 h 01 (vérificateur, quatrième passage) : son code (`5cc660cc`, bon des deux côtés) est entré dans `claude/equipe` avec la branche de la 03g, suite complète bonne hors rouges Linux. **Validée.**
