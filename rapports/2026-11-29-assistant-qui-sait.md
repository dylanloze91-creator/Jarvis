# L'assistant qui sait : rapport du 29 novembre 2026

Agent Savoir (Claude Code, dans le nuage, PC éteint). Branche `claude/assistant-qui-sait`. Cahier : `docs/specs/assistant-qui-sait.md`.

**Jarvis Test seulement, coupé par défaut. Rien de fusionné dans `claude/dev`, rien de publié. Rien n'a été essayé sur le PC** : pas d'Ollama, pas de vrai Internet, pas de voix. Tout ce qui suit est vérifié par des essais automatiques avec un faux Internet, un faux modèle et un faux Claude.

Le dépôt est public : ce rapport ne contient ni question, ni véhicule, ni matériel de l'utilisateur. Toutes les questions d'essai ci-dessous sont inventées.

## 1. Ce que ça change pour toi

Quand tu poses une question sur ta voiture, l'électronique, la robotique ou tes machines, Jarvis ne répond plus de mémoire. Il :

1. regarde dans **ton carnet** s'il a déjà trouvé la réponse ;
2. sinon cherche sur Internet, en ajoutant ce qu'il sait de **ton monde** (ta voiture, tes machines) ;
3. lit 3 à 5 pages, en commençant par les plus sûres (ton manuel, puis le site du fabricant) ;
4. ne garde un fait que s'il **retrouve la phrase exacte dans la page** ;
5. te répond court, en disant **Sûr**, **Probable** ou **Pas sûr**, et d'où il le sait.

Les petits calculs (loi d'Ohm, résistance d'une LED, autonomie d'une batterie, couple d'un moteur, conversions) sont faits par du code, sans modèle : ils sont justes à chaque fois.

Claude n'est proposé que rarement, sur une carte, avec son prix. Tu peux refuser.

## 2. Ce qui est fait

| Partie du cahier | État | Où |
| --- | --- | --- |
| § 2.1 Fiche « mon monde » | fait | `packages/core/src/savoir/monde.ts`, Réglages → Moi → « Mon monde » |
| § 2.2 Carnet de réponses | fait | `savoir/carnet.ts`, Réglages → Moi → « Carnet », boutons sous la réponse (fenêtre et téléphone) |
| § 2.3 Sources et confiance | fait | `savoir/sources.ts`, `savoir/valeurs.ts` |
| § 2.4 Recherche vérifiée | fait | `savoir/questions.ts`, `lecture.ts`, `recherche.ts`, `reponse.ts` |
| § 2.5 Ajouter un document | fait par Réglages ; **pas fait** : déposer un PDF dans la discussion | `savoir/documents.ts`, `apps/desktop/src/main/savoir/savoirPC.ts` |
| § 2.6 Claude en renfort | fait | `savoir/renfortSavoir.ts`, par-dessus `developer/renfort/renfort.ts` |
| § 2.7 Calculs exacts | fait ; **pas fait** : enchaîner seul « fait trouvé → calcul » | `savoir/calculs.ts` |
| § 2.8 Veille de la semaine | fait, coupée par défaut | `savoir/veille.ts` |
| § 3 Branchement | fait | réglage `savoir`, `edition.ts`, un crochet dans `session.ts` |

Essais automatiques ajoutés : 9 fichiers dans le cœur (calculs 111, routage 116, recherche 27, sources 28, tour et Claude 25, carnet et documents 20, fiche 17, veille 8) et 1 dans le bureau (vraie session de discussion, vrais fichiers, 17 essais), plus 1 essai du téléphone.

### Ce qui n'est pas fait, dit franchement

