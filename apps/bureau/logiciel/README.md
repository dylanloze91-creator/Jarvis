# Le Bureau : l'équipe en 3D

Un petit logiciel à part (cartes 13, 13a) : une fenêtre qui montre qui fait quoi, d'après les cartes et le rapport de l'équipe sur GitHub. Il regarde, il ne commande rien. Fermé, plus rien ne tourne ; il ne démarre pas avec Windows.

## L'ouvrir

```bash
npm ci
npm run ouvrir               # la fenêtre (le premier lancement télécharge Electron)
npm run construire:dossier   # sortie/win-unpacked/Bureau.exe, sans rien installer
npm run construire           # sortie/Le-Bureau-Setup-<version>.exe (sous Windows ; sous Linux il faut wine)
npm run voir                 # dans un navigateur : http://127.0.0.1:8123/
```

Ce dossier a son propre `package-lock.json` : la racine et Jarvis ne changent pas.

## Ce qu'il montre, et d'où ça vient

- Tout est lu sur un dépôt GitHub **public**, sans compte ni jeton : l'en-tête et le journal des cartes, `RAPPORT.md`, les derniers envois. Aucun modèle, aucune phrase inventée. Rien n'est envoyé.
- « Dernière nouvelle il y a… » : récente. « Pas de nouvelles depuis… » : au-delà de `minutesSansNouvelles`. Il tape au clavier et ses écrans brillent seulement dans le premier cas. **Jamais « il travaille »** : GitHub ne dit pas si un agent est ouvert.
- Sa tâche : la carte `en-cours` à son nom qui a bougé en dernier ; pour qui n'a pas de carte à son nom, la dernière qu'il a dit prendre.
- Une lecture toutes les 5 minutes, fenêtre visible seulement. GitHub permet 60 demandes par heure et par adresse Internet ; à la limite, l'heure du prochain essai est écrite et le dernier état reste, avec son heure.
- 30 images par seconde devant, 10 derrière une autre fenêtre, aucune cachée ou pendant un jeu (`fichierJeu`, écrit par Jarvis).

## Les réglages

`reglages.json` : titre, dépôt, équipe (nom, poste, place, allure, signatures dans les journaux, branches). Pour les changer sans toucher au code : le même fichier, avec seulement ce qui change, dans `%APPDATA%\Le Bureau\reglages.json`. Places : `fond`, `droite`, `gauche`, `avant-droite`, `avant`. Allures : `senior`, `testeur`, `verificateur`, `robot`, `vide`. Sans place : dans la liste en haut à gauche.

## Le code

- `src/etat/lecture.js` (pur) et `src/etat/github.js` : la seule lecture de l'état. `src/interface.js` : ce qui s'écrit par-dessus. `src/main.js` et le reste : la pièce. `electron/principal.mjs` : la fenêtre.
- `npm test` : la lecture, sur un faux GitHub. `node tests/fenetre.essai.mjs [programme]` : le vrai logiciel, ouvert, mis en pause par un faux jeu, puis fermé. À lancer sur le programme **construit** : un fichier oublié dans le paquet ne se voit que là.
- `npm run photos`, puis `python3 alleger.py` : les images de `docs/specs/bureau`.

Licences : `three`, `electron` et `electron-builder` sont en MIT (Chromium, dans Electron : BSD et autres licences libres, livrées à côté du programme). Dessins et icône faits par nous.

Pas encore : se lever, les réunions, le petit son, parler à l'équipe (13b).
