---
statut: a-verifier
pour: testeur
depend-de: 03v
---

# 05d — Qwen 4 tourne toujours par Strata

**PRIORITÉ 1, ce soir** (décision de Dylan, 29 décembre, 19 h 05) : dès qu'on se sert de Qwen 4, c'est par Strata. Les autres modèles (celui qui parle, Ornith, la mémoire) restent sur Ollama.

**Déjà là, rien à télécharger** : Strata 0.2.44 et le modèle sur `F:\essai-strata`, le traducteur Ollama ↔ Strata (`tests/essai-strata/adaptateur.mjs`, port 11500). Mesuré : 61, 61 et 60 demandes réussies sur 62 ; 80 à 85 jetons par seconde contre 9 en mission par Ollama ; 32 768 jetons de contexte, 9 codes sur 9.

- **Pour ce soir, en deux temps** : 1. le Jarvis d'essai et Jarvis Développeur s'en servent, avec le traducteur ; le testeur peut commencer sans attendre la suite. 2. Jarvis le lance, le surveille et l'arrête lui-même.
- **Un seul endroit décide** où va Qwen 4 : discussion, missions, atelier, yeux, topo. Fais la liste des endroits qui l'appellent, et n'en oublie aucun.
- **Les réglages de la 03v** passent bien par le traducteur : réflexion, température, top_p, top_k, pénalité, réflexion gardée d'un tour à l'autre. Prouve-le sur une trace.
- **Jamais Qwen 4 chargé deux fois** (Strata et Ollama) : la mémoire du PC a déjà été presque pleine le 28 décembre. Au moins 8 Go restent libres, le petit modèle qui parle compris.
- **Strata en panne ou absent** : Ollama prend le relais **en le disant**, jamais en silence, et Jarvis essaie de le relancer. Dylan veut Strata tout le temps : ce secours doit rester rare et se compter.
- **Un jeu, Forge, Dylan** : la carte se libère comme avant avec Ollama. Strata s'arrête, puis revient.
- En `127.0.0.1` seulement ; rien n'est envoyé dehors ; Jarvis n'arrête que ce qu'il a lancé ; les variables d'Ollama ne bougent pas. Sans ce réglage, Jarvis est celui d'avant.
- **Les longs textes** : aujourd'hui 131 072 jetons avec Ollama, mesuré seulement jusqu'à 32 768 avec Strata. Prends la plus grande taille que le testeur aura validée (carte 05) ; un texte plus long que ça se dit, il n'est jamais coupé en silence.
- **VX ensuite** : il se sert aussi de Qwen 4. Écris ici ce qu'il lui faudra, n'y touche pas ce soir.

**Rien ne va dans la Live sans le « publie » de Dylan.**

**Réussi si** : une mission entière et une discussion passent par Strata, la trace le montre ; Strata coupé exprès, Jarvis le dit et continue ; un faux jeu lancé, la carte est libre en moins de dix secondes.

