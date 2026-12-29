# Le bureau de l'équipe : la scène

Première étape du bureau 3D (cartes 13 et 13a). Tout est dessiné par le code ; aucun objet, image ou son repris ailleurs. Seule dépendance : `three` (licence MIT).

```bash
npm install
npm run voir     # puis ouvrir http://127.0.0.1:8123/
npm run photos   # refait docs/specs/bureau/*.png (il faut Playwright), puis python3 alleger.py (Pillow)
```

`?vue=ensemble`, `?vue=jarvis` et `?vue=equipe` choisissent le cadrage.

- Ce dossier a son propre `package-lock.json` : il n'est pas un espace de travail npm de la racine, dont le verrou ne bouge pas.
- `src/equipe.js` : qui est là, où, et son allure. `src/personnages.js` : les humains et Jarvis. `src/decor.js` : le chalet. `src/hologrammes.js`, `src/textures.js`, `src/main.js` (lumières, vues, noms).
- 30 images par seconde au plus ; fenêtre cachée, plus aucun dessin.
- Pas encore : l'état réel de l'équipe, les réunions, le son, la fenêtre Windows, et parler à l'équipe (la barre du bas est dessinée, elle ne fait rien).
