---
statut: a-faire
pour: bureau
depend-de:
---

# 17 — Des visuels pour une plus belle interface de Jarvis

Demandée par Dylan le 31 décembre à 1 h 07. **Uniquement des visuels, dans plusieurs styles.** Aucune ligne de l'application ne change : il regarde, il choisit, et le code viendra plus tard, dans une autre carte.

**Ce qu'il aime** : beau, stylé et surtout futuriste. Pour le boîtier du hub, il a écarté des dessins trop sages et a choisi « Furtif » : facettes, graphite, cadre lumineux. Sois créatif : un style prudent ne sert à rien ici.

**À faire**

1. **Regarde d'abord l'interface d'aujourd'hui** : `apps/desktop/src/renderer/src`, ses écrans et ses images. Note en cinq lignes ce qui la rend chargée, terne ou difficile à lire. Les visuels répondent à ça.
2. **Quatre styles vraiment différents**, pas quatre couleurs du même : la forme, la place des choses, les lettres, la lumière et l'ambiance changent. Un des quatre va avec le hub « Furtif ». Un autre est clair et très calme. Les deux derniers sont libres. Chacun a un nom simple et une phrase qui dit son idée.
3. **Les quatre mêmes écrans pour chacun**, pour pouvoir comparer : la petite fenêtre de discussion (720 × 520), Jarvis qui écoute et parle, le grand tableau de bord, la page du téléphone. Et une carte de confirmation, bien visible, dans l'un d'eux.
4. **Une planche par style** et **une planche qui compare les quatre**, lisibles sur un téléphone. Images dans `docs/specs/interface/`, sources à côté.
5. Regarde chaque image toi-même et recommence tant qu'elle n'est pas belle. Un texte coupé, illisible ou qui déborde : l'image n'est pas finie.

**À respecter**

- Ce qui est dessiné existe déjà dans Jarvis, ou c'est écrit sur la planche. Pas de bouton inventé en silence.
- Les confirmations et ce que Jarvis est en train de faire restent toujours visibles.
- Contenu inventé : aucune phrase, aucun nom, aucun chiffre de Dylan. Aucune vraie marque, aucun personnage ni décor de film copié. Lettres et images libres de droits, licence notée.
- Texte lisible : contraste suffisant, jamais plus petit que dans l'interface d'aujourd'hui.

**Rendue** : `statut: attend-dylan`, une ligne : « Quel style préfères-tu ? ». Le responsable lui montre les planches et note sa réponse. Ces images peuvent aller dans `claude/equipe` tout de suite : elles ne changent rien à la 5.0.86. Ensuite, continue avec la 14 sans attendre.

**Réussi si** Dylan peut choisir en regardant une seule image, et qu'il a envie de l'un des quatre.

## Journal
- 31/12, 1 h 08 (responsable) : écrite à la demande de Dylan, qui rouvre la liste pour celle-ci seulement.
