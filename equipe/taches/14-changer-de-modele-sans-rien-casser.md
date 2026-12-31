---
statut: validee
code: pret
controle: bon
repare: correcteur
pour: testeur
depend-de: 11b, 11d
---

# 14 — Changer de modèle sans rien casser

Oui de Dylan le 29 décembre, « **pas une priorité** » : après le bureau (13), VX (09j) et les cartes 11a, 11b et 11d.

Le modèle local n'est que le moteur du moment. Aujourd'hui, le nom de Qwen 4 est écrit dans une vingtaine de fichiers de `apps/desktop/src` et `packages/core/src` (compte rapide du chat, à refaire).

1. **Un seul endroit** dit quel modèle sert à quoi (la tête, le code, la petite discussion) et ce qu'il sait faire : contexte, images, outils, réflexion. Le reste du code demande « la tête », jamais « Qwen 4 ». Les réglages déjà enregistrés continuent de marcher.
2. **À l'écran et à la voix : « Jarvis »**. Le nom du modèle ne se lit que dans les réglages et le détail. « Demande à Qwen 4 » reste compris.
3. **L'examen** : dans les réglages, un modèle déjà installé passe les bancs existants (dialogue, bonne équipe, outils, code), et Jarvis montre l'ancien et le nouveau côte à côte, en mots simples. Dylan choisit ; rien ne change tout seul. Revenir à l'ancien : un clic.
4. Télécharger un modèle demande toujours son accord.

**Réussi si** : avec un autre modèle déjà présent sur le PC, tout Jarvis marche après ce seul réglage, sans une ligne de code ; mémoire, discussions et outils sont les mêmes ; aucun nom de modèle ne reste hors de cet endroit, des réglages et des essais (vérifié par un essai automatique).

## Comment l'essayer

Branche `claude/equipe-14-modeles` (partie de la 15c). Il faut Windows, Ollama, et deux modèles installés.

1. **Rien n'a changé pour toi** : Jarvis d'essai avec tes réglages d'aujourd'hui. Une phrase simple, « demande à Qwen 4 de me faire un plan », un long texte collé, une petite mission de code. Dans `ollama ps`, la tête garde 131 072 jetons et le petit modèle 8 192.
2. **À l'écran et à la voix** : pendant que la tête travaille, on lit « Je charge mon grand modèle… » puis « Je réfléchis… », jamais un nom. Le nom se voit en passant la souris sur la pastille d'équipe, et dans Système.
3. **La page** : Réglages → Cerveau → « Les modèles de Jarvis ». Choisis un autre modèle installé pour la tête, repose les questions du point 1 : c'est lui qui répond, sans redémarrer. « Revenir à… » remet l'ancien d'un clic.
4. **L'examen** : même page, choisis un modèle, « Passer l'examen ». Lance-le aussi sur la tête : les deux colonnes s'affichent, avec un avis en une phrase. Parle à Jarvis pendant l'examen : il s'arrête et le dit. Ouvre un jeu : pareil.
5. **Le code dans l'examen** n'est noté que si la copie de travail de Développeur est prête (il est vérifié par TypeScript). Sinon la ligne dit « pas vérifié ».

À savoir :
- Un modèle jamais mesuré, choisi comme tête, lit 65 536 jetons au plus. Prudence de ma part, à mesurer.
- Si la tête et la discussion ont le même modèle, il garde 8 192 : sinon la discussion déborderait de la petite carte. La page le dit.
- VX garde son propre modèle : quand la tête de Jarvis change, le montage ne change pas. À faire dans VX si Dylan le veut.
- Une étiquette de Qwen 4 autre que celle d'origine, choisie à la main, reçoit maintenant le grand contexte (avant : 8 192).

