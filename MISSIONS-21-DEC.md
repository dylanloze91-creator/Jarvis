# Missions du 21 décembre 2026 (décisions de Dylan)

Écrit par Claude (chat), après lecture de RAPPORT-JARVIS.md, avec Dylan. Dylan n'est pas développeur : rapport final en français simple.
Branche de travail : `qwen4-cerveau`. Respecte CLAUDE.md et les règles du dépôt.

## Décisions validées par Dylan
1. **Le 7B reste le cerveau de Jarvis par défaut.** Qwen 4 n'est pas retiré : il devient la « tête » pour le travail lourd où la vitesse ne compte pas (3D, VX, achats, tâches de nuit). Le 7B lui passe la main quand c'est lourd. Garde le réglage « Quel cerveau ? ».
2. **Équipes Musique, Concentration et Mémoire sur `qwen2.5:7b`, sur la carte graphique, par défaut.** Dylan t'autorise à modifier ses réglages pour ça (fais une copie de sauvegarde du fichier avant).
3. **Corriger les règles express.** 7 phrases du banc échouent à cause d'elles, avec n'importe quel cerveau (ex. « lance Steam » envoyé à Musique, « Cherche le fichié facture EDF » envoyé sur Internet, « t'as regardé mes mails ? », « envoie un mail à Paul… », la météo). Corrige les règles, ajoute des tests, relance le banc (3 passages) avec le 7B.
4. **Whisper rapide : oui.** Faire tourner Whisper dans le programme principal (ajouter `onnxruntime-node` au programme d'installation), pour gagner ~2,5 s par phrase.
5. **« Début de réponse plus rapide » : allumé par défaut.**
6. Rien à flasher sur les enceintes pour l'instant (couper la parole : plus tard).

## Livraison
Dylan veut ces changements **dans la version Live** (il n'utilise presque pas Jarvis Test). Tous les tests doivent passer avant. Si passer en Live demande de fusionner sur `main`, ouvre une pull request et demande à Dylan de la valider : ne fusionne pas toi-même sur `main`.
Un autre agent (branche `outils-qwen4`) va brancher les outils 3D et le mode « exemples » : préviens dans ton rapport quand ta branche est prête, pour qu'il parte d'elle et éviter les conflits.

À la fin : RAPPORT-21-DEC.md, banc avant/après, ce que Dylan doit tester.
