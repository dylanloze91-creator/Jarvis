# L'assistant qui sait : qu'une réponse réponde vraiment à la question

Rapport du 3 décembre 2026. Jarvis Test seulement (branche `claude/dev`, version `5.1.0-test.11`).
Rien de publié, rien sur `main`, `claude/live-5082` non touchée. Le vrai Claude n'a jamais été appelé.

## En deux phrases

Les réponses fausses ont presque été divisées par deux (29 → 16) et il n'y a plus de « Sûr » faux.
**L'objectif n'est pas atteint** : 34 bonnes réponses sur 80 (il en fallait plus de 40) et 16 fausses (il en fallait moins de 8).

## 1. La grille de correction

Avant de corriger quoi que ce soit, j'ai écrit une grille pour les 80 questions du banc : pour chacune, ce qu'une bonne réponse doit contenir (la sorte de valeur, l'unité, l'ordre de grandeur, ou les mots qu'une explication juste contient), d'après des sources sérieuses (fiches des fabricants, manuels, normes).

- Fichier : `apps/desktop/src/main/savoir/examen-grille.ts`. Les voitures et machines de la grille sont une fiche inventée.
- **C'est un examen : elle ne sert jamais à l'entraînement.**
- La note est donnée par un programme (`examen-noter.ts`) : bonne, vague, fausse ou rien. La même règle à chaque passe, pas un jugement du moment.
- Trois petites retouches de la grille ont été faites au tout début, quand une réponse juste était écrite autrement (« lumineux » pour un lidar, par exemple). Plus aucune ensuite : je n'ai pas retouché la grille pour faire monter la note.

Limite : la grille lit des mots. Elle est stricte sur les valeurs et plus indulgente sur les « pourquoi ».

## 2. Les chiffres

Toutes les lignes sont notées par la même grille.

| Passe | Bonnes | Vagues | Fausses | Rien | « Sûr » | dont faux |
|---|---|---|---|---|---|---|
| **Avant** (vraie passe du 2 décembre) | 33 | 7 | 29 | 11 | 3 | 1 |
| Rejeu des pages du 2 décembre, règles a à d | 40 | 7 | 14 | 19 | 2 | 0 |
| Même rejeu, avec le juge sur toutes les questions | 24 | 4 | 7 | 45 | 0 | 0 |
| Même rejeu, juge limité + règle du prix | 37 | 5 | 7 | 31 | 2 | 0 |
| **Après** (vraie passe du 3 décembre, nouvelle recherche) | **34** | **8** | **16** | **22** | **2** | **0** |

Objectif demandé : plus de 40 bonnes, moins de 8 fausses, aucun « Sûr » faux.

- Aucun « Sûr » faux : **atteint**.
- Moins de 8 fausses : atteint seulement en rejouant les pages d'hier (7), **pas** dans la vraie passe (16).
- Plus de 40 bonnes : **non atteint** (34 dans la vraie passe ; 40 au mieux en rejeu, mais avec 14 fausses).

Par famille, vraie passe du 3 décembre : voiture 7 bonnes et 3 fausses ; électronique 8 et 5 ; robotique 7 et 6 ; machines 12 et 2.

### Une réserve sur la dernière passe

Pendant la vraie passe, le modèle local (Ollama) s'est arrêté après la 56ᵉ question. Les 24 dernières questions ont bien été cherchées avec Tavily, mais pas lues. Je les ai rejouées ensuite **sur les mêmes pages**, avec le même programme, sans nouvelle recherche. Le chiffre « Après » est donc : 56 questions de la vraie application + 24 questions rejouées sur les pages trouvées par la vraie application.

## 3. Ce qui a été corrigé, un essai par correction

**a. La sorte de réponse attendue.** Jarvis tire de la question ce qu'il attend : une consommation en W ou en mA, une tension en V, un couple en N·m ou kg·cm, un fusible avec son repère et ses ampères pour le bon circuit, un prix avec sa monnaie, une pression en bar ou kPa, et un ordre de grandeur plausible. Une valeur de la mauvaise sorte ou hors ordre de grandeur est jetée. Pour les questions sans valeur (« où », « à quoi sert », « quelle différence »), la phrase doit dire un endroit, un usage, ou parler des deux choses comparées.

**b. Les mots à deux sens.** Le domaine est ajouté à la recherche (« électronique », « impression 3D », « voiture »…) et une page qui ne parle pas de ce domaine est écartée. Une question générale (« à quoi sert la vanne EGR ? ») est cherchée sans le modèle de la voiture : avec lui, les moteurs rendaient des pages de vente de pièces.

**c. « Sûr ».** Seulement si la source est sûre **et** si la valeur est de la sorte attendue. Sinon, une marche en dessous (« Probable »).

**d. Langue étrangère.** Une phrase en langue étrangère n'est jamais montrée telle quelle : Jarvis donne la valeur et renvoie au lien.

**e. Le juge** (question oui/non au modèle local : « cette phrase répond-elle à la question ? »). Mesuré avant et après, sur les mêmes pages :
- sur toutes les questions, il fait tomber les fausses de 14 à 7, mais aussi les bonnes de 40 à 24 : il jette trop de bonnes réponses ;
- je l'ai donc gardé seulement là où aucune règle ne regarde la forme : « comment… », « c'est quoi… », « est-ce que ça existe… ». Résultat en rejeu : 37 bonnes, 7 fausses.

**En plus.** Pour un prix, la ligne citée doit nommer le modèle demandé (le prix d'une « V3 KE » ne répond pas à une question sur la « V3 SE »).

## 4. Ce qui marche

- Plus de « Sûr » à côté.
- Les valeurs de la mauvaise sorte (des ampères pour une tension, le prix du modèle voisin) ne passent plus.
- Les pages hors domaine sont écartées.
- Quand Jarvis ne trouve pas, il le dit (22 « rien ») au lieu d'affirmer à côté.

## 5. Ce qui rate encore

- **Les explications fausses dites « Pas sûr ».** Les 16 fausses sont presque toutes des « pourquoi » et des « comment » : la phrase est bien dans la page, elle parle du sujet, mais elle ne répond pas (« le démarreur est HS » à « pourquoi mon démarreur ne tourne plus ? »).
- **Le régulateur.** « Pourquoi mon régulateur chauffe ? » a ramené une page de chauffage central : le mot du domaine n'a pas suffi.
- **Deux valeurs fausses** (alimentation d'un ruban de LED : 0,8 A ; disjoncteur d'une prise : 40 A), toutes deux dites « Pas sûr ».
- **Un « non » faux** : « il n'existe pas de servo qui fait un tour complet ».
- Deux questions ont été répondues depuis le carnet de la copie d'essai (réponses de l'essai de fumée du même jour), dont une notée fausse.

## 6. Ce qui bloque

1. **Le petit modèle local ne sait pas bien juger.** Posé sur toutes les questions, il dit « non » à beaucoup de bonnes réponses. C'est la vraie limite : les règles savent contrôler une valeur, pas une explication.
2. **La recherche change d'un jour à l'autre.** Les mêmes règles donnent 7 fausses sur les pages d'hier et 16 sur les pages d'aujourd'hui. Les chiffres en rejeu sont donc trop beaux.
3. **Des pages qu'on ne peut pas lire** : environ une sur dix refuse la lecture (erreur 403).
4. **Moins de fausses, c'est aussi moins de bonnes.** Chaque règle qui jette une fausse réponse jette aussi quelques justes : les « rien » sont passés de 11 à 22.

Pistes, non faites : un modèle local plus fort pour le juge ; demander deux sources d'accord pour une explication ; répondre « je ne sais pas » aux « pourquoi mon… ne marche plus » quand une seule page peu sûre répond.

## 7. Recherches Tavily

**190 recherches** sur les 300 autorisées pour toute la mission : 7 pour un essai de fumée de trois questions, 183 pour la passe complète. Tous les autres essais ont rejoué des pages déjà trouvées, sans recherche.

## 8. Installateur

`apps/desktop/release-test/Jarvis-Test-Setup-5.1.0-test.11.exe`, construit, **non installé**. Ton Jarvis Test installé et ses données n'ont pas été touchés : les essais ont tourné dans une copie à part, avec une fiche inventée.

## 9. Sécurité

Aucune donnée de l'utilisateur dans le dépôt, aucune clé. Les questions et la fiche de l'examen sont inventées.

## 10. Suite du soir : « trouve une pièce pour ma voiture » (`5.1.0-test.12`)

Après l'installation de la test.11, la phrase « trouve une pompe à eau pour ma voiture » ne marchait pas, pour deux raisons :

1. C'est un ordre, pas une question : la règle d'entrée ne la prenait pas, et l'équipe Conversation répondait sans Internet ni fiche. **Corrigé** : une pièce demandée pour quelque chose à soi (« trouve / cherche / il me faut … pour mon / ma … ») est remise en question (« Quelle référence de … pour ma voiture ? ») et passe les mêmes règles que les autres questions (`demandeDePiece`, `questions.ts`). Les autres ordres (fichiers, musique, météo) ne changent pas, c'est essayé.
2. Jarvis Test cherchait encore avec Google sans clé. À la demande de l'utilisateur, la recherche Tavily a été mise dans son Jarvis Test : la clé a été lue dans le coffre de la Live (lecture seule), gardée en mémoire et donnée à Jarvis Test par ses propres réglages, qui l'ont rangée dans son coffre. Elle n'a été ni affichée ni écrite ailleurs.

Essai en vrai dans le Jarvis Test installé (test.12), avec la fiche de l'utilisateur : la phrase part bien à « Savoir · recherche vérifiée » et rend une référence de pièce pour sa voiture, dite « Pas sûr » (une seule source). La référence elle-même n'a pas été vérifiée. Trois recherches Tavily de plus : 193 sur 300.
