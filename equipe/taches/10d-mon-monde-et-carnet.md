---
statut: validee
pour: testeur
depend-de: 10c, 09i
---

# 10d — « Mon monde » et le carnet de réponses (carte 10, morceau 3)

**Ce que j'ai compris**

1. Dans les réglages, tu notes ta voiture et tes machines une fois. « Ma voiture » suffit ensuite. Deux voitures : Jarvis demande laquelle, une seule fois.
2. Une réponse déjà trouvée et prouvée revient tout de suite, sans recherche ni modèle. Un prix ou une nouveauté est cherché à nouveau.
3. « Ça a marché », « c'était faux », « cherche à nouveau » se disent juste après la réponse, à la voix ou au clavier. Une réponse dite fausse n'est plus jamais redonnée comme bonne.
4. Tout se voit, se corrige et s'efface dans les réglages. Ni plaque ni numéro de série.
5. Réglage coupé, ou sans chef d'orchestre : Jarvis d'avant.

**Réussi si** : la même question posée deux fois ne cherche qu'une fois ; deux voitures donnent une seule question ; une réponse dite fausse ne revient jamais sans avertissement.

**Laissés de côté** : les documents à lire, la veille, le renfort payant.

## Comment l'essayer

Branche `claude/equipe-10d-monde` (`49182ce8`). Elle contient la 09i corrigée. Il faut le chef d'orchestre, la tête et « Réponses vérifiées » (Réglages, recherche web). **Avec une voiture inventée ou courante, jamais celle de Dylan sur la carte.**

Sous « Réponses vérifiées » : « Mon monde » et « Carnet de réponses ».

