---
statut: en-cours
pour: senior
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
