# Live 5.0.82 : à vérifier avant « publie »

Écrit par Claude Code le 7 décembre 2026. Branche `claude/live-5082`. **Rien de publié, pas de tag, pas fusionnée dans `main`.**

Installateur : `C:\dev\Jarvis-live-5082\apps\desktop\release\Jarvis-Setup-5.0.82.exe` (même numéro 5.0.82, jamais publié ; refait le 7 décembre avec le correctif de l'atelier ; **non installé** par Claude).

## Les essais

1. Installer `Jarvis-Setup-5.0.82.exe` à la main.
2. Laisser Jarvis dix minutes sans rien lui demander : la carte graphique se libère (le modèle de discussion disparaît de `ollama ps`).
3. Redemander quelque chose : le modèle se recharge seul, en quelques secondes.
4. Fermer Jarvis : ses modèles sont libérés (`ollama ps` vide). Résultat de Claude : voir plus bas.
5. Atelier : une demande polie et longue de boîtier, un nom de carte mal transcrit, « où est le fichier » après une pièce (le dossier s'ouvre), une demande de support dictée avec une faute de Whisper.
   **Essai 5 à refaire avec le nouvel installateur** (correctif du 7 décembre, ci-dessous), en ajoutant : « modélise-moi une tour de 5 cm de haut par 6 de large » (réponse attendue : « Je n'ai pas de modèle de tour : je te fais un bloc plein de 6 × 6 × 5 cm, ça te va ? »), puis « oui » ; « dessine-moi une tour de 7 cm de haut » (l'atelier, pas Imager) ; « dessine-moi un chat » (Imager) ; « modélise-moi un vase » (l'atelier dit qu'il n'a rien d'approchant).
6. Une enceinte : réveil, question, réponse, comme avant. « Modélise-moi une tour de 5 cm » dit à l'enceinte doit aussi aller à l'atelier.
7. Si tout va bien, dis « publie ».

## Le correctif du 7 décembre

Ton essai : « modélise-moi un support de téléphone » allait bien à l'atelier, mais « Je souhaite que tu modélises une tour de 5 cm de haut par 6 de large » partait à un modèle (l'équipe Code), et « dessine-moi une tour… » partait chez Imager. L'atelier ne prenait que les objets qu'il connaît.

Maintenant :

- **Une demande de modélisation va toujours à l'atelier**, même pour un objet qu'il ne connaît pas : « modélise », « fabrique-moi », « imprime-moi » un objet, « fais-moi en 3D », ou « dessine » avec des cotes (cm, mm, « par ») ou un mot de pièce (pièce, boîte, support, en 3D, STL, à imprimer).
- « Dessine-moi un chat » sans cote ni mot 3D reste à Imager. Un logiciel (« crée un jeu de morpion de 3 par 3 cases », « modélise une base de données ») reste à l'équipe Code.
- **Objet sans modèle** : la forme connue la plus proche, aux cotes que tu as dites, et Jarvis attend ton « oui » :
  - une tour, un bloc, un cube, un plot : un bloc plein à base carrée ;
  - un disque, une colonne : un cylindre plein ;
  - une brique, une plaque de 8 × 4 : un pavé plein ;
  - plus haut que 10 cm : une boîte creuse, ouverte dessus, et il le dit (plein, il ne monte qu'à 10 cm) ;
  - une cote qui manque est demandée ; une cote trop grande est dite, jamais rognée en silence.
- **Rien d'approchant** (un vase, une figurine) : il le dit et cite ce qu'il sait faire.
- Pareil depuis la fenêtre, le téléphone et les enceintes (la même session).
- Quand une pièce est déjà à l'écran, « fais un trou de 8 » ou « fais-la en 60 par 60 » la changent, comme avant.

Fichiers : `packages/core/src/atelier/approche.ts` (nouveau), `packages/core/src/atelier/discussion.ts`. Essais : `approche.test.ts` (31 phrases pour l'atelier, 15 pour Imager, 15 pour Code, toutes écrites par Claude), `apps/desktop/src/main/atelier-session.test.ts`, `apps/desktop/src/main/atelier/tourAtelier.test.ts` (fenêtre, téléphone, enceinte, jusqu'à la pièce dessinée).

Limite connue, pas changée : « fabrique-moi un cylindre de 4 cm de diamètre » donne toujours l'entretoise (pièce connue, creuse), avec une hauteur mal lue (8 mm au lieu de 8 cm). C'était déjà comme ça avant.

## Essai 4 fait par Claude

_En attente : la session Cartes tient Ollama et les deux cartes graphiques (réservation jusqu'au 8 décembre à 4 h au plus tard)._
