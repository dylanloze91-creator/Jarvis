# L'assistant qui sait — cahier des charges

Écrit par Claude (le chat, chef d'équipe) le 29 novembre 2026, après une discussion avec l'utilisateur. Le dépôt est public : ce cahier ne contient ni phrase de l'utilisateur, ni véhicule, ni matériel à lui, ni chemin personnel.

**Pour Jarvis Test seulement.** Rien de ce chantier n'entre dans la Live.

## 0. Le but, en une phrase

L'utilisateur pose une question sur un sujet qu'il ne connaît pas. Jarvis **répond juste, court, en disant d'où il le sait et à quel point il en est sûr**, sans que l'utilisateur ait besoin d'apprendre le sujet. Ce n'est pas un professeur : pas de leçon, pas de questions à l'utilisateur.

Sujets visés d'abord :
- l'électricité et l'électronique d'une voiture (fusibles, relais, pourquoi une fonction ne marche plus) ;
- l'électronique (ce que fait un composant, pourquoi un montage marche ou pas) ;
- la robotique (moteur, couple, charge portée) ;
- les machines de bureau et d'atelier : ce qui existe, ce qui sort, combien ça coûte ;
- le code de Jarvis lui-même, expliqué avec une image du quotidien.

### Décisions de l'utilisateur (29 novembre)

1. **Un Jarvis qui sait, c'est un Jarvis qui cherche bien**, et qui connaît le monde de l'utilisateur.
2. **Claude ne sert qu'en dernier recours.** S'il était appelé à chaque question, Jarvis ne serait qu'une façade pour Claude : utile, mais coûteux, et ce n'est pas le but.
3. **Un chantier à la fois.** Celui-ci passe devant, et l'ordre de la feuille de route a été changé en conséquence (§ 0 de `FEUILLE-DE-ROUTE.md`).

## 1. Le principe qui décide de tout

**Bien chercher, c'est du code, pas le modèle.** Le petit modèle local choisit mal où chercher et quoi croire, et il invente avec aplomb. Donc des règles écrites font le travail :
- ajouter le contexte de l'utilisateur à la requête ;
- lancer plusieurs requêtes et lire les pages ;
- classer les sources ;
- vérifier chaque fait dans le texte de la page ;
- compter les sources d'accord.

Le modèle ne fait que **deux choses** :
1. **Proposer** une réponse à partir d'une page, avec la phrase exacte qui la prouve. Jarvis retrouve cette phrase dans le texte lu, sinon la proposition est jetée.
2. **Rédiger** la réponse finale, courte, à partir des faits retenus.

C'est le schéma déjà écrit pour l'atelier (`packages/core/src/atelier/rechercheCotes.ts`, `apps/desktop/src/main/atelier/chercherCotes.ts`). **Lis-les d'abord**, et généralise-les au lieu d'écrire une seconde recherche à côté. Si une partie commune en sort (lecture des pages, vérification d'un extrait, sites d'accord), l'atelier doit s'en servir aussi, avec ses tests verts sans changement d'attente.

## 2. Ce qu'on construit (tout est faisable sans le PC de l'utilisateur)

### 2.1 La fiche « mon monde »

Ce que Jarvis doit savoir de l'utilisateur pour bien chercher. L'utilisateur la remplit lui-même dans Réglages → Moi → « Mon monde ».

- **Rubriques** :
  - **véhicules** : marque, modèle, année, motorisation, et une note libre ;
  - **machines** : imprimante 3D, traceur de découpe, autres ;
  - **matériel électronique** : cartes, composants qu'il a ;
  - **projets** ;
  - **métier** ;
  - **sujets à suivre**, pour la veille (§ 2.8).
- **Où elle est rangée** : `userData/mon-monde.json`, écrit par `writeStateFile` (`main/safeFile.ts`), **hors de `settings.json`**. Elle va dans la sauvegarde et apparaît dans « Ce que Jarvis sait de moi », où on peut l'exporter et l'effacer.
- **Ce qui n'y entre jamais** : numéro de série, plaque d'immatriculation, numéro VIN. La fiche refuse ces champs : aucun n'est utile à une recherche.
- **Choisir le bon élément** : une règle, sans modèle (`choisirElement`), reconnaît de quoi parle la question.
  - Exemples : « ma voiture », « la clio », « mon imprimante », le nom d'un projet.
  - S'il y a deux véhicules et que la phrase ne dit pas lequel, Jarvis demande « La Clio ou la Golf ? ». C'est la seule question qu'il pose.

### 2.2 Le carnet de réponses

Chaque réponse trouvée est retenue, pour répondre tout de suite la fois suivante.

- **Une entrée contient** :
  - la question, sous une forme normalisée ;
  - la réponse courte ;
  - les sources (adresse, titre, type) ;
  - le niveau de la meilleure source (§ 2.3) et la confiance (`sur`, `probable`, `pas-sur`) ;
  - l'élément de la fiche concerné ;
  - la date ;
  - le retour de l'utilisateur : `marche`, `faux` ou aucun.
- **Où il est rangé** : `userData/carnet-savoir.json` (même écriture sûre). Si la mémoire existante (`knowledge.ts`) convient mieux, prends-la, mais avec une section à part, jamais mêlée aux conversations.
- **Avant toute recherche**, Jarvis consulte le carnet.
  - Une entrée marquée `marche` pour le même élément donne une réponse immédiate : « D'après ton carnet, vérifié le … : … ».
  - Une entrée sans retour, de moins de 6 mois, est donnée en disant qu'elle vient du carnet et quelle est sa confiance.
  - Au-delà, ou pour un prix ou une nouveauté (la date compte), Jarvis recherche à nouveau.
- **Boutons sous la réponse** : « Ça a marché » et « C'était faux ».
  - « C'était faux » : l'entrée n'est plus jamais donnée et le raté va au carnet des ratés (`main/carnet/`).
  - Ce retour est la partie « l'utilisateur apprend à Jarvis » : sa confirmation devient la source la plus sûre sur ses propres affaires.
- **Réglages → Moi → « Carnet »** : voir, corriger, supprimer, exporter.

### 2.3 Les sources, de la plus sûre à la moins sûre

Une table en code (`niveauSource`), testée, rangée par domaine :

1. `document` : manuel ou fiche technique que l'utilisateur a ajouté (§ 2.5).
2. `officiel` : site du constructeur ou du fabricant du composant (fiches techniques). Exemples : sites de fabricants de puces, de cartes et de modules connus, constructeurs automobiles, fabricants des machines.
3. `mesure` : une mesure dite par l'utilisateur dans la discussion (« j'ai 0,25 V »), notée comme telle.
4. `specialise` : site spécialisé reconnu (électronique, automobile, impression 3D).
5. `forum` : forum ou site de questions et réponses.
6. `site` : tout le reste.
7. `ia` : réponse de Claude (§ 2.6), jamais au-dessus d'un `forum` pour un fait.

