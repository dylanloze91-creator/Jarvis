# Missions du 21 décembre 2026 (décisions de Dylan)

Écrit par Claude (chat), après lecture de RAPPORT-OUTILS.md, avec Dylan. Rapport final en français simple.
Branche de travail : `outils-qwen4`. Respecte CLAUDE.md et les règles du dépôt.

## Décisions validées par Dylan
1. **Brancher les outils 3D et le mode « exemples » directement dans la version Live** (Dylan n'utilise presque pas Jarvis Test et veut faire ses retours vite).
2. **Ajouter un interrupteur dans les réglages** pour couper les outils 3D et le mode « exemples » en un clic. Allumé par défaut.
3. **Le 7B reste le cerveau qui parle ; Qwen 4 est la « tête » pour le travail lourd.** Les outils 3D sont utilisés par Qwen 4 : quand Dylan demande une pièce, le 7B passe la main à Qwen 4 et prévient Dylan que la pièce arrive. Le mode « exemples » sert directement au 7B.
4. **PETG par défaut.** Dylan n'a que du PETG. Si on demande de l'ASA ou du PA-CF, Jarvis prévient que le jeu d'emboîtement n'est pas vérifié pour cette matière (valeurs recopiées du PETG).
5. Ne crée pas encore les 6 outils d'imprimante manquants : pas décidé.

## Ordre et conflits
Un autre agent travaille sur la branche `qwen4-cerveau` (cerveau, équipes, règles express, Whisper). Attends qu'il signale sa branche prête, puis repars d'elle avant de brancher tes outils, pour éviter les conflits dans le chef d'orchestre et `apps/desktop/src/main/index.ts`.

## Livraison
Tous les tests doivent passer. Si passer en Live demande de fusionner sur `main`, ouvre une pull request et demande à Dylan de la valider : ne fusionne pas toi-même sur `main`.
À la fin : RAPPORT-21-DEC.md, en français simple, avec ce que Dylan doit essayer à la voix (ex. « fais-moi une boîte de 120 par 80 avec un couvercle »).
