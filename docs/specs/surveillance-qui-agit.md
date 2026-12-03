# La surveillance qui agit — cahier des charges

Écrit par Claude (le chat, chef d'équipe) le 2 décembre 2026. Le dépôt est public : ni sujet de notification, ni adresse du tailnet, ni nom de fichier d'impression de l'utilisateur dans ce cahier, le code ou les essais.

## 0. Le but

L'utilisateur, le 27 novembre : les notifications de fin d'impression, c'est bien, mais Jarvis doit **aller plus loin que de simples notifications**. Et le 16 novembre : il veut un Jarvis qui annule tout seul une impression qui part en vrille.

Aujourd'hui, la veille prévient, mais elle ne fait rien. Demain, elle doit :
- **mettre en pause** quand un problème est sûr ;
- **prévenir sur le téléphone avec un lien qui permet de décider d'un geste** ;
- **annuler** si l'utilisateur ne répond pas dans le délai qu'il a choisi.

## 1. Ce qui existe déjà (lis-le avant d'écrire une ligne)

- **Le cerveau**, pur, avec ses essais (19 novembre), sans jamais avoir été branché :
  - `packages/core/src/impression/surveillance.ts` : `stepSurveillance`, `answerSurveillance`, `SURVEILLANCE_LIMITS`. On y trouve la pause, l'annulation au bout du délai, la coupure de la prise en dernier, chaque geste vérifié à la lecture suivante, les points 25/50/75 % et le bilan de fin.
  - `printerWatch.ts` : le client Moonraker (`read`, `pause`, `cancel`, `snapshot`).
  - `shelly.ts` : la prise.
  - `pannes.ts` : le catalogue des pannes.
  - `simulateur.testkit.ts` : la fausse imprimante.
  - Le cahier d'origine : `docs/specs/imprimante-surveillance.md`, surtout les § 3.2 à 3.4. **Il reste la règle**, sauf là où le présent cahier le change.
- **La veille** : `apps/desktop/scripts/observer-impressions.mjs`, installée par `veille-impressions.ps1`, lancée au démarrage de Windows.
  - Aujourd'hui, elle ne fait que lire (GET).
  - Elle prend une photo toutes les 10 minutes.
  - En fin d'impression, elle envoie une notification ntfy (`veille\notification.json`, hors dépôt) et sert le questionnaire sur `127.0.0.1:53190`, que Tailscale publie pour le téléphone (`hoteAccepte`).
  - Elle tient la réservation de la carte graphique (`gpu.json`).

## 2. Les décisions

### 2.1 Où ça tourne : dans la veille

L'utilisateur est rarement devant le PC, et Jarvis n'est pas toujours ouvert. La veille, elle, démarre avec Windows. **La surveillance qui agit tourne donc dans la veille**, pas dans l'application.

- Le cerveau reste le code de `packages/core/src/impression/`. **Ne pas réécrire les règles dans le script.**
- La veille tourne depuis une copie : `veille-impressions.ps1 installer` copie le script dans `C:\dev\jarvis-data\yeux\veille`, pour qu'un changement de branche ne la touche pas. Il faut donc un **fichier autonome**, fabriqué à partir du cœur, copié avec le script. Par exemple, un paquet `surveillance-veille.mjs` construit par esbuild (déjà présent dans les outils du projet) avec un script npm `build:veille` ; l'installateur le fabrique s'il manque. Si tu choisis une autre façon de faire, explique-la dans le rapport. La seule exigence : une seule source pour les règles.
- **Plus tard, pas maintenant** : faire tourner la surveillance sur le Raspberry Pi de l'imprimante, pour qu'elle marche même PC éteint. Note dans le rapport ce que ça demanderait.

### 2.2 Les signaux : Klipper seulement

Les gestes ne partent que de ce que dit l'imprimante, tels que le cœur les lit déjà :
- Klipper en erreur ;
- température qui s'écarte de la consigne une fois celle-ci atteinte ;
- avancement bloqué ;
- pause inattendue ;
- imprimante injoignable.

**La vision ne déclenche jamais de geste.** Le modèle de vision a eu 0 bonne réponse sur 97 à l'examen. Le champ `vision` de l'observation reste vide. La photo sert seulement à illustrer la notification et à nourrir la base des yeux, comme aujourd'hui. La règle « caméra noire ou figée = un doute, jamais un geste » reste.

### 2.3 Les gestes

1. **Doute** : une phrase dans le journal, et une notification **seulement** si le doute dure (règles du cœur). Jamais de geste.
2. **Problème confirmé** : **pause** (`POST /printer/print/pause`), relue à la lecture suivante, puis notification « priorité haute » : la raison en une phrase, la photo si possible, et le lien de décision (§ 2.4).
3. **Sans réponse au bout du délai** (10 minutes proposées, réglable de 5 à 60) : **annulation**, relue, puis notification « Impression annulée, vérifié ». C'est le souhait de l'utilisateur ; il le choisit à l'activation (§ 2.5).
4. **Reprendre** n'est **jamais** automatique. Ça passe seulement par la page de décision, en deux temps (bouton, puis « oui, reprendre »).
5. **Coupure de la prise** : seulement si une prise Shelly est configurée et que l'option « coupure de secours » est cochée (règles du § 3.4 du cahier d'origine). Sans prise, cette partie reste éteinte et invisible.
6. **Jamais** de lancement, de chauffe, ni d'envoi de G-code, sauf `EXCLUDE_OBJECT`, que cette mission n'utilise pas (il dépend de la vision).

