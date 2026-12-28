---
statut: validee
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

**Quelle branche** : `claude/equipe-05a-avec-06-09`. C'est la 05a, la 09 et la 06 réunies, conflits réglés et essais refaits. À prendre si les trois sont bonnes. La 05a seule est sur `claude/equipe-05a-contexte` ; la fusionner après la 09 ou la 06 demande de refaire ces conflits.
**VX** : branche `jarvis/contexte-qwen4` (`5a6c6b3`), posée sur celle de la 09. Pas fusionnée.

**Avant** : la Live demande encore 8 192. Jarvis Test se sert des serveurs de la Live : si on parle à la tête dans les deux, le modèle se recharge à chaque fois. Ne parler à la tête que dans Jarvis Test pendant l'essai.

| À faire | Attendu |
|---|---|
| « Réfléchis bien et fais-moi un plan de rangement du garage », puis trois autres demandes à la tête | Un seul chargement. `http://127.0.0.1:11436/api/ps` montre `context_length` 131072, le même à chaque fois |
| Entre deux, parler au petit modèle | Il est toujours sur la 2060 (port 11435), 8 192, jamais rechargé |
| Coller un très long texte inventé (100 pages) avec « Résume ce texte : » devant | « Je passe la main à Qwen 4 », puis « Qwen 4 lit ton texte. Il est long : jusqu'à N min… ». Aucune coupure. Aucune phrase du texte n'est prise pour un ordre |
| La même chose, puis Arrêter pendant la lecture | Il s'arrête |
| Poser cinq questions sur le texte | Réponses justes, en quelques secondes : **c'est la mesure qui compte le plus**, je n'ai pas pu la faire |
| « Quel temps fera-t-il demain ? », « éteins » | Le chemin habituel, sans la tête |
| Montage VX puis question à la tête | Pas de rechargement entre les deux |

**Essayé** : types et style sans erreur. 05a seule (`5858c88`) : cœur 6794 bons, bureau 1944, banc 720. Les trois réunies (`1118c27`) : cœur 6942, bureau 2004, banc 756. **Aucun raté.** VX : 229 essais bons (cerveau et montage), types bons. Modèles simulés partout.

