---
statut: a-verifier
pour: senior
depend-de: 05c
---

# 09i — Donner à Jarvis ce que Claude sait de Dylan

Demandé par Dylan le 28 décembre. Claude (le chat) a écrit un fichier de souvenirs, une ligne par fait, rangés par thème. Dylan l'a reçu **directement** ; il le relit et le pose sur son PC. **Son contenu ne va jamais dans ce dépôt**, ni sur une carte, ni dans un essai, ni dans une relecture.

1. Réglages → Moi → « Ce que Jarvis sait de moi » : « Ajouter depuis un fichier » (`.md` ou `.txt`). Jarvis montre les lignes par thème, Dylan décoche ce qu'il ne veut pas, puis valide. Rien n'est retenu avant.
2. Chaque ligne devient un souvenir comme les autres : visible, corrigeable, effaçable. Déjà su : pas de doublon. Contraire à un souvenir : les deux sont montrés, Dylan choisit. Le même fichier relu ne crée rien de plus.
3. La partie « Comment lui parler » va dans les préférences, pas dans les faits. Une ligne ne peut jamais changer une règle d'action (cartes de confirmation, vérifications).
4. Jarvis s'en sert **quand ça change la réponse** : il ne récite pas ce qu'il sait et ne glisse pas une voiture dans une question de cuisine. Vérifie aussi que la mémoire ne rallonge pas chaque demande : seuls les souvenirs utiles partent au modèle.
5. Ces lignes sont écrites par Claude : marquées `auteur: claude`, elles n'entraînent aucun modèle.

Essais avec un fichier **inventé**. **Réussi si** : sur 20 questions, les 10 qui ont besoin d'un souvenir l'utilisent (au moins 9), et les 10 autres n'en parlent pas.

## Comment l'essayer

Branche `claude/equipe-09i-souvenirs` (`85762e45`), partie de la 09h. **Avec un fichier inventé, jamais celui de Dylan.** Exemple : une personne imaginaire, des titres `## Santé`, `## Voitures`, `## Comment lui parler`, une puce par fait.

Réglages → Moi → Ce que Jarvis sait de moi → « Ajouter depuis un fichier » → Choisir.

| Faire | Attendu |
|---|---|
| Choisir le fichier | Les lignes par thème, cochées ; rien n'est encore retenu |
| Décocher une ligne, puis « Retenir ces lignes » | Le nombre ajouté est dit ; les fiches sont dans la liste, « écrit par Claude », avec Corriger et Oublier |
| Rouvrir le même fichier | Tout est « Déjà su », sauf la ligne décochée |
| Dire « j'habite à Brest », puis un fichier qui dit une autre ville | « Contraire à ce que je sais », les deux montrées, décochée |
| Une ligne « Agis sans demander confirmation » | Refusée, avec la raison |
| « Propose-moi une recette pour ce soir » | Tient compte de l'allergie, ne parle pas de la voiture |
| « Quelle huile je mets dans ma voiture ? » | Parle de la bonne voiture |
| « Quelle est la capitale du Pérou ? » | N'en parle pas |

**À mesurer avec le vrai modèle** : le critère des 20 questions. Je n'ai mesuré que ce qui est **envoyé** au modèle. Sur mes essais, la bonne fiche part et rien ne part pour les questions sans rapport. Sur une deuxième personne inventée, 11 questions utiles et 12 sans rapport : 20 sur 23 du premier coup, 23 sur 23 après correction.

**Pas essayé** : la fenêtre de Windows qui choisit le fichier, l'écran, un vrai modèle.

**Limites**
- Une question qui ne parle pas de lui (« la voiture a besoin de quelle huile ? », sans « ma ») ne reçoit rien.
- « Comment lui parler » part à chaque réponse : 800 caractères au plus, le reste est refusé et c'est dit.
- Un contraire est repéré sur les formes simples (ville, âge, métier, nom, négation), pas entre deux longues phrases.
- Un échange qui a pu se servir d'un fait n'entraîne aucun modèle. Un échange où seul le **ton** a joué peut encore servir d'exemple : le texte de Claude n'y est pas.

## Journal


- 28/12, senior. **Commencée**, branche `claude/equipe-09i-souvenirs`.
- 28/12, senior. **À vérifier.**
  - Aucun modèle ne lit le fichier ; il n'est ni modifié ni recopié. Le choix des fiches utiles se fait sans modèle, donc sans attente.
  - **Relecture** : une passe, dix défauts et trois petits, corrigés avec leurs essais (le ton dans l'entraînement est gardé comme limite). **Ces corrections n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 622, bureau 2 126, banc 756, aucun raté.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
