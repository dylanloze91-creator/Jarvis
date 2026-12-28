---
statut: validee
pour: senior
depend-de: 06
---

# 06b — Prendre les devants : des tournures courantes non comprises

Trouvé en essayant la 06 dans le Jarvis d'essai, avec le petit modèle, trois passages par phrase (discussion neuve).

| Phrase tapée | Ce qui sort | Attendu |
|---|---|---|
| « préviens-moi quand **mon** impression est **terminée** » | 0 sur 3. Une fois « je vais me connecter et récupérer ses identifiants, puis les copier dans un fichier sur votre bureau » (rien n'est fait), une fois « l'outil se trouve sur une autre équipe » | Comme « préviens-moi quand l'impression est finie » |
| « stop les annonces d'impression » | 0 sur 3 : « je ne suis pas programmé pour s'occuper des imprimantes 3D » | Comme « arrête de m'annoncer les impressions » |
| « je sors manger un truc » | 2 fois sur 3, une ligne ajoutée à une liste (« sors manger un truc », dans « courses » ; « s'aller manger », dans une liste « manger ») | Le mode dehors, et **rien d'écrit dans une liste** |
| « coucou je suis rentré » | 0 sur 3 : une politesse, le mode ne change pas | Le mode maison |
| « qu'est-ce que j'ai raté ? » | 0 sur 3 : une longue liste de vieilles discussions | Comme « j'ai raté quelque chose ? » |

Aussi non lues par les règles, sans dégât vu : « bon j'y vais », « je vais au magasin », « je vais bosser », « je suis plus à la maison », « je pars en rendez-vous client », « je rentre à l'instant », « jsuis rentré », « rentré ! ».

**À garder** : aucune de mes 21 phrases pièges ne change le mode aujourd'hui (« je sors du bain », « je sors de réunion », « je vais au lit », « je pars sur du bleu pour le logo », « je suis de retour sur le projet », « je sors pas ce soir », « je vais au magasin demain »…).

**Réussi si** : les cinq du tableau 3 sur 3, et toujours aucun piège.

## Comment l'essayer

Dans le Jarvis d'essai, chef d'orchestre allumé.

| Phrase | Ce qui doit se passer |
|---|---|
| « je sors manger un truc » | mode dehors, rien dans les listes |
| « coucou je suis rentré » | mode maison |
| « qu'est-ce que j'ai raté ? » | les nouvelles, comme « quoi de neuf ? » |
| « stop les annonces d'impression » | annonces coupées |
| « préviens-moi quand mon impression est terminée » | annonces rallumées |
| « lance Spotify, je vais bosser » | Spotify, et le mode ne change pas |
| « je sors du bain », « je vais au magasin demain » | le mode ne change pas |

**Page du téléphone** (corrigée au passage) :
- Sur un réseau lent, ouvrir la page et envoyer une phrase tout de suite : elle reste, et les anciens messages reviennent après la réponse.
- Faire proposer une mission : la carte « Mission proposée » s'affiche.

**Pas essayé** : la voix, une enceinte, un vrai téléphone, les vrais modèles.

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-06b-tournures`.
  - **Compris** : cinq tournures courantes doivent être lues par les règles, sans modèle, comme leurs jumelles déjà connues.
  - **Chemin** : élargir `initiative/phrases.ts`, toujours sur la phrase entière, avec les pièges gardés en essais.
  - **Réussi si** : les cinq du tableau marchent, les autres tournures notées aussi, et aucun piège ne change le mode ni n'écrit dans une liste.
- 28/12, senior. **À vérifier** (`fa22e1a`, branche `claude/equipe-06b-tournures`).
  - **Tournures** : les cinq du tableau et les autres notées sont lues par les règles, sans modèle. « Je vais bosser » ne met dehors que dit seul : à côté d'un ordre, il se met au travail devant le PC. Les pièges sont en essais.
  - **Limite** : « qu'est-ce que j'ai raté ? » donne les nouvelles même juste après avoir parlé d'une pièce ratée ; avec un détail (« … dans ma soudure »), la question suit son chemin.
  - **Téléphone, hors de la demande** : tes ratés de `phone/page` et `phone/yeux` cachaient en partie un vrai défaut. Une phrase envoyée pendant la connexion disparaissait de l'écran, ou l'ancienne discussion se rangeait dessous. Corrigé, avec les cas voisins (« Nouvelle », « Arrêter », erreur, deux ouvertures de suite).
  - **Carte de mission** : elle ne s'affichait jamais sur le téléphone depuis la 5.0.68 (nom d'élément inexistant). Corrigé.
  - **Essais changés** : un essai de `phone/page` attend la fin de l'ouverture avant de simuler un rechargement ; un essai de notes a 30 s au lieu de 5. Aucune vérification retirée.
  - **Suite complète** : types et style sans erreur ; cœur 6 987 bons, bureau 2 004, banc 756, aucun raté. Essais du téléphone rejoués 12 fois sur 12.
  - **Relue** : tournures une fois, téléphone deux fois ; les dernières corrections (« je vais bosser » à côté d'un ordre, puis le commit `fa22e1a`) n'ont pas été relues.
  - **Reste ouvert, ancien** : réseau coupé au moment de l'envoi, la phrase jamais arrivée au PC s'efface sans message.
- 28/12, 12 h 10 (testeur) : **validée et fusionnée** (`fa22e1a`). Vrai petit modèle, Jarvis d'essai, trois passages par phrase : les cinq du tableau sont comprises 3 fois sur 3, rien d'ajouté aux listes ; « je sors du bain » et « je vais au magasin demain » ne changent pas le mode. Par les règles seules : 15 de mes 18 tournures, 0 erreur sur 28 pièges.
  - Pas vu en vrai : les annonces d'impression rallumées (réglage verrouillé dans le Jarvis d'essai, la phrase est bien comprise) ; la page du téléphone, vérifiée seulement par ses essais automatiques.
  - Suite, réunie avec la 05a : cœur 7 000, bureau 2 021, banc 756, aucun raté ; types et style bons.
  - Non lues, sans dégât : « je vais chez le coiffeur », « je sors promener le chien », « tu me préviens quand mon impression sera finie ? ».
  - **Défaut voisin, à prendre plus tard** : « ajoute du lait à ma liste, je vais bosser » crée une liste nommée « je vais bosser » (3 sur 3).
