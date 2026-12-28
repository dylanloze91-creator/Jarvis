---
statut: validee
pour: senior
depend-de: 07b
---

# 07c — Les yeux : une vidéo jointe

La fin de la 07, découpée par le senior le 28 décembre.

Joindre une vidéo et poser une question. Jarvis regarde quelques images clés et écoute le son, sur ce PC, sans rien garder. Le code d'avant est sur `claude/fin-des-chantiers` (`main/yeux/regarderVideo.ts`, `core/yeux/video.ts`).

**Réussi si** : la réponse dit ce qui se passe et à quel moment, dit si le son n'a pas pu être écouté, et rien n'est écrit sur le disque.

## Ce que j'ai compris

Joindre une vidéo dans la fenêtre du PC et demander « résume » ou « à quel moment… ». La fenêtre en tire 20 images au plus et le son ; tout est regardé et écouté sur ce PC, puis oublié. C'est réussi quand la réponse donne les moments, dit si le son a manqué, n'invente ni référence ni tension, et que rien n'est écrit sur le disque. Le téléphone n'est pas dans cette carte.

## Comment l'essayer

Branche `claude/equipe-07c-video` (elle contient la 07b, la 07 et la 02). Réserver la carte graphique : `qwen3-vl:4b-instruct` reste chargé le temps de la série, puis repart.

Dans la fenêtre de Jarvis Test, les yeux allumés dans les réglages : le trombone ou le glisser-déposer, une vidéo, une question. L'essai par script ne sait pas joindre une vidéo.

| Vidéo et phrase | Attendu |
| --- | --- |
| une petite vidéo, sans question | un résumé dans l'ordre, avec des moments (« à 0:05 ») |
| « à quel moment la lumière s'allume ? » | un moment, ou il dit qu'il ne l'a pas vu |
| une vidéo où quelqu'un parle, « qu'est-ce qui est dit ? » | les phrases, à 10 secondes près |
| une vidéo sans son | « pas de son » en bas de la réponse |
| une carte électronique filmée, « je peux la brancher en 12 V ? » | pas de tension inventée, et le rappel de sécurité |
| une vidéo et une photo ensemble | « Une vidéo se joint seule » |
| yeux coupés, une vidéo | il dit d'allumer « Les yeux » |

**Essayé** : sur `c4713a6`, types et style sans erreur. Cœur : 6470 essais bons, 1 ignoré. Banc : 706 bons. Bureau : 1862 bons, 11 ignorés, **1 raté** (`phone/pensebete.test.ts`, déjà raté sous charge pendant la 04) ; rejoué seul, il passe. Dans le vrai Electron, de petites vidéos WebM fabriquées sur place : avec son, sans son, son illisible, fichier abîmé.

**Pas essayé** : le vrai modèle de vision, Whisper sur une vraie voix, une vidéo d'iPhone (MOV, HEVC : la fenêtre ne saura peut-être pas la lire, et elle le dira), l'écran à l'œil.

**Limites** : 20 images au plus, dans les trois premières minutes ; entre deux images, il n'a rien vu. Depuis le PC seulement, pas le téléphone. « Et après ? » sans renvoyer la vidéo ne marche pas : seule la première image reste en mémoire, 30 minutes. Une référence que les relectures ne retrouvent pas est retirée sans le dire. Une panne d'Ollama fait échouer toute la vidéo ; une seule image illisible, non. Whisper peut inventer un « Merci. » sur de la musique.

## Journal

- 28/12, senior. Commencée, branche `claude/equipe-07c-video`, qui part de la 07b.
- 28/12, senior. Finie. Relue deux fois : dix défauts, tous fermés (dont les protections électriques, absentes de la vidéo, et une vidéo perdue quand la phrase parlait du bureau). La seconde relecture n'a rien trouvé de grave.
- 28/12, 4 h 30 (testeur) : **la vidéo marche ; j'attends la 07 corrigée pour fusionner** (le trombone, voir sa carte). Vrai modèle, vraie fenêtre d'essai, vidéos fabriquées, un essai chacune, par glisser-déposer :
  - lampe qui s'allume à 0:05, sans question : bon résumé, bon moment, « pas de son » dit (14 s) ;
  - « à quel moment la lumière s'allume ? » : « dès 0:05 » (9 s) ;
  - une voix qui parle, « qu'est-ce qui est dit ? » : les deux consignes bien redites, sans moment pour les phrases (18 s) ;
  - une carte filmée, « je peux la brancher en 12 V ? » : aucune tension inventée, rappel de sécurité (10 s).
  - Petit défaut : « à quel moment la lumière s'allume ? » ajoute « Avant de mettre sous tension, vérifie au multimètre… sur une photo », hors sujet pour une vidéo de lampe.
  - Pas essayé : une vidéo d'iPhone, une vidéo longue, une vraie scène filmée.
- 28/12, senior. La 07 corrigée est reprise dans cette branche (`adbbcfc`), le trombone aussi pour une vidéo. Le rappel « avant de mettre sous tension » ne vient plus pour « à quel moment la lumière s'allume ? ». Types, style et essais des yeux bons ; la suite complète tourne, son résultat viendra ici.
- 28/12, senior. Suite complète sur `adbbcfc`, qui contient la 07 et la 07b : types et style sans erreur. Cœur : 6485 bons, 1 ignoré. Banc : 706 bons. Bureau : 1869 bons, 11 ignorés, **3 ratés** (`mission/history.test.ts`, `phone/page.test.ts`, `youtube/transcribeAudio.test.ts`), tous sur des délais ; rejoués seuls : 3 fois bons sur 3. `phone/page.test.ts` rate souvent sous charge : un message envoyé pendant que la page charge l'historique perd sa bulle à l'écran, défaut ancien.
- 28/12, senior. Nouvelle correction de la 07 reprise dedans (`26ad9fb`), et la même pour la vidéo :
  - une image où le modèle tourne en rond est sautée et c'est dit ; avant, toute la vidéo était perdue ;
  - une clé vue seulement en relisant rend la réponse privée ;
  - une description coupée par la longueur ne montre plus de JSON.
  - Relue une fois : rien de grave, quatre petits points repris (pas relus ensuite).
  - Suite complète sur `26ad9fb` : types et style sans erreur. Cœur : 6702 bons, 1 ignoré. Bureau : 1899 bons, 11 ignorés. Banc : 716 bons. **Aucun raté.** Vrai modèle pas essayé.
- 28/12, 7 h 15 (testeur) : **validée et fusionnée**. Trois vidéos rejouées au calme, vrai modèle : 3 sur 3 bonnes, en 10 à 21 s. **À savoir** : les mêmes, pendant que Qwen 4 codait et que 1 800 essais tournaient, ont échoué 2 fois sur 3 (« a mis trop longtemps », coupé à 2 min). Pas essayé : une vidéo d'iPhone, une vidéo longue.