### 2.4 La page de décision (le téléphone)

- **iOS d'abord.** Les boutons d'action dans la notification ntfy ne sont pas fiables sur l'appli iPhone. La notification porte donc un **lien** (en-tête `Click`) vers une page servie par la veille, sur le même serveur que le questionnaire, à l'adresse `/decision`.
- **Le contenu de la page** :
  - la raison ;
  - la photo ;
  - l'état (pourcentage, températures) ;
  - le temps avant l'annulation automatique ;
  - trois boutons : **« Laisser en pause »** (`answerSurveillance` → `garder`), **« Annuler l'impression »** (`annuler`) et **« Reprendre »** (deux temps).
  - Après un geste, la page affiche ce qui a été **constaté** à la relecture, jamais seulement ce qui a été envoyé.
- **Sécurité** :
  - tailnet seulement (`hoteAccepte`) ;
  - pour chaque alerte, un jeton aléatoire d'au moins 128 bits, valable le temps de l'alerte ; un jeton faux ou périmé est refusé ;
  - gestes en POST seulement, avec origine vérifiée ;
  - rien de tout cela dans le dépôt ni dans un journal en clair.
- **Le texte de la notification** : la raison et le lien, **sans le nom du fichier d'impression** (même règle qu'aujourd'hui).

### 2.5 L'activation

- **Coupée par défaut.** Coupée, la veille ne fait que des GET, exactement comme aujourd'hui. Un essai doit le prouver : aucun POST vers la fausse imprimante.
- **Pour l'activer** : une page `/surveillance` sur le même serveur, qui joue le rôle de la carte de confirmation. Elle dit exactement ce que fera la surveillance :
  - pause sur un problème sûr ;
  - annulation au bout de N minutes sans réponse ;
  - jamais de reprise ni de chauffe toute seule.
  L'utilisateur choisit le délai et coche. Le réglage va dans `veille\surveillance.json`, hors dépôt, écrit de façon sûre (fichier temporaire puis renommage).
- **Pour couper** : sur la même page, ou avec `veille-impressions.ps1 pause` (qui coupe déjà toute la veille).
- **Commentaires** : l'en-tête du script et celui du `.ps1` disent aujourd'hui « lecture seule » ; mets-les à jour pour dire exactement ce qui change et quand.

### 2.6 Le rythme

