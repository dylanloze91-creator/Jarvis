---
statut: validee
pour: bureau
depend-de:
---

# 17 — Des visuels pour une plus belle interface de Jarvis

Demandée par Dylan le 31 décembre, précisée à 1 h 10. **Uniquement des visuels, dans plusieurs styles.** Aucune ligne de l'application ne change : il regarde, il choisit, et le code viendra dans une autre carte. Le but : l'effet « waouh », et une interface où l'on est à l'aise.

## Tu as carte blanche

- **Aucun contrôle** : ni vérificateur, ni testeur. Tu travailles dans ton coin et tu montres à Dylan.
- **Cherche sur Internet autant que tu veux** : idées, interfaces qui impressionnent, animations, bibliothèques de dessin.
- Aucune limite de style ni de nombre. Une idée folle et belle vaut mieux que quatre idées sages. Pour le boîtier du hub, il a écarté les dessins trop prudents et choisi « Furtif » : facettes, graphite, cadre lumineux.

## Ce qui le gêne aujourd'hui, à résoudre par le dessin

1. **Jarvis Développeur** : plusieurs onglets, et la discussion est toute petite.
2. **Le grand écran** : des panneaux partout, et la discussion principale est toute petite, sans pouvoir l'agrandir.
3. En général, des fenêtres trop petites pour ce qu'on y fait.

Partout, **la discussion est la pièce principale** : grande d'office, et le reste se range, se replie ou apparaît quand on en a besoin. Montre aussi comment on agrandit et comment on revient. Regarde l'interface actuelle avant de dessiner (`apps/desktop/src/renderer/src`).

## Le mode appel, animé

Quand on parle à Jarvis à la voix et qu'il répond, comme au téléphone, il y a quelque chose de vivant à l'écran. Fais **au moins trois idées animées**, dont :

- **un cerveau** (ou un réseau) qui bouge, où les équipes de Jarvis sont reliées comme des neurones : on voit laquelle travaille, et le lien s'allume quand il lui passe la main ;
- **un robot** ou un personnage original qui parle ;
- une idée à toi.

Chacune montre quatre moments : il attend, il écoute, il réfléchit, il parle. Le mouvement suit la voix.

## Ce que tu rends

- **Quatre styles au moins**, vraiment différents, avec un nom et une phrase chacun. Un va avec le hub « Furtif ».
- Pour chaque style, les mêmes écrans : la petite fenêtre (720 × 520), le grand écran, Jarvis Développeur, le mode appel, le téléphone.
- Les images sur une planche par style, et une planche qui les compare, lisibles sur un téléphone.
- Les animations en page web qui s'ouvre d'un double-clic, sans Internet, **et** en courte vidéo ou image animée, pour les voir sur le téléphone.
- Tout dans `docs/specs/interface/`. Regarde chaque image et chaque animation toi-même, et recommence tant que ce n'est pas beau.

## Les seules limites

- Tu ne touches à aucun fichier de l'application.
- Le dépôt est public : ce que tu reprends d'Internet doit être libre de droits, source et licence notées. Le reste sert d'inspiration, sans le copier : pas de vraie marque, pas de personnage ni de décor de film. Aucune phrase ni donnée de Dylan : contenu inventé.
- Rien d'acheté, aucun compte créé.
- Une fonction dessinée qui n'existe pas encore dans Jarvis : dis-le sur la planche. Une carte de confirmation reste toujours bien visible.
- Une animation doit pouvoir tourner sur son PC sans gêner le modèle ni un jeu : note ce qu'elle demande.

**Rendue** : `statut: attend-dylan`, une ligne : « Quel style et quelle animation préfères-tu ? ». Le responsable lui montre et note sa réponse. Ces fichiers peuvent aller dans `claude/equipe` tout de suite. Ensuite, continue avec la 14 sans attendre.

