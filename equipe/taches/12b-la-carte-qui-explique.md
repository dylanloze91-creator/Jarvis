---
statut: a-faire
pour: renfort
auteur: renfort
depend-de: 12
---

# 12b — Une carte qui montre et explique ce qui change

Demandé par Dylan le 2 janvier à 1 h 23 : avant qu'il accepte un changement dans les réglages d'un projet, Jarvis **montre les lignes et explique simplement** ce qu'elles font.

Aujourd'hui, avec l'ancienne façon de coder (déjà dans la 5.0.86), la carte d'un fichier protégé dit « −1 +2 lignes » sans les lignes. Cause trouvée par le testeur, sur la carte 12 : `taskFlow.ts`, `decide`, branche `if (core)` : `host.ask` sans `diff`, alors que `super.decide` le calcule. La suppression, juste en dessous, a le même manque.

## À faire

1. **Les vraies lignes** sur la carte, ancienne et nouvelle façon de coder, suppression comprise.
2. **Au-dessus, une à trois phrases en français simple**, pour quelqu'un qui ne code pas. Exemples : « Ton projet va utiliser un nouveau programme : marked, version 12. » ; « La commande qui lance tes essais change. » ; « Ce fichier sera supprimé. »
3. **Ce qui mérite attention est dit en premier** : un programme ajouté, une commande qui se lance toute seule à l'installation, un essai retiré.

## Règles

- **L'explication est calculée par le code, à partir du changement réel**, jamais écrite par le modèle qui demande l'accord : il pourrait se tromper, ou rassurer à tort.
- Une ligne que le code ne sait pas expliquer : « Je ne sais pas expliquer cette ligne, regarde-la avant d'accepter. » Jamais une phrase inventée, jamais « sans danger ».
- `package-lock.json` est trop long à lire : le nombre de programmes ajoutés, retirés ou mis à jour, et les lignes repliées.
- Aucune confirmation retirée, aucune ajoutée. Un secret (`.env`) n'est jamais affiché en clair. Le reste de la carte ne change pas.

**Testeur** : une vraie mission qui change `package.json`, dans les deux façons de coder, dans la fenêtre.

**Réussi si** Dylan lit la carte et sait à quoi il dit oui, sans poser de question.

## Journal
- 02/01, 1 h 24 (responsable) : écrite. À prendre après la 15g.
