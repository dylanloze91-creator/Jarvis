# Qwen 4 sur des cartes louées, pour essayer plus vite

Demande de Dylan, 30 décembre 2026. Il a des crédits RunPod qu'il ne peut pas récupérer. Son idée : un Qwen 4 sur sa carte et deux sur des cartes louées, pour mener plusieurs essais à la fois. Pour le **testeur**. Rien ne change dans Jarvis : c'est un outil de l'équipe.

## Son accord

Donné au responsable, à la voix, le 30 décembre à 11 h 56 : louer des cartes, **5 dollars au maximum** sur ses crédits, tout compris (disque aussi). Une carte de tâche ne remplace pas son oui : demande-le-lui **une seule fois**, dans ta session, avant la première location, avec le prix. Il couvre ensuite toutes les locations de cet essai jusqu'à 5 dollars. Au-delà : arrêt, et une nouvelle question. Aucun rechargement du compte, jamais.

Il veut que ce soit automatique : ne lui demande rien d'autre, sauf la clé si elle manque.

## La clé

`RUNPOD_API_KEY`, variable du PC (`FEUILLE-DE-ROUTE.md`). Vérifie seulement qu'elle existe ; ne l'affiche pas, ne l'écris nulle part, ne la copie pas sur la machine louée. Absente ou refusée : Dylan la met lui-même, dis-lui où en deux phrases.

## Étape 1 — une carte, une preuve

1. Lis le solde et le prix du jour par l'API de RunPod. Note-les sur la carte 03c. Moins de 5 dollars de solde : le plafond devient le solde.
2. Une carte de 24 Go : RTX A5000 (0,27 $ l'heure, relevé le 11 décembre), ou RTX 3090 (0,50 $) si la mémoire vive de la première ne suffit pas. Offre « Secure ». **Aucune des deux libre au bout de dix minutes : n'attends plus** (responsable, 30/12, 12 h 27). Prends une autre carte NVIDIA de 24 Go ou plus, la moins chère qui est libre, jusqu'à 0,90 $ l'heure (L4, RTX 4090, A40, RTX A6000…). Le plafond de 5 dollars ne bouge pas. Disque pour environ 40 Go de modèle.
3. Le même Strata, le même fichier (IQ3_XXS), les mêmes 131 072 jetons et les mêmes réglages que sur le PC. Versions et sommes de contrôle notées. Strata n'écoute que sur la machine elle-même.
4. Le PC la joint par un tunnel SSH, sur un port local libre. Le Jarvis d'essai croit parler à un Strata d'ici : **aucune adresse publique, aucun changement dans son code**. S'il en faut un, arrête et écris pourquoi.
5. Rejoue une mission déjà réussie sur le PC, de zéro. Compare : cas cachés réussis, durée, vitesse. Un essai ne prouve pas l'égalité, il montre que ça marche ; dis-le ainsi.

**Une heure de mise au point au plus.** Ça ne marche pas : supprime la machine, écris la cause, reprends sur la 3080. Ce détour ne doit pas coûter plus de temps qu'il n'en fait gagner.

## Étape 2 — la deuxième

Seulement si l'étape 1 est bonne **et** s'il y a au moins deux essais à mener en même temps. Une seconde machine, la même : si l'une tombe, l'autre continue. Commence par deux missions à la fois (une ici, une louée). Trois seulement si le PC suit : c'est lui qui fait tourner Jarvis et les suites d'essais ; les règles de mémoire de `REGLES.md` tiennent toujours. Une copie de travail et un dossier de données par mission.

## Dylan garde son PC (son idée, 30 décembre, 12 h 25)

Une fois l'étape 1 bonne, les essais Qwen 4 qui peuvent se faire sur la carte louée **y vont d'abord**, et la 3080 reste libre pour lui. Il se sert de Jarvis ou de sa carte : l'essai local s'arrête comme aujourd'hui, l'essai loué continue. Il joue : une seule mission louée à la fois et aucune suite complète, le processeur est à lui. Vérifie que le Jarvis d'essai relié à la carte louée ne se met pas en pause pour la 3080 ; si c'est le cas, note-le, ne retire pas la protection dans son code.

## La machine s'éteint toujours

- Avant tout téléchargement : un arrêt automatique **dans la machine** (sur le modèle de `training/cloud/garde_fou.sh`), 3 heures au plus, essayé une fois avec un délai court. Il ne marche pas : on ne continue pas.
- Un second arrêt côté PC, qui agit même si ta session est morte.
- Pas d'essai depuis 15 minutes : supprime-la. À la fin, **supprimée** et pas seulement arrêtée, le disque coûte aussi ; vérifie par la liste des machines qu'il ne reste rien à payer. Ne touche qu'aux machines que tu as créées, jamais à celles ni aux disques de Dylan.
- La dépense réelle sur la carte 03c après chaque location.

## Le dire pendant que ça tourne (demande de Dylan, 30 décembre, 12 h 52)

**Le nom de la carte d'abord (demande de Dylan, 30 décembre, 14 h 45).** Il a découvert une A40 sur RunPod sans que personne l'ait prévenu. Dès que la machine s'allume, avant le premier essai, la ligne « Machine louée » de `RAPPORT.md` commence par : le nom exact de la carte **que la machine montre** (pas seulement celui demandé), sa mémoire, son prix à l'heure. Si ce n'est ni une 3090 ni une 4090, ajoute en quelques mots ce que c'est. Exemple : « A40 (carte de serveur, 48 Go), 0,60 $ l'heure ». Ces trois informations restent dans la ligne à chaque mise à jour. Le responsable prévient Dylan ; personne n'attend de réponse pour continuer, tant que la carte est dans les règles ci-dessus.

Il ne veut pas payer une machine qui ne sert à rien, et le responsable doit pouvoir regarder à tout moment. Tant qu'une machine est allumée :

- Une ligne **« Machine louée »** en tête de ta partie de `RAPPORT.md`, réécrite et poussée toutes les 20 minutes, et à chaque location, fin d'essai ou suppression : heure ; allumée depuis ; ce qu'elle fait en ce moment ; essais finis, réussis, ratés ; dépensé sur 5 dollars ; heure d'arrêt automatique. Exemple : « 13 h 10 : allumée depuis 12 h 25, mission 09d-3, 1 essai fini (bon), 0,40 $ sur 5, arrêt à 15 h 25 ». Fais-la écrire par un petit programme si tu peux, pour ne pas te couper dans ton travail.
- **Deux ratés pour la même raison**, si la raison vient de la machine ou de nos outils : supprime-la, écris la cause, préviens. Un raté de Qwen 4 lui-même est un résultat, pas une panne.
- Rien ne tourne dessus depuis 15 minutes : supprime-la (au lieu de 20 plus haut).

## Ce qui part là-bas

Le code, déjà public, et des phrases inventées. Jamais : données de Jarvis, conversations, souvenirs, photos, fiche de Dylan, clé, jeton, phrase recopiée de lui. Jarvis d'essai avec un dossier de données neuf.

## À quoi ça sert, dans l'ordre

1. Les cartes qui attendent un essai avec Qwen 4 : 03o, 03p, 03r, 03s, 03t, 03y.
2. Les missions de l'apprenti (03c).
3. La mesure de la 04k quand elle est prête.

Reste sur le PC : tout ce qui touche la vraie fenêtre avec la vraie 3080, le jeu, la mémoire du PC et Strata lancé par Jarvis.

**Réussi si** : deux essais Qwen 4 finis dans le temps d'un, sous 5 dollars, plus aucune machine allumée à la fin.
