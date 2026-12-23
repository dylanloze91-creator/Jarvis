# Mission future : caméras partagées, présence et Holodesk (décidée par Dylan le 24 décembre)

**À ne lancer qu'après** : la mission VX (Qwen 4 monteur), la liste d'achats, les bases du quotidien et les outils manquants. Branche `cameras-holodesk` (partie de `main`), pull request, Dylan valide. Rapport en français simple.

## 1. Un service caméra partagé
- Une webcam ne peut être ouverte que par un seul programme à la fois. Créer un **service caméra** qui ouvre chaque webcam du PC **une seule fois** et partage l'image à tous ceux qui en ont besoin : Jarvis (présence), Holodesk, et plus tard le hub.
- Il détecte tout seul les caméras branchées ou débranchées.

## 2. Présence par reconnaissance de visage (local, sur le processeur)
- Avec les webcams du PC : Jarvis sait que Dylan est devant le PC, ouvre **sa** session (sa mémoire, ses listes, ses rappels), et sait quand il part (utile au mode maison / extérieur et à la prise d'initiative).
- Si c'est une autre personne : Jarvis ne lit ni les rappels, ni les mails, ni la mémoire de Dylan.
- Ça aide aussi le filtre « c'est pour moi ? » du micro.
- **Vie privée** : tout reste sur le PC, aucune image n'est gardée (seulement l'empreinte du visage de Dylan, enregistrée avec son accord), un voyant ou une indication quand une caméra est utilisée, un interrupteur pour tout couper.

## 3. Des caméras virtuelles pour Discord et les autres applications
- Le service caméra crée des **caméras virtuelles** que Windows voit comme de vraies webcams (comme la caméra virtuelle d'OBS), par exemple :
  - **« Caméra normale »** : l'image de la webcam, pour Discord ou autre, pendant que Jarvis et Holodesk s'en servent aussi ;
  - **« Caméra Jarvis Holodesk »** : ce qui se passe dans Holodesk (la main de Dylan et l'objet 3D par-dessus), pour faire une démonstration en direct à des amis.
- Les trois usages en même temps : présence, Holodesk, et une caméra virtuelle dans Discord.

## 4. Holodesk
- Deux caméras (une de face, une de côté) pour la profondeur ; suivi des mains ; pincer / étirer / tourner l'objet ; modifier la pièce en temps réel ; ajouter des éléments prédessinés depuis une boîte à outils à l'écran.
- Se brancher sur la **porte d'entrée de la boucle 3D** déjà prête (voir INTERFACE-HOLODESK.md et les outils `cao_*` : cotes nommées, aperçu rapide, version finale, historique, tolérances des bacs V3.7).
- Chercher l'ancien code Holodesk à deux caméras sur le PC et le réutiliser.

## 5. Une enceinte par pièce (sans caméras partout)
- Savoir dans quelle pièce est Dylan grâce aux **micros des enceintes** : quand il parle, l'enceinte qui l'entend le plus fort répond, les autres se taisent. Pas de caméras dans toute la maison.
- Les caméras restent là où elles servent : le bureau, Holodesk, et le hub (qui aura sa propre caméra et se branchera sur le même service).

## Limite connue
La présence par caméra ne marche que PC allumé, et seulement là où il y a une caméra.
