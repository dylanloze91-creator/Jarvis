# Mission : les bases du quotidien (demandée par Dylan le 23 décembre)

Constat de Dylan : Jarvis sait piloter Qwen 4 et dessiner des pièces, mais pas des choses basiques. Exemple réel : depuis le téléphone, « note-moi un truc » → « je ne peux pas écrire de notes ». Et une image faite depuis le téléphone n'est arrivée que sous forme de chemin sur le PC.
Branche `bases-quotidien` (partie de `main`). Pour passer en Live : pull request, Dylan valide. Rapport en français simple : RAPPORT-BASES-QUOTIDIEN.md, avec ce que Dylan doit essayer à la voix. Code propre, testé, banc d'essai complété avec les nouvelles phrases (dans le style de Dylan, mots mal dictés compris).

## Priorités de Dylan, dans l'ordre
1. **Liste de choses à faire** : ajouter (« ajoute acheter des inserts M3 à ma liste »), lire (« qu'est-ce que j'ai à faire ? »), cocher, supprimer, plusieurs listes possibles (perso, Driver's Ink, rover…). Visible et modifiable dans la fenêtre du PC et sur la page du téléphone.
2. **Rappels, minuteurs et alarmes** : « rappelle-moi dans une heure de… », « demain à 8 h », « minuteur 10 minutes », « réveille-moi à 7 h ». Ils sonnent et parlent sur l'enceinte ET arrivent sur le téléphone (notifications de la page installée sur l'écran d'accueil, possibles sur iPhone pour une page ajoutée à l'écran d'accueil ; sinon proposer un autre moyen). Ils survivent à un redémarrage du PC ; si le PC était éteint à l'heure prévue, Jarvis prévient au rallumage. On peut les lister, les décaler, les annuler.
3. **Écrire une note** : un vrai carnet de notes (fichiers texte dans un dossier « Notes de Jarvis » du PC), « note que… », « ajoute à ma note rover… », « relis-moi mes notes sur… », « cherche dans mes notes ». Différent de la mémoire sur Dylan (qui reste comme aujourd'hui). Lisible depuis le téléphone.
4. **Recevoir sur le téléphone ce que Jarvis fait** : quand une demande vient du téléphone, une image générée, l'aperçu d'une pièce 3D, un fichier ou une capture s'affiche directement dans la discussion du téléphone (avec un bouton pour l'enregistrer), plus jamais seulement un chemin du PC.
5. **Parler à Jarvis depuis le téléphone sans ouvrir la page** : sans application de l'App Store, Safari ne peut pas écouter « Jarvis » en arrière-plan (iOS l'interdit). Solution : un **Raccourci Siri** nommé « Jarvis » (« Dis Siri, Jarvis ») qui dicte la demande, l'envoie au PC par Tailscale (adresse sécurisée avec le code du téléphone), lit la réponse à voix haute, et peut enchaîner une autre question. Fournir le raccourci prêt à installer + un mode d'emploi en 5 étapes, et l'option du bouton Action de l'iPhone. Mêmes règles de sécurité que la page du téléphone.

## Règles
- Ces outils doivent être trouvés à la voix sans phrase exacte (règles express + bonne équipe du chef d'orchestre). « Je ne peux pas » ne doit plus jamais sortir pour ces demandes.
- Rien de sensible accessible depuis le raccourci Siri ou le téléphone au-delà de ce que la page du téléphone permet déjà.
- Pas besoin de la carte graphique, sauf pour le banc d'essai final (après les autres chantiers qui l'utilisent).
