# Le détecteur d'Obico dans la veille, en observation seulement

Rapport du 3 décembre 2026. Jarvis Test seulement (branche `claude/dev`, version `5.1.0-test.13`).
Rien de publié, rien sur `main`, la Live n'est pas touchée. Écrit par Claude Code (agent Corrections).

## En bref

- La veille des impressions passe maintenant **une photo par minute au détecteur d'Obico**. Il **note** son score. Il ne fait **rien d'autre** : ni pause, ni annulation, ni notification.
- gemma3:4b n'est plus utilisé par la veille. Elle ne se sert plus de la carte graphique.
- La règle « trop sombre » est retirée. Seule une image vraiment noire n'est pas jugée.
- « Regarder n'importe quoi » se sert maintenant de `qwen3-vl:4b-instruct`.
- Le téléchargement de la voix Piper est réparé.
- **La veille de ton PC n'a pas été réinstallée** : elle tourne encore avec l'ancienne version (gemma3:4b). C'est à toi de lancer la commande du § 2.

## 1. Ce qui est fait

**Fusions.** `claude/surveillance-qui-agit` puis `claude/yeux-banc` sont dans `claude/dev`. Seul le tableau de coordination était en conflit (chacun y avait ajouté sa ligne) : les lignes des deux côtés sont gardées. Aucun code en conflit.

**Obico, en observation.**

- Le détecteur reste **un programme à part** (sa licence, AGPL-3.0, le demande). Ses fichiers sont dans `C:\dev\jarvis-data\yeux\obico`, hors du projet. Il n'est **pas** dans l'installateur de Jarvis.
- J'y ai ajouté un petit programme, `outil\obico_veille.py` : on lui donne une photo, il rend un score. Mêmes réglages que le banc du matin, ceux d'Obico, sans retouche.
- Pendant une impression, la veille prend **une photo par minute** et la lui passe. Ça tourne sur le processeur : plus besoin de réserver la carte graphique.
- Chaque lecture est notée dans le dossier de l'impression (`detecteur.jsonl`) : l'heure, le score, « alerte » si le score dépasse 0,38, « alerte forte » s'il dépasse 0,78.
- **Il ne déclenche jamais rien.** Même avec une alerte forte, rien ne part vers l'imprimante et aucune notification n'est envoyée. Un essai le vérifie avec une fausse imprimante qui compte tout ce qu'elle reçoit.
- Si le dossier d'Obico n'est pas là, la veille marche comme avant et ne note rien.

**À la fin, le questionnaire compare.** Quand tu as répondu, la page « résultat » montre pour le détecteur :

- **fausses alertes** : les minutes où il a alerté alors que tout allait bien ;
- **défaut vu** et **défaut raté** : les minutes après la première photo où tu vois le défaut ;
- **entre deux** : les minutes entre la dernière bonne photo et la première mauvaise. On ne sait pas, donc elles ne comptent ni pour ni contre lui ;
- les **alertes tenues** (3 minutes de suite en alerte) et, s'il a vu le défaut, au bout de combien de minutes ;
- un résultat pour l'impression : « défaut vu », « défaut raté », « fausse alerte » ou « pas d'alerte, à raison ».

Le total de toutes les impressions est dans `C:\dev\jarvis-data\yeux\impressions\bilan.md`.

**gemma3:4b.** La veille ne l'appelle plus, ne parle plus à Ollama et ne réserve plus la carte. Ses anciennes réponses restent visibles sur les pages des anciennes impressions (« Ancien modèle »).

**« Trop sombre ».** La règle écartait 66 photos d'examen où l'on voyait pourtant la pièce. Elle est retirée. Il reste une seule exception : une image **vraiment noire** (caméra dans le noir, presque aucun détail) n'est pas jugée. J'ai mesuré tes 478 photos pour régler ça : les images noires ont leurs points les plus clairs à 8 sur 255, les photos de nuit où la pièce se voit sont bien au-dessus. La limite est à 30.

**« Regarder n'importe quoi ».** Le modèle par défaut est `qwen3-vl:4b-instruct` à la place de gemma3:4b. L'étiquette `qwen3-vl:4b` est supprimée du PC, la version instruct est gardée. gemma3:4b est toujours installé (je ne l'ai pas supprimé : tu ne l'as pas demandé).

**Voix Piper.** Cause trouvée : le site qui héberge les voix a **remplacé ses fichiers** fin novembre (il a réentraîné ses voix). Jarvis téléchargeait « la dernière version », qui n'est plus celle qu'on attend, d'où l'empreinte différente. Les copies qui avaient déjà les voix ne voyaient rien ; une copie neuve bloquait. Correction : Jarvis télécharge maintenant **la version figée** du site (celle de son étiquette `v1.0.0`), qui ne changera plus. **Je n'ai pas touché aux empreintes attendues** : j'ai retéléchargé les quatre fichiers à cette adresse et ils ont exactement ces empreintes.

