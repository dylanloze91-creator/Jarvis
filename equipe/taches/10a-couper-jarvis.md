---
statut: a-faire
quand: plus-tard
pour: senior
depend-de: 10
---

# 10a — Couper Jarvis quand il parle

Validé par Dylan le 28 décembre, après l'assistant qui sait. But : une vraie conversation, où on peut l'interrompre et se reprendre.

- **Sur le PC d'abord** : dès que Dylan parle, la voix s'arrête et Jarvis écoute, sans s'entendre lui-même. Whisper et les réglages du micro de la 0.4.16 ne changent pas ; si l'annulation d'écho demande d'y toucher, écris le choix sur la carte avant.
- Le micro se ferme quand on ne lui parle plus (silence, discussion avec quelqu'un d'autre).
- L'enceinte ensuite (`docs/specs/enceinte-couper-la-parole.md`) : reprogrammer une carte attend toujours Dylan.

## Comment l'essayer

Branche `claude/equipe-10a-couper-jarvis` (`eebe2d68`), qui contient la 10d. Écoute permanente allumée. **À faire deux fois : au casque, puis sur haut-parleurs.**

| Faire | Attendu |
|---|---|
| « Jarvis, explique-moi la mémoire vive », puis « stop » pendant la réponse | Il se tait aussitôt |
| Pareil, puis « non, parle-moi plutôt du processeur » | Il se tait, puis répond à la nouvelle demande |
| « Attends », puis « continue » | Silence, puis il reprend sa phrase |
| Tousser pendant qu'il parle | Une petite pause, puis il reprend |
| Parler à quelqu'un d'autre pendant qu'il parle | Il finit sa phrase, puis se remet en veille |
| Question **tapée**, puis parler pendant la réponse | Il se tait et écoute |
| Haut-parleurs, réponse longue, sans rien dire | Au plus deux pauses au début de la première réponse, puis plus aucune |
| Un minuteur sonne pendant que tu dictes | La demande part ; le minuteur est dit juste après |
| Ne rien dire après la réponse | Veille après le délai réglé (8 s) |
| Réglages → Voix, décocher « Couper Jarvis en parlant » | Seul « Jarvis » le coupe |

Essayer les deux voix : Windows et Piper.

**Limites**
- Sur haut-parleurs forts, il faut parler nettement plus fort que lui. Sinon : « Jarvis » ou le bouton.
- Une réponse où il dit « Jarvis » ne se coupe pas avec ce mot sur haut-parleurs.
- Répéter pile les mots qu'il est en train de dire : il croit s'entendre.
- Pendant « Je cherche. », il n'écoute toujours pas.
- **L'enceinte n'est pas faite** : la carte doit être reprogrammée (`docs/specs/enceinte-couper-la-parole.md`), avec l'accord de Dylan.

## Journal
- 28/12, senior. **Commencée**, sur `claude/equipe-10a-couper-jarvis`. Le PC seulement ; l'enceinte attend, il faut la reprogrammer.
  - **Aujourd'hui** : dans une discussion, tout bruit coupe déjà la voix, même celle de Jarvis dans les haut-parleurs. Une toux la coupe pour de bon, et le micro peut rester ouvert. Après une question tapée, Jarvis n'entend rien tant qu'il parle.
  - **Choix : l'annulation d'écho n'est pas allumée, le micro de la 0.4.16 ne change pas.** Jarvis apprend à quel niveau il s'entend lui-même. Un son nettement plus fort : il se met en pause et écoute. C'était quelqu'un : il répond. C'était lui, une toux ou une autre conversation : il reprend sa phrase.
  - **Réussi si** : « stop » ou une nouvelle demande dite pendant qu'il parle l'arrête en moins d'une demi-seconde ; sur haut-parleurs il ne se coupe pas tout seul plus d'une fois ; une toux ne fait pas perdre la réponse ; le micro se referme après le délai réglé.
- 28/12, senior. **À vérifier** (le PC). Les niveaux sont réglés sur des sons fabriqués : l'essai avec un vrai micro décide.
  - **Relecture** : trois passes. Huit défauts, puis sept, puis trois, tous corrigés ; les derniers corrigés n'ont pas été relus. Réglé au passage : une toux pendant une réponse pouvait laisser le micro ouvert sans fin.
  - **Suite** : types et style sans erreur ; cœur 7 777, bureau 2 160, banc 756, aucun raté. Après la dernière ligne ajoutée (recherche des réglages), le cœur a été relancé en entier, le bureau en partie.
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, 20 h 20 (testeur) : suite verte avec 09i, 10c et 10d réunies (cœur 7 777, bureau 2 160, banc 756). Le code du micro n'est pas touché. L'essai se fait avec la vraie voix de Dylan, au casque puis sur haut-parleurs : je prépare un Jarvis d'essai quand il est prêt. La carte graphique est laissée à Dylan, qui essaie sa version.
- 29/12, 0 h 35, **Dylan : plus tard** (noté par Claude, le chat). Il ne veut pas essayer maintenant : pour lui, c'est une étape à venir et il faut encore du développement. Garde la branche, ne la fusionne pas, ne lui redemande pas l'essai. Elle n'est pas dans la 5.0.86.
- 30/12, 11 h 53 (responsable) : n'attend plus rien de Dylan (`quand: plus-tard`). Personne ne la prend tant que cette ligne est en tête.
