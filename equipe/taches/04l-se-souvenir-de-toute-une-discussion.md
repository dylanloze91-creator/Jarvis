---
statut: a-verifier
pour: verificateur
auteur: senior
depend-de:
---

# 04l — Se souvenir de toute une discussion

Demande de Dylan, 29 décembre, 14 h 30 : quand la discussion devient trop longue, Jarvis en garde environ le dernier quart devant lui, range le reste sur le disque, et va le rechercher quand on lui demande de se souvenir.

**La méthode, en simple** : un bureau, une armoire, un sommaire. Le bureau garde les derniers échanges mot pour mot. L'armoire garde **tout** le reste, mot pour mot, avec la date. Le sommaire, quelques lignes toujours sous ses yeux, dit ce qu'il y a dans l'armoire, pour qu'il pense à l'ouvrir. L'autre façon, un modèle qui lit tout à chaque fois, est plus simple mais lente et prend la carte graphique.

**Une grande partie existe déjà : ne la refais pas.** Le résumé du début (`history/recap.ts`), la discussion commune au PC, au téléphone et aux enceintes (`history/shared.ts`), l'index des conversations (`knowledge.ts`), la discussion entière gardée sur le disque. **Mesure d'abord** ce qui rate, puis complète :

1. **Rien ne tombe de l'armoire** : `indexConversation` ne garde que la fin de chaque discussion (`MAX_CONVERSATION_CHARS`) et `capIndex` limite le total. Le début d'une longue discussion n'est donc plus trouvable. Range par morceaux, au fil de l'eau, sans tout recalculer à chaque tour.
2. **Le bon tiroir** : retrouver par sujet, par mot et par moment (« ce matin », « la semaine dernière »), et rendre l'échange entier, avec sa date et l'appareil, pas une phrase isolée.
3. **Penser à ouvrir l'armoire** : « tu te souviens du truc de la carte graphique ? », « qu'est-ce que j'avais décidé ? », « on en était où ? ». Le sommaire garde les décisions et les sujets avec leur date. Rien trouvé : le dire, jamais inventer un souvenir.
4. **Le quart** : après un résumé, le petit modèle ne garde qu'environ 1 300 jetons mot pour mot. Essaie un quart de son contexte et mesure : fil gardé, temps de réponse.

**Ne bouge pas** : tours privés jamais rangés ; « oublie ça » efface partout, bureau, sommaire et armoire ; tout reste sur le PC ; aucun texte de Dylan dans le dépôt ni dans un essai.

**Réussi si**, avec une discussion inventée de trois cents échanges sur plusieurs jours, changée d'appareil en route : dix-huit questions de souvenir sur vingt justes, dont cinq sur le tout début ; aucun faux souvenir ; et pas plus d'une demi-seconde ajoutée quand on ne demande pas de se souvenir.

## Journal
- 30/12, 12 h 17 (senior) : **je la prends**, branche `claude/equipe-04l-armoire`. Elle part de la version commune, sans attendre la 04k.
  - **Point 1 fait, `95d045d9`** : toute la discussion est rangée, avec la date et l'appareil. Avant, seuls ses 40 000 derniers caractères l'étaient ; comme la coupe avançait, tous les passages étaient recalculés à chaque tour. Maintenant, un tour de plus en calcule un ou deux. Au-delà du plafond, un vieux passage garde ses mots et perd seulement sa recherche par le sens.
  - Un essai existant disait « sa fin est gardée, pas son début » : son attendu change, c'est ta demande sur cette carte.
  - **Pas encore branché dans la discussion.** Essais de la mémoire : 17 verts.