- Pendant une impression : lecture de Klipper **toutes les 10 secondes** (cahier d'origine).
- Hors impression : 30 secondes, comme aujourd'hui.
- La photo de la base des yeux reste toutes les 10 minutes. À chaque alerte, une photo en plus.

### 2.7 L'ASA et le changement de tête

L'utilisateur change son extrudeur et son kit de chauffe pour imprimer de l'ASA : environ 250 °C pour la buse et 100 °C pour le plateau. Les règles du cœur comparent à la **consigne**, pas à une valeur fixe, donc elles conviennent. Il faut quand même un essai :
- **une longue montée en chauffe** du plateau à 100 °C ne doit pas déclencher d'alerte (l'écart ne compte qu'une fois la consigne atteinte) ;
- **une buse qui retombe de 250 à 225 °C** et y reste doit donner un doute à 90 s, puis une pause à 3 min.

### 2.8 Les avancements

Les points 25, 50 et 75 % du cœur ne partent **pas** en notification par défaut, pour éviter le bruit. Ils restent au journal. Une case sur la page d'activation permet de les recevoir. La notification de fin et le questionnaire ne changent pas.

## 3. Ce qui ne change pas

- La veille coupée ou non activée : comportement d'avant, au GET près.
- Le questionnaire, l'examen (une impression sur trois), la base des yeux, la réservation de la carte graphique.
- L'application Jarvis (Live et Test) n'est pas touchée par cette mission.
- Aucune clé, aucun sujet ntfy, aucune adresse du tailnet dans le dépôt. Aucune donnée de l'utilisateur dans les essais.

## 4. Essais (fausse imprimante, sans matériel)

Avec `simulateur.testkit.ts` et un faux Moonraker qui compte les requêtes :

- **Surveillance coupée** : un problème simulé ne produit aucun POST.
- **Température de buse qui chute** (consigne ASA, 250 → 225 °C) :
  - doute à 90 s, pause à 3 min, pause relue, notification avec un lien qui porte un jeton ;
  - sans réponse : annulation au délai, relue, notification « annulée, vérifié ».
- **Longue montée du plateau à 100 °C** : aucune alerte.
- **« Laisser en pause »** : aucune annulation, même après le délai.
- **« Reprendre »** : refusé sans la confirmation ; avec elle, la reprise est envoyée puis relue.
- **Jeton faux, périmé ou réutilisé après la fin de l'alerte** : refusé. Hôte hors tailnet : refusé. Geste en GET : refusé.
- **Klipper en erreur** : une alerte, aucun geste (Klipper a déjà coupé ses chauffes).
- **Avancement bloqué 10 minutes** : pause.
- **Imprimante injoignable sans prise configurée** : alerte « va voir l'imprimante », aucun geste.
- **La vision** ne déclenche jamais de geste, même si un faux modèle répond « spaghetti ».
- **Le paquet de la veille** se construit et utilise bien les règles du cœur : un changement de seuil dans le cœur change le comportement de la veille.
- **Notification** : sans le nom du fichier, avec la priorité haute pour une alerte.

## 5. Livrables

- La branche `claude/surveillance-qui-agit`, partie de `claude/dev`. Inscris-toi dans `AGENTS-COORDINATION.md`. Ne touche pas aux fichiers de l'assistant qui sait (`savoir/`) si un autre agent y travaille.
- `npm run typecheck`, `npm run lint` et `npm test` verts.
- Le rapport `rapports/<date>-surveillance-qui-agit.md`, en français simple :
  - ce qui est fait ;
  - comment l'activer ;
  - ce que l'utilisateur verra sur son téléphone ;
  - **l'essai en vrai à faire quand l'imprimante remarchera** : une petite pièce de test ; pendant l'impression, baisser la consigne de la buse de 30 °C depuis Mainsail ; attendre la pause (environ 3 min), la notification et la page ; puis choisir « Reprendre », et une autre fois ne rien faire pour voir l'annulation.
- Une courte section dans `CLAUDE.md`.
- Ne pas fusionner dans `claude/dev` sans que les essais soient verts. Ne pas réinstaller la veille sur le PC : c'est l'utilisateur qui lance `veille-impressions.ps1 installer` quand il le décide.
- Le RAPPORT DE VÉRIFICATION de `.cursor/rules/verification.mdc`, avec « Testé en vrai : PAS FAIT » tant que l'imprimante est en réparation.
