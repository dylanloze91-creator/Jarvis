---
statut: validee
pour: testeur
depend-de: 03b
---

# 03e — On ne peut pas choisir le modèle qui code

**PRIORITÉ 1** (carte 03c) : la première mission par la fenêtre est bloquée avant même la demande.

**Ce que j'ai fait** : Jarvis d'essai neuf (version commune), onglet Développeur, bouton « Réglages » du panneau, puis tous les onglets des Réglages généraux (Moi, Parler, Cerveau, Services, Sécurité, Application), tout déplié.

**Ce que j'ai vu** :
- « Modèle de code : Choisi : Qwen3.5 4B », sans liste ni bouton pour changer.
- La grande liste de 23 modèles en haut du Développeur dit elle-même qu'elle ne change pas le codeur.
- Plusieurs messages renvoient à un « onglet Modèle de code » qui n'est affiché nulle part. Le panneau qui le contient (`DeveloperPanel`) n'est plus branché dans la fenêtre depuis la 5.0.11.

**Ce qu'un humain attendait** : choisir Qwen 4 pour coder là où le modèle est écrit, et voir ensuite que c'est bien lui.

**Réussi si** : depuis un Jarvis neuf, on choisit Qwen 4 pour coder par la fenêtre seule ; le choix tient après un redémarrage ; chaque message qui parle du modèle de code mène au bon endroit.

## Comment l'essayer

Dans un Jarvis d'essai neuf (dossier de données vide), onglet Développeur.

| Faire | Attendu |
| --- | --- |
| Ligne « Modèle qui code » en haut : choisir `qwen4-code` | Le nom s'affiche ; aucun autre réglage à toucher |
| Fermer Jarvis, rouvrir | Le même nom |
| Choisir le même modèle dans « Modèle du chat », puis lancer une mission | C'est encore lui qui écrit (« code écrit par… ») |
| Sans modèle choisi, demander du code | Le message mène à « onglet Développeur, ligne « Modèle qui code » » |

## Journal
- 29/12, 0 h 41 (testeur) : ouverte. En attendant, je règle Qwen 4 à la main dans le Jarvis d'essai pour chercher les autres problèmes ; ces missions-là ne comptent pas.
- 29/12, senior. **Commencée**, la 08a est arrêtée. Compris : une ligne « Modèle qui code » avec la liste, en haut du Développeur et en haut de ses réglages ; tous les messages y renvoient. Vu dans le code, en plus : un modèle choisi pouvait encore être remplacé s'il servait aussi à la discussion, ou d'après l'historique des missions. **Réussi si** : le choix se fait par la fenêtre, reste après un redémarrage, et c'est lui qui écrit.
- 29/12 (senior) : **à vérifier**, branche `claude/equipe-03e-modele-qui-code` (03e à 03j ensemble).
- 29/12, 8 h 12 (testeur) : par la fenêtre, Jarvis d'essai neuf : la ligne se voit tout de suite, Qwen 4 se choisit en un geste, et tient après un redémarrage. Reste à voir que c'est bien lui qui écrit (mission en cours).
- 29/12, 10 h 15 (testeur), par la fenêtre sur `2ea50590` : **part Windows bonne.** Choix en un geste, tenu après trois redémarrages, « code écrit par qwen4-code » dans quatre bilans. Avec « Pas choisi », la carte nomme le « Codeur » de « Modèle par rôle » et c'est lui qui part : rien de caché.
- 29/12, 11 h 05 (vérificateur) : je prends la carte, contrôles sans Windows sur `6f54c674`.
- 29/12, 11 h 35 (vérificateur) : **Contrôles sans Windows : bon**, `6f54c674`.
  - Sur `6f54c674` : `npm ci`, construction, types et style sans erreur (3 avertissements). Cœur : 7 663 verts, aucun raté, 2 ignorés. Bureau : 2 146 verts, 17 rouges, 12 ignorés. 16 rouges sont les mêmes sur `claude/equipe` (Linux). Le 17e, `essai.test.ts` « coupe ce qui est à la Live », n'est rouge que sur la branche : l'essai attend que `C:\dev\Jarvis` soit vidé, et cette place n'est reconnue que sous Windows. Pas un défaut ; à voir vert sous Windows.
  - Les essais nouveaux échouent sans la correction (`settingsPatch.test.ts` 1 rouge, `codeModelChoice.test.ts` 2 rouges). Revenir à « Pas choisi » est bien enregistré. Lu : la ligne, l'avertissement, le choix écrit aussi pour le rôle Codeur.
  - **Reste sous Windows** (la part de 10 h 15 portait sur `2ea50590`) : choisir `qwen4-code` pour coder **et** dans « Modèle du chat », lancer une mission, lire « code écrit par qwen4-code ».
- 29/12, 12 h 00 (testeur), par la fenêtre sur `07e4da78` : le reste demandé est **bon**. `qwen4-code` pour coder et dans « Modèle du chat » : la mission va au bout en 20 min, et le bilan dit « modèle de code : qwen4-code:latest ». `essai.test.ts`, rouge sous Linux, est vert sous Windows (47 sur 47) avec les branches 03e et 10d réunies.
- 29/12, 12 h 28 (testeur) : **validée**, fusionnée dans `claude/equipe` avec `07e4da78`. Suites complètes sous Windows : cœur 7 683 verts, bureau 2 164 verts, aucun rouge. Pas essayé à la voix.
