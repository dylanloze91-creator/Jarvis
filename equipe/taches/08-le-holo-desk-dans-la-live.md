---
statut: validee
pour: senior
depend-de: 07
---

# 08 — Le Holo desk dans la version commune

Codé le 4 décembre (`claude/holo-desk`, reprise dans `claude/fin-des-chantiers`), jamais réuni. Même méthode que la tâche 07, en se servant du même accès aux webcams.

Un geste ne lance jamais une impression. Rejoue des mains enregistrées ou fabriquées pour les essais automatiques. Le vrai essai est pour Dylan : prépare-lui une seule séance de quinze minutes, avec la liste de ce qu'il doit faire.

## Comment l'essayer

Branche `claude/equipe-08-holo` (elle contient la 07, la 07b et la 07c).

**Avant de fabriquer** : `npm ci`, puis copier `C:\dev\Jarvis-senior\apps\desktop\voice-assets\holo` au même endroit dans sa copie (trois fichiers, contrôlés à la construction). Sans eux, l'installateur d'essai refuse de se faire, et le dit.

### Pour le testeur, sans webcam

| À faire | Attendu |
| --- | --- |
| Réglages → « Holo desk » décoché, « ouvre le Holo desk » | « coupé », rien ne s'ouvre |
| Coché, « ouvre le Holo desk » dit depuis le téléphone | refusé, et dit |
| Deux webcams branchées, aucune choisie | aucune ne s'allume : il demande laquelle |
| La webcam notée « chambre » dans « Les yeux » | elle ne s'allume jamais et n'est pas dans la liste |
| Décocher pendant que la fenêtre est ouverte | la fenêtre se ferme |
| Une installation de la Live | pas de section « Holo desk », pas de dossier `resources\holo` |

L'essai par script, sans fenêtre, n'a pas le Holo desk. **Allumer une vraie webcam demande l'accord de Dylan.**

### Pour Dylan : une seule séance de quinze minutes

Il faut une webcam en face de toi, la lumière devant toi et pas derrière, et les mains à 40 à 70 cm. **Rien ne s'imprime, rien n'est enregistré.**

1. *(2 min)* Dans Jarvis Test Equipe : Réglages → « Holo desk » → « Activer » → Enregistrer. Demande « fais-moi une boîte de 80 par 50 par 30 ».
2. *(1 min)* Dis « ouvre le Holo desk ». S'il demande quelle webcam : bouton « Webcams ». Ta main doit apparaître dessinée sur l'image.
3. *(3 min)* **Attraper** : main ouverte sur la pièce, puis pince le pouce et l'index. Bouge, tourne le poignet, ouvre les doigts pour lâcher. Fais-le cinq fois et compte les réussites.
4. *(3 min)* **Agrandir** : deux mains pincées en diagonale, écarte. Une nouvelle version doit arriver avec ses cotes.
5. *(2 min)* **Étirer** : deux mains pincées à l'horizontale, écarte. Seule la longueur doit changer.
6. *(1 min)* **Revenir** : une main ouverte face à l'écran, une seconde. La pièce se remet en place. Referme la main, refais-le : la version d'avant revient.
7. *(1 min)* Touche Échap : la fenêtre se ferme et le voyant de la webcam s'éteint **tout de suite**.
8. *(2 min)* Dis-nous trois choses : combien de prises réussies sur cinq, si la pièce tremble ou traîne, et le nombre d'images par seconde écrit en bas.

La deuxième webcam, pour la profondeur, sera pour une autre fois.

**Essayé**, sur `9537183` : types et style sans erreur. Cœur : 6745 bons, 1 ignoré. Banc : 716 bons. Bureau : 1927 bons, 11 ignorés, **1 raté** (`phone/page.test.ts`, défaut ancien déjà noté dans IDEES.md ; rejoué seul : 3 fois bon sur 3). La vraie fenêtre, avec la fausse webcam de Chromium : la pièce et ses cotes s'affichent, micro refusé, Internet bloqué, Échap ferme et coupe la caméra ; une webcam notée « chambre » reste éteinte.

**Pas essayé** : une vraie webcam et de vraies mains, deux webcams, l'installateur d'essai, l'écran des réglages à l'œil. La vitesse n'est pas mesurée : mon essai tournait sans la carte graphique (1 image par seconde). Le 4 décembre, avec elle : environ 9 ms par image.

**Limites** : une pièce déjà changée au Holo desk s'y rouvre à sa dernière version, même si on clique sur une plus ancienne ; le bouton « Version d'avant » y revient. Les seuils des gestes sont des valeurs de départ, à régler après la séance de Dylan.

## Journal

- 28/12, senior. Commencée, sur `claude/equipe-08-holo` (partie de la 07c).
  - **Compris** : reprendre le Holo desk du 4 décembre tel quel (gestes, cotes, fenêtre à part), avec les webcams de la 07b.
  - **Choix** : seulement dans le Jarvis d'essai et coupé par défaut, comme le demande le cahier `docs/specs/holo-desk.md`. L'ouvrir dans la Live sera une décision de Dylan, après son essai.
  - **Pas de téléchargement tout seul** : le petit modèle qui suit les mains (8 Mo) ne se télécharge plus pendant une construction.
  - **Réussi si** : les essais avec de fausses mains passent, la vraie fenêtre s'ouvre avec une fausse webcam et la pièce s'affiche, la caméra se coupe à la fermeture, aucun geste n'imprime, et la Live n'a rien de neuf.
- 28/12, senior. Finie. Relue trois fois : dix-huit défauts trouvés, dix-sept fermés avec leurs essais quand c'était possible, un laissé et dit dans les limites. Les plus sérieux : la webcam par défaut de Windows s'allumait même notée « chambre », et une version récente de la pièce pouvait être écrasée. La toute dernière reprise (`9537183`) n'a pas été relue. L'ouvrir dans la Live : à décider par Dylan après sa séance.
- 28/12, 7 h 45 (testeur) : essayée dans la vraie fenêtre, avec la fausse webcam de Chromium (aucune vraie caméra allumée). **Tout ce que j'ai pu essayer est bon.**
  - Décoché : « Le Holo desk est coupé… », rien ne s'ouvre. Coché : la boîte de 80 × 50 × 30 et ses cotes s'affichent, voyant « Caméra allumée ». 21 images/s, suivi 22 ms avec la carte graphique.
  - Micro refusé, Internet bloqué ; la page n'a aucun accès au reste de Jarvis, ni à l'impression.
  - Agrandir à 100 mm : version 2. 900 mm : refusé, trop grand. Cotes illisibles ou pièce changée entre-temps : refusé. « annule » : retour à la version 1.
  - « ferme le Holo desk », ou décocher pendant qu'elle est ouverte : la fenêtre disparaît, caméra coupée.
  - Code relu : fenêtre, service, discussion. Pas essayé : de vraies mains, deux webcams, une webcam « chambre », le téléphone, l'installateur.
  - Reste avant de fusionner : la suite complète.
- 28/12, 8 h 05 (testeur) : **validée et fusionnée**, Jarvis d'essai seulement, coupé par défaut. Suite complète : cœur 6 785 bons, bureau 1 931, banc 720, aucun raté ; types et style bons. Les gestes avec de vraies mains restent à essayer : la séance de Dylan, ci-dessus.