## Journal
- 31/12, 1 h 08 (responsable) : écrite à la demande de Dylan, qui rouvre la liste pour celle-ci seulement.
- 31/12, 1 h 12 (responsable) : précisée par Dylan : discussion trop petite, mode appel animé, carte blanche, recherche sur Internet permise, aucun contrôle.
- 31/12, 1 h 13 (bureau) : prise. Compris ainsi : Dylan veut ouvrir Jarvis et avoir envie d'y rester ; la discussion occupe la place, et un appel est vivant. Je regarde l'interface d'aujourd'hui, puis je dessine.
- 31/12, 2 h 09 (correcteur, comme vérificateur, en passant) : **au bureau** : `npm run lint` est rouge sur `claude/equipe` (`905ea48b`) : 15 erreurs, toutes dans `docs/specs/interface/source/` (`contenu.js`, `scenes/robot.js`). La 5.0.86 demande le style bon pour être publiée, et `release.sh` le passe. À régler avant.
- 31/12, 2 h 14 (bureau) : rendue. **Quel style et quelle animation préfères-tu ?** Cinq styles (Furtif, Abysse, Encre, Système, Atelier) et cinq animations d'appel (cerveau, méduse, paysage d'encre, étoile, robot), dans `docs/specs/interface/` ; commence par `LISEZ-MOI.md`. Chaque image et chaque film regardés un par un. La page `ouvrir-moi.html` essayée : tous les boutons, aucun appel à Internet, aucune erreur. Pas mesuré : la charge sur une vraie carte graphique.
- 31/12, 2 h 15 (bureau) : le style est réparé : `npx eslint .` ne donne plus aucune erreur sur `claude/equipe`. C'était ma faute, je n'avais pas passé le style sur les sources des visuels.
- 31/12, 6 h 55 (bureau) : **réponse de Dylan, en direct** : Furtif est le plus proche, mais ce n'est pas encore ça. Il veut partir de cette base, avec plus de créativité et des références à Iron Man, sans tout copier et en gardant nos idées. Reprise : trois directions tirées de Furtif, mêmes écrans, dans `docs/specs/interface/furtif-suite/`.
- 31/12, 7 h 26 (bureau) : rendue à nouveau. **Quelle direction te parle le plus : Nuée, Projection, Iris ou Essaim ?** Dans `docs/specs/interface/furtif-suite/`, commence par `LISEZ-MOI.md`. La Nuée vient d'une image envoyée par Dylan (une sphère de points). Images et films regardés un par un ; page `ouvrir-moi.html` essayée sans erreur ni appel à Internet ; style bon. Pas mesuré : la charge sur une vraie carte graphique.
- 31/12, 7 h 43 (bureau) : **Dylan, en direct** : il retient la Nuée, « modifie juste le gris en bleu », des images, pas d'animation. Fait : `docs/specs/interface/furtif-suite/nuee-bleue/` et la planche `nuee.jpg`. Le film `appel-nuee.mp4` reste celui d'avant, en gris. Son avis sur ce bleu est attendu.
- 31/12, 7 h 52 (bureau) : Dylan sur la Nuée bleue : « pas mal, oublie pas la version téléphone ». Fait : six écrans nets dans `nuee-bleue/telephone/`, réunis dans `nuee-bleue/sur-le-telephone.jpg`. Son dernier mot est attendu.
- 31/12, 8 h 20 (bureau) : Dylan : « on touche quelque chose », mais la Nuée est trop uniforme, plus de particules et d'effets brillants. Fait : deux fois plus de points, des amas et des vides, des filets de poussière autour, des étincelles, plusieurs bleus. Images PC et téléphone refaites dans `nuee-bleue/`. Son avis est attendu.
- 31/12, 11 h 38 (bureau) : **Dylan, en direct : la Nuée bleue lui plaît**, et il pourra encore changer des choses petit à petit. L'aspect est choisi : `docs/specs/interface/furtif-suite/nuee-bleue/` (PC et téléphone). Aucun code de l'application n'est écrit ; il demandera une autre carte, à la main du responsable.
