---
statut: a-faire
pour: senior
depend-de: rien
---

# 05a — Donner à la tête (Qwen 4) un contexte de 131 072 jetons

Taille choisie par la tâche 05, avec sa règle : 27 bonnes réponses sur 27 avec 99 600 jetons lus, 73 % de la vitesse de référence, 19 Go de mémoire vive libres.

- Attendu : la tête reçoit 131 072 de contexte, **toujours la même taille** d'une demande à l'autre (en changer recharge le modèle). Le petit modèle qui parle garde la sienne et reste sur l'autre carte.
- Un grand contexte est de la place, pas un but : Jarvis continue d'envoyer le résumé, la fiche et les derniers échanges, pas tout.
- Un très long texte neuf prend jusqu'à **3 min 46** avant le premier mot. L'utilisateur doit voir que Jarvis lit, et pouvoir arrêter ; aucun délai ne doit couper avant.
- Attention à la mémoire du PC : avec l'apprenti et les essais en même temps, il ne restait que 8 Go réservables cette nuit.

**Réussi si** : dans le Jarvis d'essai, une discussion longue passe par la tête sans recharger le modèle entre deux demandes, le petit modèle toujours chargé sur la 2060 ; et sur un PC où ça ne tient pas, Jarvis garde l'ancienne taille.

## Comment l'essayer

(rempli par le senior)

## Journal