**La confiance, calculée par du code, pas par le modèle :**
- `sur` : un `document` ou un `officiel` dont l'extrait est vérifié ; ou deux domaines différents, d'accord, de niveau `specialise` au moins.
- `probable` : une seule source `specialise`, ou deux `forum` d'accord.
- `pas-sur` : un seul `forum` ou `site`, ou seulement `ia`.
- **Désaccord** (deux sources vérifiées qui disent autre chose) : Jarvis le dit, avec les deux réponses et celle qu'il croit, en donnant la raison (le meilleur niveau).

**Être d'accord** veut dire même valeur après normalisation :
- même nombre et même unité : « 15 A » = « 15 ampères », « 5 V » = « 5 volts », « 2,5 mm² » = « 2.5 mm2 » ;
- même repère : « F23 » = « fusible 23 » ;
- même nom de pièce, après mise en minuscules et retrait des accents.

Le texte libre ne se compare pas : sans valeur comparable, la confiance plafonne à `probable`.

### 2.4 La recherche

Le cœur pur va dans `packages/core/src/savoir/`, sans Electron. Les appels réseau passent par le processus principal, avec les mêmes gardes que `fetch_page` (`urlSafety.ts`).

1. **Reconnaître une question de savoir**, par des règles (`estQuestionSavoir`) :
   - « comment marche… », « pourquoi… ne marche plus », « quel fusible », « à quoi sert », « quelle tension », « quel couple », « combien coûte », « est-ce que ça existe », « quelle différence entre » ;
   - jamais l'horloge, la bourse, Spotify, Google, les ordres au PC, l'atelier, les yeux, ni une question d'actualité déjà prise par `currentInfo.ts` (sauf la veille, § 2.8).
