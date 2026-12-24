# Parler à Jarvis avec Siri : le raccourci « Jarvis »

> **À savoir avant de commencer.** Ce guide et la partie de Jarvis qui répond au raccourci ont été
> écrits et essayés sur le PC seulement, avec un faux téléphone. **Rien n'a été essayé sur un vrai
> iPhone.** Si une étape ne correspond pas à ce que tu vois, note laquelle : c'est exactement ce
> qu'il faut me dire pour corriger.

## Ce que ça fait

Tu dis « Dis Siri, Jarvis ». L'iPhone t'écoute, envoie ta phrase à Jarvis sur ton PC, puis dit la
réponse à voix haute. Tu n'as pas besoin d'ouvrir la page de Jarvis.

Tu fabriques ce raccourci **une seule fois**, à la main, dans l'app Raccourcis de l'iPhone. Compte
dix minutes.

## Ce qu'il faut avant

- Jarvis est ouvert sur le PC, et « Accès depuis le téléphone » est activé (Réglages → Téléphone).
- Ton iPhone est déjà relié à Jarvis : la page de Jarvis s'ouvre et répond.
- Tailscale est allumé sur le PC et sur l'iPhone.

## Les 5 étapes

### Étape 1 — Copier l'adresse (dans Jarvis, sur l'iPhone)

1. Ouvre Jarvis sur l'iPhone.
2. Touche la roue ⚙ en haut, puis le bouton **📱 Ce téléphone** tout en haut de la liste.
3. Descends jusqu'à **Raccourci Siri**.
4. Touche **Copier l'adresse**.

L'adresse ressemble à `https://nom-de-ton-pc.ton-reseau.ts.net/api/siri`.

### Étape 2 — Créer le raccourci (dans l'app Raccourcis)

1. Ouvre l'app **Raccourcis**, touche **+** en haut à droite.
2. Touche le nom en haut, puis **Renommer**, et écris **Jarvis**.
3. Cherche et ajoute l'action **Dicter du texte**.
4. Cherche et ajoute l'action **Obtenir le contenu de l'URL**.
5. Dans cette action, touche le champ de l'adresse et **colle** l'adresse copiée à l'étape 1.

### Étape 3 — Donner la clé au raccourci

1. Retourne dans Jarvis (Ce téléphone → Raccourci Siri), touche **Créer la clé**, puis **Copier la
   clé**. La clé n'est montrée qu'une fois.
2. Reviens dans Raccourcis. Dans l'action **Obtenir le contenu de l'URL**, touche la petite flèche
   **En afficher plus**.
3. **Méthode** : choisis **POST**.
4. **En-têtes** : ajoute un en-tête.
   - Clé : `Authorization`
   - Valeur : écris `Bearer`, puis **un espace**, puis colle la clé.
5. **Demander le corps** : choisis **JSON**, puis ajoute un champ de type **Texte**.
   - Clé : `texte`
   - Valeur : touche le champ et choisis la variable **Texte dicté**.

### Étape 4 — Faire dire la réponse

1. Ajoute l'action **Obtenir la valeur du dictionnaire**. Règle-la sur : obtenir la **Valeur** pour
   la clé `dire` dans **Contenu de l'URL**.
2. Ajoute l'action **Énoncer le texte**. Elle doit lire la **Valeur du dictionnaire**.

### Étape 5 — Essayer

1. Touche le bouton ▶ en bas de l'écran et dis « Quelle heure est-il ? ».
2. La première fois, l'iPhone demande s'il peut dicter et se connecter à l'adresse : réponds
   **Toujours autoriser**.
3. Jarvis doit répondre à voix haute.
4. Ferme le raccourci, puis dis **« Dis Siri, Jarvis »**.

## Le lancer avec le bouton Action (iPhone 15 Pro ou plus récent)

Réglages de l'iPhone → **Bouton Action** → fais défiler jusqu'à **Raccourci** → **Choisir un
raccourci** → **Jarvis**. Un appui long sur le bouton lance alors Jarvis, sans rien dire à Siri.

## Ce que le raccourci sait faire, et ce qu'il refuse

- Il sait faire ce que fait la discussion : l'heure, la météo, une question, tes listes
  (« ajoute du lait à la liste de courses »), tes rappels et minuteurs (« rappelle-moi dans dix
  minutes de sortir le plat »), tes notes, la musique.
- **Il ne fait rien qui demande ton accord.** Pour une action à confirmer (supprimer un fichier,
  envoyer un mail, lancer une impression…), Siri dit : « Pour ça, il me faut ton accord : ouvre
  Jarvis sur le téléphone ou le PC. » Rien n'est fait.
