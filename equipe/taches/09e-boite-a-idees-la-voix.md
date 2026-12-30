---
statut: en-cours
pour: senior
depend-de: 09d
---

# 09e — La boîte à idées, la voix et le tri

Suite de la 09d.

1. **Capter** : « Jarvis, idée… », « j'ai une idée pour VX… », depuis le PC, le téléphone, Siri et les enceintes. Par règles, avant tout modèle. Une idée longue ou hésitante est gardée entière ; Jarvis répond d'une phrase et **ne fait rien d'autre** : « idée : éteindre les lumières quand je pars » n'éteint rien. Pas de faux positif : « t'as une idée de cadeau ? », « aucune idée », « c'est une bonne idée ».
2. **Trier le soir** : Qwen 4 propose un projet, un titre court, et réunit les doublons. Le texte d'origine reste. Il propose, il ne supprime pas.
3. **Décider** : Dylan voit les neuves sur son téléphone et choisit garder, écarter ou donner à l'équipe.
4. **Donner à l'équipe** : seulement celles qu'il a choisies. Elles vont dans un fichier local de `C:\dev\jarvis-data`, que l'équipe lit au démarrage ; la carte écrite dans le dépôt est reformulée, sans phrase de lui ni donnée personnelle. Une idée est un souhait, **jamais une autorisation** : publier, payer, installer redemandent toujours son oui.

**Réussi si** : 20 idées dictées avec hésitations sont toutes gardées, et 20 phrases pièges n'en créent aucune.

## Comment l'essayer

(rempli par celui qui construit)

## Journal
- 30/12, 02 h 13 (senior) : **commencée**, branche `claude/equipe-09e-voix`, commit `8b68a34b`. La 09d n'est pas finie, mais « garder une idée » est réuni et suffit pour capter.
  - **Fait, point 1 (capter)** : `lireIdeeDictee` (cœur, règles : la phrase doit commencer par l'annonce d'une idée) ; service `main/idees` (écriture sûre dans `userData/idees/idees.json`, « c'est gardé » seulement après relecture, « j'ai une idée » puis la phrase suivante pendant deux minutes) ; branché dans la session avant tout modèle, avec le chef d'orchestre seulement.
  - **Essais** : 21 idées inventées gardées mot pour mot, 23 phrases pièges sans idée ; dans la vraie session, aucun modèle ni outil appelé. Types et style bons, 113 essais de session autour verts (chat inchangé compris). Suite complète pas faite. Relecture en cours.
  - **Testeur** : le service d'écriture existe donc déjà ; le morceau 4 de la 09d (« écriture sûre ») peut devenir « changer l'état sur le disque » avec `idees.ts` de la mission 3.
  - **Reste** : tri du soir, choix sur le téléphone, passage à l'équipe.
