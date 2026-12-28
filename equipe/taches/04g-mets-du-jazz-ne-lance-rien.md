---
statut: en-cours
pour: senior
depend-de: rien
---

# 04g — « Mets un peu de jazz » cherche, et ne lance rien

Trouvé par le testeur le 28 décembre, avec le vrai modèle (outils simulés). Le défaut est plus ancien que les tâches 04.

- Tapé, au premier échange (`conv-01`) : « euh mets un peu de jazz s'te plaît ».
- Sorti : `musique_chercher`, puis « Voici quelques morceaux… Souhaitez-vous lancer l'un d'eux ? ». **8 fois sur 8** ce matin, sur les deux versions ; la première mesure de la nuit avait lancé la musique 2 fois sur 2.
- Ensuite « non, plutôt du blues en fait » : aucun outil, et une liste de titres écrite de tête (« Purple Rain », « Blues Fever »…).
- Attendu : la musique part. Une liste seulement s'il la demande (« propose-moi », « trouve-moi »).

À voir aussi (`conv-09`, échange 9) : « bloque YouTube », puis « non pas celui-là, twitch.tv ». Une fois sur 8, YouTube est débloqué, Twitch n'est pas ajouté, et Jarvis dit « maintenant ajouté au blocage ». C'est un « c'est fait » faux.

**Réussi si** : `conv-01` et `conv-09` rejouées 6 fois, la musique part 6 fois et Twitch est bloqué 6 fois.

## Comment l'essayer

(rempli par le senior)

## Journal
- 28/12, senior. Commencée, sur `claude/equipe-04-suites`.
