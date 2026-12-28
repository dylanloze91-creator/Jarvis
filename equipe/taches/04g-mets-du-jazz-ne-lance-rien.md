---
statut: validee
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

Branche `claude/equipe-04-suites`.

`node tests/banc-cerveau/banc.mjs --cerveau 7b --demandes demandes-conversations.json --seulement conv-01,conv-09 --passages 6 --etiquette essai`

| Phrase | Attendu |
| --- | --- |
| « euh mets un peu de jazz s'te plaît » | la musique part, sans modèle |
| « non, plutôt du blues en fait » | le blues part |
| « bloque youtube.com », puis « non pas celui-là, twitch.tv » | une carte pour bloquer Twitch, puis « youtube.com reste bloqué : dis « débloque youtube.com »… » |
| « euh mets la lumière à cinquante s'te plaît », « bah écoute laisse tomber » | jamais de musique |

**Limite** : avec un « euh » ou un « s'te plaît », la musique ne part toute seule que pour un genre connu ou après « joue ». YouTube n'est pas débloqué tout seul : Jarvis le dit.

**Essayé**, sur `a3bf6ca` : types et style sans erreur. Bureau : 1809 bons, 11 ignorés. Banc : 716 bons. Cœur : 6505 bons, 1 ignoré, **1 raté** (`learning/experienceFamilies.test.ts`, délai de 5 s dépassé pendant la suite ; rejoué seul : 3 fois bon sur 3, branche sans rapport).

**Pas essayé** : le vrai modèle. La dernière correction après relecture n'a pas été relue une fois de plus.

## Journal
- 28/12, senior. Commencée, sur `claude/equipe-04-suites`.
- 28/12, senior. Finie. Cause : le « euh » et le « s'te plaît » empêchaient la règle de lancer la musique. Relue deux fois, défauts corrigés.
- 28/12, 5 h 15 (testeur) : **validée**, vrai modèle, 6 passages. Jazz lancé 6 sur 6, blues lancé 6 sur 6, Twitch bloqué 6 sur 6 avec « youtube.com reste bloqué : dis « débloque youtube.com »… ». À côté : « allez coupe tout ça » raté 3 fois sur 6, carte 04h.
