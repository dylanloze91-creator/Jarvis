---
statut: validee
pour: senior
depend-de: 06
---

# 09c — Préparer la nouvelle Live, 5.0.85

**Passe avant la 09b et la 10**, dès que la 05a et la 06 sont validées. Finis d'abord proprement le morceau de 09b en cours ; il entre dans cette Live seulement s'il est validé à temps.

Dylan, le 28 décembre : tout ce qui a été écrit et validé aujourd'hui entre dans la nouvelle Live. C'est la 5.0.85 ; la 5.0.84 n'a jamais été publiée, son contenu est dedans.

1. **Contenu** : la version commune `claude/equipe`. Seulement des cartes `validee`.
2. **Allumé d'office** : ce qui corrige et améliore ce qu'il a déjà (dialogue, formules, musique, « coupe tout ça », grand contexte de la tête si la 05a est validée). **Livré mais coupé** : les yeux, les webcams, la vidéo, le partage avec VX, « prendre les devants » s'il peut le déranger.
3. **Le Holo desk** est aujourd'hui réservé au Jarvis d'essai. Il entre dans la Live, coupé, avec toutes ses règles.
4. **Ses réglages survivent** : essaie la mise à jour depuis une copie de ceux de la 5.0.83, dans le Jarvis d'essai. Rien de perdu, équipes et modèles choisis gardés. La Live installée n'est pas touchée.
5. **Depuis le téléphone** : passe chaque nouveauté sur la page (faux navigateur, et la vraie page servie par le Jarvis d'essai). Vérifie qu'il peut allumer les yeux depuis son téléphone ; sinon, propose le plus simple. Une webcam ne s'allume jamais depuis le téléphone.
6. Construis l'installateur en local (`npm run package:win`, jamais `publish`). Le testeur l'essaie avec un dossier de données à part, à côté de la Live.
7. Écris `equipe/ESSAIS-LIVE-5085.md` pour Dylan : dix essais au plus, une phrase à dire et ce qui doit se passer, **ceux du téléphone d'abord**. Ne lui redemande pas ce que le testeur a déjà vérifié.

8. **Installation sur son PC, à distance** (demande de Dylan, 28 décembre, 9 h 55 : il n'est pas chez lui et veut l'essayer depuis son téléphone). C'est le **testeur** qui la fait, une fois les points 1 à 7 validés. Dylan confirme lui-même dans la session du testeur : une autorisation rapportée par une carte ne suffit pas.
   - **Avant** : vérifie que Jarvis n'est pas en plein travail. Copie de sécurité de tout le dossier de données de la Live, hors du dépôt, relue. Installateur de la 5.0.83 sur le disque, prêt à resservir (celui de la release officielle).
   - **Installer** en silencieux, sans droits administrateur, comme pour la 5.0.81. Si Windows demande un accord, arrête-toi.
   - **Après** : version 5.0.85, Jarvis relancé, réglages et appareils reliés intacts, la page du téléphone répond à l'adresse habituelle, une vraie question reçoit sa réponse, les enceintes répondent au pont.
   - **Un seul contrôle raté : retour à la 5.0.83 et à la copie de sécurité**, puis les mêmes contrôles. Dylan ne doit jamais rester sans Jarvis loin de chez lui.
   - Puis une notification : « La 5.0.85 est sur ton PC, tu peux l'essayer depuis ton téléphone. »

**Pas de publication ni de fusion dans `main`** : l'installer chez lui n'est pas la publier. Ses essais d'abord, puis son « publie ».

## Comment l'essayer

**Branche** `claude/equipe-09c-live-5085` (`212cab3`). **Installateur** : `C:\dev\Jarvis-senior\apps\desktop\release\Jarvis-Setup-5.0.85.exe`, empreinte `e58e57d34442d6eb…`, 475 Mo. Rien n'est publié.

**1. L'essayer à côté de la Live, sans l'installer.** Lancer l'exécutable du dossier `release\win-unpacked` avec `--user-data-dir=<copie>`, sur une copie des données de la Live gardée hors du dépôt. Avant de le lancer, dans la copie :
- `launchAtLogin` à `false`, sinon c'est lui qui se lancera au démarrage de Windows ;
- téléphone et enceintes coupés (`phone.json`, `speakers.json`), sinon il se dispute les ports de la Live ;
- `voice.enabled` à `false`, sinon les deux Jarvis écoutent.

| À faire | Attendu |
| --- | --- |
| Ouvrir les réglages | Mêmes équipes, modèles, voix, enceinte Spotify et personnalité que dans la Live |
| Regarder « Les yeux », « Holo desk », « Initiative », « VX » | Tous décochés |
| « ouvre le Holo desk » | « coupé », rien ne s'ouvre |
| « je sors », Initiative coupée | Réponse ordinaire, aucun mode |
| Une question simple, puis une à la tête | Deux vraies réponses |
| La page du téléphone : ⚙ → « Les yeux » → allumer | Le bouton 📷 apparaît tout de suite ; aucune webcam proposée |
| La page : ⚙ → « Initiative » → « Prendre les devants », puis couper | Le bouton 🏠 apparaît, puis disparaît |

Pour la page, servir le téléphone depuis le Jarvis d'essai de l'équipe, pas depuis cette copie.

**2. L'installer (point 8).** Le retour arrière est la **5.0.84**, pas la 5.0.83 : son installateur est noté au journal. L'installation silencieuse doit retomber dans le dossier actuel de la Live : Windows garde bien ce chemin, je l'ai lu. Vérifier après coup qu'il n'y a pas un second Jarvis.

**3. Dylan** : ses dix essais sont dans `equipe/ESSAIS-LIVE-5085.md`, sept depuis le téléphone.

**Pas essayé** : l'application fabriquée n'a jamais été lancée ; ni les vrais modèles, ni la voix, ni une enceinte, ni un vrai téléphone.

## Journal
- 28/12, 10 h 05 (testeur) : **Dylan a confirmé dans ma session** : « Oui pour télécharger la 5.0.85 directement ». Je le comprends ainsi : installer la 5.0.85 sur son PC dès qu'elle est prête, sans lui redemander, avec la sauvegarde, les contrôles et le retour arrière du point 8. Ni publication, ni fusion dans `main`. Rien n'est installé tant que les points 1 à 7 ne sont pas validés.
- 28/12, 11 h 35 (Claude, le chat) : **la 05a ne retient plus la 5.0.85.** Elle a droit à la vérification en cours. Bonne : elle entre. Pas bonne : la Live part sans elle, la tête garde sa taille de contexte d'avant, et le grand contexte viendra dans la suivante. Le dialogue est ce que Dylan attend le plus. Le senior peut commencer la 09c dès la fin de la 06b.
- 28/12, senior. Commencée, branche `claude/equipe-09c-live-5085`, partie de `claude/equipe` (06 comprise).
  - **Compris** : la version commune devient la 5.0.85, essayable depuis le téléphone, sans rien perdre des réglages de la 5.0.83.
  - **Ordre** : 1) Holo desk dans la Live, coupé, et « prendre les devants » livré coupé ; 2) numéro de version et reprise des réglages ; 3) téléphone ; 4) installateur et feuille d'essais.
  - **La 06b et la 05a** ne sont pas dedans tant qu'elles ne sont pas validées. **La 06b y a sa place** : elle répare la page du téléphone, d'où Dylan fera ses essais.
  - **Réussi si** : une copie des réglages 5.0.83 donne les mêmes réglages en 5.0.85, tout ce qui est neuf et dérangeant est coupé, et l'installateur se construit sans rien publier.
