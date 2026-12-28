---
statut: en-cours
pour: senior
depend-de: 10
---

# 10a — Couper Jarvis quand il parle

Validé par Dylan le 28 décembre, après l'assistant qui sait. But : une vraie conversation, où on peut l'interrompre et se reprendre.

- **Sur le PC d'abord** : dès que Dylan parle, la voix s'arrête et Jarvis écoute, sans s'entendre lui-même. Whisper et les réglages du micro de la 0.4.16 ne changent pas ; si l'annulation d'écho demande d'y toucher, écris le choix sur la carte avant.
- Le micro se ferme quand on ne lui parle plus (silence, discussion avec quelqu'un d'autre).
- L'enceinte ensuite (`docs/specs/enceinte-couper-la-parole.md`) : reprogrammer une carte attend toujours Dylan.

## Comment l'essayer

(rempli par celui qui construit)

## Journal
- 28/12, senior. **Commencée**, sur `claude/equipe-10a-couper-jarvis`. Le PC seulement ; l'enceinte attend, il faut la reprogrammer.
  - **Aujourd'hui** : dans une discussion, tout bruit coupe déjà la voix, même celle de Jarvis dans les haut-parleurs. Une toux la coupe pour de bon, et le micro peut rester ouvert. Après une question tapée, Jarvis n'entend rien tant qu'il parle.
  - **Choix : l'annulation d'écho n'est pas allumée, le micro de la 0.4.16 ne change pas.** Jarvis apprend à quel niveau il s'entend lui-même. Un son nettement plus fort : il se met en pause et écoute. C'était quelqu'un : il répond. C'était lui, une toux ou une autre conversation : il reprend sa phrase.
  - **Réussi si** : « stop » ou une nouvelle demande dite pendant qu'il parle l'arrête en moins d'une demi-seconde ; sur haut-parleurs il ne se coupe pas tout seul plus d'une fois ; une toux ne fait pas perdre la réponse ; le micro se referme après le délai réglé.
