---
statut: validee
pour: senior
depend-de: 08
---

# 09 — Jarvis et VX se parlent

Les deux se servent de Qwen 4 sur la même carte graphique. VX est un autre dépôt, privé (`vx`, branche `dev`) ; trouve sa copie sur le PC et lis son `AGENTS.md`.

1. **Partager Qwen 4** : un seul des deux s'en sert à la fois ; l'autre attend son tour et le dit.
2. **Se parler** en local seulement : Jarvis sait si VX est ouvert et où en est un montage, et lui transmet une demande.

Écris d'abord une page `docs/specs/jarvis-et-vx.md`, avec le chemin le plus simple. Rien de privé de VX dans le dépôt public. Dans VX, travaille sur une branche à part.

## Comment l'essayer

**Préparer** (testeur, carte graphique réservée) : Jarvis d'essai sur `claude/equipe-09-vx` ; VX lancé depuis `D:\app montage\vx-jarvis`, branche `jarvis/partage-qwen4`, avec un projet d'essai, jamais un vrai projet de Dylan. Cocher « Partager Qwen 4 avec VX » dans Jarvis (Réglages, « VX, le montage ») et « Partager Qwen 4 avec Jarvis » dans VX.

| À faire | Attendu |
| --- | --- |
| Dans VX : « fais-moi un montage de ces rushs ». Tout de suite après, dans Jarvis : « réfléchis bien, compare-moi deux alimentations de 1000 watts » | Jarvis écrit « VX se sert de Qwen 4 : j'attends mon tour… », puis répond. VX finit aussi. |
| L'inverse : Jarvis d'abord, puis une demande dans VX | VX écrit « Jarvis se sert de Qwen 4 : j'attends mon tour… », puis répond. |
| Pendant l'attente, « Arrêter » | La demande s'arrête aussitôt. |
| Pendant que VX travaille : « quelle heure est-il ? » dans Jarvis | Réponse tout de suite, sans attendre. |
| Fermer Jarvis d'un coup pendant qu'il répond (gestionnaire des tâches), VX attend | VX reprend en moins d'une minute, en général tout de suite. |
| Les deux cases décochées | Tout est comme avant ; le dossier `%LOCALAPPDATA%\Jarvis-VX` n'est pas créé. |

**Essayé**. Jarvis, `f25b89d` : types et style sans erreur, cœur 6785 bons, banc 720 bons, bureau 1946 bons et **1 raté** (`platformerMissionPath.test.ts`, mode Développeur, pas touché ici ; bon 2 fois sur 2 rejoué seul). VX, `ad12ea8` : types et couches sans erreur, 947 essais bons, l'application se construit. Le vrai code de Jarvis contre le vrai code de VX, dans deux programmes : jamais les deux à la fois, chacun passe à peu près à son tour, et Jarvis arrêté d'un coup, VX repart en moins d'une seconde (ce dernier point mesuré avant les corrections).

**Pas essayé** : le vrai Qwen 4, les vraies fenêtres, la voix et l'enceinte.

**Limites** :
- Pendant une analyse ou un montage automatique, VX n'écrit son attente que dans son journal.
- En ligne de commande, VX ne partage que si `VX_PARTAGE_QWEN4=1`.
- Dans Jarvis, les missions du mode Développeur, l'atelier 3D et les questions d'un mot (« est-ce pour moi ? ») ne prennent pas le tour.
- Jarvis et VX demandent deux tailles de contexte différentes : Ollama recharge Qwen 4 quand ils alternent, environ une minute. À régler dans la 05a.

**Côté VX** : rien n'est fusionné dans `dev`. La branche `jarvis/partage-qwen4` attend ton essai, puis l'accord de Dylan.

## Journal
- 28/12, senior. Commencée, branche `claude/equipe-09-vx`, qui part de la version commune ; dans VX, une branche à part.
  - **Compris** : un seul des deux se sert de Qwen 4 à la fois, l'autre attend et le dit ; Jarvis sait si VX est ouvert et où en est un montage ; il lui transmet une demande.
  - **Chemin** : de petits fichiers dans un dossier de Windows, sans port ni réseau. Page `docs/specs/jarvis-et-vx.md`.
  - **Trouvé** : VX prend déjà le Qwen 4 chargé par Jarvis. Il manque l'attente dite, et l'état du montage.
  - **Réussi si** : deux demandes en même temps, la seconde le dit, attend, puis répond ; un programme arrêté d'un coup ne bloque pas l'autre plus d'une minute ; « où en est mon montage ? » est juste ; une demande transmise s'annule avec Ctrl+Z.
- 28/12, senior. Finie pour le point 1, partager Qwen 4 ; le point 2 est la carte 09b. Relue deux fois : onze défauts trouvés, dix corrigés, un laissé et dit dans les limites. Le plus sérieux : après dix minutes d'attente, Jarvis passait devant sans le dire. Les dernières corrections (`dd2d02a`, et `ad12ea8` dans VX) n'ont pas été relues.
- 28/12, 9 h 35 (testeur) : **validée et fusionnée côté Jarvis**, coupée par défaut. Vrai Qwen 4, vrai code de Jarvis (Jarvis d'essai) contre vrai code de VX (son cerveau et son tour, lancés par un script à moi, sans projet ouvert). Un passage par cas :
  - VX d'abord : Jarvis dit « VX se sert de Qwen 4 : j'attends mon tour » pendant toute l'attente (2 min 37), puis répond. Jarvis d'abord : VX le dit et passe 0,4 s après.
  - Pendant que VX travaille : l'heure en 0,4 s, une blague en 20 s. Arrêt pendant l'attente : le fichier d'attente disparaît aussitôt, VX finit sans gêne.
  - Jarvis tué en pleine réponse : VX a le tour en 0,5 s, **mais sa demande échoue** (« Le fournisseur d'IA est indisponible ») : le serveur de Qwen 4 est à Jarvis et s'arrête avec lui. Mon script ne donnait à VX que ce serveur ; dans VX, il doit passer sur le serveur habituel. Ce passage n'est pas essayé.
  - Case décochée : réponse normale, aucun dossier créé.
  - Alterner coûte cher : environ 1 min 20 de rechargement à chaque passage de VX à Jarvis (deux tailles de contexte). À régler avec la 05a.
  - Suite : cœur 6 785, banc 720, bureau 1 946 bons et 1 raté (`phone/page`, pause fixe de 80 ms, PC chargé, aucun code de la 09 dedans) ; rejoué seul, 3 fois sur 3 bon.
  - **Pas essayé** : les deux cases à cocher à l'écran, la fenêtre de VX, un vrai montage, la voix. La branche `jarvis/partage-qwen4` de VX attend l'accord de Dylan pour aller dans `dev`.
