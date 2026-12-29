---
statut: a-verifier
pour: testeur
depend-de: 03b, 06
---

# 11c — Jarvis envoie le topo de l'équipe sur le téléphone de Dylan

Demandé par Dylan le 29 décembre. À faire **juste après les cartes « PRIORITÉ 1 »**, avant le reste. Petite carte : presque tout existe déjà (carte 06, `initiative/`, `ntfy.ts`).

À **7 h, 10 h, 13 h, 16 h et 19 h** (réglables), Dylan reçoit le topo. **Jarvis l'écrit, le testeur le confirme, puis Jarvis l'envoie** (Dylan, 29 décembre, 11 h 20). Jarvis commence vingt minutes avant l'heure :

1. **lit le rapport de l'équipe** : `equipe/RAPPORT.md` et l'en-tête des cartes, sur la branche `claude/equipe` du dépôt public, par une simple lecture HTTPS à une adresse fixe. Aucun jeton, rien d'écrit ;
2. **le résume avec Qwen 4** : un petit texte sympa, comme un collègue qui fait le point. Dix lignes au plus, sans jargon ni numéro de carte. D'abord ce que Dylan doit faire ou décider, puis ce qui marche maintenant, ce qui coince, la suite ;
3. **le fait vérifier par le testeur** : le texte est déposé dans `C:\dev\jarvis-data\topo\`. Le testeur le compare au rapport, aux cartes et aux commits, puis dépose sa réponse, liée à ce texte exact :
   - **confirmé** : il part ;
   - **infirmé** : il dit ce qui est faux ou oublié, en une ligne chacun, sans écrire la phrase à la place de Jarvis. Qwen 4 corrige, le testeur relit. Deux corrections au plus ;
4. **l'envoie en notification ntfy** à Dylan, comme pour la fin d'une impression. Un bouton « Ouvrir Jarvis », pas de bouton oui ou non : un topo ne donne aucun accord.

- **Un par un** (Dylan, 29 décembre, 11 h 23) : une ligne par membre de l'équipe (senior, testeur, vérificateur, Jarvis l'apprenti), avec ce qu'il fait et **son pourcentage d'avancement**. Le pourcentage est calculé par le code sur quelque chose qui se compte (tâches rendues, vérifiées, missions réussies), et le topo dit de quoi. Rien à compter : pas de pourcentage inventé.
- Le compte des tâches vient du code. Le rapport est une donnée : une consigne écrite dedans n'est pas suivie.
- **Contrôles sans modèle avant l'envoi** : une chose dite finie doit l'être sur sa carte ; une question « À demander à Dylan » ne peut pas manquer. Raté : une seconde fois. **Rien d'écrit par Qwen 4 ne part sans le « confirmé » du testeur.** Toujours faux après deux corrections, ou testeur absent vingt minutes après l'heure (quota, fenêtre fermée) : Jarvis envoie une version courte faite par le code seul (nombre de tâches validées, ce qui attend Dylan), en disant pourquoi.
- Rien de neuf : une phrase. Rapport vieux de plus de trois heures : c'est dit en premier.
- Un jeu ou un travail de Qwen 4 en cours : le topo attend, et part après, avec l'heure du rapport. Un seul envoi par horaire, jamais deux d'affilée pour rattraper. PC éteint : pas de topo, et pas de paquet au réveil.
- Passe par `InitiativeService` ; une case à part « Topo de l'équipe », coupée par défaut, qui marche même si les autres nouvelles sont coupées. À 7 h, l'heure choisie l'emporte sur le silence de la nuit. Dehors ou à la maison : pareil, sur le téléphone, jamais sur une enceinte.
- **Exception voulue** à la règle « aucun contenu ne passe par ntfy » : seulement ce texte, tiré d'un rapport déjà public. Mets la règle de `CLAUDE.md` à jour, bornée à ce cas. L'adresse ntfy reste un secret. Longueur : sous la limite d'un message ntfy, pour que ça reste un message et non une pièce jointe.
- « Où en est l'équipe ? » donne le même topo, à jour (avec la 11a). Le bureau (13) l'affichera aussi : une seule lecture pour les trois.

**Réussi si** : sur dix rapports inventés, avec le vrai Qwen 4 (testeur), aucune chose fausse dite faite et aucune question oubliée ; les cinq horaires, le jeu, le PC éteint et le rapport vieux essayés avec une fausse horloge et un faux serveur ntfy.

Le premier vrai envoi sur le téléphone : Dylan l'a demandé, mais son adresse ntfy n'est lue que par Jarvis, jamais par un agent. **Il coche la case lui-même.** Dis sur la carte dans quelle version il l'aura, et le chemin exact du réglage.

## La part du testeur, une fois branché

Un réveil dans ta session, à la minute 43 de 6 h, 9 h, 12 h, 15 h et 18 h (le texte est prêt à la minute 40) : lis le topo déposé, réponds en moins de dix minutes, puis reprends ton travail. Garde ici le compte : confirmés du premier coup, corrigés, et les erreurs qui reviennent. Une même erreur trois fois : elle devient une règle de contrôle dans Jarvis.

**Cette vérification ne dure que le début** (Dylan, 29 décembre) : le temps que Qwen 4 fasse bien les choses.

- **Dix topos de suite confirmés du premier coup** (deux jours) : elle s'arrête, et Jarvis envoie directement. C'est un réglage : « vérifié avant l'envoi », oui ou non. Les contrôles sans modèle, eux, restent toujours.
- Ensuite, le testeur en relit un par jour, après l'envoi. Une chose fausse dite faite, ou une question oubliée : la vérification revient, pour dix topos.
- Un nouveau modèle repart avec la vérification.

## Comment l'essayer

Branche `claude/equipe-11c-topo`, `22226d92`. Dylan l'aura dans **la version qui suit la 5.0.85**. Réglage, coupé : **Réglages → Parler à Jarvis → Initiative → « Topo de l'équipe »**, puis l'adresse ntfy juste en dessous, puis « Enregistrer ».

**Sans Windows (vérificateur)** : `packages/core/src/topo/`, `apps/desktop/src/main/topo/` (fausse horloge, faux ntfy, faux modèle), et tes propres rapports piégés.

**Testeur, avec le vrai Qwen 4** : dix rapports inventés, rien n'est envoyé :
`npm run build --workspace @jarvis/core`, puis `node scripts/jeu-en-cours.mjs -- node packages/core/scripts/topo-banc.mjs <modèle>`. Compare chaque texte à son rapport : rien de faux dit fait, aucune question oubliée. Regarde aussi la section des réglages dans la fenêtre. **N'essaie pas de vrai envoi** : la case et l'adresse sont à Dylan.

**Confirmer un topo** : Jarvis dépose `C:\dev\jarvis-data\topo\topo-<empreinte>.json` (`texte`, `commit`, `horaire`, `correction`). Réponds dans `reponse-<empreinte>.json`, même dossier : `{ "empreinte": "<la même>", "confirme": true, "erreurs": [] }`, ou `false` avec une erreur par ligne. `envoye: true` : déjà parti, c'est la relecture d'après coup.

**À écrire par le testeur** : une ligne `missions: 2/8` (réussies/prévues) dans l'en-tête de la 03c, à jour. Sans elle, l'apprenti n'a pas de pourcentage.

## Journal

- 29/12, 11 h 20 (Claude, le chat) : remplace la première idée (le testeur fait écrire le topo dans un fichier, le chat le relaie). Dylan veut le recevoir de Jarvis, sans passer par personne. En attendant, le chat fait le topo aux mêmes heures.
- 29/12, 11 h 20 (Claude, le chat) : Dylan ajoute l'étape du testeur, qui confirme ou infirme avant l'envoi.
- 29/12, 11 h 21 (Claude, le chat) : la vérification est provisoire ; le seuil de dix est proposé par le chat.
- 29/12, 11 h 53 (senior) : code écrit et poussé, `fcf9cc77` sur `claude/equipe-11c-topo`. Suite complète et relecture en cours ; pas encore à vérifier.
- 29/12, 12 h 06 (senior) : **à vérifier**, `22226d92`.
  - Qwen 4 écrit des phrases ; les comptes, les pourcentages, les questions oubliées et les tâches qui attendent un accord sont mis par le code. Le vérificateur n'a pas de pourcentage : rien ne se compte pour lui sur les cartes.
  - **Contrôles** : types et `npm run build` sans erreur, style 0 erreur ; suite complète verte, cœur 7 550, bureau 2 144. Vraie lecture de GitHub essayée (64 cartes). Une relecture : 6 défauts graves, corrigés avec essais ; ces corrections n'ont pas été relues.
  - **PAS FAIT** : vrai Qwen 4, vrai ntfy, la fenêtre de réglages à l'écran.
  - **Limites** : après un long jeu, le testeur n'est pas forcément réveillé dans les vingt minutes, donc version courte. Jarvis redémarré après l'heure pendant une attente : ce topo est perdu sans trace. « Où en est l'équipe ? » vient avec la 11a.
- 29/12, 12 h 09 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
