---
statut: en-cours
pour: senior
depend-de: 03o, 03r
---

# 03s — Il voit que son calcul est faux, et le corrige au hasard

Vu dans la fenêtre d'essai le 29/12, de 16 h 20 à 17 h 06, mission 7 de zéro (`supports.ts`), avec 03o et 03r, sans aide.

**Ce qui marche** : Qwen 4 écrit au premier passage, un essai par cas. Ses propres essais trouvent la vraie erreur : l'angle est pris à l'envers. Jarvis n'annonce pas « Réussie ».

**Ce qui ne marche pas** :
- Le débogueur (Ornith) voit le bon endroit, puis donne une formule fausse, avec « sans preuve » : « Pour un plafond (normale (0,0,-1)), Math.acos(Math.abs(nz)) donne 90° ». En vrai, elle donne 0°.
- Correction 1 : Qwen 4 recopie cette formule et son explication. Pour une face tournée vers le bas, c'est le même calcul que le sien : rien ne change, 4 essais ratés avant et après.
- Correction 2 : le débogueur accuse les essais ; Qwen 4 en ajoute deux et remet sa formule du début. Même échec, arrêt.
- Personne n'a calculé un seul nombre. Pourtant le point 2 de `FIX_METHOD` demande de suivre la valeur à chaque étape.

**Déjà vu** : c'est la deuxième fois que la piste d'Ornith est fausse sur cette mission (la première à 14 h 17 ; ce jour-là, Qwen 4 l'avait écartée).

**Attendu** : une piste ou une correction dont le calcul ne donne pas la valeur attendue n'est pas suivie ni enregistrée comme une correction. Une correction qui ne change aucun résultat est vue tout de suite, pas après une série complète de tests.

**Pour essayer** : le code et ses essais sont dans `C:\dev\jarvis-data\apprenti\20261229-1540-fenetre-08b-7-bis\essai-2`. Partir du code d'avant la correction 1 évite de rejouer toute la mission.
## Journal
- 29/12, 17 h 14 (senior) : commencée, branche `claude/equipe-03s-calcul-verifie`, partie de `e96b5ecb` (03r).
  - **Ce que Dylan veut au fond** : qu'une correction soit essayée, pas espérée. **Ce que ça ne couvrira pas** : trouver la bonne formule à la place de Qwen 4.
  - **Deux façons** : une consigne de plus (« calcule ! »), déjà écrite et ignorée ; ou la machine calcule et relance l'essai elle-même. **Choisi : la seconde.**
