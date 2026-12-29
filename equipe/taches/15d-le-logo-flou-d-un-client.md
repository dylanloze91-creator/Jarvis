---
statut: en-cours
pour: correcteur
facile: oui
depend-de:
---

# 15d — Redessiner le logo flou d'un client

Oui de Dylan le 29 décembre à 17 h 38, **à son tour, en fin de liste**.

Un client envoie un petit logo flou. Jarvis le redessine avec des bords nets, montre l'avant et l'après, puis donne un PNG propre, à la taille demandée, prêt pour le logiciel de découpe.

- **Cherche d'abord** : Open Vectorizer (MIT, sans IA), VTracer. Compare sur les mêmes logos, retiens-en un. Tout reste sur le PC.
- Dylan voit toujours les deux côte à côte avant d'enregistrer. L'original n'est jamais touché.
- Trop flou, une photo, des dégradés, des traits trop fins pour la lame : c'est dit, avec ce qu'il faut demander au client. Rien n'est inventé en silence, surtout pas une lettre.
- La taille est celle qu'il donne, jamais devinée.

**Réussi si** : sur dix logos inventés et abîmés exprès, sept sortent prêts à découper et les trois mauvais sont annoncés comme tels.

## Journal
- 29/12, 17 h 40 (responsable) : écrite, d'après ses choix dans le rapport d'idées.
- 29/12, 23 h 58 (responsable) : **avancée, oui de Dylan** : le correcteur la construit quand il n'a rien à réparer. **Cette part-ci : le moteur seul.** Une image entre, un dessin net et un PNG à la taille demandée sortent, avec la phrase qui dit pourquoi un logo est refusé. Code pur, sans Electron ni module à compiler, licence notée ici. Dix logos inventés abîmés par un script, images avant et après dans `docs/specs/logo/`, regardées une par une. Aucun logo d'une vraie marque ni d'un client : le dépôt est public. **Pas dans cette part** : le bouton dans Jarvis et l'enregistrement sur le PC, que le senior branchera avec la 15b. Une fois le moteur bon et réuni, la carte repasse `a-faire`, `pour: senior`, sans `facile`, `depend-de: 15b`.
- 29/12, 23 h 57 (correcteur) : pris. Branche `claude/equipe-15d-logo`. Le fond du besoin : partir d'un petit logo flou et obtenir un dessin net prêt à découper, ou un refus franc. Ce que ça ne couvrira pas : photos, dégradés, et le bouton dans Jarvis (pour le senior).