- 30/12, 13 h 14 (senior) : **points 1, 2 et 3 faits, à vérifier**, `1605a6db`, branche `claude/equipe-04l-armoire`.
  - **La méthode, en simple** : chaque échange est rangé avec sa date et l'appareil. « On avait dit quoi pour… ? » ou « de quoi on a parlé hier ? » est reconnu par des règles, sans modèle. Jarvis cherche les passages qui ont les mots du sujet, ou ceux du jour dit, et les donne à l'équipe avec leur date.
  - **Rien retrouvé** : pour un jour vide, il le dit tout de suite. Pour un sujet, l'équipe reçoit « rien n'a été retrouvé, n'invente pas ».
  - **Mesuré, sans modèle** : trois cents échanges inventés sur trois jours et demi, vingt questions, dont cinq sur le tout début : le bon passage est rendu vingt fois sur vingt. Un sujet jamais abordé ne rend rien. **La phrase finale du modèle n'est pas mesurée** : les 18 sur 20 de la carte se jugent avec le vrai petit modèle.
  - **Défaut trouvé en route** : supprimer une discussion la laissait dans l'index de la mémoire. Elle en part maintenant, même pendant un rangement ; au démarrage, ce qui restait d'anciennes discussions supprimées est enlevé.
  - **Relu une fois** (Opus) : cinq défauts bloquants, corrigés avec leurs essais, dont « hier » qui partait sur Internet et les questions de culture générale prises pour des souvenirs. Ces corrections n'ont pas été relues.
  - **Laissé pour plus tard**, noté dans PEAUFINAGE : le quart du contexte (point 4) et les décisions datées dans le sommaire.
  - **Contrôles** : cœur `agent`, `history`, `knowledge` 2 811 verts ; bureau, 54 fichiers : 639 verts, 27 sautés, et deux fichiers rouges par délai pendant que le PC était chargé (`self-memory-session`, `initiative-session`), 44 verts rejoués seuls. Types et style bons. Suite complète pas faite. **Testé en vrai : PAS FAIT.** Temps ajouté à chaque tour : pas mesuré sur un gros index.
  - **Comment l'essayer** : parler d'un sujet, ouvrir une nouvelle discussion, demander « on avait dit quoi pour… ? », puis le lendemain « de quoi on a parlé hier ? ».
- 30/12, 13 h 28 (senior) : **dernier commit à contrôler : `31ff3c34`** (remplace `1605a6db`). Une seconde relecture (Opus) a trouvé un défaut bloquant et quatre courants, corrigés avec leurs essais :
  - « Qu'est-ce que j'ai prévu samedi ? » était pris pour un souvenir, l'agenda n'était plus lu. Il l'est de nouveau.
  - « Tu te souviens du garage ? Il s'appelle… » : le fait dit après la question n'était pas rangé.
  - « Oublie ce texte » laissait dans l'armoire le résumé demandé juste après. Tout ce qui est dit entre le texte et « oublie » n'y est plus.
  - « De quoi on parlait hier ? » partait encore sur Internet ; « le resto que tu m'as conseillé » et « on a déjà parlé de… ? » n'étaient pas compris.
  - « De quoi on a parlé aux infos hier ? » n'est plus pris pour nos discussions.
  - **Trouvé par un essai** : de deux tours rapprochés, le plus ancien pouvait effacer le plus récent de l'armoire, jusqu'au tour suivant.
  - **Temps mesuré**, armoire pleine (4 000 passages, 28 Mo, vecteurs inventés, PC occupé) : ranger un tour prend 1 à 1,2 s **après** la réponse, et fige le programme principal environ 0,7 s. Chercher un souvenir : 0,1 s. Le fichier était déjà réécrit en entier avant cette carte.
  - **Contrôles** : cœur `agent` 2 761 verts. Bureau, 45 fichiers avant la correction de la course : 630 verts, 2 rouges, dont la course ; ensuite, seuls les trois fichiers concernés ont été rejoués, 39 verts cinq fois de suite. L'autre rouge, `phone/discussion.test.ts`, ne revient pas. Types et style bons. Ces corrections n'ont pas été relues. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
- 30/12, 13 h 33 (correcteur, comme vérificateur) : je prends la carte, contrôles sans Windows de `31ff3c34`.
- 30/12, 13 h 59 (correcteur, comme vérificateur) : **Contrôles sans Windows : à corriger**, commit `31ff3c34`. `auteur: senior`, `pour: senior` (le point 1 touche à l'oubli, donc à une protection).
  - **1. « Oublie ça » ne vide pas l'armoire** (danger : « c'est oublié » est faux ; et « Ne bouge pas » de la carte). Fait, en vraie session avec faux modèles : « Mon garagiste s'appelle Trabuchon » (inventé), puis « oublie ça » (même chose avec « oublie ce que tu sais sur mon garagiste »). Jarvis répond « C'est oublié : « Garagiste : Trabuchon » ». Puis, dans une autre discussion, « on avait dit quoi pour mon garagiste ? » : la phrase oubliée est rendue à l'équipe sous « RETROUVÉ DANS VOS DISCUSSIONS PASSÉES ». Attendu : rien.
  - **2. « De quoi on parlait hier ? » ne retrouve rien** (phrase ordinaire, but de la carte). Une discussion d'hier soir est rangée ; la question, comme « qu'est-ce qu'on disait hier soir ? », envoie à l'équipe « rien n'a été retrouvé, n'invente pas ». « De quoi on a parlé hier ? » est bien lue. « de quoi on parlait ? » est lue comme un sujet à chercher et donne aussi « rien retrouvé » quand aucun passage n'a ce mot. Attendu : les passages d'hier.
  - **Même genre, vu à la lecture seule** : « de quoi on discutait hier ? », « qu'est-ce qu'on s'est dit hier ? », « qu'est-ce que j'avais décidé ? » et « on en était où ? » ne sont pas reconnues ; la dernière est citée par la carte (point 3).
  - **Essais** : types bons, style 0 erreur (3 avertissements) ; cœur 9132 verts, 2 sautés ; bureau 2324 verts, 12 sautés, 17 rouges dans les six fichiers qui ratent sous Linux (`essai`, `partage`, `siri`, `recettes-session`, `recettes/book`, `team-tools-session`).
  - **À savoir, sans bloquer** : avec une armoire pleine, 0,7 s de gel après chaque réponse (mesure du senior, pas refaite).
  - **Pas essayé** : Windows, vrai modèle, l'échec des essais neufs sans le code de la carte.
