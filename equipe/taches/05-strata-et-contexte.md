---
statut: en-cours
pour: testeur
depend-de: 04
---

# 05 — Qwen 4 plus rapide, et 50 000 jetons ou plus

Suis `docs/specs/essai-strata-qwen4.md`. Les outils sont dans `tests/essai-strata/`.

L'essai demande d'installer un programme tiers et de télécharger 40 à 60 Go : **demande un oui à Dylan** dans `MATIN.md`, avec la taille exacte et la place libre. En attendant, fais ce qui n'en a pas besoin : le point de départ avec Ollama, à 8 192, 32 768 et 51 200 jetons.

## Le contexte : 50 000 au moins, plus si la qualité tient

Demande de Dylan (28 décembre) : 50 000 jetons est le **minimum visé**, pas le plafond. S'il en tient plus sans devenir moins bon, on prend plus.

1. **Monte par paliers** : 8 192 (référence), 32 768, 51 200, 65 536, 98 304, 131 072 (`contexte.mjs --tailles …`). Lis d'abord la limite annoncée du modèle et ne la dépasse pas. Arrête au premier palier qui échoue, puis essaie une fois entre les deux.
2. **Remplis-le vraiment**, aux trois quarts. Un grand contexte presque vide ne prouve rien.
3. **Retrouver trois codes ne suffit pas.** Avec une longue conversation inventée ou du vrai code du dépôt avant la question, mesure aussi : suivre une consigne donnée au tout début, se servir de deux informations éloignées, respecter une correction faite au milieu, choisir le bon outil (`demandes-lourdes.json`). Les mêmes demandes à chaque palier, trois passages.
4. **Un palier est gardé si** :
   - il ne rate pas plus d'une demande de plus que la référence de 8 192, sur l'ensemble des passages, et retrouve tous les codes ;
   - la vitesse d'écriture reste au moins à 70 % de celle de la référence ;
   - une demande de suite commence à répondre en moins de 30 s (le premier long texte peut prendre plus : note combien) ;
   - la mémoire vive garde 8 Go libres, et le petit modèle qui parle reste sur l'autre carte.
5. **Choisis le plus grand palier gardé**, avec les chiffres. Si 51 200 ne passe pas, dis lequel des quatre points bloque et ce qui le débloquerait, au lieu de baisser le seuil.

Un grand contexte est de la place, pas un but : Jarvis continue d'envoyer ce qui sert (résumé, fiche, derniers échanges), pas tout. Une seule taille pour la tête : en changer d'une demande à l'autre fait recharger le modèle. Le réglage dans Jarvis devient une carte `05a` pour le senior, une fois la taille choisie.

**Réussi si** : un verdict chiffré sur Strata, garder ou non, et la taille de contexte choisie avec cette règle.

## Comment l'essayer

(rempli par le senior)

## Journal

- 28/12, 4 h 30 (testeur) : commencée. Aucun outil ne mesurait la qualité à grand contexte : ajouté, `tests/essai-strata/qualite.mjs` (neuf demandes par passage, dans une discussion remplie aux trois quarts). Limite annoncée par le modèle : 1 048 576 jetons. Mesure dès que l'apprenti rend la carte. Strata attend le oui de Dylan.
