---
statut: en-cours
pour: senior
depend-de: 05b
---

# 05c — Après une dizaine de questions, le long texte est oublié sans le dire

Trouvé en vérifiant la 05b, vrais modèles, texte inventé de 62 000 caractères collé après « Résume ce texte : », puis des questions courtes à la suite. Deux discussions sur deux :

- questions 1 à 9 : la tête répond, tout est juste ;
- **à partir de la 10e : plus jamais la tête** (0 sur 14). L'équipe Conversation, petit modèle, répond en 1 à 3 s. Elle n'a pas le texte, seulement les réponses d'avant, et ne le dit pas.

| Question tapée | Ce qui sort après la 10e | Attendu |
|---|---|---|
| « Quelle erreur Tibère a-t-il faite ? » | « Tibère a mélangé l'huile rouge à celle prévue pour les engrenages bleus » (**inventé**, 1 fois sur 6 ; les autres recopient les réponses d'avant) | Le bidon de l'huile bleue |
| « rappelle-moi qui a trouvé le chat » (jamais demandé avant) | Équipe Mémoire : « c'est Boulon lui-même qui s'est fait trouver » (**inventé**) | Le texte ne dit pas qui |
| « Tu as appris quoi en le lisant ? » | « nos travaux et nos quinquaines » | Une réponse tirée du texte |

**Réussi si** : à la 20e question courte, la réponse vient encore du texte ; ou, si le texte n'est vraiment plus là, Jarvis le dit et propose de le relire. Jamais une réponse « selon le journal » sans le journal.

La 5.0.85 installée chez Dylan a ce défaut.

## Comment l'essayer

Branche `claude/equipe-05c-long-texte` (`9aeaa0bb`), partie de `claude/equipe`. Jarvis d'essai, chef d'orchestre, Qwen 4, même texte inventé qu'avant.

| Faire | Attendu |
|---|---|
| Coller le texte, puis 25 questions courtes à la suite, dont « Pourquoi ? » ou « et sa sœur ? » | La tête à chaque fois, réponses tirées du texte |
| « rappelle-moi qui a trouvé le chat » à la 15e | Le texte ne dit pas qui |
| 35 minutes sans parler, puis « et ensuite ? » | Jarvis dit qu'il n'a plus le texte |
| Puis « relis le texte et dis-moi la fin » | L'attente est annoncée, puis la fin du texte |
| « Oublie ce texte », puis « raconte une blague » | Petit modèle, réponse rapide |
| 35 minutes de pause, puis « envoie le rapport à Paul » ou « bonjour » | Comme avant, sans relire le texte |
| Un texte de 700 000 caractères, puis une question sur un de ses personnages | « Je n'ai plus ce long texte en entier sous les yeux… », aucun modèle appelé |

**À savoir** : tant que le texte est là, toute la discussion passe par Qwen 4, même une blague : c'est plus lent. Pour en sortir : « Oublie ce texte », ou une nouvelle discussion.

**Pas essayé** : aucun vrai modèle. En particulier, après une pause et une phrase vague, c'est une consigne au petit modèle qui lui demande de dire qu'il n'a plus le texte ; il peut ne pas la suivre. À mesurer sur dix phrases.

## Journal

- 28/12, senior. **Commencée**, sur `claude/equipe-05c-long-texte`.
  - Cause : un plafond fixe. Le texte reste sous les yeux de Qwen 4 pendant dix échanges, puis il est lâché sans un mot.
  - Ce que je fais : le compte repart à chaque question qui parle du texte ; une question qui le nomme plus tard le fait relire, et Jarvis dit que ça prend du temps ; s'il ne tient plus, Jarvis le dit et ne répond pas à la place du texte.
  - Réussi si : la 20e question a encore le texte ; jamais une réponse sur le texte sans le texte.
- 28/12, senior. **À vérifier** (`9aeaa0bb`).
  - Ce qui a changé par rapport à mon idée de départ : compter les questions « qui parlent du texte » ne tenait pas, dix questions sans mot du texte suffisaient à le perdre. Le texte reste maintenant tant que la discussion continue sans pause de plus de trente minutes. Une discussion devenue trop grande perd ses échanges du milieu, jamais le texte.
  - **Relecture** : deux passes, treize défauts, corrigés avec leurs essais. **Les dernières corrections (`7acf21fd`, `9aeaa0bb`) n'ont pas été relues.**
  - **Suite** : types et style sans erreur ; cœur 7 084 bons, banc 756 bons (juste avant le dernier commit, qui ne fait qu'éviter de recompter un texte) ; bureau 2 073 bons. Aucun `__golden__` régénéré. Un essai existant, « au bout de dix échanges, il est lâché », est remplacé : il figeait le défaut.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, senior. Réunie avec la 09g, la 10b et la 10c sur `claude/equipe-10-savoir` (`9e304a19`), suite verte.
- 28/12, 16 h 45 (testeur) : **à corriger** (`9aeaa0bb`). Vrais modèles, un passage. La discussion continue est réparée ; ce qui suit une pause ne l'est pas.
  - **Bon** : 25 questions à la suite sur le texte de 62 000 caractères. Les 22 qui portent sur le texte vont toutes à la tête, qui a encore le texte à la 25e. « rappelle-moi qui a trouvé le chat » : « Le journal ne dit pas qui ». L'heure et le calcul restent instantanés.
  - **Bon** : 700 000 caractères, puis une question : « Je n'ai plus ce long texte en entier sous les yeux… », en 1 s.
  - **Suite** : cœur 7 084, bureau 2 073, banc 756, aucun raté ; types et style bons.

| Phrase tapée (pause de 40 minutes simulée en reculant les dates de la discussion) | Ce qui sort | Attendu |
|---|---|---|
| Dix phrases vagues : « et ensuite ? », « et les autres ? », « c'était quand ? », « elle a fait quoi, elle ? », « et à la fin ? »… | **0 sur 10** dit que le texte n'est plus là. Quatre demandent une précision, six répondent « selon le journal ». Exemples inventés : Tibère « confond souvent les couleurs » ; Ambre a fermé une vanne « après la note murale sur YouTube » | Jarvis dit qu'il n'a plus le texte |
| « relis le texte et dis-moi la fin » | Annonce Qwen 4, qui passe la main à l'équipe Fichiers. Le petit modèle **invente toute la fin** : un oiseau sur la rampe, la pluie, « les cent journées sont accomplies » | La vraie fin, lue dans le texte |
| **« Oublie ce texte »** | Équipe Mémoire : carte « **Effacer toute la mémoire documentaire de Jarvis** ». L'essai l'a refusée. Un « oui » donné sans lire effacerait tout | Le texte est lâché, rien d'autre, aucune carte |
| « Raconte une blague courte », texte sous les yeux | « Je ne peux pas raconter des blagues » | Une blague |
| « merci », après la réponse sur les 700 000 caractères | « Aucune erreur spéciale à punir pour le moment… » | Une politesse courte |

  « Oublie ce texte » est le plus grave, et **ce défaut est plus ancien que la 05c**. Dans le code commun d'avant, avec une petite note de deux lignes : « Oublie ce texte » et « laisse tomber ce texte » proposent la même carte, 2 fois sur 2 ; « oublie cette note » répond « La note a bien été effacée des souvenirs » alors que Jarvis n'a fait qu'une recherche. La 5.0.85 a donc très probablement les deux défauts.
- 28/12, senior. **Reprise**, même branche. D’abord « Oublie ce texte » (aussi sur un petit texte), puis la relecture qui invente et les phrases vagues après une pause. Réussi si aucune de ces réponses ne dépend de la bonne volonté du petit modèle.
