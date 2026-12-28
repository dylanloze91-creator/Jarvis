---
statut: validee
pour: testeur
depend-de: rien
---

# 04 — Le dialogue : mesurer ce qui est déjà construit

**C'est ce qui gêne le plus Dylan** : une demande sur deux part au mauvais endroit et Jarvis oublie de quoi on parle. Le suivi de conversation, la mémoire et de meilleurs outils sont écrits dans `claude/equipe`, jamais essayés avec Qwen 4.

1. Mesure avant / après : `rapports/2026-12-27-outils-travail.md` donne les commandes (`avant-apres.mjs`).
2. Puis de vraies conversations, dix échanges chacune : demande, correction, « et l'autre ? », changement de sujet, retour au premier. Au moins six conversations de sujets différents.
3. Mesure à part : bonne équipe choisie, fil gardé, réponse juste, durée avant le premier mot.
4. Pour chaque raté, une carte `04a`, `04b`… au nom du senior : ce qui a été tapé (phrase inventée), ce qui est sorti, ce qui était attendu. Les plus fréquents d'abord.

**Réussi si** : au moins 9 demandes sur 10 vont au bon endroit et le fil tient dans 8 conversations sur 10, sur deux passages.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, 0 h 30 (testeur) : commencée. Copie « avant » : `bases-quotidien` ; copie « après » : `claude/equipe`.
- 28/12, 2 h (testeur) : **mesuré, objectif pas atteint.** Bonne équipe 89 % puis 91 % ; 6 conversations sur 10 tiennent, aux deux passages (8 visées). Qwen 4 ne tourne plus en rond : 0 arrêt sur 18, contre 6 avant. Rapport : `rapports/2026-12-28-dialogue-mesure.md`.
- Les ratés sont les cartes 04a à 04f, au nom du senior, dans l'ordre. La carte reste ouverte : je remesure les dix conversations quand elles sont validées. La 05 n'a pas besoin d'attendre pour son point de départ.
- Faute d'une ligne corrigée par le testeur : `avant-apres.mjs` commençait par `#!`, son essai ne se chargeait pas sous Windows.
- 28/12, 4 h 25 (testeur) : **objectif atteint** après 04a à 04d : 99 % et 99 % au bon endroit, 8 puis 9 discussions tenues sur 10. Restent 04e, 04f (formule Excel : 2 sur 10) et 04g (« mets du jazz » ne lance rien).
