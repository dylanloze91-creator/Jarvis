# La surveillance qui agit — rapport du 2 décembre 2026

Branche `claude/surveillance-qui-agit`. Cahier : `docs/specs/surveillance-qui-agit.md`.
Écrit par Claude Code (agent Atelier). L'atelier 3D est en pause pendant cette mission.

**En une phrase** : la veille des impressions sait maintenant mettre en pause, te prévenir avec un lien pour décider, et annuler si tu ne réponds pas. C'est **coupé par défaut**, et **rien n'a été essayé sur la vraie imprimante** (elle est en réparation) : tout a été vérifié avec une fausse imprimante.

Rien n'a été installé sur le PC, rien n'a été publié, rien n'a été fusionné dans `claude/dev`. La Live, Jarvis Test, Ollama et la carte graphique n'ont pas été touchés.

## 1. Ce qui est fait

- **Les règles n'ont pas été réécrites.** Elles restent dans `packages/core/src/impression/surveillance.ts` (écrites le 19 novembre). J'ai ajouté à côté un seul fichier, `veilleAgit.ts`, qui fait le branchement : il lit l'imprimante, passe la lecture aux règles, fait les gestes qu'elles demandent, et relit pour vérifier.
- **La veille charge ces règles sous la forme d'un fichier unique**, `surveillance-veille.mjs`, fabriqué à partir du cœur par `npm run build:veille --workspace @jarvis/desktop`. Ce fichier est copié à côté de la veille par `veille-impressions.ps1 installer`. Un essai prouve qu'un seuil changé dans le cœur change bien le comportement de ce fichier.
- **Sans ce fichier, ou tant que tu n'as rien activé, la veille fait exactement comme avant** : elle regarde, elle n'envoie rien.
- **Ce qui déclenche un geste : seulement ce que dit Klipper.**
  - Une température (buse ou plateau) qui s'écarte de plus de 15° de sa consigne, une fois la consigne atteinte : un doute au bout de 1 min 30, une pause au bout de 3 minutes.
  - Une impression qui n'avance plus depuis 10 minutes : pause.
  - Klipper qui s'arrête lui-même sur une erreur : une alerte, aucun geste (il a déjà coupé ses chauffes).
  - Une imprimante qui ne répond plus : un doute, puis « va la voir » au bout de 2 minutes. Aucun geste.
  - Une pause faite par toi ou par Mainsail : Jarvis n'y touche pas.
- **La caméra et le modèle de vision ne déclenchent jamais rien.** La photo sert à te montrer l'imprimante sur la page.
- **Chaque geste est relu.** Jarvis ne dit « en pause, vérifié » ou « annulée, vérifié » qu'après l'avoir lu sur l'imprimante. Si la pause est envoyée mais que l'impression continue, il te dit « j'ai demandé la pause, mais l'impression continue ».
- **Reprendre n'est jamais automatique.** Il faut appuyer sur « Reprendre », puis sur « Oui, reprendre ».
- **Si la veille redémarre pendant une alerte**, elle reprend où elle en était : le lien reçu marche encore, et l'annulation part au bon moment.
- **Rythme** : une lecture toutes les 10 secondes pendant une impression, 30 secondes sinon. La photo de la base des yeux reste toutes les 10 minutes, plus une à chaque alerte.
- **ASA** : une longue montée du plateau à 100° ne déclenche rien ; une buse qui retombe de 250 à 225° donne le doute à 1 min 30 et la pause à 3 minutes (deux essais).

## 2. Comment l'activer

1. Sur le PC, dans le dossier du projet (branche `claude/surveillance-qui-agit`) : `powershell -ExecutionPolicy Bypass -File apps\desktop\scripts\veille-impressions.ps1 installer`. Ça refabrique le fichier des règles et réinstalle la veille. **Je ne l'ai pas fait : c'est à toi de le lancer quand tu le décides.**
2. Ouvre la page de la veille sur ton téléphone (la même adresse que le questionnaire) et ajoute `/surveillance` à la fin. Tu peux aussi passer par la page d'accueil de la veille : un lien « régler » y est ajouté.
3. La page dit exactement ce que Jarvis fera et ne fera jamais. Coche « J'active la surveillance qui agit », choisis le délai avant l'annulation (10 minutes proposées, de 5 à 60), et « Enregistrer ».

