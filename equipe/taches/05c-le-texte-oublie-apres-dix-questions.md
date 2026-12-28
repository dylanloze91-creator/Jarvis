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

## Journal

- 28/12, senior. **Commencée**, sur `claude/equipe-05c-long-texte`.
  - Cause : un plafond fixe. Le texte reste sous les yeux de Qwen 4 pendant dix échanges, puis il est lâché sans un mot.
  - Ce que je fais : le compte repart à chaque question qui parle du texte ; une question qui le nomme plus tard le fait relire, et Jarvis dit que ça prend du temps ; s'il ne tient plus, Jarvis le dit et ne répond pas à la place du texte.
  - Réussi si : la 20e question a encore le texte ; jamais une réponse sur le texte sans le texte.