- Il ne lance jamais une mission de code.
- **Si la réponse est longue à venir** (plus de 25 secondes), Siri dit : « Je travaille encore
  dessus, la réponse sera dans Jarvis sur ton téléphone. » Jarvis continue sur le PC. Ouvre Jarvis
  sur l'iPhone : un bandeau « Ta demande faite avec Siri : la réponse est prête » apparaît, touche
  **Voir**. Si tu as activé les notifications, tu en reçois une quand la réponse est prête.
- Une image ou un fichier fabriqué pendant la demande t'attend dans cette discussion.
- Les demandes faites à la suite restent dans la même discussion. Après dix minutes sans rien
  demander, Jarvis en commence une nouvelle. Elles sont dans l'historique du PC, sous « Siri · … ».

## Pour enchaîner sans redire « Dis Siri » (facultatif)

Quand Jarvis te pose une question (« Sur quelle liste ? »), sa réponse contient aussi
`continuer` = `oui`. Tu peux t'en servir : mets les actions dans une boucle **Répéter** (5 fois),
et à la fin de la boucle une action **Si** : si la valeur de `continuer` n'est pas `oui`,
**Arrêter ce raccourci**. Ce n'est pas nécessaire pour que le raccourci marche.

## Si ça ne marche pas

| Ce que tu vois ou entends | Ce qu'il faut regarder |
| --- | --- |
| « La clé du raccourci n'est plus valable… » | La clé a été remplacée ou supprimée. Crée-en une nouvelle dans Jarvis et recolle-la dans l'en-tête `Authorization`. |
| Siri ne dit rien du tout | Vérifie l'étape 4 : la clé du dictionnaire doit être `dire`, en minuscules. |
| « Format attendu : JSON » | À l'étape 3, « Demander le corps » doit être sur **JSON**. Si c'est déjà le cas, ajoute un deuxième en-tête : clé `Content-Type`, valeur `application/json`. |
| « Je n'ai rien entendu. Tu peux répéter ? » | Le champ du corps doit s'appeler `texte` et contenir la variable **Texte dicté**. |
| « Je travaille encore sur ta demande d'avant… » | La demande précédente n'est pas finie sur le PC. Attends un peu. |
| Une erreur de connexion | Tailscale est-il allumé sur l'iPhone ? Le PC est-il allumé, Jarvis ouvert ? La page de Jarvis s'ouvre-t-elle ? |
| Siri ne comprend pas « Jarvis » | Donne un autre nom au raccourci (par exemple « Mon assistant ») et dis ce nom-là. |

## Sécurité, en deux mots

- La clé ne sert qu'au raccourci. Elle ne donne accès ni à tes réglages, ni à tes discussions, ni à
  tes fichiers, ni à tes listes : seulement à « poser une question et entendre la réponse ».
- Le PC ne garde qu'une empreinte de la clé. Personne ne peut la relire, pas même toi : si tu l'as
  perdue, crée-en une nouvelle.
- Pour couper le raccourci : Jarvis → Ce téléphone → **Supprimer la clé**. Retirer le téléphone
  depuis le PC supprime aussi sa clé.
- Comme la page, le raccourci ne passe que par Tailscale : rien n'est ouvert sur Internet.

## Ce qui n'a pas pu être vérifié

- **Rien n'a été essayé sur un iPhone.**
- Noms vérifiés dans le guide d'Apple en français : « Obtenir le contenu de l'URL », « En afficher
  plus », la méthode POST, « Demander le corps », « Obtenir la valeur du dictionnaire » ; et pour le
  bouton Action : Réglages → Bouton Action → Raccourci → « Choisir un raccourci ».
- Noms **non vérifiés** (écrits de mémoire) : « Dicter du texte », « Énoncer le texte »,
  « En-têtes », « Renommer », « Répéter », « Si », « Arrêter ce raccourci », « Toujours autoriser ».
  S'ils ne s'appellent pas ainsi chez toi, cherche « dicter », « énoncer » ou « en-tête » dans la
  recherche d'actions.
- Je ne sais pas combien de temps Siri accepte d'attendre une réponse : Jarvis répond au plus tard
  au bout de 25 secondes pour rester en dessous.
- Je n'ai pas pu vérifier ce que Raccourcis fait d'une réponse d'erreur du PC (clé refusée, par
  exemple). Jarvis met quand même une phrase à dire dans chacune de ses réponses.
