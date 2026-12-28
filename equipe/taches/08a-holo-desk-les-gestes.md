---
statut: a-faire
pour: senior
depend-de: 08
---

# 08a — Holo desk : tenir, tourner et lâcher la pièce

Dylan l'a essayé avec ses vraies mains et deux webcams le 28 décembre au soir, dans la 5.0.85. Il est content (« un peu bluffé »), mais la pièce se manipule mal. Quatre corrections, pour la 5.0.86. Rien de tout ça ne touche la 5.0.85 à publier.

Les causes ci-dessous viennent d'une **lecture du code** par le chat, pas d'un essai : vérifie-les d'abord.

| Ce qu'il a vu | Cause probable | Ce qu'on veut |
| --- | --- | --- |
| Il ne peut pas voir la pièce sous d'autres angles | `suivreUne` tourne la pièce exactement comme la paume, et un poignet ne fait qu'un quart de tour | La pièce tourne **environ deux fois plus** que la main. Il a choisi ça plutôt qu'un geste « toupie ». Lâcher, reprendre et tourner encore doit continuer d'où elle en était. Amplifie d'une image à l'autre plutôt que depuis la prise, sinon la rotation saute vers le demi-tour. Une main immobile ne doit pas faire trembler la pièce |
| Elle reste pincée alors qu'il a ouvert les doigts | `PINCE_SORTIE` = 0,45 taille de main, soit environ 4 cm d'écart, plus 120 ms d'attente | Elle se lâche dès que les doigts s'écartent nettement, sans se lâcher toute seule quand la main tourne. Regarde aussi la vitesse d'ouverture, pas seulement l'écart |
| Elle rétrécit à force de la manipuler, et il doit s'approcher tout près de l'écran pour qu'elle grossisse | La profondeur est gardée d'une prise à l'autre (`pose0.position[2]`) et peut descendre jusqu'à `Z_MIN` ; sans réglage, une main tournée paraît plus petite, donc plus loin. Avec le réglage, « près de l'écran » sert de repère | Sa taille normale correspond à la main **posée naturellement, près de lui**, bras pas tendus. Effet de profondeur plus doux. Tourner la main ne change pas la taille. La pièce ne dérive pas de prise en prise. Revois les consignes des quatre positions du réglage dans ce sens ; un ancien réglage enregistré ne doit pas donner n'importe quoi |
| La pièce cache ses doigts : il ne sait pas si Jarvis le croit encore pincé | Le suivi lit l'image brute, donc la pièce ne devrait pas le gêner : **vérifie-le** | Pièce un peu transparente quand elle est tenue, et le pouce et l'index dessinés par-dessus, avec une marque claire « pincé » ou « ouvert » |

On garde le pincement pouce-index : la main fermée cache les doigts.

**Réussi si** : avec des mains fabriquées, une rotation de 45° de la main en donne environ 90 ; vingt prises de suite avec la main qui tourne ne changent pas la taille affichée ; le lâcher part plus tôt qu'avant, sans lâcher involontaire sur une main qui tremble ou qui tourne ; les essais actuels des deux mains (agrandir, étirer) et de « revenir » restent verts. Mets ces nombres avant et après dans la carte.

Toujours vrai : aucun geste n'imprime, rien n'est enregistré, la caméra se coupe à la fermeture. Allumer une vraie webcam demande l'accord de Dylan.

## Comment l'essayer

(rempli par le senior ; finir par une séance de cinq minutes pour Dylan, avec ses mains)

## Journal
- 29/12 (testeur) : **réservé pour Qwen 4** : les missions 5 et 6 de la carte 03c (le calcul pur, dans des fichiers neufs). Le senior garde le branchement.