Pour couper : décoche la case sur la même page. Ou `veille-impressions.ps1 pause`, qui coupe toute la veille. `veille-impressions.ps1 statut` dit si la surveillance est activée.

## 3. Ce que tu verras sur ton téléphone

- **Un doute** (par exemple la buse à 225° au lieu de 250° depuis 1 min 30) : une notification normale, sans lien. Rien n'est fait.
- **Une pause** : une notification en priorité haute. Elle dit la raison et « Impression en pause, vérifié ». En touchant la notification, tu arrives sur la page de décision.
- **La page de décision** montre : la raison, la photo prise au moment de l'alerte, l'état relu sur l'imprimante (pourcentage, températures), le temps avant l'annulation, et trois boutons :
  - **Laisser en pause** : Jarvis n'annulera pas.
  - **Annuler l'impression**.
  - **Reprendre**, puis **Oui, reprendre**.
  Après ton geste, la page affiche ce qui a été relu sur l'imprimante.
- **Sans réponse au bout du délai** : Jarvis annule, vérifie, et t'envoie « Impression annulée, vérifié ».
- Les notifications ne contiennent **jamais le nom du fichier** d'impression.
- Les points 25, 50 et 75 % ne sont pas envoyés, sauf si tu coches la case sur la page d'activation. La notification de fin et le questionnaire ne changent pas.

## 4. L'essai en vrai, à faire quand l'imprimante remarchera

**Attention : l'essai écrit dans le cahier ne marchera pas tel quel.** Le cahier propose de baisser la consigne de la buse de 30° depuis Mainsail. Mais les règles comparent la température à la consigne : si tu baisses la consigne, la buse rejoint la nouvelle consigne, et il n'y a plus d'écart. Jarvis ne fera rien, et c'est normal (un essai le vérifie). Je n'ai pas changé les règles.

À la place, j'ai ajouté un **mode essai** (prévu par le cahier d'origine) : pendant 30 minutes au plus, la veille fait comme si la buse était 30° sous sa consigne. La vraie température ne change pas. Ce mode ne peut mener qu'à une pause ou à une annulation.

L'essai :

1. Réinstalle la veille (§ 2, étape 1) et active la surveillance avec un délai de 5 minutes.
2. Lance une petite pièce de test. Attends que la première couche soit commencée.
3. Sur le PC : `powershell -ExecutionPolicy Bypass -File C:\dev\jarvis-data\yeux\veille\veille-impressions.ps1 essai`.
4. Tu dois voir : une notification de doute vers 1 min 30 ; la pause sur l'imprimante vers 3 minutes ; juste après, la notification « Impression en pause, vérifié ».
5. Ouvre le lien. Vérifie la photo et l'état. Appuie sur « Reprendre » puis « Oui, reprendre » : l'impression doit repartir, et la page doit dire « Impression reprise, vérifié ».
6. Lance `fin-essai` (sinon l'essai recommence tout seul tant que les 30 minutes ne sont pas passées).
7. **Une autre fois**, refais les étapes 2 à 4 et ne touche à rien : au bout de 5 minutes, l'impression doit être annulée, et tu dois recevoir « Impression annulée, vérifié ». Le lien d'avant doit alors dire « Ce lien ne sert plus ».
8. Une troisième fois si tu veux : « Laisser en pause », puis attends plus de 5 minutes. Rien ne doit être annulé.

À surveiller pendant l'essai, parce que je n'ai pas pu le voir :
- **Klipper coupe souvent ses chauffes tout seul après un temps de pause** (réglage `idle_timeout`, souvent 10 minutes). Si tu laisses en pause longtemps, il faudra rechauffer avant de reprendre. C'est Klipper, pas Jarvis.
- La caméra : si la page dit « Pas de photo », la caméra n'a pas répondu à ce moment-là.
- Les notifications sur l'iPhone : la priorité haute doit sonner.

## 5. Mes choix, à valider ou à changer

- **La photo n'est pas envoyée dans la notification.** Le cahier dit « la photo si possible ». L'envoyer voudrait dire déposer une photo de chez toi sur le serveur de notifications, qui est à l'extérieur. Je l'ai donc mise seulement sur la page de décision, servie par ton PC. Dis-moi si tu préfères l'avoir aussi dans la notification.
- **La caméra « noire ou figée » n'est pas surveillée.** Il faudrait une photo toutes les 30 secondes au lieu de 10 minutes. La règle existe dans le cœur ; elle n'est pas branchée.
- **Le lien de décision passe par le service de notifications**, donc ce service le voit. Il ne marche que sur ton réseau privé (Tailscale), et seulement le temps de l'alerte. Sur le PC, seule une empreinte du jeton est gardée, jamais le jeton.
- **La coupure de la prise** est écrite et essayée avec une fausse prise, mais elle reste éteinte et invisible tant qu'il n'y a pas de fichier `prise.json` dans le dossier de la veille. Tu n'as pas de prise : rien à faire.
- « Annuler » sur la page se fait en un seul appui (le cahier ne demande deux temps que pour « Reprendre »).

## 6. Ce qui n'est pas fait

- **Aucun essai en vrai.** Ni sur l'imprimante, ni sur l'iPhone, ni avec le vrai service de notifications.
- **Le script d'installation n'a pas été lancé.** J'ai seulement vérifié qu'il n'a pas d'erreur de syntaxe.
- La surveillance sur le Raspberry Pi de l'imprimante (pour qu'elle marche PC éteint) : pas faite, voir § 7.
- Rien dans l'application Jarvis : ni réglage, ni phrase à dire. Tout passe par la veille et ses pages.

