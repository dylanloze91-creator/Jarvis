---
statut: a-faire
pour: senior
depend-de: 09b, 09i
---

# 09j — Jarvis est l'IA entière, VX est une de ses applications

Décision de Dylan, le 28 décembre : **toute l'IA s'appelle Jarvis**. Qwen n'est que le modèle du moment. VX garde sa fenêtre, sa timeline et son aperçu, et s'utilise comme un vrai logiciel de montage ; mais **la discussion dans VX, c'est Jarvis qui la tient**, avec la même mémoire et la même discussion que partout ailleurs.

Ce qu'il veut faire : dire ce qu'il veut (« coupe les silences », « zoome sur la voiture »), voir le résultat tout de suite dans l'aperçu, dire « non, reviens comme avant », et modifier à la main quand il veut. Pas de génération de vidéo pour l'instant.

**D'abord une page**, dans `docs/specs/jarvis-et-vx.md`, avant tout code :

- ce qui existe : VX a aujourd'hui sa propre discussion et parle lui-même à Qwen 4. Pars des petits fichiers de la 09 et 09b, et dis franchement s'ils suffisent pour une vraie conversation avec aperçu, ou s'il faut un lien direct, sur le PC seulement ;
- le partage : VX expose ses commandes de montage et l'état du projet ; Jarvis comprend, choisit la commande, vérifie le résultat ;
- **le même montage pour les deux** : un changement fait à la main est vu par Jarvis, qui ne le défait jamais. Une demande s'annule d'un seul coup ;
- VX sans Jarvis ouvert : le montage à la main marche toujours, et la discussion dit pourquoi elle ne répond pas ;
- l'ordre des étapes, chacune utilisable seule, sans jamais laisser VX moins bon qu'avant.

Statut `attend-dylan` une fois la page écrite : résume-la en dix lignes simples. Dans VX, travaille sur une branche à part ; rien de privé de VX ici.

**Réussi si**, à la fin : dix demandes de montage à la suite, mélangées à trois retouches à la main, donnent le bon montage, et aucune retouche n'est perdue.

## Comment l'essayer

(rempli par celui qui construit)

## Journal