## Journal
- 31/12, 1 h 07 (responsable) : au **développeur du bureau**, tout de suite, à côté de la 5.0.86 (Dylan : on avance toutes les autres tâches). Elle n'attend plus la 09j. Pars de `claude/equipe-15c-la-nuit`, qui contient déjà la 11b et la 11d. Finie : rangée, `code: pret`.
- 31/12, 2 h 14 (bureau) : prise, branche `claude/equipe-14-modeles`. Compris ainsi : le jour où un meilleur modèle sort, Dylan le choisit dans une page des réglages, et rien d'autre ne bouge. Un dossier `packages/core/src/modeles/` devient le seul à connaître des noms ; ce qu'un modèle inconnu sait faire se lit dans Ollama.
- 31/12, 2 h 58 (bureau) : rangée, `claude/equipe-14-modeles` @ `1a8bbc1c`.
  - **Fait** : `packages/core/src/modeles/` est le seul endroit qui connaît des noms de modèles, un essai lit tout le code et le vérifie ; page « Les modèles de Jarvis » (tête, discussion, code, « Revenir » d'un clic) ; examen côte à côte, avec des phrases des bancs déjà faits ; « Jarvis » partout à l'écran et à la voix, « Demande à Qwen 4 » toujours compris.
  - **Contrôles** : cœur 10 288 verts ; bureau 2 554 verts et les 17 rouges connus sous Linux ; types, style et construction bons ; `__golden__` pas touchés ; deux relectures (dix défauts, puis quatre), tous réparés avec leurs essais ; page regardée.
  - **Pas essayé** : Windows, un vrai Ollama, un vrai deuxième modèle, Strata, la voix. Les notes de l'examen avec de vrais modèles restent à voir.
- 31/12, 3 h 31 (correcteur, comme vérificateur) : je prends les contrôles d'avance de `1a8bbc1c`.
- 31/12, 3 h 48 (correcteur, comme vérificateur) : **Contrôles d'avance : bon**, commit `1a8bbc1c`. Changement puis « Revenir » essayés sur plusieurs réglages (tête, discussion, code) : tout revient à l'identique. L'examen ne prend qu'un modèle installé, ne télécharge et ne change rien. Types et style sans erreur, cœur 10 290 verts, bureau 2 554 verts et les 17 rouges connus sous Linux. Fusion avec `claude/equipe` sans conflit. **À reprendre avant de réunir** : la réparation de la 15a (`d2ae2976`) et celle de la 11d (`ba78a73d`). À savoir, sans bloquer : un modèle sans outils peut être choisi comme tête, la page écrit seulement « sans outils ». Pas essayé : Windows, la page à l'écran, un vrai Ollama.
- 31/12, 4 h 48 (testeur Windows) : je prends l’essai d’avance Windows de `1a8bbc1c` (page des modèles, faux Ollama, aucun vrai modèle).
- 31/12, 4 h 54 (testeur Windows) : **Essai d'avance : à corriger**, commit `1a8bbc1c`, rien réuni.
  - **À corriger (un seul point)** : sous Windows, `packages/core/src/modeles/aucunNom.test.ts` est rouge (42 lignes, toutes des commentaires). Cause : les fichiers y ont des fins de ligne CRLF, `source.split('\n')` laisse un `\r`, et le retrait des commentaires `//` ne marche plus. Avec `split(/\r?\n/)`, essayé sans rien enregistrer : 2 sur 2 verts. Sans ça, la publication, qui se fait sous Windows, serait arrêtée.
  - **Bon sous Windows** (faux Ollama, aucun vrai modèle) : construction et types ; autres essais du dossier des modèles 46 verts ; bureau (modèles, Strata, VX, topo, idées, contexte) 241 verts, 1 sauté. Page des modèles : changer la tête, la discussion et le code, la réponse vient bien du modèle choisi sans redémarrer ; « Revenir » remet l'ancien ; même modèle pour les deux : 8 192 et la page le dit ; tête d'origine 131 072. Examen : progression, « Arrêter », arrêt quand on parle, comparaison des deux, aucun téléchargement demandé.
  - **Pas essayé** : un vrai Ollama, les vraies notes d'examen, le jeu ouvert pendant l'examen, la mission de code, la voix.
- 31/12, 5 h 33 (correcteur) : je prends la réparation de l'essai rouge sous Windows (`aucunNom.test.ts`), sur `claude/equipe-14-modeles`.
- 31/12, 5 h 51 (correcteur) : **réparé sur `claude/equipe-14-modeles`, `f5853cd1`. À contrôler** (pas par le correcteur).
  - **Reproduit puis vérifié** : un essai avec des fins de ligne Windows était rouge avant, vert après. Seul l'essai `aucunNom.test.ts` change, pas Jarvis.
  - **Cause** : le découpage en lignes gardait le retour chariot, et les commentaires `//` n'étaient plus retirés.
  - **Autres cas du même genre** : toute la branche recopiée avec des fins de ligne Windows, sous Linux. Cœur 10 291 verts, 2 sautés ; bureau, les dossiers touchés par la 14 (modèles, idées, topo, VX, Strata, contexte) 239 verts. La suite complète du bureau n'a pas été finie ainsi (trop longue).
  - Types bons, style 0 erreur. Pas essayé : un vrai Windows.
  - **Branches à la suite** : aucune pour l'instant (la 15g n'est pas commencée ; elle partira de `f5853cd1`). Les reprises de la 15a et de la 11d, notées plus haut, restent à faire avant de réunir.
