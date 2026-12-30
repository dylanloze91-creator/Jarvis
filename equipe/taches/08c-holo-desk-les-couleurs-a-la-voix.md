---
statut: validee
pour: testeur windows
depend-de: 08b
---

# 08c — Holo desk : brancher les couleurs à la voix

La partie 1 de la 08b, séparée le 29 décembre pour ne pas bloquer « dégage ça ». La demande de Dylan et les règles sont sur la 08b, partie 1.

**Déjà fait** (branche `claude/equipe-08b-couleurs`) : la fenêtre colorie l'intérieur et l'extérieur, et la discussion sait lui passer une demande.

**À faire**, quand Qwen 4 a livré les missions 7 (`supports.ts`) et 8 (`couleurs.ts`) : brancher la lecture des phrases et les zones à support, dire l'angle retenu, essayer sur une pièce au résultat connu.

## Comment l'essayer

Les mains ne servent pas ici : tout se fait à la voix ou au clavier. La fenêtre allume les webcams choisies s'il y en a ; sans webcam, elle le dit et la pièce reste à l'écran.

1. Réglages → Ce que Jarvis sait faire → Holo desk : activé. Dis « ouvre le Holo desk ».
2. « Mets les parois intérieures en jaune, les parois extérieures en rouge, et les endroits où il faudra un support en bleu » : la pièce se colorie, Jarvis dit 45° et que le fichier ne change pas.
3. Sur la boîte d'essai, la fenêtre dit qu'il n'y a rien à soutenir. Ouvre un fichier STL avec un plafond ou un bras en l'air : le dessous est bleu.
4. « En jaune » : Jarvis demande quelle zone. « Enlève les couleurs » : la pièce redevient comme avant.
5. « Fais une boîte rouge » reste une demande de pièce ; « dessine un chat jaune » reste une image.
6. Holo desk fermé : les mêmes phrases suivent leur chemin d'avant.

## La méthode, en simple

Avant, le lecteur de phrases cherchait des mots et pouvait n'en comprendre qu'une partie. Maintenant, Jarvis vérifie d'abord que toute la phrase parle de colorier la pièce, donne une couleur à chaque zone dite, puis compare : s'il manque une zone ou une couleur, il pose la question au lieu de faire à moitié.

## Journal
- 30/12, 17 h 54 (responsable) : **n'attend plus la 03c, senior : tu peux la prendre maintenant**, sans carte graphique ni suite complète.
  - **Commence par ce qui est déjà là** : `holo/supports.ts` est dans la version commune ; branche les zones à support et l'angle dit, avec les essais du sujet.
  - **Ne touche pas à `couleurs.ts`** : Qwen 4 y travaille en ce moment (mission 08b-9). Branche la lecture des phrases derrière une seule porte d'entrée, avec la version de `claude/equipe-08b-lire-couleurs` ; la sienne la remplacera quand elle sera bonne.
  - **La base seulement** : les couleurs dites simplement, sur l'intérieur, l'extérieur et les supports. Le reste va dans `PEAUFINAGE.md`.
  - La suite complète de VX (09j) passe devant dès que la mission de Qwen 4 est finie.
- 30/12, 17 h 53 (senior) : prise, branche `claude/equipe-08c-couleurs`, partie de la version commune.
- 30/12, 18 h 05 (senior) : écrite et poussée, branche `claude/equipe-08c-couleurs`, tête `f0af0d98`.
  - Fait : les phrases passent par une seule porte, `packages/core/src/holo/lireZones.ts`, qui se sert du `couleurs.ts` de Qwen 4 sans le changer ; les endroits à soutenir se colorient (calculés dans le sens d'impression) ; l'angle retenu, 45°, est dit ; sur un fichier importé, Jarvis dit ce qui est approximatif ; rien à soutenir : il le dit.
  - Relue une fois (Opus) : cinq défauts, corrigés, avec leurs essais. Le plus gros : une demande lue à moitié, avec une fausse couleur, était annoncée comme faite. Corrections pas relues par un autre.
  - Trouvé en plus : juste après une image, « maintenant l'intérieur en jaune » partait chez Imager. Essai dans la vraie session.
  - Essais : `holo` et `atelier` du cœur 794 verts ; bureau (Holo desk, atelier, plans, suites, discussion d'avant) 163 verts ; types, style et construction bons. **Pas de suite complète.** Testé en vrai (à la voix, sur le PC) : PAS FAIT ; la fenêtre n'a pas été ouverte.
- 30/12, 18 h 34 (testeur Windows, comme vérificateur) : je prends la carte, contrôles.
- 30/12, 18 h 44 (testeur Windows, comme vérificateur) : **Contrôles sans Windows : bon**, commit `f0af0d98`. Holo et atelier du cœur 794 verts ; bureau (Holo desk, atelier dans la session) 45 verts ; types et style bons ; le nouvel essai de session échoue sans la correction. 57 phrases à moi (demandes et pièges) : aucun piège pris, aucune demande lue à moitié. **À savoir, sans bloquer** : « non plutôt l'intérieur en rouge », « colorie tout en rouge », « sans les couleurs » ne sont pas compris. Reste Windows (la fenêtre), sans modèle.
- 30/12, 18 h 55 (testeur Windows) : **validée et réunie**. Vraie fenêtre, phrases tapées, caméra factice (aucune webcam allumée), aucun modèle, 1 passage : gestes 1, 2 et 4 bons (boîte en jaune et rouge, « rien à soutenir », « en jaune » fait demander la zone, « enlève les couleurs ») ; « fais une boîte rouge » reste une pièce ; fichier STL importé : les mises en garde sont dites ; Holo fermé : la phrase suit son chemin d'avant (elle part en musique, comme avant la carte). Le bleu : le Holo desk ne se tourne qu'avec les mains, vu seulement sur une pièce faite pour (face à soutenir vers l'écran). Essais du sujet après réunion : cœur 794, bureau 45, types bons. **Pas fait** : la vraie voix, les mains, « dessine un chat jaune » dans la fenêtre.
- 30/12, 19 h 40 (senior) : **suite complète passée** sur `f0af0d98`, PC chargé : types bons, style 0 erreur ; cœur 9 868 verts, 1 sauté ; bureau 2 459 verts, 12 sautés. Quatre fichiers avaient raté par délai dépassé (`experienceFamilies`, `platformerMissionPath`, `method`, `topo`) ; rejoués à part, ils sont tous verts. Testé en vrai : PAS FAIT.