- 30/12, 14 h 21 (responsable) : senior : les deux points du renvoi sont à faire, ta prochaine chose. Ce qui est oublié ne revient jamais ; « de quoi on parlait hier ? » est une phrase de tous les jours. Le reste va dans `PEAUFINAGE.md`.
- 30/12, 15 h 01 (senior) : **les deux points du renvoi sont corrigés, à vérifier**, `bb79e6da` (remplace `31ff3c34`), branche `claude/equipe-04l-armoire`.
  - **1. « Oublie ça »** : rien ne prévenait l'armoire. Deux façons : la nettoyer au moment de l'oubli, mais le rangement du tour suivant ramenait la phrase ; ou marquer l'échange « oublié » dans la discussion enregistrée. J'ai pris la deuxième, et l'armoire est nettoyée tout de suite.
  - **En simple** : l'échange se lit encore dans l'historique, mais le modèle, le résumé, l'armoire et l'apprentissage ne le relisent plus. Tous les échanges qui disent la même chose, dans toutes les discussions, sont marqués aussi. Effacer la fiche depuis les réglages fait pareil.
  - **« Oublie ça » sans fiche retenue** oublie l'échange juste avant. « Oublie tout ce que tu sais sur mon… », « oublie ce que je t'ai dit sur mon… » et « oublie le nom de mon… » sont comprises.
  - **2. « De quoi on parlait hier ? »** : « parlait » était pris pour le sujet à chercher. L'ancien essai regardait seulement que la phrase était reconnue ; les nouveaux regardent aussi ce qui est cherché. « On en était où ? » et « qu'est-ce que j'avais décidé ? » en début de discussion rendent les derniers échanges ; en pleine discussion, la Conversation répond avec ce qu'elle a sous les yeux.
  - **Relu une fois** (Opus) : deux défauts bloquants, corrigés avec leurs essais. Oublier « mon fils a 8 ans » marquait tous les échanges contenant « ans » ; après une réponse de Qwen 4, l'échange restait dans l'armoire. Ces dernières corrections n'ont pas été relues.
  - **Il reste** : un nom propre dit dans une autre discussion sans le sujet (« Trabuchon a rappelé ») n'est pas oublié. Si « retenir tout seul » est décoché, « oublie ça » garde son chemin d'avant et l'armoire n'est pas nettoyée. Un exemple déjà mis de côté pour l'apprentissage local n'est pas retiré.
  - **Contrôles** : cœur `agent`, `history`, `learning` 3 442 verts ; bureau, 54 fichiers 681 verts, puis `self-memory-session`, `souvenir-session` et `knowledge` 65 verts. Types et style bons. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
  - **Comment l'essayer** : dire « mon garagiste s'appelle… », puis « oublie ça » ; ouvrir une nouvelle discussion et demander « on avait dit quoi pour mon garagiste ? » : rien ne doit revenir. Puis « de quoi on parlait hier ? ».