- 31/12, 6 h 03 (vérificateur) : je prends le contrôle de la réparation `f5853cd1`.
- 31/12, 6 h 30 (vérificateur) : **Contrôles d'avance : bon**, commit `f5853cd1`. Seul l'essai `aucunNom.test.ts` a changé depuis `1a8bbc1c`. Toute la branche recopiée avec des fins de ligne Windows : l'ancien essai est rouge, le nouveau vert, et il voit toujours un nom de modèle ajouté exprès ; 12 autres cas (fins de ligne mélangées, commentaires, dernière ligne, fichier vide) bons. Types et style sans erreur, cœur 10 291 verts (2 sautés), bureau 2 554 verts et les 17 rouges connus sous Linux. Fusion avec `claude/equipe` sans conflit. **Reste sous Windows** : rejouer `aucunNom.test.ts` une fois. La reprise des réparations de la 15a et de la 11d, avant de réunir, reste à faire.
- 31/12, 7 h 08 (responsable) : la 5.0.86 est publiée, la carte entre dans la version d'après. Rien à refaire : reprendre les réparations de la 15a, de la 11b et de la 11d une fois ces cartes bonnes, repasser les essais, puis `a-verifier`.
- 31/12, 8 h 49 (bureau) : je reprends les réparations de la 11b, de la 11d, de la 15a et de la 15c dans `claude/equipe-14-modeles`.
- 31/12, 9 h 05 (bureau) : **réparations reprises, rangée, code prêt**, `claude/equipe-14-modeles` @ `fc8c8bd6`. Elle réunit la 15c à jour (`ec18f81d`), donc la 11b corrigée, la 11d, la 15a et la 15e, sans conflit. Aucun autre code changé.
  - **Essais** : cœur 10 734 verts, 2 sautés, dont `aucunNom.test.ts` (aucun nom de modèle n'est revenu avec le code des autres cartes) ; bureau 2 610 verts et les 17 rouges connus sous Linux ; types bons, style 0 erreur ; l'application se construit.
  - **À contrôler** : la réunion seulement. **Sous Windows** : rejouer `aucunNom.test.ts` une fois. Pas essayé : un vrai Ollama, les vraies notes d'examen.
  - **À savoir** : elle ne contient ni la 15b ni la 15f. **Responsable** : `quand:` à retirer pour l'ouvrir au contrôle ; à réunir en dernier.
- 31/12, 9 h 37 (vérificateur) : je prends le contrôle de la reprise des réparations (`controle: a-refaire`).
- 31/12, 9 h 56 (vérificateur) : **Contrôles d'avance : bon**, commit `fc8c8bd6`. Rien réuni.
  - **Fait** : la réunion est automatique, sans aucune retouche à la main (vérifié). Types bons ; style 0 erreur (3 avertissements) ; cœur 10 734 verts, 2 sautés ; bureau 2 610 verts, 13 sautés, les 17 rouges connus sous Linux. `aucunNom.test.ts` vert avec des fins de ligne Windows.
  - **Pour réunir** : depuis que la 15b est dans la version commune, il y aura des conflits dans `index.ts`, `session.ts` (bureau) et `unifiedChatSubmit.ts` : garder les deux côtés. La 15c reprise ici (`ec18f81d`) est jugée bonne par le correcteur.
  - **Pas essayé** : Windows, un vrai Ollama.
- 31/12, 10 h 07 (responsable) : `quand:` retiré, la carte entre dans la version d'après. Contrôles bons : ils valent si le code n'a pas changé. Testeur, à réunir dans l'ordre 11b, 11d, 15f, 15c, 14. En dernier.
- 31/12, 11 h 47 (testeur) : suite complète sous Windows en cours sur la 15f réunie ; je prends ensuite la réunion de la 15c, puis de la 14.
- 31/12, 12 h 28 (testeur) : **validée et réunie** (`09a93591`), sans conflit après la 15c ; suite complète sous Windows (`b1f66526`) : cœur 11 028, bureau 2 674, aucun rouge ; types bons, style 0 erreur. `aucunNom.test.ts` vert sous Windows, tickets compris.
  - **Avec de vrais modèles** (petits, Ollama d'essai) : la discussion passée à `qwen2.5:3b` répond avec lui, sans redémarrer ; « Revenir » remet `qwen3.5:4b`, vu dans la mémoire d'Ollama.
  - **L'examen** : parler à Jarvis l'arrête, et il le dit. Fini en 16 s et 1 min 30 ; `qwen2.5:3b` : discuter 8 sur 9, équipe 13 sur 20, outils 3 sur 3 ; `gemma3:4b` : 7 sur 9, 15 sur 20, outils 0 sur 3 (il n'en a pas, c'est dit).
  - **À savoir, sans bloquer** : la note de code est sur 1 pour l'un et sur 2 pour l'autre.
  - **Pas essayé** : l'examen du vrai Qwen 4, un jeu ouvert pendant l'examen, la page cliquée à la souris (appelée par ses commandes), une mission de code.
