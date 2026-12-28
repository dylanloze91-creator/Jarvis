---
statut: en-cours
pour: senior
depend-de: 02
---

# 03 — Donner une mission à Qwen sans fenêtre

Le testeur doit pouvoir lancer une vraie mission de Jarvis Développeur depuis une commande. La boucle existe (`main/developer/`, voir `controllerHarness.testkit.ts` et ses essais) : n'en écris pas une seconde.

- Entrée : le projet, la demande, le modèle (`qwen4` d'abord), le dossier où garder les traces.
- Pas de personne devant l'écran : seules les actions dans la copie isolée sont acceptées d'office ; tout ce qui demande plus est refusé et noté.
- Un essai raté peut continuer avec la sortie des tests, plus une **clé du formateur** facultative (un texte court ; un bloc de code y est refusé).
- Les traces suivent `ROLE-TESTEUR.md` (« L'apprenti », points 5 et 6), hors du dépôt.
- Durée maximale par mission.

**Réussi si** : avec un faux modèle, une mission réussie, une ratée puis corrigée et une abandonnée laissent des traces complètes. Le testeur fait ensuite l'essai avec le vrai Qwen 4.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, senior. Commencée. Branche `claude/equipe-03-poste-apprenti`, qui part de la 02.
