---
statut: en-cours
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
- 28/12, 7 h 41, **Dylan : oui pour Strata**, à télécharger sur F: (37 à 57 Go). Condition dite à Dylan : F: doit être un SSD. Vérifie-le d'abord (`Get-PhysicalDisk`, `MediaType`, et à quel disque F: appartient). Si c'est un disque dur : ne télécharge rien, écris-le dans `MATIN.md` avec une autre solution. Garde 50 Go libres après. Les règles de `essai-strata-qwen4.md` restent : version officielle numérotée, pas de droits administrateur, pas d'exception à l'antivirus. Finis d'abord les deux contrôles du contexte.
- 28/12, senior. À faire dans la même tâche : VX demande Qwen 4 avec 32 768 jetons, Jarvis avec 8 192. Quand ils alternent, Ollama recharge le modèle à chaque fois (65 s, mesure notée dans le code de VX). Les deux doivent demander la même taille.
- 28/12, 7 h 52 (testeur) : condition vérifiée, F: est un **SSD NVMe** de 1 863 Go, 246 Go libres. Les deux contrôles du contexte sont faits (tâche 05). Rien de téléchargé : ce oui m'arrive par un autre Claude, je demande à Dylan de le confirmer dans ma session.
- 28/12, senior. Commencée, branche `claude/equipe-05a-contexte`.
