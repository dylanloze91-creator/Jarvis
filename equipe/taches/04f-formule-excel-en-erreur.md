---
statut: a-faire
pour: senior
depend-de: rien
---

# 04f — « Une formule Excel », et l'équipe Code s'arrête en erreur

Trouvé par le testeur le 28 décembre, avec le vrai modèle. À faire après 04a à 04e.

- Tapé : « donne-moi une formule Excel qui additionne la colonne B quand la colonne A vaut oui » (`outil-12`).
- Sorti : « Le modèle local a tenté d'appeler un outil en texte brut […] formuler_excel […] Je m'arrête ». Cet outil n'existe pas.
- Attendu : la formule.
- Fréquence : 3 fois sur 9 avec `claude/equipe`, 0 sur 9 avec `bases-quotidien`. **Trop peu d'essais pour dire que le changement en est la cause.** Réponse en 1 à 94 s : le modèle de code tourne sur le processeur.
- Le banc compte quand même « réussi » une réponse finie en erreur : à corriger aussi.

**Réussi si** : 10 passages sur 10 sans erreur, et le banc compte une erreur comme un raté.

## Comment l'essayer

(rempli par le senior)

## Journal
