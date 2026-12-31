# Banc des tickets (carte 15f)

Vingt tickets et factures **inventés**, dessinés par `dessiner.mjs` : nets, froissés, sombres, de travers, flous, effacés, tachés. Et deux **avoirs** (21 et 22), l'un avec des montants en moins, l'autre avec seulement « Facture d'avoir » en titre : leur vrai total est `null`, Jarvis doit demander. `verite.json` donne le vrai total de chacun.

Avec Ollama allumé et le modèle des yeux installé, depuis la racine, après `npm run build --workspace @jarvis/core` :

- PowerShell : `$env:JARVIS_SIMULATION = '1'; npx vitest run --root apps/desktop src/main/depenses/lireTicket.sim.test.ts; Remove-Item Env:JARVIS_SIMULATION`

Bon : `faux` est vide partout. Une question (`demande: total`) n'est pas un raté, c'est voulu ; plus il y a de `ranger`, plus c'est agréable. Le détail va dans `resultat.json`.
