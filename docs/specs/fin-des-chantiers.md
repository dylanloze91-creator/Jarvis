# Mission : fin des chantiers (10 décembre 2026)

Écrit par Claude (le chat, chef d'équipe) pour l'agent Claude Code du PC. À faire en une seule session, sans attendre l'utilisateur : il a demandé de **tout finaliser** pour repartir sur une base saine. Il veut seulement pouvoir mettre à jour Jarvis, sans rien faire d'autre.

Lis d'abord `CLAUDE.md` (sur `claude/fin-des-chantiers`), `AGENTS-COORDINATION.md` et `FEUILLE-DE-ROUTE.md` (§ 0 ter, sur `claude/feuille-19-nov`).

## Ce qui est déjà fait dans le nuage (rien n'a été essayé : npm n'y marche pas)

- `claude/live-5082` est à jour de `main` (avance rapide possible). C'est la Live 5.0.82 : une demande de modélisation va toujours à l'atelier, et Jarvis attend la libération de ses modèles en quittant. Rapport : `rapports/2026-12-07-live-5082-a-verifier.md`.
- `claude/fin-des-chantiers` part de `claude/dev` et contient :
  - `claude/holo-desk` ;
  - `claude/yeux-electronique` ;
  - `claude/cartes` ;
  - les deux correctifs de la 5.0.82, reportés.

  Conflits résolus à la main :
  - `CLAUDE.md` : la version courte est gardée, une section Holo desk a été ajoutée, et le détail est dans `docs/historique/atelier.md` ;
  - `AGENTS-COORDINATION.md` ;
  - `apps/desktop/src/main/yeux/examen.banc.ts` : la version de l'agent Yeux, plus le chemin « comme OpenAI » et `JARVIS_EXAMEN_CTX_VISION` du banc des cartes, sur tous les modèles comparés ;
  - `apps/desktop/src/main/index.ts` : la sortie ferme le Holo desk, puis attend la libération des modèles.
- Coordination : les lignes restées ouvertes sont closes, sur les deux branches.

## A. Publier la Live 5.0.82

L'utilisateur l'a demandé le 10 décembre. C'est son « publie » pour la 5.0.82 seulement.

1. Inscris ta tâche dans `AGENTS-COORDINATION.md`, puis réserve les deux cartes graphiques pour `release.sh`.
2. Prends une copie de travail à part (par exemple `C:/dev/Jarvis-live-5082`). Fais `git fetch`, puis avance `main` sur `claude/live-5082` avec `git merge --ff-only`. Si l'avance rapide est impossible, arrête-toi et dis-le.
3. Lance `bash release.sh` depuis `main`. Tout doit passer. Un test rouge = pas de publication, rapport, et arrêt de la partie A.
4. Vérifie la release `v5.0.82` : exe, blockmap, et `latest.yml` en 5.0.82.
5. **N'installe pas la Live** : l'utilisateur la mettra à jour lui-même par la mise à jour intégrée.
6. Libère les cartes.

## B. Jarvis Test sur la base propre

1. Prends une autre copie à part, sur `claude/fin-des-chantiers`. Lance `npm ci`, le build du cœur, puis `npm run typecheck`, `npm test` et `npm run lint`.
2. Répare ce que les fusions ont cassé : **un commit par correction**, avec l'essai qui le montre. Les endroits à regarder d'abord sont les trois fichiers aux conflits ci-dessus, et `packages/core/src/atelier/discussion.ts` (correctif de la Live posé sur l'atelier de Test).
   - **Ne régénère aucun `__golden__`.**
   - Si une réparation demande de changer une règle ou un comportement, arrête-toi et écris-le dans le rapport.
3. **Contexte des photos.** Les relevés ne concordent pas :
   - le banc des cartes (7 décembre, Ollama 0.40.21) dit qu'une photo de l'examen ne tient plus dans 4 096 ;
   - `regarder.ts` relance alors à 8 192, ce qui est lent (17 à 90 s mesurés le 4 décembre).

   Fais un seul essai sur une photo de l'examen avec `qwen3-vl:4b-instruct`, en réservant une carte. Si 4 096 est refusé, passe `VISION_NUM_CTX` à 8 192 (la relance double reste), ajoute un essai et note les durées avant et après.
4. Une fois tout vert, avance `claude/dev` sur `claude/fin-des-chantiers` (avance rapide, sans `--force`) et pousse.
5. Passe la version à `5.1.0-test.15`, puis lance `npm run package:win:test --workspace @jarvis/desktop`.
   - Si Jarvis Test est fermé, installe-le en silencieux, puis vérifie la version et le démarrage.
   - S'il est ouvert, laisse l'installateur et dis où il est.
   - Ne publie rien pour Test.

## C. Fin

- Section « État des versions » de `CLAUDE.md` mise à jour : sur `main`, la Live 5.0.82 publiée ; sur `claude/dev`, la Test `5.1.0-test.15` et ce qu'elle contient.
- Rapport `rapports/2026-12-10-fin-des-chantiers.md`, en français simple : ce qui est publié, ce qui est vert, ce qui a été réparé, ce qui reste. Chiffres seulement, pas de phrase de l'utilisateur.
- Coordination à « terminé », cartes libres, branche poussée.
- Ne supprime aucune branche. Les branches fusionnées restent, sans nouveau travail.

## Règles

- Jamais `--force`, jamais `reset --hard`. En cas de conflit Git, arrête-toi.
- Aucune clé ni aucun jeton dans un fichier ou un commit. Le dépôt est public : pas de chemin personnel en dehors de `C:/dev/…`, pas de nom de réseau, pas de phrase de l'utilisateur.
- Rien n'est envoyé à l'imprimante.
- Les variables du serveur Ollama ne sont pas touchées.
- Seule la 5.0.82 est publiée.
- Termine par le « RAPPORT DE VÉRIFICATION » de `.cursor/rules/verification.mdc`.
