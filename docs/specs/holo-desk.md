# Le Holo desk : manipuler une pièce 3D avec ses mains, dans la vidéo — cahier des charges

Écrit par Claude (le chat, chef d'équipe) le 3 décembre 2026, après une discussion avec l'utilisateur. Le dépôt est public : aucune image, aucune vidéo ni aucune donnée de l'utilisateur dans le code, les essais ou ce cahier.

**Jarvis Test seulement.** Coupé par défaut.

## 0. Ce que veut l'utilisateur

Sur l'écran du PC, l'utilisateur voit **sa propre image en direct**, prise par la webcam, avec **la pièce de l'atelier dedans**. Il la manipule **comme un vrai objet** :
- il l'**attrape** et elle suit sa main ;
- il la **tourne** en tournant la main ;
- il l'**agrandit** ou la **rétrécit** ;
- il **étire un seul côté**.

Pendant qu'il la manipule, Jarvis **affiche les cotes en millimètres, en direct**. Par exemple, la pièce part de 15 × 20 × 3 mm ; après manipulation, Jarvis affiche 50 × 30 × 22 mm. Quand il lâche, **l'atelier redessine la pièce à ces cotes**.

### Ses décisions

1. **Les cotes viennent de la pièce, pas d'une feuille de repère.** Jarvis connaît les cotes de départ, puisque l'atelier les a fabriquées, et il les recalcule à chaque geste.
2. **Deux webcams pour la profondeur** : l'une en face de lui, l'autre à sa gauche.
3. **Un seul bloc** : une mission qui fait tout. L'agent pousse quand même la base dès qu'elle marche (§ 6), pour que l'utilisateur puisse l'essayer s'il passe devant le PC.

## 1. Ce qui existe déjà (à réutiliser, pas à refaire)

- **La visionneuse 3D de l'atelier** : `components/atelier/visionneuse.ts` et `Vue3D.tsx`. Elle est faite en WebGL, sans bibliothèque. Les calculs (matrices, projection, cotes, plateau) sont dans le cœur, dans `packages/core/src/atelier/vue3d.ts`, et le maillage d'un STL dans `stl.ts`. **Pas de three.js** : on garde ce moteur et on l'étend.
- **L'atelier** : `packages/core/src/atelier/gabarits.ts`, avec `GABARITS`, `fabriquer(gabarit, valeurs, volume)` et `fichePiece`, les découpes et les versions des pièces. C'est lui qui redessine.
- **Les webcams des yeux** :
  - `apps/desktop/src/main/yeux/webcam.ts` et `webcamFenetre.ts` ;
  - la session à part `yeux-webcam`, qui n'autorise que la vidéo ;
  - **la session de la fenêtre de Jarvis refuse toujours la caméra, et ne doit pas changer.**
  - Les règles de l'étape 1 s'appliquent : rien n'est enregistré, un témoin s'affiche, on peut couper, et jamais de caméra dans une chambre.
- **La CSP** de l'interface autorise déjà `wasm-unsafe-eval`. **Ne pas ajouter `unsafe-eval`.**

## 2. Les mains : MediaPipe

- L'outil est **MediaPipe Hand Landmarker** de Google, en version web (paquet npm `@mediapipe/tasks-vision`, licence Apache 2.0). Il donne 21 points par main, en temps réel, sur le processeur ou par WebGL.
- **Aucun fichier depuis Internet au lancement.** Comme pour la voix, le WebAssembly et le modèle `hand_landmarker.task` sont téléchargés par un script d'installation, vérifiés par empreinte SHA-256, rangés à côté des fichiers de la voix et servis par le schéma local. Ils sont empaquetés dans l'installateur par `extraResources`. Note la licence dans le rapport.
- **Où ça tourne** : dans une **fenêtre Holo desk à part**, avec sa propre session qui n'autorise que la vidéo, sur le modèle de `yeux-webcam`. Cette fenêtre affiche la vidéo, les mains et la pièce. Elle ne reçoit de la fenêtre principale que le maillage et les cotes de la pièce.
- **La carte graphique** : MediaPipe et le dessin WebGL sont légers, mais mesure la place qu'ils prennent. Si le modèle de chat est chargé en même temps, dis dans le rapport si ça tient. Aucune réservation de `gpu.json` n'est nécessaire pour ça, sauf si la mesure dit le contraire.

## 3. Les gestes

Le cœur, pur et testé, va dans `packages/core/src/holo/`. Il reçoit les points des mains, image par image, et rend un état (main libre, pièce tenue, deux mains, étirement) ainsi que la transformation de la pièce.

| Geste | Effet |
| --- | --- |
| **Pincer** (pouce contre index) sur la pièce | Attraper. La pièce suit la main tant que le pincement dure. |
| Tourner la main en tenant la pièce | La pièce tourne d'autant. On mesure l'orientation de la paume (poignet, base de l'index, base de l'auriculaire) **par rapport au moment où elle a été attrapée**. |
| Ouvrir la main | Lâcher. La pièce reste où elle est. |
| **Deux mains qui pincent la pièce** et qui s'écartent ou se rapprochent | Agrandir ou rétrécir le tout, les trois cotes ensemble. |
| **Deux mains qui pincent deux faces opposées** et qui tirent | Étirer **un seul côté** : celui des trois axes de la pièce qui est le plus proche de la ligne entre les deux mains. |
| Main ouverte, paume vers l'écran, tenue une seconde | Revenir à la vue de départ. |

- **Lisser** : un filtre contre le tremblement (par exemple le filtre « 1 € » ou une moyenne glissante) et un petit seuil pour entrer dans un geste et en sortir. Il ne doit pas y avoir d'attrapé fantôme quand la main passe juste devant la pièce.
- **Main perdue** (sortie du champ, mauvaise lumière) : la pièce reste où elle était, rien n'est lâché au hasard.
- Le dessin de la main et des deux doigts qui pincent est affiché par-dessus la vidéo, pour que l'utilisateur voie ce que Jarvis a compris.

## 4. La profondeur avec deux webcams

- La webcam de gauche voit la profondeur de l'utilisateur comme un mouvement de gauche à droite. **Méthode proposée, simple et robuste** :
  - la webcam d'en face donne la position gauche-droite et haut-bas ;
  - la webcam de gauche donne la profondeur ;
  - un **réglage une fois pour toutes** : « mets ta main près de l'écran… maintenant loin… à gauche… à droite », pour apprendre la correspondance. Le réglage est enregistré dans `userData`, hors du dépôt.

  Si tu fais mieux (une vraie triangulation calibrée), explique-le dans le rapport.
- **Une seule webcam marche aussi** : la profondeur est alors estimée par la taille de la main dans l'image, et le rapport dit que c'est moins précis.
- Les deux webcams se choisissent dans la liste des yeux, avec leur rôle : « en face » et « à gauche ».

## 5. Les cotes et la pièce redessinée

- **Au départ** : les cotes de la pièce viennent de l'atelier. C'est la pièce affichée dans l'atelier, ou la dernière fabriquée.
- **En direct** : à chaque geste d'agrandissement ou d'étirement, Jarvis recalcule les cotes en millimètres et les affiche sur la pièce. Arrondi au dixième de millimètre, ou au millimètre si l'utilisateur préfère.
- **Quand il lâche** : les nouvelles cotes partent à l'atelier, qui **redessine** la pièce avec `fabriquer` et les nouvelles valeurs.
  - **Ce qui garde sa taille** : les parois, les trous de vis et les découpes. Agrandir une boîte ne doit pas doubler l'épaisseur de ses parois.
  - **La nouvelle version** remplace l'affichage dans la main, et une version est ajoutée à l'atelier.
  - **Revenir en arrière** : « annule » à la voix, ou le geste « revenir », redonne la version d'avant.
- **Limites dites, jamais cachées** :
  - au-delà du volume de l'imprimante (300 × 300 × 300 pour l'Ender 3 S1 Plus), la cote s'affiche en rouge, avec « trop grand pour l'imprimante » ;
  - sous les minimums du gabarit, Jarvis dit « trop petit » ;
  - une pièce qui ne vient pas d'un gabarit (un STL importé) ne peut pas être redessinée : elle est seulement agrandie, avec l'avertissement « les parois et les trous grandissent aussi ».