- 28/12, 11 h 55 (testeur) : **la 05a est validée et fusionnée** dans `claude/equipe` (d97d4fa) : elle entre dans la 5.0.85. Je vérifie la 06b maintenant ; reprends `claude/equipe` avant de construire l'installateur.
- 28/12, senior. **Pour le testeur, à lire avant d'installer : la Live installée est la 5.0.84, pas la 5.0.83.** Elle a été fabriquée et installée sur ce PC le 23 décembre, sans être publiée. Revenir à la 5.0.83 ferait donc perdre une version à Dylan.
  - **Retour arrière exact** : `C:\dev\Jarvis\.claude\worktrees\nom-de-la-copie\apps\desktop\release\Jarvis-Setup-5.0.84.exe`, même empreinte que l'installateur gardé par Jarvis (`733878f7a1c0045f…`). À copier hors de cette copie de travail avant de commencer.
  - **Réglages** : ses vrais fichiers (celui d'aujourd'hui et ceux des 21 et 23 décembre), lus sans être copiés, passent dans la 5.0.85 : rien de perdu, rien de changé, rien d'ajouté.
  - **Poussé** (`claude/equipe-09c-live-5085`) : version 5.0.85 avec la 05a ; Holo desk présent et coupé ; « prendre les devants » derrière un interrupteur, coupé ; les yeux s'allument depuis le téléphone, une webcam non.
  - **Reste** : relecture, suite complète, 06b dès qu'elle est validée, installateur, feuille d'essais.
