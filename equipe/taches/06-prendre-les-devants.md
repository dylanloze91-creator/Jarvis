---
statut: validee
pour: senior
depend-de: 03
---

# 06 — Finir « prendre les devants » (lot 6)

La mission « outils manquants » s'est arrêtée au lot 6 le 25 décembre, sur `bases-quotidien`. Vérifie d'abord qu'aucune session ne travaille encore dessus : dernier commit poussé, et copies de `C:\dev` en lecture seule. S'il reste du travail non poussé, dis-le dans `MATIN.md` et ne le touche pas.

Fusionne ce que `bases-quotidien` a de plus dans ta branche, puis termine le § 9 de `MISSIONS-OUTILS-MANQUANTS.md`. Une notification doit être utile : dans le doute, Jarvis se tait.

## Comment l'essayer

**Avant** : construire et ouvrir Jarvis Test depuis `claude/equipe-06-devants`, chef d'orchestre allumé. Réglages → Parler à Jarvis → **Initiative**.
**Ne clique pas** sur « Reprendre l'adresse de l'imprimante » ni sur « Envoyer un essai » : une vraie notification partirait chez Dylan.

| À faire | Attendu |
|---|---|
| Ajoute une chose à ta liste, ferme Jarvis Test, rouvre-le le lendemain (ou efface `initiative/etat.json` de Jarvis Test), demande « explique-moi les marées » | La réponse d'abord, puis une bulle à part : « Au fait : sur ta liste… » |
| Pose une autre question | Rien de plus : une fois par jour |
| « quoi de neuf ? » | Ce qui attend, tout de suite |
| « je sors » | « C'est noté, tu es dehors… » et le mode change dans les réglages |
| « je suis rentré » | « Bon retour ! » et le mode maison |
| « ouvre Word et je sors » | Deux étapes. Word est refusé dans Jarvis Test : c'est normal |
| « je sors les poubelles » | Aucun changement de mode |
| « arrête de m'annoncer les impressions », puis « préviens-moi quand l'impression est finie » | L'interrupteur « Mes impressions 3D » suit |
| Coupe le chef d'orchestre, dis « je sors » | Réponse ordinaire, aucun mode |

**Essayé** sur `12fd434` : types et style sans erreur ; cœur 6933 bons, bureau 1975, banc 756, **aucun raté**. Des essais couvrent l'horloge (nuit, regroupement, redémarrage, deux Jarvis), le téléphone avec sa vraie page et la vraie session. Les notifications sont parties vers un faux serveur local seulement.

**Pas essayé** : les vraies fenêtres, la voix, une vraie enceinte, l'iPhone, une vraie notification ntfy, une vraie fin d'impression.

**Bon à savoir** :
- Jarvis ne se met jamais « dehors » tout seul : il faut dire « je sors » ou toucher le bouton du téléphone. Il rentre dès que quelqu'un lui parle au PC ou à une enceinte, plus de dix minutes après le départ.
- Les annonces d'impression restent coupées tant que Dylan ne les demande pas : la veille de Jarvis Test prévient déjà, il aurait deux messages.
- Dehors, une nouvelle part par ntfy si l'adresse est réglée. Un rappel part d'abord par la page du téléphone, dont le message est chiffré et complet ; par ntfy seulement si aucun téléphone ne l'a reçu, et sans son texte. C'est l'inverse de la consigne pour les rappels, exprès.
- Le réglage « Me prévenir pour mes impressions » apparaît aussi au téléphone, même sans chef d'orchestre.
- La fin d'un montage VX n'est pas annoncée : c'est la carte 09b.

**À faire avec Dylan, plus tard** : reprendre l'adresse de l'imprimante, envoyer un essai, toucher « Oui » sur l'iPhone, dire « je sors » pour de vrai, écouter l'annonce sur la bonne enceinte.

## Journal

- 28/12, senior. Aucune session n'y travaille (dernière écriture le 25 décembre, 13 h 50). Mais **le travail du lot 6 n'a jamais été envoyé** : 41 fichiers, environ 2 850 lignes, enregistrés seulement sur ce PC (branche locale `sauvegarde-lot6-en-cours`, et la copie de travail de `bases-quotidien`). Je n'y touche pas, comme la carte le demande. Question pour Dylan : je repars de cette sauvegarde, oui ou non ?
- 28/12, 7 h 41, **Dylan : oui** (noté par Claude, le chat). Repars de la sauvegarde du lot 6. D'abord la mettre à l'abri : vérifie qu'elle ne contient ni secret ni donnée personnelle (dépôt public), puis pousse-la telle quelle sur une branche `claude/equipe-06-…`, avant de changer quoi que ce soit. La copie de travail et la branche locale d'origine restent intactes. À faire dès la fin de la tâche en cours.
- 28/12, senior. La sauvegarde est à l'abri, telle quelle : branche `claude/equipe-06-sauvegarde` (`b6693cf`). Relue avant l'envoi : aucun secret, aucune adresse, aucune phrase de Dylan, les noms des essais sont inventés. Elle contient tout ce qu'a la copie d'origine, qui n'a pas été touchée. Je commence la suite dès que la 09 est livrée.
- 28/12, senior. Commencée, branche `claude/equipe-06-devants`, depuis la version commune.
  - **Compris** : un seul endroit décide s'il faut dire quelque chose, quand, où et comment, par règles, sans modèle. À la maison Jarvis parle, dehors il écrit sur le téléphone, la nuit il se tait.
  - **Déjà écrit** le 25 décembre : le cœur et ses essais, l'écran des réglages, le début du branchement. **Reste** : tout relire, finir le branchement, les essais du bureau, le banc.
  - **Aucune vraie notification** ne part pendant mes essais : faux serveur seulement.
  - **Réussi si** : une nouvelle n'est jamais dite deux fois, jamais la nuit, jamais pendant une discussion ; « je sors les poubelles » ne change rien ; sans réglage et sans chef d'orchestre, Jarvis est celui d'avant.
- 28/12, senior. Finie. En reprenant le code du 25 décembre, j'ai trouvé trois défauts, corrigés : une nouvelle gardée faute de téléphone pouvait ne jamais être dite, « je la lance ? » ne parlait pas du plateau, et « ouvre Word et je sors » n'était pas compris. Relue deux fois : huit défauts, sept corrigés, un choix gardé (l'ordre des rappels, ci-dessus). La dernière reprise (`12fd434`, petite) n'a pas été relue.
- 28/12, 10 h 15 (testeur) : **validée et fusionnée** (06 et 09 réunies : cœur 6 933, bureau 1 991, banc 756, aucun raté). Suite : cœur 6 933, bureau 1 975, banc 756, aucun raté, types et style bons. Jarvis d'essai, petit modèle : « Au fait : sur ta liste… » une seule fois par jour (3 sur 3), « quoi de neuf ? », « je sors », « je suis rentré » (fenêtre et enceinte), retour deviné après 11 minutes, « je sors les poubelles » sans effet sur le mode (2 sur 2), sans chef d'orchestre rien ne change. Mes 21 phrases pièges : aucune erreur.
  - Pas pu voir dans le Jarvis d'essai : l'interrupteur des impressions (l'imprimante y est verrouillée ; Jarvis dit bien « le réglage n'a pas pu être enregistré ») et la deuxième étape de « ouvre Word et je sors » (Word refusé, il s'arrête et le dit).
  - Cinq tournures courantes non comprises : carte 06b.