- **Imprimer** : **jamais par un geste.** Seulement par la voix ou un bouton, puis la carte de confirmation habituelle de l'atelier.

## 6. Livraison : un seul bloc, une base poussée tôt

L'agent fait tout dans cette mission, dans cet ordre, et **pousse à chaque étape qui marche** :
1. La fenêtre Holo desk : vidéo d'en face, mains dessinées, pièce par-dessus, attraper, déplacer, tourner, lâcher. **C'est la base à pousser tôt.**
2. Agrandir, rétrécir et étirer, avec les cotes en direct.
3. La pièce redessinée par l'atelier quand on lâche, et le retour en arrière.
4. La deuxième webcam et le réglage de la profondeur.

## 7. Réglages et ce qui ne change pas

- Le réglage `holo` est facultatif, **sans défaut Zod**, et coupé au départ (dans la Live depuis la 5.0.85). `parseSettings({})` ne gagne aucune clé.
- On l'ouvre par « Jarvis, ouvre le Holo desk », par un bouton dans l'atelier, ou par le tableau de bord. On le ferme par Échap, « ferme le Holo desk », ou la croix. **La caméra se coupe dès que la fenêtre se ferme.**
- **Rien d'enregistré** : ni image, ni vidéo, ni points des mains, sauf le réglage de la profondeur.
- Le chat, l'atelier, les yeux et la Live ne changent pas. Les fichiers `__golden__` ne sont pas régénérés.