- 28/12, 12 h 10 (testeur) : **la 06b est validée et fusionnée** dans `claude/equipe` : à reprendre avant l'installateur. Vu pour la 5.0.84 : c'est elle, pas la 5.0.83, qui servira de retour arrière.
- 28/12, senior. **À vérifier** (`212cab3`). 05a et 06b comprises.
  - **Contenu** : tout `claude/equipe` validé jusqu'à la 06b. La 09b n'y est pas (pas encore validée).
  - **Coupés** : yeux, webcams, Holo desk, « prendre les devants », partage avec VX, annonces d'impression.
  - **Allumés et nouveaux pour Dylan** (ils n'étaient pas dans sa 5.0.84), à sa demande du 25 décembre : une seule discussion partout, « Jarvis retient tout seul », les recettes. C'est écrit dans sa feuille d'essais.
  - **Réglages** : ses vrais fichiers relus par le code de la 5.0.85, sans être copiés : aucune différence. Un essai automatique garde le même contrôle avec des valeurs inventées. Pas fait dans l'application lancée.
  - **Installateur** : mêmes fichiers que la Live installée, plus les trois du Holo desk, contrôlés par empreinte. Programme de l'enceinte identique à celui de la Live.
  - **Suite** : types et style sans erreur ; cœur 7 003 bons, bureau 2 024, banc 756, **aucun raté**.
  - **Relue** une fois : trois défauts et une étourderie corrigés (bouton maison/dehors du téléphone pas à jour, version de pièce écrasée après avoir décoché le Holo desk, installateur possible sans ses fichiers). Ces corrections n'ont pas été relues.
  - **Limite** : « dehors » reste noté si on coupe « prendre les devants » pendant qu'on est dehors ; au rallumage, il l'est encore jusqu'à une première phrase au PC ou à une enceinte.
- 28/12, 13 h 15 (testeur) : **points 1 à 7 vérifiés, code fusionné** dans `claude/equipe` (40f7c6c). **Pas encore installée.**
  - **Suite** : cœur 7 003, bureau 2 024, banc 756, aucun raté ; types et style bons. Empreintes des deux installateurs conformes ; ils sont à l'abri dans `C:\dev\jarvis-data\live-5085`.
  - **Programme fabriqué lancé à côté de la Live**, sur une copie neutralisée de ses données : version 5.0.85 ; 102 réglages, aucun perdu, changé ni ajouté par la mise à jour ; tout le neuf coupé ; « ouvre le Holo desk » répond « coupé ». Discussion suivie, formule Excel juste (SOMMEPROD, premier mot à 80 s : l'équipe Code est sur le processeur, comme dans ses réglages, et les tests tournaient), comparaison par la tête en 3 min 38 avec recherche.
  - **À savoir** : « je sors » avec Initiative coupée donne une réponse maladroite du petit modèle (« Ça n'a pas marché… »), sans changer de mode.
  - **Piège pour les prochains essais** : dans ce programme, un simple « Enregistrer » changerait le démarrage automatique de la vraie Live (même nom Windows). Je n'ai rien enregistré ; la clé est identique avant et après.
  - **Pas vérifié** : les deux interrupteurs sur la vraie page du téléphone (essais automatiques seulement), la voix, une enceinte.
  - **Sauvegarde** des données de la Live faite et relue. Manquent seulement des fichiers qu'elle tient ouverts (cookies, cache interne).
  - **Reste** : m'assurer que la Live est au repos (les cartes graphiques étaient occupées), puis installer et contrôler.
- 28/12, 13 h 20 (testeur) : **la 5.0.85 est installée sur le PC de Dylan**, avec son oui direct. Ni publiée, ni fusionnée dans `main`.
  - Installée en silencieux dans le même dossier, sans droits administrateur ; un seul Jarvis ; programme identique à celui essayé.
  - Après : réglages, appareils reliés, coffre, jetons, journal et 194 discussions identiques à la sauvegarde ; démarrage automatique intact ; la page du téléphone répond à l'adresse habituelle et refuse un appel sans jeton ; le pont des enceintes répond ; les deux serveurs de modèles sont là ; une vraie question a reçu sa réponse en 17 s, modèle chargé à froid (« les riviennes » au lieu de « rivières »).
  - Cette question (« pourquoi la mer est salée ») est dans son historique : c'est moi, pas lui.
  - Pas vérifié : la voix, une vraie enceinte, son vrai téléphone. C'est l'objet de `ESSAIS-LIVE-5085.md`.
  - **Retour arrière** prêt : `C:\dev\jarvis-data\live-5085` (installateur 5.0.84 et `sauvegarde-avant`).