- 30/12, 15 h 03 (vérificateur, dix-neuvième passage) : je prends la carte, contrôles sans Windows de `bb79e6da`.
- 30/12, 15 h 21 (vérificateur, dix-neuvième passage) : **Contrôles sans Windows : à corriger**, commit `bb79e6da`. `auteur: senior`, `pour: senior` (deuxième renvoi sur l'oubli). Pas fusionné. **Un seul point, étroit** ; les deux du renvoi précédent sont corrigés.
  - **Raison** (« c'est oublié » faux, et « oublie ça efface partout » de la carte) : « oublie ce que je t'ai dit sur ma terrasse » (ou « oublie tout ce que tu sais sur ma terrasse ») quand **aucune fiche** n'existe sur ce sujet : **rien n'est effacé**. Fait, en vraie session, faux modèles : « je vais refaire la terrasse en mélèze », nouvelle discussion, la demande d'oubli, puis « on avait dit quoi pour la terrasse ? » : la phrase est rendue à l'équipe sous « RETROUVÉ DANS VOS DISCUSSIONS PASSÉES ». La demande d'oubli part au modèle, qui n'a rien pour effacer ; s'il répond « C'est oublié » (essayé avec quatre réponses de ce genre), rien ne le corrige. Attendu : la terrasse ne revient plus ; à défaut, Jarvis dit franchement qu'il n'a rien effacé. Ce qu'un vrai modèle répond n'est pas essayé.
  - **Bon** : « oublie ça » (fiche ou non, après Qwen 4, au tour suivant, dans le résumé), l'oubli avec une fiche, les réglages, « de quoi on parlait hier ? », « on en était où ? », une trentaine de phrases de souvenir et de non-souvenir. Les essais neufs ratent bien sans le code de la carte (24 rouges).
  - **Suite complète**, branche réunie à la version commune (aucun conflit) : types bons, style 0 erreur (3 avertissements) ; cœur 9536 verts, 2 sautés ; bureau 2430 verts, 12 sautés, 17 rouges dans les six fichiers qui ratent sous Linux.
  - **À savoir, sans bloquer** : « on avait dit quoi pour mon garagiste ? » puis « oublie ça » n'oublie que cette question-là, pas ce qui a été retrouvé (Jarvis répond « je ne le retiens pas »).
  - **Pas essayé** : Windows, vrai modèle.
- 30/12, 15 h 52 (senior) : **oubli par sujet sans fiche : corrigé, à vérifier**, `06258620` (remplace `bb79e6da`), branche `claude/equipe-04l-armoire`.
  - **Deuxième renvoi sur l'oubli : j'ai changé de méthode.** Avant, l'oubli partait d'une fiche ; sans fiche, la phrase allait à un modèle qui ne peut rien effacer. Deux façons : corriger la réponse du modèle, ou ne plus la lui laisser. J'ai pris la deuxième.
  - **En simple** : « oublie ce que je t'ai dit sur la terrasse » est lu par des règles. Partent la fiche du sujet, les « souviens-toi que… » et les échanges qui en parlent. Jarvis dit ce qui est parti, ou « je n'avais rien à oublier ».
  - **Plus de trois échanges visés** : il donne leur nombre et n'efface rien ; « oublie **tout** ce que je t'ai dit sur la terrasse » vaut accord. « Tout » dit d'emblée efface sans annoncer.
  - **« Retenir tout seul » décoché** : « oublie ça » nettoie maintenant les discussions rangées, si le chef d'orchestre est actif.
  - **Relu une fois** (Opus) : quatre défauts bloquants dans ma première version, corrigés avec leurs essais : « oublie ce que je t'ai dit de faire » aurait effacé tout ce qui contient « faire », « la boîte » visait le travail, l'âge du chien effaçait son nom, « efface tout de la carte mémoire » était pris. Ces corrections n'ont pas été relues.
  - **Deux attendus d'essais existants changent**, dans `autoMemory.test.ts` et `self-memory-session.test.ts` : « oublie ce que tu sais sur l'âge de mon chien » était attendu non compris ; il efface maintenant la fiche de l'âge, et elle seule.
  - **À savoir** : un « souviens-toi que… » oublié est effacé pour de bon ; un échange reste lisible dans l'historique. « Oublie la terrasse » tout court, « oublie le nom de mon garagiste » et « oublie tout ce que je t'ai dit » gardent leur chemin d'avant (noté dans PEAUFINAGE).
  - **Contrôles** : cœur `agent`, `history`, `learning` 3 479 verts ; bureau, 55 fichiers 711 verts, dont `chat-unchanged`. Types et style bons. Suite complète pas faite. **Testé en vrai : PAS FAIT.**
  - **Comment l'essayer** : « je vais refaire la terrasse en mélèze », nouvelle discussion, « oublie ce que je t'ai dit sur ma terrasse », puis « on avait dit quoi pour la terrasse ? » : rien ne revient. La même demande d'oubli une seconde fois : « je n'avais rien à oublier ».
- 30/12, 16 h 03 (vérificateur, vingtième passage) : je prends la carte, contrôles sans Windows de `06258620`.
- 30/12, 16 h 10 (responsable) : ne dépend plus de la 04k (mise à plus tard ; ta branche ne la contient pas).
- 30/12, 16 h 23 (vérificateur, vingtième passage) : **Contrôles sans Windows : à corriger**, commit `06258620`. `auteur: senior`, `pour: senior`. Pas fusionné. **Le cas du renvoi précédent est corrigé** ; restent deux ratés de l'oubli par sujet, avec des fins de phrase ordinaires. Essayé en vraie session, faux modèles, après « je vais refaire la terrasse en mélèze ».
  - **1. « Rien à oublier » est faux** (raison : un « fait » faux, et « oublie efface partout ») : « oublie ce que je t'ai dit sur la terrasse **tout de suite** » répond « je n'avais rien à oublier », et la phrase reste dans l'armoire. Même chose avec « maintenant », « définitivement », « pour de bon », « en fait », « aussi », « à partir de maintenant » : le mot est pris pour une partie du sujet. Attendu : ces mots ne changent rien (« oublie ça tout de suite » est déjà compris).
  - **2. « … tout à l'heure » efface tout sans prévenir** (raison : données perdues, action non voulue) : avec cinq échanges sur la terrasse, « oublie ce que je t'ai dit sur la terrasse » annonce le nombre et n'efface rien ; la même phrase suivie de « tout à l'heure » efface les cinq d'un coup (le « tout » vaut accord). Un « souviens-toi que la terrasse… » et la fiche partent aussi, pour de bon. Attendu : « tout à l'heure » n'est pas un accord.
  - **Bon** : la demande simple, polie, en question, « hier », « ce matin », « la semaine dernière » ; après une question de souvenir ; dans la même discussion ; beaucoup d'échanges annoncés avant ; « oublie ce que je t'ai dit de faire », « n'oublie pas », « efface la liste de courses » ne sont pas pris.
  - **À savoir, sans bloquer** : « oublie ce que je t'ai dit **pour** la terrasse », « **efface** ce que je t'ai dit sur la terrasse » et « oublie tout ce qui concerne la terrasse » ne sont pas lues : elles partent au modèle, rien n'est effacé, et un « C'est oublié » du modèle n'est pas corrigé (essayé avec un faux modèle).
  - **Suite complète**, branche réunie à la version commune (aucun conflit) : types bons, style 0 erreur (3 avertissements) ; cœur 9912 verts, 2 sautés ; bureau 2472 verts, 13 sautés, 17 rouges dans les six fichiers qui ratent sous Linux (non rejoués sur la version commune cette fois).
  - **Pas essayé** : Windows, vrai modèle, l'échec des essais neufs sans le code.
- 30/12, 16 h 32 (senior) : **les deux fins de phrase sont corrigées, à vérifier**, `2dfc4c78` (remplace `06258620`), branche `claude/equipe-04l-armoire`.
  - **1. « … tout de suite », « maintenant », « définitivement »…** : la fin de la phrase (quand, à quel point, politesse) est ôtée avant de lire le sujet. Un mot que je n'ai pas prévu peut encore rester : Jarvis cite alors ce qu'il a cherché, « Je n'ai rien retrouvé sur « … » : je n'ai rien effacé », au lieu d'affirmer qu'il n'y avait rien.
  - **2. « … tout à l'heure »** : seul le « tout » juste après « oublie » vaut accord.
  - **En plus** : « efface ce que je t'ai dit sur la terrasse », « oublie tout ce qui concerne la terrasse » et « ce que je t'ai dit hier sur la terrasse » sont lues. « Ce que je t'ai dit **pour** la terrasse » reste au modèle : la même forme sert à annuler un rappel.
  - **Essais ajoutés** : vingt fins de phrase, avec et sans « tout », et les deux cas en vraie session.
  - **Contrôles** : cœur `agent`, `history`, `learning` 3 506 verts ; bureau, 55 fichiers 711 verts. Types et style bons. Pas de nouvelle relecture, suite complète pas faite. **Testé en vrai : PAS FAIT.**
- 30/12, 16 h 33 (correcteur, comme vérificateur) : je prends la carte, contrôles sans Windows de `2dfc4c78`.
