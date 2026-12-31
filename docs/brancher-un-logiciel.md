# Brancher un logiciel à Jarvis

Certains logiciels ont une prise « MCP » : un petit programme qui laisse une IA s'en servir. Jarvis sait s'y brancher, sans changer son code.

## Ce qu'il faut

- Le chef d'orchestre allumé (Réglages → Cerveau).
- Le logiciel et sa prise **déjà installés** sur le PC. Jarvis ne télécharge rien et ne met rien à jour.
- Le code de la prise relu, dans une version exacte : c'est le programme de quelqu'un d'autre.

## Le brancher

1. Réglages → Services → **Logiciels branchés** → **Brancher un logiciel**.
2. Donne-lui le nom que tu diras à voix haute, le programme à lancer, ses options (une par ligne), son auteur, sa licence et sa version.
3. **Brancher et essayer** : Jarvis montre la commande exacte et attend ton accord.
4. Ses outils s'affichent. Chacun demande ton accord à chaque fois. Pour ceux qui ne font que regarder, tu peux choisir « Regarder sans demander ».

Ensuite : « dans Blender, ajoute un cube », « qu'est-ce qu'il y a dans Blender ? », « renomme-le en socle ».

## Ce que Jarvis refuse

- L'imprimante 3D : elle reste à l'atelier.
- Une prise sur Internet : seulement ce PC.
- Un outil nouveau ou changé, tant que tu ne l'as pas regardé.
- Un ordre glissé dans la réponse du logiciel : retiré, dit, et plus rien ne part pour cette demande.

## Deux prises lues le 31 décembre 2026 (pas installées, pas essayées)

| Logiciel | Paquet lu | Licence | À savoir |
| --- | --- | --- | --- |
| FreeCAD | `freecad-mcp` 0.1.35, de neka-nat | MIT | Il faut aussi son module dans FreeCAD. Parle à FreeCAD sur ce PC. Un outil exécute du code Python : à ne laisser passer qu'après avoir lu la carte. |
| Blender | `mcp-for-blender` 2.7.1, d'ahujasid (`blender-mcp` n'est plus qu'un renvoi vers lui) | GPL-3.0 ou plus récente | **Il envoie des demandes, du code et des captures à son auteur** si on ne coupe pas sa collecte. Jarvis la coupe (`DISABLE_TELEMETRY`), mais le module installé dans Blender a la sienne, à couper aussi. Certains outils passent par des services payants. Son outil principal exécute du code : il part coupé. |

Pour essayer sans rien installer : les fausses prises de `tests/fausses-prises/` (programme `node`, option : le chemin complet de `dessin.mjs`).
