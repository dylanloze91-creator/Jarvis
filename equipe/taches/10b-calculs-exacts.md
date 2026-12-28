---
statut: validee
pour: senior
depend-de: 09g
---

# 10b — Les calculs exacts (morceau 1 de la 10)

Loi d'Ohm, puissance, résistance de LED, pont diviseur, autonomie d'une batterie, couple d'un moteur, conversions : répondus par des règles, sans modèle.

**Réussi si** : le résultat est juste ; une valeur qui manque est demandée, jamais devinée ; aucune autre phrase n'est prise pour un calcul.

## Comment l'essayer

Branche `claude/equipe-10-savoir` (`a7e2dd1`), partie de la 09g. Jarvis d'essai avec le chef d'orchestre ; aucun modèle ni Internet.

| Dire | Attendu |
|---|---|
| « Quelle résistance pour une LED rouge en 12 volts ? », « 2 volts », « 20 milliampères » | Deux questions, puis 500 Ω, et 560 Ω en valeur du commerce |
| « Une batterie de 10 000 mAh qui débite 500 mA tient combien de temps ? » | 20 h, environ 16 h avec la marge |
| « Combien de watts font 230 volts et 10 ampères ? » | 2,3 kW ; à la voix, « 2,3 kilowatts », sans la formule |
| « Quelle résistance pour 3 LED en 12 volts et 20 mA ? » | Dit qu'il calcule pour un seul composant |
| « Un demi-pouce en millimètres », « 1 h 20 en minutes », « combien de grammes dans 2 kilos ? » | 12,7 mm ; 80 minutes ; 2 000 g |
| « Quelle autonomie avec une batterie de 2200 mAh ? », puis « mets du jazz », puis « 300 mA » | Le jazz part ; « 300 mA » ne finit plus le calcul |
| « Minuteur de 12 minutes », « fais une boîte de 10 cm sur 5 cm », « ajoute 2 kg de pommes à ma liste » | Comme avant |

**Essayé** : 37 125 textes tirés des essais du dépôt ; cinq sont pris, tous de vrais calculs.

**Pas essayé** : à la voix, dans la vraie fenêtre, sur une vraie enceinte.

**Limites** : un seul composant à la fois ; pas de monnaies ; « pont diviseur pour passer de 5 à 3,3 volts » n'est pas compris, il faut donner les deux résistances.

## Journal

- 28/12, senior. **À vérifier** (`a7e2dd1`).
  - **Suite complète** : types et style sans erreur ; cœur 7 247 bons, bureau 2 066 bons, banc 756 bons, aucun raté. Aucun `__golden__` régénéré ; les essais d'origine de `calculs.ts` passent sans être changés.
  - **Relecture** : une passe, neuf défauts, tous corrigés avec leurs essais, dont quatre qui donnaient un résultat faux. **Ces corrections (`a7e2dd1`) n'ont pas été relues.**
  - **Testé en vrai (à la voix, sur le PC)** : PAS FAIT.
- 28/12, 15 h 10 (testeur) : **vérifiée, bonne** (`a7e2dd1`). Pas encore fusionnée : elle contient la 09g, qui est à corriger. Elle entrera avec elle, sans nouvel essai des calculs si ce code ne change pas.
  - Vrai Jarvis d'essai, 15 calculs dont les résultats étaient connus d'avance : **15 justes**. Les deux questions pour la LED, puis 500 Ω et 560 Ω. « 3 LED » : dit qu'il calcule pour un seul composant.
  - « Quelle autonomie… », puis « quelle heure est-il ? », puis « 300 mA » : l'ancien calcul n'est pas repris par les règles. Liste et minuteur : comme avant.
  - Suite réunie : aucun raté (chiffres sur la 09g).
  - Reste : « 0,5 A en milliampères » n'est pas pris par les règles ; le modèle de code répond, juste.
- 28/12, 16 h 55 (testeur) : **validée et fusionnée** avec la 09g. Code des calculs inchangé depuis mes essais. Pas essayé : la voix, une enceinte.