## Journal
- 29/12, 19 h 10 (responsable) : écrite.
- 29/12, 19 h 43 (senior) : **premier temps écrit et poussé**, branche `claude/equipe-05d-strata` (`7ecd665a`, part de la 03v). Relecture en cours ; rien d'essayé avec le vrai Strata.
  - **La méthode, en simple** : toutes les demandes aux modèles passent par une seule porte. Si la demande est pour Qwen 4 et que le réglage est allumé, la porte l'envoie à Strata et rend la réponse comme si Ollama avait répondu. Le reste de Jarvis ne change pas. Le traducteur du testeur n'est plus nécessaire : il est dans Jarvis.
  - **Pour l'allumer** (Jarvis d'essai) : dans `settings.json`, `"strata": { "enabled": true }`. Strata lancé à la main sur le port 8099 pour l'instant.
  - **Ce qui passe par la porte** : la discussion et le tri, la tête, les missions et les questions de Développeur, le banc, l'atelier 3D, le préchauffage, le rechargement après une image. Les yeux se servent d'un autre modèle : pas concernés.
  - **Jamais deux fois** : avant de servir par Strata, Qwen 4 est déchargé d'Ollama. Strata en erreur : il rend la carte avant qu'Ollama charge. Strata qui charge : Jarvis attend, il ne charge rien ailleurs.
  - **Panne** : Ollama prend le relais ; c'est dit pendant l'attente (« Strata ne répond pas : je passe par Ollama, ce sera plus lent »), écrit au journal et compté. Chaque demande suivante réessaie Strata.
  - **Jeu, image, repos** : Strata rend la carte (`/unload`) aux mêmes moments qu'Ollama, et recharge à la demande suivante.
  - **Texte trop long** : Strata refuse sans couper ; Jarvis le dit en français, avec les deux nombres, et n'envoie rien à Ollama.
  - **VX** : tant que VX charge Qwen 4 par Ollama, les deux seraient chargés ensemble. Choix, qui se défait : VX allumé, Strata ne sert pas, et le réglage dit pourquoi. **Ce qu'il faudra à VX** : envoyer ses demandes à la même adresse que Jarvis (Strata, en « OpenAI », ou la porte de Jarvis), garder le tour `qwen4.json`, et ne plus charger Qwen 4 dans Ollama.
  - **Reste, second temps** : Jarvis lance, surveille et arrête Strata lui-même (avec les trois pièges du testeur : rien écrit sur le disque, pas de mise à jour toute seule, mémoire à 8 Go libres vérifiée avant de charger) ; une case dans les réglages ; la taille lue chez Strata pour la tête aussi (aujourd'hui la même, 131 072).
- 29/12, 20 h 03 (senior) : **rendue**, branche `claude/equipe-05d-strata`, `31f57174` (part de la 03v). Deux relectures ont trouvé le même genre de défaut (Qwen 4 pouvait se charger deux fois dans plusieurs cas) : j'ai changé de méthode au lieu de boucher les trous un par un. La nouvelle version n'est pas relue.
  - **Ce que Dylan veut au fond** : Qwen 4 plus rapide et qui lit plus, sans jamais avoir à s'occuper de Strata. **Ce que ça ne couvre pas** : VX (voir plus bas), et une case dans les réglages (le réglage s'écrit encore dans le fichier).
  - **La méthode, en simple** : un seul gardien sait où vit Qwen 4, chez Strata ou chez Ollama, et compte les réponses en cours. Avant chaque demande, Jarvis lui demande où aller. On ne change de côté que si l'autre a rendu la carte et que plus rien n'y répond. Dans le doute, la demande échoue en le disant plutôt que de charger deux fois. Strata est lancé par Jarvis comme un programme à lui, et s'arrête avec lui.
  - **La cause des défauts** : la première version décidait à chaque demande, sans mémoire, et rendait la carte « au mieux ». **Pourquoi ça ne reviendra pas** : il n'y a plus qu'un endroit qui décide, une décision à la fois, et les essais vérifient à chaque appel du faux Strata et du faux Ollama que Qwen 4 n'est jamais chargé des deux côtés.
  - **Réglages** (Jarvis d'essai, `settings.json`) : `"strata": { "enabled": true }` avec Strata lancé à la main sur 8099 ; ou, pour que Jarvis le lance, ajouter `"dossier"` (le dossier de Strata) et `"config"` (le fichier `.json` que `strata launch` a écrit une fois : c'est lui qui porte le modèle, les 131 072 jetons, la carte et « rien sur le disque »). Les anciens `modeles`, `famille`, `contexte`, `carte`, `env` n'existent plus.
  - **Lancement** : Jarvis lance le serveur de Strata directement, sur ce PC seulement, sans mise à jour ni téléchargement, sans charger le modèle (il se charge à la première demande). Jarvis tué : Strata s'arrête seul. Avant de laisser Strata charger, Jarvis vérifie qu'il restera 8 Go de mémoire ; sinon Ollama sert et c'est dit. Trois lancements par demi-heure au plus.
  - **Panne** : Ollama ne sert que si Strata a rendu la carte (ou est arrêté) ; le Strata de Jarvis qui ne la rend pas est arrêté sur-le-champ ; un Strata lancé à la main qui la garde : la demande échoue avec une phrase. Le relais est dit pendant l'attente, écrit au journal, compté (`etat` du Jarvis d'essai). Strata est retenté au bout de trente secondes, jamais pendant une réponse d'Ollama.
  - **Missions (point du testeur)** : avant de préparer un autre modèle de code, Strata rend la carte, sinon la préparation échoue en le disant ; « libérer le modèle » pour la discussion libère aussi Strata. Qwen 4 doit rester installé dans Ollama (c'est le relais).
  - **Aussi couverts** : jeu (carte rendue dès la fin de la réponse en cours, jamais au milieu), image, repos, entraînement, résumé YouTube, réglage coupé ou VX allumé (Strata rend la carte avant qu'Ollama serve), Jarvis d'essai (il ne décharge jamais le Qwen 4 de la Live : Ollama sert). Un refus de Strata (texte trop long ou autre 4xx) se dit et ne part pas à Ollama ; une réponse coupée en route n'est plus prise pour entière.
  - **VX** : VX allumé, Strata ne sert pas, et le réglage dit pourquoi (les deux chargeraient Qwen 4 ensemble). **Ce qu'il faudra à VX** : envoyer ses demandes à Strata lui aussi, garder le tour `qwen4.json`, ne plus charger Qwen 4 dans Ollama.
  - **Limites, dites** : rien n'est essayé avec le vrai Strata. Trois choses lues dans son code mais jamais vues tourner : le lancement direct du serveur (`--lazy`, `--owner-fd 0`, `--offline`), l'arrêt seul quand Jarvis meurt, et `/unload?wait=5` pendant une réponse. Pas de case dans les réglages. La tête ne lit pas encore sa taille chez Strata (la même aujourd'hui, 131 072). La suite complète n'est pas lancée.
  - **Contrôles** : types et style bons. Cœur : passage vers Strata 13 verts ; réglages, téléphone, fournisseurs 229 verts. Bureau, un fichier à la fois : gardien 16, changement de modèle 5, repos 12, modèles 9, atelier 4, images 17, entraînement 7, développeur 7, discussion figée 6, orchestre 22 : tous verts.
  - **Comment l'essayer**, sans Windows : `npx vitest run --root packages/core src/strata` et `npx vitest run src/main/strata` dans `apps/desktop`. **Sous Windows avec le vrai Strata (testeur)** : 1) réglage avec `dossier` et `config`, Strata arrêté : une phrase à Qwen 4 doit le lancer et répondre ; `etat` montre `strata.state: "pret"`. 2) `nvidia-smi` et `/api/ps` d'Ollama pendant la réponse : Qwen 4 d'un seul côté. 3) Arrêter Strata dans le gestionnaire des tâches en pleine réponse : la phrase de relais, puis Ollama ; trente secondes après, retour à Strata. 4) Fermer Jarvis, puis le tuer : plus aucun processus de Strata. 5) Une mission avec Ornith au Codeur après une phrase à Qwen 4 : pas de « Modèle encore chargé ». 6) Un jeu ouvert : la carte est rendue.
