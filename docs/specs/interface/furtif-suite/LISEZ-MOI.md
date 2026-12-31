# Furtif, la suite (carte 17)

Dylan, 31 décembre : Furtif est le plus proche, mais ce n'est pas encore ça ; partir de cette base, plus de créativité, des références à Iron Man sans tout copier, et garder nos idées. Des visuels seulement : aucune ligne de Jarvis n'a changé.

**Dylan a choisi la Nuée, en bleu** : images dans [`nuee-bleue/`](nuee-bleue/). Son film date d'avant, en gris ; il n'en veut pas d'autre pour l'instant.

Commence par [les quatre côte à côte](les-quatre.jpg). Sur le PC, `ouvrir-moi.html` : tout bouge, et l'animation peut suivre ta voix (rien n'est enregistré ni envoyé).

| Direction | L'idée | Planche | Film de l'appel |
| --- | --- | --- | --- |
| **Nuée** | D'après une image envoyée par Dylan : une sphère de points dont le bord vibre avec la voix, taillée à facettes au repos ; la pièce flotte au milieu | [planche](nuee.jpg) | [film](appel-nuee.mp4) |
| **Projection** | Une table de graphite projette ce dont vous parlez, avec ses cotes | [planche](projection.jpg) | [film](appel-projection.mp4) |
| **Iris** | L'œil hexagonal du hub en géant, une lame par équipe | [planche](iris.jpg) | [film](appel-iris.mp4) |
| **Essaim** | Des éclats de graphite qui prennent la forme du sujet | [planche](essaim.jpg) | [film](appel-essaim.mp4) |

## Ce qui vient du film, ce qui vient de nous

- **L'esprit du film** : un objet de lumière qu'on regarde sous tous les angles, éclaté et coté ; de fines graduations autour ; des pièces qui s'emboîtent ; l'or à côté du bleu.
- **Rien de repris** : ni armure, ni casque, ni réacteur, ni logo, ni décor, ni image du film. Tout est dessiné par le code de `../source/suite/`.
- **Nos idées, gardées** : les facettes et le cadre de lumière du hub, son œil hexagonal, le cerveau, les douze équipes qu'on voit travailler, la discussion en grand, la carte à valider toujours la plus visible.

## À savoir

- Pas encore dans Jarvis : l'appel en plein écran, les objets projetés, les équipes à l'image. Textes inventés.
- **Pas mesuré sur une vraie carte graphique.** L'Essaim déplace 4 600 éclats avec le processeur : c'est le plus lourd, à alléger s'il est choisi. La Nuée calcule ses 75 000 points sur la carte graphique. Trente images par seconde au plus, rien quand la fenêtre est cachée.
- three.js (MIT), bruit « simplex » d'Ashima Arts (MIT), polices sous licence SIL OFL 1.1, comme pour les cinq premiers styles.
- Refaire, dans `source/` : `npm install`, `node suite/construire.mjs`, `node suite/photos.mjs`, `node suite/planches.mjs`, `node suite/films.mjs iris`.