2. **Ajouter le contexte** de la fiche : « fusible clim » + véhicule → « Renault Clio IV 2016 1.5 dCi fusible climatisation ».
3. **Plusieurs requêtes par règles**, de la plus utile à la moins utile (`requetesSavoir`), 4 au plus :
   - **voiture** : en français, avec « boîte à fusibles », « schéma », « manuel », « forum », selon la question ;
   - **électronique et robotique** : en anglais (« datasheet », « pinout », « specifications »), puis en français.
4. **Lire 3 à 5 pages**, en commençant par les meilleurs niveaux, PDF compris. La lecture de PDF existe déjà (`extractPdfText`, `atelier/pdfTexte.ts`).
5. **Le modèle propose**, page par page : `{ reponse, valeur?, unite?, extrait }`.
   - **Jarvis vérifie** que l'extrait est dans le texte lu et que la valeur est dans l'extrait (comme `verifierLectureCote`). Sinon, la proposition est jetée, jamais devinée.
   - **Le travail doit pouvoir se faire sans modèle** pour les valeurs simples. Un test le vérifie avec un faux modèle qui ne répond rien : la réponse est alors « je n'ai pas pu lire les pages », jamais inventée.
6. **Confiance et désaccords** : selon le § 2.3.
7. **Réponse courte**, rédigée par le modèle à partir des seuls faits retenus. Le code vérifie que la valeur citée y est bien, sinon il donne un gabarit fixe.
   - À l'oral : deux phrases au plus.
   - À l'écrit : la réponse, puis « Sûr », « Probable » ou « Pas sûr », puis la source principale. Les autres sources vont sous la réponse, comme les citations de la 0.4.21 (retirées de la synthèse vocale).
