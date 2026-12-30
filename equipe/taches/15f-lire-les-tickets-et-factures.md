---
statut: en-cours
pour: bureau
depend-de: 15b
---

# 15f — Lire les tickets et les factures en photo

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**. Pour Driver's Ink, avec les commandes de la 15b : ce qui rentre, ce qui sort.

Une photo depuis le téléphone : Jarvis lit le fournisseur, la date, le total et la TVA, les montre à côté de la photo, et range la dépense après son oui.

- **Cherche d'abord** : PaddleOCR-VL, petit et local. Compare-le à ce que « Les yeux » savent déjà lire avant d'ajouter un modèle ; un téléchargement attend son oui.
- **Un montant n'est jamais deviné** : illisible ou douteux, il est demandé. Les additions sont faites par du code, et un total qui ne tombe pas juste se voit.
- Le même ticket photographié deux fois est repéré.
- La photo est gardée avec la dépense, sur le PC seulement. Rien dans le dépôt, les journaux ni l'entraînement. Les essais inventent leurs tickets.
- Un export en tableau. Ce n'est pas une comptabilité officielle ; dis-lui de garder les originaux.

**Réussi si** : sur vingt tickets inventés, froissés ou mal éclairés compris, aucun montant faux n'est enregistré sans question.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 30/12, 18 h 10 (responsable) : **au développeur du bureau, à côté de la 5.0.86** (demande de Dylan ; `REGLES.md`, « Le travail à côté »). Construis le rangement, les additions, le doublon, la question quand un montant est douteux, et la lecture par « Les yeux » derrière une prise. La comparaison avec PaddleOCR-VL demande un téléchargement : pas faite, note-la.
- 30/12, 22 h 23 (bureau) : prise. Branche `claude/equipe-15f-tickets`, partie de la 15b (`code: pret`). La 11b et la 11d attendent : la 11a est chez le correcteur. Le but, compris ainsi : une photo de ticket devient une dépense juste, ou une question ; jamais un montant deviné.
