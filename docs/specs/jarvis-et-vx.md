# Jarvis et VX se parlent

Page de départ de la tâche 09, 28 décembre 2026. VX est le logiciel de montage de Dylan. Les deux programmes tournent sur le même PC et se servent du même modèle, Qwen 4, sur la même carte graphique.

## Ce qui existe déjà

VX cherche d'abord le Qwen 4 que Jarvis a chargé, et ne prend le serveur habituel d'Ollama que s'il ne le trouve pas. Il n'y a donc en général qu'un seul Qwen 4 en mémoire. Ce qui manque :

- quand les deux demandent en même temps, Ollama les fait passer l'un après l'autre sans rien dire : on voit seulement un programme lent ;
- Jarvis ne sait pas si VX est ouvert, ni où en est un montage.

## Le chemin choisi : des petits fichiers dans un dossier du PC

Un dossier de Windows propre à l'utilisateur, `%LOCALAPPDATA%\Jarvis-VX`. Pas de port, pas de réseau, pas de mot de passe à gérer, et chacun marche sans l'autre. Un serveur local dans chaque programme a été écarté : plus de code, un port ouvert, et rien de plus pour l'utilisateur.

| Fichier | Écrit par | Contenu |
| --- | --- | --- |
| `qwen4.json` | celui qui se sert de Qwen 4 | qui, son numéro de processus, pour quoi (un mot), jusqu'à quand |
| `attend-jarvis`, `attend-vx` | celui qui attend Qwen 4 | depuis quand il attend |
| `vx-etat.json` | VX | projet, étape, avancement, demande en cours, dernier export ; renouvelé toutes les 20 secondes, effacé à la fermeture |
| `vx-montage.json` | le montage automatique (`Monter.bat`), un programme à part | la même chose ; il reste après la fin, pour dire « fini » ou « raté » pendant 12 heures |
| `jeu.json` | Jarvis | un jeu tourne : numéro de processus de Jarvis et jusqu'à quand, jamais le nom du jeu ; renouvelé toutes les 20 secondes pour une minute, effacé à la fin de la partie |
| `demandes\<id>.json` | Jarvis | une demande de montage, telle que l'utilisateur l'a dite ; VX la prend en la renommant `<id>.prise` |
| `reponses\<id>.json` | VX | ce que VX a fait ou pourquoi il ne l'a pas fait |
| `vx-lien.json` | VX | l'adresse du lien direct et sa clé, tirées au hasard à chaque ouverture ; effacé à la fermeture |

Chaque fichier porte `"version": 1`. Il est écrit à côté puis renommé, pour n'être jamais lu à moitié. Un fichier illisible ou d'une autre version est ignoré.

## 1. Partager Qwen 4

- **Prendre son tour** : créer `qwen4.json`, en refusant s'il existe déjà. Celui qui l'a le renouvelle toutes les 20 secondes pour une minute, et l'efface à la fin de **chaque réponse**, pas à la fin du montage : l'autre peut passer entre deux.
- **Attendre** : Jarvis dit « VX se sert de Qwen 4, j'attends mon tour ». VX affiche la même chose pour Jarvis. Le bouton d'arrêt marche pendant l'attente.
- **Chacun passe** : le premier qui a commencé à attendre est servi, même si l'autre a déjà sa demande suivante. Sans nouvelles de lui pendant 3 secondes, on ne l'attend plus.
- **Fichier oublié** : si le programme n'existe plus, ou si l'heure est passée, le tour est libre.
- **Dix minutes au plus** : ensuite, on le dit et on arrête la demande. On ne passe jamais devant.
- **En cas de panne du dossier** : chacun travaille comme aujourd'hui. Ce partage évite d'attendre sans savoir, il ne protège rien de vital.
- Quand Qwen 4 trie aussi les demandes de Jarvis, le tri prend un seul tour. Les questions d'un mot posées hors du tri n'attendent pas.
- Le petit modèle qui parle n'est pas concerné : Jarvis répond toujours aux demandes simples pendant un montage.

Ce tour ne remplace pas la réservation `gpu.json` de l'équipe, qui sert aux essais.

## 2. Se parler