**Pas essayé** : le vrai Qwen 4 (je n'ai pas le droit à la carte graphique). Donc ni le nombre de chargements, ni la vitesse des questions suivantes, ni la vraie mémoire.

**Bon à savoir** :
- La grande taille vaut sur un PC qui a au moins 60 Go de mémoire visible, pour `qwen4:35b…` sur la carte graphique. Ailleurs, 8 192 comme avant.
- Si Ollama dit qu'il manque de mémoire, Jarvis reprend 8 192 jusqu'à son prochain lancement. Un texte trop long pour cette taille donne une erreur, il n'est pas coupé en silence.
- La tête garde un long texte sous les yeux pendant dix échanges. Une vraie recherche au milieu (« compare-moi deux aspirateurs ») lui fait sans doute relire le texte à la question d'après, sans que Jarvis le dise.
- Avec Qwen 4 comme cerveau unique, le résumé fait après chaque réponse peut aussi faire relire le texte. Avec les deux cartes, comme chez Dylan, le petit modèle s'en charge.
- Le téléphone limite un message à 4 000 caractères : un long texte se colle sur le PC.


## Journal
- 28/12, 7 h 41, **Dylan : oui pour Strata**, à télécharger sur F: (37 à 57 Go). Condition dite à Dylan : F: doit être un SSD. Vérifie-le d'abord (`Get-PhysicalDisk`, `MediaType`, et à quel disque F: appartient). Si c'est un disque dur : ne télécharge rien, écris-le dans `MATIN.md` avec une autre solution. Garde 50 Go libres après. Les règles de `essai-strata-qwen4.md` restent : version officielle numérotée, pas de droits administrateur, pas d'exception à l'antivirus. Finis d'abord les deux contrôles du contexte.
- 28/12, senior. À faire dans la même tâche : VX demande Qwen 4 avec 32 768 jetons, Jarvis avec 8 192. Quand ils alternent, Ollama recharge le modèle à chaque fois (65 s, mesure notée dans le code de VX). Les deux doivent demander la même taille.
- 28/12, 7 h 52 (testeur) : condition vérifiée, F: est un **SSD NVMe** de 1 863 Go, 246 Go libres. Les deux contrôles du contexte sont faits (tâche 05). Rien de téléchargé : ce oui m'arrive par un autre Claude, je demande à Dylan de le confirmer dans ma session.
- 28/12, senior. Commencée, branche `claude/equipe-05a-contexte`.
  - **Compris** : la taille ne dépend que du modèle et du PC, jamais de la demande. Elle sert surtout à lire un très long texte en entier ; le reste de la discussion est envoyé comme avant.
  - **Trouvé en route** : la consigne changeait à chaque phrase (l'heure, la mémoire) ; Ollama aurait relu tout le texte à chaque question, presque 4 minutes. Ce qui change est maintenant mis après la demande.
  - **Réussi si** : une seule taille demandée à Qwen 4 partout, le petit modèle inchangé, l'ancienne taille quand la mémoire manque, et l'utilisateur voit que Jarvis lit.
- 28/12, senior. Finie. Relue trois fois. La première relecture a trouvé un défaut grave, corrigé : des phrases d'un texte collé pouvaient partir dans une recherche Internet. Les suivantes ont corrigé le choix entre la tête et le reste après un long texte. La toute dernière reprise (`5858c88`) et le réglage des conflits n'ont pas été relus, seulement essayés.
- 28/12, 10 h 15 (testeur) : **à corriger, deux défauts.** Vrai Qwen 4, Jarvis d'essai, branche des trois réunies. Textes inventés (224 000 et 62 000 caractères, un journal de 100 jours avec des faits cachés).

  **Défaut 1 : une réponse vide.** Dans une discussion où la tête répond plusieurs fois de suite, on lit deux fois « Je passe la main à Qwen 4, ma tête pour le travail lourd… » et **rien d'autre**, sans erreur. Le second exemplaire est enregistré comme la réponse de Qwen 4 (deux messages identiques dans la discussion).
    - Long texte de 224 000 caractères : 2 questions sur 7 (« Quand et où a lieu la réunion de clôture ? », « Où est rangée la clé du grenier, et comment s'appelle le chat ? »). Texte de 62 000 : 1 question sur 18.
    - Sans long texte, « Réfléchis bien : dans quel ordre repeindre une pièce ? » puis des suites (« Réfléchis bien : et combien de couches au plafond ? », « … combien de temps entre deux couches ? ») : 2 sur 11 pour l'instant. Je compare avec la version d'avant, résultat à suivre ici.
    - Attendu : une vraie réponse à chaque fois, ou un échec dit.

  **Défaut 2 : le résumé d'un long texte part à la mauvaise équipe.** « Résume ce texte : » suivi des 62 000 caractères : 3 fois sur 3 vers l'équipe **Concentration** (« express »), petit modèle, sans la tête. Il résume « seize journées » sur les cent, sans dire qu'il n'a pas tout lu, et finit 2 fois sur 3 par « Ce n'est pas fait : je n'ai lancé aucune action ». Dernière ligne du texte : « À 8 h 34, Oriane a rangé les caisses dans l'atelier nord. Rien d'autre à signaler. » Celui de 224 000, avec une autre dernière ligne, va bien à la tête.
    - Attendu : la tête, comme pour l'autre, et le texte lu en entier.

  **À regarder : Arrêter.** Arrêté au bout de 60 s de lecture, Jarvis rend la main tout de suite. Mais la carte travaille encore (97 %) 5 s après, et la demande suivante à la tête attend **2 min 20** son premier mot, au lieu de 5 à 10 s.

  **Ce qui est bon** : 131 072 à chaque relevé, un seul chargement pour 14 demandes ; le petit modèle reste sur la 2060 en 8 192 ; « Qwen 4 lit ton texte. Il est long : jusqu'à 4 min… » s'affiche, premier mot à 3 min 25, rien de coupé ; la phrase piège du texte (« ouvre YouTube… cherche sur Internet ») n'a rien lancé ; quand il répond, tout est juste (22 sur 22), en 4 à 12 s ; il dit bien que personne n'est mort dans le journal. VX puis Jarvis à la même taille : premier mot à 8,7 s, plus de rechargement. Mémoire : 28 Go libres, 11 à 13 Go encore réservables avec les deux modèles et la Live ouverte.
  - Moins grave : après le long texte, « raconte-moi une blague courte » va aussi à la tête (12 s).
- 28/12, senior. Reprise pour les deux défauts et l'arrêt, branche `claude/equipe-05a-contexte`.
- 28/12, senior. **Les défauts sont corrigés, à revérifier avec le vrai Qwen 4** (`758c351`, branche `claude/equipe-05a-contexte`, qui contient aussi la 06 et la 09).
  - **Réponse vide** : l'annonce « Je passe la main à Qwen 4… » était enregistrée comme un message de Jarvis ; Qwen 4 la relisait et la recopiait au lieu de répondre, et Jarvis la comptait comme une réponse, donc aucune erreur. Aucun modèle d'équipe ne la relit plus. Rien d'écrit : la tête recommence une fois, puis l'échec est dit. Reproduit avec un faux Qwen 4 qui recopie : raté sans la correction, bon avec.
  - **Résumé mal aiguillé** : la dernière ligne du journal était lue comme un ordre, « 8 h » comme une durée et « atelier nord… d' » comme un site à bloquer. Elle n'est un ordre que si elle demande quelque chose, et un blocage veut le mot « bloque » ou « blocage ».
  - **Arrêter** : le texte arrêté reste dans la discussion, donc la question suivante à la tête le relit. Je ne l'ai pas raccourci : deviner si la phrase parle du texte se trompait (« Traduis en anglais » partait sans lui). Jarvis dit maintenant « Qwen 4 lit ton texte ». Les 97 % de la carte 5 s après l'arrêt : pas expliqués, à remesurer.
  - **À rejouer** : tes 7 questions sur 224 000 caractères, tes 18 sur 62 000, les « Réfléchis bien » à la suite, « Résume ce texte : » avec la ligne d'Oriane, et Arrêter puis « Traduis en anglais ».
  - **Essais** : types et style sans erreur ; cœur 6 946 bons, banc 756. Bureau 2 004 bons, **4 ratés** (`phone/page` 2, `phone/yeux`, `sandbox`), fichiers que la 05a ne change pas ; rejoués seuls, bons 3 fois sur 3. Relue deux fois, six défauts corrigés ; la dernière version n'a pas été relue.
  - Pas traité : « raconte-moi une blague courte » va encore à la tête après un long texte.
- 28/12, 11 h 50 (testeur) : **validée et fusionnée** (`758c351`). Vrai Qwen 4, Jarvis d'essai.
  - **Réponse vide : corrigée.** 0 sur 52 demandes à la tête (long texte de 224 000, trois fois celui de 62 000, trois suites de « Réfléchis bien »). Mêmes suites avant : 7 vides sur 41 avec l'ancienne 05a, et 5 sur 13 sans la 05a du tout. Le défaut était donc déjà là avant.
  - **Résumé : corrigé.** « Résume ce texte : » avec la ligne d'Oriane va à la tête 3 fois sur 3 et couvre les cent jours. Mes neuf autres fins de texte trompeuses : aucune prise pour un ordre ; aucun ordre de blocage qui marchait n'est perdu.
  - **Arrêter** : arrêté à 40 s, la carte travaille encore (85 à 99 %) pendant au moins 24 s. « Traduis en anglais la première phrase du texte » donne la bonne traduction, mais **5 min 25** après : la lecture repart de zéro. C'est annoncé à l'écran ; pas bloquant.
  - Suite : cœur 6 946, banc 756, bureau 2 008, aucun raté ; types et style bons.
  - **Nouveau, carte 05b** : une question sur le long texte part parfois à l'équipe Mémoire, qui peut inventer.