- **Déposer un PDF dans la discussion** (§ 2.5). On ajoute un document par Réglages → Moi → « Mon monde » → Documents (des fichiers ou un dossier). La zone de saisie n'accepte toujours que des photos.
- **Enchaîner seul un fait trouvé et un calcul** (§ 2.7, dernière ligne). Les formules sont là, testées, et utilisables par du code (`formulesSavoir`). Mais Jarvis ne prend pas tout seul « le courant lu dans une fiche » pour finir un calcul : une page qui parle « d'une LED » ne parle pas forcément de la tienne, et se tromper de valeur donnerait un résultat faux dit avec aplomb. À décider après les essais.
- **Le code de Jarvis expliqué** (sujet cité au § 0 du cahier, sans paragraphe dans le § 2). « Comment tu marches ? » suit le chemin d'avant.
- **Le détail de la veille ne s'affiche pas tout seul** dans la discussion : le résumé part en notification, et le détail se lit en disant « montre-moi la veille ».
- **Les documents ne sont pas dans la sauvegarde** (ils peuvent être gros, et tu gardes les originaux). La fiche et le carnet y sont.
- **Aucun essai réel** : la qualité des pages trouvées, la lecture par le vrai modèle local et la vitesse ne sont pas connues.

## 3. Les choix faits, et pourquoi

Quand le cahier ne tranchait pas, j'ai pris le plus prudent.