## 7. Plus tard : la surveillance sur le Raspberry Pi

Le fichier `surveillance-veille.mjs` n'a besoin que de Node (version 20 ou plus), sans rien d'autre. Pour le faire tourner sur le Pi de l'imprimante, il faudrait :
- installer Node sur le Pi ;
- écrire un petit lanceur (la partie « surveillance » de la veille, sans le questionnaire ni le modèle de vision), qui lit Moonraker en local ;
- un service qui le lance au démarrage du Pi ;
- Tailscale sur le Pi, pour que la page de décision soit joignable depuis le téléphone ;
- décider où vivent les réglages, et s'assurer que le PC et le Pi ne surveillent pas tous les deux en même temps (sinon deux pauses, deux annulations).

## 8. Les essais

- Cœur, `packages/core/src/impression/veilleAgit.test.ts` : 38 essais, avec un faux Moonraker qui compte les requêtes. Tous les cas du § 4 du cahier y sont.
- Bout en bout, `apps/desktop/scripts/veille-surveillance.test.ts` : 7 essais. La vraie veille est lancée, avec le vrai fichier des règles, contre un faux Moonraker sur le PC (vraies requêtes HTTP). Surveillance coupée : aucun envoi. Activée : l'annulation part vraiment, la page de décision refuse un mauvais jeton, un autre hôte, une autre origine.
- Ces essais ont trouvé un défaut, corrigé : la notification « Impression annulée, vérifié » portait encore un lien, alors que l'alerte était finie.

- Contrôles complets du projet : types et style sans erreur ; 5 021 essais réussis, 9 ignorés (les mêmes qu'avant), aucun raté. La construction de l'application passe. Une chose sans rapport avec ce travail : dans cette copie du projet, le téléchargement d'une voix Piper échoue (le fichier reçu n'a pas l'empreinte attendue), ce qui arrête `npm run build` avant la construction ; j'ai donc construit le cœur et l'application directement.

Je n'ai pas utilisé le simulateur d'images (`simulateur.testkit.ts`) : il fabrique des photos pour la vision, et la vision ne déclenche plus rien.

## 9. Fichiers

- Nouveaux : `packages/core/src/impression/veilleAgit.ts` et son essai ; `apps/desktop/scripts/build-veille.mjs` ; `apps/desktop/scripts/veille-surveillance.test.ts` ; ce rapport.
- Modifiés : `apps/desktop/scripts/observer-impressions.mjs` (branchement, en-tête mis à jour) ; `apps/desktop/scripts/veille-impressions.ps1` (copie du fichier des règles, statut, `essai`, `fin-essai`, en-tête) ; `apps/desktop/package.json` (script `build:veille`) ; `.gitignore` ; `CLAUDE.md` ; `AGENTS-COORDINATION.md`.
- Non modifiés : les règles (`surveillance.ts`), le client de l'imprimante (`printerWatch.ts`), l'application Jarvis.
