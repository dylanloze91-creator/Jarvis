---
statut: validee
pour: verificateur
auteur: correcteur
facile: oui
depend-de: 06
---

# 06d — Dehors, les notifications doivent vraiment arriver

Vu par Dylan le 31 décembre à 12 h 54, sur la 5.0.86 : il touche « dehors », et Jarvis lui répond qu'il n'y aura plus de notifications. **Le message est voulu** : aucun téléphone n'est réglé pour les recevoir (`NOWHERE_TO_WRITE`). Ce qui est à réparer : il ne dit pas quoi faire (point 4), et le défaut trouvé en vérifiant, qui l'attend dès qu'il réglera ntfy (points 1 à 3).

## Ce qui est vu dans le code (pas encore reproduit chez lui)

- `InitiativeService.deliver` : dehors, ntfy part **en premier**, et la page du téléphone seulement si ntfy échoue. Or le serveur ntfy répond « reçu » même si aucun téléphone n'est abonné au sujet : la nouvelle est comptée dite, la page du téléphone n'est pas essayée, et rien n'arrive. Une adresse réglée pour le topo suffit à le provoquer.
- Les rappels font l'inverse (`phoneReminder`) : la page d'abord, ntfy ensuite. C'est le bon ordre.
- `phoneReachable` répond oui dès qu'une adresse ntfy existe, donc le message du bouton promet des notifications sans preuve.
- Sans adresse ni notifications activées sur la page, tout attend son retour : c'est dit dans une bulle, facile à manquer.

## À faire

1. Reproduire avec le vrai service : adresse ntfy qui répond « reçu », page du téléphone abonnée. Rouge avant.
2. Dehors, **la page du téléphone d'abord**, ntfy seulement si aucun téléphone ne l'a reçue. Toujours une seule notification, et par ntfy toujours aucun nom ni contenu.
3. En passant dehors, **une notification d'essai part aussitôt** : « Mode dehors : je te préviens ici. » Elle dit par où ça passe. La réponse du bouton nomme cette voie, et n'affirme pas qu'elle est arrivée quand c'est ntfy (« si tu ne la vois pas, ouvre l'appli ntfy et abonne-toi à ton sujet »).
4. Personne à prévenir : le bouton du téléphone le dit clairement et mène à « activer les notifications » de la page.
5. Vérifier aussi : retour à la maison, question « Je lance la suivante ? » et ses boutons, rappels, nuit, topo. Rien de tout ça ne change.

**Réussi si** Dylan touche « dehors », voit la notification d'essai sur son iPhone, puis reçoit un rappel et une nouvelle. À essayer sur son vrai téléphone.

## Journal
- 31/12, 12 h 58 (responsable) : écrite. Demandé à Dylan ce que la bulle lui a répondu, pour savoir lequel des deux cas est le sien.
- 31/12, 13 h (responsable) : Dylan précise que c'est ce que Jarvis **affiche**. C'est donc le cas « personne à prévenir », pas une notification perdue. La fenêtre du PC a la même réponse : même remède, avec le chemin exact à suivre.
- 31/12, 14 h 33 (correcteur) : prise, sur `claude/equipe-06d-dehors`. Ce que Dylan veut : toucher « dehors » et voir arriver une notification sur son iPhone, ou savoir quoi faire. Ne couvrira pas : la preuve que ntfy a bien été reçu (le serveur ne le dit pas).
- 31/12, 14 h 53 (correcteur) : faite, `claude/equipe-06d-dehors` @ `c9acb7f0`, à vérifier. Pas réunie.
  - **Cause** : dehors, ntfy passait le premier, et il répond « reçu » même sans aucun abonné. **Pourquoi ça ne reviendra pas** : la page du téléphone passe d'abord, avec un essai qui a raté avant et passe après.
  - **Ce qui change** : en passant dehors, « Mode dehors : je te préviens ici. » part aussitôt et Jarvis dit par où. Personne à prévenir : la phrase dit où activer les notifications, et le téléphone montre un bouton « Activer les notifications ».
  - **La méthode, en simple** : Jarvis prévient d'abord par la page du téléphone, ntfy seulement si aucun téléphone ne l'a reçue. Ce que ça coûte : quand la page reçoit, « Je la lance ? » se répond dans la page, plus avec les boutons de ntfy. Ce que ça ne sait pas faire : prouver que la notification s'est affichée. L'autre façon, envoyer par les deux à la fois, ferait deux notifications.
  - **Essais changés, voulu** : ceux qui attendaient ntfy en premier coupent maintenant la page. Aucune vérification enlevée.
  - **Contrôles** : types et style bons ; essais de l'initiative, du topo et du téléphone verts, sauf 11 (`partage` et `siri`), qui ratent pareil sans mon changement, sous Linux. **Suite complète du bureau pas finie** (arrêtée après 10 minutes) : à passer au contrôle.
  - **Pas essayé** : vrai iPhone, vrai ntfy, Windows. « Réussi si » reste à voir chez Dylan.
- 31/12, 15 h 03 (vérificateur) : contrôles sans Windows commencés sur `claude/equipe-06d-dehors` @ `c9acb7f0`.
- 31/12, 15 h 24 (vérificateur) : **Contrôles sans Windows : bon**, commit `c9acb7f0`. Réunie (carte facile).
  - Types bons, style 0 erreur. Cœur 11 027 verts, 2 sautés ; bureau 2 681 verts, 14 sautés, 17 rouges connus sous Linux (les 6 mêmes fichiers). Sans la correction, les 4 essais nouveaux sont rouges.
  - Mes cas : page seule, page qui plante, tout en panne puis retour (une seule notification), « je sors » redit ou dit à une enceinte, double appui, nuit, retour puis départ, rien qui part, personne à prévenir, « oui » donné une fois. Le chemin écrit (⚙, « Ce téléphone », « Activer les notifications ») existe bien.
  - À savoir, sans bloquer : un autre appareil abonné resté à la maison reçoit à la place de ntfy ; après avoir activé les notifications, l'essai ne part qu'au prochain passage en « dehors ».
  - **Reste chez Dylan** : toucher « dehors » sur son iPhone, voir l'essai, puis recevoir un rappel et une nouvelle.
