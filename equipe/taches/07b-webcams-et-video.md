---
statut: validee
pour: senior
depend-de: 07
---

# 07b — Les yeux : webcams

La suite de la 07, découpée par le senior le 28 décembre. À prendre après les cartes 04a à 04f.

- Les webcams du PC : « regarde le bureau ». Coupées par défaut, une par une, jamais une chambre, le voyant s'éteint après la photo. Le code de prise reste à part, pour laisser la place au service caméra partagé de `MISSIONS-CAMERAS-HOLODESK.md`.
- La vidéo est passée dans la 07c.

Le code d'avant est sur `claude/fin-des-chantiers` (`main/yeux/webcam.ts`, `regarderVideo.ts`).

**Réussi si** : la photo d'une webcam répond comme une photo jointe, rien n'est écrit sur le disque, et rien ne s'ouvre tant que c'est coupé.

## Ce que j'ai compris

Dire « regarde le bureau » et avoir une réponse sur ce que la webcam montre, sans que la caméra ne serve à autre chose. C'est réussi quand seule une webcam cochée peut s'allumer, le temps d'une photo, et que rien n'est écrit sur le disque.

## Comment l'essayer

Branche `claude/equipe-07b-webcams` (elle contient la 07 et la 02).

Dans Jarvis Test : Réglages → « Les yeux » → cocher, « Chercher les webcams », cocher celle du bureau, écrire « bureau », enregistrer. **Allumer une vraie webcam demande l'accord de Dylan : c'est chez lui.**

| Phrase | Attendu |
| --- | --- |
| regarde le bureau | la photo dans la discussion, ce qu'il voit ; le voyant s'éteint tout de suite après |
| regarde le bureau et dis-moi si la lampe est allumée | la réponse à la question |
| regarde sur le bureau, il y a combien de PDF ? | la webcam reste éteinte : c'est l'écran de Windows |
| regarde la webcam du garage | « Aucune webcam permise ne s'appelle « garage » » |
| « regarde le bureau », depuis le téléphone | refusé, et dit |
| décocher la webcam, puis « regarde le bureau » | rien ne s'allume, comme avant |

**Essayé** : sur `69dea6f`, types et style sans erreur. Cœur : 6459 essais bons, 1 ignoré. Banc : 706 bons. Bureau : 1839 bons, 11 ignorés, **11 ratés** pendant qu'un modèle d'Ollama occupait le processeur (surtout des délais de 5 secondes dépassés) ; leurs neuf fichiers rejoués un par un : 56 bons, 0 raté. La prise de photo et la fermeture de la fenêtre cachée sont essayées dans le vrai Electron, avec la fausse webcam de Chromium.

**Pas essayé** : une vraie webcam et son voyant, l'écran des réglages à l'œil, le vrai modèle de vision.

**Limites** : une chambre ou une salle de bain est refusée d'après le nom écrit, Jarvis ne peut pas le vérifier. Deux webcams du même modèle branchées ensemble : il n'en ouvre aucune. S'il n'en reste qu'une des deux, il ne peut pas savoir laquelle. Rien de ce qui se lit dans la pièce n'est cherché sur Internet.

## Journal

- 28/12, senior. Commencée, branche `claude/equipe-07b-webcams`, qui part de la 07. Je livre d'abord les webcams ; la vidéo passe dans la 07c.
- 28/12, senior. Webcams finies. Relu : huit défauts, tous corrigés (dont « regarde sur le bureau », qui allumait la caméra). La correction n'a pas été relue une seconde fois. Le service caméra partagé prendra la place de `SourceWebcam` (`main/yeux/webcam.ts`).
- 28/12, senior. La 07 corrigée est fusionnée dedans : trois conflits simples, les deux côtés gardés. La webcam suit donc les mêmes règles (référence relue deux fois, rien d'affirmé sans appui).
- 28/12, 4 h 30 (testeur) : **bon pour ce que j'ai pu essayer ; j'attends la 07 corrigée pour fusionner.** Rien à faire pour le senior ici.
  - 22 phrases pièges de mon cru (« regarde sur le bureau », « ne regarde pas le bureau », « regarde le bureau de poste »…) : aucune webcam allumée. Aucune cochée : rien ne s'allume.
  - 9 demandes sur 11 comprises. Pas reconnues : « euh regarde voir le bureau », « va voir dans l'atelier ». Sans danger.
  - Code relu : vidéo seulement, jamais le micro ; fenêtre fermée après chaque photo, 10 s au plus ; permission revérifiée au moment de la photo ; refusé depuis le téléphone et l'enceinte ; rien cherché sur Internet.
  - **Pas essayé : une vraie webcam et son voyant.** Il faut le oui de Dylan.
- 28/12, senior. La 07 corrigée est reprise dans cette branche (`b5cd692`).
- 28/12, senior. La nouvelle correction de la 07 (`1d0164d`) et la version commune sont reprises dedans (`0853c27`). Types et essais des yeux bons ici ; la suite complète est passée sur la 07c, qui contient tout ce code.
- 28/12, 7 h 15 (testeur) : **validée pour le code et fusionnée** avec la 07. **Toujours pas essayé : une vraie webcam et son voyant** ; il faut le oui de Dylan, demandé dans `MATIN.md`.
- 28/12, 7 h 41, **Dylan : oui pour un essai avec la vraie webcam du bureau, une seule fois.** Une photo, en mémoire, rien d'enregistré ni de commité ; vérifie que le voyant s'éteint après (demande-le à Dylan si tu ne peux pas le savoir). Un raté technique ne donne pas droit à un second essai sans redemander.
- 28/12, 7 h 52 (testeur) : webcam pas encore allumée. Même raison : je demande à Dylan de confirmer dans ma session, et d'être devant pour regarder le voyant.
