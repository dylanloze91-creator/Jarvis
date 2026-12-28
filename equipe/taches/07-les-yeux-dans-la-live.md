---
statut: a-verifier
pour: senior
depend-de: 06
---

# 07 — Les yeux dans la version commune

Construits sur `claude/dev`, à lire avec `git show` : `rapports/2026-11-27-yeux-vers-la-live.md` et les suivants. Reprends morceau par morceau, **sans fusionner `claude/dev`**. Regarde aussi `claude/fin-des-chantiers`, plus récente.

Ordre : regarder une photo et répondre, depuis le PC puis le téléphone ; les webcams ; la vidéo. Coupé par défaut, local, rien d'enregistré.

`MISSIONS-CAMERAS-HOLODESK.md` (branche `cameras-holodesk`) prévoit un service caméra partagé entre les yeux, le Holo desk et Discord : prévois sa place, ne le construis pas encore.

## Ce que j'ai compris

Montrer une photo à Jarvis et lui poser une question, depuis le PC ou le téléphone, sans que rien ne sorte du PC ni ne reste sur le disque. C'est réussi quand la réponse parle bien de la photo, que Jarvis dit quand il ne sait pas, et que rien ne change tant que c'est coupé.

Cette carte livre **la photo, du PC et du téléphone**. Les webcams et la vidéo sont dans la carte 07b.

## Comment l'essayer

Branche `claude/equipe-07-yeux` (elle contient la 02). Réserver la carte graphique : le modèle `qwen3-vl:4b-instruct` est déjà sur ce PC, il se charge pour la photo puis repart.

`node apps/desktop/scripts/essai.mjs --nouvelle --photo C:/chemin/photo.jpg "c'est quoi ce composant ?"`

| Photo et phrase | Attendu |
| --- | --- |
| une carte électronique, « c'est quoi ? » | le nom lu sur la carte, ce que c'est, ses doutes ; équipe « yeux » |
| la même, « je peux la brancher en 5 V ? » | une réponse avec la source trouvée sur Internet, et le rappel de sécurité |
| une étiquette de box **inventée**, « c'est quoi ? » | « je n'ai rien cherché sur Internet » |
| une photo floue | il dit qu'il n'est pas sûr |
| une photo, « fais-en un sticker » | l'équipe Images, pas les yeux |

Dans la vraie fenêtre : Réglages → « Les yeux » → cocher, puis joindre une photo. Sur le téléphone, un bouton 📷 apparaît alors à côté du micro. L'essai a les yeux déjà allumés.

**Essayé** : types et style sans erreur. Cœur : 6382 essais bons, 1 ignoré. Bureau : 1825 bons, 11 ignorés, **1 raté** (`phone/page.test.ts`, « montre les nouvelles d'attente ») ; ce fichier rejoué seul passe 3 fois sur 3. La page du téléphone dit « Relié » un instant avant d'avoir fini de charger la discussion : une phrase envoyée à cet instant perd sa bulle. Cet ordre de chargement n'est pas changé par cette branche. Une photo dans le vrai Jarvis d'essai, avec un faux modèle : réponse donnée, modèle rendu aussitôt, rien d'écrit dans ses données.

**Pas essayé** : le vrai modèle de vision (la qualité des réponses est donc à juger), la fenêtre à l'écran, un vrai iPhone (la page est essayée avec un faux navigateur).

**Limites** : une seule photo à la fois. Elle reste 30 minutes en mémoire, puis la bulle dit qu'elle est effacée ; « et là, à gauche ? » sans renvoyer la photo n'est pas compris. Un secret lu sur la photo (clé Wi-Fi) ne part pas sur Internet et se lit sur le PC seulement, mais la réponse reste dans la discussion enregistrée.

## Journal

- 28/12, senior. Commencée, la 06 attendant une réponse de Dylan (elle ne gêne pas celle-ci). Branche `claude/equipe-07-yeux`, qui part de la 02. Premier morceau : une photo jointe et une question, depuis le PC.
- 28/12, senior. Photo depuis le PC et le téléphone finie. Relue. Fermés : photo qui ne s'affichait pas dans la fenêtre, questions prises pour une demande d'image, mot de passe sans étiquette envoyé en recherche, secret rendu à un service en ligne au tour suivant.
- 28/12, senior. Webcams et vidéo passées dans la 07b : les cartes 04a à 04f gênent plus Dylan, je les prends avant.