8. **« Pourquoi ? » ou « Explique-moi »** juste après : une explication avec une image du quotidien, toujours à partir des mêmes sources.
9. **Rien trouvé** : Jarvis le dit (« Je n'ai rien trouvé de sûr là-dessus »), propose le renfort (§ 2.6) et ne répond jamais de mémoire.

**Sujets dangereux** (`sujetDangereux`, liste testée) : airbag, haute tension d'une voiture hybride ou électrique, 230 V et tableau électrique, batteries au lithium, freins, carburant, gaz, levage d'un véhicule.
- Toujours une phrase d'avertissement.
- Jamais `sur` sans une source `document` ou `officiel`.

### 2.5 Ajouter un document

Un manuel de voiture ou une fiche technique devient la meilleure source sur son sujet.
- **Comment** : un PDF déposé dans la discussion, ou un dossier choisi dans Réglages → Moi → « Mon monde » → « Documents ».
- **Rattachement** : le document est lié à un élément de la fiche, et l'utilisateur le choisit dans une liste.
- **Lecture** : il est lu et découpé, puis cherché **avant Internet** pour cet élément.
- **Confirmation** : l'indexation garde sa carte (`forceConfirm`, comme `index_jarvis_folder`).
- **Où il est rangé** : les fichiers restent dans `userData/savoir/documents/`, jamais dans le dépôt.

### 2.6 Claude en renfort, rarement

Reprends `packages/core/src/developer/renfort/renfort.ts` (branche `claude/developpeur-facile-etape3` : regarde si elle est déjà fusionnée dans `claude/dev`, sinon travaille par-dessus sans la recopier). Ne refais ni la table des prix, ni l'estimation, ni le plafond, ni le coffre.

- **Quand Jarvis le propose** (les seuls cas) :
  - rien trouvé ;
  - désaccord sur un sujet dangereux ou une dépense ;
  - l'utilisateur dit « demande à Claude ».
  Jamais pour une question à laquelle le carnet répond.
- **La carte** : pourquoi, quel modèle (Haiku d'abord, Sonnet pour un raisonnement), combien ça coûte environ, ce qui est déjà dépensé ce mois-ci.
  - Plafond du savoir : **1 € par mois par défaut**, à part de celui des applis, réglable.
  - Sans clé : la phrase qui dit où la mettre.
  - Jamais depuis l'enceinte.
- **Ce qui part chez Claude** : la question, l'élément de la fiche concerné (sans rien d'identifiant) et les extraits lus. Rien d'autre.
- **Sa réponse** : rangée au niveau `ia`, marquée « écrite par Claude », **jamais dans un jeu d'entraînement** (`RENFORT_EVIDENCE_LIMIT`, `isClaudeModel`).
- **Compteur visible** dans Réglages → Moi : « Ce mois-ci, Claude a été appelé N fois sur M questions (X €) ». L'utilisateur doit pouvoir voir si ça dérape.

### 2.7 Les calculs exacts, sans modèle

Comme `solveArithmetic` : une phrase qui n'est qu'un calcul de ce genre est résolue par du code. La réponse donne la formule en une ligne et le résultat arrondi utilement.

| Calcul | Formule ou méthode |
| --- | --- |
| Loi d'Ohm | U = R × I, dans les trois sens |
| Puissance | P = U × I, P = R × I² |
| Résistance d'une LED | (U alimentation − U LED) / I, puis la valeur normalisée E12 au-dessus |
| Pont diviseur | — |
| Autonomie d'une batterie | mAh / mA, avec une marge de 20 % dite |
| Couple d'un moteur pour une charge | couple = masse × g × rayon de roue, avec une pente et un coefficient de roulement dits |
| Conversions | kg·cm ↔ N·m, mAh ↔ Wh, AWG ↔ mm², pouces ↔ mm, °C ↔ °F |

**Une valeur qui manque** : Jarvis la demande (« Quelle tension d'alimentation ? »). Il ne la devine jamais.

**Erreurs évitées** : unité ambiguë = question ; résultat absurde (résistance négative) = phrase d'erreur.

**Dans un tour de savoir** : quand un fait trouvé alimente un calcul (le courant d'une fiche technique, par exemple), le calcul est fait par ce code, pas par le modèle.

### 2.8 La veille, seulement si tout le reste est fini

- **Quoi** : une fois par semaine (jour et heure réglables), Jarvis cherche les nouveautés et les prix sur les « sujets à suivre » de la fiche.
- **Où ça arrive** : un court résumé par la notification déjà en place (ntfy, sujet privé jamais écrit dans le dépôt), et le détail dans la discussion.
- **Le prix** : toujours avec sa source et sa date.
- **Le bruit** : 5 nouveautés au plus, et rien d'envoyé s'il n'y a rien de neuf (on compare avec la semaine d'avant).
- **Réglage** : facultatif et coupé par défaut.

## 3. Branchement

- **Réglage** `savoir` facultatif (`{ enabled, claudeCapPerMonthEur?, veille? }`), **sans défaut Zod** (`parseSettings({})` ne gagne aucune clé).
  - Actif seulement dans l'édition Test (`edition.ts`) et si `enabled`.
  - Absent ou coupé : le chat, les équipes et les prompts sont ceux d'avant.
- **Avec le chef d'orchestre** : une équipe `savoir` (ou un mode de l'équipe `web`, à toi de choisir en le justifiant dans le rapport), atteinte par une règle express (`estQuestionSavoir`) avant la recherche d'actualité. Le trieur ne la connaît pas : la règle express suffit.
- **Sans le chef d'orchestre** : rien ne change (`chat-unchanged.test.ts` vert sans régénération).
- **Téléphone et enceinte** : même chemin. À l'enceinte, la réponse est courte, et les boutons « Ça a marché » / « C'était faux » se retrouvent sur le PC et le téléphone.
- **Cap « chef de projet »** (`docs/specs/chef-de-projet.md`, § 5) : `chercherSavoir(question, élément?)` est une fonction appelable par un projet. Elle a des entrées et sorties typées et un résultat honnête : faits, sources, confiance, ce qui n'a pas été trouvé.

## 4. Ce qui ne change pas

- Le chat sans orchestre ; aucun `__golden__` régénéré (`chat-unchanged`, `ollama-unchanged`, `orchestra-session`, `machineProfile`, `profiles/jarvis`).
- La Live : rien de ce chantier n'y va.
- Aucune dépendance native. Une dépendance npm nouvelle seulement si elle est vraiment nécessaire, avec sa licence notée dans le rapport.
- Rien de l'utilisateur dans le dépôt : ni fiche, ni carnet, ni documents, ni question réelle.
- Les tests n'utilisent que des pages et des questions inventées, marquées comme telles.
- Aucune réponse de Claude ni de Cursor dans un jeu d'entraînement.
- Le Tool Manager reste le seul passage vers le système. L'indexation garde sa carte.

## 5. Tests (sans le PC, sans réseau)

Un faux fournisseur de recherche et de fausses pages fixes (HTML et PDF), écrits pour les tests :

- **Accord** :
  - deux sites `specialise` d'accord sur « 15 A » → `sur` ;
  - un seul `forum` → `pas-sur` ;
  - un `officiel` contre un `forum` en désaccord → les deux réponses dites, celle de l'officiel retenue.
- **Vérification** :
  - extrait absent de la page → jeté ;
  - valeur absente de l'extrait → jetée ;
  - faux modèle muet → « je n'ai pas pu lire les pages ».
- **Contexte** :
  - le véhicule de la fiche est ajouté à la requête ;
  - deux véhicules sans précision → une seule question ;
  - champs interdits (plaque, VIN, numéro de série) refusés.
- **Carnet** :
  - entrée `marche` donnée sans recherche ;
  - entrée `faux` jamais redonnée et envoyée au carnet des ratés ;
  - prix ancien → nouvelle recherche.
- **Sujets dangereux** : avertissement présent, jamais `sur` sans `officiel` ou `document`.
- **Calculs** : chaque formule, valeur manquante → question, unité ambiguë → question, conversions dans les deux sens.
- **Renfort** :
  - proposé seulement dans les trois cas ;
  - plafond du mois respecté ;
  - rien depuis l'enceinte ;
  - réponse marquée `ia` et exclue de l'entraînement.
- **Routage** :
  - les questions de savoir vont au savoir ;
  - l'horloge, la bourse, Spotify, l'atelier, l'actualité et les ordres au PC n'y vont jamais (liste d'au moins 40 phrases inventées de chaque côté).
- **Réglages** : `parseSettings({})` sans nouvelle clé ; réglage coupé = comportement d'avant ; édition Live = rien.

## 6. Livrables

- La branche `claude/assistant-qui-sait`, partie de `claude/dev`. Tu t'inscris dans `AGENTS-COORDINATION.md` (fichiers réservés), et tu commites et pousses souvent.
- `npm run typecheck`, `npm run lint` et `npm test` verts. Les échecs attendus sans SDK .NET sont dits tels quels.
- Le rapport `rapports/2026-11-29-assistant-qui-sait.md`, en français simple :
  - ce qui est fait et ce qui ne l'est pas ;
  - les choix que tu as faits et pourquoi ;
  - **la liste des essais à faire sur le PC** : 20 questions types par sujet, à poser à la voix et à l'écrit ; ce qu'il faut regarder ; comment remplir la fiche.
- Une section courte dans `CLAUDE.md`, à la suite des autres, sur le modèle des sections existantes.
- **Ne pas fusionner dans `claude/dev`** : l'agent Corrections s'en charge. Ne pas publier.
- Terminer par le « RAPPORT DE VÉRIFICATION » de `.cursor/rules/verification.mdc`, avec « Testé en vrai (à la voix, sur le PC) : PAS FAIT ».
