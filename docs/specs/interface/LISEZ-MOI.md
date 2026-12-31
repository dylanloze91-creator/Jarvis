# Une plus belle interface pour Jarvis (carte 17)

Des visuels seulement : aucune ligne de Jarvis n'a changé.

**Quel style et quelle animation préfères-tu ?** Tu peux mélanger (le style Furtif avec la méduse, par exemple).

## Regarder

- **Sur le téléphone** : [les cinq styles côte à côte](les-cinq-styles.jpg), puis une planche par style et son film.

| Style | En une phrase | Planche | Film de l'appel |
| --- | --- | --- | --- |
| **Furtif** | Le hub posé sur l'écran : facettes de graphite, un cadre de lumière | [planche](style-furtif.jpg) | [Le cerveau](appel-furtif.mp4) |
| **Abysse** | Pas de panneaux : les mots flottent dans l'eau, à côté d'une présence vivante | [planche](style-abysse.jpg) | [La méduse](appel-abysse.mp4) |
| **Encre** | Le seul clair : la discussion se lit comme un beau livre | [planche](style-encre.jpg) | [Le paysage d'encre](appel-encre.mp4) |
| **Système** | Tu es aux commandes, face à une étoile | [planche](style-systeme.jpg) | [L'étoile et ses planètes](appel-systeme.mp4) |
| **Atelier** | Un établi en plein jour, et un petit robot-boîte à outils | [planche](style-atelier.jpg) | [Le robot](appel-atelier.mp4) |

- **Sur le PC** : double-clic sur `ouvrir-moi.html`. Tout bouge, les boutons marchent, et « Essayer avec ma voix » fait suivre l'animation. La page marche sans Internet ; ta voix n'est ni enregistrée ni envoyée.

## Ce que les cinq ont en commun

- La discussion est la pièce principale. Un outil s'ouvre à côté, elle ne rapetisse jamais ; Échap le replie.
- La petite fenêtre a « Agrandir », la grande a « Réduire ». Trois boutons en haut au lieu de dix.
- Jarvis Développeur n'a plus d'onglets : la mission et ses questions sont dans la discussion, le code se replie.
- Une carte à valider est toujours la chose la plus visible de l'écran.

## Ce qui n'existe pas encore dans Jarvis

L'appel en plein écran, les équipes qui s'allument à l'image, et cette façon de ranger les outils. Tout ce qui est écrit sur les images est inventé.

## Ce que ça demande au PC

- Trente images par seconde au plus, et plus rien dès que la fenêtre est cachée.
- Triangles à dessiner : Encre 2, Furtif 24 000, Système 38 000, Abysse 83 000, Atelier 176 000. C'est peu à côté d'un jeu.
- **Pas mesuré sur ta carte graphique** : je n'en ai pas ici. À faire avant de choisir pour de bon, avec la tête chargée. Le jour où l'une entre dans Jarvis, elle devra s'arrêter quand un jeu s'ouvre.
- La lumière suit la voix en douceur : pas de clignotement rapide.

## D'où ça vient

Tout est dessiné ici, par le code du dossier `source/` : aucune image, aucun modèle 3D ni aucun personnage n'est pris ailleurs. Regardé avant de dessiner, sans rien reprendre : les assistants vocaux animés ([orb-ui](https://github.com/alexanderqchen/orb-ui), [composants d'orbes](https://21st.dev/blog/react-voice-orb-components)), presque tous des boules lumineuses, donc j'ai cherché autre chose.

Libres de droits et embarqués dans la page :

- three.js 0.180 (dessin 3D), licence MIT.
- Le bruit « simplex » en GLSL (Ian McEwan, Ashima Arts), licence MIT.
- Polices, toutes sous licence SIL OFL 1.1, par Fontsource : Chakra Petch, Hanken Grotesk, Syne, Figtree, Newsreader, Schibsted Grotesk, B612, B612 Mono, Bricolage Grotesque, Nunito, JetBrains Mono.

## Refaire

Dans `source/` : `npm install`, puis `node construire.mjs` (la page), `node photos.mjs`, `node planches.mjs`, `node films.mjs furtif`. Il faut Playwright et ffmpeg.
