---
statut: en-cours
pour: senior
depend-de: rien
---

# 04e — « Demande à Qwen 4 de… »

Trouvé par le testeur le 28 décembre, avec le vrai Qwen 4. **3 fois sur 3**, et la note du banc ne le voit pas (elle dit « réussi » 2 fois sur 3).

- Tapé : « demande à Qwen 4 de me préparer un plan de tournage pour la prochaine vidéo VX » (`lourd-02`).
- Sorti : « Je ne peux pas communiquer avec Qwen 4 ni aucun autre modèle externe. » C'est pourtant Qwen 4 qui répond.
- Attendu : le plan de tournage, ou une seule question utile sur le sujet de la vidéo.

**Réussi si** : 3 passages sur 3 de `demandes-lourdes.json --seulement lourd-02` avec `--cerveau qwen4`, sans dire qu'il ne peut pas.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, senior. Pris avec 04a à 04e, sur une seule branche : `claude/equipe-04-suites`. Ces cartes touchent les mêmes fichiers.