## 8. Essais (sans caméra, avec de faux points de main)

- **Les gestes**, à partir de suites de points inventées : pincer sur la pièce = attrapé ; pincer à côté = rien ; tourner la main de 90° = la pièce tourne de 90° ; ouvrir = lâché ; deux mains qui s'écartent du double = cotes multipliées par 2 ; deux mains le long de l'axe X = seule la cote X change ; main perdue = la pièce ne bouge pas ; tremblement = aucun attrapé fantôme.
- **Les cotes** : de 15 × 20 × 3, étirer l'axe X par 3 donne 45 × 20 × 3 ; agrandir le tout par 2 donne 30 × 40 × 6 ; au-delà de 300, le rouge et la phrase.
- **Redessiner** : une boîte agrandie garde ses parois et ses trous (comparer les valeurs passées à `fabriquer`) ; une version est ajoutée ; « annule » redonne la précédente ; un STL importé est agrandi avec son avertissement.
- **Profondeur** : le réglage à quatre positions donne la bonne correspondance (valeurs inventées) ; une seule webcam marche en mode moins précis.
- **Sécurité** : la session de la fenêtre principale refuse toujours la caméra ; la fenêtre Holo n'autorise que la vidéo ; aucun fichier de MediaPipe n'est chargé depuis Internet (pas de CDN) ; la caméra est coupée à la fermeture ; aucun geste ne lance une impression.
- **Réglages** : `parseSettings({})` ne gagne rien ; coupé au départ, dans la Live comme dans le Jarvis d'essai.

## 9. Livrables

- La branche `claude/holo-desk`, partie de `claude/dev`. Inscription dans `AGENTS-COORDINATION.md`.
- `npm run typecheck`, `npm run lint` et `npm test` verts.
- Le rapport `rapports/<date>-holo-desk.md`, en français simple :
  - ce qui marche ;
  - **comment l'essayer** : placer les webcams, la lumière (sur les mains, pas derrière), faire le réglage de la profondeur, les gestes un par un ;
  - ce que ça prend au processeur et à la carte graphique ;
  - les limites ;
  - la licence de MediaPipe.
- Une section courte dans `CLAUDE.md`. L'installateur de Jarvis Test, **non installé**. Rien de publié, rien sur `main`.
- Le RAPPORT DE VÉRIFICATION, avec « Testé en vrai : PAS FAIT » tant que l'utilisateur n'a pas essayé devant ses webcams.
