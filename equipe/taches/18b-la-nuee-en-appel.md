---
statut: a-verifier
pour: testeur
auteur: bureau
depend-de: 18
---

# 18b — La Nuée en appel, et sur le téléphone

La suite de la 18, après elle. Modèle : les quatre images `appel-*.jpg` et le dossier `telephone/` de `docs/specs/interface/furtif-suite/nuee-bleue/`.

1. **L'appel en plein écran** : quand Dylan parle à Jarvis à la voix, la sphère attend, écoute, réfléchit et parle ; son bord suit la vraie voix, la sienne puis celle de Jarvis. L'équipe qui travaille s'allume en or : la vraie, jamais une équipe inventée.
2. Trois boutons : micro, discussion, raccrocher. Raccrocher coupe vraiment l'écoute. La discussion écrite reste à un clic.
3. **Le téléphone** : même aspect, pour la discussion. L'appel seulement si la page a vraiment la voix aujourd'hui ; sinon, écris ce qui manque, sans faux bouton.
4. Mêmes règles que la 18 : réglage « Aspect », rien ne change sans lui, un seul micro ouvert, rien d'enregistré ni d'envoyé, une carte à valider passe devant la sphère, et rien pendant un jeu.

**Réussi si** Dylan tient une conversation de cinq minutes à la voix en regardant la sphère, sans que le son coupe ni que Jarvis réponde plus lentement.

## Journal
- 31/12, 11 h 42 (responsable) : écrite, après la 18.
- 31/12, 14 h 11 (bureau) : prise, sur `claude/equipe-18b-appel`, partie de la 18c. Compris ainsi : Dylan appuie sur « Appeler », parle à Jarvis sans dire « Jarvis » à chaque fois, voit la sphère suivre sa voix puis celle de Jarvis, et raccroche pour de bon. Réussi quand cinq minutes de conversation passent sans coupure et sans attente en plus.
- 31/12, 14 h 38 (bureau) : **finie, à vérifier**, `claude/equipe-18b-appel`, commit `26a5b1a0`, par-dessus la 18c ; `claude/equipe` y est réunie.
  - **Ce que Dylan verra** : aspect Nuée allumé, « Appeler » en haut. La sphère attend, écoute, réfléchit (l'équipe qui travaille se lève en or, avec son nom) et parle ; la pièce de l'atelier flotte au milieu. « Micro », « Discussion » (l'appel continue, la discussion et son brouillon sont là), « Raccrocher ». Images : `docs/specs/interface/construit/appel.jpg`, `appel-petite.jpg`, `telephone.jpg`.
  - **Comment c'est fait** : la même écoute et la même voix qu'avant, sans « Jarvis » à chaque phrase. Un seul micro. Une minute sans un mot : « Jarvis » redevient nécessaire, la règle « jamais d'écoute sans fin » tient. Raccrocher ferme le micro s'il n'était ouvert que pour l'appel, et la réponse en route ne se dit pas.
  - **Choisi par moi** : l'appel s'ouvre par le bouton, pas en disant « Jarvis », pour ne pas cacher une discussion que Dylan lit. Facile à changer.
  - **Sur des haut-parleurs**, Jarvis s'entend : pendant un appel, il faut une voix nettement plus forte que la sienne pour lui couper la parole (`couperLaParole.ts`). Réglé sur des sons fabriqués : **à écouter en vrai**, au casque et sur haut-parleurs.
  - **Téléphone** : même aspect pour la page. Pas d'appel, sa page ne sait pas écouter en continu ; ce qui manque est écrit à côté des images. Aucun faux bouton.
  - **Trouvé et réparé en passant, sans l'aspect aussi** : après un rappel dit au milieu d'une discussion vocale, le micro n'écoutait plus ; une réponse coupée par un bruit laissait le micro ouvert sans fin.
  - **Essais** : cœur 11 027 au vert, plus deux ; bureau 2 751 au vert, les 17 rouges connus sous Linux ; types et style bons après la réunion. L'appel est joué avec le vrai `useVoice`, de faux sons et une fausse voix (dix suites). Dans l'aperçu, avec un faux micro : ouvert à l'appel, fermé par « Micro » et par « Raccrocher ». Relue par un second regard : dix points, tous repris.
  - **Pas essayé ici** : un vrai micro, une vraie voix, un vrai modèle, Windows, un vrai iPhone.
  - **Testeur** : cinq minutes de conversation, au casque puis sur haut-parleurs. Regarde : la voix ne se coupe pas seule, le temps de réponse face à une discussion vocale sans appel, « stop », une carte à valider pendant l'appel, un rappel qui sonne, un jeu lancé, et l'écoute permanente éteinte puis allumée.
- 31/12, 14 h 53 (correcteur, comme vérificateur) : contrôles sans Windows commencés sur `claude/equipe-18b-appel` @ `26a5b1a0`.
