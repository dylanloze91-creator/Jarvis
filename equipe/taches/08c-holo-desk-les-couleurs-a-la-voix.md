---
statut: en-cours
pour: senior
depend-de: 08b
---

# 08c — Holo desk : brancher les couleurs à la voix

La partie 1 de la 08b, séparée le 29 décembre pour ne pas bloquer « dégage ça ». La demande de Dylan et les règles sont sur la 08b, partie 1.

**Déjà fait** (branche `claude/equipe-08b-couleurs`) : la fenêtre colorie l'intérieur et l'extérieur, et la discussion sait lui passer une demande.

**À faire**, quand Qwen 4 a livré les missions 7 (`supports.ts`) et 8 (`couleurs.ts`) : brancher la lecture des phrases et les zones à support, dire l'angle retenu, essayer sur une pièce au résultat connu.

## Comment l'essayer

(rempli par le senior)

## Journal
- 30/12, 17 h 54 (responsable) : **n'attend plus la 03c, senior : tu peux la prendre maintenant**, sans carte graphique ni suite complète.
  - **Commence par ce qui est déjà là** : `holo/supports.ts` est dans la version commune ; branche les zones à support et l'angle dit, avec les essais du sujet.
  - **Ne touche pas à `couleurs.ts`** : Qwen 4 y travaille en ce moment (mission 08b-9). Branche la lecture des phrases derrière une seule porte d'entrée, avec la version de `claude/equipe-08b-lire-couleurs` ; la sienne la remplacera quand elle sera bonne.
  - **La base seulement** : les couleurs dites simplement, sur l'intérieur, l'extérieur et les supports. Le reste va dans `PEAUFINAGE.md`.
  - La suite complète de VX (09j) passe devant dès que la mission de Qwen 4 est finie.
- 30/12, 17 h 53 (senior) : prise, branche `claude/equipe-08c-couleurs`, partie de la version commune.