**Un petit défaut en plus.** Dans cette copie, l'essai de la surveillance qui agit ne se chargeait pas (une première ligne de fichier que Windows lit mal). Corrigé.

## 2. Comment réinstaller la veille

**Je ne l'ai pas fait.** Sur le PC, quand tu le décides :

```
powershell -ExecutionPolicy Bypass -File C:\dev\Jarvis-nuit\apps\desktop\scripts\veille-impressions.ps1 installer
```

Ce que ça fait :

- remplace la veille en place par la nouvelle et la relance ;
- installe aussi **la surveillance qui agit**, mais **coupée** : elle ne fait rien tant que tu ne l'actives pas toi-même sur sa page `/surveillance` (voir `rapports/2026-12-02-surveillance-qui-agit.md`) ;
- ne touche pas au dossier d'Obico.

Pour vérifier après :

```
powershell -ExecutionPolicy Bypass -File C:\dev\jarvis-data\yeux\veille\veille-impressions.ps1 statut
```

Tu dois lire « Détecteur d'Obico : présent » et « Carte graphique : la veille ne s'en sert plus ».

Mieux vaut le faire **quand aucune impression ne tourne**.

## 3. Ce que tu dois faire à chaque impression

1. **Pendant** : rien. Lance ton impression comme d'habitude. Tu ne recevras aucune alerte du détecteur, c'est normal.
2. **À la fin** : remplis le questionnaire (le lien arrive sur ton téléphone, comme avant).
3. **Le plus important** : s'il y a un défaut, choisis bien **la première photo où il se voit**. C'est cette réponse qui dit si le détecteur a eu raison.
4. Si tu veux, regarde la page « résultat » : elle te dit ce que le détecteur aurait vu.

Après une dizaine d'impressions, dont des ratées, on saura s'il fait peu de fausses alertes et s'il voit les vrais défauts. C'est seulement là qu'on pourra décider de lui laisser déclencher une alerte ou une pause.

Un conseil qui aide beaucoup : **une lampe devant la pièce**, pas derrière.

## 4. À savoir

- **Place sur le disque** : une photo par minute, c'est environ 6 Mo par heure d'impression, rangés dans le dossier `minutes` de chaque impression. Le questionnaire ne montre toujours que la photo des 10 minutes.
- **Ce que le détecteur sait voir** : le spaghetti. Au banc, il n'a presque pas vu les pièces décollées (2 sur 17).
- **Ses seuils sont ceux d'Obico.** Je ne les ai pas réglés sur tes photos d'examen.
- **Tes photos d'examen** restent un examen : rien n'y est entraîné.

## 5. Les essais

- **Avec le vrai détecteur**, sans imprimante : la vraie veille, contre une fausse imprimante qui lui montrait deux de tes photos (lues sur le PC, rien n'en est sorti). Photo sans problème : score 0, pas d'alerte. Photo avec spaghetti : score 1,24, « alerte notée ». Environ 1,5 seconde par passage. Aucune commande envoyée à la fausse imprimante.
- **Avec un faux détecteur** (essais automatiques, 11 essais) : score noté, aucun geste, aucune notification ; détecteur absent ; calcul des fausses alertes, défauts vus et ratés ; image noire.
- **Le nouveau modèle de vision** : un essai court avec les réglages de l'application. Il décrit bien l'imprimante, en 7 secondes une fois chargé.
- **Voix Piper** : les quatre fichiers retéléchargés à l'adresse figée ont les empreintes attendues.

**Pas fait** : aucun essai sur la vraie imprimante (elle est en réparation), aucune impression réelle observée avec le détecteur, « regarder n'importe quoi » pas essayé dans la fenêtre de Jarvis Test avec le nouveau modèle.

## 6. Installateur

`C:\dev\Jarvis-nuit\apps\desktop\release-test\Jarvis-Test-Setup-5.1.0-test.13.exe`, construit, **non installé**. Il ne contient pas le détecteur d'Obico.

Pour Jarvis Test, la seule chose qui change dans cette version est le modèle de « regarder n'importe quoi ». La veille, elle, s'installe à part (§ 2).

## 7. Sécurité

Aucune photo et aucune donnée de l'utilisateur dans le dépôt. Aucune clé. Le détecteur d'Obico et son modèle restent hors du dépôt.