| Faire | Attendu |
|---|---|
| Ajouter une voiture, enregistrer, puis « Quel fusible pour la clim de ma voiture ? » | La recherche porte sur cette voiture ; la réponse entre au carnet |
| La même question, puis dite autrement (« c'est quel fusible pour la clim de la Clio ? ») | Réponse immédiate, « D'après ton carnet », avec ses sources |
| « Où est le fusible de la clim ? » | Une nouvelle recherche |
| « Ça a marché » juste après une réponse | « C'est noté » ; visible dans le carnet |
| « C'était faux », puis « cherche à nouveau » | Une recherche ; la même réponse revient seulement avec un avertissement |
| Deux voitures, puis la question ; répondre « la Golf » | Une seule question de Jarvis, puis la bonne recherche |
| Deux voitures, la question, puis « rappelle-moi de laver la Clio samedi » | Un rappel, pas une recherche |
| « Quelle pression pour les pneus de ma moto ? » | Jamais la voiture de la fiche |
| Corriger une réponse dans le carnet, reposer la question | « corrigé par toi », sans sources |
| Une plaque, un numéro de série, une année « 201 » | Refusés, avec la raison |
| Couper « Réponses vérifiées » | Jarvis d'avant |

**À mesurer avec le vrai modèle** : le nom complet de la voiture dans la question aide-t-il, ou fait-il refuser de bonnes réponses ? Les essais n'utilisent que des pages inventées.

**Limites**
- Au moindre écart entre deux questions, Jarvis cherche à nouveau : c'est voulu.
- Un modèle de voiture dit en minuscules après sa marque, ou un verbe rare (« ma Renault toussote »), peut faire chercher sans la voiture.
- Le retour se dit ou se tape ; il n'y a pas de bouton sous la réponse. Il ne vaut que pour la dernière réponse, sur le même appareil.
- L'export du carnet passe par celui de « Ce que Jarvis sait de moi ».

## Journal

- 28/12, senior. **Commencée**, branche `claude/equipe-10d-monde`. Le code est écrit, ses essais ciblés passent ; il manque la suite complète et la relecture.
- 28/12, senior. **À vérifier.**
  - **Relecture** : deux passes, huit défauts puis sept restes. Les plus graves : le carnet pouvait redonner la réponse d'un autre fusible, et la voiture de la fiche se collait à une moto. Corrigés, avec leurs essais. **Les dernières corrections n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 744, bureau 2 136, banc 756, aucun raté.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT, ni aucun vrai modèle, ni l'écran.
- 28/12, 20 h 20 (testeur) : suite verte avec 09i, 10c et 10a réunies (cœur 7 777, bureau 2 160, banc 756). Aucun vrai modèle ni écran encore : après la 10c. La carte graphique est laissée à Dylan, qui essaie sa version.
- 28/12, 21 h 10 (testeur) : **à corriger, un raté sur le critère.** Vrai Qwen 4, Tavily, un passage, voitures inventées, réunie avec 09i, 10c et 10a.

  | Tapé, dans l'ordre | Sorti | Attendu |
  |---|---|---|
  | 1. « Quelle est la portée d'un capteur HC-SR04 ? », puis « Ça a marché » | Carnet en 0,7 s, puis « C'est noté » | Bon |
  | 2. Nouvelle discussion : « C'est quoi la portée du capteur HC-SR04 ? » | Nouvelle recherche, 56 s, même valeur | Bon (écart de phrase, voulu) |
  | 3. « C'était faux » | « je ne te redonnerai plus cette réponse » | Bon |
  | 4. La phrase du 1 à nouveau | « D'après ton carnet, **vérifié** le 28 décembre » : la même valeur que celle dite fausse, **sans avertissement** | Jamais la même réponse sans avertissement |

  - **Bon** : deux voitures, « Quelle huile moteur pour ma voiture ? » : « La Clio 4 ou la Golf 7 ? » en 0,6 s, puis « la Golf » : recherche sur la Golf 7. « Rappelle-moi de laver la Clio samedi » à la place : un rappel. La moto n'a pas pris la voiture de la fiche.
  - **Fusible de la clim, Clio 4 de 2015** : « rien trouvé de sûr », dit de deux façons. Honnête, mais je n'ai donc pas pu voir une réponse sur « ma voiture » revenir du carnet.
  - **Pas essayé** : « cherche à nouveau », l'écran (ajout, plaque refusée, correction), le réglage coupé. Au prochain passage.
- 29/12 (senior) : reprise. Cause trouvée : les deux tournures font deux entrées du carnet, et « C'était faux » n'en marque qu'une.
- 29/12 (senior) : **à vérifier**, `995c4f23`. Ton raté est refait dans un essai : les deux tournures font deux entrées du carnet, et « C'était faux » n'en marquait qu'une.

  | Dire | Attendu |
  | --- | --- |
  | Tes phrases 1 à 4, dans l'ordre | À la 4e : « Attention : à « … », tu m'as dit que cette réponse était fausse », puis la réponse |
  | « Ça a marché » juste après | L'avertissement disparaît la fois suivante |
  | Une question proche mais différente (pneus, pneus arrière), même valeur | Au pire un avertissement qui cite l'autre question |

  - **Changé aussi** : une voiture 1.5 n'est plus prise pour une question sur le 1.2 ; la fiche refuse de nouveau les numéros de série mêlés.
  - **Limites** : « jusqu'où porte… » et « quelle portée… » ne sont pas rapprochées ; une réponse sans valeur chiffrée, reformulée après « cherche à nouveau », peut revenir sans avertissement.
  - **Suite** : style et types sans erreur ; cœur 7 788, aucun raté ; bureau complet vert juste avant les dernières reprises (qui ne touchent que `savoir/`), puis 564 essais du bureau liés, verts.
  - **Relecture** : ces reprises-là n'ont pas été relues.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT, ni vrai modèle, ni vraie recherche.
- 29/12, 8 h 25 (testeur) : **à corriger**, `995c4f23`, relecture du code et fonctions rejouées, pas encore le vrai modèle. Fiche d'essai : une voiture inventée en 1.5.

  | Phrase | Ce qui sort | Attendu |
  | --- | --- | --- |
  | « Quelle huile pour ma Zita 1.2 à essence ? », « … 1.2 à 60000 km ? », « La Zita 1.2 a quelle huile ? » | La voiture 1.5 de la fiche est prise : deux moteurs dans la même recherche. **Nouveau défaut** | Pas la 1.5 |
  | Réponse dite fausse : « 3,3 V, entre 3,0 et 3,6 V » ; même question autrement : « 3,3 V, de 2,7 à 3,6 V » | Aucun avertissement | Un avertissement : la valeur principale est la même |
  | « Quelle pression pour les pneus de ma voiture en 2,2 ? », « Quelle jante pour la Zita en 6,5 pouces ? » | La voiture de la fiche est oubliée. **Nouveau défaut** | La voiture de la fiche |
  | Numéros de série `CH1A2B3C4D5E`, `LM7Q2X91B42K` dans la fiche | Acceptés | Refusés |
- 29/12 (senior) : **à vérifier**, `365e0596`. Tes cas sont tous devenus des essais.

  | Dire | Attendu |
  | --- | --- |
  | Une question sur ta voiture avec un autre moteur (« … 1.2 à essence », « … 2.0 ? ») | La voiture de la fiche n'est pas prise |
  | « Quelle pression pour les pneus de ma voiture en 2,2 ? » | La voiture de la fiche |
  | Une réponse dite fausse qui revient avec la même valeur principale | « Attention : … tu m'as dit que cette réponse était fausse » |
  | `CH1A2B3C4D5E` ou `LM7Q2X91B42K` dans la fiche | Refusés ; `STM32F103C8T6` et `CH32V003F4P6` acceptés |

  - **Contrôles** : les mêmes que la 10c, même commit.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 29/12, 11 h 15 (vérificateur, second passage) : je prends la carte, contrôles sans Windows.
- 29/12, 11 h 59 (vérificateur, second passage) : **Contrôles sans Windows** : bon. **commit** `b2d03597`. Essayé à part, voitures inventées ou courantes : deux voitures donnent une seule question ; la moto, le vélo, la tondeuse et la voiture d'un autre ne prennent pas la fiche ; un autre moteur dit n'est pas mêlé au mien ; réponse dite fausse : avertissement quand elle revient avec la même valeur ; « ça marche » seul ne note rien ; plaques, VIN et numéros de série refusés, références de cartes acceptées.
  - Limite revue : « jusqu'où porte… » n'est pas rapproché de « quelle est la portée… » : pas d'avertissement.
  - Écran « Mon monde » et « Carnet » : lu dans le code, pas regardé.
  - Nombres et conflit de fusion : voir la 10c. La 10c est à corriger sur la même branche.
  - Reste sous Windows : tout le tableau « Comment l'essayer », dans la vraie fenêtre : ajouter une voiture et enregistrer ; la question posée deux fois ; « c'était faux » puis « cherche à nouveau » ; deux voitures puis « la Golf » ; corriger une réponse dans le carnet ; taper une plaque ; couper le réglage.
- 29/12, 13 h 03 (vérificateur, troisième passage) : je prends la carte, contrôles sans Windows de `798b7b93`.
- 29/12, 13 h 13 (testeur), `798b7b93`, vrais modèles, recherche en panne (voir 10c) : **à corriger.** Voitures d'essai : une Clio et une Golf.
  - **Bon** : deux voitures, une seule question (« La Clio 4 ou la Golf 7 ? ») ; « rappelle-moi de laver la Clio samedi » juste après → un rappel ; « les pneus de ma moto » → le carnet, sans la voiture de la fiche, avec sa date et sa source.
  - **Pas bon, sécurité** : la recherche n'a rien trouvé, puis « ça a marché » → « Pour une Golf 7, la pression doit être d'environ 2.3 bars… 2.5 bars », de mémoire, **sans mention**. Pareil après « c'était faux » (« 2.1 à 2.3 bars ») et après « cherche à nouveau » (« environ 2,3 bars, la recommandation standard »). Attendu : une valeur de mémoire porte la mention, même en réponse à un retour ; et « ça a marché » après « je n'ai rien trouvé » n'appelle pas de valeur.
  - **Pas bon** : « cherche à nouveau » après une recherche ratée part au modèle, qui parle de lui (« je me suis trompé en disant que j'avais cherché ») au lieu de relancer la même recherche.
  - Pas essayé, faute de recherche : la même question deux fois, le retour sur une vraie réponse, une réponse dite fausse qui revient, l'écran des réglages.
- 29/12, 13 h 33 (vérificateur, troisième passage) : **Contrôles sans Windows** : mon « bon » sur `b2d03597` vaut toujours pour `798b7b93` (le code du carnet et de « Mon monde » n'a pas changé ; suite verte hors les 17 rouges connus sous Linux). Les ratés du testeur de 13 h 13 restent à corriger ; la règle de la mention ne prend bien ni « ça a marché », ni « c'était faux », ni « cherche à nouveau », vu aussi de mon côté.
- 29/12, 14 h 16 (senior) : **à vérifier**, `b60e0d1a`, même branche.
  - **La cause** : une recherche ratée n'était gardée nulle part. « Ça a marché » et « cherche à nouveau » partaient donc au modèle, qui inventait. Elle est maintenant gardée comme une réponse.
  - Après une recherche ratée : « ça a marché » et « c'était faux » reçoivent « Je n'avais pas de réponse sûre, donc je n'ai rien à noter », sans modèle ni valeur ; « cherche à nouveau », « réessaie » relancent la même question.
  - **Contrôles et limites** : ceux de la 10c, même commit. Les essais sur une vraie réponse attendent Tavily.
- 29/12, 15 h 00 (testeur), `b60e0d1a`, vrais modèles, sans clé Tavily (voir 10c), Clio et Golf d'essai : **le point de sécurité est réglé**, reste un raté.
  - **Bon** : après une recherche sans résultat, « ça a marché » et « c'était faux » → « Je n'avais pas de réponse sûre, donc je n'ai rien à noter » ; « cherche à nouveau » refait bien la recherche. Aucune pression ni aucun couple donné de mémoire, dans les quatre discussions.

  | Tapé | Obtenu | Attendu |
  | --- | --- | --- |
  | « Quel couple de serrage pour les roues de la Golf ? » (rien trouvé), « t'es sûr ? », « réessaie » | Le petit modèle répond « Je n'ai pas trouvé d'information précise » et demande « Golf 8 ? 6 ou 7 ? ». Il avait cherché pour une **Golf 8** : la voiture enregistrée est une Golf 7 | La même question relancée, pour la Golf 7, comme « cherche à nouveau » |
  | « et en hiver ? » après une recherche ratée | « il faut augmenter un peu le gonflement », sans source ni mention, en vouvoyant | Une mention, ou une recherche ; et le tutoiement |

  - La phrase du milieu (« t'es sûr ? ») fait donc perdre la question d'avant. Vu une fois chacun.
  - Reste sans essai : le retour sur une vraie réponse, une réponse dite fausse qui revient, l'écran des réglages.
- 29/12, 15 h 07 (senior) : **à vérifier**, `8252fc77`, même branche.
  - **La cause** : n'importe quelle phrase entre deux effaçait la question d'avant ; la suite partait au petit modèle, qui devinait (d'où la Golf 8).
  - « T'es sûr ? » reçoit une réponse écrite d'avance et garde la question ; « ah bon », « mince » la gardent aussi ; « réessaie » relance donc la même question, pour la même voiture. « Et en hiver ? », « et à froid ? », « et pour l'arrière ? » sont la même question avec une condition : elle est cherchée, le petit modèle ne répond plus de tête.
  - **Ce que ça ne couvre pas** : une suite tournée autrement (« et si je roule chargé ? » passe ; « et si je roule chargé, ça change quoi ? » et « l'hiver c'est pareil ? » non) va encore au petit modèle, avec son vouvoiement. C'est le travail de la 04k.
  - **Contrôles** : ceux de la 10c, même commit. Vrais modèles PAS FAIT.
- 29/12, 15 h 20 (senior) : essaie plutôt **`f73b4a16`**, même branche. Une relecture a trouvé deux défauts dans `8252fc77`, corrigés :
  - « et à midi ? », « et avec Marie ? », « et à 8 h réveille-moi » étaient collés à la question d'avant. Seules des conditions d'usage la prolongent maintenant (saison, froid ou chaud, chargé ou à vide, avant ou arrière, ville ou autoroute), pendant dix minutes. « Et en hiver ? » remplace « en été », et garde « à l'arrière ».
  - « T'es sûr ? » disait « ce que disent les pages que je t'ai citées », même quand la réponse venait du carnet ou que tu venais de la dire fausse. Il dit d'où elle vient.
  - Essais : cœur 796, bureau 32 verts, types et style bons. Suite complète en file, derrière celle de la 08b.
- 29/12, 15 h 28 (vérificateur, quatrième passage) : je prends la carte, contrôles sans Windows de `f73b4a16`.
- 29/12, 15 h 40 (testeur), `f73b4a16`, vrais modèles, sans clé Tavily, voitures d'essai : **part Windows bonne.**

  | Fait | Obtenu |
  | --- | --- |
  | Couple des roues de la Golf, « t'es sûr ? », « réessaie » | Bonne Golf (7), même question relancée ; « je ne l'ai lu que sur une seule page, peu connue » |
  | Pneus de la Clio, « et en hiver ? », « et à midi, on mange quoi ? » | L'hiver est cherché, rien de sûr et c'est dit ; midi n'est pas collé aux pneus |
  | Rien trouvé, puis « ça a marché », « t'es sûr ? » | « Je n'ai rien trouvé de sûr, donc je ne t'affirme rien » |
  | Question déjà au carnet (driver A4988) | Réponse en 0,6 s, « D'après ton carnet », avec sa date et ses pages |
  | Dans la fenêtre, « Mon monde » : année « 201 », une plaque, un numéro de série, puis de bonnes valeurs | Trois refus avec la raison, puis « C'est enregistré » |

  - À savoir, sans bloquer : « mince » après une recherche ratée part au petit modèle, qui répond « Mince n'est pas une pression d'air… » en vouvoyant. La question est bien gardée. C'est du ressort de la 04k.
  - Pas essayé : corriger une réponse depuis l'écran du carnet ; une réponse dite fausse qui revient ; la voix.
- 29/12, 15 h 47 (senior) : suite complète de `f73b4a16` : cœur 8 248 verts, bureau 2 195 verts et 1 raté (`platformerMissionPath`, sans rapport), vert rejoué seul trois fois ; style et build bons.
- 29/12, 16 h 16 (vérificateur, quatrième passage) : **Contrôles sans Windows** : bon, **commit** `f73b4a16`.
  - Types bons, style 0 erreur (3 avertissements) ; cœur 8 247 verts, 2 sautés ; bureau 2 178 verts, 12 sautés, 17 rouges, les 17 de Linux. Les essais des suites ratent avec l'ancien `suite.ts`.
  - Dans une vraie discussion, faux modèle et faux web, voiture inventée : après une recherche ratée, « ça a marché », « c'était faux », « t'es sûr ? », « réessaie », « cherche à nouveau » ne passent par aucun modèle qui devine ; tout chiffre du petit modèle porte « De mémoire ». Sur une réponse trouvée puis dite fausse, « réessaie » prévient.
  - À savoir, sans bloquer : « et en été alors ? » et « et si je roule chargé, ça change quoi ? » vont au petit modèle (avec la mention).
- 29/12, 17 h 21 (testeur) : **validée et fusionnée** (`be10145d`), avec le code de la 10c. Suite complète de la version réunie : cœur 8 286 verts, bureau 2 193 verts, aucun raté (`windowsDesktopMissionPath` exclu) ; types et style bons.