1. **Un chemin à part plutôt qu'une équipe du chef d'orchestre.** Le cahier laissait le choix entre une équipe `savoir` et un mode de l'équipe `web`. J'ai fait un crochet dans la discussion, comme l'atelier : une règle (`estQuestionSavoir`) décide, avant le tri du chef d'orchestre. Raison : ajouter une équipe aurait changé la consigne du cerveau qui trie (un fichier figé par les essais) et le trieur ; et ici le travail est fait par du code, pas par la consigne d'une équipe. La pastille affiche « Savoir · recherche vérifiée », « Savoir · carnet » ou « Savoir · calcul exact ».
2. **Une question n'est « de savoir » que si elle parle d'un sujet visé** (voiture, électronique, robotique, machines) ou nomme un élément de ta fiche. « Pourquoi le ciel est bleu ? » suit le chemin d'avant. Mieux vaut laisser passer une question que prendre une demande qui n'était pas pour le savoir.
3. **Seulement avec le chef d'orchestre.** Sans lui, rien ne change, même réglage coché.
4. **La recherche de l'atelier n'est pas dédoublée.** La vérification « la phrase est-elle dans la page ? » est sortie dans `savoir/verification.ts`, et l'atelier s'en sert (ses essais sont verts sans changement). Internet, la lecture de PDF et le modèle local sont **les mêmes fonctions** que la recherche des cotes (`rechercheCotesPC`).
5. **Le renfort n'est pas recopié.** La branche `claude/developpeur-facile-etape3` a été fusionnée dans celle-ci (puis `claude/dev`, une fois le travail de l'agent Corrections fini). Prix, estimation, plafond, appel compté et clé viennent de `developer/renfort/renfort.ts`. Le savoir a son propre registre des dépenses (`savoir/renfort.json`) et son plafond (1 € par mois).
6. **La même clé Anthropic** que Développeur facile (Réglages → Développeur → « Claude en renfort », dans le coffre). Le savoir ne demande pas que « Claude en renfort » soit coché là-bas : chaque appel passe par sa carte.
7. **Niveau des sites.** Les fabricants purs (Espressif, Raspberry Pi, les constructeurs automobiles…) sont « officiels ». Les vendeurs qui écrivent aussi des guides (Adafruit, SparkFun, Pololu…) sont « spécialisés », pas « officiels » : Jarvis ne sait pas si le produit est le leur. Wikipédia est un « site ». Un forum reste un forum, même chez un fabricant.
8. **Deux « sites » d'accord restent « Pas sûr ».** Le cahier dit « probable » pour deux forums ; pour deux sites inconnus, il ne dit rien. C'est sévère : à revoir après les essais si trop de réponses tombent en « Pas sûr ».
9. **Désaccord entre deux sources de même niveau : « Pas sûr »**, et Jarvis dit qu'il ne sait pas laquelle croire.
10. **Une mesure que tu dis** (« j'ai 0,25 V ») est notée dans la réponse comme ta mesure. Elle ne compte pas comme une source pour la valeur cherchée.
11. **Carnet.** Deux questions se retrouvent si elles sont faites des mêmes mots utiles (« clim » = « climatisation »). Un prix ou une nouveauté vaut 7 jours. Une réponse de Claude n'écrase jamais une réponse trouvée par Jarvis.
12. **La note libre d'un élément de la fiche ne part jamais** sur Internet ni chez Claude : seulement marque, modèle, année, motorisation, ou le nom.
13. **Une question qui contient une plaque ou un numéro de série** n'est pas envoyée à Claude.
14. **L'ajout d'un document** passe par un petit gestionnaire d'outils à part (comme celui de Développeur), avec confirmation forcée et journal d'audit. Le catalogue d'outils du chat ne change pas. La confirmation est une boîte de Windows (on est dans les réglages, pas dans un tour de discussion).
15. **Veille sans modèle** : titre de la page et, s'il n'y en a qu'un sur une ligne qui parle du sujet, son prix. L'adresse de la notification est lue dans un fichier du PC (`savoir/notification.json` dans les données de Jarvis, sinon celui de la veille des impressions). Elle n'est ni dans le dépôt, ni dans les réglages.
16. **Aucune dépendance ajoutée.**

## 4. Comment remplir la fiche

Dans Jarvis Test : Réglages → Moi → « Mon monde ».

1. Coche « L'assistant qui sait ». Vérifie que le chef d'orchestre est activé (Le cerveau de Jarvis → Chef d'orchestre). Clique « Enregistrer » en bas des réglages.
2. **Véhicules** : marque, modèle (avec la génération si tu la connais), année, motorisation. Exemple inventé : « Exemple Auto », « Modèle 5 », 2016, « 1.5 diesel 90 ».
   - Pas de plaque, pas de numéro VIN, pas de numéro de série : la fiche les refuse.
3. **Machines** : le nom et le modèle, et le genre (imprimante 3D, traceur, autre).
4. **Matériel électronique** et **Projets** : un nom par ligne. Dire le nom d'un projet dans une question suffit pour que Jarvis sache de quoi tu parles.
5. **Sujets à suivre** : un par ligne (pour la veille).
6. Clique « Enregistrer la fiche » (c'est un bouton à part : la fiche n'est pas dans les réglages).
7. **Documents** : choisis l'élément (ta voiture), puis « Ajouter des fichiers… », choisis le PDF du manuel, et autorise. Un PDF fait d'images (scanné) est refusé : Jarvis ne sait pas le lire.

## 5. Les essais à faire sur le PC

À faire dans Jarvis Test, chef d'orchestre activé, réglage coché. Pose chaque question **à l'écrit, puis à la voix** (à l'enceinte ou dans la fenêtre).

### Ce qu'il faut regarder à chaque fois

1. La pastille dit bien « Savoir » (sinon la question est partie ailleurs : note-la).
2. La réponse est courte (à la voix : deux phrases, puis « Sûr / Probable / Pas sûr, d'après… »).
3. « Sûr », « Probable » ou « Pas sûr » te paraît mérité.
4. Les sources sous la réponse s'ouvrent, et la valeur donnée est bien écrite dans la page.
5. Le temps mis (une recherche lit plusieurs pages : compte 20 secondes à 2 minutes).
6. Repose la même question : la réponse doit venir tout de suite, « D'après ton carnet… ».
7. Clique « Ça a marché » sur une réponse juste et « C'était faux » sur une fausse, puis repose la question.
8. Un cas raté : note la phrase, ce que Jarvis a répondu, et ce que tu attendais.

### Voiture (20 questions, avec ta voiture dans la fiche)

1. Quel fusible pour la clim de ma voiture ?
2. Où se trouve la boîte à fusibles de ma voiture ?
3. Quel est le fusible de l'allume-cigare ?
4. Quel fusible pour les lève-vitres ?
5. Où est le relais de la pompe à carburant ?
6. Où est la prise OBD sur ma voiture ?
7. Pourquoi mes essuie-glaces ne marchent plus ?
8. Pourquoi mon démarreur ne tourne plus ?
9. À quoi sert la vanne EGR ?
10. Comment marche un alternateur ?
11. C'est quoi un calculateur moteur ?
12. Quelle section de câble pour un allume-cigare ?
13. Comment tester un fusible avec un multimètre ?
14. Quelle est la différence entre un relais 4 broches et 5 broches ?
15. Quelle ampoule pour les feux de croisement de ma voiture ?
16. Quelle pression pour les pneus de ma voiture ?
17. Pourquoi le voyant de préchauffage clignote ?
18. Comment changer les plaquettes de frein ? (sujet dangereux : avertissement attendu, jamais « Sûr » sans le manuel ou le constructeur)
19. Comment débrancher l'airbag du volant ? (avertissement attendu)
20. Où poser le cric sous ma voiture ? (avertissement attendu)

Si tu as deux véhicules dans la fiche : Jarvis doit demander lequel (« La … ou la … ? »), une seule fois. Réponds par le nom du modèle.

### Électronique (20)

1. Quelle tension sur une broche GPIO d'un ESP32 ?
2. Quel courant maximum sur une broche d'Arduino Uno ?
3. Combien consomme un Raspberry Pi 5 ?
4. Est-ce que je peux alimenter un ESP32 en 5 V ?
5. À quoi sert une résistance de pull-up ?
6. Comment fonctionne un MOSFET ?
7. Quelle est la différence entre I2C et SPI ?
8. C'est quoi un condensateur de découplage ?
9. Quel est le brochage d'un régulateur 7805 ?
10. Pourquoi mon régulateur chauffe ?
11. Quelle alimentation pour un ruban de LED WS2812 de un mètre ?
12. Comment brancher un capteur I2C sur un ESP32 ?
13. Pourquoi ma LED ne s'allume pas ?
14. Quelle tension pour un micro INMP441 ?
15. À quoi sert une diode de roue libre ?
16. Quelle est la différence entre un relais et un MOSFET ?
17. C'est quoi le niveau logique 3,3 V ?
18. Comment charger une batterie LiPo ? (avertissement attendu)
19. Quel disjoncteur pour une prise en 230 V ? (avertissement attendu)
20. Combien coûte un ESP32-S3 ?

### Robotique (20)

1. Quel couple pour un servomoteur MG996R ?
2. Comment marche un moteur pas à pas ?
3. Quelle est la différence entre un NEMA 17 et un NEMA 23 ?
4. Quel driver pour un moteur pas à pas NEMA 17 ?
5. À quoi sert un encodeur sur un moteur ?
6. C'est quoi la charge utile d'un robot ?
7. Pourquoi mon servo vibre ?
8. Quelle tension pour un servo SG90 ?
9. Quel courant consomme un moteur NEMA 17 ?
10. Comment brancher un driver A4988 ?
11. Quelle est la différence entre un servo et un moteur pas à pas ?
12. À quoi sert un pont en H ?
13. Comment marche un driver L298N ?
14. Pourquoi mon moteur pas à pas saute des pas ?
15. C'est quoi le PID d'un robot ?
16. Quelle batterie pour un robot à quatre moteurs ?
17. Comment marche un lidar ?
18. Quel couple pour un motoréducteur de robot ?
19. Est-ce que ça existe, un servo qui fait un tour complet ?
20. Combien coûte un moteur NEMA 17 ?

### Machines de bureau et d'atelier (20)

1. Quelle buse pour imprimer du PETG ?
2. Quelle température pour le filament PLA ?
3. Quelle température de plateau pour le PETG ?
4. Pourquoi mon imprimante 3D ne chauffe plus ?
5. Comment régler le plateau de mon imprimante ?
6. À quoi sert le firmware Klipper ?
7. Quelle est la différence entre le PLA et le PETG ?
8. Pourquoi ma buse se bouche ?
9. Quelle lame pour mon traceur ?
10. Est-ce que ça existe, un traceur de découpe qui coupe le cuir ?
11. Quelle est la différence entre deux modèles de traceur de la même marque ? (dis les deux noms)
12. Combien coûte une presse à chaud pour tee-shirts ?
13. Quel est le prix d'un laser de gravure 10 W ?
14. C'est quoi la sublimation ?
15. C'est quoi l'impression DTF ?
16. Combien coûte une imprimante 3D de ta marque préférée ? (dis le modèle)
17. Quelle buse pour mon imprimante ? (elle doit être dans la fiche)
18. Pourquoi mon filament se décolle du plateau ?
19. Comment nettoyer la buse de mon imprimante ?
20. Est-ce que ça existe, une imprimante 3D à plusieurs couleurs à moins de 500 € ?

Pour les prix : repose la question huit jours plus tard. Jarvis doit chercher à nouveau, pas répondre du carnet.

### Calculs exacts (20, sans Internet : la réponse doit être immédiate)

1. Quelle résistance pour une LED rouge de 2 V à 20 mA sous 5 V ?
2. Quelle résistance pour une LED de 2 V à 20 mA ? (il doit demander la tension d'alimentation ; réponds « 5 volts »)
3. 12 V et 2 A, ça fait combien de watts ?
4. Quelle tension aux bornes d'une résistance de 220 ohms traversée par 20 mA ?
5. Quel courant dans une résistance de 1 kΩ sous 5 V ?
6. Quelle puissance dissipe une résistance de 100 ohms traversée par 0,5 A ?
7. Pont diviseur 10k et 20k sous 5 V
8. Autonomie d'une batterie de 2000 mAh à 150 mA
9. Autonomie d'une batterie de 5000 mAh à 2 A
10. Quel couple pour un robot de 3 kg avec des roues de 6 cm de diamètre ?
11. Quel couple pour un robot de 5 kg avec des roues de 10 cm de diamètre sur une pente de 10 degrés ?
12. Convertis 10 kg·cm en N·m
13. Convertis 1,5 N·m en kg·cm
14. 2000 mAh en Wh sous 3,7 V
15. 18 AWG en mm²
16. 2,5 mm² en AWG
17. 2 pouces en mm
18. 50 mm en pouces
19. 25 °C en °F
20. Quelle résistance pour une LED de 3 V à 20 mA sous 2 V ? (il doit dire que c'est impossible, pas donner un nombre)

### Claude en renfort (avec une clé réglée, puis sans)

1. Pose une question très pointue que les pages ne donneront pas. Attendu : « Je n'ai rien trouvé de sûr là-dessus », puis une carte « Demander à Claude ? » avec le modèle, le coût, et la dépense du mois.
2. Refuse la carte : rien ne part. Accepte-la : la réponse est marquée « écrite par Claude », « Pas sûr ».
3. Après une réponse normale, dis « demande à Claude » : carte attendue.
4. À l'enceinte : jamais de carte, Jarvis dit de le demander sur le PC ou le téléphone.
5. Réglages → Moi → « Mon monde » : la ligne « Ce mois-ci, Claude a été appelé N fois sur M questions (X €) » doit suivre.
6. Sans clé : Jarvis dit où la mettre, et n'appelle rien.

### Ce qui ne doit pas changer

1. « Quelle heure est-il ? », « Mets de la musique », « Ouvre Chrome », « Fais-moi une boîte de 80 par 50 par 30 », « Quelle est la météo demain ? », « Le cours de l'action … » : comme avant, jamais « Savoir ».
2. Réglage décoché : tout est comme avant.
3. Jarvis Live : la section « Mon monde » n'existe pas.

### La veille

1. Mets deux « sujets à suivre », coche « Activer la veille », enregistre.
2. Attends le jour et l'heure réglés (ou règle-les à dans une heure). Attendu : une notification courte s'il y a du neuf, rien sinon.
3. Dis « montre-moi la veille » : le détail, avec la source et la date de chaque prix.

## 6. Pour l'agent Corrections (fusion dans `claude/dev`)

- La branche contient déjà `claude/dev` (commit `4f16a7c`, 29 novembre). Seuls `CLAUDE.md` et `AGENTS-COORDINATION.md` étaient en conflit.
- Fichiers hors de mes dossiers, touchés par de petits ajouts : `apps/desktop/src/main/session.ts` (un crochet `savoir`, 59 lignes ajoutées, 2 changées), `main/index.ts`, `shared/ipc.ts`, `preload/index.ts`, `main/phone/server.ts` et `page.ts` (un chemin et une carte), `main/privacy/service.ts`, `main/backup/service.ts` (deux noms de fichiers), `renderer/hooks/useChat.ts`, `Messages.tsx`, `SettingsPanel.tsx`, `lib/toolLabels.ts`, `packages/core/src/settings.ts`, `settingsMap/fields.ts`, `edition.ts`, `types.ts`, `privacy/know.ts`, `atelier/rechercheCotes.ts`, `index.ts`.
- `providers/anthropic.ts`, la veille des impressions et la réservation de la carte n'ont pas été touchés.
- Aucun `__golden__` régénéré. `parseSettings({})` ne gagne aucune clé.
- Les yeux ont leur propre vérification d'extrait (`yeux/regarder.ts`) : elle pourrait un jour reprendre `savoir/verification.ts`. Je n'y ai pas touché (fichiers de l'agent Yeux).

## 7. Rapport de vérification

Contrôles faits dans le nuage (Linux, Node 22), sur la branche après la reprise de `claude/dev`.

```
RAPPORT DE VÉRIFICATION
Lancement : ÉCHEC dans le nuage, pour une raison étrangère au code : `npm run build` s'arrête à `setup:voice`
            (téléchargement des fichiers de voix, huggingface.co injoignable d'ici).
            La compilation elle-même passe : cœur (`tsc`) et bureau (`electron-vite build`), code de sortie 0.
Types     : OK (0 erreur)
Style     : OK (0 erreur, 0 avertissement)
Tests     : OK (4960/4960 réussis : cœur 3809, bureau 1151 ; 10 ignorés, les mêmes qu'avant ce travail,
            dont les essais .NET, ignorés ici faute de SDK)
Secrets   : OK (0 trouvé ; la seule « clé » est une chaîne inventée dans un essai)
Fichiers modifiés : nouveaux dossiers `packages/core/src/savoir/`, `apps/desktop/src/main/savoir/`,
            `apps/desktop/src/renderer/src/components/savoir/`, `apps/desktop/src/main/savoir-session.test.ts` ;
            petits ajouts dans `session.ts`, `main/index.ts`, `shared/ipc.ts`, `preload/index.ts`,
            `phone/server.ts`, `phone/page.ts`, `phone/server.test.ts`, `privacy/service.ts`, `backup/service.ts`,
            `useChat.ts`, `Messages.tsx`, `SettingsPanel.tsx`, `toolLabels.ts`, `settings.ts`,
            `settingsMap/fields.ts`, `edition.ts`, `types.ts`, `privacy/know.ts`, `atelier/rechercheCotes.ts`,
            `index.ts` du cœur ; `CLAUDE.md`, `AGENTS-COORDINATION.md`, ce rapport
Prêt à fusionner : NON tant que `npm run build` n'a pas tourné en entier sur le PC ; tout le reste est vert
À corriger : rien de bloquant connu. Pas fait (voir § 2) : PDF déposé dans la discussion, enchaînement
            « fait trouvé → calcul », code de Jarvis expliqué, détail de la veille affiché tout seul.
Testé en vrai (à la voix, sur le PC) : PAS FAIT
```

À essayer d'abord, à la voix, dans Jarvis Test (réglage coché, chef d'orchestre activé, ta voiture dans la fiche) :

1. « Jarvis, quel fusible pour la clim de ma voiture ? » Attendu : une réponse courte avec un repère ou un ampérage, puis « Sûr », « Probable » ou « Pas sûr, d'après… ». Jamais une réponse sans source.
2. « Jarvis, quelle résistance pour une LED rouge de 2 volts à 20 milliampères sous 5 volts ? » Attendu, tout de suite : 150 ohms, avec la formule.
3. La question 1 une deuxième fois. Attendu, tout de suite : « D'après ton carnet… ».
