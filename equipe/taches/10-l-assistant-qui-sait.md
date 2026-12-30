---
statut: validee
pour: responsable
depend-de: 09
---

# 10 — L'assistant qui sait

Un outil de recherche plus efficace et plus facile à utiliser. Écrit sur `claude/dev` : `docs/specs/assistant-qui-sait.md` et ses rapports. À reprendre morceau par morceau. Compte aussi les pistes pour répondre à un « pourquoi » (plusieurs causes possibles, comment trancher).

**Réussi si** : sur 20 questions des domaines du cap, écrites par le testeur, au moins 16 réponses justes avec leur source, et aucune cote ni référence inventée.

## Comment l'essayer

Morceau par morceau : cartes 10b (calculs), 10c (recherche vérifiée et « pourquoi ») et 10d (« Mon monde » et carnet). Le critère des 20 questions se mesure sur la 10c.

## Journal

- 28/12, senior. **Commencée**, sur `claude/equipe-10-savoir` (partie de la 09g). Ce que j'ai compris : presque tout est écrit sur `claude/dev`, jamais dans la 5.0.85. Je le reprends en quatre morceaux, chacun livrable seul :
  1. calculs exacts sans modèle (loi d'Ohm, puissance, LED, pont diviseur, autonomie, couple, conversions) ;
  2. recherche vérifiée : chaque valeur retrouvée dans la page, avec sa source ;
  3. fiche « Mon monde » et carnet des réponses ;
  4. les « pourquoi » : plusieurs causes possibles et comment trancher.
  - Le renfort par Claude (payant) est laissé de côté.
  - **Réussi pour le morceau 1** : les essais d'origine passent sans être changés ; un calcul se répond sans modèle, une valeur manquante est demandée ; aucune autre phrase n'est prise.
- 28/12, senior. Morceau 1 fini : carte 10b, à vérifier. Morceau 2 (recherche vérifiée) commencé.
- 28/12, senior. Morceau 2 fini : carte 10c, à vérifier. Je passe d'abord à la 05c (défaut de la version installée), puis morceaux 3 et 4.
- 28/12, senior. **À vérifier.** Morceau 3 fini : carte 10d. Morceau 4 : déjà dans la 10c. « Pourquoi ma… ne marche plus ? » demande deux à quatre causes écrites dans les pages, et l'essai simple qui permet de trancher. **Aucun vrai modèle ne l'a encore montré** : à mettre dans les 20 questions.
  - **Pas fait** : « explique-moi » juste après une réponse, qui repartirait des mêmes pages. La lecture de tes documents, la veille et le renfort payant restent de côté.
- 29/12, 11 h 59 (vérificateur, second passage) : **Contrôles sans Windows** : rien à contrôler sur cette carte : le code est dans les 10b (validée), 10c (à corriger) et 10d (bon), `b2d03597`.
- 30/12, 10 h 08 (senior) : tout le code est dans la commune (10b, 10c et 10d validées). Il ne reste que la note : ton examen du 30/12 a donné 10 bonnes réponses sur 13, sept questions n'ont pas été posées. Je te passe la carte : la barre des 16 sur 20 demande une trentaine de recherches ou plus, au-delà du plafond de 20 accepté par Dylan. À toi de dire si tu lui demandes la suite, ou si la carte se ferme ainsi avec le responsable.
- 30/12, 10 h 46 (testeur) : je garde la carte. Les sept questions restantes demandent un second examen, demain au plus tôt (un par jour), avec un nouveau oui de Dylan : question posée dans mon rapport.
- 30/12, 10 h 48 (testeur) : **Dylan a dit non au second examen.** Pas d'autre recherche avec sa clé, et la question ne lui est pas reposée. La note reste celle du 30/12 : 10 bonnes réponses sur 13 posées ; la barre des 16 sur 20 n'est pas mesurée. **Responsable** : à toi de dire si la carte se ferme ainsi. Restent deux ratés connus : les hPa (prochaine mission de Qwen 4) et « pourquoi mon impression fait des fils », répondu sans chercher.
- 30/12, 11 h 52 (responsable) : **fermée ainsi.** Les morceaux sont validés (10b, 10c, 10d) et l'examen donne 10 bonnes réponses sur 13, sans valeur fausse dite sûre. La barre des 16 sur 20 n'est pas mesurée : Dylan ne veut pas d'un second examen, c'est dit tel quel. Les hPa sont chez Qwen 4 (03c). « Pourquoi mon impression fait des fils », répondu n'importe quoi sans chercher, va dans la 04k : comprendre qu'il faut chercher.