- **« VX est ouvert ? », « où en est mon montage ? »** : Jarvis lit `vx-etat.json` par règles, sans modèle. Un fichier de plus d'une minute, ou d'un programme fermé, veut dire « VX est fermé ». Il ne devine jamais un avancement.
- **« Dis à VX de raccourcir l'intro »** : Jarvis dépose la phrase. VX la passe à sa discussion, exactement comme si elle y était tapée, sur le montage ouvert. Elle s'annule donc avec Ctrl+Z. Jarvis rapporte la réponse de VX, et ne dit « fait » que si VX l'a dit.
- **Pas de blocage croisé** : Jarvis dépose la demande par règles, sans tenir Qwen 4. Sinon VX attendrait Jarvis, qui attendrait VX.
- **Refus dits** : VX fermé, aucun montage ouvert, une demande déjà en cours, pas de réponse au bout de dix minutes (la demande est alors retirée si VX ne l'a pas prise).
- **Une demande retirée n'est jamais faite** : Jarvis efface le fichier, VX le renomme pour le prendre ; un seul des deux réussit. Si VX l'avait déjà prise, Jarvis dit qu'il ne sait pas si c'est fait.
- **Une autre phrase pendant l'attente** : la demande reste chez VX. Sa réponse est donnée au prochain « où en est mon montage ? ».
- Une demande ne vaut que dix minutes : VX rouvert le lendemain ne fait rien de vieux.
- Depuis le PC seulement. Le téléphone et les enceintes peuvent demander où en est le montage, pas le changer.

### Le lien direct (carte 09j, étape 2)

Un canal nommé de Windows (`\\.\pipe\vx-jarvis-…`), ouvert par VX quand sa case « Travailler avec Jarvis » est cochée. Pas de port, rien à installer. Jarvis s'en sert pour transmettre une demande, et voit ce que VX fait pendant qu'il travaille ; sans lien, les fichiers ci-dessus, comme avant.

Une connexion par demande, un message JSON par ligne, dans cet ordre :

1. Jarvis : `{version: 1, cle}`. Mauvaise clé : VX ferme sans un mot.
2. VX : `{pret: true}`. Sans lui au bout de 2 secondes, Jarvis coupe et passe par les fichiers : rien n'a encore été demandé.
3. Jarvis : `{version: 1, id, texte, jusqua}`, la demande des fichiers avec son identifiant.
4. VX : `{prise: true}`, tout de suite : il tient la demande.
5. VX, autant de fois qu'il faut : `{avancement}`, ce qu'il fait ; vide : il réfléchit.
6. VX : `{version: 1, etat, texte}`, la réponse des fichiers.
7. Jarvis : `{recue: true}`. Sans cet accusé, VX laisse la réponse dans `reponses\<id>.json`.

- **Jamais deux fois** : une demande partie par le lien n'est jamais redéposée en fichier. Lien coupé ensuite : VX continue, et Jarvis lit la réponse dans le fichier. Coupé sans `prise` : au bout de dix secondes, Jarvis dit qu'il ne sait pas si VX la fait, et ne redemande rien.
- `vx-lien.json` ne compte que s'il vient du même programme que `vx-etat.json`, et Jarvis n'ouvre qu'un canal de ce PC.
- L'avancement se montre dans la fenêtre du PC et n'est gardé nulle part.

## 3. Un jeu passe avant tout

- Jarvis écrit `jeu.json` pendant une partie, même si le partage avec VX est décoché : les essais de l'équipe le lisent aussi (`scripts/jeu-en-cours.mjs`).
- Trop vieux, illisible, ou écrit par un Jarvis fermé : il ne compte pas.
- VX, case « Travailler avec Jarvis » cochée, ne charge alors aucun modèle : il attend la fin de la partie et le dit. Rien n'est perdu, le temps d'attente ne compte dans aucun délai, et le bouton d'arrêt marche. Les modèles que VX gardait sur la carte la quittent.
- Une demande de Jarvis reçue pendant une partie est refusée tout de suite, avec la raison : faite des heures plus tard, elle surprendrait.
- « Réponds quand même », dit à Jarvis, ne vaut que pour Jarvis.

## Ce qui reste privé

Le nom du projet et l'état du montage restent dans ce dossier du PC. Rien n'en est écrit dans ce dépôt, dans un journal ou dans la mémoire de Jarvis, et rien ne part vers un service en ligne ; la réponse reste dans l'historique de la discussion, marquée privée. Ailleurs que sur le PC, Jarvis ne dit ni le nom du projet ni les détails. Les essais inventent leurs noms.

## Dans quel ordre

1. Le tour de Qwen 4, côté Jarvis puis côté VX (branche à part, `jarvis/partage-qwen4`).
2. L'état de VX, et la question « où en est mon montage ? ».
3. La demande transmise.

Chaque morceau se livre seul. Un réglage `vx.enabled`, coupé par défaut, l'allume dans Jarvis ; dans VX, une case dans ses réglages.

## Réussi si

- deux demandes en même temps : la seconde le dit, attend, puis répond ; aucune des deux n'est perdue ;
- un programme arrêté d'un coup ne bloque pas l'autre plus d'une minute ;
- « où en est mon montage ? » est juste VX ouvert, et dit « fermé » VX fermé ;
- une demande transmise change le montage et s'annule d'un Ctrl+Z.
